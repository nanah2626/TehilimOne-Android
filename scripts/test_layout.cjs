// Exercise the production home in real Chromium viewports, with networking disabled.
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), cp=require('node:child_process')
const browser=['/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>fs.existsSync(p))
if(browser){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'together-layout-'))
 try {
 const html=fs.readFileSync('web/index.html','utf8').replace('<script>', '<script>window.fetch=async()=>{throw Error("offline")};')
 const test=`<body><script>
 const html=${JSON.stringify(html).replaceAll('<','\\u003c')};
 const widths=[320,360,390,540,600,768,1024,1440]
 const results=[]
 for(const width of widths){
  const el=document.createElement('iframe')
  el.width=width;el.height=900
  el.onload=()=>{
    try{
     const d=el.contentDocument,w=el.contentWindow
     const get=s=>d.querySelector(s).getBoundingClientRect()
     const globe=get('#earth'),date=get('h1'),shab=get('.shab'),hayom=get('.hayom')
     const overflow=d.documentElement.scrollWidth-w.innerWidth
     const rows=new Set([...d.querySelectorAll('.volume')].map(v=>v.offsetTop)).size
     const collision=globe.left+globe.width*.11<date.right&&date.bottom>globe.top
     const covered=globe.bottom-globe.height*.11>hayom.top&&globe.left+globe.width*.11<hayom.right
     if(hayom.bottom>shab.top||hayom.top>600||w.getComputedStyle(d.querySelector('.hayom')).pointerEvents==='none')throw Error('Hayom Yom visibility')
     if(d.querySelectorAll('.cover svg').length!==7)throw Error('Missing cover')
     for(const label of d.querySelectorAll('.cover text')){
       const box=label.getBBox()
       if(box.x<0||box.x+box.width>92)throw Error('Clipped title '+label.textContent+' '+box.width)
     }
     const ok=overflow<=1&&!collision&&!covered&&globe.width>90&&rows===(w.innerWidth<=970?4:3)
     for(const section of ['dvar','hub','pick','browse','birthdays','wish']){
       w.go(section)
       if(d.documentElement.scrollWidth>w.innerWidth+1)throw Error('Overflow '+section)
     }
     w.go('browse')
     if(d.querySelectorAll('.psGrid button').length!==150)throw Error('Missing chapters')
     results.push([width,overflow,rows,collision,covered,ok?'PASS':'FAIL'])
    }catch(e){results.push([width,String(e),'FAIL'])}
    if(results.length===widths.length)document.body.textContent=JSON.stringify(results)
  }
  el.srcdoc=html;document.body.append(el)
 }
 </script></body>`
 const file=path.join(dir,'test.html')
 fs.writeFileSync(file,test)
 const output=cp.execFileSync(browser,['--headless','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage','--user-data-dir='+dir,'--virtual-time-budget=3500','--dump-dom','file://'+file],{encoding:'utf8',timeout:35000,maxBuffer:5000000,stdio:['ignore','pipe','ignore']})
 const result=output.match(/<body>(\[\[.*?\]\])<\/body>/)?.[1]
 console.log('Responsive 3D [width, overflow, rows, date overlap, card overlap, result]',result)
 if(!result||result.includes('FAIL'))throw Error('Check home layout')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
