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
run('toggleAudio()');assert.equal(pause.textContent,'Reprendre');
run('toggleAudio()');assert.equal(run('recorded.plays'),2);
run('recorded.onended()');assert.equal(run('recorded.src'),'/audio/psalms-v1/fr/119/173.mp3?v=1');
for(let i=0;i<5;i++)run('recorded.onended()');
assert.equal(status.textContent,'Lecture terminée');assert.equal(Audio.made,1);
run("page='tanya'; lessons[key]={tanya:{text:'Une étude'}}; startAudio(1)");
assert.equal(run('recorded.src'),'/audio/studies/2026-12-14-tanya.mp3?v=1');
run('stopAudio()');assert.equal(run('recorded'),null);assert.equal(status.textContent,'Lecture arrêtée');
console.log('PASS Web audio without system voices: bilingual verses, partial Psalm 119, pause/resume, study and stop.');

const spoken=[];
const android={play(...args){spoken.push(args)},stop(){}};
ctx.window={TogetherVoice:android};
ctx.load=(_,fallback)=>fallback;
const nativeEnv=vm.createContext({...ctx,window:ctx.window,queue:[],pos:0,serial:0,paused:false,page:'daily'});
const nr=s=>vm.runInContext(s,nativeEnv);
nr(audioCode+'\nstartAudio(2)');
assert.equal(spoken[0][1],'he-IL');
assert.equal(nr('recorded'),null);
nr('window.voiceDone(Number(nativeAttempt),true)');
assert.equal(spoken[1][1],'fr-FR');
nr('window.voiceDone(Number(nativeAttempt),false)');
assert.equal(nr('recorded.src'),'/audio/psalms-v1/fr/119/173.mp3?v=1');
nr('recorded.onended()');assert.equal(spoken[2][1],'he-IL');
nr("stopAudio(); load=(key,fallback)=>key==='audioMode'?'recording':fallback; startAudio(1)");
assert.equal(spoken.length,3);
assert.equal(nr('recorded.src'),'/audio/psalms-v1/fr/119/173.mp3?v=1');
console.log('PASS Android voice first, fallback when it fails, explicit offline, progression.');
