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
