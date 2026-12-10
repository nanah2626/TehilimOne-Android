// Calendar and prayer reader for Netanya. All civil dates use the local Israeli zone.
const netanyaZone = 'Asia/Jerusalem';
const dateKey = date => new Intl.DateTimeFormat('sv-SE', {
  timeZone: netanyaZone, year: 'numeric', month: '2-digit', day: '2-digit'
}).format(date);
const words = (fr, he, en) => lang === 'he' ? he : lang === 'fr' ? fr : en;
function shiftedDay(key, offset) {
  const day = new Date(key + 'T12:00:00Z');
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}
const hebrewParts = new Intl.DateTimeFormat('en-u-ca-hebrew-nu-latn', {
  timeZone: netanyaZone, month: 'long', day: 'numeric'
});
function hebrewDay(key) {
  const parts = hebrewParts.formatToParts(new Date(key + 'T12:00:00Z'));
  return Object.fromEntries(parts.map(p => [p.type, p.value]));
}
function observances(key) {
  const day = Number(hebrewDay(key).day);
  let hanukkah = 0;
  for (let back = 0; back < 8; back++) {
    const h = hebrewDay(shiftedDay(key, -back));
    if (h.month === 'Kislev' && h.day === '25') { hanukkah = back + 1; break; }
  }
  return {hanukkah, rosh: day === 1 || day === 30};
}
let agenda;
let fetchingAgenda = false, lastAttempt = 0;
let bookPage;
let lastCalendarState = '';
function activeDay(now = new Date()) {
  const civil = dateKey(now);
  const sunset = agenda?.date === civil && Date.parse(agenda.times.sunset);
  if (!sunset) return {civil, key: civil, uncertain: true};
  return {civil, key: shiftedDay(civil, now.getTime() >= sunset ? 1 : 0), uncertain: false};
}
function clock(time) {
  return new Intl.DateTimeFormat(lang, {timeZone: netanyaZone, hour: '2-digit',
    minute: '2-digit', hourCycle: 'h23'}).format(new Date(time));
}
function dayLabel(key) {
  return new Intl.DateTimeFormat(lang, {calendar:'hebrew',day:'numeric', month:'long',year:'numeric',
    timeZone:netanyaZone}).format(new Date(key+'T12:00:00Z'));
}
function prayerNotes(key) {
  const {hanukkah, rosh} = observances(key);
  const notes = [];
  if (hanukkah) notes.push(words('Hanouka · Dans Modim, ajoute Vé’al Hanissim et le passage « Bimé Matityahou », avant « Vé’al koulam ».','חנוכה · במודים מוסיפים ועל הנסים ובימי מתתיהו לפני ועל כולם.','Chanukah · In Modim, add Ve’al Hanissim and Bimei Matityahu before Ve’al kulam.'));
  if (rosh) notes.push(words('Roch ‘Hodech · Dans Retsé, ajoute Yaalé Véyavo.','ראש חודש · מוסיפים יעלה ויבוא בברכת רצה.','Rosh Chodesh · Add Yaaleh Veyavo in Retzeh.'));
  return notes.map(note => '<p class="alert">'+esc(note)+'</p>').join('');
}
function reminders() {
  const {key,uncertain} = activeDay();
  if (!uncertain) return prayerNotes(key);
  const day = prayerNotes(key), night = prayerNotes(shiftedDay(key,1));
  if (day === night) return day;
  return [ [t('today'),day], [words('Après le coucher du soleil','אחרי השקיעה','After sunset'),night] ]
    .filter(pair=>pair[1]).map(([label,html])=>'<b>'+esc(label)+'</b>'+html).join('');
}
let shabbat, fetchingShabbat = false, lastShabbatAttempt = 0;
function fridayFor(civil) {
  const weekday = new Date(civil+'T12:00:00Z').getUTCDay();
  return shiftedDay(civil, 5-weekday);
}
async function syncShabbat(civil) {
  const friday=fridayFor(civil);
  if (fetchingShabbat || shabbat?.friday===friday || Date.now()-lastShabbatAttempt<60000) return;
  fetchingShabbat=true; lastShabbatAttempt=Date.now();
  try {
    const saturday=shiftedDay(friday,1);
    const data=await getJSON(libUrl('hebcal',{v:1,cfg:'json',geonameid:294071,start:friday,end:saturday,c:'on',s:'on',i:'on',b:18,M:'on'}));
    const find=(category,date)=>data.items.find(item=>item.category===category && item.date.startsWith(date));
    const start=find('candles',friday)?.date, end=find('havdalah',saturday)?.date;
    if (start && end) {
      shabbat={friday,start,end,portion:find('parashat',saturday)?.hebrew||''}; save('netanyaShabbat',shabbat);
      if (!setup && page==='home') render();
    }
  } catch {} finally { fetchingShabbat=false; }
}
function shabbatLine(civil) {
  if (shabbat?.friday!==fridayFor(civil)) return '';
  const friday=new Intl.DateTimeFormat(lang,{day:'numeric',month:'short',timeZone:netanyaZone}).format(new Date(shabbat.start));
  return '<p><b>'+words('Chabbat','שבת','Shabbat')+' · '+esc(shabbat.portion)+'</b><br>'+
    esc(friday)+' · '+words('Bougies','נרות','Candles')+' '+clock(shabbat.start)+' · '+words('Sortie','הבדלה','Ends')+' '+clock(shabbat.end)+'</p>';
}
function calendarFront() {
  const {civil,key,uncertain} = activeDay();
  const {hanukkah,rosh} = observances(key);
  const civilLabel = new Intl.DateTimeFormat(lang,{dateStyle:'full',timeZone:netanyaZone}).format(new Date());
  const flags = [rosh && words('Roch ‘Hodech','ראש חודש','Rosh Chodesh'), hanukkah && (words('Hanouka','חנוכה','Chanukah')+' · '+hanukkah+'/8')].filter(Boolean);
  const rows = [['sunrise','Lever du soleil','הנץ החמה','Sunrise'],['sofZmanShmaBaalHatanya','Fin du Chéma · Baal Hatanya','סוף זמן שמע · בעל התניא','Latest Shema · Baal Hatanya'],['chatzot','Midi solaire','חצות','Solar noon'],['sunset','Coucher du soleil','שקיעה','Sunset'],['tzaisBaalHatanya','Sortie des étoiles · Baal Hatanya','צאת הכוכבים · בעל התניא','Nightfall · Baal Hatanya']];
  const times = agenda?.date === civil ? agenda.times : {};
  const schedule = rows.filter(([id])=>times[id]).map(([id,...labels])=>'<div class="time-row"><span>'+words(...labels)+'</span><b>'+clock(times[id])+'</b></div>').join('');
  return '<section class="card netanya"><div class="eyebrow">Netanya · נתניה</div><h1>'+esc(dayLabel(key))+'</h1><p>'+esc(civilLabel)+'</p><strong>'+esc(flags.join(' · '))+'</strong>'+
    (uncertain?'<p class="small">'+words('Date hébraïque de journée · coucher du soleil non disponible.','תאריך לפי היום · שעת השקיעה אינה זמינה.','Daytime Hebrew date · sunset unavailable.')+'</p>':'')+
    shabbatLine(civil)+(schedule?'<details><summary>'+words('Horaires de prière','זמני היום','Prayer times')+'</summary>'+schedule+'<small>Hebcal · Netanya</small></details>':'')+
    '<button onclick="show(\'calendar\')">'+t('calendar')+' ›</button></section>';
}
function drawBookPage(value) {
  const number=Number(value);
  if (!Number.isInteger(number) || number<1 || number>137) return;
  bookPage=number; save('siddurPage',number); render();
}
function openSiddur() {
  const shortcuts=[[1,words('Couverture','שער','Cover')],[9,t('morning')],[92,t('afternoon')],[102,t('evening')]];
  if (reminders()) shortcuts.push([54,'Modim · '+t('morning')],[97,'Modim · '+t('afternoon')],[110,'Modim · '+t('evening')]);
  return '<h1>Sidour Tehilat Hachem</h1><p>חב״ד · תהלת ה׳</p><section aria-live="polite">'+reminders()+'</section>'+
    '<div class="row">'+shortcuts.map(([n,label])=>btn(label,'drawBookPage('+n+')','secondary')).join('')+'</div>'+
    '<section class="card"><div class="book-controls"><button aria-label="−1" onclick="drawBookPage('+(bookPage-1)+')" '+(bookPage===1?'disabled':'')+'>−</button>'+
    '<label>Page <select onchange="drawBookPage(this.value)">'+Array.from({length:137},(_,i)=>'<option '+(i+1===bookPage?'selected':'')+'>'+(i+1)+'</option>').join('')+'</select> / 137</label>'+
    '<button aria-label="+1" onclick="drawBookPage('+(bookPage+1)+')" '+(bookPage===137?'disabled':'')+'>+</button></div>'+
    '<img class="scan" src="/siddur/'+bookPage+'.png" alt="Tehilat Hachem · '+bookPage+'"></section>'+
    '<a href="https://oived.com/SiddurTehilasHashem.pdf">'+words('Ouvrir le PDF original','פתיחת קובץ המקור','Open original PDF')+'</a>';
}
async function syncAgenda() {
  const civil=dateKey(new Date());
  syncShabbat(civil);
  if (agenda?.date!==civil && !fetchingAgenda && Date.now()-lastAttempt>60000) {
    fetchingAgenda=true; lastAttempt=Date.now();
    try {
      const data=await getJSON(libUrl('zmanim',{cfg:'json',geonameid:'294071',date:civil}));
      if (data.date===civil && Number.isFinite(Date.parse(data.times?.sunset))) {
        agenda={date:civil,times:data.times}; save('netanyaAgenda',agenda);
      }
    } catch {} finally { fetchingAgenda=false; }
  }
  const day=activeDay(), state=day.key+'|'+day.uncertain;
  if (state!==lastCalendarState) {
    lastCalendarState=state;
    if (!setup && !fullReader && ['home','siddur'].includes(page)) render();
  }
}
