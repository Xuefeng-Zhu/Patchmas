import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { SimulatedSprites } from '../lib/simulator.mjs'
import { names, loadJSON, saveJSON, variants } from '../lib/state.mjs'
import { disposableSmoke, readLocal, runLocal } from '../lib/rehearsal.mjs'

async function folder(t) {
  const path=await mkdtemp(join(tmpdir(),'orchard-'))
  t.after(()=>rm(path,{recursive:true,force:true}))
  return path
}
test('an independent reader verifies a saved run and a second run leaves it intact',async t=>{
  const root=await folder(t)
  assert.equal(await readLocal(root),null)
  const first=await runLocal(root)
  const second=await runLocal(root)
  assert.notEqual(first.run,second.run)
  assert.deepEqual(first.hashes,second.hashes)
  assert.equal(new Set(Object.values(first.hashes)).size,3)
  assert.deepEqual((await readLocal(root,first.run)).state,variants())
  assert.equal((await readLocal(root)).run,second.run)
  assert.equal(first.checks.length,7)
})
test('an altered branch, checkpoint or receipt fails the saved-state verification',async t=>{
  const root=await folder(t)
  const {run}=await runLocal(root)
  const [seed,a,b]=names(run)
  const dir=join(root,run)
  const disk=await loadJSON(dir,'disk')
  const bad=structuredClone(disk)
  bad.sprites[b].state=bad.sprites[a].state
  await saveJSON(dir,'disk',bad)
  await assert.rejects(readLocal(root),/branch persistence/)
  const altered=structuredClone(disk)
  altered.checkpoints[seed].state.preferences.units='other'
  await saveJSON(dir,'disk',altered)
  await assert.rejects(readLocal(root),/checkpoint persistence/)
  await saveJSON(dir,'disk',disk)
  const receipt=await loadJSON(dir,'receipt')
  receipt.checks.pop()
  await saveJSON(dir,'receipt',receipt)
  await assert.rejects(readLocal(root),/recorded steps/)
})
test('a disposable run cleans all its own simulated resources, even after read failure',async t=>{
  const root=await folder(t)
  for(const fail of [false,true]){
    const run='0102030405'
    const sim=new SimulatedSprites(root,run)
    const fetch=async (url,init)=>{
      if(fail && url.endsWith('-b/exec'))return new Response('unavailable',{status:503})
      return sim.fetch(url,init)
    }
    const task=disposableSmoke({fetch,organization:sim.organization},run)
    if(fail)await assert.rejects(task,/503/)
    else assert.equal((await task).checks.length,7)
    assert.deepEqual(await sim.load(),{sprites:{},checkpoints:{}})
  }
})
test('recording has explicit provenance and retains the observed distinction between storage and recall',async ()=>{
  const data=JSON.parse(await readFile(new URL('../data/recorded.json',import.meta.url)))
  assert.equal(data.provenance.platform,'Sandcovery')
  assert.equal(data.provenance.measuredOnFly,false)
  assert.equal(data.provenance.samplesPerRelease,1)
  assert.deepEqual(data.releases.map(r=>r.storagePassed),[2,2,2])
  assert.deepEqual(data.releases.map(r=>r.ruleRecalled),[true,false,true])
  assert.deepEqual(data.releases.map(r=>r.sessionEndWrites),[1,0,1])
})
