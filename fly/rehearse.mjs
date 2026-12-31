// Owner-operated relay. No Fly login, control API or external service access on the worker.
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { seed, checkFlight } from '../lib/flight.mjs'
import { saveJSON } from '../lib/state.mjs'
import { checkPartners } from '../lib/partners.mjs'
import { api, controller, dispatch, fly, guard, hash, identity, installFiles, remote, worker } from './owner.mjs'

const controllerId=process.argv[2]
const now=()=>new Date().toISOString()
const inventory=()=>JSON.parse(fly(['list','--json'])).sprites
const task=operation=>{
  assert.ok(['seed','inspect','both','utc'].includes(operation))
  return JSON.parse(remote(worker,['node','lib/worker-task.mjs',operation]))
}
const billing=(...args)=>JSON.parse(execFileSync('flyctl',['billing',...args,'-o','personal','--json'],{timeout:20000}))
const budget=billing()
assert.equal(budget.plan,'Free Plan')
const trial=billing('credits').credits.find(c=>c.name==='Sprites: Trial Credit')
assert.ok(trial?.remaining_cents>=100 && Date.parse(trial.expires_at)>Date.now()+3600000,'Check free Sprite balance')
const list=inventory()
assert.ok(list.length<3 && !list.some(s=>s.name===worker))
const owner=list.find(s=>s.name===controller)
assert.equal(owner?.id,controllerId)
guard(controller,controllerId)
const access=api('oauth/connections').connections
assert.ok(access.every(({access_policy:p})=>p?.allow_all===false &&
  (!p.name_prefix || !worker.startsWith(p.name_prefix)) && (p.name_prefix||p.sprite_labels?.length)))
const session=dispatch('current')
assert.equal(session.count,0)
assert.equal(session.next.role,'baseline')
assert.ok(Date.parse(session.connector.checkedAt)>Date.now()-3600000,'Refresh the public PR observation')
const log=(...args)=>console.log(now(),...args)
log('Preflight passed. Trial credit in cents',trial.remaining_cents)
const path='sprites/'+worker
const created=api('sprites',{name:worker,start:false,labels:[],
  url_settings:{auth:'sprite',private_access:'admins'},
  config:{max_cpus:1,max_ram_gb:2,auto_idle:'warm',idle_timeout_ms:30000}})
assert.equal(created.name,worker)
assert.equal(created.organization,owner.organization)
assert.ok(created.id && !list.some(s=>s.id===created.id))
const workerId=created.id
const cleanup={workerIdSha256:hash(workerId),createdAt:now(),checkpoint:'v1',restores:0}
try {
  assert.equal(created.status,'cold')
  assert.equal(created.backend,'sprites_2')
  assert.deepEqual(created.labels??[],[])
  api(path+'/policy/network',{rules:[{domain:'*',action:'deny'}]})
  fly(['spend-limit','set',worker,'0.25','--json'])
  const jobs=api(path+'/automations').data
  assert.ok(!jobs || jobs.length===0)
  cleanup.workerBundleSha256=installFiles(worker,workerId)
  assert.deepEqual(task('seed'),{seedSha256:seed})
  log('Worker seeded. No connectors or grants. SHA-256',seed)
  const checkpoints=()=>api(path+'/checkpoints')??[]
  assert.equal(checkpoints().length,0)
  fly(['checkpoint','create','-s',worker,'--comment','Patchmas synthetic draft seed'])
  const entries=checkpoints()
  assert.equal(entries.length,1)
  assert.equal(entries[0].id,'v1')
  cleanup.checkpointCreatedAt=entries[0].create_time
  assert.ok(Number.isFinite(Date.parse(cleanup.checkpointCreatedAt)))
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
  for(let i=0; i<3; i++){
    assert.ok(next && ['both','utc'].includes(next.variant))
    const restoredAt=restore()
    const reply={...next,restoredAt,...task(next.variant)}
    assert.equal(reply.disk.startSha256,seed)
    const result=dispatch('observe',{id:session.id,reply})
    assert.equal(result.count,i+1)
    log('Rudy checked',reply.role,reply.variant,reply.disk.afterSha256,'next',result.next?.role??'cleanup')
    next=result.next
  }
  assert.equal(next,null)
  cleanup.lastRestoreAt=restore()
  cleanup.seedSha256=task('inspect').seedSha256
  assert.equal(cleanup.seedSha256,seed)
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
  log('Worker absent, controller retained.')
}
guard(controller,controllerId)
const run=dispatch('finish',{id:session.id,cleanup})
const verified=checkFlight(readFileSync(new URL('../data/recorded.json',import.meta.url)),run)
assert.equal(run.runId,session.id)
checkPartners({...verified,createdAt:run.createdAt,runId:run.runId},run.partners)
log('Rudy verified Pinecone and Box',run.partners.pinecone.match.id,run.partners.box.sha256)
assert.deepEqual(run.recommendation,verified.recommendation)
assert.equal(run.decision,null)
assert.equal(run.applied,false)
await saveJSON(fileURLToPath(new URL('../.state/fly-runs/',import.meta.url)),run.runId,run)
log('Pending human review',run.runId,run.recommendation)
