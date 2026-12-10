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
const validDevice=d=>typeof d==='string'&&/^[A-Za-z0-9_-]{12,100}$/.test(d);
const validId=id=>/^[a-f0-9]{32}$/.test(id);
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))throw Error('JSON required');const raw=await req.text();if(raw.length>8192)throw Error('Too large');const b=JSON.parse(raw);if(!b||!validDevice(b.device))throw Error('Invalid device');return b;}
export default { async fetch(req,env){
 const u=new URL(req.url),p=u.pathname;
 if(!p.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(p.startsWith('/api/library/')&&req.method==='GET'){
   const part=p.slice('/api/library/'.length);let target;
   const localCalendar = netanyaCalendar(part,u.searchParams);
   if (localCalendar) return json(localCalendar);
   if(part==='offline/psalms')return env.ASSETS.fetch(req);
   if(part.startsWith('versions/')&&part.length<350&&!part.slice(9).includes('/')&&!part.includes('..'))target='https://www.sefaria.org/api/texts/versions/'+part.slice(9);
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
 if(req.method==='POST'&&req.headers.get('origin')&&req.headers.get('origin')!==u.origin)return json({error:'Origin denied'},403);
 if(p==='/api/presence'&&(req.method==='GET'||req.method==='POST')){
   const stub=env.CIRCLES.get(env.CIRCLES.idFromName('presence-v1'));
   if(req.method==='GET')return stub.fetch('https://internal/presence');
   try{const b=await body(req);if(!['IL','FR','US','CA','GB','AR','BR','AU','ZA','DE','RU','ES','IT','BE','CH','MX','OTHER','OFF'].includes(b.country))return json({error:'Invalid country'},400);return stub.fetch('https://internal/presence',{method:'POST',body:JSON.stringify({device:b.device,country:b.country})});}catch{return json({error:'Invalid input'},400);}
 }
 if(p==='/api/groups'&&req.method==='POST'){
   try{const b=await body(req);if(!['healing','memory','other'].includes(b.purpose)||typeof b.name!=='string'||b.name.length>100)return json({error:'Invalid intention'},400);
   const id=randomId();return env.CIRCLES.get(env.CIRCLES.idFromName(id)).fetch('https://internal/create',{method:'POST',body:JSON.stringify({...b,id})});}catch{return json({error:'Invalid input'},400);}
 }
 const m=p.match(/^\/api\/groups\/([a-f0-9]{32})(?:\/(reserve|complete|release))?$/);
 if(!m||!validId(m[1]))return json({error:'Not found'},404);
 const stub=env.CIRCLES.get(env.CIRCLES.idFromName(m[1]));
 try{if(!m[2]&&req.method==='GET'){const d=u.searchParams.get('device');if(!validDevice(d))return json({error:'Invalid device'},400);return stub.fetch('https://internal/view?device='+encodeURIComponent(d));}
 if(m[2]&&req.method==='POST')return stub.fetch('https://internal/'+m[2],{method:'POST',body:JSON.stringify(await body(req))});}catch{return json({error:'Invalid input'},400);}
 return json({error:'Method not allowed'},405);
}};
export class Circle extends DurableObject {
 async fetch(req){const u=new URL(req.url),action=u.pathname.slice(1);const b=req.method==='POST'?await req.json():{device:u.searchParams.get('device')};
 if(action==='presence')return this.ctx.storage.transaction(async tx=>{
   const now=Date.now(), live=await tx.get('live')||{};
   for(const [id,v] of Object.entries(live))if(v.expires<=now)delete live[id];
   if(req.method==='POST'){if(b.country==='OFF')delete live[b.device];else if(Object.keys(live).length<10000||live[b.device])live[b.device]={country:b.country,expires:now+120000};}
   await tx.put('live',live);
   const countries={};for(const v of Object.values(live))countries[v.country]=(countries[v.country]||0)+1;
   return json({total:Object.keys(live).length,countries,windowSeconds:120});
 });
 return this.ctx.storage.transaction(async tx=>{
 let s=await tx.get('state');
 if(action==='create'){if(s)return json({error:'Already exists'},409);s={id:b.id,purpose:b.purpose,name:b.name.trim(),chapters:{}};}
 if(!s)return json({error:'Circle not found'},404);
 const now=Date.now();for(const [n,c] of Object.entries(s.chapters))if(c.status==='reserved'&&c.expires<=now)delete s.chapters[n];
 let mine=Object.keys(s.chapters).map(Number).find(n=>s.chapters[n].status==='reserved'&&s.chapters[n].device===b.device)||null;
 if(action==='reserve'&&!mine){for(let n=1;n<=150;n++)if(!s.chapters[n]){mine=n;s.chapters[n]={status:'reserved',device:b.device,expires:now+1800000};break;}}
 if(action==='complete'||action==='release'){if(!Number.isInteger(b.chapter)||b.chapter!==mine)return json({error:'Reservation expired or not yours'},409);if(action==='complete')s.chapters[mine]={status:'done'};else delete s.chapters[mine];mine=null;}
 await tx.put('state',s);
 const done=Object.keys(s.chapters).map(Number).filter(n=>s.chapters[n].status==='done'),reserved=Object.keys(s.chapters).map(Number).filter(n=>s.chapters[n].status==='reserved');
 return json({id:s.id,purpose:s.purpose,name:s.name,done,reserved,mine},action==='create'?201:200);
 });}
}
