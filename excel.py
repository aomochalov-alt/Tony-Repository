from datetime import time, datetime, timedelta
from io import BytesIO
from zipfile import ZipFile
from openpyxl import load_workbook
from planner import check


def tick(t):
    if isinstance(t,str):
        t=time.fromisoformat(t)
    check(isinstance(t,time) and t.minute in (0,30) and not t.second and not t.microsecond,'Время должно быть кратно 30 минутам')
    return t.hour*2+t.minute//30


def day(d):
    if isinstance(d,datetime):
        return d.date().isoformat()
    return datetime.strptime(str(d),'%Y-%m-%d').date().isoformat()


def number(x):
    check(x is None or type(x) in (float,int) and 0<=x<=1000000,'Ожидается неотрицательное число')
    return x


def read_book(raw):
    with ZipFile(BytesIO(raw)) as z:
        check(sum(i.file_size for i in z.infolist())<30000000,'Книга слишком большая')
    book=load_workbook(BytesIO(raw),read_only=True)
    def rows(title,headers):
        if title not in book:
            return
        sheet=book[title]
        check(sheet.max_row<=47000 and sheet.max_column<=50,'Слишком большой лист')
        it=iter(sheet.values)
        head=list(next(it))
        check(all(h in head for h in headers),title+' — проверьте заголовки столбцов')
        for line in it:
            if any(x is not None for x in line):
                yield [line[head.index(h)] for h in headers]
    people={}
    for name,team,rate,a,z,b,c,state in rows('Сотрудники',['ФИО','Отдел','Ставка, ₽/ч','Начало смены по умолчанию','Окончание смены по умолчанию','Начало перерыва по умолчанию','Окончание перерыва по умолчанию','Статус']):
        check(name not in people and state in ('Активен','Неактивен'),'Проверьте уникальность ФИО и статус сотрудника')
        people[name]=dict(id=str(len(people)+1),name=name,team=team,rate=number(rate),active=state=='Активен',
                          start=16,end=40,default=[tick(x) for x in (a,z,b,c)],days={})
    check(people,'Нужен заполненный лист «Сотрудники»')
    teams=sorted(set(e['team'] for e in people.values()))
    dates=set()
    statuses={'Рабочая смена':'work','Рабочий день':'work','Выходной':'off','Больничный':'sick','Отпуск':'vacation'}
    for d,team,name,status,a,z,b,c,fact in rows('График смен',['Дата','Отдел','ФИО сотрудника','Статус дня','Начало смены','Окончание смены','Начало перерыва','Окончание перерыва','Факт, ч']):
        d=day(d)
        dates.add(d)
        check(name in people and people[name]['team']==team,f'{d} — неизвестный сотрудник или другой отдел: {name}')
        days=people[name]['days']
        check(status in statuses and d not in days,f'{name}, {d} — повтор даты или неверный статус')
        v=days[d]=dict(status=statuses[status],fact=number(fact))
        if v['status']=='work':
            v.update(start=tick(a),length=tick(z)-tick(a),pause=tick(c)-tick(b),**{'break':tick(b)})
        else:
            check(all(t is None for t in (a,z,b,c)),f'{name}, {d} — время задано для отсутствия')
    daily={t:{} for t in teams}
    for d,t,n in rows('Потребность',['Дата','Отдел','Требуется сотрудников']):
        d=day(d)
        dates.add(d)
        check(t in daily and d not in daily[t] and type(n)==int and 0<=n<=10000,'Проверьте отдел, дату и целую дневную потребность')
        daily[t][d]=n
    lo=datetime.fromisoformat(min(dates,default='2026-12-01'))
    hi=datetime.fromisoformat(max(dates,default='2026-12-31'))
    check((hi-lo).days<93,'Период книги превышает 93 дня')
    forecast={t:{} for t in teams}
    for t in teams:
        for i in range((hi-lo).days+1):
            d=(lo+timedelta(days=i)).date().isoformat()
            peak=daily[t].get(d,round(sum(e['team']==t for e in people.values())*.48))
            forecast[t][d]=[round(peak*k) for k in [2,6,9,10,8,6,8,10,9,7,4,1]]
    return dict(people=list(people.values()),forecast=forecast,daily=daily,rules=dict(aht=300,occupancy=85,length=16,pause=1))
