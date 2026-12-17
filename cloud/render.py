from voices import CAST,SPEAKERS,ending
from sound import soundtrack,DURATION
import os,sys,subprocess as sp,math,random,wave,json,shutil
from pathlib import Path
from functools import lru_cache
import numpy as np
from PIL import Image,ImageDraw,ImageFont
os.chdir('work')
ff=shutil.which('ffmpeg')
if not ff:
 import imageio_ffmpeg
 ff=imageio_ffmpeg.get_ffmpeg_exe()
item=json.loads(Path('job.json').read_text(encoding='utf8'))
brand,room,hook,*rest=item['row']
speech,tips,cta=rest[:4],rest[4:8],rest[8]
names=CAST[room]
colors={'Volt':'#643ae5','Komet':'#d82878','Rotor':'#bf5006','Siklon':'#008459'}
ink='#191e42'; paper='#fffdfa'
blue=colors[names[1]]
rng=random.Random(item['slot'])
face='C:/Windows/Fonts/segoeuib.ttf' if os.name=='nt' else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
@lru_cache(None)
def font(n):return ImageFont.truetype(face,n)
def label(d,text,x,y,w,size,col,lines=1):
 for n in range(size,14,-1):
  f=font(n);arr=['']
  for word in text.split():
   if f.getlength((arr[-1]+' '+word).strip())>w:arr.append(word)
   else:arr[-1]=(arr[-1]+' '+word).strip()
  if len(arr)<=lines and all(f.getlength(s)<=w for s in arr):break
 for j,s in enumerate(arr):
  d.text((x,y+(j-(len(arr)-1)/2)*(n+7)),s,font=f,fill=col,anchor='mm')
def panel(i):
 im=Image.new('RGB',(720,629),ink);d=ImageDraw.Draw(im)
 for y in range(629):
  d.line((0,y,720,y),fill=tuple(int(a+(b-a)*y/629) for a,b in zip((24,27,65),(70,47,118))))
 for j in range(18):
  x=(j*143)%720;y=(j*93)%620
  d.ellipse((x,y,x+6,y+6),fill='#71699e')
 label(d,'@otomatisinaje',161,76,250,26,paper)
 label(d,'POV  /  '+room.upper() if i<4 else 'Suara '+names[1 if i==4 else 0],523,77,228,23,'#ffda66')
 if i<4:
  d.rounded_rectangle((36,120,674,293),35,paper)
  label(d,'POV: '+hook,355,206,590,39,ink,3)
  who=SPEAKERS[i];c=colors[names[who]];xx=[110,355,589][who]
  d.polygon([(xx-30,565),(xx,618),(xx+30,565)],c)
  d.rounded_rectangle((34,364,676,585),31,paper,c,7)
  d.rounded_rectangle((xx-74,329,xx+74,397),30,c)
  label(d,names[who],xx,361,136,31,paper)
  label(d,speech[i],355,479,570,41,ink,3)
 elif i==4:
  d.rounded_rectangle((32,114,674,602),34,paper)
  label(d,'4 langkah praktis',351,170,560,42,blue)
  for j,s in enumerate(tips):
   y=257+j*90
   d.ellipse((60,y-26,112,y+26),blue)
   label(d,str(j+1),86,y,40,26,paper)
   label(d,s,382,y,494,30,ink,2)
 else:
  for j in range(37):
   x=rng.randrange(710);y=rng.randrange(112,610)
   d.rectangle((x,y,x+6,y+12),rng.choice(['#ffdc61','#55edc7','#ff609f']))
  label(d,cta,355,232,606,47,paper,3)
  d.rounded_rectangle((58,370,655,546),40,'#ffdc61')
  lead,tail=ending(brand)
  label(d,lead,356,416,560,30,ink)
  label(d,tail,356,481,555,39,ink,2)
 return im
cards=[panel(i) for i in range(6)]
starts=soundtrack(item,ff)
times=[starts[i] for i in (1,2,3,4,5,10)]
print('Cue starts:',[round(t,2) for t in starts])
# Keep the original moving character footage below the new dialogue.
start={'kamar':2.1,'kantor':2.1,'toko':2.2}[room]
cmd=[ff,'-y','-loglevel','error','-ss',str(start),'-i',room+'.mp4','-f','rawvideo','-pix_fmt','rgb24','-s','720x629','-r','15','-i','-','-i','music.wav','-filter_complex','[0:v]fps=30,trim=end_frame=435,setpts=PTS-STARTPTS,scale=720:1280,setsar=1,loop=loop=2:size=435:start=0[base];[base][1:v]overlay=0:0:shortest=1[v]','-map','[v]','-map','2:a','-t',str(DURATION),'-c:v','libx264','-threads','3','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','video.mp4']
p=sp.Popen(cmd,stdin=sp.PIPE)
for k in range(15*DURATION):
 t=k/15;i=sum(t>=x for x in times)-1
 im=cards[max(i,0)].copy();d=ImageDraw.Draw(im)
 if i<0:
  d.rectangle((0,110,719,628),fill=ink)
  label(d,'POV',355,204,560,45,'#ffda66')
  label(d,hook,355,359,600,55,paper,4)
  label(d,'Suara '+names[0],355,558,520,30,'#ffda66')
 d.rounded_rectangle((42,28,668,36),4,'#8079a7');d.rounded_rectangle((42,28,45+int(623*t/DURATION),36),4,'#ffce48')
 if i==5 and t>=starts[11]:
  d.rounded_rectangle((52,364,661,552),42,outline=paper,width=5)
 if i==4 and t>=starts[6]:
  y=257+90*sum(t>=x for x in starts[7:10])
  d.rounded_rectangle((46,y-42,658,y+42),18,outline=blue,width=3)
 p.stdin.write(im.tobytes())
p.stdin.close()
if p.wait():raise RuntimeError('encode failed')
probe=sp.run([ff,'-i','video.mp4','-map','0:v','-map','0:a','-f','null','-'],stderr=sp.PIPE,text=True,check=True)
if f'Duration: 00:00:{DURATION}' not in probe.stderr or '720x1280' not in probe.stderr:raise RuntimeError('bad media')
