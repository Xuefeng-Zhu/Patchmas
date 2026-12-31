import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { eventOrder, planFields } from './live.mjs'

// Only reattach progress after matching the exact receipt Rudy revalidated.
// The ignored local log can supply timestamps. All result fields must also
// agree with the receipt, and arbitrary extra fields are rejected.
export function verifyProgress(run,log) {
  const {runId,fly,partners,attempts,planner}=run
  const hold=planner?.action==='hold_for_review'
  assert.equal(log.runId,runId)
  assert.deepEqual(log.events.map(e=>e.step),eventOrder(!!planner,hold))
  assert.equal(run.modelCalls,planner?1:0)
  assert.deepEqual(attempts.map(a=>a.role),hold?['baseline','candidate']:['baseline','candidate','fixed'])
  assert.equal(fly.cleanup.workerAbsent,true)
  assert.equal(fly.restores,attempts.length+1)
  assert.equal(fly.cleanup.restores,fly.restores)
  assert.equal(run.applied,false)
  if(hold)assert.equal(run.recommendation,null)
  else assert.equal(run.recommendation.role,'fixed')
  assert.equal(partners.box.verified,true)
  const fields={
    github:{runId,pull:fly.connector.pull},
    checkpoint:{checkpoint:fly.checkpoint},
    match:{caseCount:partners.pinecone.caseCount,score:partners.pinecone.match.score},
    reset:{restores:fly.restores},
    archive:{runId,bytes:partners.box.bytes}
  }
  if(planner)fields.plan=planFields(planner)
  for(const [i,attempt] of attempts.entries()){
    const {role,tag,checks,failed,probe}=attempt
    fields[role]={tag,failed,statuses:checks.map(c=>c.status),passed:probe.passed,restores:i+1,
      drafts:probe.repeat.drafts.length,outbox:probe.repeat.outbox.length}
  }
  let last=0
  for (const event of log.events) {
    const {step,at}=event
    assert.ok(Date.parse(at)>=last)
    assert.equal(new Date(at).toISOString(),at)
    last=Date.parse(at)
    assert.deepEqual(event,{step,at,...fields[step]})
  }
  return log.events
}

export async function readProgress(run) {
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(run?.runId))return null
  try {
    const path=new URL('../.state/fly-runs/'+run.runId+'-progress.json',import.meta.url)
    return verifyProgress(run,JSON.parse(await readFile(path,'utf8')))
  } catch {
    // Prior runs or another owner's machine might have no matching log.
    return null
  }
}
