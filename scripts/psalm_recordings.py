"""Rebuild with python scripts/psalm_recordings.py --record after bundling the library.
Each archive is an independent set of MP3s. Check the exact text before publishing.
"""
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
from pathlib import Path
import argparse
import json
import os
import tempfile
import zipfile
from french_voice import WEB, Narrator, prepare

BANK = WEB.parent / 'recordings' / 'fr'
AUDIO = WEB / 'audio' / 'psalms-v1' / 'fr'


def groups():
    chapters = json.loads((WEB / 'fr.json').read_text())
    if len(chapters) != 150 or sum(map(len, chapters)) != 2527:
        raise ValueError('Unexpected psalm count')
    batch = {}
    for ch, verses in enumerate(chapters, 1):
        for i, text in enumerate(verses):
            batch[f'{ch}/{i}.mp3'] = text
            if len(batch) == 100:
                yield batch
                batch = {}
    if batch:
        yield batch


def key(group):
    content = json.dumps(group, ensure_ascii=False, sort_keys=True).encode()
    return sha256(content).hexdigest().encode('ascii')


def publish():
    count = 0
    for n, group in enumerate(groups(), 1):
        with zipfile.ZipFile(BANK / f'{n:02}.zip') as pack:
            if pack.comment != key(group) or set(pack.namelist()) != set(group):
                raise ValueError(f'French psalm text changed, regenerate pack {n}')
            for name in group:
                target = AUDIO / name
                target.parent.mkdir(parents=True, exist_ok=True)
                data = pack.read(name)
                if len(data) < 1200 or data[:1] != b'\xff':
                    raise ValueError(f'Invalid MP3 {name}')
                target.write_bytes(data)
                count += 1
    print('Published French SIWIS verses:', count, flush=True)


def init(path):
    global voice
    voice = Narrator(path, 1)


def record(task):
    n, group = task
    name = BANK / f'{n:02}.zip'
    if name.exists():
        with zipfile.ZipFile(name) as pack:
            if pack.comment == key(group) and set(pack.namelist()) == set(group) and not pack.testzip():
                return
    with zipfile.ZipFile(name.with_suffix('.tmp'), 'w') as pack:
        for path, text in group.items():
            pcm = voice.samples(text)
            pack.writestr(path, voice.encode(pcm))
        pack.comment = key(group)
    name.with_suffix('.tmp').replace(name)
    print('Recorded', n, name.stat().st_size, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--record', action='store_true')
    parser.add_argument('--jobs', type=int, default=min(os.cpu_count() or 1, 4))
    args = parser.parse_args()
    if args.record:
        BANK.mkdir(exist_ok=True, parents=True)
        with tempfile.TemporaryDirectory() as td:
            path = Path(os.environ.get('PIPER_DIR', td)).resolve()
            prepare(path)
            with ProcessPoolExecutor(args.jobs, initializer=init, initargs=(path,)) as pool:
                list(pool.map(record, enumerate(groups(), 1)))
    publish()
