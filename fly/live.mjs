// The owner process is the only launcher. No browser input becomes a command,
// path, Sprite ID, provider request, environment variable or argument.
import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'

const id=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
export function checkFreePlan(budget,credits,now=Date.now()) {
  const trial=credits.credits.find(c=>c.name==='Sprites: Trial Credit')
  assert.equal(budget.plan,'Free Plan')
  assert.deepEqual(budget.unavailable,[],'Billing data incomplete')
  assert.equal(budget.period?.total_cents,0,'Check outstanding balance')
  assert.ok(Number.isSafeInteger(trial?.remaining_cents) && trial.remaining_cents>=100 &&
    Date.parse(trial.expires_at)>now+3600000,'Check free Sprite balance')
  return trial
}

export const sequence=['start','budget','github','worker','seed','checkpoint','baseline',
  'candidate','match','fixed','reset','cleanup','archive']

function launch(controllerId) {
  // A browser navigation or owner tunnel shutdown must not interrupt the
  // runner's finally block. Keep this process separate from the tunnel group.
  return fork(new URL('./rehearse.mjs',import.meta.url),[controllerId,'--live'],{
    execArgv:[],detached:true,stdio:['ignore','ignore','ignore','ipc']
  })
}

export function liveSession(controllerId,spawn=launch) {
  assert.match(controllerId,id,'Supply the verified private Rudy ID')
  let state={status:'idle',key:randomUUID(),events:[],runId:null}
  function start(expectedKey) {
    if(state.status==='running' || expectedKey!==state.key)return null
    const job={status:'running',key:randomUUID(),events:[],runId:null}
    state=job
    let valid=true
    try {
      const child=spawn(controllerId)
      child.on('message',event=>{
        if (job.status!=='running')return
        if (event?.step!==sequence[job.events.length] || !Number.isFinite(Date.parse(event?.at))) {
          valid=false
          // Even when an intermediate step failed, show a confirmed cleanup.
          if(event?.step!=='cleanup')return
        }
        if (event.step==='github' && id.test(event.runId)) job.runId=event.runId
        job.events.push(event)
      })
      child.once('error',()=>{valid=false; if (!child.pid)job.status='failed'})
      child.once('close',code=>{
        const archived=job.events.at(-1)
        job.status=code===0 && valid && job.runId && archived?.step==='archive' &&
          archived.runId===job.runId && job.events.length===sequence.length ? 'complete':'failed'
      })
    } catch { job.status='failed' }
    return job
  }
  return {snapshot:()=>state,start}
}
