import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { checkPlannerScope, launchMode, liveSession, planFields } from '../fly/live.mjs'
import { verifyProgress } from '../fly/progress.mjs'
import { reviewServer } from '../fly/review.mjs'
import oldRun from '../data/fly-p3.shared.json' with { type:'json' }
import oldLog from '../data/fly-p3-progress.shared.json' with { type:'json' }

test('the OpenAI policy is private, exclusive to Rudy and scoped to Responses',()=>{
  const labels=['patchmas-rudy-only']
  const owner={name:'patchmas-rudy',labels}
  const connection={provider:'openai',access_policy:{allow_all:false,sprite_labels:labels,allowed_endpoints:['/v1/responses']}}
  checkPlannerScope([owner,{name:'patchmas-demo'}],[connection])
  assert.throws(()=>checkPlannerScope([owner,{name:'patchmas-demo',labels}],[connection]))
  for (const extra of [{allow_all:true},{name_prefix:'patchmas'},{allowed_endpoints:[]},{sprite_labels:[]}])
    assert.throws(()=>checkPlannerScope([owner],[{...connection,access_policy:{...connection.access_policy,...extra}}]))
})

// Synthetic timeline variants only. The saved P3 receipt used no inference.
function example(action) {
  const run=structuredClone(oldRun)
  const log=structuredClone(oldLog)
  const fields={model:'fixture',action,risk:'high',summary:'The draft rule was lost after reset.'}
  run.planner={...fields,provider:'openai',privateField:'omitted from the timeline'}
  run.modelCalls=1
  const fixed=log.events.findIndex(e=>e.step==='fixed')
  const hold=action==='hold_for_review'
  log.events.splice(fixed,hold?1:0,{step:'plan',at:log.events[fixed-1].at,...fields})
  if(hold) {
    run.recommendation=null
    run.attempts.pop()
    run.fly.attempts.pop()
    run.fly.cleanup.restores=run.fly.restores=3
    log.events.find(e=>e.step==='reset').restores=3
  }
  return {run,log}
}

function fixture(planning=true) {
  const child=new EventEmitter(), calls=[],id=randomUUID()
  const session=liveSession(id,(...args)=>{calls.push(args);return child},planning)
  const finish=(events,code=0)=>{
    for(const event of events)child.emit('message',event)
    child.emit('close',code)
  }
  return {session,calls,id,finish}
}

test('only explicit owner flags enable OpenAI and a browser cannot switch modes',async()=>{
  assert.deepEqual(launchMode([]),{live:false,planning:false})
  assert.deepEqual(launchMode(['--live']),{live:true,planning:false})
  assert.deepEqual(launchMode(['--live','--openai']),{live:true,planning:true})
  for(const args of [['--openai'],['--live','--open-ai'],['--live','--openai','extra']]){
    assert.throws(()=>launchMode(args))
  }
  const {calls,id,session}=fixture(false)
  const app=reviewServer(()=>({status:200,body:'{"fly":true}'}),undefined,session)
  const host='127.0.0.1:4318'
  const headers={host,origin:'http://'+host,'x-lab-mode':'local','x-rudy-run':session.snapshot().key,
    'x-patchmas-openai':'true'}
  const request=url=>new Promise(resolve=>{
    app.emit('request',{url,method:'POST',headers},{
      writeHead(status){this.status=status},
      end(body){resolve({status:this.status,body:JSON.parse(body)})}
    })
  })
  assert.equal((await request('/api/live/start?planning=true')).status,405)
  const reply=await request('/api/live/start')
  assert.equal(reply.status,202)
  assert.equal(reply.body.planning,undefined)
  assert.deepEqual(calls,[[id,false]])
})

for(const action of ['hold_for_review','test_repair']) {
  test('live and replay agree on one OpenAI choice: '+action,()=>{
    const {run,log}=example(action)
    const {calls,session,id,finish}=fixture()
    assert.equal(session.snapshot().planning,true)
    const job=session.start(session.snapshot().key)
    assert.equal(job.planning,true)
    assert.equal(session.start(job.key),null)
    finish(log.events)
    assert.equal(job.status,'complete')
    assert.equal(session.start(job.key),null)
    assert.deepEqual(calls,[[id,true]])
    assert.deepEqual(job.events,verifyProgress(run,log))
    assert.equal(job.events.some(e=>e.step==='fixed'),action==='test_repair')
    assert.equal(job.events.find(e=>e.step==='reset').restores,action==='test_repair'?4:3)
    assert.equal(Object.hasOwn(planFields(run.planner),'privateField'),false)
  })
}

test('uncertain risk can still reach human review without testing a repair',()=>{
  const {run,log}=example('hold_for_review')
  run.planner.risk='uncertain'
  log.events.find(e=>e.step==='plan').risk='uncertain'
  const {session,finish}=fixture()
  const job=session.start(session.snapshot().key)
  finish(log.events)
  assert.equal(job.status,'complete')
  assert.deepEqual(job.events,verifyProgress(run,log))
  assert.equal(run.recommendation,null)
})

test('stale, contradictory or overbroad plan events fail closed without a second launch',()=>{
  for(const mutate of [
    events=>events.filter(e=>e.step!=='plan'),
    events=>events.map(e=>e.step==='plan'?{...e,action:'hold_for_review'}:e),
    events=>events.map(e=>e.step==='plan'?{...e,risk:'uncertain'}:e),
    events=>events.map(e=>e.step==='plan'?{...e,action:'install'}:e),
    events=>events.map(e=>e.step==='plan'?{...e,prompt:'unexpected'}:e),
    events=>events.filter(e=>e.step!=='fixed')
  ]) {
    const {run,log}=example('test_repair')
    log.events=mutate(log.events)
    assert.throws(()=>verifyProgress(run,log))
    const {calls,session,finish}=fixture()
    const job=session.start(session.snapshot().key)
    finish(log.events)
    assert.equal(job.status,'failed')
    assert.ok(job.events.some(e=>e.step==='cleanup'))
    assert.equal(session.start(job.key),null)
    assert.equal(calls.length,1)
  }
})

test('a child failure uses the single launch even without a model receipt',()=>{
  const {calls,session,finish}=fixture()
  const job=session.start(session.snapshot().key)
  finish([],1)
  assert.equal(job.status,'failed')
  assert.equal(session.start(job.key),null)
  assert.equal(calls.length,1)
})

test('an offline hold cannot gain a recommendation or different rationale',()=>{
  const {run,log}=example('hold_for_review')
  for(const changed of [{modelCalls:0},{recommendation:oldRun.recommendation},
    {fly:oldRun.fly},{attempts:oldRun.attempts},{planner:{...run.planner,summary:'different'}}]){
    assert.throws(()=>verifyProgress({...run,...changed},log))
  }
})
