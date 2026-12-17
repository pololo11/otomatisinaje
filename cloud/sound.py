"""Weekly instrumental score and timed Indonesian dialogue."""
import datetime as dt
from pathlib import Path
import random,subprocess as sp,wave
import numpy as np
from voices import cues,filename,NUMBERS

SR=24000
def week(slot):
    date=dt.date.fromisoformat(slot[:10])
    return date-dt.timedelta(days=(date.weekday()-5)%7)

DURATION=38
def score(slot):
    saturday=week(slot)
    rng=random.Random(saturday.isoformat())
    idx=(saturday-dt.date(2026,12,12)).days//7
    # Consecutive Saturdays use different tempos, rhythmic figures and harmony.
    beat=60/[100,112,96,120,104,108][idx%6]
    root=45+rng.randrange(6)
    changes=[(0,5,9,7),(5,7,4,9),(0,9,2,7),(9,5,0,7)][idx%4]
    rhythm=[(0,3,5,7),(0,2,3,6),(1,3,4,6),(0,2,5,6)][idx%4]
    motif=[rng.choice((0,1,2,3,4)) for _ in range(8)]
    mix=np.zeros(DURATION*SR)
    def note(start,midi,gain,length,kind):
        pos=round(start*SR)
        t=np.arange(min(round(length*SR),len(mix)-pos))/SR
        a=2*np.pi*440*2**((midi-69)/12)*t
        wave=np.sin(a)+(.08+.07*(idx%4))*np.sin(2*a)
        if kind=='pluck':wave+=.12*np.sin(3*a)
        if kind=='kick':wave=np.sin(2*np.pi*(51*t+2*(1-np.exp(-50*t))))
        mix[pos:pos+len(t)]+=gain*np.minimum(t*175,1)*np.exp(-5*t/length)*wave
    for bar in range(100):
        start=4*beat*bar
        if start>=DURATION:break
        step=changes[bar%4]
        chord=[root+step+k for k in (0,3 if step in (2,4,9) else 4,7,12,19)]
        for b in (0,2):
            note(start+b*beat,chord[0]-12,.13,beat*1.65,'bass')
            note(start+b*beat,40,.09,.24,'kick')
        for b in (0,1.5,3):
            for n in chord[:3]:note(start+b*beat,n+12,.043,beat*1.4,'keys')
        for j,b in enumerate(rhythm):
            note(start+b*.5*beat,chord[motif[j+4*(bar%2)]]+12,.059,.39,'pluck')
    mix[-SR:]*=np.linspace(1,0,SR)
    return mix

def decode(ff,path,window):
    cmd=[ff,'-v','error','-i',str(path),'-ar',str(SR),'-ac','1','-f','f32le','-']
    x=np.frombuffer(sp.check_output(cmd),dtype='<f4')
    active=np.flatnonzero(abs(x)>.006)
    if not len(active):raise ValueError('Silent line')
    x=x[max(0,active[0]-1200):active[-1]+2100]
    limit=int((window-.36)*SR)
    if len(x)>limit:
        rate=len(x)/limit*1.02
        if rate>1.55:raise ValueError('Dialogue too long')
        x=np.frombuffer(sp.check_output([ff,'-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-',
              '-af',f'atempo={rate:.5f}','-f','f32le','-'],input=x.tobytes()),dtype='<f4')
    if not .35*SR<len(x)<limit+.1*SR:raise ValueError('Check dialogue duration')
    return .89*np.tanh(x*(.155/np.sqrt(np.mean(x*x))))

def soundtrack(item,ff):
    music=score(item['slot'])
    talk=np.zeros_like(music)
    gain=np.full(len(music),.53)
    clips=[]
    for i,(_,window,name,text) in enumerate(cues(item['row'])):
        x=decode(ff,Path('voices')/filename(name,text),window)
        if 6<=i<10:
            number=decode(ff,Path('voices')/filename(name,NUMBERS[i-6]),1.6)
            x=np.concatenate([number,np.zeros(int(.09*SR)),x])
        clips.append(x)
    # Allocate time according to actual speech, leaving short pauses and a clear ending.
    gap=.22
    length=sum(map(len,clips))/SR
    tempo=max(1.,length/(DURATION-len(clips)*gap-.4))
    if tempo>1.35:raise ValueError('Speech exceeds time budget')
    if tempo>1:
        for i,x in enumerate(clips):
            clips[i]=np.frombuffer(sp.check_output([ff,'-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-',
                '-af',f'atempo={tempo:.5f}','-f','f32le','-'],input=x.astype('<f4').tobytes()),dtype='<f4')
    gap=(DURATION-.35-sum(map(len,clips))/SR)/len(clips)
    if gap<.1:raise ValueError('Missing pause')
    starts=[]
    cursor=0
    for i,x in enumerate(clips):
        starts.append(cursor/SR)
        a=cursor+round(min(.14,gap*.5)*SR)
        if i==len(clips)-1:
            a=len(talk)-len(x)-round(.35*SR)
            starts[-1]=a/SR-.1
        b=a+len(x)
        cursor+=len(x)+round(gap*SR)
        talk[a:b]=x
        gain[a:b]=.14
        for lo,hi,left,right in [(max(0,a-3000),a,.53,.14),(b,min(len(gain),b+6000),.14,.53)]:
            gain[lo:hi]=np.minimum(gain[lo:hi],np.linspace(left,right,hi-lo))
    mix=talk+music*gain
    mix*=.89/max(.89,np.max(abs(mix)))
    with wave.open('music.wav','wb') as w:
        w.setparams((1,2,SR,0,'NONE','NONE'))
        w.writeframes((mix*32767).astype('<i2').tobytes())
    return starts
