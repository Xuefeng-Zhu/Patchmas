import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { assessUpgrade } from '../lib/risk.mjs'

const recorded = JSON.parse(readFileSync(new URL('../data/recorded.json', import.meta.url), 'utf8'))

function assessWith(role, edit) {
  const record = structuredClone(recorded)
  edit(record.releases.find(release => release.role === role), record.fixture)
  return assessUpgrade(record)
}

function assertRecordedOutcome(record) {
  const result = assessUpgrade(record)
  assert.equal(result.baseline.tag, 'v0.22.2')
  assert.equal(result.candidate.tag, 'v0.23.0')
  assert.equal(result.candidate.decision, 'NO-GO')
  assert.equal(result.fixed.tag, 'v0.23.2')
  assert.equal(result.fixed.decision, 'GO')
  assert.equal(result.recommendedTag, 'v0.23.2')
}

test('the recorded continuity failure points to the verified repair', () => {
  assertRecordedOutcome(structuredClone(recorded))
})

test('release roles determine the comparison regardless of array order', () => {
  const record = structuredClone(recorded)
  record.releases.reverse()
  assertRecordedOutcome(record)
})

test('the assessment ignores the recorded verdict labels', () => {
  const record = structuredClone(recorded)
  for (const row of record.releases) row.verdict = row.verdict === 'PASS' ? 'FAIL' : 'PASS'
  assertRecordedOutcome(record)
})

for (const [problem, edit] of [
  ['missing recall text', row => { delete row.recall }],
  ['contradictory recall flag', row => { row.ruleRecalled = false }],
  ['no storage tests', row => { row.storagePassed = row.storageTotal = 0 }],
]) {
  test(`a repair with ${problem} needs review`, () => {
    const result = assessWith('fixed', edit)
    assert.equal(result.fixed.decision, 'REVIEW')
    assert.equal(result.recommendedTag, null)
  })
}

for (const [problem, edit] of [
  ['missing calendar preference', (row, fixture) => {
    row.recall = fixture.rule
    row.preexistingRecalled = false
  }],
  ['duplicate writes', row => { row.sessionEndWrites = 2 }],
  ['wrong callback home', row => { row.callbackHome = '.hermes' }],
]) {
  test(`a repair with ${problem} fails the policy`, () => {
    const result = assessWith('fixed', edit)
    assert.equal(result.fixed.decision, 'NO-GO')
    assert.equal(result.recommendedTag, null)
  })
}

test('a baseline without the rule cannot support a positive recommendation', () => {
  const result = assessWith('baseline', (row, fixture) => {
    row.ruleRecalled = false
    row.recall = fixture.preexisting
  })
  assert.equal(result.recommendedTag, null)
})

test('a candidate needing review cannot trigger a repair recommendation', () => {
  const result = assessWith('candidate', row => { delete row.recall })
  assert.equal(result.candidate.decision, 'REVIEW')
  assert.equal(result.recommendedTag, null)
})

test('a passing candidate needs no repair recommendation', () => {
  const result = assessWith('candidate', (row, fixture) => {
    row.sessionEndWrites = 1
    row.callbackHome = row.providerOwner = fixture.profile
    row.refusal = null
    row.ruleRecalled = true
    row.recall = [fixture.preexisting, fixture.rule].join('\n')
  })
  assert.equal(result.candidate.decision, 'GO')
  assert.equal(result.recommendedTag, null)
})
