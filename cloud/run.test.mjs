import test from 'node:test'
import assert from 'node:assert/strict'
import {rowsFor} from './run.mjs'
const rows=Array.from({length:22},(_,i)=>[i<10?'brand'+(i%5):'-',i])
test('four promotional days, three educational days, two independent slots',()=>{
 for(let day=18;day<=24;day++){
  const date='2026-12-'+day
  const picks=['1200','1800'].map(t=>rowsFor(date+'-'+t,rows)[0])
  assert.notEqual(picks[0][1],picks[1][1])
  for(const row of picks)assert.equal(row[0]==='-',[21,22,24].includes(day))
 }
})
