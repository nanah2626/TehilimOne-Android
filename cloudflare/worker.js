import { DurableObject } from 'cloudflare:workers';
import netanya2026 from './netanya-2026.json';
import netanya2027 from './netanya-2027.json';
import netanya2028 from './netanya-2028.json';

const netanyaYears = {2026: netanya2026, 2027: netanya2027, 2028: netanya2028};
function netanyaCalendar(part, query) {
  if (query.get('geonameid') !== '294071') return null;
  const day = query.get('date') || query.get('start') || '';
  const year = netanyaYears[day.slice(0,4)];
  if (!year || !year.times[day]) return null;
  if (part === 'zmanim') {
    const [offset, ...values] = year.times[day];
    const keys = ['sunrise','sofZmanShmaBaalHatanya','chatzot','sunset','tzaisBaalHatanya'];
    const times = Object.fromEntries(keys.map((key,i) => [key, day+'T'+values[i]+':00'+offset]));
    return {date:day,times};
  }
  if (part === 'hebcal' && query.get('c') === 'on' && query.get('s') === 'on' &&
      query.get('b') === '18' && query.get('M') === 'on' && query.get('i') === 'on') {
    const end = query.get('end') || '';
    if (!netanyaYears[end.slice(0,4)]?.times[end]) return null;
    const items = Object.values(netanyaYears).flatMap(y => y.items)
      .filter(item => item.date.slice(0,10) >= day && item.date.slice(0,10) <= end);
    return {items};
  }
  return null;
}
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const json=(data,status=200)=>Response.json(data,{status,headers});
export default { async fetch(req,env){
 const u=new URL(req.url),p=u.pathname;
 if(!p.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(p.startsWith('/api/library/')&&req.method==='GET'){
   const part=p.slice('/api/library/'.length);let target;
   const localCalendar = netanyaCalendar(part,u.searchParams);
   if (localCalendar) return json(localCalendar);
   if(part==='netanya')return json({times:Object.assign({},...Object.values(netanyaYears).map(y=>y.times)),items:Object.values(netanyaYears).flatMap(y=>y.items)});
   if(part==='offline/psalms')return env.ASSETS.fetch(req);
   if(part==='cities')target='https://geocoding-api.open-meteo.com/v1/search';
   else if(part.startsWith('versions/')&&part.length<350&&!part.slice(9).includes('/')&&!part.includes('..'))target='https://www.sefaria.org/api/texts/versions/'+part.slice(9);
   else if(part==='zmanim')target='https://www.hebcal.com/zmanim';
   else if(part==='hebcal')target='https://www.hebcal.com/hebcal';
   else if(part==='globe')target='https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json';
   else if(part.startsWith('index/')&&part.length<350&&!part.slice(6).includes('/')&&!part.includes('..'))target='https://www.sefaria.org/api/v2/raw/index/'+part.slice(6);
   else if(part==='calendars')target='https://www.sefaria.org/api/calendars';
   else if(part.startsWith('texts/')&&part.length<700&&!part.slice(6).includes('/')&&!part.includes('..'))target='https://www.sefaria.org/api/v3/texts/'+part.slice(6);
   else return json({error:'Not found'},404);
   try{const r=await fetch(target+u.search,{headers:{Accept:'application/json'},redirect:'error'});if(!r.ok)return json({error:'Source unavailable'},502);return new Response(r.body,{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=900','X-Content-Type-Options':'nosniff'}});}catch{return json({error:'Source unavailable'},502);}
 }
 if(p==='/api/health'&&req.method==='GET')return json({ok:true});
 return json({error:'Gone'},410);
}};
// Keep the binding inert so existing stored data is not destroyed.
export class Circle extends DurableObject {async fetch(){return json({error:'Gone'},410)}}
