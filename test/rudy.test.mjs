import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { currentReport } from '../lib/report.mjs'
import { saveJSON } from '../lib/state.mjs'
import { investigate } from '../lib/rudy.mjs'
import { startRun, latestRun, decideRun } from '../lib/rudy-store.mjs'
import { handoffPanel } from '../public/rudy.js'

const raw = await readFile(new URL('../data/recorded.json', import.meta.url))
function scenario(change) {
  const record = JSON.parse(raw)
  change(...record.releases, record)
  return investigate(JSON.stringify(record))
}

test('Rudy traces the refusal, checks the pinned repair and stops for human review', async () => {
  const run = investigate(raw)
  const { report } = await currentReport()
  assert.deepEqual(run, investigate(raw))
  assert.equal(run.source.sha256, report.sourceSha256)
  assert.deepEqual(run.steps.map(s => s.role), ['baseline','candidate','select','fixed','review'])
  const [control, candidate, repair] = run.attempts
  assert.equal(control.checks.find(c => c.id === 'profile').status, 'warning')
  assert.deepEqual(candidate.failed, ['write','profile','rule'])
  assert.deepEqual(candidate.regressions, ['write','rule'])
  assert.deepEqual(repair.failed, [])
  assert.equal(candidate.probe.passed, false)
  assert.deepEqual(candidate.probe.repeat, control.probe.before)
  assert.deepEqual(repair.probe, control.probe)
  assert.deepEqual(run.recommendation, { role:'fixed', tag:'v0.23.2', commit:report.fixed.commit })
  assert.equal(run.applied, false)
  assert.equal(run.externalSends, 0)
  assert.equal(run.modelCalls, 0)
})

test('a passing candidate ends the search without running the repair task, ignoring labels', () => {
  const run = scenario((b, c, f) => {
    Object.assign(c, { providerOwner:f.providerOwner, callbackHome:f.callbackHome, refusal:null,
      sessionEndWrites:1, ruleRecalled:true, recall:f.recall, verdict:'FAIL' })
  })
  assert.equal(run.recommendation.role, 'candidate')
  assert.deepEqual(run.attempts.map(a => a.role), ['baseline','candidate'])
  assert.deepEqual(run.steps.map(s => s.role), ['baseline','candidate','review'])
})

test('incomplete, contradictory or unrelated observations cannot select the known repair', () => {
  for (const [change, expected] of [
    [b => b.archivePreserved = false, 1],
    [b => b.recall += '\nExtra rule', 1],
    [(b,c) => c.commit = 'not pinned', 2],
    [(b,c) => c.ruleRecalled = true, 2],
    [(b,c) => c.storagePassed = 1, 2],
    [(b,c) => c.refusal = 'different_refusal', 2],
    [(b,c,f) => f.commit = '', 3],
    [(b,c,f) => f.archivePreserved = false, 3],
    [(b,c,f,r) => r.releases.pop(), 3],
    [(b,c,f,r) => r.provenance.measuredOnFly = true, 1]
  ]) {
    const run = scenario(change)
    assert.equal(run.recommendation, null)
    assert.equal(run.attempts.length, expected)
    assert.equal(run.steps.at(-1).title, 'Hold the upgrade')
    if (run.attempts.at(-1).decision === 'REVIEW') assert.equal(run.attempts.at(-1).probe, null)
  }
})

test('a recorded GO cannot override an ambiguous synthetic task', () => {
  const run = scenario((b,c,f) => f.recall += '\n' + f.recall)
  assert.equal(run.attempts[2].decision, 'GO')
  assert.equal(run.attempts[2].probe.passed, false)
  assert.equal(run.recommendation, null)
  const panel = handoffPanel(run, { esc:String, icon:()=>'' })
  assert.match(panel, /REVIEW sweater/)
  assert.match(panel, /value="hold"/)
  assert.doesNotMatch(panel, /value="approve"|data-outcome="GO"/)
})

test('the two sweaters show recorded checks, separate from the pending run decision', () => {
  const run = investigate(raw)
  const ctx = { esc:String, icon:()=>'', fmt:String }
  const panel = handoffPanel(run, ctx)
  assert.match(panel, /v0\.23\.0 · 4\/7 recorded/)
  assert.match(panel, /v0\.23\.2 · 7\/7 recorded/)
  assert.match(panel, /Local <b>4\/6/)
  assert.match(panel, /3 stitches mended/)
  assert.match(panel, /value="approve"/)
  assert.match(panel, /id="submit" disabled/)
  assert.doesNotMatch(panel, / checked/)
  for (const choice of ['hold','approve']) {
    const reviewed = handoffPanel({ ...run, decision:{choice,at:'2026-12-31T00:00:00Z'} }, ctx)
    assert.doesNotMatch(reviewed, /id="submit"|type="radio"/)
    assert.match(reviewed, /No upgrade was applied/)
  }
})

test('an edited receipt cannot be approved and a new rehearsal recovers', async t => {
  const root = await mkdtemp(join(tmpdir(), 'patchmas-evidence-'))
  t.after(() => rm(root, { recursive:true, force:true }))
  const run = await startRun(root)
  run.recommendation.tag = run.attempts[1].tag
  await saveJSON(join(root,'rudy'), run.runId, run)
  await assert.rejects(decideRun(root,run.runId,'approve'), /needs review/)
  const next = await startRun(root)
  assert.deepEqual(await latestRun(root), next)
  assert.equal(next.decision, null)
})
