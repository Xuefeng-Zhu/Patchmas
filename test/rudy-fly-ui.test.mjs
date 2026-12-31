import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { setImmediate as settled } from 'node:timers/promises'
import { investigate } from '../lib/rudy.mjs'
import { showRudy } from '../public/rudy.js'

// Fabricated controller receipt only. No service or browser calls.
const saved=investigate(await readFile(new URL('../data/recorded.json',import.meta.url)))
function fixture() {
  const run=structuredClone(saved)
  run.runId='example-run'
  run.createdAt='2026-12-31T00:00:00Z'
  run.decision=null
  for(const step of run.steps)step.detail=step.detail.replace('local ','worker ')
  run.fly={
    controller:'patchmas-rudy', worker:'patchmas-worker', checkpoint:'v1', restores:4, clean:true,
    connector:{provider:'github',pull:152183,merged:true,mergeCommit:'a'.repeat(40),checkedAt:run.createdAt},
    attempts:run.attempts.map(({role,probe:p})=>({
      role, variant:role==='candidate'?'utc':'both',
      disk:{startSha256:p.seedSha256,afterSha256:p.afterSha256,repeatSha256:p.repeatSha256}
    }))
  }
  return run
}

async function screen(reply) {
  const requests=[], controls=new Map(), inspect={dataset:{inspect:'candidate'}}
  const main={
    querySelector(q) {
      if(!this.innerHTML.includes('id="'+q.slice(1)+'"'))return null
      if(!controls.has(q))controls.set(q,{})
      return controls.get(q)
    },
    querySelectorAll(){return [inspect]}
  }
  const view={main,requests,controls,inspect}
  showRudy({
    main,fly:true,start:true,esc:String,icon:()=>'',fmt:String,
    async request(...args) {
      requests.push(args)
      if(reply instanceof Error)throw reply
      return reply
    },
    openDetail(title,subtitle,body){view.modal=title+subtitle+body}
  })
  await settled()
  return view
}

