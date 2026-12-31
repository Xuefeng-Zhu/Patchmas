import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { saveJSON, loadJSON } from './state.mjs'
import { investigate } from './rudy.mjs'
import { checkFlight } from './flight.mjs'

async function evidence(flight) {
  const raw = await readFile(new URL('../data/recorded.json', import.meta.url))
  return flight ? checkFlight(raw,flight) : investigate(raw)
}

export async function startRun(root,flight=null) {
  const folder = join(root, 'rudy')
  const run = { runId: randomUUID(), createdAt: new Date().toISOString(), ...await evidence(flight), decision: null }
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
  if (decision) {
    expected.decision = decisionFor(expected, decision.choice, decision.at)
    if (!Number.isFinite(Date.parse(decision.at))) throw Error('Invalid decision time')
  }
  if (!Number.isFinite(Date.parse(createdAt)) || !isDeepStrictEqual(run, expected)) throw Error('Run needs review')
  return run
}

export async function decideRun(root, runId, choice,fly=false) {
  const run = await latestRun(root,fly)
  if (!run || run.runId !== runId || run.decision) return null
  const decision = decisionFor(run, choice, new Date().toISOString())
  if (!decision) return null
  const reviewed = { ...run, decision }
  await saveJSON(join(root, 'rudy'), runId, reviewed)
  return reviewed
}
