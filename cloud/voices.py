"""Shared casting, timing and voice asset generation."""
import asyncio,hashlib,json
from pathlib import Path
CAST={'kantor':['Volt','Komet','Rotor'],'toko':['Siklon','Volt','Rotor'],'kamar':['Komet','Rotor','Siklon']}
SPEAKERS=(2,1,0,1)
PROFILES={'Volt':('Ardi','+15%','+30Hz'),'Komet':('Gadis','+9%','+10Hz'),
          'Rotor':('Ardi','+2%','-17Hz'),'Siklon':('Ardi','-3%','+4Hz')}
def cues(row):
    names=CAST[row[1]]
    for i,n in enumerate(SPEAKERS):
        yield 4*i,4,names[n],row[3+i]
    for i in range(4):
        yield 16+3.5*i,3.5,names[1],row[7+i]
    yield 30,5.8,names[0],row[11]

def filename(name,text):
    return hashlib.sha256(json.dumps([name,PROFILES[name],text]).encode()).hexdigest()+'.mp3'

async def build():
    import edge_tts
    folder=Path('work/voices')
    folder.mkdir(exist_ok=True)
    rows=Path('work/scripts.txt').read_text(encoding='utf-8-sig').strip().splitlines()
    todo=dict.fromkeys((name,text) for row in rows for _,_,name,text in cues(row.split('|')))
    sem=asyncio.Semaphore(5)
    async def speak(name,text):
        async with sem:
            target=folder/filename(name,text)
            if target.exists() and target.stat().st_size>1000:return
            voice,rate,pitch=PROFILES[name]
            script=text.replace('Wi-Fi','waifai').replace(' ID ',' I D ').replace('HP','ha pe').replace(' AI',' ei ai').replace('API ','A P I ')
            for i in range(4):
                try:
                    tts=edge_tts.Communicate(script,'id-ID-'+voice+'Neural',rate=rate,pitch=pitch)
                    await asyncio.wait_for(tts.save(str(target.with_suffix('.part'))),35)
                    target.with_suffix('.part').replace(target)
                    return
                except Exception:
                    await asyncio.sleep(2**i)
            print('Retry needed:',target.name)
    await asyncio.gather(*(speak(*k) for k in todo))
    assert all((folder/filename(*k)).exists() for k in todo)
    print(len(todo),'lines ready')
if __name__=='__main__':asyncio.run(build())
