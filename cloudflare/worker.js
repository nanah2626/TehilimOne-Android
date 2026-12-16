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
 if(p==='/api/refua'){
   const origin=req.headers.get('Origin')
   if(origin && origin!==u.origin && origin!=='https://appassets.androidplatform.net')return json({},403)
   const cors={'Access-Control-Allow-Origin':origin||u.origin,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET, POST'}
   if(req.method==='OPTIONS')return new Response(null,{headers:cors})
   if(req.method==='POST' && (!req.headers.get('Content-Type')?.startsWith('application/json')||Number(req.headers.get('Content-Length')||9999)>2048))return json({},400)
   const stub=env.CIRCLES.get(env.CIRCLES.idFromName('refua-public-v1'))
   const response=await stub.fetch(req)
   return new Response(response.body,{status:response.status,headers:{...Object.fromEntries(response.headers),...cors}})
 }
 if(p==='/api/health'&&req.method==='GET')return json({ok:true});
 return json({error:'Gone'},410);
}};

export class Circle extends DurableObject {
 constructor(ctx,env){
  super(ctx,env)
  this.sql=ctx.storage.sql
  this.sql.exec('CREATE TABLE IF NOT EXISTS intentions(id TEXT PRIMARY KEY, name TEXT, comment TEXT, hidden INTEGER DEFAULT 0)')
  this.sql.exec('CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY, created INTEGER, owner TEXT, slots TEXT)')
 }
 async alarm(){
  this.sql.exec('DELETE FROM books WHERE created<=?',Date.now()-7*86400000)
  this.sql.exec('DELETE FROM intentions WHERE id NOT IN (SELECT id FROM books)')
  const next=this.sql.exec('SELECT min(created) AS t FROM books').one().t
  if(next)await this.ctx.storage.setAlarm(next+7*86400000)
 }
 async fetch(req){
  const db=this.sql
  let body
  if(req.method==='POST'){
   try{body=await req.json()}catch{return json({},400)}
   if(typeof body?.token!=='string'||!/^[a-f0-9-]{36}$/.test(body.token))return json({},400)
  }else if(req.method!=='GET')return json({},405)
  const now=Date.now(),week=604800000
  const list=()=>db.exec('SELECT * FROM books WHERE created>? ORDER BY created DESC',now-week).toArray()
  if(body){
   const {action,id,token}=body
   if(action==='create'||action==='edit'){
    const {name='',comment=''}=body
    if(typeof name!=='string'||typeof comment!=='string'||name.length>55||comment.length>160)return json({},422)
    const clean=v=>v.normalize('NFC').trim().replace(/[ \n\r]+/g,' ')
    const n=clean(name),c=clean(comment)
    if((n||c)&&(body.consent!==true||body.publicText!==true||
       (n&&!/^[\p{L}][\p{L}\p{M} ’'״׳־-]*$/u.test(n))||
       (c&&!/^[\p{L}\p{M} ’'״׳־,.!?…«»()-]+$/u.test(c))||
       /[\p{L}]\.[\p{L}]|www|https?|gmail|whatsapp|téléphone|adresse|diagnostic/iu.test(c)))return json({},422)
    if(action==='edit'){
     const book=list().find(row=>row.id===id&&row.owner===token)
     if(!book)return json({},404)
     if(db.exec('SELECT hidden FROM intentions WHERE id=? AND hidden=1',id).toArray().length)return json({},409)
     db.exec('INSERT OR REPLACE INTO intentions(id,name,comment) VALUES(?,?,?)',id,n,c)
    }else{
    const live=list()
    if(live.length>=50||live.some(b=>b.owner===token&&b.created>now-3600000)||live.filter(b=>b.created>now-60000).length>=3)return json({},429)
    const key=crypto.randomUUID()
    db.exec('INSERT INTO books VALUES(?,?,?,?)',key,now,token,'{}')
    if(n||c)db.exec('INSERT INTO intentions(id,name,comment) VALUES(?,?,?)',key,n,c)
    if(!await this.ctx.storage.getAlarm())await this.ctx.storage.setAlarm(now+week)
    }
   }else if(action!=='list'){
    const b=list().find(x=>x.id===id)
    if(!b)return json({},404)
    const slots=JSON.parse(b.slots)
    const mine=Object.keys(slots).find(k=>slots[k]?.token===token&&slots[k].until>now)
    if(action==='cancel'&&b.owner===token){
     db.exec('DELETE FROM intentions WHERE id=?',id)
     db.exec('DELETE FROM books WHERE id=?',id)
    }else if(action==='report'&&b.owner!==token){
     db.exec("UPDATE intentions SET hidden=1,name='',comment='' WHERE id=?",id)
    }
    else {
     if(action==='take'){
      let n=1
      while(n<=150&&(slots[n]===true||slots[n]?.until>now))n++
      if(!mine&&n>150)return json({},409)
      if(!mine)slots[n]={token,until:now+1800000}
     }else if(mine&&Number(mine)===body.chapter&&action==='done')slots[mine]=true
     else if(mine&&Number(mine)===body.chapter&&action==='release')delete slots[mine]
     else return json({},409)
     db.exec('UPDATE books SET slots=? WHERE id=?',JSON.stringify(slots),id)
    }
   }
  }
  const texts=new Map(body?.publicText===true?db.exec('SELECT id,name,comment,hidden FROM intentions').toArray().map(t=>[t.id,t]):[])
  return json(list().map(({id,created,owner,slots})=>{
   const entries=Object.entries(JSON.parse(slots))
   const active=entries.filter(([,v])=>v.until>now)
   const mine=active.find(([,v])=>v.token===body?.token)
   const t=texts.get(id)
   return {id,created,...(t&&!t.hidden?{name:t.name,comment:t.comment}:{}),...(t?.hidden&&owner===body?.token?{hidden:true}:{}),own:owner===body?.token,done:entries.filter(([,v])=>v===true).length,busy:active.length,chapter:Number(mine?.[0]||0),until:mine?.[1].until}
  }))
 }
}
