import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { digest, variants, names, loadJSON, saveJSON, makeRunId } from './state.mjs'
import { Sprites } from './sprites.mjs'
import { SimulatedSprites } from './simulator.mjs'

const steps=[
  ['seed','Template saved'],
  ['seed','A matches checkpoint'],
  ['a','A retains task change'],
  ['seed','B starts without A’s edit'],
  ['b','B retains layout change'],
  ['a','A remains independent'],
  ['seed','Template remains unchanged'],
]

function verify(actual,expected,step) {
  if (!isDeepStrictEqual(actual,expected)) throw new Error('Verification failed at '+step)
}

// The only write payloads are the three fixed variants. No imports from the review dataset.
export async function rehearse(client,run) {
  const [seed,a,b]=names(run)
  const state=variants()
  const checks=[]
  async function expect(name) {
    const [part,step]=steps[checks.length]
    const target=state[part]
    const value=await client.read(name)
    verify(value,target,step)
    checks.push({step,hash:digest(value)})
  }
  await client.create(seed)
  await client.write(seed,state.seed)
  await expect(seed)
  await client.checkpoint(seed,'v1')
  await client.fork(seed,'v1',a)
  await expect(a)
  await client.write(a,state.a)
  await expect(a)
  await client.fork(seed,'v1',b)
  await expect(b)
  await client.write(b,state.b)
  await expect(b)
  await expect(a)
  await expect(seed)
  return checks
}

// For disposable runs with an explicitly supplied client transport. The dashboard
// uses runLocal instead, retaining the simulated state for later verification.
export async function disposableSmoke({fetch,organization},run=makeRunId()) {
  const client=new Sprites({fetch,organization})
  let checks
  try {
    checks=await rehearse(client,run)
  } finally {
    await client.cleanup()
  }
  return {run,checks}
}

export async function runLocal(root) {
  const run=makeRunId()
  const folder=join(root,run)
  const transport=new SimulatedSprites(folder,run)
  const client=new Sprites({fetch:transport.fetch,organization:transport.organization})
  const checks=await rehearse(client,run)
  const receipt={run,checks,createdAt:new Date().toISOString(),mode:'local',apiCalls:transport.trace}
  await saveJSON(folder,'receipt',receipt)
  const result=await readLocal(root,run)
  await saveJSON(root,'latest',{run})
  return result
}

export async function readLocal(root,id) {
  if (!id) {
    try { id=(await loadJSON(root,'latest')).run }
    catch (e) { if (e.code==='ENOENT') return null; throw e }
  }
  const [seed,a,b]=names(id)
  const folder=join(root,id)
  const disk=await new SimulatedSprites(folder,id).load()
  const receipt=await loadJSON(folder,'receipt')
  verify(receipt.run,id,'receipt identity')
  verify(receipt.mode,'local','provenance')
  const state={seed:disk.sprites[seed]?.state,a:disk.sprites[a]?.state,b:disk.sprites[b]?.state}
  verify(disk.checkpoints[seed]?.meta.id,'v1','checkpoint ID')
  verify(disk.checkpoints[seed]?.state,variants().seed,'checkpoint persistence')
  verify(state,variants(),'branch persistence')
  verify(receipt.checks,steps.map(([part,step])=>({step,hash:digest(state[part])})),'recorded steps')
  for(const name of [seed,a,b]) {
    verify(disk.sprites[name].meta.name,name,'stored name')
    verify(disk.sprites[name].policy,{rules:[{domain:'*',action:'deny'}]},'stored egress policy')
  }
  return {...receipt,state,checkpoint:'v1',verifiedAt:new Date().toISOString(),
    hashes:Object.fromEntries(Object.entries(state).map(([k,v])=>[k,digest(v)]))}
}
