import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Sprites } from '../lib/sprites.mjs'
import { SimulatedSprites } from '../lib/simulator.mjs'
import { names, variants } from '../lib/state.mjs'
import { verifyRestore } from '../lib/restore.mjs'

const run = 'abcde12345'
const [seed, a, b] = names(run)
const state = variants()
const path = name => '/v1/sprites/' + name

async function lab(t) {
  const folder = await mkdtemp(join(tmpdir(), 'acl-sprites-test-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const sim = new SimulatedSprites(folder, run)
  const overrides = new Map()
  const transport = async (url, init) => {
    const req = new Request(url, init)
    assert.equal(req.headers.get('Sprites-Api-Version'), '2026-12-01')
    assert.equal(req.headers.has('Authorization'), false)
    const route = new URL(url).pathname
    if (route.endsWith('/exec')) {
      assert.deepEqual(await req.json(), {
        argv: ['/bin/cat', '--', '/home/sprite/lab-state.json'],
        stream: false, output_encoding: 'base64', max_output_bytes: 1048576, timeout_ms: 30000
      })
    }
    const response = await sim.fetch(url, init)
    const replace = overrides.get(init.method + ' ' + route)
    return replace ? replace(response) : response
  }
  const client = new Sprites({ fetch: transport, organization: sim.organization })
  return { client, sim, overrides }
}

test('a cold seed receives deny-all before use, and both forks inherit the saved state', async t => {
  const { client, sim } = await lab(t)
  assert.equal((await client.create(seed)).status, 'cold')
  await client.write(seed, state.seed)
  assert.deepEqual(sim.trace.filter(r => r.method !== 'GET'), [
    { method: 'POST', path: '/v1/sprites' },
    { method: 'POST', path: path(seed) + '/policy/network' },
    { method: 'PUT', path: path(seed) + '/fs/write' }
  ])
  assert.equal((await client.checkpoint(seed, 'v1')).id, 'v1')
  await client.fork(seed, 'v1', a)
  await client.write(a, state.a)
  await client.write(seed, state.b)
  await client.fork(seed, 'v1', b)
  assert.deepEqual(await client.read(b), state.seed)
  await client.write(b, state.b)
  await client.write(seed, state.seed)
  for (const [name, expected] of [[a, state.a], [b, state.b], [seed, state.seed]]) {
    assert.deepEqual(await client.read(name), expected)
  }
  assert.deepEqual(await client.cleanup(), [b, a, seed])
  assert.deepEqual(await sim.load(), { sprites: {}, checkpoints: {} })
  assert.deepEqual(await client.cleanup(), [])
})

test('one Sprite preserves the edit across a cold stop and restores the original without a fork', async t => {
  const { client, sim } = await lab(t)
  const events={}
  await verifyRestore(client,seed,(key,details)=>{events[key]=details})
  assert.equal(events.stop.status,'cold')
  assert.equal(events.edited.sha256,events.reopened.sha256)
  assert.notEqual(events.initial.sha256,events.edited.sha256)
  assert.equal(events.restored.sha256,events.initial.sha256)
  assert.equal(events.deleteCheckpoint.remaining,0)
  assert.equal(events.deleteSprite.name,seed)
  assert.equal(sim.trace.filter(r=>r.path==='/v1/sprites').length,1)
  assert.equal(sim.trace.some(r=>r.path.endsWith('/fork')),false)
  assert.deepEqual(await sim.load(), {sprites:{},checkpoints:{}})
})

test('checkpoint completion needs a new, unique matching record regardless of progress text', async t => {
  const {client,overrides}=await lab(t)
  await client.create(seed)
  await client.write(seed,state.seed)
  overrides.set('POST '+path(seed)+'/checkpoint',()=>Response.json({type:'complete'}))
  assert.equal((await client.checkpoint(seed,'v1')).id,'v1')
  await assert.rejects(client.checkpoint(seed,'v1'),/fresh checkpoint list/)
  await client.cleanup()
})

test('a checkpoint without a valid creation time cannot be registered', async t => {
  for (const create_time of [undefined, 'invalid']) {
    const { client, overrides } = await lab(t)
    await client.create(seed)
    await client.write(seed, state.seed)
    const meta = { id: 'v1', create_time }
    let first = true
    overrides.set('GET ' + path(seed) + '/checkpoints', () => {
      const rows = first ? [] : [meta]
      first = false
      return Response.json(rows)
    })
    overrides.set('GET ' + path(seed) + '/checkpoints/v1', () => Response.json(meta))
    await assert.rejects(client.checkpoint(seed, 'v1'), /Checkpoint metadata mismatch/)
    await assert.rejects(client.restore(seed, 'v1'), /Unowned/)
    await client.cleanup()
  }
})

test('a replaced v1 blocks both restore and deletion before either mutation', async t => {
  const { client, sim, overrides } = await lab(t)
  await client.create(seed)
  await client.write(seed, state.seed)
  const saved = await client.checkpoint(seed, 'v1')
  const start = sim.trace.length
  const changed = new Date(Date.parse(saved.create_time) + 1000).toISOString()
  overrides.set('GET ' + path(seed) + '/checkpoints/v1',
    () => Response.json({ ...saved, create_time: changed }))
  await assert.rejects(client.restore(seed, 'v1'), /Checkpoint identity changed/)
  await assert.rejects(client.removeCheckpoint(seed, 'v1'), /Checkpoint identity changed/)
  assert.ok(sim.trace.slice(start).every(r => r.method === 'GET'))
  overrides.clear()
  await client.removeCheckpoint(seed, 'v1')
  assert.deepEqual(await client.cleanup(), [seed])
})

test('the Fly lifecycle sequence remains readable when completion follows the checkpoint ID', async t => {
  const {client,overrides}=await lab(t)
  const responses={
    '/checkpoint':[{type:'info',data:'  ID: v1'},{type:'complete'}],
    '/stop':[{type:'sprite_status'},{type:'sprite_stopped',name:seed,status:'stopped'}],
    '/restore':[{type:'sprite_status'},{type:'restore'}]
  }
  for(const [route,events] of Object.entries(responses)){
    overrides.set('POST '+path(seed)+route,()=>
      new Response(events.map(e=>JSON.stringify(e)).join('\n')+'\n'))
  }
  const steps=[]
  await verifyRestore(client,seed,step=>steps.push(step))
  assert.deepEqual(steps.slice(-4),['restore','restored','deleteCheckpoint','deleteSprite'])
})

test('a checkpoint with a stream error, contradictory ID or missing list entry cannot be used', async t => {
  for (const event of [{type:'error',error:'stopped'},{type:'info',data:'  ID: v2'},
    {type:'complete'},{type:'sprite_status'},{type:'checkpoint',checkpoint_id:'v3'}]) {
    const {client,overrides}=await lab(t)
    await client.create(seed)
    await client.write(seed,state.seed)
    overrides.set('POST '+path(seed)+'/checkpoint',()=>Response.json(event))
    if(event.type==='complete') overrides.set('GET '+path(seed)+'/checkpoints',()=>Response.json([]))
    await assert.rejects(client.checkpoint(seed,'v1'),/checkpoint/i)
    await assert.rejects(client.restore(seed,'v1'),/Unowned/)
    await client.cleanup()
  }
})

test('failed checkpoint diagnostics retain event types only',async t=>{
  const {client,overrides}=await lab(t)
  await client.create(seed)
  await client.write(seed,state.seed)
  overrides.set('POST '+path(seed)+'/checkpoint',()=>new Response(
    '{"type":"info","data":"private sample"}\n{"type":"error","error":"private sample"}\n'))
  await assert.rejects(client.checkpoint(seed,'v1'),err=>
    err.message.includes('(info, error)') && !err.message.includes('private sample'))
  await client.cleanup()
})

test('a failed restore aborts verification and releases only the new Sprite', async t => {
  const {client,sim,overrides}=await lab(t)
  await assert.rejects(client.restore(seed,'v1'),/Unowned/)
  await assert.rejects(client.removeCheckpoint(seed,'v1'),/Unowned/)
  assert.equal(sim.trace.length,0)
  overrides.set('POST '+path(seed)+'/restore',()=>Response.json({type:'error'}))
  const steps=[]
  await assert.rejects(verifyRestore(client,seed,step=>steps.push(step)),/restore stream/)
  assert.deepEqual(steps.slice(-2),['reopened','deleteSprite'])
  assert.deepEqual(await sim.load(), {sprites:{},checkpoints:{}})
})

test('invalid inputs and unowned names never reach the transport', async t => {
  const { client, sim } = await lab(t)
  assert.throws(() => new Sprites({ organization: sim.organization }), /transport/)
  await assert.rejects(client.create('../a'), /Invalid lab name/)
  await assert.rejects(client.read(seed), /Unowned/)
  await assert.rejects(client.write(seed, { ...state.seed, extra: true }), /Orchard/)
  await assert.rejects(client.checkpoint(seed, 'v2'), /checkpoint/)
  await assert.rejects(client.fork(seed, 'v1', 'acl-0123456789-a'), /fork/)
  assert.equal(sim.trace.length, 0)
})

test('a conflicting create cannot claim or delete an existing seed', async t => {
  const { client, sim } = await lab(t)
  await client.create(seed)
  const other = new Sprites({ fetch: sim.fetch, organization: sim.organization })
  await assert.rejects(other.create(seed), /409/)
  assert.deepEqual(await other.cleanup(), [])
  assert.deepEqual(await client.cleanup(), [seed])
})

test('stale policy, grants or metadata block use before any write, fork or exec', async t => {
  const { client, sim, overrides } = await lab(t)
  await client.create(seed)
  await client.write(seed, state.seed)
  await client.checkpoint(seed, 'v1')
  const start = sim.trace.length
  const meta = (await sim.load()).sprites[seed].meta
  for (const [suffix, value] of [
    ['/policy/network', { rules: [] }],
    ['/policy/network', { rules: [{ domain: '*', action: 'deny' }, { include: 'defaults' }] }],
    ['/automations', { data: [{ enabled: true }] }],
    ['/service-grants', { data: { source: [{}], target: [] } }],
    ['/service-grants', { data: { source: [], target: [{}] } }],
    ['', { ...meta, labels: ['shared'] }],
    ['', { ...meta, services: { extra: {} } }],
    ['', { ...meta, url_settings: { auth: 'public' } }],
    ['', { ...meta, config: {ephemeral_disk:true} }],
    ['', { ...meta, backend: 'sprites_1' }]
  ]) {
    overrides.set('GET ' + path(seed) + suffix, () => Response.json(value))
    await assert.rejects(client.read(seed))
    await assert.rejects(client.write(seed, state.a))
    await assert.rejects(client.fork(seed, 'v1', a))
    overrides.clear()
  }
  assert.ok(sim.trace.slice(start).every(r => r.method === 'GET'))
})

test('a fork failing its first inspection remains tracked for cleanup', async t => {
  const { client, sim, overrides } = await lab(t)
  await client.create(seed)
  await client.write(seed, state.seed)
  await client.checkpoint(seed, 'v1')
  overrides.set('GET ' + path(a) + '/policy/network', () => Response.json({ rules: [] }))
  await assert.rejects(client.fork(seed, 'v1', a), /egress/)
  assert.deepEqual(await client.cleanup(), [a, seed])
  assert.deepEqual((await sim.load()).sprites, {})
})

test('HTTP 200 cannot hide failed, malformed, incomplete or unexpected reads', async t => {
  const { client, overrides } = await lab(t)
  await client.create(seed)
  await client.write(seed, state.seed)
  const done = { type: 'exec', exit_status: 0, encoding: 'base64',
    stdout: Buffer.from(JSON.stringify(state.seed)).toString('base64') }
  for (const events of [
    [{ type: 'exec_status' }],
    [{ type: 'error' }, done],
    [{ ...done, exit_status: 1 }],
    [{ ...done, truncated: true }],
    [{ ...done, lossy: true }],
    [{ ...done, stdout: done.stdout + '!' }],
    [{ ...done, stdout: Buffer.from('{}').toString('base64') }]
  ]) {
    overrides.set('POST ' + path(seed) + '/exec',
      () => new Response(events.map(e => JSON.stringify(e)).join('\n')))
    await assert.rejects(client.read(seed))
  }
})

test('cleanup checks identity, continues after refusals and retries only outstanding names', async t => {
  const { client, sim, overrides } = await lab(t)
  await client.create(seed)
  await client.write(seed, state.seed)
  await client.checkpoint(seed, 'v1')
  await client.fork(seed, 'v1', a)
  await client.fork(seed, 'v1', b)
  for (const [name, change] of [[b, { id: 'replacement' }], [a, { organization: 'different' }]]) {
    overrides.set('GET ' + path(name), async res => Response.json({ ...await res.json(), ...change }))
  }
  await assert.rejects(client.cleanup(), err => err instanceof AggregateError && err.errors.length === 2)
  assert.deepEqual(sim.trace.filter(r => r.method === 'DELETE'), [{ method: 'DELETE', path: path(seed) }])
  overrides.clear()
  assert.deepEqual(await client.cleanup(), [b, a])
})
