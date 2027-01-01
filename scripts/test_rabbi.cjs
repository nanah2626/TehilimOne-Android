// Exercise the production calendar, hebrew-only fallback, offline catalogue and direct URLs.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict')
const html=fs.readFileSync('web/index.html','utf8')
const data=name=>JSON.parse(fs.readFileSync(name,'utf8'))
const catalogue=data('web/rabbi.json'),cal=data('web/dates.json')
const ctx=vm.createContext({window:{addEventListener(){}},document:{getElementById(){}},catalogue,cal})
const run=s=>vm.runInContext(s,ctx)
run(html.split('<script>')[1].split('zoom(0);refresh()')[0])
assert.deepEqual(JSON.parse(run('JSON.stringify(rabbiWeeks)')),catalogue,'Missing embedded links')
const ids=new Set()
for(const row of Object.values(catalogue)){
 assert.ok(row.label && row.he && row.intro)
 assert.equal(row.days.length,7)
 for(const [id,topic] of row.days){
  assert.ok(topic.trim())
  assert.match(id,/^[A-Za-z0-9_-]{11}$/)
  assert.ok(!ids.has(id),'Repeated video '+id)
  ids.add(id)
 }
}
assert.equal(ids.size,420)
const covered=new Set()
let count=0
run('dates=cal')
for(const region of ['IL','world']){
 run('city=defaults['+(region==='IL'?0:2)+']')
 for(let date='2020-01-04';date<'2041-01-01';date=ctx.shiftedDay(date,7)){
  const week=ctx.rabbiWeek(date)
  assert.ok(week,region+' '+date)
  assert.equal(week.sat,date)
  assert.equal(new Set(week.days.map(d=>d.id)).size,7)
  for(const day of week.days)covered.add(day.reading.label)
  count++
 }
 for(const par of cal[region].filter(e=>e.category==='parashat')){
  const portions=ctx.rabbiPortions(par,par.date,region==='IL')
  assert.equal(portions.join('-'),par.title.replace(/^Parashat /,'').replace(/[’']/g,''),par.date)
  assert.equal(ctx.rabbiWeek(par.date).double,portions.length===2)
 }
}
assert.equal(covered.size,Object.keys(catalogue).length)
const label=day=>ctx.rabbiWeek(day).label
assert.equal(label('2027-06-12'),'Chavouot')
assert.equal(label('2027-07-17'),'‘Houkat – Balak')
assert.equal(ctx.rabbiWeek('2027-07-17').days.map(x=>x.reading.label).join('/'),'‘Houkat/‘Houkat/‘Houkat/‘Houkat/Balak/Balak/Balak')
run('city=defaults[0]')
assert.equal(label('2027-06-12'),'Nasso')
assert.equal(label('2027-07-17'),'Balak')
for(let i=0;i<7;i++){
 const date=ctx.shiftedDay('2026-12-27',i)
 ctx.date=date
 run('civil=key=date')
 const url='https://www.youtube.com/watch?v='+catalogue.Shemot.days[i][0]
 assert.equal(label(date),'Chémot')
 assert.ok(run('rabbiView()').includes('href="'+url+'"'))
 assert.ok(run('rabbiCard()').includes(catalogue.Shemot.days[i][1]))
}
assert.equal(label('2027-01-03'),'Vaéra')
run("civil='2027-01-02';times=localSchedule(civil,city).times;Date.now=()=>Date.parse(times.sunset)-1;key=effective()")
assert.match(run('rabbiView()'),/Chémot/)
run("Date.now=()=>Date.parse(times.sunset);key=effective()")
assert.match(run('rabbiView()'),/Vaéra/)
run("manual=civil;key=effective()")
assert.match(run('rabbiView()'),/Chémot/)
assert.equal(ctx.rabbiWatch('bad&list=xx'),'')
run("window.location={hostname:'appassets.androidplatform.net'}")
assert.match(run('rabbiView()'),/Copier le lien YouTube/)
assert.doesNotMatch(run('rabbiView()'),/<iframe|href="https:\/\/www.youtube/)
const local=[2026,2027,2028].flatMap(y=>data('cloudflare/netanya-'+y+'.json').items.filter(e=>e.category==='parashat'))
const expected=local.map(e=>label(e.date))
ctx.local=local
run('dates=null;events=local')
local.forEach((e,i)=>assert.equal(label(e.date),expected[i],e.hebrew))
run("events=[];key=civil='2027-01-02';pending=false")
assert.match(run('rabbiView()'),/Réessayer/)
console.log('PASS JEM:',ids.size,'unique videos,',count,'regional Saturdays,',local.length,'Netanya readings, sunset and Android fallback')
