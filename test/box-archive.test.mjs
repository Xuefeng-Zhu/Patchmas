import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { archiveBox } from '../lib/box-archive.mjs'

const hash = (type,data) => createHash(type).update(data).digest('hex')
const report = {runId:randomUUID(), kind:'report', document:{title:'Rudy 🎄', decision:null}}
const decision = {...report, kind:'decision', document:{choice:'hold'}}
const folderPath = '/2.0/folders'
const upload = '/upload/files/content'
const folder = {id:'1032', name:'Patchmas Rehearsals'}
const folderInfo = folderPath + '/1032?fields=id,name'
const fileInfo = id => '/2.0/files/' + id + '?fields=id,name,sha1,size,parent'

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'patchmas-box-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const calls = [], files = new Map(), overrides = new Map()
  async function request(path,{method,body,headers}) {
    calls.push([method,path])
    if (overrides.has(path)) return overrides.get(path)()
    if (path === folderPath && method === 'POST') {
      assert.equal(headers['Content-Type'],'application/json')
      assert.deepEqual(JSON.parse(body),{name:folder.name,parent:{id:'0'}})
      return Response.json(folder,{status:201})
    }
    if (path === folderInfo && method === 'GET') return Response.json(folder)
    if (path === upload && method === 'POST') {
      assert.deepEqual([...body.keys()],['attributes','file'])
      const file = body.get('file')
      assert.equal(file.type,'application/json')
      const parent = {id:folder.id}
      assert.deepEqual(JSON.parse(body.get('attributes')),{name:file.name,parent})
      const id = String(2000+files.size)
      const data = await file.text()
      const meta = {id,name:file.name,parent,sha1:hash('sha1',data),size:file.size}
      files.set(fileInfo(id),{data,meta})
      return Response.json({entries:[meta]},{status:201})
    }
    if (method === 'GET' && files.has(path)) return Response.json(files.get(path).meta)
    throw Error('Unexpected request')
  }
  return {root,calls,files,overrides,save:input=>archiveBox(request,root,input)}
}

test('one folder, separate immutable documents and a verified ID-only retry under concurrent clicks',async t=>{
  const {root,calls,files,save} = await fixture(t)
  const [receipt,again,choice] = await Promise.all([save(report),save(report),save(decision)])
  const data = JSON.stringify(report.document,null,2)+'\n'
  const filename = 'patchmas-'+report.runId+'-report.json'
  assert.equal(files.get(fileInfo('2000')).data,data)
  assert.equal(files.get(fileInfo('2001')).data,JSON.stringify(decision.document,null,2)+'\n')
  assert.ok(Number.isFinite(Date.parse(receipt.checkedAt)))
  assert.deepEqual(receipt,{provider:'box',kind:'report',filename,sha256:hash('sha256',data),
    bytes:Buffer.byteLength(data),verified:true,checkedAt:receipt.checkedAt})
  assert.deepEqual({...again,checkedAt:receipt.checkedAt},receipt)
  assert.equal(choice.filename,'patchmas-'+report.runId+'-decision.json')
  assert.deepEqual(calls,[['POST',folderPath],['POST',upload],['GET',fileInfo('2000')],
    ['GET',folderInfo],['GET',fileInfo('2000')],['GET',folderInfo],['POST',upload],['GET',fileInfo('2001')]])
  await assert.rejects(save({...report,document:{changed:true}}),/cannot be changed/)
  assert.equal(calls.length,8)
  await save({...report,runId:randomUUID()})
  assert.equal(files.size,3)
  for(const file of await readdir(root))assert.doesNotMatch(await readFile(join(root,file),'utf8'),/Rudy|hold/)
})

test('incomplete verification retries by ID and never overwrites a changed or moved file',async t=>{
  const {calls,overrides,files,save} = await fixture(t)
  const path = fileInfo('2000')
  overrides.set(path,()=>new Response('private provider detail',{status:503}))
  await assert.rejects(save(report),{message:'Box request failed (HTTP 503).'})
  overrides.clear()
  assert.equal((await save(report)).verified,true)
  for(const patch of [{id:'5'},{name:'other.json'},{parent:{id:'0'}},{sha1:'0'.repeat(40)},{size:1}]){
    overrides.set(path,()=>Response.json({...files.get(path).meta,...patch}))
    await assert.rejects(save(report),/file verification/)
  }
  for(const patch of [{name:'Moved'},{id:'7'}]){
    overrides.set(folderInfo,()=>Response.json({...folder,...patch}))
    await assert.rejects(save(decision),/folder verification/)
  }
  assert.deepEqual(calls.filter(([method])=>method!=='GET'),[['POST',folderPath],['POST',upload]])
})

test('conflicts are never adopted, and malformed uploads and provider errors reveal no details',async t=>{
  const {calls,overrides,save} = await fixture(t)
  const conflict = ()=>Response.json({conflicts:[{id:'123',name:'private'}]},{status:409})
  overrides.set(folderPath,conflict)
  await assert.rejects(save(report),/name conflict/)
  assert.deepEqual(calls,[['POST',folderPath]])
  overrides.clear()
  overrides.set(upload,conflict)
  await assert.rejects(save(report),/name conflict/)
  assert.deepEqual(calls.slice(1),[['POST',folderPath],['POST',upload]])
  for (const entry of [{id:'../private'},{id:'123',type:'folder'},{id:'123',name:'other.json'}]){
    overrides.set(upload,()=>Response.json({entries:[entry]},{status:201}))
    await assert.rejects(save(report),/Invalid Box upload receipt/)
  }
  overrides.set(upload,()=>{throw Error('private connector details')})
  await assert.rejects(save(report),{message:'Box connector unavailable.'})
  assert.ok(calls.every(([,path])=>[folderPath,folderInfo,upload].includes(path)))
})

test('invalid archive inputs make no calls',async t=>{
  const {calls,save} = await fixture(t)
  for(const invalid of [{runId:'../other'},{kind:'other'},{document:[]},{document:null}]){
    await assert.rejects(save({...report,...invalid}),/Invalid Box archive input/)
  }
  assert.deepEqual(calls,[])
})
