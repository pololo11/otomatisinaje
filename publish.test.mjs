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
