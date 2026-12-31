// Owner-operated relay. No Fly login, control API or external service access on the worker.
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { seed, checkFlight, advance } from '../lib/flight.mjs'
import { assessUpgrade } from '../lib/risk.mjs'
import { checkRetrieval } from '../lib/pinecone.mjs'
import { checkPlan, model } from '../lib/planner.mjs'
import { checkFreePlan, checkPlannerScope, launchMode, planFields } from './live.mjs'
import { verifyProgress } from './progress.mjs'
import { saveJSON } from '../lib/state.mjs'
import { checkPartners } from '../lib/partners.mjs'
import { api, controller, dispatch, fly, guard, hash, identity, installFiles, remote, worker } from './owner.mjs'

const controllerId=process.argv[2]
const now=()=>new Date().toISOString()
const {live,planning}=launchMode(process.argv.slice(3))
const raw=readFileSync(new URL('../data/recorded.json',import.meta.url))
const recorded=assessUpgrade(JSON.parse(raw))
const events=[]
function progress(step,fields={}) {
  if(!live)return
  const event={step,at:now(),...fields}
  events.push(event)
  // Report only selected data. Loss of the owner UI never cancels cleanup.
  if(process.connected) {
    try { process.send(event,()=>{}) } catch { /* owner relay closed */ }
  }
}
progress('start')
const inventory=()=>JSON.parse(fly(['list','--json'])).sprites
const task=operation=>{
  assert.ok(['seed','inspect','both','utc'].includes(operation))
  return JSON.parse(remote(worker,['node','lib/worker-task.mjs',operation]))
}
const billing=(...args)=>JSON.parse(execFileSync('flyctl',['billing',...args,'-o','personal','--json'],{timeout:20000}))
checkFreePlan(billing(),billing('credits'))
const list=inventory()
assert.ok(list.length<3 && !list.some(s=>s.name===worker))
const owner=list.find(s=>s.name===controller)
assert.equal(owner?.id,controllerId)
guard(controller,controllerId,planning)
const access=api('oauth/connections').connections
if (planning) checkPlannerScope(list,access)
assert.ok(access.every(({access_policy:p})=>p?.allow_all===false &&
  (!p.name_prefix || !worker.startsWith(p.name_prefix)) && (p.name_prefix||p.sprite_labels?.length)))
progress('budget')
const session=dispatch(planning?'begin-openai':live?'begin':'current')
assert.equal(session.planning,planning?true:undefined,'Controller planning mode mismatch')
if (planning) assert.equal(session.planningModel,model,'Update the private controller before planning.')
assert.equal(session.count,0)
assert.equal(session.next.role,'baseline')
assert.ok(Date.parse(session.connector.checkedAt)>Date.now()-3600000,'Refresh the public PR observation')
assert.deepEqual(advance(raw,session.connector,[]).next,session.next)
progress('github',{runId:session.id,pull:session.connector.pull})
const log=(...args)=>console.log(now(),...args)
log('Preflight passed. Ready to create the worker.')
const path='sprites/'+worker
const created=api('sprites',{name:worker,start:false,labels:[],
  url_settings:{auth:'sprite',private_access:'admins'},
  config:{max_cpus:1,max_ram_gb:2,auto_idle:'warm',idle_timeout_ms:30000}})
