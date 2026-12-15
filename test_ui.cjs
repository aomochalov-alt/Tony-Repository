// Run against a temporary local server. No browser, no writes to the original project.
const {spawn}=require('node:child_process')
const fs=require('node:fs')
const vm=require('node:vm')
const assert=require('node:assert/strict')
const temp=fs.mkdtempSync('./ui-test-')
const files=['server.py','excel.py','planner.py','app.js','index.html','style.css','demo.py']
for(const file of files)fs.copyFileSync(file,temp+'/'+file)
const proc=spawn(process.env.PYTHON||'python3',['server.py','--port','0'],{cwd:temp,stdio:['ignore','pipe','inherit']})
proc.stdout.once('data',async buf=>{
 const base=buf.toString().trim()
 const elements={},events={},exports=[]
 const document={
  querySelector:k=>elements[k]??={scrollTo(){},close(){},showModal(){},scrollIntoView(){}},
  addEventListener:(k,fn)=>events[k]=fn,
  createElement:()=>({click(){}})
 }
 const ctx=vm.createContext({
  document,fetch:(url,opts)=>fetch(base+url,opts),structuredClone,crypto,
  clearTimeout,setTimeout:()=>{},Blob,URL:{createObjectURL:blob=>exports.push(blob)},
  FormData:class{constructor(form){return Object.entries(form)}}
 })
 const run=code=>vm.runInContext(code,ctx)
 const click=a=>events.click({target:{closest:()=>({dataset:{a}})}})
 const submit=async (fields,value)=>{
  await elements.form.onsubmit({submitter:{value},target:fields,preventDefault(){}})
  assert.ok(!elements['.error']?.textContent,elements['.error']?.textContent)
 }
 try{
  for(const path of ['/','/style.css'])assert.equal((await fetch(base+path)).status,200)
  await run(await (await fetch(base+'/app.js')).text())
  assert.match(elements.main.innerHTML,/График смен/)
  assert.match(run('balance({deficit:[44],excess:[50],need:[408]})'),/\+3 чел/)
  assert.match(run('balance({deficit:[0],excess:[0],need:[0]})'),/Потребность равна нулю/)
  click('analysis')
  assert.match(elements.dialog.innerHTML,/Баланс за день/)
  click('close')
  const suggestion=slots=>run(`breakOption({shifts:{a:{status:'work',start:16,end:32,break:24,resume:26}},deficit:seq(24).map(i=>+(i===8)),excess:seq(24).map(i=>+[${slots}].includes(i))})`)
  assert.equal(suggestion([10]).b,25)
  assert.equal(suggestion([11]),undefined)
  assert.equal(suggestion([0,1]),undefined)
  assert.equal(suggestion([11,12]).gain,1)
  for(const [mode,count] of [[0,24],[1,7],[2,31]]){
   click('mode:'+mode)
   assert.equal(elements.main.innerHTML.match(/data-a="shift:/g).length,count*50)
  }
  assert.match(elements.main.innerHTML,/1237px/)
  click('daily:2026-12-15')
  assert.match(elements.main.innerHTML,/Требуется/)
  assert.match(elements.main.innerHTML,/На линии/)
  click('roster')
  assert.match(elements.dialog.innerHTML,/На сменах/)
  click('close')
  click('pin')
  await submit({})
  assert.equal(run('state.baseline.version'),1)
  click('day:2026-12-15')
  assert.match(elements.main.innerHTML,/08:00 – 08:30/)
  click('load')
  const f={team:'Отдел А',factor:'2'}
  for(let i=0;i<12;i++)f['h'+i]='100'
  await submit(f)
  assert.match(elements.main.innerHTML,/Расчёт №1 → №2/)
  click('page:2')
  click('person')
  await submit({name:'Тест',team:'Отдел А',rate:'0',active:'yes',start:16,end:40})
  const id=run('data.people.at(-1).id')
  click('schedule:'+id)
  click('shift:'+id+':2026-12-15')
  const dates={d0:'2026-12-15',d1:'2026-12-15'}
  await submit({...dates,status:'sick',fact:'0'},'preview')
  assert.match(elements['#impact'].innerHTML,/до и после/)
  assert.equal((await (await fetch(base+'/api/state')).json()).version,3)
  await submit({...dates,status:'sick',fact:'0'})
  click('page:0')
  click('bulk:0')
  await submit({...dates,status:'auto',from:16,to:40})
  click('plan')
  await submit({...dates,team:'Отдел А',kind:'release',aht:300,occupancy:85,length:8,pause:30})
  click('export')
  for(const k of ['coverage','schedule','input'])click('download:'+k)
  const [coverage,schedule,input]=await Promise.all(exports.map(async b=>JSON.parse(await b.text())))
  assert.equal(coverage.version,6)
  assert.match(elements.main.innerHTML,/Исходный №1 → текущий №6/)
  click('changes')
  assert.match(elements.dialog.innerHTML,/Больничный/)
  click('export')
  assert.equal(schedule.rows.length,51*35)
  assert.equal(coverage.rows.length,3*35*24)
  assert.equal(input.people.at(-1).rate,0)
  assert.equal(schedule.rows.find(r=>r.id===id&&r.date===dates.d0).status,'Больничный')
  const check=await (await fetch(base+'/api/state')).json()
  for(const row of coverage.rows){
   const t=row.start.split(':').map(Number)
   const idx=t[0]*2+t[1]/30-16
   for(const k of ['need','actual','deficit','excess'])assert.equal(row[k],check.result[row.team][row.date][k][idx])
  }
  // Parse both Excel-oriented CSVs independently of the frontend serializer.
  for(const k of ['coverage','schedule'])click('download:'+k+':csv')
  assert.match(elements.dialog.innerHTML,/Период отчётов/)
  for(const [j,obj] of [coverage,schedule].entries()){
   const bytes=Buffer.from(await exports[j+3].arrayBuffer())
   assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf')
   const script=[
    'import csv, json, sys, io',
    'r=csv.reader(io.StringIO(sys.stdin.buffer.read().decode("utf-8-sig")),delimiter=";")',
    'print(json.dumps(list(r)))'
   ].join('\n')
   const parsed=require('node:child_process').spawnSync(process.env.PYTHON||'python3',['-c',script],{input:bytes,maxBuffer:5000000})
   assert.equal(parsed.status,0)
   const [header,...lines]=JSON.parse(parsed.stdout)
   assert.equal(header[0],'Расчёт')
   assert.equal(lines.length,obj.rows.length)
   lines.forEach((cols,i)=>{
    const expected=[obj.version,...Object.values(obj.rows[i])].map(v=>typeof v==='number'?String(v).replace('.',','):v??'')
    assert.deepEqual(cols,expected)
   })
  }
  assert.equal(run(`csvCell('Тест; "ФИО"')`),'"Тест; ""ФИО"""')
  assert.equal(run(`csvCell('=1+1')`),'"\'=1+1"')
  assert.equal(run('csvCell(7.5)'),'7,5')
  assert.equal(run('csvCell(null)'),'')
  assert.equal(run('csvCell(0)'),'0')
  click('close')
  events.change({target:{id:'team',value:'Отдел А'}})
  click('mode:1')
  click('export')
  run("$('[name=period]').value='day'")
  click('download:coverage:csv')
  assert.equal((await exports.at(-1).text()).trim().split('\r\n').length,25)
  run("$('[name=period]').value='view'")
  click('download:coverage:csv')
  assert.equal((await exports.at(-1).text()).trim().split('\r\n').length,169)
  click('close')
  click('help')
  assert.match(elements.dialog.innerHTML,/Как пользоваться/)
  click('close')
  click('gaps')
  assert.match(elements.main.innerHTML,/Показать все интервалы/)
  click('import')
  assert.match(elements.dialog.innerHTML,/Восстановить демоданные/)
  click('demo')
  assert.match(elements.dialog.innerHTML,/будут заменены/)
  await submit({})
  assert.equal(run('state.baseline'),undefined)
  assert.equal(run('data.people.length'),50)
  assert.equal(run("stats(date,state.result,['Отдел А']).rate"),98.8)
  events.change({target:{id:'team',value:'Отдел А'}})
  events.change({target:{id:'date',value:'2026-12-01'}})
  assert.equal(run('stats(date).rate'),98.9)
  click('analysis')
  assert.match(elements.dialog.innerHTML,/Восток Артур/)
  const suggestionId=elements.dialog.innerHTML.match(/data-a="suggest:([^"]+)"/)[1]
  click('suggest:'+suggestionId)
  const shift=run('state.result[team][date].shifts['+JSON.stringify(suggestionId)+']')
  const transfer={d0:'2026-12-01',d1:'2026-12-01',status:'work',start:shift.start,end:shift.end,b:28,c:30,fact:''}
  await submit(transfer,'preview')
  assert.match(elements['#impact'].innerHTML,/100%/)
  assert.equal(run('stats(date).rate'),98.9)
  await submit(transfer)
  assert.equal(run('stats(date).rate'),100)
  assert.equal(run('sum(stats(date).deficit)'),0)
  console.log('UI logic, HTTP, CSV and JSON checks passed')

 }finally{
  proc.kill()
  proc.once('exit',()=>fs.rmSync(temp,{recursive:true}))
 }
})
