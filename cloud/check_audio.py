import os,sys,shutil,json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from voices import filename,cues,NUMBERS
from sound import decode,SR
os.chdir('work')
ff=shutil.which('ffmpeg')
if not ff:
 import imageio_ffmpeg
 ff=imageio_ffmpeg.get_ffmpeg_exe()
def check(cue):
    _,length,name,text=cue
    path=Path('voices')/filename(name,text)
    if not path.exists() and '--partial' in sys.argv:return None
    x=decode(ff,path,length)
    if not np.isfinite(x).all() or np.max(abs(x))>.9 or np.sqrt(np.mean(x*x))<.045:
        raise ValueError('Unusable voice clip')
    return len(x)/SR
rows=Path('scripts.txt').read_text(encoding='utf-8-sig').strip().splitlines()
lines=[cue for r in rows for cue in cues(r.split('|'))]
lines.extend((0,1.6,list(cues(row.split('|')))[5][2],num) for row in rows for num in NUMBERS)
with ThreadPoolExecutor(4) as pool:
    results=[n for n in pool.map(check,lines) if n]
print(len(results),'of',len(lines),'cues verified, longest %.2f seconds'%max(results))
