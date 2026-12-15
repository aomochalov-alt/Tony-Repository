"""Half-hour ticks since midnight. Endpoints are exclusive."""
from datetime import date, timedelta
from math import ceil
import re


def check(ok, error):
    if not ok:
        raise ValueError(error)


def integer(v,low,high):
    return type(v) is int and low<=v<=high


def validate(data):
    p,f,r = data['people'],data['forecast'],data['rules']
    check(type(f)==dict and 1<=len(f)<=20,'Укажите от 1 до 20 отделов')
    check(type(p)==list and len(p)<=500,'Допускается до 500 сотрудников')
    check(integer(r['aht'],1,7200) and integer(r['occupancy'],1,100),'Проверьте время обработки и загрузку')
    check(integer(r['length'],6,24) and integer(r['pause'],1,min(4,r['length']-4)),'Некорректная длина смены или перерыва')
    dates=sorted(next(iter(f.values())))
    check(1<=len(dates)<=93,'Период от 1 до 93 дней')
    for i,d in enumerate(dates):
        check(re.fullmatch(r'\d{4}-\d{2}-\d{2}',d) and date.fromisoformat(d)==date.fromisoformat(dates[0])+timedelta(days=i),'Даты должны идти подряд в формате ГГГГ-ММ-ДД')
    for team,days in f.items():
        check(team.strip()==team and 0<len(team)<=60 and team not in ['__proto__','constructor','prototype'],'Проверьте название отдела')
        check(sorted(days)==dates,'У отделов должны совпадать даты прогноза')
        for d,row in days.items():
            check(type(row)==list and len(row)==12 and all(integer(x,0,1000000) for x in row),f'{team}, {d} — требуется 12 целых чисел звонков от 0 до 1 000 000')
    for team,days in data.get('daily',{}).items():
        check(team in f and all(d in dates and integer(n,0,10000) for d,n in days.items()),
              'Проверьте справочные значения дневной потребности')
    ids=set()
    for e in p:
        key=e['id']
        check(isinstance(key,str) and re.fullmatch(r'[\w.-]{1,48}',key) and key not in ids and key not in ['__proto__','constructor','prototype'],'Пустой, повторный или неверный ID сотрудника')
        ids.add(key)
        check(e['team'] in f and 0<len(e['name'].strip())<=80,f'Проверьте имя и отдел сотрудника {key}')
        check(integer(e['start'],16,39) and integer(e['end'],e['start']+1,40),f"{e['name']} — доступность должна быть в пределах 08:00–20:00")
        check(type(e.get('active',True)) is bool,'Неверный статус')
        rate=e.get('rate')
        check(rate is None or type(rate) in (int,float) and 0<=rate<=1000000,'Проверьте ставку')
        if 'default' in e:
            a,z,b,c=e['default']
            check(all(integer(t,16,40) for t in [a,z,b,c]) and a+2<=b<c<=z-2 and 6<=z-a<=24 and c-b<=4,'Некорректная смена по умолчанию')
        for d,v in e['days'].items():
            msg=f"{e['name']}, {d}"
            check(d in dates and v['status'] in ['off','sick','vacation','work','auto'],msg+' — проверьте дату и статус')
            a,b=v.get('from',e['start']),v.get('to',e['end'])
            check(integer(a,e['start'],e['end']-1) and integer(b,a+1,e['end']),msg+' — окно дня выходит за доступность')
            fact=v.get('fact')
            check(fact is None or type(fact) in (int,float) and 0<=fact<=24,msg+' — неверный факт')
            length,pause=v.get('length',r['length']),v.get('pause',r['pause'])
            check(integer(length,6,24) and integer(pause,1,min(4,length-4)),msg+' — некорректная длительность')
            if v['status']=='work':
                check(e.get('active',True),msg+' — неактивному сотруднику назначена смена')
                check(integer(v['start'],a,b-length),msg+' — смена вне доступности')
                check(integer(v['break'],v['start']+2,v['start']+length-2-pause),msg+' — оставьте минимум час работы с каждой стороны перерыва')
    return dates


def plan(data):
    dates=validate(data)
    r=data['rules']
    result={}
    for team,forecast in data['forecast'].items():
        roster=[e for e in data['people'] if e['team']==team]
        counts={e['id']:0 for e in roster}
        result[team]={}
        for d in dates:
            need=[ceil(x*r['aht']*100/(3600*r['occupancy'])) for x in forecast[d] for _ in range(2)]
            actual=[0]*24
            shifts={}
            def assign(key,s,b,length,pause):
                shifts[key]=dict(status='work',start=s,end=s+length,**{'break':b,'resume':b+pause})
                counts[key]+=1
                for t in range(s,s+length):
                    if not b<=t<b+pause:
                        actual[t-16]+=1
            pending=[]
            for e in roster:
                key=e['id']
                v=e['days'].get(d,{'status':'auto'})
                status=v['status'] if e.get('active',True) else 'off'
                length,pause=v.get('length',r['length']),v.get('pause',r['pause'])
                if d not in e['days'] and 'default' in e:
                    a,z,b,c=e['default']
                    length,pause=z-a,c-b
                if status=='work':
                    assign(key,v['start'],v['break'],length,pause)
                elif status=='auto':
                    a,z=v.get('from',e['start']),v.get('to',e['end'])
                    if d not in e['days'] and 'default' in e:
                        a,z=max(a,e['default'][0]),min(z,e['default'][1])
                    pending.append((z-a,counts[key],key,a,z,length,pause))
                    shifts[key]={'status':'off'}
                else:
                    shifts[key]={'status':status}
            # Narrow windows first. Prefix sums give constant-time candidate scores.
            for width,_,key,a,z,length,pause in sorted(pending):
                if width<length:
                    continue
                sums=[0]
                for n,m in zip(need,actual):
                    sums.append(sums[-1]+(100+min(20,n-m) if n>m else -15))
                best=(0,0)
                for s in range(a,z-length+1):
                    full=sums[s+length-16]-sums[s-16]
                    for b in range(s+2,s+length-pause-1):
                        score=(full-sums[b+pause-16]+sums[b-16],-abs(2*(b-s)+pause-length))
                        if score>best:
                            best,choice=score,(s,b)
                if best[0]>0:
                    assign(key,*choice,length,pause)
            result[team][d]=dict(shifts=shifts,need=need,actual=actual,
                deficit=[max(0,n-m) for n,m in zip(need,actual)],
                excess=[max(0,m-n) for n,m in zip(need,actual)])
    return result
