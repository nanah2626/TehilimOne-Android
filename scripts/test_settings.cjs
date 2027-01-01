const vm=require('node:vm'),assert=require('node:assert/strict'),html=require('fs').readFileSync('web/index.html','utf8')
const code=html.slice(html.indexOf("let checking="),html.indexOf("const earthMask="))+html.slice(html.indexOf("async function syncLessons("),html.indexOf("const psPages="))
async function test(status,expected){
 const storage={city:'Netanya',size6:32},lessons={},text={ref:'ref',text:'text'},calls=[]
 let reloaded=false
 const ctx=vm.createContext({page:'settings',queue:[],render:()=>{},window:{location:{hostname:status==='web'?'example.com':'appassets.androidplatform.net'},TogetherVoice:status==='legacy'?{}:{installedVersion:()=>'0.12.0'}},location:{reload(){reloaded=true}},esc:String,AbortSignal,load:(k,v)=>storage[k]??v,save:(k,v)=>storage[k]=v,$:()=>null,lessons,fetch:async path=>{
 calls.push(path)
 if(status==='offline')throw Error()
 return {ok:true,json:async()=>path.startsWith('/lessons')?{'2026-12-16':{torahreading:text,tanya:text}}:path.includes('android-update')?{htmlSha256:'f'.repeat(64)}:status}
 }})
 const run=s=>vm.runInContext(s,ctx)
 run(code);await Promise.all([run('checkConfig()'),run('checkConfig()')])
 assert.match(run('settings()'),expected);assert.equal(calls.filter(c=>c.startsWith('/lessons')).length,1)
 assert.equal(storage.city,'Netanya');assert.equal(storage.size6,32)
 if(status==='ready'||status==='web'){await run('checkConfig()');assert.ok(reloaded)}
 if(status==='offline'||status==='busy')assert.ok(!storage.lastConfigCheck)
 console.log('PASS',status)
}
;(async()=>{for(const [s,re] of Object.entries({busy:/instant/,current:/Configuration à jour/,apk:/version Android est disponible/,ready:/Appliquer la mise à jour/,offline:/Vérification impossible/,legacy:/forcer la vérification/,web:/Recharge la page/,play:/Ouvrir Google Play/,required:/nécessaire/}))await test(s,re)})()
