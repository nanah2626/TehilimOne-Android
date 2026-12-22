"""Render only public French study texts at build time. No user data is sent.
SIWIS French Speech Synthesis Database (CC BY 4.0), rhasspy Piper SIWIS medium.
https://datashare.is.ed.ac.uk/handle/10283/2353
"""
import hashlib, json, os, re, subprocess, sys, tempfile, urllib.request, wave
from pathlib import Path
from array import array
WEB = Path(__file__).resolve().parents[1]/'web'
MODEL = 'fr_FR-siwis-medium.onnx'
URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/siwis/medium/'
DIGEST = 'b1d946fd68d0347155fa59bce0a018924abbef3c1561181db45ca463d83963ef'

def render():
    with tempfile.TemporaryDirectory() as td:
        path=Path(td)
        for name in (MODEL,MODEL+'.json'):
            with urllib.request.urlopen(URL+name,timeout=35) as response:
                data=response.read(67000000)
            if name==MODEL and hashlib.sha256(data).hexdigest()!=DIGEST:
                raise ValueError('Unexpected SIWIS model')
            (path/name).write_bytes(data)
        subprocess.run([sys.executable,'-m','pip','install','--only-binary=:all:','--target',td,'piper-tts>=1.5,<2','lameenc==1.8.5'],check=True,timeout=150)
        sys.path.insert(0,td)
        from piper import PiperVoice
        import lameenc
        voice=PiperVoice.load(str(path/MODEL))
        folder=WEB/'audio/studies'
        rows=json.loads((WEB/'lessons.json').read_text())
        for mp3 in sorted(folder.glob('*.mp3'),reverse=True):
            day,kind=mp3.stem[:10],mp3.stem[11:]
            text=rows[day][kind]['text']
            with wave.open(str(path/'study.wav'),'wb') as out:
                voice.synthesize_wav(text,out)
            with wave.open(str(path/'study.wav'),'rb') as src:
                hz=src.getframerate()
                pcm=array('h',src.readframes(src.getnframes()))
                if src.getnchannels()!=1 or len(pcm)<hz*len(text)/35 or max(pcm)<800:
                    raise ValueError('Short or quiet recording')
            enc=lameenc.Encoder()
            enc.set_channels(1)
            enc.set_in_sample_rate(hz)
            enc.set_bit_rate(80)
            enc.set_quality(2)
            audio=enc.encode(pcm.tobytes())+enc.flush()
            if len(audio)<4096:raise ValueError('Missing speech')
            mp3.write_bytes(audio)
            print('SIWIS',mp3.name,len(audio),flush=True)

def enhance():
    try:
        subprocess.run([sys.executable,str(Path(__file__).resolve())],check=True,timeout=355,env={**os.environ,'OMP_NUM_THREADS':'2','OPENBLAS_NUM_THREADS':'1'})
    except (subprocess.SubprocessError,OSError) as err:
        print('Keep available fallback recordings:',err,flush=True)

if __name__=='__main__':render()
