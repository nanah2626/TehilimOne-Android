"""Include the short, dated reflections in the offline interface, before hashing it."""
import json
import re
from datetime import date


def embed_hayom(web):
    rows = json.loads((web / 'lessons.json').read_text(encoding='utf-8'))
    short = {}
    for key, row in rows.items():
        if not re.fullmatch(r'\d{4}-\d\d-\d\d', key):
            continue
        text = row.get('hayomYom')
        if isinstance(text, str) and text.strip():
            short[date.fromisoformat(key).isoformat()] = text.strip()
    data = json.dumps(short, ensure_ascii=False, separators=(',', ':'))
    # Literal data only, even when a summary contains HTML or a closing script tag.
    data = data.replace('<', r'\u003c').replace('/', r'\/')
    page = web / 'index.html'
    before, start, rest = page.read_text(encoding='utf-8').partition('/*hayom*/')
    _, end, after = rest.partition('/*endHayom*/')
    if not start or not end:
        raise ValueError('Missing Hayom Yom markers')
    page.write_text(before + start + data + end + after, encoding='utf-8')
    print('Hayom Yom entries:', len(short))
