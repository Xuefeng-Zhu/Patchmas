import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createJudge } from '../lib/judge-service.mjs'
import { digest, saveJSON } from '../lib/state.mjs'
import luna from '../data/fly-luna.shared.json' with { type: 'json' }
import demo from '../data/public-check.shared.json' with { type: 'json' }

const { versions } = demo
const plan = id => ({ id, proof: digest(versions.slice(0, 2)) })
const finish = id => ({ id, proof: digest({ versions, cleaned: true }) })
const initial = Date.parse('2026-12-31T20:17:38Z')

// Recorded provider results only. Nothing here discovers connectors or calls Fly.
async function fixture(t, failAt) {
  const root = await mkdtemp(join(tmpdir(), 'patchmas-judge-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const owner = { runId: luna.runId }
  await saveJSON(join(root, 'rudy'), 'latest', owner)
  await saveJSON(root, 'current-flight', owner)
  const calls = []
  const visit = name => {
    calls.push(name)
    if (name === failAt) throw Error('Synthetic connector timeout')
  }
  let clock = initial
  let archived
  const restart = () => createJudge({
    root, now: () => clock,
    github: async repair => {
      visit('github')
      assert.equal(repair, luna.fly.connector.reviewedCommit)
      return structuredClone(luna.fly.connector)
    },
    pinecone: async candidate => {
      visit('pinecone')
      assert.equal(candidate.tag, versions[1].tag)
      return structuredClone(luna.partners.pinecone)
    },
    openai: async (dir, id, candidate, retrieval) => {
      visit('openai')
      assert.equal(candidate.tag, versions[1].tag)
      assert.deepEqual(retrieval, luna.partners.pinecone)
      return structuredClone(luna.planner)
    },
    box: async (id, document) => {
      visit('box')
      const data = Buffer.from(JSON.stringify(document, null, 2) + '\n')
      const sha256 = createHash('sha256').update(data).digest('hex')
      archived = { verified: true, bytes: data.length, sha256, checkedAt: luna.partners.box.checkedAt }
      return { ...luna.partners.box, ...archived, filename: 'patchmas-' + id + '-report.json' }
    }
  })
  async function verifyOwner() {
    for (const file of ['rudy/latest.json', 'current-flight.json']) {
      assert.deepEqual(JSON.parse(await readFile(join(root, file), 'utf8')), owner)
    }
  }
  return { judge: restart(), restart, calls, verifyOwner, archive: () => archived,
    advance: ms => { clock += ms } }
}

async function reserve(judge) {
  const { status, body } = await judge('/reserve', {})
  assert.equal(status, 200)
  assert.deepEqual(Object.keys(body), ['id'])
  assert.match(body.id, /^[0-9a-f-]{36}$/)
  return body.id
}

test('judge uses all four connectors once, returns public proof and leaves the owner review untouched', async t => {
  const { judge, calls, verifyOwner, archive } = await fixture(t)
  const id = await reserve(judge)
  const { model, risk, action, summary, checkedAt, usage } = luna.planner
  const choice = await judge('/plan', plan(id))
  assert.deepEqual(choice, { status: 200, body: { model, risk, action, summary } })
  assert.deepEqual(calls, ['github', 'pinecone', 'openai'])
  const result = await judge('/finish', finish(id))
  const p = luna.partners.pinecone
  assert.deepEqual(result, { status: 200, body: {
    github: { pull: 152183, merged: true, checkedAt: luna.fly.connector.checkedAt },
    pinecone: { caseCount: p.caseCount, score: p.match.score, checkedAt: p.checkedAt },
    planner: { model, risk, action, summary, checkedAt, usage },
    box: archive()
  } })
  await assert.rejects(judge('/plan', plan(id)))
  await assert.rejects(judge('/finish', finish(id)))
  assert.deepEqual(calls, ['github', 'pinecone', 'openai', 'box'])
  await verifyOwner()
})

test('judge rejects premature or altered proofs before the corresponding connector work', async t => {
  const { judge, calls } = await fixture(t)
  await assert.rejects(judge('/reserve', { prompt: 'unrequested' }))
  assert.deepEqual(calls, [])
  const id = await reserve(judge)
  await assert.rejects(judge('/finish', finish(id)))
  const changed = structuredClone(versions.slice(0, 2))
  changed[1].outbox = 1
  await assert.rejects(judge('/plan', { id, proof: digest(changed) }))
  assert.ok(!calls.includes('openai') && !calls.includes('box'))
})

test('an unconfirmed cleanup cannot be archived', async t => {
  const { judge, calls } = await fixture(t)
  const id = await reserve(judge)
  await judge('/plan', plan(id))
  await assert.rejects(judge('/finish', { id, proof: digest({ versions, cleaned: false }) }))
  assert.deepEqual(calls, ['github', 'pinecone', 'openai'])
})

test('simultaneous copies of a plan or archive request cannot double spend a reservation', async t => {
  const { judge, calls } = await fixture(t)
  const id = await reserve(judge)
  for (const [operation, proof] of [['/plan', plan(id)], ['/finish', finish(id)]]) {
    const submit = () => judge(operation, proof)
    const results = await Promise.allSettled([submit(), submit()])
    assert.equal(results.filter(r => r.value?.status === 200).length, 1)
  }
  assert.deepEqual(calls, ['github', 'pinecone', 'openai', 'box'])
})

for (const provider of ['openai', 'box']) {
  test(provider + ' timeout cannot retry or reset the cooldown on restart', async t => {
    const { judge, restart, advance, calls, verifyOwner } = await fixture(t, provider)
    const id = await reserve(judge)
    if (provider === 'box') await judge('/plan', plan(id))
    const request = provider === 'box' ? ['/finish', finish(id)] : ['/plan', plan(id)]
    await assert.rejects(judge(...request))
    await assert.rejects(judge(...request))
    advance(1000)
    const recovered = restart()
    await assert.rejects(recovered(...request))
    assert.deepEqual(await recovered('/reserve', {}), { status: 429, body: { retryAfter: 599 } })
    assert.deepEqual(calls, provider === 'box'
      ? ['github', 'pinecone', 'openai', 'box'] : ['github', 'pinecone', 'openai'])
    await verifyOwner()
  })
}
