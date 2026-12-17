import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {plan,select,queue} from './buffer.mjs'
const channels = ['youtube','tiktok'].map(service=>({service,id:service,org:'a'}))
const posts=plan('Sample','Hi','no')
test('target and audience checks',()=>{
  assert.deepEqual(select(channels,{}),channels)
  assert.throws(()=>select([],{}))
  assert.throws(()=>select([...channels,channels[0]],{}))
  assert.throws(()=>plan('Sample','Hi'))
  assert.equal(posts.length,2)
  assert.equal(posts[0].metadata.youtube.type,'short')
  assert.equal(posts[1].metadata,undefined)
  assert.deepEqual(select([...channels,{service:'instagram',org:'a',id:'ig'}],{}),channels)
  assert.equal(posts[0].metadata.youtube.madeForKids,false)
})
test('retry only explicit rejection, block uncertain request and skip success',async()=>{
  const db=new DatabaseSync(':memory:')
  const calls=[]
  let uploads=0
  const run=()=>queue(db,channels,posts,'abc',async()=>++uploads,async(_, {input})=>{
    calls.push(input.channelId)
    assert.equal(input.assets[0].video.id,uploads)
    if(calls.length===1) return {createPost:{message:'invalid'}}
    if(calls.length===2) throw Error('timeout')
    return {createPost:{post:{id:'saved'}}}
  })
  await assert.rejects(run(),/invalid.*\ntiktok uncertain/)
  await assert.rejects(run(),/unresolved/)
  await assert.rejects(run(),/unresolved/)
  assert.deepEqual(calls,['youtube','tiktok','youtube'])
  assert.equal(uploads,2)
})

test('18 WIB schedules both channels at 11 UTC, never falls back to queue',()=>{
  const scheduled=plan('Demo','Contoh','no','27','2099-12-17T18:00:00+07:00')
  for (const post of scheduled) {
    assert.equal(post.mode,'customScheduled')
    assert.equal(post.dueAt,'2099-12-17T11:00:00.000Z')
  }
  for(const time of ['2000-12-17T18:00:00Z','2099-12-17T18:00:00','']) {
    assert.throws(()=>plan('Demo','Contoh','no','27',time))
  }
  assert.equal(posts[0].mode,'addToQueue')
})
