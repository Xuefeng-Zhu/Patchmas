// The owner process is the only launcher. No browser input becomes a command,
// path, Sprite ID, provider request, environment variable or argument.
import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'

const id=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
export function checkPlannerScope(inventory,access) {
  const label='patchmas-rudy-only'
  const owners=inventory.filter(s=>s.labels?.includes(label)).map(s=>s.name)
  assert.deepEqual(owners,['patchmas-rudy'])
  const policies=access.filter(c=>c.provider==='openai').map(c=>c.access_policy)
  assert.deepEqual(policies,[{allow_all:false,sprite_labels:[label],allowed_endpoints:['/v1/responses']}])
}

export function checkFreePlan(budget,credits,now=Date.now()) {
  const trial=credits.credits.find(c=>c.name==='Sprites: Trial Credit')
  assert.equal(budget.plan,'Free Plan')
  assert.deepEqual(budget.unavailable,[],'Billing data incomplete')
  assert.equal(budget.period?.total_cents,0,'Check outstanding balance')
  assert.ok(Number.isSafeInteger(trial?.remaining_cents) && trial.remaining_cents>=100 &&
    Date.parse(trial.expires_at)>now+3600000,'Check free Sprite balance')
  return trial
}

export function eventOrder(planning,hold=false) {
  return ['start','budget','github','worker','seed','checkpoint','baseline',
    'candidate','match',...(planning?['plan']:[]),...(hold?[]:['fixed']),'reset','cleanup','archive']
}
export const sequence=eventOrder(false)

// Only the owner command can enable inference. Reject misplaced flags rather
// than silently running a different rehearsal.
export function launchMode(args) {
  const [live,openai]=args
  if(args.length>2 || (args.length && live!=='--live') || (args.length===2 && openai!=='--openai')) {
    throw Error('Expected --live and an optional trailing --openai')
  }
  return {live:live==='--live',planning:openai==='--openai'}
}

// Keep the controller's full receipt off the live event stream.
export function planFields({action,risk,model,summary}) {
  assert.ok(['hold_for_review','test_repair'].includes(action))
  assert.ok(['high','uncertain'].includes(risk))
  assert.ok(risk==='high' || action==='hold_for_review','Uncertain plans must stop for review')
  assert.ok(typeof model==='string' && model && typeof summary==='string' && summary)
  return {action,risk,model,summary}
}

function launch(controllerId,planning) {
  // A browser navigation or owner tunnel shutdown must not interrupt the
  // runner's finally block. Keep this process separate from the tunnel group.
  const args=[controllerId,'--live']
  if(planning)args.push('--openai')
  return fork(new URL('./rehearse.mjs',import.meta.url),args,{
    execArgv:[],detached:true,stdio:['ignore','ignore','ignore','ipc']
  })
}

export function liveSession(controllerId,spawn=launch,planning=false) {
  assert.match(controllerId,id,'Supply the verified private Rudy ID')
  assert.equal(typeof planning,'boolean')
  const snapshot=status=>({status,key:randomUUID(),events:[],runId:null,...(planning?{planning}:{})})
  let state=snapshot('idle')
  function start(expectedKey) {
    // One owner opt-in allows one attempt, even on an uncertain exit.
    if(state.status==='running' || expectedKey!==state.key || (planning && state.status!=='idle'))return null
    const job=snapshot('running')
    state=job
    let valid=true
    let order=eventOrder(planning)
    try {
      const child=spawn(controllerId,planning)
      child.on('message',event=>{
        if (job.status!=='running')return
        if (event?.step!==order[job.events.length] || !Number.isFinite(Date.parse(event?.at))) {
          valid=false
          // Even when an intermediate step failed, show a confirmed cleanup.
          if(event?.step!=='cleanup')return
        }
        if(event.step==='plan') {
          try {
            assert.deepEqual(event,{step:'plan',at:event.at,...planFields(event)})
            order=eventOrder(true,event.action==='hold_for_review')
          } catch { valid=false; return }
        }
        if (event.step==='github' && id.test(event.runId)) job.runId=event.runId
        job.events.push(event)
      })
      child.once('error',()=>{valid=false; if (!child.pid)job.status='failed'})
      child.once('close',code=>{
        const archived=job.events.at(-1)
        job.status=code===0 && valid && job.runId && archived?.step==='archive' &&
          archived.runId===job.runId && job.events.length===order.length ? 'complete':'failed'
      })
    } catch { job.status='failed' }
    return job
  }
  return {snapshot:()=>state,start}
}
