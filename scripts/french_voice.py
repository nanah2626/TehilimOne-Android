"""French narration, SIWIS (University of Edinburgh, CC BY 4.0) via Piper.
Only the app's published texts are synthesized, never user input or intentions.
https://datashare.is.ed.ac.uk/handle/10283/2353
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import urllib.request

WEB = Path(__file__).resolve().parents[1] / 'web'
MODEL = 'fr_FR-siwis-medium.onnx'
URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/siwis/medium/'
CHECKSUMS = {
    MODEL: 'b1d946fd68d0347155fa59bce0a018924abbef3c1561181db45ca463d83963ef',
    MODEL + '.json': '3b3efdbcdcae930c40d8255527170ec5c87bf05e510b67f53d75fd028df40f43',
}


def prepare(path):
    path.mkdir(exist_ok=True, parents=True)
    for name, digest in CHECKSUMS.items():
        dest = path / name
        for attempt in range(3):
            if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest() == digest:
                break
            try:
                with urllib.request.urlopen(URL + name, timeout=80) as resp:
                    data = resp.read(67000000)
                if hashlib.sha256(data).hexdigest() != digest:
                    raise ValueError('Unexpected SIWIS file')
                dest.write_bytes(data)
                break
            except (OSError, ValueError):
                if attempt == 2:
                    raise
                time.sleep(2)
    if not (path / 'piper_tts').is_dir():
        subprocess.run([sys.executable, '-m', 'pip', 'install', '--only-binary=:all:',
                        '--target', str(path), 'piper-tts==1.9.3', 'lameenc==1.8.5'], check=True, timeout=180)


class Narrator:
    def __init__(self, path, threads=2):
        sys.path.insert(0, str(path))
        from piper_tts import PiperVoice, PiperConfig, SynthesisConfig
        import onnxruntime as ort
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = threads
        opts.inter_op_num_threads = 1
        config = PiperConfig.from_dict(json.loads((path / (MODEL + '.json')).read_text()))
        session = ort.InferenceSession(str(path / MODEL), sess_options=opts, providers=['CPUExecutionProvider'])
        self.voice = PiperVoice(session=session, config=config)
        self.hz = config.sample_rate
        self.settings = SynthesisConfig(length_scale=1.07, noise_scale=.54, noise_w_scale=.38,
                                        sentence_silence=.16)

    def samples(self, text):
        import numpy as np
        # Leave display text intact. Avoid spelling out the abbreviation as two words.
        text = re.sub(r'\bD[.‑-]ieu\b', 'Dieu', text).replace('’', "'").strip()
        chunks = [c.audio_float_array for c in self.voice.synthesize(text, self.settings)]
        if not chunks:
            raise ValueError('Missing narration')
        pcm = np.concatenate(chunks)
        if not np.isfinite(pcm).all() or len(pcm) < self.hz * len(text) / 42 or np.max(np.abs(pcm)) < .04:
            raise ValueError('Empty or incomplete narration')
        # Even out short verses and soften peaks without clipping. Keep the original pitch.
        rms = np.sqrt(np.mean(pcm * pcm))
        gain = np.clip(.134 / max(.001, rms), .8, 2.6)
        return (.92 * np.tanh(pcm * gain) * 32767).astype('<i2').tobytes()

    def encode(self, pcm, bitrate=64):
        import lameenc
        encoder = lameenc.Encoder()
        encoder.set_channels(1)
        encoder.set_in_sample_rate(self.hz)
        encoder.set_bit_rate(bitrate)
        encoder.set_quality(3)
        data = bytes(encoder.encode(pcm) + encoder.flush())
        if len(data) < 1200:
            raise ValueError('Missing audio')
        return data
