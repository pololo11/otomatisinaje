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
import {ready} from './run.mjs'
test('identify private GitHub drafts by slot even with a temporary tag',()=>{
 const s='2026-12-18-1200'
 const r={name:'Tinjau '+s+' WIB',tag_name:'untagged-123',draft:true,author:{login:'github-actions[bot]'}}
 assert.ok(ready(r,s))
 assert.ok(ready({...r,name:'Terjadwal '+s+' WIB'},s))
 assert.ok(!ready({...r,draft:false},s))
 assert.ok(!ready(r,'2026-12-18-1800'))
 assert.ok(!ready({...r,author:{login:'other'}},s))
})
test('evening Vardora episode differs from the noon preview',()=>{
 const episodes=[['vardora.io','office'],['other','test'],['vardora.io','room']]
 assert.deepEqual(rowsFor('2026-12-18-1800',episodes),[episodes[2]])
})
import {pickEpisode} from './run.mjs'
test('trend match favors unused material and avoids immediate repeats',()=>{
 const a=['-','kantor','Spreadsheet'],b=['-','toko','Kamera']
 const prev={name:'Terjadwal 2026-12-18-1200 WIB',body:'Preview\r\n\r\nKamera\r\n1. Pilih',created_at:'2026-12-18T01:00:00Z'}
 assert.equal(pickEpisode([a,b],['tips kamera'],[]),b)
 assert.equal(pickEpisode([a,b],['tips kamera'],[prev]),a)
 assert.equal(pickEpisode([a,b],['tips kamera'],[prev,{...prev,body:'\n\nSpreadsheet\n',created_at:'2026-12-15T01:00:00Z'}]),a)
})
