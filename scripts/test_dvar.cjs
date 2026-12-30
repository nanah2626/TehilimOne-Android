// Check the real bundled reader, weekly calendar and both generations of Android.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const html=fs.readFileSync('web/index.html','utf8')
const code=html.split('<script>')[1].split('zoom(0);refresh()')[0]
const rows=JSON.parse(fs.readFileSync('web/dvar.json','utf8'))
const cal=fs.existsSync('web/dates.json')?JSON.parse(fs.readFileSync('web/dates.json','utf8')):null
const status={},pause={}
class Audio{
 play(){return Promise.resolve()} pause(){} load(){} removeAttribute(){this.src=''}
}
const ctx=vm.createContext({window:{addEventListener(){}},document:{getElementById:id=>({status,pause})[id],
 body:{classList:{add(){},remove(){}}},querySelector:()=>null},Audio,rows,cal})
const run=s=>vm.runInContext(s,ctx)
run(code)
if(run('dvarStudies.length'))assert.equal(run('JSON.stringify(dvarStudies)'),JSON.stringify(rows))
else run('dvarStudies=rows')
run("civil=key='2026-12-30';page='dvar';pending=false")
assert.ok(rows.length>=53)
assert.equal(rows.filter(r=>r.book!=='fetes').length,47)
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
for(const row of rows){
 assert.match(row.id,/^[a-z-]+$/)
 assert.match(row.source,/^https:\/\/chabadpedia\.net\/fr\/[-A-Za-z0-9_%]+$/)
 ctx.id=row.id
 const screen=run('dvarChoice=id;dvarView()')
 assert.ok(screen.includes(row.title)&&screen.includes(row.question)&&screen.includes(row.source))
 if(row.book!=='fetes')assert.ok(screen.includes('https://dvarmalkhout.netlify.app/'+row.book+'/'+row.id+'.pdf'))
}
run("dvarChoice='';events=[]")
assert.match(run('dvarView()'),/Choisir une étude/)
let checked=0
if(cal){
 run('dates=cal')
 for(const region of ['IL','world']){
  run('city=defaults['+(region==='IL'?0:2)+']')
  for(let d=new Date('2020-01-04T12:00Z');d.getUTCFullYear()<=2040;d.setUTCDate(d.getUTCDate()+7)){
   const day=d.toISOString().slice(0,10),week=ctx.dvarWeek(day)
   assert.ok(week.ids.length&&week.ids.every(id=>rows.some(row=>row.id===id)),region+' '+day)
   checked++
  }
 }
 assert.equal(ctx.dvarWeek('2027-06-12').ids.join(),'chavouot')
 assert.equal(ctx.dvarWeek('2027-07-17').ids.join(),'houkat,balak')
 run('city=defaults[0]')
 assert.equal(ctx.dvarWeek('2027-06-12').ids.join(),'nasso')
 assert.equal(ctx.dvarWeek('2027-07-17').ids.join(),'balak')
 assert.equal(ctx.dvarWeek('2026-12-30').ids.join(),'chemot')
 assert.equal(ctx.dvarWeek('2027-01-02').ids.join(),'chemot')
 assert.equal(ctx.dvarWeek('2027-01-03').ids.join(),'vaera')
 const fallback=[2026,2027,2028].flatMap(y=>JSON.parse(fs.readFileSync('cloudflare/netanya-'+y+'.json','utf8')).items.filter(e=>e.category==='parashat'))
 const expected=fallback.map(e=>ctx.dvarWeek(e.date).ids.join())
 ctx.fallback=fallback
 run('dates=null;events=fallback')
 fallback.forEach((e,i)=>assert.equal(ctx.dvarWeek(e.date).ids.join(),expected[i],e.hebrew))
}
run("events=[{date:'2027-01-02',category:'parashat',hebrew:'פרשת שמות'}]")
assert.match(run('dvarView()'),/chemot\/chemot.pdf/)
run('playDvar()')
assert.equal(run('recorded.src'),'/audio/fr/dvar/chemot.mp3?v=siwis2')
assert.match(status.textContent,/Dvar Malkhout · Chémot/)
run('toggleAudio()');assert.equal(pause.textContent,'Reprendre')
run('toggleAudio();recorded.onended()');assert.equal(status.textContent,'Lecture terminée')
run("window.location={hostname:'appassets.androidplatform.net'}")
assert.match(run('dvarView()'),/Copier le lien/)
run('playDvar()')
assert.match(run('recorded.src'),/^https:\/\/tehilim-one\.chalomraba\.workers\.dev\/audio\/fr\/dvar\/chemot\.mp3/)
run('stopAudio()')
console.log('PASS Dvar Malkhout:',rows.length,'studies,',checked,'regional Saturdays, Netanya, booklet links, playback and legacy Android')
