// Private controller entry point. Executed on patchmas-rudy, never on the worker.
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { upstream } from './lib/upstream.mjs'
import { advance, flightEvidence, sourceHash } from './lib/flight.mjs'
import { saveJSON, loadJSON } from './lib/state.mjs'
import { latestRun, startRun } from './lib/rudy-store.mjs'
import { copyToBox } from './lib/partners.mjs'
import { createIndex, prepareCatalog, retrieve, checkRetrieval } from './lib/pinecone.mjs'
import { model, planOnce } from './lib/planner.mjs'

const raw=await readFile(new URL('./data/recorded.json',import.meta.url))
const root='.state'
const command=process.argv[2]
const name='current-flight'

async function dispatch() {
  if (command==='create-starter-index') return createIndex()
  if (command==='archive') {
    // Attach a detached receipt to an existing flight without changing its
    // stored evidence, recommendation or any concurrent human decision.
    const run=await latestRun(root,true)
    assert.equal(run?.runId,process.argv[3])
    if (run.partners?.box) return run.partners.box
    const box=await copyToBox(root,run,'report')
    await saveJSON(root+'/box','report-'+run.runId,box)
    return box
  }
  if (command==='catalog') {
    const catalog=await prepareCatalog()
    await saveJSON(root,'pinecone-catalog',catalog)
    return catalog
  }
  if (command==='begin' || command==='begin-openai') {
    const mode=command==='begin-openai'?{planning:true,planningModel:model}:{}
    await loadJSON(root,'pinecone-catalog')
    const fixed=JSON.parse(raw).releases.find(item=>item.role==='fixed')
    const connector=await upstream(fixed.commit)
    const state={id:randomUUID(),source:sourceHash(raw),connector,replies:[],...mode}
    const {next}=advance(raw,connector,[])
    await saveJSON(root,name,state)
    return {id:state.id,connector,next,count:0,...mode}
  }
  const state=await loadJSON(root,name)
  assert.equal(state.source,sourceHash(raw))
  assert.ok(!state.closed)
  if (state.planning) assert.equal(state.planningModel,model,'Start a new rehearsal after changing models.')
  const planning=()=>state.planning?{planner:state.planner,pinecone:state.pinecone}:null
  const {next}=advance(raw,state.connector,state.replies,candidate=>checkRetrieval(candidate,state.pinecone),planning())
  if (command==='current') return {id:state.id,connector:state.connector,next,count:state.replies.length,
    ...(state.planning?{planning:true,planningModel:state.planningModel}:{})}
  let message=''
  for await (const part of process.stdin) {
    message+=part
    assert.ok(message.length<=32768)
  }
  const input=JSON.parse(message)
  assert.equal(input.id,state.id)
  if (command==='observe') {
    assert.ok(next && input.reply.role===next.role && input.reply.variant===next.variant)
    state.replies.push(input.reply)
    let candidate
    let result=advance(raw,state.connector,state.replies,attempt=>{ candidate=attempt },
      state.planner?planning():null)
    // Don't send the next task to the relay until the retrieved case matches
    // the current candidate's verified worker probe and recorded failures.
    if (candidate) {
      state.pinecone=await retrieve(candidate)
      if (state.planning) {
        state.planner=await planOnce(root,state.id,candidate,state.pinecone)
        result=advance(raw,state.connector,state.replies,undefined,planning())
      }
    }
    await saveJSON(root,name,state)
    return {next:result.next??null,complete:!!result.analysis,count:state.replies.length,
      retrieval:candidate?state.pinecone:null,...(candidate && state.planning?{planner:state.planner}:{})}
  }
  if (command==='finish') {
    const report=flightEvidence(raw,state.connector,state.replies,input.cleanup,planning())
    state.createdAt??=new Date().toISOString()
    state.cleanup??=input.cleanup
    assert.deepEqual(state.cleanup,input.cleanup)
    await saveJSON(root,name,state)
    const run=await startRun(root,report,{id:state.id,createdAt:state.createdAt,pinecone:state.pinecone})
    state.closed=run.runId
    await saveJSON(root,name,state)
    return run
  }
  throw Error('Unknown flight action')
}
try {
  console.log(JSON.stringify(await dispatch()))
} catch(error) {
  console.error('Rudy stopped:', String(error.message).split('\n')[0].slice(0,150))
  process.exitCode=1
}
