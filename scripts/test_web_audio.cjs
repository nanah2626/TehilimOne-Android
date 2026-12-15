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
run('recorded.onended()');assert.equal(run('recorded.src'),'/audio/psalms-v1/fr/119/173.mp3?v=1');
for(let i=0;i<5;i++)run('recorded.onended()');
assert.equal(status.textContent,'Lecture terminée');assert.equal(Audio.made,1);
run("page='tanya'; lessons[key]={tanya:{text:'Une étude'}}; startAudio(1)");
assert.equal(run('recorded.src'),'/audio/studies/2026-12-14-tanya.mp3?v=1');
run('stopAudio()');assert.equal(run('recorded'),null);assert.equal(status.textContent,'Lecture arrêtée');
console.log('PASS Web audio without system voices: bilingual verses, partial Psalm 119, pause/resume, study and stop.');
