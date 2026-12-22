"""Generate static audio in Workers Builds without system package installation."""
import ctypes as C
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import os
from generate_psalm_audio import WEB, spoken_hebrew

deps = tempfile.TemporaryDirectory()
subprocess.run([sys.executable, "-m", "pip", "install", "--only-binary=:all:",
                "--target", deps.name, "espeakng-loader==0.2.4", "lameenc==1.8.5"], check=True)
sys.path.insert(0, deps.name)
import espeakng_loader
import lameenc

engine = C.CDLL(str(espeakng_loader.get_library_path()))
data = Path(espeakng_loader.get_data_path())
if data.name == "espeak-ng-data":
    data = data.parent
rate = engine.espeak_Initialize(2, 0, os.fsencode(data), 0x8000)  # synchronous
if rate <= 0:
    raise RuntimeError("Cannot initialize speech engine")
pcm = bytearray()

@C.CFUNCTYPE(C.c_int, C.c_void_p, C.c_int, C.c_void_p)
def collect(samples, count, events):
    if samples and count > 0:
        pcm.extend(C.string_at(samples, count * 2))
    return 0

engine.espeak_SetSynthCallback(collect)

def voice(language):
    if engine.espeak_SetVoiceByName(language.encode()) or engine.espeak_SetParameter(1, 165, 0):
        raise RuntimeError("Unavailable voice: " + language)

def save(text, relative, bitrate):
    payload = text.strip().encode()
    pcm.clear()
    if not payload or engine.espeak_Synth(payload, C.c_size_t(len(payload)+1), 0, 1, 0, 1, None, None):
        raise RuntimeError("Synthesis failed: " + relative)
    if len(pcm) < rate // 5 or not any(pcm):
        raise RuntimeError("Missing speech: " + relative)
    enc = lameenc.Encoder()
    enc.set_in_sample_rate(rate)
    enc.set_channels(1)
    enc.set_bit_rate(bitrate)
    enc.set_quality(5)
    audio = enc.encode(bytes(pcm)) + enc.flush()
    if len(audio) < 300:
        raise RuntimeError("Empty MP3: " + relative)
    path = WEB / "audio" / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(audio)

voice("fr")
studies = 0
for day, row in json.loads((WEB / "lessons.json").read_text()).items():
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
        continue
    for kind in ("torahreading", "torahreadingIL", "tanya"):
        if row.get(kind):
            save(row[kind]["text"], f"studies/{day}-{kind}.mp3", 64)
            studies += 1
if not studies:
    raise RuntimeError("Missing studies")
print("Recorded studies", studies, flush=True)
fr = json.loads((WEB / "fr.json").read_text())
he = json.loads((WEB / "api/library/offline/psalms").read_text())["chapters"]
if len(fr) != 150 or len(he) != 150 or len(he[118]) != 176 or any(
        not a or len(a) != len(b) for a,b in zip(fr, he)):
    raise ValueError("Invalid bilingual corpus")
count = 0
for lang, corpus in [("fr", fr), ("he", he)]:
    voice(lang)
    for chapter, verses in enumerate(corpus, 1):
        for index, verse in enumerate(verses):
            save(spoken_hebrew(verse) if lang == "he" else verse,
                 f"psalms-v1/{lang}/{chapter}/{index}.mp3", 32)
            count += 1
        if chapter % 25 == 0:
            print(lang, chapter, count, flush=True)
(WEB / "audio/build.txt").write_text(os.environ.get("WORKERS_CI_COMMIT_SHA", "local"))

from neural_studies import enhance
enhance()
