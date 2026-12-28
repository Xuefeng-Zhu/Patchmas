import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import seed from '../data/project.json' with { type: 'json' }
import receipt from '../data/fly-replay.shared.json' with { type: 'json' }
import { verifyReplay } from '../lib/replay-evidence.mjs'

test('the shared replay records two independent edits and ends at the original seed', () => {
  assert.equal(verifyReplay(receipt), receipt)
  const a = structuredClone(seed)
  const b = structuredClone(seed)
  a.tasks[0].done = true
  b.preferences.layout = 'board'
  const reads = receipt.steps.filter(row => row.sha256)
  assert.deepEqual(reads.map(row => row.step), ['initial', 'beforeA', 'afterA', 'beforeB', 'afterB', 'final'])
  assert.deepEqual(reads.map(row => [row.bytes, row.sha256]), [seed, seed, a, seed, b, seed].map(state => {
    const bytes = Buffer.from(JSON.stringify(state))
    return [bytes.length, createHash('sha256').update(bytes).digest('hex')]
  }))
  assert.doesNotMatch(JSON.stringify(receipt), /acl-[a-f0-9]{10}-seed|fingerprints|authorization|token|trialUsed|monthlyLimit/i)
})

function rejects(change) {
  const copy = structuredClone(receipt)
  const steps = Object.fromEntries(copy.steps.map(row => [row.step, row]))
  change(steps, copy.requests, copy)
  assert.throws(() => verifyReplay(copy), /Invalid sequential replay receipt/, String(change))
}

test('a replay cannot skip a reset, carry edit A into B, or misstate the final state', () => {
  rejects((s, q, report) => report.steps.splice(report.steps.indexOf(s.restoreA), 1))
  rejects(s => s.restoreB.id = 'v2')
  rejects(s => s.beforeA.equal = false)
  rejects(s => s.afterA.sha256 = s.initial.sha256)
  rejects(s => Object.assign(s.beforeB, { bytes: s.afterA.bytes, sha256: s.afterA.sha256 }))
  rejects(s => s.writeB.bytes++)
  rejects(s => s.afterB.sha256 = s.afterA.sha256)
  rejects(s => s.final.bytes--)
})

test('the HTTP record must confirm one checkpoint, all restores and the ordered reads', () => {
  rejects((s, q) => q.find(r => r.route === '/checkpoint').types.pop())
  rejects((s, q) => q.findLast(r => r.checkpointCreated).checkpointCreated = s.final.time)
  rejects((s, q) => q.find(r => r.route === '/restore').types.unshift('error'))
  rejects((s, q) => q.findLast(r => r.route === '/restore').checkpointId = 'v2')
  rejects((s, q) => q.splice(q.findIndex(r => r.route === '/restore'), 1))
  rejects((s, q) => q.find(r => r.route === '/fs/write').route = '/fork')
  rejects((s, q) => q.find(r => r.route === '/exec').status = 403)
  rejects((s, q) => q.at(-1).status = 409)
  rejects(s => s.beforeB.time = s.restoreB.time)
  rejects(s => s.restoreB.time = s.afterA.time)
  rejects(s => s.checkpoint.time = s.initial.time)
  rejects(s => s.writeA.time = s.preflight.time)
})

test('source, restricted access, cleanup and usage must be corroborated', () => {
  rejects((s, q, report) => report.mode = 'local')
  rejects((s, q, report) => report.redacted = false)
  rejects(s => s.preflight.restrictedAccess = false)
  rejects(s => s.create.egress = 'allow')
  rejects(s => s.deleteCheckpoint.remaining++)
  rejects(s => s.deleteSprite.owned = false)
  rejects(s => s.inventory.absent = false)
  rejects(s => s.inventory.unchanged = false)
  rejects((s, q, report) => report.estimatedUsd = (report.estimatedUsd ?? 0) + 1)
  rejects((s, q, report) => Object.assign(report.meter, {
    pending: false, start: s.preflight.time, end: s.beforeB.time, checkedAt: s.inventory.time
  }))
})
