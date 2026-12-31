import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { setImmediate as settled } from 'node:timers/promises'
import { investigate } from '../lib/rudy.mjs'
import { showRudy } from '../public/rudy.js'

// Fabricated controller receipt only. No Fly, GitHub or browser calls.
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
    async request(path,method,id) {
      requests.push([path,method,id])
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
