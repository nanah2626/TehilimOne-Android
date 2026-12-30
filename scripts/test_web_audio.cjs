const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('web/index.html','utf8');
const audioCode=html.slice(html.indexOf('const native=window.TogetherVoice'),html.indexOf('function studyView()'));
class Audio {
 static made=0;
 constructor(){Audio.made++}
 play(){this.plays=(this.plays||0)+1;return Promise.resolve()}
 pause(){}
 load(){}
 removeAttribute(){this.src=''}
}
const status={},pause={};
const ctx=vm.createContext({Audio,window:{},document:{body:{classList:{add(){},remove(){}}},querySelector:()=>null},$:(id)=>({status,pause})[id],load:(_,fallback)=>fallback,queue:[],pos:0,serial:0,rate:1.1,utterance:null,paused:false,
 page:'daily',daily:()=>({a:119,end:119,first:173,last:176}),key:'2026-12-14',lessons:{},city:[0,0,0,0,'IL'],psalms:{chapters:[]},frText:[]});
ctx.psalms.chapters[118]=Array(176).fill('תְּהִלִּים'); ctx.frText[118]=Array(176).fill('Un psaume');
const run=(s)=>vm.runInContext(s,ctx);
run(audioCode+'\nstartAudio(2)');
assert.equal(run('recorded.src'),'/audio/psalms-v1/he/119/173.mp3?v=1');
assert.equal(run('recorded.playbackRate'),1.1);
const playing=status.textContent;
run('toggleAudio()');assert.equal(status.textContent,'En pause');assert.equal(pause.textContent,'Reprendre');
run('toggleAudio()');assert.equal(run('recorded.plays'),2);assert.equal(status.textContent,playing);
run('recorded.onended()');assert.equal(run('recorded.src'),'/audio/psalms-v1/fr/119/173.mp3?v=siwis2');
for(let i=0;i<5;i++)run('recorded.onended()');
assert.equal(status.textContent,'Lecture terminée');assert.equal(Audio.made,1);
run("page='tanya'; lessons[key]={tanya:{text:'Une étude'}}; startAudio(1)");
assert.equal(run('recorded.src'),'/audio/studies/2026-12-14-tanya.mp3?v=siwis2');
run('stopAudio()');assert.equal(run('recorded'),null);assert.equal(status.textContent,'Lecture arrêtée');
console.log('PASS Web audio without system voices: bilingual verses, partial Psalm 119, pause/resume, study and stop.');

function engine(android){
 const calls=[],prefs={},state={},sample={...ctx,queue:[],serial:0,pos:0,paused:false,load:(k,d)=>prefs[k]??d,save:(k,v)=>prefs[k]=v,window:{},navigator:{onLine:true},SpeechSynthesisUtterance:class{constructor(s){this.text=s}}}
 const voices=[{lang:'en-US',name:'English'},{lang:'fr-FR',name:'French local',localService:true},{lang:'fr-FR',name:'French Natural',localService:false},{lang:'iw-IL',name:'Hebrew',localService:true}]
 if(android)sample.window.TogetherVoice={list:lang=>JSON.stringify(lang==='he-IL'?[['Hebrew',false]]:[['French local',false],['French Natural',true]]),play:(text,lang,name,speed,id)=>calls.push({text,lang,name,id:+id}),stop(){}}
 else sample.window.speechSynthesis={getVoices:()=>voices,speak:u=>calls.push({name:u.voice.name,text:u.text,u}),cancel(){}}
 const context=vm.createContext({...sample,page:'daily'})
 const exec=s=>vm.runInContext(s,context)
 exec(audioCode)
 const complete=(ok=true,c=calls.at(-1))=>android?sample.window.voiceDone(c.id,ok):ok?c.u.onend():c.u.onerror()
 exec('startAudio(2)')
 assert.equal(calls[0].name,'Hebrew')
 complete()
 assert.equal(exec('recorded.src'),'/audio/psalms-v1/fr/119/173.mp3?v=siwis2')
 assert.equal(calls.length,1)
 exec('recorded.onerror()')
 assert.equal(calls[1].name,'French Natural')
 complete(false)
 assert.equal(calls[2].name,'French local')
 exec('toggleAudio();toggleAudio()')
 complete(true,calls[2])
 assert.equal(exec('pos'),1)
 complete()
 assert.equal(calls.at(-1).name,'Hebrew')
 exec("stopAudio();page='tanya';lessons[key]={tanya:{text:'Bonjour. Ceci est un essai.'}};startAudio(1)")
 assert.equal(exec('recorded.src'),'/audio/studies/2026-12-14-tanya.mp3?v=siwis2')
 exec('recorded.onended()')
 assert.equal(exec('queue.length'),0)
 exec('startAudio(1);recorded.onerror()')
 assert.equal(calls.at(-1).text,'Bonjour.')
 complete()
 assert.equal(calls.at(-1).text,'Ceci est un essai.')
 complete()
 exec("lessons[key].tanya.he=['שלום.','זה ניסיון.'];startPairs()")
 for(const [i,part] of ['שלום.','זה ניסיון.'].entries()){
  assert.equal(calls.at(-1).text,part)
  complete()
  assert.equal(exec('recorded.src'),'/audio/fr/tanya/2026-12-14/'+i+'.mp3?v=siwis2')
  exec('recorded.onended()')
 }
 exec("page='torahreading';pairedTorah=[{he:'אחד',fr:'Un'},{he:'שניים',fr:'Deux'}];startPairs()")
 for(const part of ['אחד','Un','שניים','Deux']){
  assert.equal(calls.at(-1).text,part)
  complete()
 }
 prefs['fr-FR']='French local'
 exec("previewVoice('fr-FR')")
 assert.equal(calls.at(-1).name,'French local')
 complete(false);complete(false)
 assert.equal(exec('recorded.src'),'/audio/psalms-v1/fr/1/0.mp3?v=siwis2')
 exec('recorded.onerror()')
 assert.equal(exec('queue.length'),0)
 delete prefs['fr-FR'];sample.navigator.onLine=false
 if(android)sample.window.location={hostname:'appassets.androidplatform.net'}
 exec("previewVoice('fr-FR')")
 assert.equal(exec('recorded.src'),(android?'https://tehilim-one.chalomraba.workers.dev':'')+'/audio/psalms-v1/fr/1/0.mp3?v=siwis2')
 if(android)sample.window.TogetherVoice.hasFrenchNarration=()=>true
 exec("previewVoice('fr-FR')")
 assert.equal(exec('recorded.src'),'/audio/psalms-v1/fr/1/0.mp3?v=siwis2')
 exec('recorded.onerror()')
 assert.equal(calls.at(-1).name,'French local')
 exec("stopAudio()")
 console.log('PASS',android?'Android bridge':'Web Speech','voice selection, pause, failures, bilingual, offline, preview, lesson')
}
engine(false);engine(true)

require('./test_hayom.cjs')
require('./test_layout.cjs')
require('./test_calendar.cjs')
require('./test_dvar.cjs')
require('./test_globe.cjs')
