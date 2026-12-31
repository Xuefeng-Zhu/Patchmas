import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import record from '../data/recorded.json' with { type: 'json' }
import { draftProbe } from '../lib/draft-probe.mjs'

const recall = role => record.releases.find(r => r.role === role).recall
const hash = state => createHash('sha256').update(JSON.stringify(state)).digest('hex')

test('each recorded recall starts at the same synthetic checkpoint, independent of release identity', () => {
  const baseline = draftProbe(recall('baseline'))
  const candidate = draftProbe(recall('candidate'))
  const repair = draftProbe(recall('fixed'))
  assert.deepEqual(baseline, repair)
  assert.deepEqual(repair.before, candidate.before)
  assert.equal(repair.seedSha256, candidate.seedSha256)
  assert.equal(candidate.passed, false)
  assert.deepEqual(candidate.checks.filter(c => !c.passed).map(c => c.id), ['policy', 'draft'])
  assert.deepEqual(candidate.after, candidate.before)
  assert.deepEqual(candidate.repeat, candidate.before)
  assert.equal(repair.passed, true)
  assert.notEqual(repair.seedSha256, repair.afterSha256)
  for (const result of [candidate, repair]) {
    assert.equal(result.seedSha256, hash(result.before))
    assert.equal(result.afterSha256, hash(result.after))
    assert.equal(result.repeatSha256, hash(result.repeat))
    assert.deepEqual(result, JSON.parse(JSON.stringify(result)))
  }
})

test('the first pass adds one pending draft at the expected UTC time and resuming is idempotent', () => {
  const { before, after, repeat, checks } = draftProbe(recall('fixed'))
  assert.equal(checks.length, 6)
  assert.ok(checks.every(c => c.passed === true && c.label && c.detail))
  assert.equal(before.task.approved, false)
  assert.deepEqual(before.outbox, [])
  assert.deepEqual(after, {
    ...before,
    drafts: [...before.drafts, {
      taskId: 'supplier-follow-up',
      subject: 'Confirm the winter order quantity',
      status: 'pending-review',
      reviewAt: '2026-12-31T17:00:00.000Z'
    }]
  })
  assert.deepEqual(repeat, after)
})

test('only the two exact expected lines permit draft creation', () => {
  const { rule, preexisting } = record.fixture
  const both = [rule, preexisting].join('\r\n')
  assert.equal(draftProbe(both).passed, true)
  for (const missingOrAmbiguous of [
    undefined, null, '', true, record.releases[0], rule, preexisting,
    both + '\n' + rule, both + '\nConflicting policy.', both + '\n' + preexisting,
    both.replace('UTC', 'local time'), both.replace('supplier', 'internal')
  ]) {
    const result = draftProbe(missingOrAmbiguous)
    assert.equal(result.passed, false)
    assert.deepEqual(result.after, result.before)
    assert.deepEqual(result.repeat, result.before)
    assert.ok(!JSON.stringify(result).includes('Conflicting policy.'))
  }
})

test('snapshot edits cannot leak across attempts or into subsequent rehearsals', () => {
  const result = draftProbe(recall('fixed'))
  result.after.calendar[0].title = 'changed'
  result.after.drafts.length = 0
  result.before.task.approved = true
  const next = draftProbe(recall('fixed'))
  assert.deepEqual(result.repeat, next.after)
  assert.equal(next.before.task.approved, false)
  assert.equal(next.before.drafts.length, 1)
})
