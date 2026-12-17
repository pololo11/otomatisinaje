import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {seal,open} from '../approve.mjs'

const dir='work/voices/',path='assets/voices.enc'
const valid=name=>/^[0-9a-f]{64}\.mp3$/.test(name)
if(process.argv[2]==='pack'){
  const clips=readdirSync(dir).filter(valid).sort().map(name=>[name,readFileSync(dir+name).toString('base64')])
  if(!clips.length)throw Error('Empty voice bank')
  writeFileSync(path,seal({kind:'voices'},Buffer.from(JSON.stringify(clips))))
}else{
  const {meta,bytes}=open(readFileSync(path))
  if(meta.kind!=='voices')throw Error('Wrong voice archive')
  mkdirSync(dir,{recursive:true})
  if(process.argv[2]==='test'){
    const topics=open(readFileSync('assets/topics.enc'))
    writeFileSync('work/scripts.txt',topics.bytes)
  }
  for(const [name,data] of JSON.parse(bytes)){
    if(!valid(name))throw Error('Invalid audio filename')
    writeFileSync(dir+name,Buffer.from(data,'base64'))
  }
}
