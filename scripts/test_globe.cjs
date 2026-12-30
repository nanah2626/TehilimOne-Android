// Use the same geometry and records as the embedded Android/web directory.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const html=fs.readFileSync('web/index.html','utf8')
const code=html.slice(html.indexOf('let globeData=/*globeData*/'),html.indexOf('function enterGlobe()'))
const json=name=>JSON.parse(fs.readFileSync('web/'+name+'.json','utf8'))
const source=[json('beth-habad'),json('earth-110m')]
const ctx=vm.createContext({source})
const run=s=>vm.runInContext(s,ctx)
run(code)
if(run('globeData!==null'))assert.equal(run('JSON.stringify(globeData)'),JSON.stringify(source))
run('const rows=globeDataFor(source[0]),mesh=globeMesh(source[1])')
assert.ok(run('mesh.land.length>150&&mesh.grid.length>30'))
assert.ok(run('new Set(rows.map(p=>p.country)).size>=100'))
assert.ok(run('rows.every(p=>{const [x,y,z]=globeCamera(p.lat,p.lon)(p.point);return Math.hypot(x,y,1-z)<1e-8})'))
assert.ok(run('globeCamera(0,179)(globeUnit(0,-179))[2]>.99'))
assert.ok(run('globeCamera(30,40)(globeUnit(-30,-140))[2]<-.99'))
assert.equal(run("globeNear(rows,32.33,34.86)[0].city"),'Netanya')
for(const term of ['נתניה','Natanya','netanya','mazouz']){
 ctx.term=term
 assert.ok(run("rows.some(p=>p.city==='Netanya'&&p.key.includes(globeKey(term)))"))
}
assert.equal(run("globeKey('JÉRUSALEM')"),'jerusalem')
console.log('PASS Beth Habad globe, offline geography, international search, city coordinates and depth')
