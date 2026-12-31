import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { documentFor } from '../lib/partners.mjs'
import { startRun, latestRun, decideRun } from '../lib/rudy-store.mjs'
import { saveJSON } from '../lib/state.mjs'

const flight = JSON.parse(await readFile(new URL('../data/fly-p2.shared.json',import.meta.url)))
const hash = (algorithm,bytes) => createHash(algorithm).update(bytes).digest('hex')

// Model a previously completed rehearsal with its report receipt stored separately.
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'patchmas-partner-store-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const run = await startRun(root,flight)
  const { runId } = run
  const data = Buffer.from(JSON.stringify(documentFor(run,'report'),null,2)+'\n')
  const box = {provider:'box',kind:'report',filename:'patchmas-'+runId+'-report.json',
    sha256:hash('sha256',data),bytes:data.length,verified:true,checkedAt:new Date().toISOString()}
  const detach = receipt => saveJSON(join(root,'box'),'report-'+runId,receipt)
  await detach(box)
  return {root,runId,box,detach}
}

test('a detached report never opts its reviewer into exporting the choice',async t=>{
  const {root,runId,box} = await fixture(t)
  assert.deepEqual((await latestRun(root,true)).partners,{box})
  let calls = 0
  const saved = await decideRun(root,runId,'hold',true,undefined,async()=>{calls++})
  assert.equal(calls,0)
  assert.equal(saved.decision.choice,'hold')
  assert.equal(saved.decisionArchive,undefined)
  assert.equal(saved.decisionBoxPending,undefined)
  assert.deepEqual(await latestRun(root,true),saved)
})

test('opt-in archives only the decision projection bound to the report and rejects altered evidence',async t=>{
  const {root,runId,box} = await fixture(t)
  const uploads = []
  let meta
  async function request(path,{method,body}) {
    if (method==='POST' && path==='/2.0/folders') {
      return Response.json({id:'11',name:'Patchmas Rehearsals'},{status:201})
    }
    if (method==='POST' && path==='/upload/files/content') {
      const file = body.get('file')
      const data = await file.text()
      uploads.push(JSON.parse(data))
      meta = {id:'22',parent:{id:'11'},name:file.name,sha1:hash('sha1',data),size:file.size}
      return Response.json({entries:[meta]},{status:201})
    }
    assert.equal(method,'GET')
    assert.equal(path,'/2.0/files/22?fields=id,name,sha1,size,parent')
    return Response.json(meta)
  }
  const saved = await decideRun(root,runId,'hold',true,true,request)
  assert.equal(saved.decisionArchive.verified,true)
  assert.equal(saved.decisionBoxPending,undefined)
  assert.deepEqual(uploads,[{format:'patchmas-1',kind:'decision',runId,applied:false,
    reportSha256:box.sha256,choice:'hold',at:saved.decision.at,release:saved.recommendation.tag}])
  assert.deepEqual(await latestRun(root,true),saved)

  const annotated = structuredClone(saved)
  annotated.notes = annotated.decision.note = 'private feedback'
  annotated.attempts[0].notes = 'private feedback'
  for(const kind of ['report','decision']){
    const projected = JSON.stringify(documentFor(annotated,kind))
    const {before} = saved.attempts[0].probe
    for(const text of ['private feedback',saved.source.rule,before.task.subject,before.drafts[0].subject,
      saved.fly.cleanup.workerIdSha256,...saved.attempts[0].recall.split('\n')]){
      assert.equal(projected.includes(text),false)
    }
  }
  for(const mutate of [
    r=>r.decision.choice='approve',
    r=>r.decisionArchive.sha256='0'.repeat(64),
    r=>r.partners.box.bytes++,
    r=>r.partners.box.fileId='unexpected'
  ]){
    const changed = structuredClone(saved)
    mutate(changed)
    await saveJSON(join(root,'rudy'),runId,changed)
    await assert.rejects(latestRun(root,true))
  }
})

test('a failed export preserves the decision before the first request and prevents a second vote',async t=>{
  const {root,runId} = await fixture(t)
  const observed = []
  const fail = async()=>{
    observed.push(await latestRun(root,true))
    throw Error('private provider error')
  }
  const saved = await decideRun(root,runId,'hold',true,true,fail)
  assert.equal(saved.decision.choice,'hold')
  assert.equal(saved.decisionBoxPending,true)
  assert.equal(saved.decisionArchive,undefined)
  assert.equal(saved.applied,false)
  assert.doesNotMatch(JSON.stringify(saved),/private provider error/)
  assert.equal(await decideRun(root,runId,'approve',true,true,fail),null)
  assert.deepEqual(observed,[saved])
  assert.deepEqual(await latestRun(root,true),saved)
})

test('an altered detached report blocks review before any request',async t=>{
  const {root,runId,box,detach} = await fixture(t)
  let calls = 0
  await detach({...box,sha256:'1'.repeat(64)})
  await assert.rejects(latestRun(root,true))
  await assert.rejects(decideRun(root,runId,'hold',true,true,async()=>{calls++}))
  assert.equal(calls,0)
  await detach(box)
  assert.equal((await latestRun(root,true)).decision,null)
})
