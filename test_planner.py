import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import HTTPError

import server
from planner import plan
from excel import read_book

DATE = '2026-12-15'
LOCAL = server.ROOT / server.BOOK
BOOK = LOCAL.read_bytes() if LOCAL.exists() else server.example()


def sample():
    return dict(people=[dict(name='Иван', id='1', team='А', start=16, end=32, days={})],
                rules=dict(aht=300, occupancy=100, length=16, pause=1),
                forecast={'А': {DATE: [12]*8+[0]*4}})


class PlannerTest(unittest.TestCase):
    def test_normal(self):
        data = sample()
        data['forecast']['А'][DATE][3] = 0
        row = plan(data)['А'][DATE]
        self.assertEqual(row['need'], [1]*6+[0]*2+[1]*8+[0]*8)
        self.assertEqual(sum(row['deficit']), 0)
        self.assertEqual(sum(row['excess']), 1)
        self.assertEqual(sum(row['actual']), 15)

    def test_break(self):
        row = plan(sample())['А'][DATE]
        self.assertEqual(sum(row['deficit']), 1)
        self.assertEqual(row['deficit'][row['shifts']['1']['break']-16], 1)

    def test_shortage(self):
        data = sample()
        data['forecast']['А'][DATE] = [120]*12
        for status in ('sick', 'vacation', 'off'):
            data['people'][0]['days'][DATE] = dict(status=status)
            row = plan(data)['А'][DATE]
            self.assertEqual(row['deficit'], [10]*24)
            self.assertEqual(row['shifts'], {'1': dict(status=status)})
        data['people'] = []
        self.assertEqual(plan(data)['А'][DATE]['actual'], [0]*24)

    def test_availability(self):
        data = sample()
        p = data['people'][0]
        p['days'][DATE] = {'status':'auto','from':18,'to':30}
        self.assertEqual(sum(plan(data)['А'][DATE]['actual']), 0)
        p['days'][DATE].update({'status':'work','start':16,'break':24})
        with self.assertRaises(ValueError):
            plan(data)
        p['days'].clear()
        p['active'] = False
        self.assertEqual(sum(plan(data)['А'][DATE]['actual']), 0)

    def test_invalid(self):
        data = sample()
        data['people'] *= 2
        with self.assertRaises(ValueError):
            plan(data)
        data = sample()
        data['forecast']['А'][DATE][0] = -1
        with self.assertRaises(ValueError):
            plan(data)

    def test_whole_workbook(self):
        data = read_book(BOOK)
        self.assertEqual(len(data['people']), 50)
        self.assertGreater(sum(len(p['days']) for p in data['people']), 0)
        self.assertEqual(len(data['forecast']), 3)
        if LOCAL.exists():
            self.assertEqual(data['forecast']['Отдел А']['2026-12-02'], [0]*12)
        facts = [v['fact'] for p in data['people'] for v in p['days'].values()]
        self.assertIn(None, facts)
        if LOCAL.exists():
            self.assertIn(0, facts)
        result = plan(data)
        for t, days in result.items():
            self.assertEqual(len(days), 35)
            staff = {p['id']:p for p in data['people'] if p['team']==t}
            for d, row in days.items():
                self.assertEqual(staff.keys(), row['shifts'].keys())
                actual = [0]*24
                for key, v in row['shifts'].items():
                    src = staff[key]['days'].get(d)
                    if src:
                        self.assertEqual(src['status'], v['status'])
                    if v['status'] != 'work':
                        continue
                    if src:
                        self.assertEqual(v['start'], src['start'])
                        self.assertEqual(v['break'], src['break'])
                        self.assertEqual(v['end'], src['start']+src['length'])
                        self.assertEqual(v['resume'], src['break']+src['pause'])
                    else:
                        a,z,_,_ = staff[key]['default']
                        self.assertTrue(a<=v['start']<v['end']<=z)
                    for i in range(24):
                        actual[i] += int(v['start']<=16+i<v['break'] or v['resume']<=16+i<v['end'])
                self.assertEqual(actual, row['actual'])
                for i,n in enumerate(row['need']):
                    self.assertEqual(row['deficit'][i], max(0,n-actual[i]))
                    self.assertEqual(row['excess'][i], max(0,actual[i]-n))

    def test_api_roundtrip(self):
        with tempfile.TemporaryDirectory(dir=server.ROOT) as folder:
            original = server.STATE
            server.STATE = Path(folder)/'state.json'
            self.addCleanup(setattr,server,'STATE',original)
            http = server.HTTPServer(('127.0.0.1',0),server.Handler)
            http.state = server.load()
            thread = threading.Thread(target=http.serve_forever,daemon=True)
            thread.start()
            self.addCleanup(http.server_close)
            self.addCleanup(http.shutdown)
            def call(path, body=None):
                req = Request(f'http://127.0.0.1:{http.server_port}/api/{path}',body,{'X-WFM':'1'})
                with urlopen(req,timeout=10) as res:
                    return json.load(res)
            data = call('excel', BOOK)
            self.assertEqual(data,call('state')['data'])
            data['forecast']['Отдел А'][DATE] = [500]*12
            pinned = call('baseline',b'{"version":1}')
            self.assertEqual(pinned['baseline']['result'],pinned['result'])
            with self.assertRaises(HTTPError):
                call('baseline',b'{"version":1}')
            payload = json.dumps(dict(version=1,data=data)).encode()
            self.assertEqual(call('preview',payload),plan(data))
            self.assertEqual(server.load(),pinned)
            new = call('plan',payload)
            self.assertEqual(new['version'],2)
            self.assertEqual(new['result']['Отдел А'][DATE]['need'],[50]*24)
            self.assertEqual(new['previous']['result'],plan(read_book(BOOK)))
            for raw in [payload,b'{"version":2,"data":{}}']:
                with self.assertRaises(HTTPError) as err:
                    call('plan',raw)
                self.assertEqual(err.exception.code,400)
            self.assertEqual(new['baseline'],pinned['baseline'])
            self.assertEqual(new,server.load())
            self.assertEqual(new,call('state'))


if __name__ == '__main__':
    unittest.main()
