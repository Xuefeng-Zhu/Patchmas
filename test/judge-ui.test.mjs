import assert from 'node:assert/strict'
import test from 'node:test'
import {Script} from 'node:vm'
import {buildLive} from '../tools/build-replay.mjs'
import sample from '../data/public-check.shared.json' with {type:'json'}

// Exercise the actual bundled script with a local response stream. No live launches.
const script=new Script((await buildLive()).match(/<script>([\s\S]*?)<\/script>/)[1])
function screen(response,hostname='demo.sprites.app'){
  const requests=[], nodes=new Map()
  function get(id){
    if(!nodes.has(id))nodes.set(id,{
      textContent:'',dataset:{},content:{cloneNode(){}},viewBox:{baseVal:{}},
      querySelector:s=>get(id+' '+s),querySelectorAll:()=>[],
      focus(){},showModal(){},replaceChildren(){},before(){},setAttribute(){},scrollIntoView(){}
    })
    return nodes.get(id)
  }
  get('roles').children=sample.versions.map(v=>get('row-'+v.role))
  get('.pick').children=sample.versions.map(({role})=>({dataset:{role},setAttribute(){}}))
  const document={getElementById:get,createElement:()=>({}),querySelector:get,querySelectorAll:()=>[]}
  script.runInNewContext({document,location:{hostname},TextDecoderStream,AbortSignal,
    fetch:async(url,options)=>{requests.push({url,...options});return response}})
  assert.equal(requests.length,0)
  return {get,requests}
}

function stream({hold=false,cached=false,quick=false,verified=true}={}){
  const {events,versions,...result}=structuredClone(sample)
  if(hold){
    result.recommendation=null
    events.splice(3,1)
    versions.pop()
  }
  result.versions=versions
  for(const [i,version] of versions.entries())events[i+1].version=version
  if(!quick){
    const checkedAt=events[2].at
    const plan={model:'gpt-6-luna',risk:hold?'uncertain':'high',action:hold?'hold_for_review':'test_repair',
      summary:'A missing rule <example> & a blocked draft.'}
    events.splice(3,0,{step:'planning',at:checkedAt},{step:'plan',at:checkedAt,plan})
    result.cached=cached
    result.connected={
      github:{pull:152183,merged:true,checkedAt},pinecone:{caseCount:4,score:1,checkedAt},
      planner:{...plan,usage:{inputTokens:315,outputTokens:70},checkedAt},
      box:{bytes:1024,sha256:'a'.repeat(64),verified,checkedAt}
    }
    if(cached)result.events=events
  }
  const records=[...(cached?[]:events),{step:'result',result}]
  return new Response(records.map(e=>JSON.stringify(e)+'\n').join(''))
}

test('the public button requests one connected run and shows the verified evidence',async()=>{
  const {get,requests}=screen(stream())
  await get('start').onclick()
  assert.equal(requests.length,1)
  const [call]=requests
  assert.equal(call.url,'/judge')
  assert.equal(call.method,'POST')
  assert.equal(call.headers['X-Patchmas'],'judge')
  assert.equal(call.body,undefined)
  assert.equal(call.credentials,'omit')
  assert.equal(get('failure').textContent,'')
  assert.equal(get('luna').hidden,false)
  assert.match(get('origin').textContent,/Live Rudy run/)
  assert.match(get('action').textContent,/GPT-6 Luna · High risk · Test the repair/)
  assert.match(get('reason').textContent,/<example>/)
  get('proof').onclick()
  const body=get('body').innerHTML
  for(const part of ['GitHub','Pinecone','OpenAI','Box','315 input tokens','a'.repeat(64),'&lt;example&gt;'])assert.ok(body.includes(part),part)
  assert.doesNotMatch(body,/<example>/)
  get('next').onclick()
  assert.equal(get('verdict').textContent,'Review v0.23.2')
  get('next').onclick()
  assert.match(get('body').innerHTML,/Approve repair/)
  get('again').onclick()
  assert.equal(requests.length,1)
  assert.equal(get('luna').hidden,true)
})

test('cached runs identify their origin and do not simulate new progress',async()=>{
  const {get,requests}=screen(stream({cached:true}))
  await get('start').onclick()
  assert.match(get('origin').textContent,/Saved Rudy run.*No new call/)
  get('trace').onclick()
  assert.match(get('body').innerHTML,/no new model call/)
  assert.equal(requests.length,1)
})

test('a hold omits the repair, the approval control and the third comparison column',async()=>{
  const {get}=screen(stream({hold:true}))
  await get('start').onclick()
  assert.match(get('action').textContent,/Uncertain risk · Hold for review/)
  assert.equal(get('.pick').children[2].hidden,true)
  get('compare').onclick()
  assert.doesNotMatch(get('body').innerHTML,/v0\.23\.2/)
  assert.match(get('body').innerHTML,/stopped before testing/)
  get('next').onclick()
  assert.match(get('body').innerHTML,/data-choice="Hold"/)
  assert.doesNotMatch(get('body').innerHTML,/Approve/)
})

test('throttled or unverified runs offer the quick check without an automatic retry',async()=>{
  for(const response of [new Response(null,{status:429,headers:{'Retry-After':120}}),stream({verified:false})]){
    const {get,requests}=screen(response)
    await get('start').onclick()
    assert.equal(requests.length,1)
    assert.match(get('failure').textContent,response.status===429?/2 min/:/could not verify/)
    assert.equal(get('fast').disabled,false)
    assert.equal(get('findings').hidden,true)
  }
})

test('quick checks and local sessions keep the file-only route',async()=>{
  for(const [host,button] of [['localhost','start'],['demo.sprites.app','fast']]){
    const {get,requests}=screen(stream({quick:true}),host)
    await get(button).onclick()
    assert.deepEqual(requests.map(r=>r.url),['/check'])
    assert.equal(get('luna').hidden,true)
    assert.match(get('host').textContent,/Quick check/)
    get('trace').onclick()
    assert.match(get('body').innerHTML,/no connectors or model calls/)
  }
})
