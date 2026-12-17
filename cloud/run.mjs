import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {seal,open,prepare,fingerprint} from '../approve.mjs'
import {deliver} from '../publish.mjs'
const env=process.env
const repo=env.GITHUB_REPOSITORY, base='https://api.github.com/repos/'+repo
const sha=b=>createHash('sha256').update(b).digest('hex')
const read=name=>readFileSync('work/'+name)
async function gh(path,body,method,raw=false){
 const binary=Buffer.isBuffer(body)
 const url=path.startsWith('https://uploads.github.com/')?path:base+path
 const res=await fetch(url,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+env.GITHUB_TOKEN,
  Accept:raw?'application/octet-stream':'application/vnd.github+json','Content-Type':binary?'application/octet-stream':'application/json'},
  body:binary?body:JSON.stringify(body),signal:AbortSignal.timeout(120000)})
 if(!res.ok)throw Error('GitHub HTTP '+res.status)
 return res.status===204?null:raw?Buffer.from(await res.arrayBuffer()):res.json()
}
export function rowsFor(slot,rows){
 const date=new Date(slot.slice(0,10)+'T00:00:00Z')
 if(date.toISOString().slice(0,10)!==slot.slice(0,10))throw Error('Invalid date')
 const day=(date-Date.UTC(2026,11,18))/86400000
 const weekday=(day%7+7)%7,week=Math.floor(day/7)
 // Friday, Saturday, Sunday, Wednesday
 const promo=[0,1,2,5].indexOf(weekday)
 const n=2*(promo>=0?week*4+promo:week*3+[3,4,6].indexOf(weekday))+(slot.endsWith('1800')?1:0)
 if(slot==='2026-12-18-1800'){
   const episodes=rows.filter(r=>r[0]==='vardora.io')
   if(episodes.length) return [episodes.at(-1)]
 }
 const group=rows.filter(row=>promo>=0?row[0]!=='-':row[0]==='-')
 const index=(n%group.length+group.length)%group.length
 const first=group[index]
 return [first,...group.filter((r,j)=>r[0]===first[0]&&j!==index&&(promo>=0||j%2===index%2))]
}
// Use trending terms to choose vetted material. Never copy third-party captions.
export function pickEpisode(candidates,samples,previous){
 const recent=previous.filter(p=>p.name?.startsWith('Terjadwal ')||p.name?.startsWith('Tinjau '))
 const ranked=candidates.map(row=>{
  const words=new Set(row.slice(2).join(' ').toLowerCase().match(/[a-z]{5,}/g)||[])
  const score=samples.reduce((sum,text,i)=>sum+[...words].filter(w=>text.includes(w)).length/(1+i),0)
  const seen=Math.max(0,...recent.filter(p=>p.body?.replaceAll('\r','').includes('\n\n'+row[2]+'\n')).map(p=>Date.parse(p.created_at)))
  return {row,score,seen}
 })
 const fresh=ranked.filter(x=>!x.seen)
 if(fresh.length)return fresh.sort((a,b)=>b.score-a.score)[0].row
 // When every episode has aired, prefer the least recently used half.
 const pool=ranked.sort((a,b)=>a.seen-b.seen).slice(0,Math.ceil(ranked.length/2))
 return pool.sort((a,b)=>b.score-a.score)[0].row
}
async function trend(row){
 if(!env.APIFY_TOKEN)return []
 const ap=async (path,body)=>{
  const r=await fetch('https://api.apify.com/v2/'+path,{headers:{Authorization:'Bearer '+env.APIFY_TOKEN,'Content-Type':'application/json'},
    method:body?'POST':'GET',body:JSON.stringify(body),signal:AbortSignal.timeout(98000)})
  if(!r.ok)throw Error('Apify unavailable')
  return r.json()
 }
 try{
  const {data:d}=await ap('users/me/limits')
  if(d.current.monthlyUsageUsd>=Math.min(4.45,d.limits.maxMonthlyUsageUsd-.55))return []
  const query=({'vardora.io':'tips edit video','kilatinstore.com':'tips top up game','kilatin.store':'AI buat kerja','kantor.lestariakdemika.com':'tips jualan online','lestariinformatika.com':'tips bisnis UMKM'})[row[0]]||'tips digital Indonesia'
  const {data:run}=await ap('acts/clockworks~tiktok-scraper/runs?maxTotalChargeUsd=0.5&waitForFinish=80',{searchQueries:[query],resultsPerPage:6,searchSection:'/video',videoSearchSorting:'MOST_LIKED',videoSearchDateFilter:'PAST_WEEK',proxyCountryCode:'ID',shouldDownloadVideos:false})
  const items=await ap('datasets/'+run.defaultDatasetId+'/items?fields=text,diggCount&limit=6')
  return items.map(x=>String(x.text||'').toLowerCase())
 }catch{return []}
}
function git(...args){return execFileSync('git',args,{stdio:'pipe'}).toString().trim()}
const tag=s=>'preview-'+s
export const ready=(r,s)=>r.draft && r.author?.login==='github-actions[bot]' && ['Tinjau ','Terjadwal ','Terjadwal TikTok saja '].some(prefix=>r.name===prefix+s+' WIB')
async function drafts(){return (await gh('/releases?per_page=100')).filter(r=>r.draft)}
function due(s){return s.slice(0,10)+'T'+s.slice(11,13)+':00:00+07:00'}
function slotCheck(s){
 if(!/^\d{4}-\d{2}-\d{2}-(12|18)00$/.test(s)||!(Date.parse(due(s))>Date.now()+60000))throw Error('Invalid or expired slot')
}
async function init(){
 const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10)
 const s=env.SLOT||today+'-'+(['30 3 * * *','5 4 * * *'].includes(env.CRON)?'1200':'1800')
 slotCheck(s)
 const previous=await drafts()
 if(s==='2026-12-17-1800'||previous.some(r=>ready(r,s))){
   appendFileSync(env.GITHUB_OUTPUT,'skip=yes\n');return
 }
 mkdirSync('work',{recursive:true})
 const rows=open(readFileSync('assets/topics.enc')).bytes.toString().trim().split(/\r?\n/).map(x=>x.split('|'))
 const candidates=rowsFor(s,rows)
 const samples=await trend(candidates[0])
 const row=pickEpisode(candidates,samples,previous)
 writeFileSync('work/job.json',JSON.stringify({slot:s,row,count:samples.length}))
}
async function review(){
 const {slot:s,row,count}=JSON.parse(read('job.json'))
 const [brand,,title]=row
 const tags={'vardora.io':'#Vardora #TipsKonten #KreatorIndonesia','kilatinstore.com':'#TopUpGame #TipsGaming','kilatin.store':'#TipsAI #DeveloperIndonesia','kantor.lestariakdemika.com':'#TipsUMKM #BisnisOnline','lestariinformatika.com':'#BisnisDigital #TipsUMKM'}
 const caption=[title,...row.slice(7,11).map((x,i)=>(i+1)+'. '+x),row[11],brand==='-'?'':'Promosi • https://'+brand,'#OtomatisinAja #TipsDigital '+(tags[brand]||'#TipsPraktis')].filter(Boolean).join('\n')
 const bytes=read('video.mp4')
 const meta={slot:s,title,caption,ai:true,categoryId:'27',madeForKids:'no',dueAt:due(s),brand:brand!=='-'}
 prepare(meta,bytes)
 const pkg=seal(meta,bytes)
 const code=s+'-'+sha(pkg).slice(0,16)
 const r=await gh('/releases',{tag_name:tag(s),target_commitish:'main',name:'Menyiapkan '+s,body:'Tunggu sampai video siap.',draft:true})
 if(!r.draft)throw Error('Draft required')
 const files={'video.mp4':bytes,'caption.txt':Buffer.from(caption),'package.enc':pkg}
 for(const [name,data] of Object.entries(files)){
   const a=await gh('https://uploads.github.com/repos/'+repo+'/releases/'+r.id+'/assets?name='+name,data)
   if(a.state!=='uploaded'||a.size!==data.length)throw Error('Incomplete draft')
 }

 const body=['Narasi lengkap dari pembuka hingga penutup. Musik berganti setiap Sabtu.', 'Unduh video.mp4 dan caption.txt untuk Instagram. Jangan klik Publish release.',
  'Pratinjau untuk Instagram manual. Status kanal tertera setelah penjadwalan.',
  'Riset Apify: '+count+' sampel. Pilihan naskah dari bank internal.',caption].join('\n\n')
 await gh('/releases/'+r.id,{name:'Tinjau '+s+' WIB',draft:true,body},'PATCH')
 writeFileSync('work/delivery-code',code)
}
async function verify(code=env.CODE.trim()){
 const s=code.slice(0,15)
 slotCheck(s)
 if(!/^\d{4}-\d\d-\d\d-(12|18)00-[a-f0-9]{16}$/.test(code))throw Error('Invalid code')
 const release=(await drafts()).find(r=>ready(r,s)&&r.name.startsWith('Tinjau '))
 if(!release)throw Error('Missing draft')
 const get=name=>gh('/releases/assets/'+release.assets.find(a=>a.name===name).id,undefined,'GET',true)
 const pkg=await get('package.enc')
 if(code!==s+'-'+sha(pkg).slice(0,16))throw Error('Wrong draft')
 const {meta,bytes}=open(pkg)
 if(meta.slot!==s||meta.dueAt!==due(s)||!(await get('video.mp4')).equals(bytes)||(await get('caption.txt')).toString()!==meta.caption)
   throw Error('Review mismatch')
 prepare(meta,bytes)
 return {pkg,bytes,release,s}
}
async function schedule(){
 if(env.GITHUB_EVENT_NAME!=='schedule' && !(env.GITHUB_EVENT_NAME==='workflow_dispatch' && env.GITHUB_ACTOR===env.GITHUB_REPOSITORY_OWNER)) throw Error('Unauthorized event')
 const {pkg,bytes,release,s}=await verify(read('delivery-code').toString().trim())
 const path='approved/'+fingerprint(bytes)+'.enc'
 mkdirSync('approved',{recursive:true})
 writeFileSync(path,pkg,{flag:'wx'})
 git('add','--',path)
 git('-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','commit','-m','Archive encrypted video before automatic scheduling','--',path)
 git('push','origin','HEAD:main')
 // GITHUB_TOKEN pushes do not trigger another push workflow.
 const {youtubeLimited,youtubeManual}=await deliver(pkg,path)
 const prefix=(youtubeLimited||youtubeManual)?'Terjadwal TikTok saja ':'Terjadwal '
 const body=youtubeManual?'TikTok terjadwal. Unduh video dan caption untuk YouTube manual. Slot YouTube otomatis pukul 18.00 WIB.\n\n'+release.body
   :youtubeLimited?'YouTube belum terjadwal karena batas harian.\n\n'+release.body:release.body
 await gh('/releases/'+release.id,{name:prefix+s+' WIB',body,draft:true},'PATCH')
}
if(import.meta.main){
 try{
  if(env.GITHUB_REF!=='refs/heads/main')throw Error('Main only')
  await ({init,review,schedule,verify})[process.argv[2]]()
 }catch(e){
  console.error('Stopped at '+process.argv[2]+'. '+(/^GitHub HTTP \d+$/.test(e.message)?e.message:'Check slot, access, package and prior deliveries.'))
  process.exitCode=1
 }
}
