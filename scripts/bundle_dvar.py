"""Bundle original study notes only. Linked French booklets stay at source."""
import json
import re


def studies(web):
    rows = json.loads((web / 'dvar.json').read_text(encoding='utf-8'))
    seen = set()
    for row in rows:
        slug = row['id']
        if not re.fullmatch('[a-z-]+', slug) or slug in seen:
            raise ValueError('Invalid or duplicate Dvar Malkhout ID')
        if row['book'] not in {'berechit', 'chemot', 'vayikra', 'bamidbar', 'devarim', 'fetes'}:
            raise ValueError('Unknown collection ' + slug)
        if not row['source'].startswith('https://chabadpedia.net/fr/') or (
            'extra' in row and not row['extra'].startswith('https://dvarmalkhout.e-monsite.com/medias/files/')):
            raise ValueError('Unrecognised study link ' + slug)
        if not row['paragraphs'] or not all(
            s.strip() for s in [row['title'], row['label'], *row['paragraphs'], row['question']]):
            raise ValueError('Missing text ' + slug)
        seen.add(slug)
    if not rows:
        raise ValueError('Empty Dvar Malkhout collection')
    return rows


def embed_dvar(web):
    rows = studies(web)
    page = web / 'index.html'
    before, start, rest = page.read_text(encoding='utf-8').partition('/*dvar*/')
    _, end, after = rest.partition('/*endDvar*/')
    if not start or not end:
        raise ValueError('Missing Dvar Malkhout markers')
    data = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    page.write_text(before + start + data + end + after, encoding='utf-8')
    print('Offline Dvar Malkhout studies:', len(rows), flush=True)
