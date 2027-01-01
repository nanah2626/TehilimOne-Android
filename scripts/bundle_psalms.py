import json, re, urllib.request, urllib.parse, pathlib, html, concurrent.futures
from html.parser import HTMLParser

OUT=pathlib.Path("web/api/library/offline/psalms")
OUT.parent.mkdir(parents=True,exist_ok=True)
calendar={"times":{},"items":[]}
for year in range(2026,2029):
    data=json.loads(pathlib.Path(f"cloudflare/netanya-{year}.json").read_text())
    calendar["times"].update(data["times"])
    calendar["items"].extend(data["items"])
pathlib.Path("web/api/library/netanya").write_text(json.dumps(calendar),encoding="utf8")
def get(url):
    req=urllib.request.Request(url,headers={"Accept":"application/json","User-Agent":"Together/0.5.0 (text library build)"})
    with urllib.request.urlopen(req,timeout=12) as r:
        return json.load(r)
def allowed(license):
    return bool(re.fullmatch(r"public domain|cc0(?:[- ]1\.0)?|cc[- ]by(?:[- ]sa)?(?:[- ][1-4]\.0)?",str(license or "").strip(),re.I))
class Plain(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.parts=[]
    def handle_data(self,s): self.parts.append(s)
def clean(s):
    p=Plain();p.feed(s);return "".join(p.parts).strip()
def validate(chapters):
    return isinstance(chapters,list) and len(chapters)==150 and all(isinstance(c,list) and c and all(isinstance(v,str) and re.search(r"[\u05d0-\u05ea]",v) for v in c) for c in chapters) and len(chapters[118])==176
try:
    base="https://storage.googleapis.com/sefaria-export/json/Tanakh/Writings/Psalms/Hebrew/"
    title="Miqra according to the Masorah"
    data=get(base+urllib.parse.quote(title+".json"))
    if data.get("versionTitle")!=title or not allowed(data.get("license")): raise ValueError("Unverified edition or license")
    chapters=[[clean(v) for v in c] for c in data["text"]]
    if not validate(chapters): raise ValueError("Incomplete Psalms")
    credit="Sefaria · "+title+" · "+data["license"]+" · "+str(data.get("versionSource",""))
except Exception as e:
    print("Bulk export unavailable; trying individual chapters:",type(e).__name__)
    def one(i):
        q=urllib.parse.urlencode({"version":"hebrew|Miqra according to the Masorah","return_format":"text_only","fill_in_missing_segments":"0"})
        d=get("https://www.sefaria.org/api/v3/texts/Psalms."+str(i)+"?"+q)
        v=next(v for v in d["versions"] if v.get("versionTitle")=="Miqra according to the Masorah" and allowed(v.get("license")))
        return v["text"],"Sefaria · "+v["versionTitle"]+" · "+v["license"]+" · "+str(v.get("versionSource",""))
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            rows=list(pool.map(one,range(1,151)))
        chapters=[r[0] for r in rows]; credit=rows[0][1]
        if len(set(r[1] for r in rows))!=1 or not validate(chapters):raise ValueError("Incomplete or mixed edition")
    except Exception as e:
        print("::warning::Offline corpus unavailable: "+type(e).__name__+"; cannot ship an incomplete reader")
        raise SystemExit(1)
OUT.write_text(json.dumps({"chapters":chapters,"credit":credit},ensure_ascii=False),encoding="utf-8")
print("Validated 150 chapters, including 176 verses in Psalm 119.")

import subprocess, zipfile, io, hashlib
# Extract city records only, without executing any package code.
release=get('https://pypi.org/pypi/geonamescache/3.0.0/json')
wheel=next(x for x in release['urls'] if x['filename'].endswith('.whl'))
raw=urllib.request.urlopen(wheel['url'],timeout=90).read()
assert hashlib.sha256(raw).hexdigest()==wheel['digests']['sha256']
with zipfile.ZipFile(io.BytesIO(raw)) as z:
    cities=json.loads(z.read(next(n for n in z.namelist() if n.endswith('/cities5000.json'))))
    countries=json.loads(z.read(next(n for n in z.namelist() if n.endswith('/countries.json'))))
rows=[[c['name']+', '+countries.get(c['countrycode'],{}).get('name',c['countrycode']),c['latitude'],c['longitude'],c['timezone'],c['countrycode']] for c in sorted(cities.values(),key=lambda c:-c['population']) if c.get('timezone')]
assert len(rows)>20000
pathlib.Path('web/places.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
print('Bundled cities:',len(rows),flush=True)
subprocess.run(['npm','install','--prefix','scripts','--no-save','--ignore-scripts','--no-audit','--no-fund','@hebcal/core@5'],check=True)
subprocess.run(['node','scripts/dates.mjs'],check=True)

def french_psalms():
    name="Bible du Rabbinat 1899 [fr]"
    def validate_fr(raw):
        rows=[[clean(v) for v in c] for c in raw]
        if len(rows)!=150 or len(rows[118])!=176:
            raise ValueError("Incorrect French chapter count "+str(len(rows)))
        gaps=[(i+1,j+1) for i,c in enumerate(rows) for j,v in enumerate(c) if not v]
        mismatches=[(i+1,len(a),len(b)) for i,(a,b) in enumerate(zip(chapters,rows)) if len(a)!=len(b)]
        print("French gaps",gaps[:20],"different lengths",mismatches[:20],flush=True)
        if gaps or mismatches: raise ValueError("Missing verses")
        return rows
    for directory in ['English','French']:
        try:
            d=get(base.replace('Hebrew/',directory+'/')+urllib.parse.quote(name+'.json'))
            print('French metadata',d.get('versionTitle'),d.get('license'),flush=True)
            if d.get("versionTitle")==name and allowed(d.get("license")):
                return validate_fr(d["text"])
        except Exception as err: print("French",directory,str(err),flush=True)
    def one_fr(i):
        q=urllib.parse.urlencode({"version":"french|"+name,"return_format":"text_only","fill_in_missing_segments":"0"})
        d=get("https://www.sefaria.org/api/v3/texts/Psalms."+str(i)+"?"+q)
        v=next(v for v in d["versions"] if v.get("versionTitle")==name and allowed(v.get("license")))
        return v["text"]
    one_fr(1)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        return validate_fr(list(pool.map(one_fr,range(1,151))))
try:
    fr=french_psalms()
    pathlib.Path("web/fr.json").write_text(json.dumps(fr,ensure_ascii=False),encoding="utf-8")
    print("French corpus validated",flush=True)
except Exception as err:
    raise RuntimeError('French Psalms unavailable') from err

# Traditional Hebrew weekday liturgy, Wikisource transcription via Sefaria.
def bundle_prayer():
    name='Weekday Siddur Chabad'
    base='https://storage.googleapis.com/sefaria-export/json/'
    d=get(base+urllib.parse.quote('Liturgy/Siddur/'+name+'/Hebrew/Wikisource.json'))
    assert d['versionTitle']=='Wikisource' and d['language']=='he' and d['title']==name
    root=d['text']
    print('Siddur source',list(root)[:8],list(d),flush=True)
    def flatten(obj):
        if isinstance(obj,dict):
            for child in obj.values():yield from flatten(child)
        elif isinstance(obj,list):
            for child in obj:yield from flatten(child)
        elif isinstance(obj,str):
            for part in re.split(r'<br\s*/?>',obj,flags=re.I):
                text=clean(part)
                if text:yield text
    services=[]
    for office in ['Shacharit','Mincha','Maariv']:
        src=root[office]
        sections=src.items() if isinstance(src,dict) else [(office,src)]
        blocks=[]
        for k,v in sections:
            lines=list(flatten(v))
            if lines:blocks.append([k,lines])
        print('Siddur office',office,[(k,len(ls),sum(map(len,ls))) for k,ls in blocks],flush=True)
        assert blocks and sum(len(row) for _,ls in blocks for row in ls)>1000
        services.append(blocks)
    pathlib.Path('web/prayer.json').write_text(json.dumps(services,ensure_ascii=False),encoding='utf-8')
bundle_prayer()

def bundle_torah(book):
    source="https://storage.googleapis.com/sefaria-export/json/Tanakh/Torah/"+book+"/"
    result={}
    for lang,directory,title in [('he','Hebrew','Miqra according to the Masorah'),('fr','English','Bible du Rabbinat 1899 [fr]')]:
        data=get(source+directory+'/'+urllib.parse.quote(title+'.json'))
        if data.get('versionTitle')!=title or not allowed(data.get('license')):
            raise ValueError((book,title,data.get('license')))
        result[lang]=[[clean(v) for v in chapter] for chapter in data['text']]
        result[lang+'Credit']='Sefaria · '+title+' · '+data['license']+' · '+str(data.get('versionSource',''))
    expected={'Genesis':50,'Exodus':40,'Leviticus':27,'Numbers':36,'Deuteronomy':34}
    if any(len(result[k])!=expected[book] for k in ('he','fr')): raise ValueError(book)
    gaps=[(i,len(h),len(f)) for i,(h,f) in enumerate(zip(result['he'],result['fr']),1) if len(h)!=len(f) or not all(h+f)]
    print('Torah verification',book,sum(map(len,result['he'])),gaps,flush=True)
    pathlib.Path('web/torah'+book+'.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(bundle_torah,['Genesis','Exodus','Leviticus','Numbers','Deuteronomy']))

# Show the dated Hayom Yom immediately, even on the first launch without a network.
# Older Android shells can receive only index.html through their interface updater.
from bundle_hayom import embed_hayom
embed_hayom(pathlib.Path('web'))

# Android also distributes this page as a standalone interface update.
from bundle_dvar import embed_dvar
embed_dvar(pathlib.Path('web'))

# Both installed interfaces and the web use the same local weekly programme.
# The source catalogue contains only short prompts and public JEM video IDs.
page = pathlib.Path('web/index.html')
weeks = json.loads(pathlib.Path('web/rabbi.json').read_text(encoding='utf-8'))
before, start, tail = page.read_text(encoding='utf-8').partition('/*rabbi*/')
_, end, after = tail.partition('/*endRabbi*/')
if not start or not end:
    raise ValueError('Missing video catalogue markers')
catalogue = json.dumps(weeks, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
page.write_text(before + start + catalogue + end + after, encoding='utf-8')
subprocess.run(['node', 'scripts/test_rabbi.cjs'], check=True)

# Include the offline globe before calculating the interface digest.
from bundle_globe import embed_globe
embed_globe(pathlib.Path('web'))

# Publish the digest of the exact offline-compatible interface.
manifest=pathlib.Path('web/android-update.json')
metadata=json.loads(manifest.read_text())
metadata['htmlSha256']=hashlib.sha256(pathlib.Path('web/index.html').read_bytes()).hexdigest()
manifest.write_text(json.dumps(metadata),encoding='utf-8')
print('Android interface SHA256',metadata['htmlSha256'])

# Workers Builds runs this entry point before Wrangler publishes the web directory.
import os
if os.getenv("WORKERS_CI") or os.getenv("WORKERS_CI_COMMIT_SHA"):
    import subprocess, sys
    subprocess.run([sys.executable, "scripts/workers_audio.py"], check=True)
