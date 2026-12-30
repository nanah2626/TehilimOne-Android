"""Keep the country shapes and public directory in the HTML delivered to old WebViews.

earth-110m.json is Natural Earth 1:110m, public domain, as TopoJSON from
https://github.com/vega/vega-datasets/blob/main/data/world-110m.json
Markers are approximate city locations, never coordinates of private residences.
Each centre links to its public directory record or community contact page.
"""
from collections import Counter
from urllib.parse import urlsplit
import json
import re


def embed_globe(web):
    places = json.loads((web / 'beth-habad.json').read_text(encoding='utf-8'))
    topo = json.loads((web / 'earth-110m.json').read_text(encoding='utf-8'))
    assert topo['type'] == 'Topology' and len(topo['objects']['countries']['geometries']) > 150
    seen = set()
    counts = Counter()
    for item in places:
        key = (item['country'], item['city'])
        if not re.fullmatch('[A-Z]{2}', key[0]) or not key[1].strip() or key in seen:
            raise ValueError(f'Invalid or duplicate place {key}')
        seen.add(key)
        if not (-90 <= item['lat'] <= 90 and -180 <= item['lon'] <= 180 and item['centers']):
            raise ValueError(f'Invalid map point {key}')
        for center in item['centers']:
            src = urlsplit(center['url'])
            if src.scheme != 'https' or src.username or src.port or not src.hostname:
                raise ValueError(f'Invalid source {key}')
            if not center['name'].strip() or not (center['rabbi'].strip() or center['phone']):
                raise ValueError(f'Missing contact {key}')
            if center['phone'] and not re.fullmatch(r'[+][1-9][0-9]{6,14}', center['phone'].replace(' ', '')):
                raise ValueError(f'Invalid international phone {key}')
            counts[key[0]] += 1
    if len(counts) < 100 or not {'IL','FR','US','BR','ZA','AU','JP'}.issubset(counts):
        raise ValueError('Incomplete Beth Habad directory')
    page = web / 'index.html'
    before, start, tail = page.read_text(encoding='utf-8').partition('/*globeData*/')
    _, end, after = tail.partition('/*endGlobeData*/')
    if not start or not end:
        raise ValueError('Missing globe markers')
    data = json.dumps([places, topo], ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    result = before + start + data + end + after
    if len(result.encode('utf-8')) >= 2 * 1024 * 1024:
        raise ValueError('Interface larger than Android update limit')
    page.write_text(result, encoding='utf-8')
    print('Beth Habad:', sum(counts.values()), 'centres in', len(places), 'cities and', len(counts), 'countries/territories')
