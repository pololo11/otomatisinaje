import test from 'node:test'
import assert from 'node:assert/strict'
import {seal,open,fingerprint,prepare} from './approve.mjs'
import {deliver} from './publish.mjs'
process.env.VIDEO_KEY='ab'.repeat(32)
const bytes=Buffer.from('0000ftyp-simulated')
const meta={title:'Private content',caption:'Confidential caption',madeForKids:'no',ai:true,dueAt:'2099-12-18T12:00:00+07:00'}
const data=seal(meta,bytes)
const path='approved/'+fingerprint(bytes)+'.enc'
test('encrypt and authenticate metadata and video',()=>{
  assert.deepEqual(open(data),{meta,bytes})
  for(const s of [meta.caption,meta.title,bytes])assert.equal(data.includes(s),false)
  const corrupt=Buffer.from(data);corrupt[30]^=1
  assert.throws(()=>open(corrupt))
  assert.throws(()=>prepare({...meta,dueAt:undefined},bytes))
})
test('one upload and two channels even with replay',async()=>{
  const seen=new Set(),calls=[]
  const run=()=>deliver(data,path,async id=>{
    if(seen.has(id))throw Error('duplicate')
    seen.add(id)
  },async()=>['youtube','tiktok'].map(service=>({service,id:service,org:'one'})),
  async()=>{calls.push('upload');return 'vid'},async(_, {input})=>{
    calls.push(input.channelId)
    return {createPost:{post:{...input,status:'scheduled'}}}
  })
  await run()
  await assert.rejects(run(),/duplicate/)
  assert.deepEqual(calls,['upload','youtube','tiktok'])
})
test('wrong file name never reaches the upload or the channel lookup',async()=>{
  await assert.rejects(deliver(data,'approved/other.enc',null,()=>assert.fail('unexpected request')),/filename/)
})
test('non-production slots stay local',()=>{
  for (const dueAt of ['2099-12-18T15:00:00+07:00','2099-02-30T12:00:00+07:00'])
    assert.throws(()=>prepare({...meta,dueAt},bytes),/slot/)
})
test('both WIB slots accept approved videos on all seven days',()=>{
  for(let day=10;day<=16;day++) for(const hour of [12,18]){
    const dueAt='2099-12-'+day+'T'+hour+':00:00+07:00'
    const posts=prepare({...meta,dueAt},bytes)
    assert.equal(posts.length,2)
    for(const post of posts) assert.equal(Date.parse(post.dueAt),Date.parse(dueAt))
  }
})
test('a YouTube daily limit preserves TikTok delivery and reports partial status',async()=>{
  const calls=[]
  const result=await deliver(data,path,async()=>{},async()=>['youtube','tiktok'].map(service=>({service,id:service,org:'one'})),
    async()=>'video',async(_, {input})=>{
      calls.push(input.channelId)
      if(input.channelId==='youtube')return {createPost:{message:'You have already scheduled the maximum number of posts YouTube allows in a day (1).'}}
      return {createPost:{post:{...input,status:'scheduled'}}}
    })
  assert.deepEqual(calls,['youtube','tiktok'])
  assert.equal(result.youtubeLimited,true)
})
