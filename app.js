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
const hintAttr=hint=>hint?' data-tip="'+esc(hint)+'"':''
const btn=(a,t='',i='',c='',hint='')=>'<button type="button" class="'+c+'" data-a="'+esc(a)+'"'+hintAttr(hint)+(!t&&hint?' aria-label="'+esc(hint)+'"':'')+'>'+icon(i)+t+'</button>'
const pad=x=>String(x).padStart(2,'0'), time=x=>pad(Math.floor(x/2))+':'+(x%2?'30':'00')
const seq=n=>Array.from({length:n},(_,i)=>i),sum=a=>a.reduce((x,y)=>x+y,0)
const fmt=(d,options={day:'numeric',month:'long'})=>new Date(d+'T12:00').toLocaleDateString('ru-RU',options)
const weekday=d=>(new Date(d+'T12:00').getDay()+6)%7
const flags=(a,b)=>'<div class="signal">'+(a?'<span class="bad">−'+a+'</span>':'')+(b?'<span class="good">+'+b+'</span>':'')+(!a&&!b?'<span class="good">✓</span>':'')+'</div>'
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
const local=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:1})
function compare(s){
 const base=state.baseline
 if(!base)return ''
 const initial=stats(date,base.result)
 const missing=!team&&Object.keys(base.result).length!==teams.length
 const summary=missing||!initial?'Состав отделов или дата не совпадают. Выберите общий отдел и дату.':
  'Обеспеченность '+local(initial.rate)+'% → '+local(s.rate)+'% · Нехватка '+local(sum(initial.deficit)/2)+' → '+local(sum(s.deficit)/2)+' чел.·ч · Избыток '+local(sum(initial.excess)/2)+' → '+local(sum(s.excess)/2)+' чел.·ч · На сменах '+initial.n+' → '+s.n
 return '<div class="baseline"><b>Исходный №'+base.version+' → текущий №'+state.version+'</b> '+summary+(missing||!initial?'':btn('changes','Изменения смен','right','plain'))+'</div>'
}
function changes(){
 const base=state.baseline
 const names=new Map(data.people.map(e=>[e.id,e.name]))
 const label=v=>v?shiftLabel(v)+(v.status==='work'?' · перерыв '+time(v.break)+'–'+time(v.resume):''):'Вне отдела'
 const rows=selected().map(t=>{
  const before=base.result[t][date].shifts,now=state.result[t][date].shifts
  const lines=[]
  for(const id of new Set([...Object.keys(before),...Object.keys(now)])){
   const a=label(before[id]),b=label(now[id])
   if(a!==b)lines.push('<section><b>'+esc(names.get(id)||base.names[id])+'</b><p>'+a+' → '+b+'</p></section>')
  }
  return '<h3>'+esc(t)+'</h3>'+(lines.join('')||'<p>Смены не изменились.</p>')
 }).join('')
 modal('Изменения смен · '+fmt(date),'<p>Исходный №'+base.version+' → текущий №'+state.version+'</p><div class="guide">'+rows+'</div>')
}
function pin(){
 const base=state.baseline
 modal('Зафиксировать исходный график?', '<p>Расчёт №'+state.version+' сохранится для сравнения по всем отделам и датам, в том числе после перезапуска. Смены останутся прежними.</p>'+
 (base?'<p>Это заменит исходный график №'+base.version+'.</p>':''),async ()=>{
   state=await request('baseline',JSON.stringify({version:state.version,expected:base?.version}))
   dialog.close()
   render()
   toast('Исходный график №'+state.version+' сохранён')
 },base?'Заменить исходный график':'Зафиксировать')
}
function blocks(values){
 const out=[]
 for(let i=0;i<24;i++){
  if(!values[i])continue
  const start=i
  while(i<23&&values[i+1]===values[start])i++
  out.push(time(start+16)+'–'+time(i+17)+' · '+values[start]+' чел.')
 }
 return out
}
function roster(){
 const rows=selected().map(t=>{
  const list=data.people.filter(e=>e.team===t&&state.result[t][date].shifts[e.id].status==='work')
  return '<h3>'+esc(t)+' · '+list.length+'</h3>'+list.map(e=>{
   const v=state.result[t][date].shifts[e.id]
   return '<div class="worker">'+btn('shift:'+e.id+':'+date,esc(e.name),'edit','plain')+'<span>'+shiftLabel(v)+' · перерыв '+time(v.break)+'–'+time(v.resume)+'</span></div>'
  }).join('')
 }).join('')
 modal('На сменах · '+fmt(date),'<p>Нажмите на сотрудника, чтобы изменить смену или оформить отсутствие.</p>'+rows)
}
function cards(s){
 const worst=Math.max(...s.deficit), gaps=blocks(s.deficit)
 const shortage=s.deficit.filter(Boolean).length
 const staff=data.people.filter(e=>selected().includes(e.team)&&e.active!==false).length
 const noDemand=!sum(s.need)
 const headline=noDemand?'Нет нагрузки. Проверьте прогноз звонков':worst?'Не хватает до '+worst+' чел.':'На все интервалы хватает сотрудников'
 const items=[
  ['Обеспеченность',noDemand?'—':local(s.rate)+'%',noDemand?'Нет потребности':'За выбранный день','chart','#087e91','page:1','Доля потребности, закрытая по плану за день.'],
  ['Макс. нехватка',worst+' <em>чел.</em>',worst?'За день '+local(sum(s.deficit)/2)+' чел.·ч':'Все интервалы закрыты','alert',worst?'#be3943':'#078664',worst?'gaps':'page:1','Максимум недостающих операторов за один получас.'],
  ['Время нехватки',local(shortage/2)+' <em>ч</em>',shortage+' из 24 интервалов','clock','#866024',worst?'gaps':'page:1','Время, когда не хватает хотя бы одного человека.'],
  ['На сменах',s.n+' <em>из '+staff+'</em>','Кто работает →','users','#5053d8','roster','Все сотрудники со сменой в этот день из числа активных.']
 ]
 const tiles=items.map(([l,v,d,ic,c,a,h])=>'<button class="metric" style="--c:'+c+'" data-a="'+a+'"'+hintAttr(h)+'><span class="symbol">'+icon(ic)+'</span><span class="metricText">'+l+'<b>'+v+'</b><small>'+d+'</small></span></button>').join('')
 const peak=gaps.find(x=>x.endsWith('· '+worst+' чел.'))
 const line=peak?'Максимум в '+peak.split(' · ')[0]+(gaps.length>1?' · ещё периодов нехватки '+(gaps.length-1):''):''
 const proposal=worst&&selected().map(t=>({t,option:breakOption(state.result[t][date])})).find(x=>x.option)
 const action=worst?'Варианты решения':'Разобрать баланс'
 return '<section class="summary"><div class="bar notice '+(worst||noDemand?'warn':'ok')+'"><div><b>'+fmt(date)+' · '+esc(team||'Все отделы')+' · '+headline+'</b><div>'+line+'</div></div><div class="row">'+
 (page===0?btn(worst?'gaps':'page:1',worst?'Показать дефицит':'Подробнее о покрытии','chart','plain'):btn('daily','Открыть день','cal','plain'))+
 btn('analysis',action,'right','plain')+'</div></div><div class="metrics">'+tiles+'</div>'+
 (proposal?'<div class="advice">'+btn('analysis',esc(proposal.t)+' · Проверить перенос перерыва · нехватка может уменьшиться на '+local(proposal.option.gain/2)+' чел.·ч','spark','plain')+'</div>':'')+
 '<div class="bar facts"><span>Избыток '+local(sum(s.excess)/2)+' чел.·ч · Нехватка '+local(sum(s.deficit)/2)+' чел.·ч</span>'+
 btn('pin',state.baseline?'Заменить исходный №'+state.baseline.version:'Зафиксировать исходный график','cal','plain')+'</div>'+compare(s)+'</section>'
}
function filters(){
 return '<div class="bar filters"><div class="row"><label>Отдел '+filter()+'</label><label>Дата '+dateInput()+'</label></div>'+
 (page===0?btn('load','Изменить прогноз звонков','chart','plain','Изменить нагрузку отдела на выбранную дату'):page===1?btn('load','Изменить прогноз звонков','edit','plain'):btn('teams','Управление отделами','users','plain'))+'</div>'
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
 if(auto)hint+=' · Выбрано автоматически'
 hint+=' · Нажмите для изменения'
 if(mode===2)l=c==='work'?local(hours(v)):({off:'В',sick:'Б',vacation:'О'})[c]
 if(mode===0){
   const t=i+16
   if(c==='work')c=t<v.start||t>=v.end?'':t>=v.break&&t<v.resume?'pause':'work'
   l=c==='work'||!c?'':c==='pause'?'Ⅱ':labels[c][0]
 }
 return '<td class="'+(mode&&d===date?'active':'')+'">'+btn('shift:'+e.id+':'+d,l,'','chip '+c+(auto&&mode===1&&c==='work'?' assigned':''),hint)+'</td>'
}
function calendar(s){
 const ds=range(),first=ds[0],last=ds.at(-1)
 const period=mode===0?fmt(date)+' '+date.slice(0,4):mode===2?fmt(date,{month:'long',year:'numeric'}): (first.slice(5,7)===last.slice(5,7)?+first.slice(-2):fmt(first))+' – '+fmt(last)+' '+last.slice(0,4)
 let html='<div class="bar toolbar"><div class="row">'+btn('prev','','left','square','Предыдущий период')+'<h2 class="period">'+period+'</h2>'+btn('next','','right','square','Следующий период')+'</div><div class="row"><input type="search" id="rosterSearch" aria-label="Поиск по календарю" placeholder="Найти сотрудника" value="'+esc(rosterSearch)+'"><div class="segment">'+['День','Неделя','Месяц'].map((l,i)=>btn('mode:'+i,l,'',mode===i?'on':'')).join('')+'</div></div></div>'
 html+='<div class="legend">'+Object.keys(labels).slice(0,4).map(k=>'<span><i class="'+k+'"></i>'+labels[k]+'</span>').join('')+(mode===2?'<span>Число — часы без перерыва · В выходной · О отпуск · Б больничный</span>':mode?'<span>• Автосмена</span>':'<span>Ⅱ Перерыв</span>')+'<span class="bad">− Дефицит</span><span class="good">+ Избыток</span><span class="instruction">Нажмите на смену, чтобы изменить её</span></div>'
 const matches=data.people.filter(e=>selected().includes(e.team)&&e.name.toLowerCase().includes(rosterSearch.trim().toLowerCase()))
 if(!matches.length)return html+'<div class="scroll empty">'+(rosterSearch?'Совпадений нет. Измените запрос.':'В отделе пока нет сотрудников. '+btn('person','Добавить сотрудника','plus'))+'</div>'
 const cols=mode?ds:seq(24).map(()=>date)
 html+='<div class="scroll"><table class="cal '+['day','week','month'][mode]+'" style="min-width:'+(mode===2?245+ds.length*32:mode?1100:245+24*43)+'px"><thead><tr><th>Сотрудники · '+matches.length+(mode?'':'<div class="ticks"><span>Требуется</span><span>На линии</span><span class="red">Нехватка</span><span class="blue">Избыток</span></div>')+'</th>'
 html+=cols.map((d,i)=>{
   const m=mode?stats(d):s
   const low=Math.max(...m.deficit),high=Math.max(...m.excess)
   if(mode===2){
    const tag=low?'−'+low:high?'+'+high:sum(m.need)?'✓':'·'
    const note=fmt(d)+' · макс. нехватка '+low+' чел. · макс. избыток '+high+' чел. · Открыть день'
    return '<th class="'+(d===date?'active':'')+'">'+btn('daily:'+d,fmt(d,{weekday:'short'})+'<b>'+Number(d.slice(8))+'</b><span class="'+(low?'red':high?'blue':'green')+'">'+tag+'</span>','','plain',note)+'</th>'
   }
   if(!mode){
    const a=s.deficit[i],b=s.excess[i]
    const note=slotLabel(i)+' · нужно '+s.need[i]+' · на линии '+s.actual[i]+' · не хватает '+a+' · избыток '+b
    return '<th>'+btn('day:'+date,'<span>'+time(i+16)+'</span><span>'+s.need[i]+'</span><span>'+s.actual[i]+'</span><span class="red">'+(a?'−'+a:'·')+'</span><span class="blue">'+(b?'+'+b:'·')+'</span>','','plain ticks',note)+'</th>'
   }
   const head=mode?fmt(d,{weekday:'short'})+' <b>'+Number(d.slice(8))+'</b>'+flags(Math.max(...m.deficit),Math.max(...m.excess)):time(16+i)+flags(s.deficit[i],s.excess[i])
   return '<th class="'+(mode&&d===date?'active':'')+'">'+btn('day:'+d,head,'','plain','Покрытие за '+fmt(d)+'. '+(mode?'Максимальная нехватка и максимальный избыток за день, в людях.':'Нехватка и избыток в этот получас, в людях.')+' Нажмите для детализации.')+'</th>'
 }).join('')+'</tr></thead><tbody>'
 for(const t of selected()){
  const idx=teams.indexOf(t),es=matches.filter(e=>e.team===t)
  if(!es.length)continue
  html+='<tr class="team"><td><div class="group">'+btn('collapse:'+idx,esc(t),collapsed.has(t)?'right':'down','plain',t+' · Свернуть или развернуть отдел')+'<span>'+es.length+'</span>'+btn('bulk:'+idx,'График отдела','edit','plain bulk','Изменить график всего отдела, включая скрытых поиском сотрудников')+'</div></td><td colspan="'+cols.length+'"></td></tr>'
  if(!collapsed.has(t))html+=es.map(e=>'<tr><td>'+person(e,'schedule')+'</td>'+cols.map((d,i)=>cell(e,d,i)).join('')+'</tr>').join('')
 }
 return html+'</tbody></table></div>'
}
function profile(s){
 const scale=88/Math.max(1,...s.need,...s.actual)
 const bars=seq(24).map(i=>{
  const hint=time(i+16)+' · нужно '+s.need[i]+' · на линии '+s.actual[i]+' · дефицит '+s.deficit[i]+' · избыток '+s.excess[i]
  return '<button type="button" class="pair" data-a="slot:'+i+'" data-tip="'+esc(hint)+'" aria-label="'+esc(hint)+'"><i style="height:'+s.need[i]*scale+'px"></i><i style="height:'+s.actual[i]*scale+'px;background:'+(s.deficit[i]?'#e8747a':'#24b396')+'"></i><small>'+(i%2?'':time(i+16))+'</small></button>'
 }).join('')
 return '<div class="profileChart"><div class="legend"><span><i style="--c:#7777ee"></i>Потребность</span><span><i style="--c:#24b396"></i>На линии</span><span><i style="--c:#e8747a"></i>На линии при дефиците</span></div><div class="pairs">'+bars+'</div></div>'
}
function coverage(s){
 const old=state.previous&&(team||Object.keys(state.previous.result).length===teams.length)&&stats(date,state.previous.result)
 let h='<div class="bar toolbar"><div><h2>Покрытие по получасам</h2><small>Нажмите на столбец, чтобы найти интервал в таблице</small></div>'+btn('only',only?'Показать все интервалы':'Только дефицит',only?'close':'alert',only?'primary':'')+'</div>'
 if(old)h+='<div class="strip">Расчёт №'+state.previous.version+' → №'+state.version+' &nbsp; · &nbsp; Покрытие '+old.rate+'% → '+s.rate+'% &nbsp; · &nbsp; Дефицит '+sum(old.deficit)/2+' → '+sum(s.deficit)/2+' чел.·ч &nbsp; · &nbsp; Избыток '+sum(old.excess)/2+' → '+sum(s.excess)/2+' чел.·ч</div>'
 if(only&&!s.deficit.some(Boolean))h+='<div class="strip">На выбранную дату дефицита нет. Нажмите «Показать все интервалы», чтобы увидеть весь день.</div>'
 h+=profile(s)
 const ids=seq(24).filter(i=>!only||s.deficit[i])
 h+='<div class="scroll"><table><thead><tr><th>Интервал</th><th>Звонки / час</th><th>Потребность</th><th>На линии</th><th>Дефицит</th><th>Избыток</th><th>Покрытие</th>'+(old?'<th>Было на линии</th><th>Был дефицит</th>':'')+'</tr></thead><tbody>'
 return h+ids.map(i=>'<tr id="slot'+i+'" class="'+(s.deficit[i]?'focus':'')+'"><td>'+time(16+i)+' – '+time(17+i)+'</td><td>'+sum(selected().map(t=>data.forecast[t][date][i>>1]))+'</td><td>'+s.need[i]+'</td><td>'+s.actual[i]+'</td><td class="bad">'+(s.deficit[i]||'—')+'</td><td class="good">'+(s.excess[i]||'—')+'</td><td>'+(s.need[i]?Math.round(100-100*s.deficit[i]/s.need[i]):100)+'%</td>'+(old?'<td>'+old.actual[i]+'</td><td>'+old.deficit[i]+'</td>':'')+'</tr>').join('')+'</tbody></table>'+(ids.length?'':'<div class="empty">Дефицита нет</div>')+'</div>'
}
function employees(){
 const list=data.people.filter(e=>selected().includes(e.team)&&e.name.toLowerCase().includes(query.toLowerCase()))
 return '<div class="bar toolbar"><div class="row"><input id="search" placeholder="Поиск по ФИО" value="'+esc(query)+'">'+'</div><small>Нажмите на имя, чтобы открыть карточку сотрудника</small></div><div class="scroll"><table><thead><tr><th>Сотрудники · '+list.length+'</th><th>Отдел</th><th>Ставка, ₽/ч</th><th>Доступность</th><th>'+fmt(date)+'</th><th>План / факт, ч</th><th></th></tr></thead><tbody>'+list.map(e=>{
 const v=state.result[e.team][date].shifts[e.id]
 return '<tr><td>'+person(e)+'</td><td>'+esc(e.team)+'</td><td>'+(e.rate??'—')+'</td><td>'+(e.active===false?'Неактивен':time(e.start)+'–'+time(e.end))+'</td><td>'+btn('shift:'+e.id+':'+date,shiftLabel(v),'','chip '+v.status)+'</td><td>'+hours(v)+' / '+(e.days[date]?.fact??'—')+'</td><td>'+btn('schedule:'+e.id,'График','cal','plain')+'</td></tr>'
 }).join('')+'</tbody></table></div>'
}
const hours=v=>v.status==='work'?(v.end-v.start-v.resume+v.break)/2:0
let rosterSearch=''
function render(){
 hideTip()
 data=state.data
 teams=Object.keys(data.forecast)
 dates=Object.keys(data.forecast[teams[0]]).sort()
 if(!dates.includes(date))date=dates[0]
 if(!teams.includes(team))team=''
 const s=stats(date)
 $('nav').innerHTML=['График','Покрытие','Сотрудники'].map((l,i)=>btn('page:'+i,l,['cal','chart','users'][i],page===i?'on':'')).join('')
 const actions=btn('import','Импорт','upload','','Загрузить книгу Excel или исходный JSON')+btn('export','Экспорт','download','','Скачать CSV для Excel или JSON')+
  (page===2?btn('person','Добавить сотрудника','plus','primary'):btn('plan','Рассчитать график','spark','primary','Настроить автопланирование смен и перерывов'))
 $('main').innerHTML='<div class="bar heading"><div class="title"><h1>'+titles[page]+'</h1><span class="version">Расчёт №'+state.version+'</span></div><div class="actions">'+actions+'</div></div>'+
  filters()+(page===2?'':cards(s))+'<section class="panel">'+[calendar,coverage,employees][page](s)+'</section>'
 if(page===0&&mode===2)$('.scroll').scrollLeft=Math.max(0,range().indexOf(date)*32-320)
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
async function save(next,replace=false,focusDay){
 const scroll=$('.scroll')
 const pos=[scroll.scrollLeft,scroll.scrollTop]
 state=await request('plan',JSON.stringify({data:next,version:state.version,replace}))
 if(focusDay)date=focusDay
 dialog.close()
 render()
 $('.scroll').scrollTo(...pos)
 toast('Сохранено · Расчёт №'+state.version+' · Сравнение в разделе «Покрытие»')
}
function modal(title,content,submit,caption='Сохранить'){
 hideTip()
 dialog.innerHTML='<div class="bar"><h2>'+esc(title)+'</h2>'+btn('close','','close','plain','Закрыть')+'</div><form>'+content+'<div role="alert" class="error"></div>'+(submit?'<footer>'+btn('close','Отмена')+'<button class="primary">'+caption+'</button></footer>':'')+'</form>'
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 $('form').onsubmit=async ev=>{
  ev.preventDefault()
  const b=ev.submitter
  if(!submit||b?.disabled||ev.target.dataset?.saving)return
  if(ev.target.dataset)ev.target.dataset.saving='1'
  if(b)b.disabled=true
  $('.error').textContent=''
  try{await submit(Object.fromEntries(new FormData(ev.target)),structuredClone(data),b?.value==='preview')}
  catch(err){$('.error').textContent=err.message;$('.error').scrollIntoView()}
  finally{if(b)b.disabled=false;if(ev.target.dataset)delete ev.target.dataset.saving}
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
function shifts(e,t,d,option){
 const v=e?.days[d]||{status:'auto'}
 const current=e&&state.result[e.team][d].shifts[e.id]
 const a=current?.start??e?.default?.[0]??18,z=current?.end??e?.default?.[1]??36
 const b=option?.b??current?.break??e?.default?.[2]??26,c=option?b+option.pause:current?.resume??e?.default?.[3]??28
 modal(e?e.name:'График · '+t,(current?'<p>'+fmt(d)+' · '+shiftLabel(current)+(current.status==='work'?' · перерыв '+time(current.break)+'–'+time(current.resume):'')+'</p>':'')+select('Статус дня','status',Object.keys(labels).map(k=>opt(k,labels[k],(option?'work':v.status))).join(''))+spanDates().replaceAll('value="'+date+'"','value="'+d+'"')+
 (option?'<p class="proposal">Предложен новый перерыв. Сохранение закрепит смену вручную и запустит пересчёт. Другие автосмены могут измениться.</p>':'')+
 '<div id="work" class="grid">'+clock('Начало смены','start',a)+clock('Конец смены','end',z)+clock('Перерыв с','b',b)+clock('Перерыв до','c',c)+'</div><div id="auto" class="grid">'+clock('Доступен с','from',v.from??e?.start??16)+clock('Доступен до','to',v.to??e?.end??40)+'</div>'+
 '<p id="shiftHint"></p>'+
 (e?'<details><summary>Фактически отработанные часы</summary>'+field('Факт за первую дату, ч','fact',v.fact,'number','min="0" max="24" step="any"')+'<p>Факт не влияет на плановое покрытие.</p></details>':'<p>Изменятся все активные сотрудники отдела, кроме отпусков, больничных и выходных, включая скрытых поиском.</p>')+
 '<button class="previewBtn" type="submit" value="preview">Проверить влияние на график</button><div id="impact" role="status"></div>',
 async (f,x,preview)=>{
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
 if(preview){
   const output=$('#impact'), target=e?e.team:t
   output.textContent='Проверяем…'
   try{
    const result=await request('preview',JSON.stringify({version:state.version,data:x}))
    if(output.textContent!=='Проверяем…')return
    const changes=interval(f).map(day=>{
     const before=stats(day,state.result,[target]),after=stats(day,result,[target])
     return '<div>'+fmt(day)+' · '+local(before.rate)+'% → '+local(after.rate)+'% · нехватка '+local(sum(before.deficit)/2)+' → '+local(sum(after.deficit)/2)+' чел.·ч</div>'
    })
    output.innerHTML='<b>'+esc(target)+' · до и после</b>'+changes.join('')+'<small>Изменения ещё не сохранены.</small>'
   }catch(err){output.textContent='';throw err}
   return
 }
 return save(x,false,f.d0)
 })
 const status=$('[name=status]')
 if(e)$('[name=d0]').onchange=ev=>{
  $('[name=fact]').value=e.days[ev.target.value]?.fact??''
 }
 const clearPreview=()=>{$('#impact').textContent=''}
 $('form').oninput=clearPreview
 $('form').onchange=clearPreview
 status.onchange=()=>{
  $('#shiftHint').textContent=status.value==='work'?'Оставьте минимум час работы с каждой стороны перерыва.':status.value==='auto'?'Система подберёт смену в пределах доступных часов.':'На выбранные даты смен не будет.'
  for(const k of ['work','auto'])$('#'+k).hidden=k!==status.value}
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
 modal('Импорт данных','<p>Загрузите книгу по образцу или JSON из экспорта исходных данных. При сохранении текущий набор будет заменён целиком. Полная замена и восстановление демоданных сбросят исходный график.</p><a href="/template.xlsx" download>Скачать синтетический пример XLSX</a><input type="file" accept=".xlsx,.json" required name="file">'+select('Режим','kind','<option value="all">Весь набор данных</option><option value="people">Обновить справочник по ФИО из XLSX</option>')+'<p>При обновлении справочника сохраняются графики и прогноз. Новые сотрудники добавляются, отсутствующие в файле остаются.</p>'+btn('demo','Восстановить демоданные'),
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
 await save(next,f.kind!=='people')
 },'Импортировать')
}

const slotLabel=i=>time(i+16)+'–'+time(i+17)
function balance(s){
 const loss=sum(s.deficit)/2,extra=sum(s.excess)/2,net=extra-loss
 const reason=loss&&extra?'Избыток в другое время или в другом отделе не закрывает дефицит.':
  loss?'В выбранных отделах нет интервалов с запасом. Проверьте доступность сотрудников.':
  !sum(s.need)?'Потребность равна нулю. Проверьте прогноз звонков.':
  extra?'Потребность закрыта. Проверьте интервалы с избытком.':'Во всех интервалах график совпадает с потребностью.'
 return '<div class="balance"><div><b>Баланс за день &nbsp; '+(net>0?'+':'')+local(net)+' чел.·ч</b> <span>('+local(extra)+' − '+local(loss)+')</span></div><div>'+reason+'</div>'+
 btn('analysis','Разобрать баланс','right','plain','Показать расчёт по отделам и варианты действий')+'</div>'
}
// Compare whole breaks within one team, keeping at least one hour on each side.
function breakOption(row){
 let best
 for(const [id,v] of Object.entries(row.shifts)){
  if(v.status!=='work')continue
  const pause=v.resume-v.break
  for(let b=v.start+2;b+pause<=v.end-2;b++){
   let gain=0,safe=true
   for(let j=0;j<pause;j++){
    const old=v.break+j,next=b+j
    if((old<b||old>=b+pause)&&row.deficit[old-16])gain++
    if((next<v.break||next>=v.resume)&&!row.excess[next-16])safe=false
   }
   const distance=Math.abs(b-v.break)
   if(safe&&gain&&(!best||gain>best.gain||gain===best.gain&&distance<best.distance))
    best={id,v,b,pause,gain,distance}
  }
 }
 return best
}
function analysis(){
 const s=stats(date), total=sum(s.need)/2, loss=sum(s.deficit)/2
 const detail=selected().map(t=>{
  const r=state.result[t][date]
  const peak=Math.max(...r.deficit),spare=Math.max(...r.excess)
  const option=peak&&spare&&breakOption(r)
  let advice=!peak?'Нехватки нет.':!spare?'Проверьте доступные смены и отсутствия. В этом отделе нет запаса для переноса перерыва.':
   'Подходящего переноса одного перерыва не найдено. Проверьте время начала и окончания смен.'
  if(option){
   const {id,v,b,pause,gain}=option
   const e=data.people.find(p=>p.id===id)
   advice='Проверьте перенос перерыва для <b>'+esc(e.name)+'</b> с '+time(v.break)+'–'+time(v.resume)+' на <b>'+time(b)+'–'+time(b+pause)+'</b>. При остальных неизменных сменах дефицит уменьшится на '+local(gain/2)+' чел.·ч. Согласуйте перенос и проверьте результат после пересчёта.'+
    btn('suggest:'+id,'Проверить в смене','edit')
  }
  if(peak)advice+=btn('resolve:'+teams.indexOf(t),'Открыть смены отдела','cal','plain')
  return '<section><b>'+esc(t)+'</b><p>'+(peak?'Не хватает до '+peak+' чел. в '+slotLabel(r.deficit.indexOf(peak))+'. ':'')+(spare?'Запас до '+spare+' чел. в '+slotLabel(r.excess.indexOf(spare))+'.':'')+'</p>'+advice+'</section>'
 }).join('')
 modal('Баланс за день · '+fmt(date),'<div class="guide"><section><b>'+local(sum(s.excess)/2)+' избытка − '+local(loss)+' дефицита = '+local(sum(s.excess)/2-loss)+' чел.·ч</b><p>Каждый получас считаем отдельно по отделам. Два оператора за полчаса дают один человеко-час. '+(total?'Закрыто '+local(total-loss)+' из '+local(total)+' чел.·ч потребности ('+local(s.rate)+'%).':'При нулевой потребности покрытие принято за 100%. Проверьте прогноз.')+'</p></section>'+detail+'</div>'+btn('help','Инструкция супервизора','','plain'))
}
const manual=[
 ['Сохраните точку сравнения','Нажмите «Зафиксировать исходный график». Сравнение за выбранный день останется после нескольких изменений. «На сменах» открывает список работающих. В форме смены можно проверить влияние правки без сохранения.'],
 ['Выберите отдел и дату','На вкладке «График» проверьте фильтры над карточками. Даже в режиме «Неделя» или «Месяц» карточки относятся к одному дню. Поиск по ФИО скрывает строки, но не меняет итоги.'],
 ['Найдите проблемный получас','Нажмите «Показать дефицит». В «Покрытии» сравните потребность с числом людей на линии по плану, за вычетом перерывов. Нажмите столбец диаграммы, чтобы перейти к строке. Пик спроса и наибольшая нехватка могут приходиться на разное время.'],
 ['Разберите баланс','Нажмите «Варианты решения» или «Разобрать баланс». Найдите отдел с нехваткой и время, когда есть запас. В разных отделах плюс и минус возможны даже в один получас. В заголовках недели и месяца показаны максимальные отклонения в людях, а в карточках — суммы за день в человеко-часах.'],
 ['Проверьте перенос перерыва','Если есть вариант, нажмите «Проверить в смене». Проверьте ФИО, дату и новые часы, согласуйте перенос. До и после перерыва нужен минимум час работы. «Сохранить» закрепит смену вручную. «Отмена» оставит график без изменений.'],
 ['Если перенос не помогает','Откройте «График» → «День». Проверьте отсутствия и доступность. Нажмите ячейку сотрудника, задайте статус и даты. Для подбора смены выберите «Автопланирование» и укажите доступные часы. «График отдела» затрагивает и скрытых поиском сотрудников.'],
 ['Пересчитайте график','Сохранение уже обновляет покрытие. Для подбора смен нажмите «Рассчитать график». Начните с режима «Только свободные дни и автоназначения». Оптимизация закреплённых смен может снять смену. Общие правила действуют на все даты и отделы.'],
 ['Сравните результат','В «Покрытии» сравните текущий и предыдущий расчёты после каждого изменения. Проверьте, уменьшился ли дефицит, затем нажмите «Показать все интервалы», если включён фильтр. Проверьте соседние часы и остальные отделы. Если людей всё ещё мало, передайте руководителю отдел, дату, время и число недостающих операторов.'],
 ['Сохраните отчёт и копию данных','В «Экспорте» выберите период и скачайте CSV «График смен» и «Покрытие по получасам». Фильтр дефицита не сокращает отчёт. Перед массовыми правками или импортом сохраните «Исходные данные · JSON». Для восстановления используйте «Импорт» → «Весь набор данных». Это заменит данные всех отделов.']
]
function guide(){
 modal('Как пользоваться «Планировщиком людей»','<h3>Инструкция супервизора</h3><div class="guide">'+manual.map(([title,desc],i)=>'<section><b>'+(i+1)+'. '+title+'</b><p>'+desc+'</p></section>').join('')+'</div>'+btn('close','Понятно','','primary'))
}
let tipTarget
function hideTip(){
 $('#tip').hidden=true
 tipTarget=null
}
function showTip(ev){
 const el=ev.target.closest('[data-tip]')
 if(!el||dialog.open)return hideTip()
 if(el===tipTarget)return
 tipTarget=el
 const tip=$('#tip')
 tip.textContent=el.dataset.tip
 tip.hidden=false
 const box=el.getBoundingClientRect()
 const left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,box.left+(box.width-tip.offsetWidth)/2))
 const top=box.top>tip.offsetHeight+14?box.top-tip.offsetHeight-8:box.bottom+8
 tip.style.left=left+'px'
 tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,top))+'px'
}
document.addEventListener('pointerover',ev=>{if(ev.pointerType!=='touch')showTip(ev)})
document.addEventListener('pointerout',ev=>{if(tipTarget&&!tipTarget.contains(ev.relatedTarget))hideTip()})
document.addEventListener('focusin',showTip)
document.addEventListener('focusout',hideTip)
document.addEventListener('scroll',hideTip,true)
document.addEventListener('keydown',ev=>{if(ev.key==='Escape')hideTip()})