test('the controller only reads evidence until a human explicitly records a decision',async()=>{
  const run=fixture()
  const view=await screen(run)
  const {main,requests,controls}=view
  assert.deepEqual(requests,[['/api/rudy','GET',undefined]])
  assert.doesNotMatch(main.innerHTML,/id="newRun"|Run again|Recorded locally|local simulation/)
  assert.doesNotMatch(main.innerHTML,/Pinecone|\bBox\b|boxCopy/)
  assert.match(main.innerHTML,/Sandcovery recording/)
  assert.match(main.innerHTML,/Fly worker · 4 restores/)
  assert.match(main.innerHTML,/Fly worker <b>4\/6/)
  assert.match(main.innerHTML,/GitHub PR #152183/)
  assert.match(main.innerHTML,/Release inclusion still needs verification/)
  assert.match(main.innerHTML,/id="submit" disabled/)
  assert.match(main.innerHTML,/value="approve"/)
  controls.get('#runTrace').onclick()
  assert.ok(view.modal.includes(run.fly.connector.mergeCommit))
  assert.match(view.modal,/patchmas-worker/)
  view.inspect.onclick()
  assert.match(view.modal,/Worker fixture · UTC only/)
  assert.ok(view.modal.includes(run.fly.attempts[1].disk.startSha256))
  assert.equal(requests.length,1)
  const form=controls.get('#rudyDecision')
  form.querySelector=()=>({value:'hold'})
  form.onsubmit({preventDefault(){}})
  await settled()
  assert.deepEqual(requests[1],['/api/rudy/hold','POST',run.runId])
})

test('empty, missing and failed controller receipts expose read-only refresh and no run launcher',async()=>{
  for(const result of [null,saved,new Error('Failed to read receipt')]){
    const {main,controls,requests}=await screen(result)
    assert.doesNotMatch(main.innerHTML,/id="newRun"|id="rudyDecision"|Run upgrade rehearsal/)
    assert.match(main.innerHTML,/owner can start a new rehearsal from the local CLI/)
    await controls.get('#latest').onclick()
    assert.deepEqual(requests.map(([path,method])=>[path,method]),[['/api/rudy','GET'],['/api/rudy','GET']])
  }
})

const checkedAt='2026-12-31T00:01:00Z'
const pinecone={
  provider:'pinecone',caseCount:4,dimension:32,checkedAt,
  match:{id:'do-not-display-case-id',title:'Profile refusal lost the draft-only rule',
    kind:'recorded',action:'verify-recorded-repair',score:0.999}
}
const archive=kind=>({provider:'box',kind,verified:true,bytes:1234,checkedAt,
  filename:`patchmas-example-${kind}.json`,sha256:(kind==='report'?'b':'d').repeat(64)})
const box=archive('report')

test('partner evidence is optional, independently rendered and never starts a request',async()=>{
  for(const partners of [{pinecone},{box},{pinecone,box},{}]){
    const view=await screen({...fixture(),partners})
    view.controls.get('#runTrace').onclick()
    const html=view.main.innerHTML
    assert.deepEqual(view.requests,[['/api/rudy','GET',undefined]])
    assert.equal(html.includes('Pinecone · 4 cases searched'),!!partners.pinecone)
    assert.equal(html.includes('Box · Private report verified'),!!partners.box)
    assert.equal(html.includes('id="boxCopy"'),!!partners.box)
    assert.equal(view.modal.includes(box.filename),!!partners.box)
    assert.equal(view.modal.includes(box.sha256),!!partners.box)
    assert.equal(view.modal.includes(pinecone.match.title),!!partners.pinecone)
    assert.doesNotMatch(html+view.modal,/do-not-display-case-id|https?:\/\/(?:\w+\.)?(?:box|pinecone)\./)
    if(partners.pinecone){
      assert.match(view.modal,/one recorded and three synthetic alternatives/)
      assert.match(view.modal,/No embedding API/)
      assert.match(view.modal,/0\.999 · 32 dimensions/)
    }
  }
})

test('only explicit Box opt-in adds an argument to a valid decision, never to reads',async()=>{
  for(const choice of ['approve','hold']){
    for(const optIn of [false,true]){
      const run={...fixture(),partners:{box}}
      const {main,requests,controls}=await screen(run)
      assert.match(main.innerHTML,/Save a sanitized decision copy to Box/)
      assert.match(main.innerHTML,/Optional\. No notes are sent/)
      assert.doesNotMatch(main.innerHTML,/<input type="checkbox"[^>]*\b(?:checked|required)\b/)
      const form=controls.get('#rudyDecision')
      const input=main.querySelector('#boxCopy')
      let radio=null
      form.querySelector=selector=>{
        assert.match(selector,/type="radio".*:checked/)
        return radio
      }
      input.checked=true
      form.onchange()
      assert.equal(controls.get('#submit').disabled,true)
      form.onsubmit({preventDefault(){}})
      assert.equal(requests.length,1)
      radio={value:choice}
      input.checked=optIn
      form.onchange()
      assert.equal(controls.get('#submit').disabled,false)
      form.onsubmit({preventDefault(){}})
      await settled()
      assert.deepEqual(requests,[['/api/rudy','GET',undefined],
        ['/api/rudy/'+choice,'POST',run.runId,...(optIn?[true]:[])]])
    }
  }
})

test('confirmed and unconfirmed Box copies leave the recorded decision intact',async()=>{
  for(const pending of [false,true]){
    const copy=archive('decision')
    const run={...fixture(),partners:{box},decision:{choice:'hold',at:checkedAt},
      decisionArchive:pending?undefined:copy,decisionBoxPending:pending}
    const view=await screen(run)
    const html=view.main.innerHTML
    assert.match(html,/Hold saved/)
    assert.doesNotMatch(html,/boxCopy|rudyDecision/)
    assert.equal(html.includes('No Box decision copy has been confirmed'),pending)
    assert.equal(html.includes('Private decision copy verified in Box'),!pending)
    view.controls.get('#runTrace').onclick()
    assert.equal(view.modal.includes(copy.filename),!pending)
    assert.equal(view.modal.includes(copy.sha256),!pending)
    assert.equal(view.requests.length,1)
  }
})