assert.equal(created.name,worker)
assert.equal(created.organization,owner.organization)
assert.ok(created.id && !list.some(s=>s.id===created.id))
const workerId=created.id
const cleanup={workerIdSha256:hash(workerId),createdAt:now(),checkpoint:'v1',restores:0}
let planner
try {
  progress('worker')
  assert.equal(created.status,'cold')
  assert.equal(created.backend,'sprites_2')
  assert.deepEqual(created.labels??[],[])
  api(path+'/policy/network',{rules:[{domain:'*',action:'deny'}]})
  fly(['spend-limit','set',worker,'0.25','--json'])
  const jobs=api(path+'/automations').data
  assert.ok(!jobs || jobs.length===0)
  cleanup.workerBundleSha256=installFiles(worker,workerId)
  assert.deepEqual(task('seed'),{seedSha256:seed})
  progress('seed')
  log('Worker seeded. No connectors or grants. SHA-256',seed)
  const checkpoints=()=>api(path+'/checkpoints')??[]
  assert.equal(checkpoints().length,0)
  fly(['checkpoint','create','-s',worker,'--comment','Patchmas synthetic draft seed'])
  const entries=checkpoints()
  assert.equal(entries.length,1)
  assert.equal(entries[0].id,'v1')
  cleanup.checkpointCreatedAt=entries[0].create_time
  assert.ok(Number.isFinite(Date.parse(cleanup.checkpointCreatedAt)))
  progress('checkpoint',{checkpoint:entries[0].id})
  function restore() {
    guard(worker,workerId)
    const saved=api(path+'/checkpoints/v1')
    assert.equal(saved.id,'v1')
    assert.equal(saved.create_time,cleanup.checkpointCreatedAt)
    fly(['checkpoint','restore','-s',worker,'--yes','v1'])
    cleanup.restores++
    return now()
  }
  let next=session.next
  const observations=[]
  for(let i=0; i<3 && next; i++){
    assert.ok(next && ['both','utc'].includes(next.variant))
    const restoredAt=restore()
    const reply={...next,restoredAt,...task(next.variant)}
    assert.equal(reply.disk.startSha256,seed)
    observations.push(reply)
    let candidate
    const expected=advance(raw,session.connector,observations,value=>{candidate=value})
    const {tag,failed,checks}=recorded[reply.role]
    const observation={tag,failed,statuses:checks.map(check=>check.status),
      passed:reply.probe.passed,restores:cleanup.restores,
      drafts:reply.probe.repeat.drafts.length,outbox:reply.probe.repeat.outbox.length}
    // The candidate observation is available before the connector lookup.
    if (candidate) progress('candidate',observation)
    const result=dispatch('observe',{id:session.id,reply})
    assert.equal(result.count,i+1)
    if(!planning || !candidate)assert.equal(result.planner,undefined,'Unexpected planner response')
    if(candidate) {
      const {match,caseCount}=checkRetrieval(candidate,result.retrieval)
      progress('match',{caseCount,score:match.score})
      if(planning) {
        planner=checkPlan(candidate,result.retrieval,result.planner)
        assert.equal(planner.model,model)
        progress('plan',planFields(planner))
        log('Rudy planning',planner.model,planner.risk,planner.action)
      }
    } else if(reply.role==='baseline') {
      assert.ok(reply.probe.passed && result.next?.role==='candidate')
      progress('baseline',observation)
    } else {
      assert.equal(expected.analysis?.recommendation?.role,'fixed')
      assert.ok(result.complete && reply.role==='fixed' && reply.probe.passed && !failed.length)
      progress('fixed',observation)
    }
    // The only change a verified planner can make to the allowed worker
    // tasks is to stop before testing the repair. It cannot name a task.
    const hold=planner?.action==='hold_for_review'
    assert.deepEqual(result.next,hold?null:expected.next??null)
    assert.equal(result.complete,hold || !!expected.analysis)
    log('Rudy checked',reply.role,reply.variant,reply.disk.afterSha256,'next',result.next?.role??'cleanup')
    next=result.next
  }
  assert.equal(next,null)
  assert.equal(!!planner,planning)
  cleanup.lastRestoreAt=restore()
  cleanup.seedSha256=task('inspect').seedSha256
  assert.equal(cleanup.seedSha256,seed)
  progress('reset',{restores:cleanup.restores})
  log('Final restore matched. Removing worker and checkpoint.')
} finally {
  // Only this invocation's new worker may be destroyed.
  identity(worker,workerId)
  fly(['destroy',worker,'--wait','--yes'])
  const remaining=inventory()
  assert.ok(!remaining.some(s=>s.name===worker || s.id===workerId))
  assert.equal(remaining.find(s=>s.name===controller)?.id,controllerId)
  cleanup.workerAbsent=true
  cleanup.finishedAt=now()
  progress('cleanup')
  log('Worker absent, controller retained.')
}
guard(controller,controllerId,planning)
const run=dispatch('finish',{id:session.id,cleanup})
const verified=checkFlight(raw,run)
assert.equal(run.runId,session.id)
assert.equal(run.modelCalls,planning?1:0)
assert.deepEqual(run.planner,planner)
assert.deepEqual(verified.planner,planner)
assert.deepEqual(run.fly.cleanup,cleanup)
checkPartners({...verified,createdAt:run.createdAt,runId:run.runId},run.partners)
log('Rudy verified Pinecone and Box',run.partners.pinecone.match.id,run.partners.box.sha256)
assert.deepEqual(run.recommendation,verified.recommendation)
assert.equal(run.decision,null)
assert.equal(run.applied,false)
const receipts=fileURLToPath(new URL('../.state/fly-runs/',import.meta.url))
await saveJSON(receipts,run.runId,run)
progress('archive',{runId:run.runId,bytes:run.partners.box.bytes})
if(live) {
  const timeline={runId:run.runId,events}
  verifyProgress(run,timeline)
  await saveJSON(receipts,run.runId+'-progress',timeline)
}
log('Pending human review',run.runId,run.recommendation)
