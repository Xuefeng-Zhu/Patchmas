import { strict as assert } from 'node:assert'
import { setTimeout as wait } from 'node:timers/promises'
import { caseVectors, queryVector, selectCase } from './case-library.mjs'
import { gateway } from './gateway.mjs'
import { digest } from './state.mjs'

const index='patchmas-cases'
const dimension=8
const vectors=caseVectors(dimension)
const namespace='patchmas-regressions-'+digest(vectors).slice(0,16)
const endpoint='/indexes/'+index
const headers={'X-Pinecone-Api-Version':'2025-10','Content-Type':'application/json'}

async function api(request,path,body,success=200) {
  const response=await request(path,body?{method:'POST',headers,body:JSON.stringify(body)}:{method:'GET',headers})
  if (response.status!==success) throw Error('Pinecone '+path+' returned HTTP '+response.status)
  try { return await response.json() }
  catch { throw Error('Invalid Pinecone response.') }
}

const spec={serverless:{cloud:'aws',region:'us-east-1'}}
async function inventory(request) {
  const {indexes}=await api(request,'/indexes')
  if (!Array.isArray(indexes)) throw Error('Invalid Pinecone index list.')
  return indexes
}

// Separate, explicit owner operation. Never auto-provision on a missing
// index, deployment, browser request or rehearsal. No hosted inference.
export async function createIndex(request=gateway('pinecone'),delay=wait) {
  const before=await inventory(request)
  if (before.length>=5 || before.some(i=>i.name===index)) throw Error('No new Starter slot or name already in use.')
  const created=await api(request,'/indexes',{name:index,dimension,vector_type:'dense',metric:'cosine',spec},201)
  if (created.name!==index) throw Error('Unexpected Pinecone create result.')
  for (let i=0;i<15;i++) {
    await delay(2000)
    const after=await inventory(request)
    const target=after.find(item=>item.name===index)
    if (!target?.status?.ready) continue
    checkIndex(target)
    assert.deepEqual(after.filter(item=>item.name!==index).map(item=>item.name).sort(),before.map(item=>item.name).sort())
    return {name:index,dimension,metric:'cosine',ready:true,otherIndexes:before.length,checkedAt:new Date().toISOString()}
  }
  throw Error('Index created but not ready. Check inventory before using it.')
}

function checkIndex(target) {
  if (!(target?.status?.ready===true && target.dimension===dimension && target.metric==='cosine' &&
      target.spec?.serverless?.region==='us-east-1' && target.spec.serverless.cloud==='aws' &&
      target.vector_type==='dense')) throw Error('Dedicated Pinecone index unavailable or incompatible.')
}

// Owner-only initialization. Normal rehearsals only query the versioned catalog.
export async function prepareCatalog(request=gateway('pinecone')) {
  checkIndex((await inventory(request)).find(i=>i.name===index))
  const result=await api(request,endpoint+'/vectors/upsert',{namespace,vectors})
  if (result.upsertedCount!==vectors.length) throw Error('Incomplete Pinecone case catalog.')
  return {caseCount:vectors.length,dimension,catalogSha256:digest(vectors)}
}

export function checkRetrieval(candidate,receipt) {
  const {checkedAt,match}=receipt
  const entry=vectors.find(v=>v.id===match.id)
  assert.ok(entry && Number.isFinite(Date.parse(checkedAt)))
  const verified=selectCase(candidate,dimension,[{id:entry.id,metadata:entry.metadata,score:match.score}])
  assert.ok(verified && verified.action==='verify-recorded-repair','Case does not justify a repair test.')
  assert.deepEqual(receipt,{provider:'pinecone',caseCount:vectors.length,dimension,
    catalogSha256:digest(vectors),match:verified,checkedAt})
  return receipt
}

export async function retrieve(candidate,request=gateway('pinecone'),delay=wait) {
  const body={namespace,vector:queryVector(candidate,dimension),topK:vectors.length,
    includeMetadata:true,includeValues:false}
  for(let attempt=0;attempt<4;attempt++) {
    const result=await api(request,endpoint+'/query',body)
    if (result.namespace!==namespace || !Array.isArray(result.matches)) throw Error('Unexpected Pinecone response.')
    // Only an empty successful read during initial indexing may be repeated.
    if (!result.matches.length && attempt<3) { await delay(1000); continue }
    const match=selectCase(candidate,dimension,result.matches)
    if (!match || result.matches.length!==vectors.length) throw Error('No verified Pinecone repair case. Hold.')
    return checkRetrieval(candidate,{provider:'pinecone',caseCount:vectors.length,dimension,
      catalogSha256:digest(vectors),match,checkedAt:new Date().toISOString()})
  }
}
