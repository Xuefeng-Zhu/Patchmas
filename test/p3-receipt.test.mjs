import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { checkFlight, sourceHash } from '../lib/flight.mjs'
import { checkPartners } from '../lib/partners.mjs'
import { verifyProgress } from '../fly/progress.mjs'
import { observations } from '../public/live.js'

const bytes=await readFile(new URL('../data/fly-p3.shared.json',import.meta.url))
const timeline=await readFile(new URL('../data/fly-p3-progress.shared.json',import.meta.url))
const run=JSON.parse(bytes), log=JSON.parse(timeline)

test('P3 private owner run binds the stage changes to real worker checks and the Box copy',async()=>{
  assert.equal(sourceHash(bytes),'affac154e69d7c22f833384f1577b94a22f2bac714f809935ceb1203071c88c6')
  assert.equal(sourceHash(timeline),'d554cf6d502992cfe806c2b7dc3b060e0df5318abb43f3b4a1ce11a9da59d0cb')
  const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
  const {runId,createdAt}=run
  const expected={runId,createdAt,...checkFlight(raw,run),decision:null}
  assert.deepEqual(run,{...expected,partners:checkPartners(expected,run.partners)})
  const events=verifyProgress(run,log)
  const {facts,steps}=observations({events,status:'complete'})
  assert.deepEqual(facts.candidate.failed,['write','profile','rule'])
  assert.equal(facts.fixed.passed,true)
  assert.equal(steps.filter(s=>s.state==='done').length,7)
  assert.equal(steps.filter(s=>s.state==='risk').length,1)
  const times=[facts.budget.at,run.fly.connector.checkedAt,run.fly.cleanup.createdAt,
    facts.checkpoint.at,facts.baseline.at,facts.candidate.at,run.partners.pinecone.checkedAt,
    facts.match.at,facts.fixed.at,facts.reset.at,facts.cleanup.at,run.partners.box.checkedAt,facts.archive.at].map(Date.parse)
  assert.ok(times.every((at,i)=>!i||at>times[i-1]))
})

test('the relay refuses stale, altered, extra, and out-of-order timeline fields',()=>{
  for(const change of [copy=>copy.runId='old',copy=>copy.events.reverse(),
    copy=>copy.events[2].extra='unexpected',copy=>copy.events[7].failed.pop(),
    copy=>copy.events[9].passed=false,copy=>copy.events.at(-1).bytes++]){
    const modified=structuredClone(log)
    change(modified)
    assert.throws(()=>verifyProgress(run,modified))
  }
})
