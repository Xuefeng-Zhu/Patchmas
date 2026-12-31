import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { saveJSON, loadJSON } from './state.mjs'
import { investigate } from './rudy.mjs'
import { checkFlight } from './flight.mjs'
import { checkCopy, checkPartners, copyToBox } from './partners.mjs'
import { checkRetrieval } from './pinecone.mjs'

async function evidence(flight,pinecone) {
  const raw = await readFile(new URL('../data/recorded.json', import.meta.url))
  return flight ? checkFlight(raw,flight,pinecone) : investigate(raw)
}

export async function startRun(root,flight=null,linked=null) {
  const folder = join(root, 'rudy')
  const run = { runId: linked?.id??randomUUID(), createdAt: linked?.createdAt??new Date().toISOString(),
    ...await evidence(flight,linked?.pinecone), decision: null }
  if (linked) {
    if (!run.fly || !linked.pinecone) throw Error('Missing Fly case evidence.')
    run.partners={pinecone:checkRetrieval(run.attempts[1],linked.pinecone)}
    run.partners.box=await copyToBox(root,run,'report',linked.request)
    checkPartners(run,run.partners)
  }
  await saveJSON(folder, run.runId, run)
  await saveJSON(folder, 'latest', { runId: run.runId })
  return run
}

function decisionFor(run, choice, at) {
  if (choice === 'approve' && !run.recommendation) return null
  if (!['approve', 'hold'].includes(choice)) return null
  return { choice, at, runId: run.runId, target: run.recommendation, applied: false }
}

// Bind the displayed evidence and the human decision to this exact run. The
// browser supplies neither a version nor a verdict about the test results.
export async function latestRun(root,fly=false) {
  const folder = join(root, 'rudy')
  let pointer
  try {
    pointer = await loadJSON(folder, 'latest')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  const { runId } = pointer
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(runId)) throw Error('Invalid run ID')
  const run = await loadJSON(folder, runId)
  const { createdAt, decision } = run
  if (Boolean(run.fly)!==fly) throw Error('Receipt does not match this deployment')
  const expected = { runId, createdAt, ...await evidence(fly?run:null), decision: null }
  if (fly && run.partners) expected.partners=checkPartners(expected,run.partners)
  if (decision) {
    expected.decision = decisionFor(expected, decision.choice, decision.at)
    if (!Number.isFinite(Date.parse(decision.at))) throw Error('Invalid decision time')
    if (expected.partners?.box) {
      if (run.decisionBoxPending===true) expected.decisionBoxPending=true
      else if (run.decisionArchive) expected.decisionArchive=checkCopy(expected,'decision',run.decisionArchive)
    }
  }
  if (!Number.isFinite(Date.parse(createdAt)) || !isDeepStrictEqual(run, expected)) throw Error('Run needs review')
  if (fly && !run.partners) {
    try {
      const box=await loadJSON(join(root,'box'),'report-'+runId)
      run.partners=checkPartners(run,{box})
    } catch (error) { if (error.code!=='ENOENT') throw error }
  }
  return run
}

export async function decideRun(root, runId, choice,fly=false,archive=false,request) {
  const run = await latestRun(root,fly)
  if (!run || run.runId !== runId || run.decision) return null
  const decision = decisionFor(run, choice, new Date().toISOString())
  if (!decision) return null
  const reviewed = { ...run, decision }
  const copy=fly && archive===true && !!run.partners?.box
  if (copy) reviewed.decisionBoxPending=true
  const persist=()=>saveJSON(join(root, 'rudy'), runId, reviewed)
  await persist()
  if (copy) {
    // A failed upload must never lose or repeat a human decision.
    try { reviewed.decisionArchive=await copyToBox(root,reviewed,'decision',request) }
    catch { return reviewed }
    delete reviewed.decisionBoxPending
    await persist()
  }
  return reviewed
}
