import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {open,prepare,fingerprint} from './approve.mjs'
import {accounts,select,upload,graphql} from './buffer.mjs'

const mutation='mutation Send($input:CreatePostInput!){createPost(input:$input){... on PostActionSuccess{post{id status dueAt schedulingType}} ... on MutationError{message}}}'
async function claim(id){
  const {GITHUB_TOKEN,GITHUB_REPOSITORY,GITHUB_SHA}=process.env
  const res=await fetch('https://api.github.com/repos/'+GITHUB_REPOSITORY+'/git/refs',{
    method:'POST',headers:{Authorization:'Bearer '+GITHUB_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({ref:'refs/tags/claim-'+id,sha:GITHUB_SHA})
  })
  if(res.status!==201)throw Error('Claim unavailable')
}
// prepare() validates the fixed WIB timestamp before routing.
export function manualYouTube(dueAt,mode=process.env.YOUTUBE_SLOTS){
  return mode!=='both' && dueAt.slice(0,10)>='2026-12-19' && dueAt.slice(11,16)==='12:00'
}
export async function deliver(data,path,lock=claim,lookup=accounts,store=upload,send=graphql){
  const {meta,bytes}=open(data)
  const id=fingerprint(bytes)
  if(path!=='approved/'+id+'.enc')throw Error('Invalid filename')
  const posts=prepare(meta,bytes)
  const youtubeManual=manualYouTube(meta.dueAt)
  const channels=select(await lookup(),process.env)
  await lock(id)
  const asset=await store('video.mp4',bytes,channels[0].org)
  let failed=false, youtubeLimited=false
  for(const [i,c] of channels.entries()){
    if(c.service==='youtube' && youtubeManual)continue
    try {
      const input={...posts[i],channelId:c.id,assets:[{video:{id:asset}}]}
      const result=(await send(mutation,{input})).createPost
      if(c.service==='youtube' && result?.message?.includes('maximum number of posts YouTube allows in a day')){
        youtubeLimited=true
        console.warn('YouTube daily limit reached')
        continue
      }
      const post=result?.post
      if(post?.status!=='scheduled'||post.schedulingType!=='automatic'||Date.parse(post.dueAt)!==Date.parse(meta.dueAt))
        throw Error('Not confirmed')
      console.log(c.service+' scheduled')
    }catch{
      failed=true
      console.error(c.service+' not confirmed. Check Buffer before retrying.')
    }
  }
  if(failed)throw Error('Check Buffer')
  return {youtubeLimited,youtubeManual}
}
if(import.meta.main){
  try{
    const files=execFileSync('git',['diff','--name-only','HEAD^','HEAD','--','approved/'],{encoding:'utf8'}).trim().split('\n')
    if(files.length!==1||!/^approved\/[a-f0-9]{64}\.enc$/.test(files[0]))throw Error('Invalid batch')
    await deliver(readFileSync(files[0]),files[0])
  }catch{
    console.error('Delivery stopped. Check package, credentials, prior claim and Buffer status privately.')
    process.exitCode=1
  }
}
