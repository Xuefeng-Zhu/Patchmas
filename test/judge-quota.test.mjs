import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { reserveJudge } from '../lib/judge-quota.mjs'

const begin = Date.parse('2026-12-31T20:00:00Z')
const end = Date.parse('2027-01-08T08:00:00Z')
const tenMinutes = 600_000
const day = 86_400_000
async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'judge-quota-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return join(dir, 'reservations')
}

test('concurrent judge requests spend exactly one slot, even across a restart', async t => {
  const dir = await folder(t)
  const results = await Promise.all(Array.from({ length: 32 }, () => reserveJudge(dir, randomUUID(), begin)))
  assert.equal(results.filter(result => result.allowed).length, 1)
  assert.ok(results.every(r => r.allowed || (Number.isInteger(r.retryAfter) && r.retryAfter > 0)))
  assert.deepEqual(await readdir(dir), ['1.json'])
  const { id } = JSON.parse(await readFile(join(dir, '1.json'), 'utf8'))
  const { reserveJudge: restart } = await import('../lib/judge-quota.mjs?restart')
  assert.deepEqual(await restart(dir, randomUUID(), begin + tenMinutes - 1), { allowed: false, retryAfter: 1 })
  assert.equal((await restart(dir, id, begin + day)).allowed, false)
  assert.deepEqual(await restart(dir, randomUUID(), begin + tenMinutes), { allowed: true })
})

test('four launches in a rolling day and twelve in total, including failed work', async t => {
  const dir = await folder(t)
  const launch = time => reserveJudge(dir, randomUUID(), time)
  for (let d = 0; d < 3; d++) {
    const start = begin + d * day
    for (let i = 0; i < 4; i++) {
      assert.deepEqual(await launch(start + i * tenMinutes), { allowed: true })
    }
    if (d < 2) {
      assert.deepEqual(await launch(start + 4 * tenMinutes), { allowed: false, retryAfter: 84000 })
      assert.deepEqual(await launch(start + day - 1), { allowed: false, retryAfter: 1 })
    }
  }
  assert.equal((await launch(begin + day * 3)).allowed, false)
  assert.equal((await readdir(dir)).length, 12)
})

test('invalid input, clock rollback and campaign expiration fail closed', async t => {
  const dir = await folder(t)
  for (const id of ['x', '00000000-0000-0000-0000-000000000000', randomUUID() + '/other']) {
    assert.equal((await reserveJudge(dir, id, begin)).allowed, false)
  }
  for (const time of [NaN, Infinity, end, end + 1]) {
    assert.equal((await reserveJudge(dir, randomUUID(), time)).allowed, false)
  }
  assert.deepEqual(await reserveJudge(dir, randomUUID(), end - 1), { allowed: true })
  assert.equal((await reserveJudge(dir, randomUUID(), begin)).allowed, false)
  assert.deepEqual(await readdir(dir), ['1.json'])
})

test('damaged or interrupted reservations cannot be reused', async t => {
  const dir = await folder(t)
  const launch = () => reserveJudge(dir, randomUUID(), begin + day)
  assert.deepEqual(await reserveJudge(dir, randomUUID(), begin), { allowed: true })
  const marker = join(dir, '1.json')
  await rename(marker, join(dir, '2.json'))
  assert.equal((await launch()).allowed, false)
  await rename(join(dir, '2.json'), marker)
  for (const invalid of ['', '{', '{}', JSON.stringify({ id: randomUUID(), at: 'oops' })]) {
    await writeFile(marker, invalid)
    assert.equal((await launch()).allowed, false)
    assert.deepEqual(await readdir(dir), ['1.json'])
  }
})
