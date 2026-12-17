import {readFileSync,writeFileSync} from 'node:fs'
import {seal,open} from '../approve.mjs'
const files=['kantor','kamar','toko']
for(const room of files){
  const path='assets/'+room+'.enc'
  if(process.argv[2]==='pack'){
    writeFileSync(path,seal({room},readFileSync('referensi/'+room+'.mp4')))
  }else{
    const {meta,bytes}=open(readFileSync(path))
    if(meta.room!==room)throw Error('Wrong reference')
    writeFileSync('work/'+room+'.mp4',bytes)
  }
}
