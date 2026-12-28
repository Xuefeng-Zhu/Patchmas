import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { replay } from '../lib/replay.mjs'
import { SimulatedSprites } from '../lib/simulator.mjs'
import { Sprites } from '../lib/sprites.mjs'
import { digest, names, variants } from '../lib/state.mjs'

const run = '0123456789'
const [name] = names(run)
const {seed, a, b} = variants()

async function setup(t, intercept) {
  const folder = await mkdtemp(join(tmpdir(), 'acl-replay-'))
  t.after(() => rm(folder, {recursive:true, force:true}))
  const sim = new SimulatedSprites(folder, run)
  const events = []
  const calls = []
  const fetch = async (url, init) => {
    const route = new URL(url).pathname.replace('/v1/sprites/' + name, '')
    calls.push(init.method + ' ' + route)
    return intercept?.(route, init) ?? sim.fetch(url, init)
  }
  const client = new Sprites({fetch, organization:sim.organization})
  const record = (step, details) => events.push({step, ...details})
  return {sim, events, calls, start:() => replay(client, name, record)}
}

test('one checkpoint supports two independent sequential edits and a final reset', async t => {
  const {sim, events, calls, start} = await setup(t)
  await start()
  assert.deepEqual(events.map(e => e.step), [
    'create', 'write', 'initial', 'checkpoint', 'restoreA', 'beforeA', 'writeA', 'afterA',
    'restoreB', 'beforeB', 'writeB', 'afterB', 'restoreFinal', 'final', 'deleteCheckpoint', 'deleteSprite'
  ])
  const reads = events.filter(e => e.sha256)
  assert.deepEqual(reads.map(({step, ...details}) => details),
    [seed, seed, a, seed, b, seed].map(state => ({
      bytes:Buffer.byteLength(JSON.stringify(state)), sha256:digest(state), equal:true
    })))
  assert.deepEqual(events.filter(e => e.id).map(e => e.id), ['v1','v1','v1','v1'])
  assert.deepEqual(calls.filter(c => !c.startsWith('GET ')), [
    'POST /v1/sprites', 'POST /policy/network', 'PUT /fs/write', 'POST /exec', 'POST /checkpoint',
    'POST /restore', 'POST /exec', 'PUT /fs/write', 'POST /exec',
    'POST /restore', 'POST /exec', 'PUT /fs/write', 'POST /exec',
    'POST /restore', 'POST /exec', 'DELETE /checkpoints/v1', 'DELETE '
  ])
  assert.equal(calls[calls.indexOf('DELETE /checkpoints/v1') + 1], 'GET /checkpoints')
  assert.deepEqual(events.slice(-2), [{step:'deleteCheckpoint', remaining:0}, {step:'deleteSprite', name}])
  assert.deepEqual(await sim.load(), {sprites:{}, checkpoints:{}})
})

test('HTTP 200 restore leaving A on disk fails before writing B', async t => {
  let restores = 0
  const {sim, events, calls, start} = await setup(t, route => {
    if (route === '/restore' && ++restores === 2) return Response.json({type:'restore'})
  })
  await assert.rejects(start(), /Unexpected state at beforeB/)
  assert.equal(calls.filter(c => c === 'PUT /fs/write').length, 2)
  assert.equal(events.at(-2).equal, false)
  assert.equal(events.at(-2).sha256, digest(a))
  assert.deepEqual(events.at(-1), {step:'deleteSprite', name})
  assert.deepEqual(await sim.load(), {sprites:{}, checkpoints:{}})
})

test('initial read failure cleans up without taking a checkpoint', async t => {
  const {sim, calls, events, start} = await setup(t, route => {
    if (route === '/exec') return new Response(null, {status:503})
  })
  await assert.rejects(start(), /HTTP 503/)
  assert.ok(!calls.includes('POST /checkpoint'))
  assert.deepEqual(events.map(e => e.step), ['create', 'write', 'deleteSprite'])
  assert.deepEqual(await sim.load(), {sprites:{}, checkpoints:{}})
})

test('a conflicting name never authorizes deletion of a preexisting Sprite', async t => {
  const {sim, calls, start} = await setup(t)
  const owner = new Sprites({fetch:sim.fetch, organization:sim.organization})
  await owner.create(name)
  await assert.rejects(start(), /HTTP 409/)
  assert.deepEqual(calls, ['POST /v1/sprites'])
  assert.ok((await sim.load()).sprites[name])
  await owner.cleanup()
})
