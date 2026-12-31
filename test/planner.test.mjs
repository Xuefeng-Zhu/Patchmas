import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID, createHash } from 'node:crypto'
import test from 'node:test'
import { gateway } from '../lib/gateway.mjs'
import { choosePlan, planOnce, model, checkPlan } from '../lib/planner.mjs'
import { advance, checkFlight, flightEvidence } from '../lib/flight.mjs'
import { startRun, latestRun, decideRun } from '../lib/rudy-store.mjs'
import { documentFor } from '../lib/partners.mjs'
import { saveJSON } from '../lib/state.mjs'
import f from '../data/fly-p3.shared.json' with {type:'json'}

const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
const candidate=f.attempts[1], retrieval=f.partners.pinecone
const replies=f.fly.attempts.map((row,i)=>({...row,probe:f.attempts[i].probe}))
const links=['box','github','pinecone','openai'].map(provider=>({
  provider,gateway_base_url:'http://sprite.internal/v1/gateway/'+provider+'/fixture'
}))
const choice={outcome:'high_test_repair',summary:'A missing draft rule blocked the task. Check the matched repair.'}
const completed=(data=choice)=>({model,status:'completed',usage:{input_tokens:521,output_tokens:44},
  output:[{type:'message',status:'completed',role:'assistant',content:[{type:'output_text',text:JSON.stringify(data)}]}]})
