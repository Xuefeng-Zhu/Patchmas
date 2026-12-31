import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settled } from 'node:timers/promises'
import receipt from '../data/fly-p3.shared.json' with {type:'json'}
import log from '../data/fly-p3-progress.shared.json' with {type:'json'}
import { showRudy } from '../public/rudy.js'
import { observations } from '../public/live.js'

// Simulated UI states only. Neither the provider nor the relay is called.
function fixture(action) {
  const run=structuredClone(receipt)
  run.timeline=structuredClone(log.events)
  if(!action)return run
  const hold=action==='hold_for_review'
  run.planner={provider:'openai',model:'test-model',action,risk:hold?'uncertain':'high',
    usage:{inputTokens:321,outputTokens:88},checkedAt:run.createdAt,inputSha256:'a'.repeat(64),sha256:'e'.repeat(64),
    summary:'Missing rule <details> & blocked draft.'}
  run.modelCalls=1
  const repair=run.timeline.findIndex(e=>e.step==='fixed')
  const {risk,model,summary}=run.planner
  run.timeline.splice(repair,hold?1:0,{step:'plan',at:run.timeline[repair].at,action,risk,model,summary})
  run.steps.find(step=>step.role==='select').detail=summary
  if(hold) {
    run.recommendation=null
    run.attempts.pop()
    run.fly.attempts.pop()
    run.fly.restores=3
    run.steps=run.steps.slice(0,3)
    run.steps.push({role:'review',title:'Hold',detail:'No release is ready.'})
  }
  return run
}

async function screen(run,status='complete',planning=true) {
  const requests=[],elements=new Map()
  const element=q=>{
    if(!elements.has(q))elements.set(q,{dataset:{},children:[],querySelector:element,querySelectorAll:()=>[]})
    return elements.get(q)
  }
  const main={innerHTML:'',querySelector(q){
    const token=q.startsWith('#')?'id="'+q.slice(1)+'"':'class="'+q.slice(1)+'"'
    return this.innerHTML.includes(token)?element(q):null
  },querySelectorAll:()=>[]}
  const view={main,requests,element}
  showRudy({main,fly:true,live:true,fmt:String,icon:()=>'',esc:x=>String(x)
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    async request(...args) {
      requests.push(args)
      if(args[0]==='/api/live')return {planning,status,key:'key',runId:run.runId,
        events:status==='idle'?[]:run.timeline}
      return run
    },
    openDetail(title,subtitle,body){view.trace=body}
  })
  await settled()
  return view
}

test('planning waits for the model before adding the repair to the log',()=>{
  const {timeline}=fixture('test_repair')
  const plan=timeline.findIndex(e=>e.step==='plan')
  const before=observations({planning:true,status:'running',events:timeline.slice(0,plan)})
  assert.equal(before.steps.find(e=>e.state==='current').step,'plan')
  assert.ok(!before.steps.some(e=>e.step==='fixed'))
  const after=observations({planning:true,status:'running',events:timeline.slice(0,plan+1)})
  assert.equal(after.steps.find(e=>e.state==='current').step,'fixed')
  assert.equal(after.current,'candidate')
})

test('the model explanation is plain text and only a verified repair can be approved',async()=>{
  for(const action of ['test_repair','hold_for_review']){
    const run=fixture(action)
    const view=await screen(run)
    const {main,element,requests}=view
    const html=main.innerHTML
    const hold=action==='hold_for_review'
    assert.match(html,/OpenAI risk analysis/)
    assert.match(html,/test-model · 1 call/)
    assert.match(html,/Only the controller called OpenAI/)
    assert.doesNotMatch(html,/id="checkUpgrade"|No live Hermes, model calls/)
    assert.equal(html.includes('value="approve"'),!hold)
    assert.ok(html.includes('value="hold"'))
    assert.match(element('.runLines').innerHTML,hold?/Uncertain risk · Hold for review/:/High risk · Test the repair/)
    assert.equal(element('.stageSwitch').innerHTML.includes('data-phase="fixed"'),!hold)
    assert.match(element('.runFoot').innerHTML,hold?/No repair tested/:/Review v0\.23\.2/)
    element('#runTrace').onclick()
    assert.match(view.trace,/321 input tokens · 88 output tokens/)
    for(const digest of [run.planner.inputSha256,run.planner.sha256]){
      assert.ok(view.trace.includes(digest))
      assert.ok(!html.includes(digest))
    }
    for(const displayed of [html,view.trace]){
      assert.match(displayed,/Missing rule &lt;details&gt; &amp; blocked draft/)
      assert.doesNotMatch(displayed,/<details>/)
    }
    assert.deepEqual(requests.map(([path])=>path),['/api/live','/api/rudy'])
    if(hold) {
      const form=element('#rudyDecision')
      form.querySelector=()=>({value:'approve'})
      form.onsubmit({preventDefault(){}})
      assert.equal(requests.length,2)
    }
  }
})

test('a failed planner launch cannot trigger a retry or imply that a repair ran',async()=>{
  const run=fixture('test_repair')
  run.timeline.splice(run.timeline.findIndex(event=>event.step==='plan'))
  const {main,element,requests}=await screen(run,'failed')
  assert.match(main.innerHTML,/Check OpenAI usage/)
  assert.doesNotMatch(main.innerHTML,/id="checkUpgrade"|id="rudyDecision"/)
  assert.doesNotMatch(element('.runLines').innerHTML,/<b>Repair<\/b>/)
  assert.deepEqual(requests,[['/api/live']])
})

test('an idle owner relay discloses its next mode separately from the saved timeline',async()=>{
  const ready=await screen(fixture(),'idle',true)
  assert.match(ready.main.innerHTML,/Next run · OpenAI planning/)
  assert.match(ready.main.innerHTML,/id="checkUpgrade"/)
  assert.doesNotMatch(ready.element('.runLines').innerHTML,/OpenAI/)
  const past=await screen(fixture('hold_for_review'),'idle',false)
  assert.doesNotMatch(past.main.innerHTML,/Next run · OpenAI planning/)
  assert.match(past.main.innerHTML,/id="checkUpgrade"/)
  assert.match(past.element('.runLines').innerHTML,/OpenAI planning/)
  assert.doesNotMatch(past.element('.stageSwitch').innerHTML,/data-phase="fixed"/)
})
