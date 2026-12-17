import { mkdirSync, readdirSync, renameSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const services = ['youtube', 'tiktok']
async function request(url, headers, body) {
  const key = process.env.BUFFER_API_KEY
  if (!key) throw Error('Set BUFFER_API_KEY in .env first')
  const res = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(300000),
    headers: { Authorization: 'Bearer ' + key, ...headers }, body
  })
  if (!res.ok) throw Error('Buffer HTTP ' + res.status)
  return res.json()
}

export async function graphql(query, variables = {}) {
  const response = await request('https://api.buffer.com', {'Content-Type':'application/json'},
    JSON.stringify({query, variables}))
  if (response.errors?.length) throw Error(response.errors.map(e => e.message).join(', '))
  return response.data
}

export async function accounts() {
  const { account } = await graphql('{ account { organizations { id name } } }')
  const all = []
  for (const org of account.organizations) {
    const { channels } = await graphql('{ channels(input:{organizationId:' +
      JSON.stringify(org.id) + '}) { id name service } }')
    for (const c of channels) if (services.includes(c.service)) all.push({...c, org:org.id, organization:org.name})
  }
  return all
}

export function select(all, env) {
  const chosen = services.map(service => {
    const key = service.toUpperCase() + '_CHANNEL_ID'
    const matches = all.filter(c => c.service === service && (!env[key] || env[key] === c.id))
    if (matches.length !== 1) throw Error('Connect ' + service + ' and select one account with ' + key)
    return matches[0]
  })
  if (new Set(chosen.map(c => c.org)).size !== 1) throw Error('Choose channels in one Buffer organization')
  return chosen
}

export async function upload(file, bytes, org) {
  const encode = s => Buffer.from(s).toString('base64')
  const asset = await request('https://uploads.buffer.com/uploads', {
    'Tus-Resumable':'1.0.0', 'Content-Type':'application/offset+octet-stream',
    'Upload-Length':String(bytes.length),
    'Upload-Metadata':'filename ' + encode(basename(file)) + ',organizationId ' + encode(org)
  }, bytes)
  if (!asset.id || asset.type !== 'video' || asset.status === 'failed') throw Error('Video upload failed')
  return asset.id
}

export function plan(title, text, kids, categoryId = '22', dueAt) {
  const timing = {mode:'addToQueue'}
  if (dueAt !== undefined) {
    if (!/T.*(Z|[+-]\d\d:\d\d)$/.test(dueAt) || !(Date.parse(dueAt) > Date.now()))
      throw Error('Choose a future ISO date and time with UTC offset')
    timing.mode = 'customScheduled'
    timing.dueAt = new Date(dueAt).toISOString()
  }
  if (!title?.trim() || title.length > 100 || !text?.trim() || !['yes','no'].includes(kids))
    throw Error('Provide title (1-100 characters), caption and made-for-kids yes/no')
  return [
    {text, metadata:{youtube:{type:'short', title, categoryId, privacy:'public', madeForKids:kids === 'yes'}}},
    {text}
  ].map(p => ({...p, ...timing, schedulingType:'automatic'}))
}

const mutation = `mutation Queue($input: CreatePostInput!) {
  createPost(input: $input) {
    ... on PostActionSuccess { post { id } }
    ... on MutationError { message }
  }
}`

export async function queue(db, channels, posts, hash, getAsset, send = graphql) {
  db.exec("CREATE TABLE IF NOT EXISTS jobs (video TEXT, channel TEXT, post TEXT, PRIMARY KEY(video,channel))")
  const lookup = db.prepare('SELECT post FROM jobs WHERE video=? AND channel=?')
  const claim = db.prepare('INSERT OR IGNORE INTO jobs VALUES(?,?,NULL)')
  let asset
  const errors = []
  for (const [i, c] of channels.entries()) {
    const key = [hash, c.id]
    const prior = lookup.get(...key)
    if (prior?.post) { console.log(c.service, 'already queued', prior.post); continue }
    if (prior) { errors.push(c.service + ' unresolved, check Buffer for ' + hash + ' channel ' + c.id); continue }
    asset ??= await getAsset()
    if (!claim.run(...key).changes) { errors.push(c.service + ' claimed by another run'); continue }
    try {
      const input = {...posts[i], channelId:c.id, assets:[{video:{id:asset}}]}
      const {createPost} = await send(mutation, {input})
      if (createPost?.message) {
        db.prepare('DELETE FROM jobs WHERE video=? AND channel=?').run(...key)
        errors.push(c.service + ' rejected: ' + createPost.message)
        continue
      }
      const id = createPost?.post?.id
      if (!id) throw Error('Missing post ID')
      db.prepare('UPDATE jobs SET post=? WHERE video=? AND channel=?').run(id,...key)
      console.log(c.service, 'queued', id)
    } catch (e) {
      errors.push(c.service + ' uncertain: ' + e.message + ' Check Buffer for ' + hash + ' channel ' + c.id)
    }
  }
  if (errors.length) throw Error(errors.join('\n'))
}

async function main([command,file,...args]) {
  if (command === 'watch') {
    select(await accounts(), process.env)
    mkdirSync('inbox',{recursive:true})
    mkdirSync('inbox/done',{recursive:true})
    mkdirSync('inbox/review',{recursive:true})
    console.log('Watching inbox for *.ready.json until Ctrl+C')
    for (;;) {
      for (const name of readdirSync('inbox').filter(n=>n.endsWith('.ready.json')).sort()) {
        const path='inbox/'+name
        let destination='done'
        try {
          const job=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
          await main(['queue',path.slice(0,-11)+'.mp4',job.title,job.caption,job.madeForKids,job.categoryId,job.dueAt])
        } catch(e) {
          destination='review'
          console.error(name,e.message)
        }
        renameSync(path,'inbox/'+destination+'/'+Date.now()+'-'+name)
      }
      await new Promise(resolve=>setTimeout(resolve,10000))
    }
  }
  if (command === 'channels') { const list = await accounts(); return list.length ? console.table(list) : console.log('No YouTube or TikTok channels visible to this key.') }
  if (command === 'retry-confirmed-absent' && file && args.length === 1) {
    const db = new DatabaseSync('buffer.sqlite')
    console.log('Released', db.prepare('DELETE FROM jobs WHERE video=? AND channel=? AND post IS NULL').run(file,args[0]).changes)
    return
  }
  if (!['preview','queue'].includes(command) || !/\.mp4$/i.test(file) || args.length > 5)
    throw Error('Use channels or preview|queue file.mp4 "Title" "Caption" yes|no [categoryId] [dueAt]')
  const posts = plan(...args)
  if (process.env.BUFFER_AI_GENERATED === 'true') {
    posts[0].metadata.youtube.isAiGenerated = true
    posts[1].metadata = {tiktok:{isAiGenerated:true}}
  }
  const bytes = readFileSync(file)
  if (!bytes.length || bytes.length > 100 * 1024 ** 2) throw Error('Choose a nonempty MP4 up to 100 MiB')
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (command === 'preview') return console.dir({file, hash, posts}, {depth:null})
  const channels = select(await accounts(), process.env)
  console.table(channels)
  await queue(new DatabaseSync('buffer.sqlite'), channels, posts, hash, () => upload(file,bytes,channels[0].org))
}

if (import.meta.main) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1 })





