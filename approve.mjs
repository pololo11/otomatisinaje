import {createCipheriv,createDecipheriv,randomBytes,createHmac} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {plan} from './buffer.mjs'

function key(){
  if(!/^[0-9a-f]{64}$/.test(process.env.VIDEO_KEY)) throw Error('Missing VIDEO_KEY')
  return Buffer.from(process.env.VIDEO_KEY,'hex')
}
export function fingerprint(bytes){
  return createHmac('sha256',key()).update(bytes).digest('hex')
}
export function seal(meta,bytes){
  const nonce=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key(),nonce)
  const body=Buffer.concat([cipher.update(JSON.stringify(meta)+'\n'),cipher.update(bytes),cipher.final()])
  return Buffer.concat([nonce,cipher.getAuthTag(),body])
}
export function open(data){
  const decipher=createDecipheriv('aes-256-gcm',key(),data.subarray(0,12))
  decipher.setAuthTag(data.subarray(12,28))
  const body=Buffer.concat([decipher.update(data.subarray(28)),decipher.final()])
  const split=body.indexOf(10)
  return {meta:JSON.parse(body.subarray(0,split).toString()),bytes:body.subarray(split+1)}
}
export function prepare(meta,bytes){
  const {title,caption,dueAt,madeForKids,categoryId,ai}=meta
  if(!/^\d{4}-\d\d-\d\dT(12|18):00:00\+07:00$/.test(dueAt) ||
     !Number.isFinite(Date.parse(dueAt)) || new Date(dueAt).toISOString().slice(0,10)!==dueAt.slice(0,10)) throw Error('Invalid publication slot')
  if(bytes.toString('ascii',4,8)!=='ftyp'||bytes.length>95*1024*1024) throw Error('Expected MP4 up to 95 MiB')
  const posts=plan(title,caption,madeForKids,categoryId,dueAt)
  if(ai){
    posts[0].metadata.youtube.isAiGenerated=true
    posts[1].metadata={tiktok:{isAiGenerated:true}}
  }
  return posts
}
if(import.meta.main){
  const [flag,date,slot,title,kids,ai]=process.argv.slice(2)
  if(flag!=='--approved'||!/^\d{4}-\d\d-\d\d$/.test(date)||!['1200','1800'].includes(slot)||!['yes','no'].includes(ai))
    throw Error('Expected --approved YYYY-MM-DD 1200|1800 "title" kids:yes|no ai:yes|no')
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
  if(git('branch','--show-current')!=='main'||git('diff','--cached','--name-only')||
    !/^https:\/\/github\.com\/pololo11\/otomatisinaje(\.git)?$/.test(git('remote','get-url','--push','origin')))
    throw Error('Check branch, staging area and repository')
  git('fetch','origin','main')
  if(git('rev-parse','HEAD')!==git('rev-parse','origin/main'))throw Error('Sync main first')
  const dir='drafts/'+date+'/'+slot
  const bytes=readFileSync(dir+'/video.mp4')
  const meta={title,caption:readFileSync(dir+'/caption.txt','utf8').trim(),madeForKids:kids,
    ai:ai==='yes',categoryId:'27',dueAt:date+'T'+slot.slice(0,2)+':00:00+07:00'}
  prepare(meta,bytes)
  const path='approved/'+fingerprint(bytes)+'.enc'
  mkdirSync('approved',{recursive:true})
  writeFileSync(path,seal(meta,bytes),{flag:'wx'})
  git('add','--',path)
  git('commit','-m','Queue approved encrypted video','--',path)
  git('push','origin','HEAD:main')
  console.log('Pushed. Verify GitHub Actions and Buffer before reporting scheduling.')
}
