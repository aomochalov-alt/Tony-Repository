const $=s=>document.querySelector(s), dialog=$('dialog')
let state,data,dates,teams,date='2026-12-15',team='',page=0,mode=1,query='',only=false,collapsed=new Set(),timer
const titles=['График смен','Покрытие нагрузки','Сотрудники']
const labels={work:'Рабочий день',off:'Выходной',vacation:'Отпуск',sick:'Больничный',auto:'Автопланирование'}
const paths={
 cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',
 chart:'M4 20V10m7 10V4m7 16v-7',
 users:'M3 20v-2q0-5 6-5t6 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 3 0 6m2 4q4 1 3 6',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 upload:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
 spark:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M19 2v6m-3-3h6',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',
 edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
 close:'M6 6l12 12M6 18 18 6',plus:'M4 12h16M12 4v16',
 alert:'M12 3 2 20h20zM12 9v4m0 3v.2',
 check:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2'
}
const icon=k=>k?'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>':''
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,t='',i='',c='',hint='')=>'<button type="button" class="'+c+'" data-a="'+esc(a)+'" title="'+esc(hint)+'">'+icon(i)+t+'</button>'
const pad=x=>String(x).padStart(2,'0'), time=x=>pad(Math.floor(x/2))+':'+(x%2?'30':'00')
const seq=n=>Array.from({length:n},(_,i)=>i),sum=a=>a.reduce((x,y)=>x+y,0)
const fmt=(d,options={day:'numeric',month:'long'})=>new Date(d+'T12:00').toLocaleDateString('ru-RU',options)
const weekday=d=>(new Date(d+'T12:00').getDay()+6)%7
const flags=(a,b)=>'<div class="signal" title="Максимальный дефицит и избыток"><span class="bad">−'+a+'</span><span class="good">+'+b+'</span></div>'
const selected=()=>team?[team]:teams
const teamOptions=(v,all=false)=>(all?'<option value="">Все отделы</option>':'')+teams.map(t=>'<option '+(t===v?'selected':'')+'>'+esc(t)+'</option>').join('')
const filter=()=>'<select id="team" aria-label="Отдел">'+teamOptions(team,true)+'</select>'
const dateInput=()=>'<input type="date" aria-label="Дата" id="date" min="'+dates[0]+'" max="'+dates.at(-1)+'" value="'+date+'">'
function stats(d,source=state.result,ts=selected()){
 const rows=ts.map(t=>source[t]?.[d])
 if(rows.some(r=>!r))return null
 const s={}
 for(const k of ['need','actual','deficit','excess'])s[k]=seq(24).map(i=>sum(rows.map(r=>r[k][i])))
 s.rate=sum(s.need)?+(100*(1-sum(s.deficit)/sum(s.need))).toFixed(1):100
 s.n=rows.flatMap(r=>Object.values(r.shifts)).filter(v=>v.status==='work').length
 return s
}
function spark(arr,c,id){
 const h=Math.max(1,...arr),p=arr.map((v,i)=>[i*5,39-35*v/h].join(',')).join(' ')
 return '<svg class="spark" viewBox="0 0 115 42" preserveAspectRatio="none"><defs><linearGradient id="g'+id+'" x2="0" y2="1"><stop stop-color="'+c+'" stop-opacity=".22"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></linearGradient></defs><polygon points="0,42 '+p+' 115,42" fill="url(#g'+id+')"/><polyline points="'+p+'" stroke="'+c+'" fill="none" stroke-width="2" stroke-linejoin="round"/></svg>'
}
function cards(s){
 const metrics=[
 ['Потребность','users','#5557eb',s.need,'в пике',Math.max(...s.need)],
 ['На линии','clock','#168bbf',s.actual,'в пике',Math.max(...s.actual)],
 ['Дефицит','alert','#eb5662',s.deficit,'чел.·ч',sum(s.deficit)/2],
 ['Покрытие','check','#04a782',s.need.map((n,i)=>n?100-100*s.deficit[i]/n:100),'%',s.rate]]
 return '<div class="stats">'+metrics.map(([label,i,c,a,u,v],j)=>'<article class="card" data-a="page:1" title="Покрытие за '+fmt(date)+'"><div class="row"><span class="symbol" style="--c:'+c+'">'+icon(i)+'</span>'+label+'</div><div class="value">'+v+'<span>'+u+'</span></div><small>'+[fmt(date),s.n+' на сменах',s.deficit.filter(Boolean).length+' из 24 интервалов','избыток '+sum(s.excess)/2+' чел.·ч'][j]+'</small>'+spark(a,c,j)+'</article>').join('')+'</div>'
}
function person(e,action='person'){
 const words=e.name.trim().split(/\s+/)
 return btn(action+':'+e.id,'<span class="avatar" style="--h:'+((data.people.indexOf(e)*83+221)%360)+'">'+esc(words.slice(0,2).map(w=>w[0]).join(''))+'</span><span>'+esc(page===2?e.name:words.slice(0,2).join(' '))+'</span>','','name',e.name)
}
function range(){
 if(mode===0)return [date]
 if(mode===2)return dates.filter(d=>d.slice(0,7)===date.slice(0,7))
 const monday=dates.indexOf(date)-weekday(date)
 return dates.slice(Math.max(0,monday),monday+7)
}
function shiftLabel(v){
 return v.status==='work'?time(v.start)+'–'+time(v.end):labels[v.status]
}
function cell(e,d,i){
 const v=state.result[e.team][d].shifts[e.id]
 let c=v.status,l=shiftLabel(v),hint=e.name+' · '+fmt(d)+' · '+l
 if(v.status==='work')hint+=' · Перерыв '+time(v.break)+'–'+time(v.resume)
 const auto=(!e.days[d]||e.days[d].status==='auto')&&e.active!==false
 if(auto)hint+=' · Автоматическое назначение'
 if(mode===0){
   const t=i+16
   if(c==='work')c=t<v.start||t>=v.end?'':t>=v.break&&t<v.resume?'pause':'work'
   l=c==='work'||!c?'':c==='pause'?'Ⅱ':labels[c][0]
 }
 return '<td class="'+(mode&&d===date?'active':'')+'">'+btn('shift:'+e.id+':'+d,l,'','chip '+c+(auto&&mode&&c==='work'?' assigned':''),hint)+'</td>'
}
function calendar(s){
 const ds=range(),first=ds[0],last=ds.at(-1)
 const period=mode===0?fmt(date)+' '+date.slice(0,4):mode===2?fmt(date,{month:'long',year:'numeric'}): (first.slice(5,7)===last.slice(5,7)?+first.slice(-2):fmt(first))+' – '+fmt(last)+' '+last.slice(0,4)
 let html='<div class="bar toolbar"><div class="row">'+btn('prev','','left','square','Назад')+btn('next','','right','square','Вперёд')+btn('pick',period,'cal','plain period','Выбрать дату')+'<input id="date" type="date" style="position:absolute;width:1px;height:1px;opacity:0;padding:0;pointer-events:none" value="'+date+'" min="'+dates[0]+'" max="'+dates.at(-1)+'"></div><div class="row">'+filter()+'<div class="segment">'+['День','Неделя','Месяц'].map((l,i)=>btn('mode:'+i,l,'',mode===i?'on':'')).join('')+'</div></div></div>'
 html+='<div class="legend">'+Object.keys(labels).slice(0,4).map(k=>'<span><i class="'+k+'"></i>'+labels[k]+'</span>').join('')+(mode?'<span>• Автосмена</span>':'<span>Ⅱ Перерыв</span>')+'<span class="bad">− Дефицит</span><span class="good">+ Избыток</span></div>'
 const cols=mode?ds:seq(24).map(()=>date)
 html+='<div class="scroll"><table class="cal '+['day','week','month'][mode]+'" style="min-width:'+(mode===2?234+ds.length*107:mode?1060:1310)+'px"><thead><tr><th>Сотрудники · '+data.people.filter(e=>selected().includes(e.team)).length+'</th>'
 html+=cols.map((d,i)=>{
   const m=stats(d)
   const head=mode?fmt(d,{weekday:'short'})+' <b>'+Number(d.slice(8))+'</b>'+flags(Math.max(...m.deficit),Math.max(...m.excess)):time(16+i)+flags(s.deficit[i],s.excess[i])
   return '<th class="'+(mode&&d===date?'active':'')+'">'+btn('day:'+d,head,'','plain','Открыть покрытие')+'</th>'
 }).join('')+'</tr></thead><tbody>'
 for(const t of selected()){
  const idx=teams.indexOf(t),es=data.people.filter(e=>e.team===t)
  html+='<tr class="team"><td><div class="group">'+btn('collapse:'+idx,esc(t),collapsed.has(t)?'right':'down','plain')+'<span>'+es.length+'</span>'+btn('bulk:'+idx,'','edit','plain','Изменить график отдела')+'</div></td><td colspan="'+cols.length+'"></td></tr>'
  if(!collapsed.has(t))html+=es.map(e=>'<tr><td>'+person(e,'schedule')+'</td>'+cols.map((d,i)=>cell(e,d,i)).join('')+'</tr>').join('')
 }
 return html+'</tbody></table></div>'
}
function profile(s){
 const scale=88/Math.max(1,...s.need,...s.actual)
 const bars=seq(24).map(i=>{
  const hint=time(i+16)+' · нужно '+s.need[i]+' · на линии '+s.actual[i]+' · дефицит '+s.deficit[i]+' · избыток '+s.excess[i]
  return '<button type="button" class="pair" data-a="slot:'+i+'" title="'+hint+'"><i style="height:'+s.need[i]*scale+'px"></i><i style="height:'+s.actual[i]*scale+'px;background:'+(s.deficit[i]?'#e8747a':'#24b396')+'"></i><small>'+(i%2?'':time(i+16))+'</small></button>'
 }).join('')
 return '<div class="profileChart"><div class="legend"><span><i style="--c:#7777ee"></i>Потребность</span><span><i style="--c:#24b396"></i>На линии</span><span><i style="--c:#e8747a"></i>На линии при дефиците</span></div><div class="pairs">'+bars+'</div></div>'
}
function coverage(s){
 const old=state.previous&&stats(date,state.previous.result)
 let h='<div class="bar toolbar"><div class="row">'+dateInput()+filter()+'</div><div class="row">'+btn('only',only?'Все интервалы':'Только дефицит')+btn('load','Изменить нагрузку','edit')+'</div></div>'
 if(old)h+='<div class="strip">Расчёт №'+state.previous.version+' → №'+state.version+' &nbsp; · &nbsp; Покрытие '+old.rate+'% → '+s.rate+'% &nbsp; · &nbsp; Дефицит '+sum(old.deficit)/2+' → '+sum(s.deficit)/2+' чел.·ч &nbsp; · &nbsp; Избыток '+sum(old.excess)/2+' → '+sum(s.excess)/2+' чел.·ч</div>'
 h+=profile(s)
 const ids=seq(24).filter(i=>!only||s.deficit[i])
 h+='<div class="scroll"><table><thead><tr><th>Интервал</th><th>Звонки / час</th><th>Потребность</th><th>На линии</th><th>Дефицит</th><th>Избыток</th><th>Покрытие</th>'+(old?'<th>Было на линии</th><th>Был дефицит</th>':'')+'</tr></thead><tbody>'
 return h+ids.map(i=>'<tr id="slot'+i+'" class="'+(s.deficit[i]?'focus':'')+'"><td>'+time(16+i)+' – '+time(17+i)+'</td><td>'+sum(selected().map(t=>data.forecast[t][date][i>>1]))+'</td><td>'+s.need[i]+'</td><td>'+s.actual[i]+'</td><td class="bad">'+(s.deficit[i]||'—')+'</td><td class="good">'+(s.excess[i]||'—')+'</td><td>'+(s.need[i]?Math.round(100-100*s.deficit[i]/s.need[i]):100)+'%</td>'+(old?'<td>'+old.actual[i]+'</td><td>'+old.deficit[i]+'</td>':'')+'</tr>').join('')+'</tbody></table>'+(ids.length?'':'<div class="empty">Дефицита нет</div>')+'</div>'
}
function employees(){
 const list=data.people.filter(e=>selected().includes(e.team)&&e.name.toLowerCase().includes(query.toLowerCase()))
 return '<div class="bar toolbar"><div class="row"><input id="search" placeholder="Поиск по ФИО" value="'+esc(query)+'">'+filter()+dateInput()+'</div>'+btn('teams','Отделы','users')+'</div><div class="scroll"><table><thead><tr><th>Сотрудники · '+list.length+'</th><th>Отдел</th><th>Ставка, ₽/ч</th><th>Доступность</th><th>'+fmt(date)+'</th><th>План / факт, ч</th><th></th></tr></thead><tbody>'+list.map(e=>{
 const v=state.result[e.team][date].shifts[e.id]
 return '<tr><td>'+person(e)+'</td><td>'+esc(e.team)+'</td><td>'+(e.rate??'—')+'</td><td>'+(e.active===false?'Неактивен':time(e.start)+'–'+time(e.end))+'</td><td>'+btn('shift:'+e.id+':'+date,shiftLabel(v),'','chip '+v.status)+'</td><td>'+hours(v)+' / '+(e.days[date]?.fact??'—')+'</td><td>'+btn('schedule:'+e.id,'График','cal','plain')+'</td></tr>'
 }).join('')+'</tbody></table></div>'
}
const hours=v=>v.status==='work'?(v.end-v.start-v.resume+v.break)/2:0
function render(){
 data=state.data
 teams=Object.keys(data.forecast)
 dates=Object.keys(data.forecast[teams[0]]).sort()
 if(!dates.includes(date))date=dates[0]
 if(!teams.includes(team))team=''
 const s=stats(date)
 $('nav').innerHTML=['График','Покрытие','Сотрудники'].map((l,i)=>btn('page:'+i,l,['cal','chart','users'][i],page===i?'on':'')).join('')
 $('main').innerHTML='<div class="bar"><div class="title"><h1>'+titles[page]+'</h1><span class="version">Расчёт №'+state.version+'</span></div><div class="actions">'+btn('import','Импорт','upload')+btn('export','Экспорт','download')+(page===2?btn('person','Сотрудник','plus','primary'):btn('plan','Автопланирование','spark','primary'))+'</div></div>'+(page===2?'<br>':cards(s))+'<section class="panel">'+[calendar,coverage,employees][page](s)+'</section>'
 if(page===0&&mode===2)$('.scroll').scrollLeft=Math.max(0,range().indexOf(date)*107-300)
}

