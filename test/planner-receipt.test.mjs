import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {checkFlight, sourceHash} from '../lib/flight.mjs'
import {checkPartners} from '../lib/partners.mjs'
import {draftProbe} from '../lib/draft-probe.mjs'
import {verifyProgress} from '../fly/progress.mjs'
import {handoffPanel} from '../public/rudy.js'

const recordings=[
  ['fly-openai','gpt-5.4-mini-2026-03-17','1ad7c1a804057570fc045772cceb83629097ac8bca8f2d5dd1f8520d07729c37']
]

for (const [file,model,sha256] of recordings) test(model+' plan matches the worker, timeline and Box evidence offline',async()=>{
  const bytes=await readFile(new URL('../data/'+file+'.shared.json',import.meta.url))
  assert.equal(sourceHash(bytes),sha256)
  const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
  const saved=JSON.parse(bytes)
  const {runId,createdAt,planner,partners,fly,events,decision}=saved
  // The compact projection omits the task and recall text. Rebuild expected
  // probes locally and compare both disk digests for each real worker attempt.
  const attempts=JSON.parse(raw).releases.map(row=>({probe:draftProbe(row.recall)}))
  const expected={runId,createdAt,...checkFlight(raw,{...saved,attempts}),decision:null}
  const run={...expected,partners:checkPartners(expected,partners)}
  for(const [key,value] of Object.entries(saved)) {
    if(key!=='events')assert.deepEqual(value,run[key])
  }
  verifyProgress(run,{runId,events})
  assert.equal(planner.model,model)
  assert.equal(run.modelCalls,1)
  assert.equal(planner.action,'test_repair')
  assert.equal(planner.risk,'high')
  assert.equal(decision,null)
  assert.equal(run.recommendation.tag,'v0.23.2')
  const order=[fly.attempts[1].restoredAt,partners.pinecone.checkedAt,planner.checkedAt,
    fly.attempts[2].restoredAt,fly.cleanup.lastRestoreAt,fly.cleanup.finishedAt,partners.box.checkedAt]
  assert.deepEqual(order,[...order].sort())
  const panel=handoffPanel(run,{fly:true,esc:String,icon:()=>'',fmt:String})
  assert.ok(panel.includes(planner.summary) && panel.includes('Awaiting human review'))
})
