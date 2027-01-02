// Exercise the production home in real Chromium viewports, with networking disabled.
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), cp=require('node:child_process')
const browser=['/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>fs.existsSync(p))
if(browser){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'together-layout-'))
 try {
 const html=fs.readFileSync('web/index.html','utf8').replace('<script>', '<script>window.fetch=async()=>{throw Error("offline")};')
 const test=`<meta charset="UTF-8"><body><script>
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
     const globe=get('#earth'),date=get('h1'),shab=get('.shab'),regular=get('.calLink[onclick*="regular"]')
     if(d.querySelector('#hayom'))throw Error('Duplicate Hayom Yom card')
     const overflow=d.documentElement.scrollWidth-w.innerWidth
     const rows=new Set([...d.querySelectorAll('.volume')].map(v=>v.offsetTop)).size
     const collision=globe.left+globe.width*.11<date.right&&date.bottom>globe.top
     const covered=globe.bottom-globe.height*.11>regular.top&&globe.left+globe.width*.11<regular.right
     if(regular.bottom>get('.shelf').top||regular.width<150||w.getComputedStyle(d.querySelector('.calLink[onclick*="regular"]')).pointerEvents==='none')throw Error('Daily readings visibility')
     if(d.querySelectorAll('.cover svg').length!==7)throw Error('Missing cover')
     for(const label of d.querySelectorAll('.cover text')){
       const box=label.getBBox()
       if(box.x<0||box.x+box.width>92)throw Error('Clipped title '+label.textContent+' '+box.width)
     }
     const ok=overflow<=1&&!collision&&!covered&&globe.width>90&&rows===(w.innerWidth<=970?4:3)
     const nav=()=>{
       const back=get('#navBack'),home=get('#navHome'),bar=get('#routeNav')
       if(back.width<44||home.width<44||bar.top!==0||back.right>home.left||home.right>w.innerWidth||back.left<0||d.querySelector('#routeNav').scrollWidth>w.innerWidth+1)throw Error('Navigation width')
       if(w.getComputedStyle(d.querySelector('#routeNav')).position!=='fixed')throw Error('Navigation scroll')
     }
     const start=()=>{
       d.querySelector('#navHome').click()
       if(!d.querySelector('#earth')||!d.querySelector('#routeNav').hidden)throw Error('Accueil')
     }
     if(!d.querySelector('#routeNav').hidden)throw Error('Redundant home bar')
     for(const section of ['dvar','hub','pick','browse','birthdays','wish','settings','city','book','rambam','mitzvot','hayomyom','regular','tanya41']){
       w.go(section)
       nav()
       if(d.documentElement.scrollWidth>w.innerWidth+1)throw Error('Overflow '+section)
     }
     start()
     if(html.includes('/*rabbi*/{"Bereshit"')){
       // Rosh Hashanah can be resolved even with the test's network disabled.
       w.change('2026-09-12')
       d.querySelector('.rabbiCard').click();nav()
       if(d.querySelectorAll('.rabbiList button').length!==7||d.documentElement.scrollWidth>w.innerWidth+1)throw Error('Weekly programme')
       const hero=w.getComputedStyle(d.querySelector('.rabbiHero'))
       if(hero.backgroundColor!=='rgb(14, 40, 70)'||hero.backgroundImage==='none')throw Error('Video card contrast')
       const links=new Set()
       for(let day=0;day<7;day++){
         d.querySelectorAll('.rabbiList button')[day].click()
         const watch=d.querySelector('a.rabbiWatch')
         if(!watch||!watch.href.startsWith('https://www.youtube.com/watch?v=')||get('.rabbiWatch').width<180)throw Error('Watch link')
         if(d.querySelectorAll('.rabbiList button')[day].getAttribute('aria-pressed')!=='true')throw Error('Video selection')
         links.add(watch.href)
       }
       if(links.size!==7)throw Error('Repeated video')
       d.querySelector('#navBack').click()
       if(!d.querySelector('.rabbiCard'))throw Error('Video return route')
       w.change('')
     }
     // Check that a real shortcut returns to the right calendar tab.
     w.calendarView('day');w.calendarView('more')
     d.querySelector('.calShortcuts button').click();nav()
     d.querySelector('#navBack').click()
     if(!d.querySelector('.calShortcuts'))throw Error('Sidour return route')
     d.querySelector('.calPlace').click();start()
     if(html.includes('/*globeData*/[')){
       w.go('globe');nav()
       if(get('#atEarth').width<200||get('#atEarth').height<150)throw Error('Globe hidden')
       if(d.documentElement.scrollWidth>w.innerWidth+1||d.querySelector('#atPanel').scrollWidth>get('#atPanel').width+1)throw Error('Globe layout')
       d.querySelector('#atList').click()
       if(d.querySelectorAll('[data-group]').length<100)throw Error('Missing countries')
       const search=d.querySelector('#atQuery')
       search.value='Natanya'
       search.dispatchEvent(new w.Event('input'))
       d.querySelector('[data-city]').click()
       if(d.querySelector('.atTitle h2').textContent!=='Netanya'||!d.querySelector('.atRabbi').textContent.includes('Rav ')||!d.querySelector('a[href^="tel:+972"]'))throw Error('City contact')
       d.querySelector('#navBack').click()
       if(d.querySelector('#atQuery').value!=='Natanya'||!d.querySelector('[data-city]'))throw Error('Lost globe search')
       start()
     }
     w.go('browse')
     d.querySelector('.psGrid button').click();nav()
     d.querySelector('#navBack').click()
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