function toast(msg){
 clearTimeout(timer)
 $('#toast').textContent=msg
 timer=setTimeout(()=>$('#toast').textContent='',4200)
}
async function request(url,body){
 const res=await fetch('/api/'+url,body?{method:'POST',headers:{'X-WFM':'1'},body}:{})
 const obj=await res.json()
 if(!res.ok)throw Error(obj.error)
 return obj
}
async function save(next){
 const scroll=$('.scroll')
 const pos=[scroll.scrollLeft,scroll.scrollTop]
 state=await request('plan',JSON.stringify({data:next,version:state.version}))
 dialog.close()
 render()
 $('.scroll').scrollTo(...pos)
 toast('Сохранено · Расчёт №'+state.version+' · Сравнение в разделе «Покрытие»')
}
function modal(title,content,submit,caption='Сохранить'){
 dialog.innerHTML='<div class="bar"><h2>'+esc(title)+'</h2>'+btn('close','','close','plain','Закрыть')+'</div><form>'+content+'<div role="alert" class="error"></div>'+(submit?'<footer>'+btn('close','Отмена')+'<button class="primary">'+caption+'</button></footer>':'')+'</form>'
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 $('form').onsubmit=async ev=>{
  ev.preventDefault()
  const b=ev.submitter
  if(!submit||b?.disabled)return
  if(b)b.disabled=true
  try{await submit(Object.fromEntries(new FormData(ev.target)),structuredClone(data))}
  catch(err){$('.error').textContent=err.message;$('.error').scrollIntoView()}
  finally{if(b)b.disabled=false}
 }
}
const field=(l,name,v='',type='text',extra='required')=>'<label>'+l+'<input name="'+name+'" type="'+type+'" value="'+esc(v??'')+'" '+extra+'></label>'
const select=(l,k,o)=>'<label>'+l+'<select name="'+k+'">'+o+'</select></label>'
const opt=(k,l,v)=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(l)+'</option>'
const clock=(l,k,t)=>select(l,k,seq(25).map(i=>opt(i+16,time(i+16),t)).join(''))
const scope=(t=team,all=true)=>select('Отдел','team',teamOptions(t,all))
const spanDates=()=>'<div class="grid">'+['С','По'].map((l,i)=>field(l,'d'+i,date,'date','required min="'+dates[0]+'" max="'+dates.at(-1)+'"')).join('')+'</div>'
function interval(f){
 if(f.d0>f.d1)throw Error('Дата начала позже окончания')
 return dates.filter(d=>d>=f.d0&&d<=f.d1)
}
function editPerson(e){
 modal(e?'Карточка сотрудника':'Новый сотрудник',
 field('ФИО','name',e?.name)+scope(e?.team||team,false)+'<div class="grid">'+field('Ставка, ₽/ч','rate',e?.rate,'number','min="0" step="any"')+select('Статус','active',opt('yes','Активен',e?.active!==false?'yes':'no')+opt('no','Неактивен',e?.active===false?'no':'yes'))+clock('Доступен с','start',e?.start??16)+clock('Доступен до','end',e?.end??40)+'</div><p>Окно действует на весь период. При деактивации рабочие смены будут сняты. Закреплённые смены за пределами нового окна нужно изменить заранее.</p>'+(e?btn('schedule:'+e.id,'Открыть график','cal')+btn('delete:'+e.id,'Удалить сотрудника','','danger'):''),
 (f,x)=>{
 const p=e?x.people.find(p=>p.id===e.id):{id:crypto.randomUUID(),days:{}}
 Object.assign(p,{name:f.name.trim(),team:f.team,rate:f.rate===''?null:+f.rate,active:f.active==='yes',start:+f.start,end:+f.end})
 if(!p.active)for(const v of Object.values(p.days))if(v.status==='work')v.status='off'
 if(!e)x.people.push(p)
 return save(x)
 })
}
function showSchedule(e){
 const rows=state.result[e.team]
 modal(e.name,'<div class="bar">'+esc(e.team)+btn('person:'+e.id,'Карточка','edit')+'</div>'+btn('shift:'+e.id+':'+date,'Изменить график на период','cal')+
 '<table><thead><tr><th>Дата</th><th>Смена</th><th>Перерыв</th><th>План / факт</th></tr></thead><tbody>'+dates.map(d=>{
 const v=rows[d].shifts[e.id]
 return '<tr><td>'+fmt(d,{day:'2-digit',month:'2-digit'})+'</td><td>'+btn('shift:'+e.id+':'+d,shiftLabel(v),'','chip '+v.status)+'</td><td>'+(v.status==='work'?time(v.break)+'–'+time(v.resume):'—')+'</td><td>'+hours(v)+' / '+(e.days[d]?.fact??'—')+'</td></tr>'
 }).join('')+'</tbody></table>')
}
function shifts(e,t,d){
 const v=e?.days[d]||{status:'auto'}
 const current=e&&state.result[e.team][d].shifts[e.id]
 const a=current?.start??e?.default?.[0]??18,z=current?.end??e?.default?.[1]??36
 const b=current?.break??e?.default?.[2]??26,c=current?.resume??e?.default?.[3]??28
 modal(e?e.name:'График · '+t,(current?'<p>'+fmt(d)+' · '+shiftLabel(current)+(current.status==='work'?' · перерыв '+time(b)+'–'+time(c):'')+'</p>':'')+spanDates().replaceAll('value="'+date+'"','value="'+d+'"')+select('Статус дня','status',Object.keys(labels).map(k=>opt(k,labels[k],v.status)).join(''))+
 '<div id="work" class="grid">'+clock('Начало смены','start',a)+clock('Конец смены','end',z)+clock('Перерыв с','b',b)+clock('Перерыв до','c',c)+'</div><div id="auto" class="grid">'+clock('Доступен с','from',v.from??e?.start??16)+clock('Доступен до','to',v.to??e?.end??40)+'</div>'+
 (e?field('Факт, ч · только за первую дату','fact',v.fact,'number','min="0" max="24" step="any"')+'<p>Смена заменит прежний статус на выбранные даты. Автопланирование использует общую длительность и указанное окно.</p>':'<p>Изменятся все активные сотрудники отдела, кроме отпусков, больничных и выходных. Чтобы открыть выходной для работы, измените его в карточке сотрудника.</p>'),
 (f,x)=>{
 let n=0
 for(const day of interval(f))for(const p of x.people){
  if(e?p.id!==e.id:p.team!==t||p.active===false||['vacation','sick','off'].includes(p.days[day]?.status))continue
  const w={status:f.status,fact:e&&day===f.d0?(f.fact===''?null:+f.fact):p.days[day]?.fact}
  if(f.status==='work'){
   const prior=p.days[day]
   Object.assign(w,{start:+f.start,length:f.end-f.start,break:+f.b,pause:f.c-f.b,from:prior?.from,to:prior?.to})
  }
  if(f.status==='auto')Object.assign(w,{from:+f.from,to:+f.to})
  p.days[day]=w
  n++
 }
 if(!n)throw Error('Нет доступных сотрудников на эти даты')
 return save(x)
 })
 const status=$('[name=status]')
 status.onchange=()=>{for(const k of ['work','auto'])$('#'+k).hidden=k!==status.value}
 status.onchange()
}
function planning(){
 const r=data.rules
 modal('Автопланирование',scope()+spanDates()+select('Какие смены пересчитать','kind','<option value="open">Только свободные дни и автоназначения</option><option value="release">Также оптимизировать закреплённые смены</option>')+
 '<p>При оптимизации закреплённая смена становится доступным окном той же длины. Алгоритм выбирает перерыв и может снять лишнюю смену. Отсутствия сохраняются.</p><b>Общие правила для всех отделов и дат</b><div class="grid">'+field('Обработка звонка, с','aht',r.aht,'number','required min="1" max="7200"')+field('Загрузка, %','occupancy',r.occupancy,'number','required min="1" max="100"')+field('Новая смена, ч','length',r.length/2,'number','required min="3" max="12" step=".5"')+field('Перерыв, мин','pause',r.pause*30,'number','required min="30" max="120" step="30"')+'</div><p>Потребность = звонки за час × секунды обработки / (3600 × доля загрузки), округление вверх. Смена включает перерыв.</p>'+btn('load','Изменить прогноз звонков','chart'),
 (f,x)=>{
 const ds=interval(f)
 x.rules={aht:+f.aht,occupancy:+f.occupancy,length:f.length*2,pause:f.pause/30}
 for(const p of x.people)if(!f.team||p.team===f.team)for(const d of ds){
  const v=p.days[d]
  if(v?.status==='work'&&f.kind==='release')p.days[d]={status:'auto',from:v.start,to:v.start+v.length,length:v.length,pause:v.pause,fact:v.fact}
  else if(!v&&p.default&&p.start<=p.default[0]&&p.end>=p.default[1])
    p.days[d]={status:'auto',from:p.default[0],to:p.default[1],length:p.default[1]-p.default[0],pause:p.default[3]-p.default[2]}
 }
 return save(x)
 },'Рассчитать график')
}
function loadForecast(t=team||teams[0]){
 const daily=data.daily?.[t]?.[date]
 modal('Прогноз звонков · '+fmt(date),scope(t,false)+'<p>Источник из XLSX · дневная потребность '+esc(daily??'не задана')+'. Начальный почасовой профиль синтетический. Здесь показан текущий прогноз.</p><div class="grid hours">'+data.forecast[t][date].map((n,i)=>field(time(16+i*2),'h'+i,n,'number','required min="0" max="1000000"')).join('')+'</div>'+field('Применить коэффициент к каждому часу','factor',1,'number','required min="0" step="any"')+'<p>Пересчёт сохраняет фиксированные назначения и обновляет автоматические.</p>',
 (f,x)=>{
 x.forecast[f.team][date]=seq(12).map(i=>Math.round(f['h'+i]*f.factor))
 return save(x)
 },'Пересчитать')
 $('[name=team]').onchange=ev=>loadForecast(ev.target.value)
}
function departments(){
 modal('Управление отделами',select('Действие','idx','<option value="">Создать отдел</option>'+teams.map((t,i)=>opt(i,'Переименовать · '+t)).join(''))+field('Название','title')+'<p>У нового отдела нулевая нагрузка. Введите прогноз в разделе «Покрытие».</p>',(f,x)=>{
 const t=f.title.trim(),old=teams[f.idx]
 if(!t||teams.includes(t)||Object.hasOwn(Object.prototype,t))throw Error('Укажите уникальное название')
 x.forecast[t]=old?x.forecast[old]:Object.fromEntries(dates.map(d=>[d,seq(12).map(()=>0)]))
 if(old){
 delete x.forecast[old]
 if(x.daily?.[old]){x.daily[t]=x.daily[old];delete x.daily[old]}
 for(const p of x.people)if(p.team===old)p.team=t
 }
 return save(x)
 })
}
function importBox(){
 modal('Импорт данных','<p>Загрузите книгу по образцу или JSON из экспорта исходных данных. При сохранении текущий набор будет заменён целиком.</p><a href="/template.xlsx" download>Скачать синтетический пример XLSX</a><input type="file" accept=".xlsx,.json" required name="file">'+select('Режим','kind','<option value="all">Весь набор данных</option><option value="people">Обновить справочник по ФИО из XLSX</option>')+'<p>При обновлении справочника сохраняются графики и прогноз. Новые сотрудники добавляются, отсутствующие в файле остаются.</p>',
 async (f,x)=>{
 const excel=/\.xlsx$/i.test(f.file.name)
 let next
 if(excel)next=await request('excel',f.file)
 else{
 try{next=JSON.parse(await f.file.text())}catch{throw Error('Ожидается корректный JSON или XLSX')}
 }
 if(f.kind==='people'){
 if(!excel)throw Error('Выберите XLSX')
 for(const e of next.people){
 if(!Object.hasOwn(x.forecast,e.team))x.forecast[e.team]=Object.fromEntries(dates.map(d=>[d,seq(12).map(()=>0)]))
 const matches=x.people.filter(p=>p.name===e.name)
 if(matches.length>1)throw Error('Неоднозначное ФИО: '+e.name)
 const p=matches[0]
 if(p)Object.assign(p,{rate:e.rate,team:e.team,default:e.default,active:e.active})
 else x.people.push({...e,id:crypto.randomUUID(),days:{}})
 }
 next=x
 }
 await save(next)
 },'Импортировать')
}