const columns={
 schedule:{team:'Отдел',date:'Дата',id:'ID',name:'ФИО',status:'Статус',start:'Начало смены',end:'Конец смены',breakStart:'Начало перерыва',breakEnd:'Конец перерыва',hours:'План, ч',fact:'Факт, ч'},
 coverage:{team:'Отдел',date:'Дата',start:'Начало',end:'Конец',callsPerHour:'Звонки за час',need:'Потребность',actual:'На линии',deficit:'Дефицит',excess:'Избыток',percent:'Покрытие, %'}
}
function csvCell(value){
 if(value==null)return ''
 if(typeof value==='number')return String(value).replace('.',',')
 const text=String(value)
 // Escape quotes and prevent Excel from evaluating imported names as formulas.
 return '"'+(/^\s*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"'
}
function csvReport(kind,rows){
 const fields=Object.keys(columns[kind])
 const line=values=>values.map(csvCell).join(';')
 return '\uFEFF'+[line(['Расчёт',...Object.values(columns[kind])]),
  ...rows.map(row=>line([state.version,...fields.map(k=>row[k])]))].join('\r\n')+'\r\n'
}
function exportBox(){
 const ds=page===0?range():[date]
 const caption=arr=>arr[0]===arr.at(-1)?arr[0]:arr[0]+' — '+arr.at(-1)
 modal('Экспорт · расчёт №'+state.version,
  '<p>'+esc(team||'Все отделы')+' · Отчёты включают все строки выбранных отделов, независимо от поиска и фильтра дефицита.</p>'+
  select('Период отчётов','period',opt('all','Весь период · '+caption(dates),'all')+
   (ds.length>1?opt('view','На экране · '+caption(ds)):'')+opt('day','Выбранный день · '+date))+
  ['schedule','coverage'].map(k=>'<div class="report"><b>'+(k==='schedule'?'График смен':'Покрытие по получасам')+'</b>'+
    btn('download:'+k+':csv','CSV','download','primary')+btn('download:'+k,'JSON','','')+'</div>').join('')+
  '<p>CSV для Excel · UTF-8, разделитель — точка с запятой.</p><hr>'+
  btn('download:input','Исходные данные · JSON','download')+'<p>Для повторного импорта. Все отделы и даты.</p>')
}
function download(kind,format='json'){
 const period=$('[name=period]')?.value
 const scopeDays=period==='day'?[date]:period==='view'?range():dates
 const rows=[]
 for(const t of selected())for(const d of scopeDays){
  const s=state.result[t][d]
  if(kind==='coverage')for(let i=0;i<24;i++)rows.push({
   team:t,date:d,start:time(i+16),end:time(i+17),callsPerHour:data.forecast[t][d][i>>1],
   need:s.need[i],actual:s.actual[i],deficit:s.deficit[i],excess:s.excess[i],
   percent:s.need[i]?Math.round(100-100*s.deficit[i]/s.need[i]):100
  })
  if(kind==='schedule')for(const e of data.people.filter(e=>e.team===t)){
   const v=s.shifts[e.id]
   rows.push({team:t,date:d,id:e.id,name:e.name,status:labels[v.status],start:v.start==null?null:time(v.start),end:v.end==null?null:time(v.end),breakStart:v.break==null?null:time(v.break),breakEnd:v.resume==null?null:time(v.resume),hours:hours(v),fact:e.days[d]?.fact??null})
  }
 }
 const csv=format==='csv'
 const content=csv?csvReport(kind,rows):JSON.stringify(kind==='input'?data:{version:state.version,rows},null,2)
 const blob=new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob)
 const suffix=kind==='input'?'':'-'+scopeDays[0]+'_'+scopeDays.at(-1)
 a.download=kind+suffix+'-v'+state.version+'.'+format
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
 const id=ev.target.id
 if(id==='search'||id==='rosterSearch'){
 if(id==='search')query=ev.target.value
 else rosterSearch=ev.target.value
 const cursor=ev.target.selectionStart
 render()
 $('#'+id).focus()
 $('#'+id).setSelectionRange(cursor,cursor)
 }
})
document.addEventListener('click',ev=>{
 if(!state)return
 hideTip()
 const target=ev.target.closest('[data-a]')
 if(!target)return
 const [a,k,d]=target.dataset.a.split(':')
 const e=data.people.find(p=>p.id===k)
 switch(a){
 case 'roster':return roster()
 case 'changes':return changes()
 case 'pin':return pin()
 case 'daily':case 'resolve':
  if(a==='resolve')team=teams[+k]
  else if(k)date=k
  page=0;mode=0;rosterSearch='';collapsed.clear();dialog.close();break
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
 case 'gaps':page=1;only=true;break
 case 'help':return guide()
 case 'analysis':return analysis()
 case 'suggest':{
  const option=breakOption(state.result[e.team][date])
  if(option?.id!==k)return analysis()
  return shifts(e,e.team,date,option)
 }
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
 case 'demo':return modal('Восстановить демоданные?', '<p>Текущий график, сотрудники, правила и прогноз всех отделов будут заменены примером. Исходный график сравнения будет сброшен. Чтобы сохранить копию, нажмите «Отмена» и выберите «Экспорт» → «Исходные данные · JSON».</p>',async ()=>{
  const sample=await request('demo')
  await save(sample,true)
  page=0;mode=1;only=false;team='';date='2026-12-15';query=rosterSearch='';collapsed.clear()
  render()
 },'Восстановить')
 case 'import':return importBox()
 case 'export':return exportBox()
 case 'download':return download(k,d)
 }
 render()
})
request('state').then(x=>{state=x;render()}).catch(err=>{$('main').textContent='Ошибка загрузки: '+err.message})
