// Private controller entry point. Executed on patchmas-rudy, never on the worker.
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { upstream } from './lib/upstream.mjs'
import { advance, flightEvidence, sourceHash } from './lib/flight.mjs'
import { saveJSON, loadJSON } from './lib/state.mjs'
import { startRun } from './lib/rudy-store.mjs'

const raw=await readFile(new URL('./data/recorded.json',import.meta.url))
const root='.state'
const command=process.argv[2]
const name='current-flight'

async function dispatch() {
  if (command==='begin') {
    const fixed=JSON.parse(raw).releases.find(item=>item.role==='fixed')
    const connector=await upstream(fixed.commit)
    const state={id:randomUUID(),source:sourceHash(raw),connector,replies:[]}
    const {next}=advance(raw,connector,[])
    await saveJSON(root,name,state)
    return {id:state.id,connector,next}
  }
  const state=await loadJSON(root,name)
  assert.equal(state.source,sourceHash(raw))
  assert.ok(!state.closed)
  const {next}=advance(raw,state.connector,state.replies)
  if (command==='current') return {id:state.id,connector:state.connector,next,count:state.replies.length}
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
    const result=advance(raw,state.connector,state.replies)
    await saveJSON(root,name,state)
    return {next:result.next??null,complete:!!result.analysis,count:state.replies.length}
  }
  if (command==='finish') {
    const report=flightEvidence(raw,state.connector,state.replies,input.cleanup)
    const run=await startRun(root,report)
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
