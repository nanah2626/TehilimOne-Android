"""Build static, device-independent Tehilim audio from the validated site corpus."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import os
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"

def spoken_hebrew(verse):
    verse = re.sub(r"[\u0591-\u05af\u05bd\u05c0\u05c4\u05c5]", "", verse).replace("־", " ").replace("׃", ".")
    return re.sub(r"י[\u05b0-\u05bc\u05c1\u05c2]*ה[\u05b0-\u05bc]*ו[\u05b0-\u05bc]*ה", "הַשֵּׁם", verse)

def record(job):
    lang, chapter, index, verse = job
    folder = WEB / "audio" / "psalms-v1" / lang / str(chapter)
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "speech.wav"
        audio = folder / (str(index) + ".mp3")
        subprocess.run(["espeak-ng", "-v", lang, "-s", "165", "-w", str(wav), "--stdin"],
                       input=verse, encoding="utf-8", check=True)
        if wav.stat().st_size <= 100:
            raise RuntimeError("Empty synthesis: %s %s:%s" % (lang, chapter, index + 1))
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-threads", "1",
                        "-i", str(wav), "-ac", "1", "-af",
                        "loudnorm=I=-16:TP=-4:LRA=8,aresample=16000,alimiter=limit=0.72:level=false,volume=-1.2dB",
                        "-codec:a", "libmp3lame", "-b:a", "16k", "-ar", "16000",
                        str(audio)], check=True)
        if audio.stat().st_size <= 300:
            raise RuntimeError("Empty audio: %s %s:%s" % (lang, chapter, index + 1))

def main():
    fr = json.loads((WEB / "fr.json").read_text(encoding="utf-8"))
    he = json.loads((WEB / "api/library/offline/psalms").read_text(encoding="utf-8"))["chapters"]
    if len(fr) != 150 or len(he) != 150 or len(he[118]) != 176:
        raise ValueError("Invalid Psalms corpus")
    if any(not a or len(a) != len(b) for a, b in zip(fr, he)):
        raise ValueError("French and Hebrew verses are not aligned")
    jobs = [(lang, chapter, index, spoken_hebrew(verse) if lang == "he" else verse)
            for lang, corpus in [("fr", fr), ("he", he)]
            for chapter, verses in enumerate(corpus, 1)
            for index, verse in enumerate(verses)]
    if any(not text.strip() for *_, text in jobs):
        raise ValueError("Empty verse")
    with ThreadPoolExecutor(max_workers=min(4, os.cpu_count() or 1)) as pool:
        for _ in pool.map(record, jobs):
            pass
    print(f"Generated {len(jobs)} Psalms MP3s")

if __name__ == "__main__":
    main()
