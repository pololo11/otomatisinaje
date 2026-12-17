import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {ready} from './run.mjs'

const slot=process.argv[2]
if(!/^\d{4}-\d{2}-\d{2}-(1200|1800)$/.test(slot))throw Error('Expected YYYY-MM-DD-HHMM')
const repo='pololo11/otomatisinaje'
const credential=execFileSync('git',['credential','fill'],{
  input:'protocol=https\nhost=github.com\npath='+repo+'\n\n',
  encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}
})
const token=credential.match(/^password=(.+)$/m)?.[1]?.trim()
if(!token)throw Error('Missing GitHub credential')
async function get(path,raw=false){
  const r=await fetch('https://api.github.com/repos/'+repo+path,{
    headers:{Authorization:'Bearer '+token,Accept:raw?'application/octet-stream':'application/vnd.github+json'},
    signal:AbortSignal.timeout(120000)
  })
  if(!r.ok)throw Error('GitHub HTTP '+r.status)
  return raw?Buffer.from(await r.arrayBuffer()):r.json()
}
const draft=(await get('/releases?per_page=100')).find(r=>ready(r,slot))
if(!draft)throw Error('No matching draft')
const folder=resolve('drafts',slot.slice(0,10),slot.slice(11))
mkdirSync(folder,{recursive:true})
const digest=b=>'sha256:'+createHash('sha256').update(b).digest('hex')
console.log(draft.name,draft.html_url)
for(const name of ['caption.txt','video.mp4']){
  const file=resolve(folder,name)
  const a=draft.assets.find(a=>a.name===name&&a.state==='uploaded')
  if(!a?.digest)throw Error('Missing verified asset')
  const cached=existsSync(file)
  const bytes=cached?readFileSync(file):await get('/releases/assets/'+a.id,true)
  if(digest(bytes)!==a.digest)throw Error('File mismatch, preserving local copy')
  if(!cached)writeFileSync(file,bytes,{flag:'wx'})
  console.log(file,a.browser_download_url)
  if(name==='caption.txt')console.log(bytes.toString('utf8'))
}
