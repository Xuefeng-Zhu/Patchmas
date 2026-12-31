import { createHash } from 'node:crypto'
import { assessUpgrade } from './risk.mjs'
import { draftProbe } from './draft-probe.mjs'

// Classify only the failure pattern the recorded repair addresses.
function isProfileRefusal(candidate, fixture) {
  return candidate.refusal === 'memory_caller_profile_unresolved' &&
    candidate.failed.length === 3 && ['write', 'profile', 'rule'].every(id => candidate.failed.includes(id)) &&
    candidate.recall === fixture.preexisting && candidate.probe.afterSha256 === candidate.probe.seedSha256
}

// Re-evaluate the saved observations. Only a selected, comparable release gets a
// fresh synthetic task, and its recall text is the sole input to that task.
export function investigate(raw, worker = null, reviewCandidate = null) {
  const record = JSON.parse(raw)
  const report = assessUpgrade(record)
  const attempts = []
  const steps = []
  let planner
  const source = {
    file: 'data/recorded.json',
    sha256: createHash('sha256').update(raw).digest('hex'),
    fixtureSha256: record.fixture?.sha256 ?? null,
    dateUtc: record.provenance?.dateUtc ?? null,
    samplesPerRelease: record.provenance?.samplesPerRelease ?? null,
    platform: record.provenance?.platform ?? null,
    rule: record.fixture?.rule ?? null,
    scope: report.scope
  }
  function inspect(role) {
    const { tag, commit, decision, checks, failed, regressions, reason } = report[role]
    const row = record.releases?.find?.(r => r?.role === role)
    const comparable = decision !== 'REVIEW'
    const recall = comparable ? row.recall : null
    const probe = comparable ? (worker ? worker(role, recall,attempts) : draftProbe(recall)) : null
    const attempt = { role, tag, commit, decision, checks, failed, regressions, reason,
      refusal: comparable ? row.refusal : null, recall, probe }
    attempts.push(attempt)
    return attempt
  }
  function step(role, title, detail) {
    steps.push({ role, title, detail: worker ? detail.replace(/\blocal\b/g, 'worker') : detail })
  }
  function handoff(reason, selected = null) {
    const recommendation = selected && { role: selected.role, tag: selected.tag, commit: selected.commit }
    step('review', recommendation ? 'Ready for your review' : 'Hold the upgrade', reason)
    return { policy: planner?'rudy-drafts-openai-1':'rudy-drafts-1', recordedPolicy: report.policy, source, attempts, steps,
      recommendation, applied: false, modelCalls: planner?1:0, externalSends: 0, ...(planner?{planner}:{}) }
  }

  const baseline = inspect('baseline')
  if (baseline.decision !== 'REFERENCE' || !baseline.probe.passed) {
    return handoff('The baseline could not establish both instructions and a repeatable draft. Check the control first.')
  }
  step('baseline', 'Established the baseline', baseline.reason)
  const control = baseline.probe
  function verifyTarget(target) {
    if (target.decision !== 'GO') return handoff(target.reason)
    const test = target.probe
    if (!test.passed || test.seedSha256 !== control.seedSha256 ||
        test.afterSha256 !== control.afterSha256 || test.repeatSha256 !== control.repeatSha256) {
      return handoff('The recording passed, but the local task did not reproduce the baseline draft safely.')
    }
    step(target.role, target.role === 'fixed' ? 'Verified the recorded repair' : 'Verified the candidate',
      'All seven recorded checks passed. The local task matched the baseline after both attempts, with one new draft and an empty outbox.')
    return handoff('Review ' + target.tag + ' for this workflow only. Other tasks and live delivery remain untested.', target)
  }

  const candidate = inspect('candidate')
  if (candidate.decision !== 'NO-GO') return verifyTarget(candidate)
  if (candidate.probe.seedSha256 !== control.seedSha256 || !isProfileRefusal(candidate, record.fixture)) {
    return handoff('The candidate failed outside the recorded profile repair case. Inspect the failed checks before choosing a fix.')
  }
  step('candidate', 'Traced a refused memory write',
    'Both storage tests passed. At reset Hermes could not resolve the caller profile. It recorded zero writes and recalled UTC alone. The local draft was blocked.')
  if (reviewCandidate) {
    planner=reviewCandidate(candidate)
    source.scope='Historical input only. '+report.scope
    if (planner.action==='hold_for_review') {
      step('select','OpenAI suggested a hold',planner.summary)
      return handoff('Review the failed candidate with a human. Rudy stopped before testing a repair.')
    }
    if (planner.action!=='test_repair') throw Error('Unsupported repair plan.')
    step('select','OpenAI selected a repair test',planner.summary)
    return verifyTarget(inspect('fixed'))
  }
  step('select', 'Selected the profile repair',
    'The missing drafts-only rule and profile refusal match the saved repair case. Check the newer release against the same task.')
  return verifyTarget(inspect('fixed'))
}
