// Use the exact same parser as the offline reader, including mixed chapters.
const fs = require('node:fs')
const vm = require('node:vm')
const page = fs.readFileSync('web/index.html', 'utf-8')
const code = page.split('<script>')[1].split('zoom(0);refresh()')[0]
const ctx = vm.createContext({window:{addEventListener(){}},document:{getElementById(){}}})
vm.runInContext(code, ctx)
const books = vm.runInContext('booksOfTorah',ctx)
const days = JSON.parse(fs.readFileSync('web/lessons.json','utf8'))
const unique = new Map(), chapters = {}
for (const d of Object.keys(days).filter(x=>/^\d{4}-\d\d-\d\d$/.test(x)).sort().slice(-15)) {
  for (const item of [days[d].torahreading,days[d].torahreadingIL]) {
    if (!item) continue
    const ids = ctx.passage(item.ref)
    if (!ids) continue
    const [i,c,a,end,b] = ids, name = books[i]
    const book = chapters[name] ||= JSON.parse(fs.readFileSync('web/torah'+name+'.json','utf8')).fr
    for (let j=c;j<=end&&j<=book.length;j++){
      const col=book[j-1]
      if (!col) continue
      for(let n=j===c?a:1;n<=(j===end?b:col.length)&&n<=col.length;n++){
        if(col[n-1]?.trim()) unique.set(name+'/'+j+'/'+n,[name,j,n])
      }
    }
  }
}
process.stdout.write(JSON.stringify([...unique.values()]))