function download(kind){
 const rows=[]
 for(const t of selected())for(const d of dates){
 const s=state.result[t][d]
 if(kind==='coverage')for(let i=0;i<24;i++)rows.push({team:t,date:d,start:time(i+16),end:time(i+17),callsPerHour:data.forecast[t][d][i>>1],need:s.need[i],actual:s.actual[i],deficit:s.deficit[i],excess:s.excess[i]})
 if(kind==='schedule')for(const e of data.people.filter(e=>e.team===t)){
 const v=s.shifts[e.id]
 rows.push({team:t,date:d,id:e.id,name:e.name,status:labels[v.status],start:v.start==null?null:time(v.start),end:v.end==null?null:time(v.end),breakStart:v.break==null?null:time(v.break),breakEnd:v.resume==null?null:time(v.resume),hours:hours(v),fact:e.days[d]?.fact??null})
 }
 }
 const blob=new Blob([JSON.stringify(kind==='input'?data:{version:state.version,rows},null,2)],{type:'application/json'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob)
 a.download=kind+'-v'+state.version+'.json'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
document.addEventListener('change',ev=>{
 const el=ev.target
 if(el.id==='team')team=el.value
 else if(el.id==='date'&&dates.includes(el.value))date=el.value
 else return
 render()
})
document.addEventListener('input',ev=>{
 if(ev.target.id==='search'){
 query=ev.target.value
 const cursor=ev.target.selectionStart
 render()
 $('#search').focus()
 $('#search').setSelectionRange(cursor,cursor)
 }
})
document.addEventListener('click',ev=>{
 const target=ev.target.closest('[data-a]')
 if(!target)return
 const [a,k,d]=target.dataset.a.split(':')
 const e=data.people.find(p=>p.id===k)
 switch(a){
 case 'page':page=+k;only=false;break
 case 'mode':mode=+k;break
 case 'day':page=1;date=k;only=false;break
 case 'slot':{
  if(!$('#slot'+k)){only=false;render()}
  $('#slot'+k).scrollIntoView({block:'center'})
  $('#slot'+k).querySelectorAll('td').forEach(cell=>cell.animate([{background:'#e4e6ff'},{}],1200))
  return
 }
 case 'only':only=!only;break
 case 'collapse':collapsed.has(teams[k])?collapsed.delete(teams[k]):collapsed.add(teams[k]);break
 case 'pick':return $('#date').showPicker()
 case 'prev':case 'next':{
 const ds=range(),prev=a==='prev'
 const next=dates[dates.indexOf(prev?ds[0]:ds.at(-1))+(prev?-1:1)]
 if(!next)return toast('Граница периода · '+fmt(dates[0])+' – '+fmt(dates.at(-1)))
 date=next;break
 }
 case 'teams':return departments()
 case 'person':return editPerson(e)
 case 'schedule':return showSchedule(e)
 case 'shift':return shifts(e,e.team,d)
 case 'bulk':return shifts(null,teams[k],date)
 case 'close':return dialog.close()
 case 'load':return loadForecast()
 case 'plan':return planning()
 case 'delete':return modal('Удалить сотрудника?','<p>'+esc(e.name)+' и все назначения будут удалены.</p>',(_,x)=>{x.people=x.people.filter(p=>p.id!==k);return save(x)},'Удалить')
 case 'import':return importBox()
 case 'export':return modal('Экспорт · расчёт №'+state.version,'<p>'+esc(team||'Все отделы')+' · '+fmt(dates[0])+' – '+fmt(dates.at(-1))+' · весь период по отделам</p>'+btn('download:schedule','Расписание · JSON','download')+btn('download:coverage','Покрытие · JSON','download')+btn('download:input','Исходные данные всех отделов · JSON','download'))
 case 'download':return download(k)
 }
 render()
})
request('state').then(x=>{state=x;render()}).catch(err=>{$('main').textContent='Ошибка загрузки: '+err.message})
