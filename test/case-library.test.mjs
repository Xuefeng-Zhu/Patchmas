import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { caseVectors, queryVector, selectCase } from '../lib/case-library.mjs'
import { investigate } from '../lib/rudy.mjs'

const raw = await readFile(new URL('../data/recorded.json', import.meta.url))
const [control, candidate, fixed] = investigate(raw).attempts
const roundTrip = data => JSON.parse(JSON.stringify(data))

// An offline cosine search over normalized vectors. Simulate float32 results.
function ranked(attempt, dimension = 8) {
  const query = queryVector(attempt, dimension)
  return caseVectors(dimension).map(({ id, values, metadata }) => ({
    id, metadata, score: Math.fround(values.reduce((sum, value, i) => sum + value * query[i], 0))
  })).sort((a, b) => b.score - a.score)
}

test('fixed public cases and normalized queries survive JSON transport at each supported width', () => {
  for (const dimension of [8, 9, 384, 1536, 4096]) {
    const cases = caseVectors(dimension)
    assert.equal(cases.length, 4)
    assert.equal(new Set(cases.map(entry => entry.id)).size, cases.length)
    assert.equal(cases.filter(entry => entry.metadata.kind === 'recorded').length, 1)
    assert.deepEqual(roundTrip(cases), cases)
    for (const { id, metadata, values } of cases) {
      assert.match(id, /^[a-z0-9-]+$/)
      assert.deepEqual(Object.keys(metadata).sort(), ['action', 'kind', 'title'])
      assert.ok(Object.values(metadata).every(value => typeof value === 'string'))
      assert.equal(values.length, dimension)
      assert.ok(Math.abs(Math.hypot(...values) - 1) < 1e-10)
      assert.ok(values.slice(8).every(value => value === 0))
    }
    const query = queryVector(candidate, dimension)
    assert.deepEqual(roundTrip(query), query)
    assert.deepEqual(query.slice(0, 8), [0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5])
    const matches = roundTrip(ranked(candidate, dimension))
    assert.equal(matches[0].id, 'recorded-profile-refusal')
    const selected = selectCase(roundTrip(candidate), dimension, matches)
    assert.deepEqual(selected, {
      id: matches[0].id, score: 1, title: matches[0].metadata.title,
      kind: 'recorded', action: 'verify-recorded-repair'
    })
    assert.deepEqual(roundTrip(selected), selected)
    assert.deepEqual(selectCase(candidate, dimension, matches.slice(0, 1)), selected)
  }
})

test('observations determine matches independently of release identity or prose', () => {
  const relabeled = { ...candidate, role: 'fixed', tag: fixed.tag, commit: fixed.commit, reason: 'different label' }
  assert.deepEqual(queryVector(relabeled, 8), queryVector(candidate, 8))
  const matches = ranked(candidate)
  assert.deepEqual(selectCase(relabeled, 8, matches), selectCase(candidate, 8, matches))
  matches[0].metadata.title = 'changed'
  assert.equal(selectCase(candidate, 8, matches), null)
  assert.notEqual(caseVectors(8)[0].metadata.title, 'changed')
})

test('synthetic failures rank their own case first and cannot authorize a recorded repair', () => {
  for (const [id, overrides] of [
    ['synthetic-calendar-utc', { preexistingRecalled: false, recall: 'Keep all supplier emails in drafts until I explicitly approve sending.' }],
    ['synthetic-transcript-loss', { archivePreserved: false }],
    ['synthetic-storage-check', { storagePassed: 1, sessionEndWrites: 0, ruleRecalled: false, recall: 'Keep calendar entries in UTC.' }]
  ]) {
    const record = JSON.parse(raw)
    const [, current, repair] = record.releases
    Object.assign(current, {
      providerOwner: repair.providerOwner, callbackHome: repair.callbackHome, refusal: null,
      sessionEndWrites: 1, ruleRecalled: true, recall: repair.recall
    }, overrides)
    const attempt = investigate(JSON.stringify(record)).attempts[1]
    const matches = ranked(attempt)
    assert.equal(matches[0].id, id)
    assert.equal(matches[0].metadata.kind, 'synthetic')
    assert.equal(matches[0].score, 1)
    assert.equal(selectCase(attempt, 8, matches), null)
    assert.equal(selectCase(attempt, 8, ranked(candidate)), null)
  }
})

test('missing, ambiguous, stale or inconsistent service responses hold for review', () => {
  const [top, second] = ranked(candidate)
  for (const matches of [
    undefined, {}, [], [null], [top, top], [second, top], [top, { ...second, score: 1 }],
    [{ ...top, id: 'other' }], [{ ...top, metadata: null }],
    [{ ...top, metadata: { ...top.metadata, action: 'other' } }],
    [{ ...top, metadata: { ...top.metadata, note: 'extra' } }],
    [top, { ...second, metadata: top.metadata }],
    ...[0, 0.25, 0.95, 1.5, '1', null, NaN, Infinity].map(score => [{ ...top, score }])
  ]) assert.equal(selectCase(candidate, 8, matches), null)
})

test('inconsistent failures, altered task evidence and invalid dimensions do not select a repair', () => {
  const matches = ranked(candidate)
  for (const dimension of [null, 7, 8.5, '512', 4097, NaN]) {
    assert.throws(() => caseVectors(dimension), RangeError)
    assert.throws(() => queryVector(candidate, dimension), RangeError)
    assert.equal(selectCase(candidate, dimension, matches), null)
  }
  for (const attempt of [null, control, fixed, { ...candidate, checks: [] },
    ...[[], ['other'], ['write'], ['rule', 'rule'], Array(1)].map(failed => ({ ...candidate, failed }))
  ]) {
    assert.throws(() => queryVector(attempt, 8), TypeError)
    assert.equal(selectCase(attempt, 8, matches), null)
  }
  for (const change of [
    c => c.refusal = 'other', c => c.recall += '\nExtra text', c => c.regressions = [],
    c => c.checks.find(check => check.id === 'write').value = '2 writes',
    c => c.probe = null, c => c.probe.after.outbox.push({}), c => c.probe.passed = true
  ]) {
    const altered = structuredClone(candidate)
    change(altered)
    assert.equal(selectCase(altered, 8, matches), null)
  }
})
