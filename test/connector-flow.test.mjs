import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { advance } from '../lib/flight.mjs'
import { gateway } from '../lib/gateway.mjs'
import { caseVectors } from '../lib/case-library.mjs'
import { createIndex, prepareCatalog, retrieve, checkRetrieval } from '../lib/pinecone.mjs'
import flight from '../data/fly-p2.shared.json' with {type:'json'}

const list=()=>['github','pinecone','box'].map(provider=>({
  provider,gateway_base_url:'http://sprite.internal/v1/gateway/'+provider+'/fake-id'
}))
const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
const replies=flight.fly.attempts.map((step,i)=>({...step,probe:flight.attempts[i].probe}))
const candidate=flight.attempts[1]

test('only the fixed routes for the controller are usable',async()=>{
  const calls=[]
  const send=(...args)=>calls.push(args)
  const box=gateway('box',{list,send})
  const path='/2.0/files/341?fields=id,name,sha1,size,parent'
  await box(path)
  assert.equal(calls[0][0],list()[2].gateway_base_url+path)
  assert.equal(calls[0][1].redirect,'error')
  for (const target of [path+'/extra',path+'#', '/2.0/folders/0','//elsewhere','https://example.com']){
    await assert.rejects(box(target))
  }
  await assert.rejects(box(path,{headers:{Authorization:'unavailable'}}))
  await assert.rejects(box(path,{method:'DELETE'}))
  assert.throws(()=>gateway('box',{list:()=>list().slice(0,2),send}))
  assert.throws(()=>gateway('pinecone',{list:()=>list().map(c=>({...c,gateway_base_url:list()[2].gateway_base_url})),send}))
  assert.equal(calls.length,1)
})

const index={name:'patchmas-cases',metric:'cosine',dimension:8,vector_type:'dense',
  spec:{serverless:{cloud:'aws',region:'us-east-1'}},status:{ready:true}}
const response=body=>Response.json(body)
test('explicit setup creates only a new dedicated Starter index and waits for readiness',async()=>{
  const items=[{name:'other'}]
  let creates=0
  const request=gateway('pinecone',{list,send:async(url,{method,body})=>{
    assert.equal(url,list()[1].gateway_base_url+'/indexes')
    if(method==='GET')return response({indexes:items})
    creates++
    const {status,...expected}=index
    assert.deepEqual(JSON.parse(body),expected)
    items.push(index)
    return Response.json(index,{status:201})
  }})
  assert.equal((await createIndex(request,async()=>{})).ready,true)
  await assert.rejects(createIndex(request),/slot/)
  items.splice(0,items.length,...Array(5).fill({name:'other'}))
  await assert.rejects(createIndex(request),/slot/)
  assert.equal(creates,1)
})
function simulate({vector,namespace}) {
  const matches=caseVectors(index.dimension).map(({id,values,metadata})=>({
    id,metadata,score:values.reduce((s,x,i)=>s+vector[i]*x,0)
  })).sort((a,b)=>b.score-a.score)
  return {namespace,matches}
}
test('catalog and verified candidate share a Patchmas namespace. Only the candidate triggers retrieval',async()=>{
  const calls=[]
  let namespace
  const request=gateway('pinecone',{list,send:async(url,{method,body,headers})=>{
    const path=url.slice(list()[1].gateway_base_url.length)
    calls.push([method,path])
    assert.equal(headers['X-Pinecone-Api-Version'],'2025-10')
    if(path==='/indexes')return response({indexes:[index]})
    const payload=JSON.parse(body)
    if(path.endsWith('/upsert')) {
      assert.deepEqual(payload.vectors,caseVectors(index.dimension))
      namespace=payload.namespace
      assert.match(namespace,/^patchmas-regressions-[a-f0-9]+$/)
      return response({upsertedCount:4})
    }
    assert.equal(payload.namespace,namespace)
    assert.deepEqual(Object.keys(payload).sort(),['includeMetadata','includeValues','namespace','topK','vector'])
    assert.equal(payload.vector.length,index.dimension)
    if(calls.length===3)return response({namespace,matches:[]})
    return response(simulate(payload))
  }})
  const catalog=await prepareCatalog(request)
  let observed
  for(let count=0;count<=3;count++) {
    const next=advance(raw,flight.fly.connector,replies.slice(0,count),value=>{
      assert.equal(count,2)
      observed=value
    }).next
    if(count===2)assert.equal(next.role,'fixed')
  }
  assert.deepEqual(observed,candidate)
  const proof=await retrieve(observed,request,async()=>{})
  assert.equal(proof.catalogSha256,catalog.catalogSha256)
  assert.equal(proof.match.score,1)
  assert.equal(proof.match.id,'recorded-profile-refusal')
  assert.equal(proof.match.action,'verify-recorded-repair')
  assert.deepEqual(calls,[['GET','/indexes'],['POST','/indexes/'+index.name+'/vectors/upsert'],
    ['POST','/indexes/'+index.name+'/query'],['POST','/indexes/'+index.name+'/query']])
  assert.throws(()=>checkRetrieval(observed,{...proof,caseCount:3}))
  assert.throws(()=>checkRetrieval(observed,{...proof,match:{...proof.match,score:0.5}}))
})

test('stop on a changed index, partial results, another namespace, or a provider refusal',async()=>{
  for(const changed of [{dimension:16},{name:'other'},{metric:'dotproduct'},{status:{ready:false}}]) {
    let calls=0
    await assert.rejects(prepareCatalog(async()=>{calls++;return response({indexes:[{...index,...changed}]})}),/incompatible/)
    assert.equal(calls,1)
  }
  for(const scenario of ['partial','namespace','provider','metadata']){
    let calls=0
    const request=async(path,{body})=>{
      calls++
      if(scenario==='provider')return new Response('sensitive details',{status:403})
      const result=simulate(JSON.parse(body))
      if(scenario==='partial')result.matches.pop()
      if(scenario==='namespace')result.namespace='another'
      if(scenario==='metadata')result.matches[0].metadata.action='approve'
      return response(result)
    }
    await assert.rejects(retrieve(candidate,request),/Pinecone/)
    assert.equal(calls,1)
  }
})
