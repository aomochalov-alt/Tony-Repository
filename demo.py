"""Generate a standalone XLSX fixture without reading any external workbook."""
from datetime import date, time, timedelta
from io import BytesIO
from functools import lru_cache
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill


@lru_cache(maxsize=1)
def example():
    book = Workbook()
    staff = book.active
    staff.title = 'Сотрудники'
    staff.append(['ФИО','Отдел','Ставка, ₽/ч','Начало смены по умолчанию',
                  'Окончание смены по умолчанию','Начало перерыва по умолчанию',
                  'Окончание перерыва по умолчанию','Статус'])
    grid = book.create_sheet('График смен')
    grid.append(['Дата','Отдел','ФИО сотрудника','Статус дня','Начало смены',
                 'Окончание смены','Начало перерыва','Окончание перерыва','Факт, ч'])
    demand = book.create_sheet('Потребность')
    demand.append(['Дата','Отдел','Требуется сотрудников'])
    first = 'Лада Мирон Инга Артур Марк Рада Ника Семён Антон Жанна Лев Юлия'.split()
    last = 'Север Янтарь Лето Восток Озеро Рассвет Ветер Закат Звезда Сокол Ручей Май'.split()
    for k, size in enumerate([20,16,14]):
        team = ['Отдел А','Отдел Б','Отдел В'][k]
        for j in range(35):
            d = date(2026,11,30)+timedelta(days=j)
            factor = .32 if d.weekday()>=5 else .56
            demand.append([d,team,round(size*factor)+(j+k)%3-1])
        for i in range(size):
            name = last[i%12]+' '+first[(i+i//12+3*k)%12]
            start = [8,9,10,11][i%4]
            pattern = [time(start),time(start+9),time(start+4),time(start+5)]
            staff.append([name,team,350+25*(i%6),*pattern,'Активен'])
            for j in range(35):
                d = date(2026,11,30)+timedelta(days=j)
                if i==2 and 14<=j<=18:
                    status = 'Отпуск'
                elif i==4 and j in [15,16]:
                    status = 'Больничный'
                elif (j-i//3)%7>=5:
                    status = 'Выходной'
                elif (j+i)%4==0:
                    status = 'Рабочая смена'
                else:
                    continue  # Open dates are planned automatically.
                detail = pattern+[8 if j<14 else None] if status=='Рабочая смена' else []
                grid.append([d,team,name,status,*detail])
    for sheet in book:
        sheet.freeze_panes = 'A2'
        for cell in sheet[1]:
            cell.font = Font(bold=True,color='FFFFFF')
            cell.fill = PatternFill('solid',fgColor='444AD0')
            sheet.column_dimensions[cell.column_letter].width = max(20,len(cell.value)+4)
    buf = BytesIO()
    book.save(buf)
    return buf.getvalue()
