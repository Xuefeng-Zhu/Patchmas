import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { runPublicCheck } from '../lib/public-check.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const state = dir => join(dir, 'draft-state.json')

async function isolate(t) {
  const root = await mkdtemp(join(os.tmpdir(), 'patchmas-public-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  t.mock.method(os, 'tmpdir', () => root)
  return root
}

test('a fresh public check creates independent files, verifies each result and removes the workspace', async t => {
  const root = await isolate(t)
  const events = []
  const inodes = new Set()
  let seed
  const result = await runPublicCheck(async event => {
    events.push(structuredClone(event))
    const dirs = await readdir(root)
    if (event.step === 'cleanup') return assert.deepEqual(dirs, [])
    assert.equal(dirs.length, 1)
    const job = join(root, dirs[0])
    const original = await readFile(state(job))
    if (event.step === 'seed') {
      seed = hash(original)
      inodes.add((await stat(state(job))).ino)
      return
    }
    const { version } = event
    assert.equal(hash(original), seed)
    const dir = join(job, event.step)
    const file = await readFile(state(dir))
    inodes.add((await stat(state(dir))).ino)
    assert.deepEqual(version.disk, {
      startSha256: seed, afterSha256: hash(file), repeatSha256: hash(file)
    })
    assert.equal(JSON.parse(file).drafts.length, version.drafts[2])
    assert.equal(JSON.parse(await readFile(join(dir, 'draft-attempt.json'))).mode,
      event.step === 'candidate' ? 'utc' : 'both')
    // A consumer cannot alter the receipt or influence the next experiment.
    version.drafts[2] = 99
  })
  assert.equal(inodes.size, 4)
  assert.deepEqual(events.map(e => e.step), ['seed', 'baseline', 'candidate', 'fixed', 'cleanup'])
  assert.deepEqual(events.slice(1, -1).map(e => e.version), result.versions)
  for (const e of events) assert.ok(e.at >= result.startedAt && e.at <= result.finishedAt)
  assert.deepEqual(result.versions.map(v => [v.tag, v.workerPassed, v.drafts, v.outbox]), [
    ['v0.22.2', 6, [1, 2, 2], 0],
    ['v0.23.0', 4, [1, 1, 1], 0],
    ['v0.23.2', 6, [1, 2, 2], 0]
  ])
  assert.deepEqual(result.versions[1].checks.filter(c => c.status === 'fail').map(c => c.id),
    ['write', 'profile', 'rule'])
  assert.equal(result.recommendation, 'v0.23.2')
  assert.equal(result.decision, null)
  assert.equal(result.applied, false)
  assert.equal(result.cleaned, true)
  const sample = JSON.parse(await readFile(new URL('../data/public-check.shared.json', import.meta.url)))
  assert.equal(sample.environment, 'Fly Sprite')
  assert.notEqual(result.id, sample.id)
  assert.deepEqual(sample.events.map(e => e.step), events.map(e => e.step))
  assert.deepEqual(sample.versions, result.versions)
  assert.equal(sample.recommendation, result.recommendation)
  assert.equal(sample.cleaned, true)
  assert.equal(sample.applied, false)
  assert.equal(sample.decision, null)
  assert.doesNotMatch(JSON.stringify(result), /draft-state|supplier-follow-up|callbackHome|newSession|patchmas-check-/)
})

test('concurrent checks get different receipts and preserve unrelated files', async t => {
  const root = await isolate(t)
  await writeFile(join(root, 'keep'), 'unrelated')
  const [a, b] = await Promise.all([runPublicCheck(), runPublicCheck()])
  assert.notEqual(a.id, b.id)
  assert.deepEqual(a.versions, b.versions)
  assert.deepEqual(await readdir(root), ['keep'])
})

test('a changed seed prevents further observations and still releases the workspace', async t => {
  const root = await isolate(t)
  const steps = []
  await assert.rejects(runPublicCheck(async ({ step }) => {
    steps.push(step)
    if (step === 'baseline') await writeFile(state(join(root, (await readdir(root))[0])), '{}')
  }))
  assert.deepEqual(steps, ['seed', 'baseline', 'cleanup'])
  assert.deepEqual(await readdir(root), [])
})

test('a disconnected event sink cannot orphan the task files', async t => {
  const root = await isolate(t)
  await assert.rejects(runPublicCheck(({ step }) => {
    if (step === 'candidate') throw Error('Disconnected')
  }), /Disconnected/)
  assert.deepEqual(await readdir(root), [])
})
