import test from 'node:test'
import { strict as assert } from 'node:assert'
import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import { checkFreePlan, liveSession, sequence } from '../fly/live.mjs'
import { observations, followLive } from '../public/live.js'

test('a new worker needs complete free billing, no balance, unexpired headroom',()=>{
  const budget={plan:'Free Plan',unavailable:[],period:{total_cents:0}}
  const credit={name:'Sprites: Trial Credit',remaining_cents:100,expires_at:'2030-01-01T00:00:00Z'}
  const verify=(settings,trial)=>checkFreePlan({...budget,...settings},{credits:[{...credit,...trial}]},Date.UTC(2029,0,1))
  assert.equal(verify().remaining_cents,100)
  for(const unsafe of [{plan:'Paid'},{period:{total_cents:1}},{unavailable:['credits']},{unavailable:null}])assert.throws(()=>verify(unsafe))
  for(const unsafe of [{remaining_cents:99},{name:'unrelated'},{expires_at:'2029-01-01T00:40:00Z'}])assert.throws(()=>verify({},unsafe))
})

const runner=()=>{
  const id=randomUUID()
  const worker=new EventEmitter()
  const calls=[]
  const session=liveSession(id,owner=>{calls.push(owner);return worker})
  const tick=(step,runId)=>worker.emit('message',{step,runId,at:new Date().toISOString()})
  return {id,worker,calls,session,tick}
}

test('a fresh launch nonce cannot be reused and the UI needs a matching successful archive',()=>{
  const {id,session,calls,tick,worker}=runner()
  const first=session.snapshot()
  assert.equal(first.status,'idle')
  const job=session.start(first.key)
  assert.notEqual(first.key,job.key)
  assert.equal(session.start(job.key),null)
  const runId=randomUUID()
  for(const step of sequence) tick(step,runId)
  assert.equal(job.status,'running')
  worker.emit('close',0)
  assert.equal(job.runId,runId)
  assert.equal(job.status,'complete')
  assert.equal(session.start(first.key),null)
  assert.deepEqual(calls,[id])
  assert.throws(()=>liveSession('bad input'))
})

test('missing progress, mismatched receipts and nonzero exits never advertise approval',()=>{
  for(const scenario of ['partial','mismatch','nonzero']){
    const {session,tick,worker}=runner()
    const job=session.start(session.snapshot().key), id=randomUUID()
    for(const step of sequence){
      if(scenario==='partial' && step==='match')continue
      tick(step,scenario==='mismatch'&&step==='archive'?randomUUID():id)
    }
    worker.emit('close',scenario==='nonzero'?1:0)
    assert.equal(job.status,'failed')
    assert.ok(job.events.some(e=>e.step==='cleanup'))
  }
})

test('Rudy’s log shows access and repair progress without billing details',()=>{
  const at='2026-12-31T05:00:00Z'
  const budget={step:'budget',at}
  const github={step:'github',pull:152183,at}
  for(const [status,events,detail] of [
    ['running',[],'Checking access and capacity'],
    ['failed',[],'Checking access and capacity'],
    ['running',[budget],'Checking the public repair PR'],
    ['running',[budget,github],'PR #152183 merged']
  ]){
    const {steps}=observations({status,events})
    assert.equal(steps[0].title,'Access & GitHub')
    assert.equal(steps[0].detail,detail)
    for(const row of steps)assert.doesNotMatch(row.title+' '+row.detail,/credit|billing/i)
  }
})

test('the garment depends on observed checks, not time, matching case or cleanup',()=>{
  const events=[]
  const view=()=>observations({status:'running',events})
  const add=step=>events.push({step,at:'2026-12-31T05:00:00Z',tag:'test',score:1,failed:['write','profile','rule']})
  assert.equal(view().current,'waiting')
  add('baseline')
  assert.equal(view().current,'baseline')
  add('candidate')
  assert.equal(view().current,'candidate')
  add('match')
  assert.equal(view().current,'candidate')
  add('fixed')
  assert.equal(view().current,'fixed')
})

test('polling refreshes are read-only and an uncertain launch is never retried',async()=>{
  const sent=[]
  await new Promise((resolve,reject)=>{
    const monitor=followLive({delay:0,
      request:async(...args)=>{sent.push(args);return {status:sent.length===2?'complete':'running'}},
      onProgress:()=>{},onFinish:resolve,onError:reject})
    monitor.read('once')
  })
  assert.deepEqual(sent,[['/api/live/start','POST','once'],['/api/live']])
  let failed=0
  await followLive({request:async()=>{failed++;throw Error('offline')},onError:()=>{}}).read('once')
  assert.equal(failed,1)
})

test('leaving the page drops outstanding reads without touching the run',async()=>{
  let resolve
  let updates=0
  const update=()=>{updates++}
  const monitor=followLive({request:()=>new Promise(r=>{resolve=r}),onProgress:update,onFinish:update,onError:update})
  const done=monitor.read()
  monitor.stop()
  resolve({status:'running'})
  await done
  assert.equal(updates,0)
})
