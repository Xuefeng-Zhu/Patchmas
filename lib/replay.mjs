import { digest, variants } from './state.mjs'

// Sequential edits on one disk. No fork or simultaneous branch isolation is implied.
export async function replay(client, name, record) {
  const {seed, a, b} = variants()
  const id = 'v1'

  async function write(step, state) {
    const {size} = await client.write(name, state)
    record(step, {bytes:size})
  }

  async function read(step, expected) {
    const actual = await client.read(name)
    const sha256 = digest(actual)
    const equal = sha256 === digest(expected)
    record(step, {bytes:Buffer.byteLength(JSON.stringify(actual)), sha256, equal})
    if (!equal) throw new Error('Unexpected state at ' + step)
    return actual
  }

  async function restore(step, readStep) {
    await client.restore(name, id)
    record(step, {id})
    return read(readStep, seed)
  }

  try {
    const s = await client.create(name)
    record('create', {status:s.status, backend:s.backend, auth:s.url_settings.auth,
      labels:s.labels.length, egress:'deny', serviceGrants:0, automations:0})
    await write('write', seed)
    await read('initial', seed)
    const checkpoint = await client.checkpoint(name, id)
    record('checkpoint', {id:checkpoint.id, created:checkpoint.create_time})

    const first = await restore('restoreA', 'beforeA')
    first.tasks[0].done = true
    await write('writeA', first)
    await read('afterA', a)

    const second = await restore('restoreB', 'beforeB')
    second.preferences.layout = 'board'
    await write('writeB', second)
    await read('afterB', b)

    await restore('restoreFinal', 'final')
    await client.removeCheckpoint(name, id)
    record('deleteCheckpoint', {remaining:0})
  } finally {
    const deleted = await client.cleanup()
    if (deleted.length === 1 && deleted[0] === name) record('deleteSprite', {name})
  }
}
