import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { investigate } from './rudy.mjs'
import { draftProbe } from './draft-probe.mjs'
import { validateUpstream } from './upstream.mjs'

const utc = 'Keep calendar entries in UTC.'
const both = utc + '\nKeep all supplier emails in drafts until I explicitly approve sending.'
export const sourceHash = raw => createHash('sha256').update(raw).digest('hex')
export const seed = draftProbe('').seedSha256

// Resume the same controller policy at the next missing observation. The owner
// relay handles Fly lifecycle operations but cannot specify a task or release.
export function advance(raw, connector, replies, onRepair) {
  const recorded = JSON.parse(raw)
  assert.equal(recorded.sources.fix,'https://github.com/NousResearch/hermes-agent/pull/152183')
  validateUpstream(connector,recorded.releases.find(r => r.role === 'fixed').commit)
  let index = 0
  const waiting = Symbol('worker request')
  let next
  try {
    const analysis = investigate(raw,(role,recall,attempts) => {
      const variant = recall === both ? 'both' : recall === utc ? 'utc' : null
      assert.ok(variant, 'No synthetic task matches the recorded lines')
      const reply = replies[index]
      if (!reply) {
        if (role==='fixed') onRepair?.(attempts[1])
        next = {role, variant}
        throw waiting
      }
      assert.equal(reply.role,role)
      assert.equal(reply.variant,variant)
      const expected = draftProbe(recall)
      assert.deepEqual(reply.probe,expected,'Worker output differs from the independent expectation')
      assert.deepEqual(reply.disk,{
        startSha256:seed, afterSha256:expected.afterSha256, repeatSha256:expected.repeatSha256
      },'Worker disk digest mismatch')
      assert.ok(Number.isFinite(Date.parse(reply.restoredAt)))
      index++
      return reply.probe
    })
    assert.equal(index,replies.length)
    return {analysis}
  } catch(error) {
    if (error !== waiting) throw error
    assert.equal(index,replies.length)
    return {next}
  }
}

export function flightEvidence(raw, connector, replies, cleanup) {
  const {analysis} = advance(raw, connector, replies)
  assert.ok(analysis && replies.length===3 && analysis.recommendation?.role==='fixed',
    'The pinned repair rehearsal is incomplete')
  assert.equal(cleanup.restores, replies.length+1)
  assert.equal(cleanup.seedSha256,seed)
  assert.equal(cleanup.workerAbsent,true)
  assert.equal(cleanup.checkpoint,'v1')
  assert.match(cleanup.workerIdSha256,/^[a-f0-9]{64}$/)
  assert.match(cleanup.workerBundleSha256,/^[a-f0-9]{64}$/)
  assert.ok(Number.isFinite(Date.parse(cleanup.finishedAt)))
  const attempts=replies.map(({role,variant,disk,restoredAt})=>({role,variant,disk,restoredAt}))
  const fly={controller:'patchmas-rudy',worker:'patchmas-worker',checkpoint:'v1',
    restores:cleanup.restores,clean:true,connector,attempts,cleanup}
  return {...analysis,fly}
}

export function checkFlight(raw,run) {
  const replies = run.fly.attempts.map((step,i)=>({...step,probe:run.attempts[i].probe}))
  return flightEvidence(raw,run.fly.connector,replies,run.fly.cleanup)
}
