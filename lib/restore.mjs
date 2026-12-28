import { digest, variants } from './state.mjs'

// One cold stop, one restore. The caller supplies the transport and records the
// provenance separately. No branch, agent, app or connector operations here.
export async function verifyRestore(client, name, record) {
  const {seed, a: edit}=variants()
  const checkRead = async (step, expected) => {
    const actual=await client.read(name)
    const sha256=digest(actual)
    const equal=sha256===digest(expected)
    record(step,{sha256,bytes:Buffer.byteLength(JSON.stringify(actual)),equal})
    if (!equal) throw new Error('Unexpected state at '+step)
  }
  try {
    const s=await client.create(name)
    record('create',{status:s.status,backend:s.backend,auth:s.url_settings.auth,
      labels:s.labels.length,egress:'deny',serviceGrants:0,automations:0})
    const written=await client.write(name,seed)
    record('write',{bytes:written.size})
    await checkRead('initial',seed)
    const v1=await client.checkpoint(name,'v1')
    record('checkpoint',{id:v1.id,created:v1.create_time})
    const changed=await client.write(name,edit)
    record('edit',{bytes:changed.size})
    await checkRead('edited',edit)
    record('stop',{status:await client.coldStop(name)})
    await checkRead('reopened',edit)
    await client.restore(name,'v1')
    record('restore',{id:'v1'})
    await checkRead('restored',seed)
    await client.removeCheckpoint(name,'v1')
    record('deleteCheckpoint',{remaining:0})
  } finally {
    const deleted=await client.cleanup()
    if (deleted.length===1 && deleted[0]===name) record('deleteSprite',{name})
  }
}
