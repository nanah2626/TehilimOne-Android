"""Publish French narration for the Sidour notes, studies and bilingual player."""
import json
import os
import re
import tempfile
from pathlib import Path
from french_voice import WEB, Narrator, prepare
from bundle_dvar import studies

AUDIO = WEB / 'audio'


def write(rel, data):
    p = AUDIO / (rel + '.mp3')
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)


def render(voice):
    # The index is also the interface downloaded by older Android installations.
    html = (WEB / 'index.html').read_text()
    notes = json.loads(re.search(r'const notesFR=new Map\(Object.entries\((\{.*\})\)\)', html)[1])
    extra = json.loads(re.search(r'const extraNotes=(\[.*\])', html)[1])
    for i, text in enumerate([*notes.values(), *extra]):
        write(f'fr/sidour/{i}', voice.encode(voice.samples(text)))
    print('SIWIS · Sidour', len(notes) + len(extra), flush=True)
    # Speak the same blocks as playDvar(), including its reflection question.
    # No requests to the external PDF or article hosts during the build.
    collection = studies(WEB)
    for row in collection:
        paragraphs = [row['title'], *row['paragraphs'], row['question']]
        pieces = []
        for block in paragraphs:
            parts = re.split(r'(?<=[.!?])\s+', block.strip())
            pieces.append(bytes(int(.15 * voice.hz) * 2).join(voice.samples(s) for s in parts))
        track = bytes(int(.42 * voice.hz) * 2).join(pieces)
        write('fr/dvar/' + row['id'], voice.encode(track))
    print('SIWIS · Dvar Malkhout', len(collection), flush=True)
    rows = json.loads((WEB / 'lessons.json').read_text())
    days = sorted(d for d in rows if re.fullmatch(r'\d{4}-\d\d-\d\d', d))
    if not days:
        raise ValueError('No daily studies')
    for day in days:
        for kind in ('tanya', 'torahreading', 'torahreadingIL'):
            item = rows[day].get(kind)
            if not item:
                continue
            parts = re.split(r'(?<=[.!?])\s+', item['text'].strip())
            pieces = [voice.samples(t) for t in parts if t]
            # Bilingual playback uses exactly one French sentence per Hebrew line.
            if kind == 'tanya' and len(item.get('he', [])) == len(pieces):
                for i, pcm in enumerate(pieces):
                    write(f'fr/tanya/{day}/{i}', voice.encode(pcm))
            gap = bytes(int(.17 * voice.hz) * 2)
            write(f'studies/{day}-{kind}', voice.encode(gap.join(pieces), 80))
        print('SIWIS · études', day, flush=True)
    # Keep daily Torah verses within the rolling study period. The JS parser
    # used for display also determines the book/chapter/verse numbers here.
    import subprocess
    passages = json.loads(subprocess.check_output(['node', 'scripts/study_passages.cjs']))
    print('Preparing SIWIS · Torah', len(passages), flush=True)
    books = {}
    for book, chapter, verse in passages:
        if book not in books:
            books[book] = json.loads((WEB / f'torah{book}.json').read_text())['fr']
        text = books[book][chapter - 1][verse - 1]
        write(f'fr/torah/{book}/{chapter}/{verse}', voice.encode(voice.samples(text)))
    print('SIWIS · Torah', len(passages), flush=True)


def enhance():
    with tempfile.TemporaryDirectory() as td:
        path = Path(os.environ.get('PIPER_DIR', td)).resolve()
        prepare(path)
        render(Narrator(path))


if __name__ == '__main__':
    enhance()
