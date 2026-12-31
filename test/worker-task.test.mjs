import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  rmSync, symlinkSync, unlinkSync, writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { draftProbe } from '../lib/draft-probe.mjs'

const initial = JSON.stringify(draftProbe('').before)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const seed = { seedSha256: hash(initial) }

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'patchmas-worker-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  // A standalone bundle with no recordings, configuration or installed modules.
  for (const dir of ['data', 'lib']) mkdirSync(join(cwd, dir))
  for (const name of ['lib/worker-task.mjs', 'lib/state.mjs', 'lib/draft-probe.mjs', 'data/project.json']) {
    copyFileSync(new URL('../' + name, import.meta.url), join(cwd, name))
  }
  function run(status, ...args) {
    const result = spawnSync(process.execPath, ['lib/worker-task.mjs', ...args], {
      cwd, env: {}, encoding: 'utf8', timeout: 5000
    })
    assert.equal(result.status, status, result.stderr)
    if (status) {
      assert.equal(result.stdout, '')
      assert.ok(JSON.parse(result.stderr).error)
    } else {
      assert.equal(result.stderr, '')
      return JSON.parse(result.stdout)
    }
  }
  return {
    cwd, state: join(cwd, 'draft-state.json'), marker: join(cwd, 'draft-attempt.json'),
    ok: (...args) => run(0, ...args), reject: (...args) => run(1, ...args)
  }
}

test('seed and inspect verify exactly one pristine file without overwriting', t => {
  const { cwd, state, ok, reject } = fixture(t)
  reject('inspect')
  reject('both')
  reject()
  reject('seed', 'extra')
  reject('other')
  assert.deepEqual(readdirSync(cwd).sort(), ['data', 'lib'])
  assert.deepEqual(ok('seed'), seed)
  assert.deepEqual(readdirSync(cwd).sort(), ['data', 'draft-state.json', 'lib'])
  assert.deepEqual(ok('inspect'), seed)
  assert.equal(readFileSync(state, 'utf8'), initial)
  writeFileSync(state, initial + '\n')
  for (const mode of ['seed', 'inspect', 'both', 'utc']) reject(mode)
  assert.equal(readFileSync(state, 'utf8'), initial + '\n')
})

test('both and utc each require a fresh restore even when the draft was blocked', t => {
  const { state, marker, ok, reject } = fixture(t)
  ok('seed')
  for (const mode of ['utc', 'both']) {
    assert.deepEqual(ok('inspect'), seed)
    const { probe, disk } = ok(mode)
    assert.equal(probe.passed, mode === 'both')
    assert.equal(probe.after.drafts.length, mode === 'both' ? 2 : 1)
    assert.deepEqual(probe.after.outbox, [])
    assert.deepEqual(probe.after, probe.repeat)
    assert.deepEqual(disk, {
      startSha256: seed.seedSha256,
      afterSha256: hash(JSON.stringify(probe.after)),
      repeatSha256: hash(readFileSync(state))
    })
    assert.equal(disk.afterSha256, disk.repeatSha256)
    assert.equal(disk.afterSha256 === disk.startSha256, mode === 'utc')
    assert.equal(readFileSync(state, 'utf8'), JSON.stringify(probe.repeat))
    for (const command of ['inspect', 'seed', 'utc', 'both']) reject(command)
    assert.equal(hash(readFileSync(state)), disk.repeatSha256)
    unlinkSync(marker)
    if (mode === 'both') reject('both') // Removing the marker alone cannot reset a mutated state.
  }
})

test('a linked seed cannot redirect writes to another file', t => {
  const { cwd, state, ok, reject } = fixture(t)
  const original = join(cwd, 'original.json')
  writeFileSync(original, initial)
  for (const link of [symlinkSync, linkSync]) {
    link(original, state)
    reject('both')
    assert.equal(readFileSync(original, 'utf8'), initial)
    unlinkSync(state)
  }
  assert.deepEqual(ok('seed'), seed)
})
