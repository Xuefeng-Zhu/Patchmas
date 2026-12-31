import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { checkFlight } from '../lib/flight.mjs'
import { checkCopy, checkPartners, documentFor } from '../lib/partners.mjs'
import previous from '../data/fly-p2.shared.json' with {type:'json'}
import archive from '../data/fly-p2-box.shared.json' with {type:'json'}

const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
const bytes=await readFile(new URL('../data/fly-connectors.shared.json',import.meta.url))

test('the earlier Fly report has its own independent, Box-only archive',()=>{
  assert.equal(archive.sha256,'c4998d562b640b1acf593e8edff0cbcc458b99f5bfacac787d6b82ce0c61502a')
  checkCopy(previous,'report',archive)
  assert.equal(documentFor(previous,'report').retrieval,null)
  assert.throws(()=>checkCopy(JSON.parse(bytes),'report',archive))
})

test('the Fly catalog match preceded the repair and the Box report followed worker removal',()=>{
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '8b3b6821a1d4f510ac59df306978b70dc7322f6d800322b5e1b1fe38ed9745c4')
  const run=JSON.parse(bytes)
  const {runId,createdAt,partners,fly}=run
  const proof={runId,createdAt,...checkFlight(raw,run),decision:null}
  assert.deepEqual(run,{...proof,partners:checkPartners(proof,partners)})
  assert.equal(partners.pinecone.match.id,'recorded-profile-refusal')
  assert.equal(partners.pinecone.match.score,1)
  assert.equal(partners.box.sha256,'6754125a8e4bbdb3147af2e0c341556c390830a9b50c00a201a0655d36c1f2a5')
  const {cleanup,attempts}=fly
  const events=[fly.connector.checkedAt,cleanup.createdAt,cleanup.checkpointCreatedAt,
    attempts[0].restoredAt,attempts[1].restoredAt,partners.pinecone.checkedAt,attempts[2].restoredAt,
    cleanup.lastRestoreAt,cleanup.finishedAt,createdAt,partners.box.checkedAt].map(Date.parse)
  assert.ok(events.every((time,i)=>i===0 || time>events[i-1]))
  assert.equal(run.recommendation.tag,'v0.23.2')
  assert.equal(run.applied,false)
  assert.equal(cleanup.workerAbsent,true)
  assert.deepEqual(run.attempts.map(a=>a.probe.repeat.outbox.length),[0,0,0])
  assert.deepEqual(run.attempts.map(a=>a.probe.repeat.drafts.length),[2,1,2])
})
