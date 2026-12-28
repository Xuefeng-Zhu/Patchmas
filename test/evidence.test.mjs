import test from 'node:test'
import assert from 'node:assert/strict'
import receipt from '../data/fly-restore.shared.json' with {type:'json'}
import {verifyEvidence,estimatedCost} from '../lib/evidence.mjs'
import {readFile} from 'node:fs/promises'
const verifyShared=report=>verifyEvidence(report,{shared:true})

test('the shared receipt omits account metadata and cannot substitute for an original',async()=>{
  assert.throws(()=>verifyEvidence(receipt),/receipt type/)
  assert.doesNotMatch(JSON.stringify(receipt),/trialUsed|trialLimit|upcoming|monthlyLimit|monthlyUsed|inventoryHashes|connectors|suspended|acl-[a-f0-9]{10}-seed/)
  const original=await readFile(new URL('../data/fly-restore.json',import.meta.url),'utf8')
    .catch(error=>{if(error.code!=='ENOENT')throw error})
  if(original){
    const full=verifyEvidence(JSON.parse(original))
    assert.deepEqual(full.estimatedUsdByAttempt,receipt.estimatedUsdByAttempt)
    assert.deepEqual(full.attempts.map(r=>r.requests),receipt.attempts.map(r=>r.requests))
  }
})

test('native readbacks, scope, cleanup and billing observations have independent receipts',()=>{
  assert.equal(verifyShared(receipt),receipt)
  const first=receipt.attempts[0]
  assert.equal(first.failure.stage,'checkpoint')
  assert.equal(first.steps.some(s=>s.step==='restored'),false)
  assert.equal(receipt.attempts.length,2)
  const second=receipt.attempts[1]
  assert.equal(second.failure,null)
  assert.deepEqual(second.steps.filter(s=>s.sha256).map(s=>s.sha256),
    [receipt.seedSha256,receipt.editSha256,receipt.editSha256,receipt.seedSha256])
  assert.equal(second.steps.at(-1).unchanged,true)
  assert.equal(second.steps[0].coverageConfirmed,true)
  assert.equal(receipt.attempts.flatMap(r=>r.requests).some(r=>r.route==='/fork'),false)
  assert.doesNotMatch(JSON.stringify(receipt),/authorization|token|fly\.io\/dashboard|butterfly|hermes|sandcovery/i)
})

test('the second pass needs evidence for the edit, cold stop, restore, and both deletions',()=>{
  for (const change of [
    r=>r.steps.find(s=>s.step==='reopened').sha256=receipt.seedSha256,
    r=>r.steps.find(s=>s.step==='restored').bytes--,
    r=>r.steps.find(s=>s.step==='stop').status='suspended',
    r=>r.steps.find(s=>s.step==='deleteCheckpoint').remaining++,
    r=>r.requests.find(s=>s.route==='/checkpoint').types.pop(),
    r=>r.requests.find(s=>s.route==='/restore').types.push('error'),
    r=>r.requests.splice(r.requests.findLastIndex(s=>s.route==='/checkpoints'),1),
    r=>r.requests.at(-1).status=409,
    r=>r.steps[0].restrictedAccess=false,
    r=>r.steps[0].coverageConfirmed=false,
    r=>r.steps[0].billingCheckedAt=receipt.billing.observations[0].at
  ]){
    const copy=structuredClone(receipt)
    change(copy.attempts[1])
    assert.throws(()=>verifyShared(copy),/Invalid Fly receipt/)
  }
})

test('unsettled, empty or incomplete usage never turns into zero cost',()=>{
  const meter=receipt.attempts[0].meter
  assert.equal(estimatedCost(meter).toFixed(6),'0.000289')
  assert.equal(estimatedCost({...meter,partial:true}),null)
  assert.equal(estimatedCost({...meter,usage:[]}),null)
  assert.equal(estimatedCost({...meter,usage:[{...meter.usage[0],cpu_time_sec:null}]}),null)
  const copy=structuredClone(receipt)
  copy.estimatedUsdByAttempt[0]=0
  assert.throws(()=>verifyShared(copy),/usage estimate/)
})

test('an incomplete run cannot be upgraded to a pass or mixed with local simulation',()=>{
  for(const change of [
    r=>r.mode='local',
    r=>r.attempts[0].failure=null,
    r=>r.attempts[0].steps.find(s=>s.step==='initial').sha256=r.editSha256,
    r=>r.attempts[0].steps.at(-1).unchanged=false,
    r=>r.attempts[0].requests.find(s=>s.method==='DELETE').status=409,
    r=>r.attempts[0].requests.push({method:'POST',route:'/fork',status:200}),
    r=>r.billing.observations.splice(1)
  ]){
    const copy=structuredClone(receipt)
    change(copy)
    assert.throws(()=>verifyShared(copy),/Invalid Fly receipt/)
  }
})
