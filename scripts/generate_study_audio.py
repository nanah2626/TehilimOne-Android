"""Generate daily study MP3s locally, without a paid API.
Requires espeak-ng and ffmpeg on the build machine.
This is a baseline synthetic voice, not the final natural voice.
"""
import json
import pathlib
import subprocess
import tempfile
import re

root = pathlib.Path(__file__).resolve().parents[1]
lessons = json.loads((root / "web/lessons.json").read_text(encoding="utf-8"))
out = root / "web/audio/studies"
out.mkdir(parents=True, exist_ok=True)
for day, row in lessons.items():
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
        continue
    for kind in ("torahreading", "torahreadingIL", "tanya"):
        item = row.get(kind)
        if not item or not isinstance(item.get("text"), str):
            continue
        target = out / f"{day}-{kind}.mp3"
        with tempfile.TemporaryDirectory() as tmp:
            wav = pathlib.Path(tmp) / "speech.wav"
            subprocess.run(["espeak-ng", "-v", "fr", "-s", "165", "-w", str(wav), "--stdin"], input=item["text"], text=True, check=True)
            subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-af", "loudnorm=I=-16:TP=-3.5:LRA=8,aresample=22050,alimiter=limit=0.75:level=false,volume=-1.2dB", "-b:a", "48k", str(target)], check=True)
        print(target.relative_to(root))
