import {HebrewCalendar,flags} from '@hebcal/core';
import {writeFileSync} from 'node:fs';
const data={};
for(const il of [true,false]){
 const result=data[il?'IL':'world']=[];
 for(let year=2020;year<=2040;year++){
  for(const e of HebrewCalendar.calendar({year,il,sedrot:true})){
   const d=e.getDate().greg(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
   const category=(e.getFlags()&flags.PARSHA_HASHAVUA)?'parashat':'holiday';
   result.push({date,category,title:e.render('en'),hebrew:e.render('he')});
  }
 }
 if(!result.some(e=>e.date==='2026-12-19'&&e.category==='parashat'))throw Error('Missing weekly portion')
}
writeFileSync('web/dates.json',JSON.stringify(data));