async function folder(t) {
  const root=await mkdtemp(join(tmpdir(),'rudy-plan-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  return root
}

test('the planner has one private route with a bounded projection and no auth header',async()=>{
  let count=0
  const send=async(url,{method,body,headers,redirect})=>{
    count++
    assert.equal(url,links[3].gateway_base_url+'/v1/responses')
    assert.equal(method,'POST')
    assert.equal(redirect,'error')
    assert.deepEqual(headers,{'Content-Type':'application/json'})
    const json=JSON.parse(body)
    assert.equal(json.store,false)
    assert.equal(json.model,'gpt-6-luna')
    assert.equal(json.reasoning.effort,'none')
    assert.equal(json.text.format.strict,true)
    const {outcome,summary}=json.text.format.schema.properties
    assert.deepEqual(outcome.enum,['high_test_repair','high_hold_for_review','uncertain_hold_for_review'])
    assert.equal(summary.maxLength,300)
    assert.equal(summary.minLength,12)
    assert.ok(new RegExp(summary.pattern).test(choice.summary))
    assert.equal(json.tools,undefined)
    assert.equal(json.max_output_tokens,320)
    assert.ok(Buffer.byteLength(body)<2400)
    for(const value of [candidate.recall,candidate.probe.before.task.subject,f.source.rule,
      candidate.commit,f.runId,'gateway_base_url','private contents','@']) assert.ok(!body.includes(value))
    return Response.json(completed())
  }
  const request=gateway('openai',{list:()=>links,send})
  const plan=await choosePlan({...candidate,notes:'private contents'},retrieval,request)
  assert.deepEqual(checkPlan(candidate,retrieval,plan),plan)
  assert.equal(plan.model,'gpt-6-luna')
  assert.throws(()=>checkPlan(candidate,retrieval,{...plan,model:'gpt-5.4-mini-2026-03-17'}))
  assert.throws(()=>checkPlan(candidate,retrieval,{...plan,model:'unrecognized'}))
  assert.equal(plan.action,'test_repair')
  assert.deepEqual(plan.usage,{inputTokens:521,outputTokens:44})
  assert.equal(count,1)
  for (const list of [links.slice(0,3),[...links,links[3]],[...links.slice(0,3),{...links[3],gateway_base_url:'https://api.openai.com'}]])
    assert.throws(()=>gateway('openai',{list:()=>list,send}))
  for(const [path,params] of [['/v1/responses',{}],['/v1/chat/completions',{method:'POST'}],
    ['/v1/responses',{method:'POST',headers:{Authorization:'none'}}]])
    await assert.rejects(request(path,params))
  await assert.rejects(choosePlan(candidate,{...retrieval,caseCount:99},request))
  assert.equal(count,1)
})

test('a dated Luna response stays bound to the requested ID and its receipt',async()=>{
  const resolvedModel='gpt-6-luna-2026-12-01' // synthetic response only
  const plan=await choosePlan(candidate,retrieval,async()=>Response.json({...completed(),model:resolvedModel}))
  assert.equal(plan.resolvedModel,resolvedModel)
  assert.equal(plan.model,'gpt-6-luna')
  assert.deepEqual(checkPlan(candidate,retrieval,plan),plan)
  assert.throws(()=>checkPlan(candidate,retrieval,{...plan,resolvedModel:'gpt-6-luna-2026-12-02'}))
  for (const value of ['gpt-6-luna-2026-02-31','gpt-6-luna-other','gpt-6-luna-2026-12-01-other']){
    await assert.rejects(choosePlan(candidate,retrieval,async()=>Response.json({...completed(),model:value})),/model mismatch/)
  }
})

test('a reserved call stays spent after a timeout, even across duplicate observations',async t=>{
  const root=await folder(t), id=randomUUID()
  let calls=0
  const attempt=()=>planOnce(root,id,candidate,retrieval,async()=>{calls++;throw Error('private provider details')})
  const outcomes=await Promise.allSettled([attempt(),attempt()])
  assert.ok(outcomes.every(x=>x.status==='rejected' && !String(x.reason).includes('private provider details')))
  await assert.rejects(attempt(),{code:'EEXIST'})
  assert.equal(calls,1)
})

test('refusals, incomplete data, uncertain experiments and arbitrary actions stop planning',async()=>{
  for(const response of [new Response('private provider details',{status:429}), ...[
    {...completed(),model:'gpt-5.4-mini-2026-03-17'}, {...completed(),model:'another-model'}, {...completed(),status:'incomplete'},
    {...completed(),output:[{type:'message',status:'completed',role:'assistant',content:[{type:'refusal'}]}]},
    {...completed(),usage:null},completed({...choice,outcome:'uncertain_test_repair'}),completed({...choice,outcome:'approve'}),
    completed({...choice,command:'arbitrary'}),completed({...choice,summary:'<private provider details>'})
  ].map(v=>Response.json(v))]){
    let count=0
    await assert.rejects(choosePlan(candidate,retrieval,async()=>{count++;return response}),/^Error: OpenAI planning stopped/)
    assert.equal(count,1)
  }
})

test('Luna validates every allowed outcome without changing its action or leaking an invalid summary',async()=>{
  for(const [outcome,risk,action] of [
    ['high_test_repair','high','test_repair'],
    ['high_hold_for_review','high','hold_for_review'],
    ['uncertain_hold_for_review','uncertain','hold_for_review']
  ]){
    const plan=await choosePlan(candidate,retrieval,async()=>Response.json(completed({...choice,outcome})))
    assert.equal(plan.risk,risk)
    assert.equal(plan.action,action)
    assert.deepEqual(checkPlan(candidate,retrieval,plan),plan)
  }
  for(const summary of ['short','a'.repeat(301),'Invalid\nsummary here','An HTML <tag> here','https://example.test']){
    await assert.rejects(choosePlan(candidate,retrieval,async()=>Response.json(completed({...choice,summary}))),
      /summary validation/)
  }
})

test('planning errors retain only safe diagnostics, never the raw provider message or payload',async()=>{
  const privateValue='private provider details'
  for (const [response,stage] of [
    [Response.json({error:{code:'model_not_found',param:'model',message:privateValue}},{status:404}),'HTTP 404 model_not_found model'],
    [Response.json({error:{code:privateValue,param:privateValue}},{status:403}),'HTTP 403'],
    [new Response(privateValue,{status:502}),'HTTP 502'],
    [Response.json({...completed(),model:privateValue}),'model mismatch'],
    [Response.json({...completed(),status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}),'output token limit'],
    [Response.json({...completed(),output:[{content:[{type:'refusal',refusal:privateValue}]}]}),'refusal']
  ]) {
    await assert.rejects(choosePlan(candidate,retrieval,async()=>response),error=>{
      assert.ok(error.message.includes('('+stage+')'))
      assert.equal(error.message.includes(privateValue),false)
      assert.equal(error.message.includes('521 in, 44 out'),response.ok)
      return true
    })
  }
})

for(const action of ['test_repair','hold_for_review']){
  test('replay, Box and human review respect the single recorded choice '+action,async t=>{
    const hold=action==='hold_for_review'
    const root=await folder(t)
    const planner=await planOnce(root,randomUUID(),candidate,retrieval,async()=>Response.json(completed(
      hold?{outcome:'uncertain_hold_for_review',summary:'The evidence is too limited. Ask a reviewer.'}:choice)))
    const planning={planner,pinecone:retrieval}
    const observed=advance(raw,f.fly.connector,replies.slice(0,2),undefined,planning)
    if(hold) {
      assert.equal(observed.analysis.recommendation,null)
      assert.equal(observed.next,undefined)
      assert.throws(()=>advance(raw,f.fly.connector,replies,undefined,planning))
    } else assert.deepEqual(observed.next,{role:'fixed',variant:'both'})
    const flight=flightEvidence(raw,f.fly.connector,replies.slice(0,hold?2:3),
      {...f.fly.cleanup,restores:hold?3:4},planning)
    let meta
    const run=await startRun(root,flight,{id:randomUUID(),pinecone:retrieval,request:async(path,{body})=>{
      if(path==='/2.0/folders')return Response.json({id:'1',name:'Patchmas Rehearsals'},{status:201})
      if(path==='/upload/files/content'){
        const file=body.get('file')
        meta={name:file.name,id:'2',parent:{id:'1'},size:file.size,
          sha1:createHash('sha1').update(await file.text()).digest('hex')}
        return Response.json({entries:[meta]},{status:201})
      }
      return Response.json(meta)
    }})
    assert.equal(run.modelCalls,1)
    assert.equal(run.applied,false)
    assert.equal(run.decision,null)
    assert.equal(run.attempts.length,hold?2:3)
    assert.deepEqual(checkFlight(raw,run),flight)
    assert.deepEqual(await latestRun(root,true),run)
    const doc=documentFor(run,'report')
    assert.equal(doc.planning.action,action)
    assert.equal(doc.modelCalls,1)
    assert.ok(!JSON.stringify(doc).includes(planner.summary))
    if(hold)assert.equal(await decideRun(root,run.runId,'approve',true),null)
    const reviewed=await decideRun(root,run.runId,hold?'hold':'approve',true)
    assert.equal(reviewed.applied,false)
    assert.equal(reviewed.decision.target?.role,hold?undefined:'fixed')
    await saveJSON(join(root,'rudy'),run.runId,{...run,planner:{...planner,summary:'A changed summary.'}})
    await assert.rejects(latestRun(root,true))
  })
}
