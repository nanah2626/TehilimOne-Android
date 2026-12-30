// Run the actual home code without a network, an Android bridge or a browser.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const html=fs.readFileSync('web/index.html','utf8')
const js=html.split('<script>')[1].split('</script>')[0].split('zoom(0);refresh()')[0]
const feed=JSON.parse(fs.readFileSync('web/lessons.json','utf8'))
const summaries=Object.entries(feed).filter(([,row])=>row.hayomYom)
assert.ok(summaries.length,'Missing dated reflections')
const [day,entry]=summaries[0]
const cardText={},small={},card={querySelector:q=>q==='small'?small:cardText}
let response
const ctx=vm.createContext({window:{addEventListener(){}},document:{getElementById:id=>id==='hayom'?card:null},
  AbortSignal,fetch:async()=>({ok:true,json:async()=>response}),day,feed})
const run=code=>vm.runInContext(code,ctx)
run(js)
run("civil=day;key=civil;times={sunset:day+'T16:00:00Z'}")
if(Object.keys(run('hayomAtBuild')).length){
 for(const [day,item] of summaries)assert.equal(run('hayomAtBuild')[day],item.hayomYom)
 assert.equal(run('hayomText()'),entry.hayomYom)
}
run("Date.now=()=>Date.parse(day+'T15:59:59Z');key=effective()")
assert.equal(run('key'),day)
const home=run('home()')
assert.ok(home.indexOf('id="hayom"')>0&&home.indexOf('id="hayom"')<home.indexOf('class="shab"'))
for(const term of ['תהלת ה׳','אהל יוסף יצחק','לקוטי אמרים','תניא','קה״ת'])assert.ok(home.includes(term),term)
assert.equal(home.match(/class="volume"/g).length,7)
assert.ok(home.includes('Dvar Malkhout')&&home.includes('מלכות'))
assert.doesNotMatch(home,/✡|🔯|M12 3L22 18H2/)
const target=d=>'https://fr.chabad.org/dailystudy/hayomyom.asp?tdate='+d.slice(5,7)+'/'+d.slice(8)+'/'+d.slice(0,4)
assert.ok(home.includes(target(day)))
run("Date.now=()=>Date.parse(day+'T16:00:00Z');key=effective()")
assert.ok(run('hayomCard()').includes(target(run('shiftedDay(day,1)'))))
run('manual=civil;key=effective()')
assert.equal(run('key'),day)
;(async()=>{
 response=feed
 const request=run('syncLessons()')
 run("key='2088-12-31'")
 assert.equal(await request,true)
 assert.ok(run('hayomCard()').includes(target('2088-12-31')))
 assert.equal(cardText.textContent,run('hayomLinkText'))
 run('key=day')
 await run('syncLessons()')
 assert.equal(cardText.textContent,entry.hayomYom)
 response={[day]:{...entry,hayomYom:undefined}}
 await run('syncLessons()')
 assert.equal(run('hayomText()'),entry.hayomYom)
 run("lessons[day].hayomYom='<b>Balise</b>'")
 assert.ok(run('hayomCard()').includes('&lt;b&gt;Balise&lt;/b&gt;'))
 console.log('PASS Chabad bindings and Hayom Yom: offline bundle, dated link, sunset, manual date, delayed response, cache, escaping')
})().catch(error=>{console.error(error); process.exitCode=1})
