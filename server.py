"""Local single-writer API. Only validated plans reach disk."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer as HTTPServer
from pathlib import Path
import json
import argparse
from threading import Lock
import mimetypes
from demo import example
from excel import read_book
from planner import plan, check

ROOT=Path(__file__).resolve().parent
BOOK='wfm-practice-data.xlsx'
STATE=ROOT/'state.json'
WRITE_LOCK=Lock()


def unique_fields(pairs):
    fields=dict(pairs)
    check(len(fields)==len(pairs),'JSON содержит повторяющиеся ключи')
    return fields


def snapshot(data,version):
    try:
        result=plan(data)
    except (TypeError,KeyError,AttributeError,IndexError,OverflowError) as err:
        raise ValueError('Неверная структура данных. Сверьте поля с экспортом исходных данных.') from err
    return dict(data=data,version=version,result=result)


def load():
    if STATE.exists():
        return json.loads(STATE.read_text(encoding='utf8'))
    return snapshot(read_book((ROOT/BOOK).read_bytes() if (ROOT/BOOK).exists() else example()),1)


class Handler(BaseHTTPRequestHandler):
    def reply(self,value,status=200,kind='application/json'):
        if not isinstance(value,bytes):
            value=json.dumps(value,ensure_ascii=False,allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(value)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(value)

    def do_GET(self):
        path=self.path.split('?')[0]
        if path=='/api/demo':
            return self.reply(read_book(example()))
        if path=='/api/state':
            return self.reply(self.server.state)
        name='index.html' if path=='/' else path[1:]
        if name=='template.xlsx':
            return self.reply(example(),kind=mimetypes.guess_type(name)[0])
        if name in ['index.html','app.js','style.css']:
            return self.reply((ROOT/name).read_bytes(),kind={'index.html':'text/html','app.js':'text/javascript','style.css':'text/css'}[name])
        self.send_error(404)

    def do_POST(self):
        try:
            check(self.headers.get('X-WFM')=='1','Неверный запрос')
            size=int(self.headers.get('Content-Length','0'))
            check(0<size<=12000000,'Пустой файл или размер больше 12 МБ')
            raw=self.rfile.read(size)
            if self.path=='/api/excel':
                try:
                    data=read_book(raw)
                except ValueError:
                    raise
                except Exception as err:
                    raise ValueError('Не удалось прочитать XLSX. Сверьте листы, даты и время с шаблоном.') from err
                return self.reply(snapshot(data,0)['data'])
            check(self.path in ('/api/plan','/api/baseline','/api/preview'),'Неизвестный метод')
            req=json.loads(raw,object_pairs_hook=unique_fields)
            with WRITE_LOCK:
                old=self.server.state
                check(req['version']==old['version'],'Расчёт уже изменён. Обновите страницу.')
                if self.path=='/api/baseline':
                    check(req.get('expected')==old.get('baseline',{}).get('version'),
                          'Исходный график изменён. Обновите страницу.')
                    baseline={k:old[k] for k in ('result','version')}
                    baseline['names']={e['id']:e['name'] for e in old['data']['people']}
                    state=dict(old,baseline=baseline)
                else:
                    state=snapshot(req['data'],old['version']+1)
                    if self.path=='/api/preview':
                        return self.reply(state['result'])
                    state['previous']={k:old[k] for k in ('result','version')}
                    if 'baseline' in old and req.get('replace') is not True:
                        state['baseline']=old['baseline']
                tmp=STATE.with_suffix('.tmp')
                tmp.write_text(json.dumps(state,ensure_ascii=False,allow_nan=False),encoding='utf8')
                tmp.replace(STATE)
                self.server.state=state
            self.reply(state)
        except ValueError as err:
            self.reply(dict(error=str(err)),400)
        except (TypeError,KeyError,RecursionError):
            self.reply(dict(error='Проверьте структуру JSON'),400)
        except OSError:
            self.reply(dict(error='Ошибка записи состояния на диск'),500)


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--port',type=int,default=8000)
    server=HTTPServer(('127.0.0.1',args.parse_args().port),Handler)
    server.state=load()
    print(f'http://127.0.0.1:{server.server_port}',flush=True)
    server.serve_forever()
