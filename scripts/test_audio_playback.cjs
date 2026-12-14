const {chromium}=require('playwright-core');
const http=require('http'),fs=require('fs');
const assert=require('node:assert/strict');
const original=fs.readFileSync('web/index.html');
const clip=fs.readFileSync('web/audio/psalms-v1/fr/1/0.mp3');
const heClip=fs.readFileSync('web/audio/psalms-v1/he/1/0.mp3');
const all=Array.from({length:150},()=>['Premier verset.','Deuxième verset.']);
const he=Array.from({length:150},()=>['אַשְׁרֵי הָאִישׁ','בְּתוֹרַת הַשֵּׁם']);
const server=http.createServer((q,r)=>{
 const p=new URL(q.url,'http://localhost').pathname;
 if(p==='/'){r.setHeader('Content-Type','text/html;charset=utf-8');return r.end(original)}
 if(p.endsWith('.mp3')){const a=p.includes('/he/')?heClip:clip;r.setHeader('Content-Type','audio/mpeg');r.setHeader('Content-Length',a.length);return r.end(a)}
 r.setHeader('Content-Type','application/json');
 if(p==='/fr.json')return r.end(JSON.stringify(all));
 if(p.includes('/offline/psalms'))return r.end(JSON.stringify({chapters:he,credit:'Test'}));
 return r.end('{}');
});
(async()=>{await new Promise(res=>server.listen(0,'127.0.0.1',res));
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
 try{
 const page=await b.newPage({viewport:{width:430,height:920}});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.calls=[];
  window.TogetherVoice={list:lang=>JSON.stringify([[lang==='fr-FR'?'fr-fr-x-frd-local':'test-he',false]]),
  play:(text,lang,name,rate,id)=>{window.calls.push({lang,name,rate,id});setTimeout(()=>window.voiceDone(Number(id),false),0)},stop:()=>{}};
 });
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:/Livre des Téhilim/}).click();
 await page.getByRole('button',{name:/Français/,exact:false}).filter({hasText:/^▶ Français$/}).click();
 await page.waitForFunction(()=>window.calls[0]?.name==='fr-fr-x-frd-local'&&recorded?.currentTime>.35);
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.waitForFunction(()=>recorded?.paused);
 await page.getByRole('button',{name:'Reprendre',exact:true}).click();
 await page.waitForFunction(()=>recorded&&!recorded.paused);
 await page.getByRole('button',{name:'Arrêter',exact:true}).click();
 await page.waitForFunction(()=>recorded===null);
 await page.getByText('Voix et vitesse',{exact:true}).click();
 await page.getByLabel('Mode de lecture').selectOption('recording');
 await page.getByRole('button',{name:/עברית/}).click();
 await page.waitForFunction(()=>/\/he\//.test(recorded?.src)&&recorded.currentTime>.35);
 assert.equal(await page.evaluate(()=>window.calls.length),1);
 assert.deepEqual(errors,[]);
 console.log('PASS browser UI clicks; Android bridge selection; decoded media clock; pause/resume/stop; Hebrew selection.');
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
