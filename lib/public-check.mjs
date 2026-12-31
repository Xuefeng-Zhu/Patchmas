import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { constants, copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { draftProbe } from './draft-probe.mjs'
import { assessUpgrade } from './risk.mjs'
import { investigate } from './rudy.mjs'

const recording = new URL('../data/recorded.json', import.meta.url)
const pinned = '26cd3ef7f7a333f522d3676b1cdbd29d89b348afd8a7c0820c7b8f200fbbcec3'
const worker = fileURLToPath(new URL('./worker-task.mjs', import.meta.url))
const execute = promisify(execFile)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const now = () => new Date().toISOString()
const state = dir => join(dir, 'draft-state.json')

async function task(cwd, mode) {
  const { stdout } = await execute(process.execPath, [worker, mode], {
    cwd, env: {}, encoding: 'utf8', timeout: 5000, maxBuffer: 65536
  })
  return JSON.parse(stdout)
}

// Rudy's synchronous policy selects the next task. Stop at the first missing
// result and resume with verified replies after the asynchronous worker exits.
function advance(raw, replies) {
  const waiting = Symbol()
  let request
  try {
    const analysis = investigate(raw, (role, recall) => {
      if (replies.has(role)) return replies.get(role)
      request = { role, recall }
      throw waiting
    })
    return { analysis }
  } catch (error) {
    if (error !== waiting) throw error
    return { request }
  }
}

export async function runPublicCheck(onEvent = () => {}) {
  const id = randomUUID()
  const startedAt = now()
  const raw = await readFile(recording)
  assert.equal(hash(raw), pinned, 'Unexpected public check input')
  const record = JSON.parse(raw)
  const { rule, preexisting } = record.fixture
  const report = assessUpgrade(record)
  const replies = new Map()
  const versions = []
  const root = await mkdtemp(join(os.tmpdir(), 'patchmas-check-'))
  let recommendation
  try {
    const seed = draftProbe('').seedSha256
    assert.deepEqual(await task(root, 'seed'), { seedSha256: seed })
    assert.equal(hash(await readFile(state(root))), seed)
    await onEvent({ step: 'seed', at: now() })

    for (;;) {
      const { analysis, request } = advance(raw, replies)
      if (analysis) {
        assert.equal(analysis.applied, false)
        assert.equal(analysis.recommendation?.role, 'fixed')
        recommendation = analysis.recommendation.tag
        break
      }
      const { role, recall } = request
      assert.ok(['baseline', 'candidate', 'fixed'].includes(role))
      assert.ok(recall === preexisting || recall === preexisting + '\n' + rule)
      // Each attempt gets its own copy, even when a blocked task leaves
      // the bytes unchanged. This is a file copy, not a Fly checkpoint.
      const dir = join(root, role)
      await mkdir(dir, { mode: 0o700 })
      await copyFile(state(root), state(dir), constants.COPYFILE_EXCL)
      const { probe, disk } = await task(dir, recall === preexisting ? 'utc' : 'both')
      const expected = draftProbe(recall)
      assert.deepEqual(probe, expected)
      assert.deepEqual(disk, {
        startSha256: seed, afterSha256: expected.afterSha256, repeatSha256: expected.repeatSha256
      })
      assert.equal(hash(await readFile(state(dir))), disk.repeatSha256)
      assert.equal(hash(await readFile(state(root))), seed)
      replies.set(role, probe)

      const { tag, checks } = report[role]
      const version = {
        role, tag, checks: checks.map(({ id, status, value }) => ({ id, status, value })),
        workerPassed: probe.checks.filter(c => c.passed).length,
        drafts: [probe.before, probe.after, probe.repeat].map(s => s.drafts.length),
        outbox: probe.repeat.outbox.length, disk
      }
      versions.push(version)
      await onEvent({ step: role, at: now(), version: structuredClone(version) })
    }
  } finally {
    await rm(root, { recursive: true, force: true })
    await onEvent({ step: 'cleanup', at: now() })
  }
  return { id, startedAt, finishedAt: now(), versions, rule, recommendation,
    applied: false, decision: null, cleaned: true }
}
