import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { checkFlight } from '../lib/flight.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')

test('the shared Fly rehearsal matches the recording and ends after cleanup, pending review',async()=>{
  const receipt = await readFile(new URL('../data/fly-p2.shared.json',import.meta.url))
  const raw = await readFile(new URL('../data/recorded.json',import.meta.url))
  assert.equal(hash(receipt),'07382b617249e17eeec3dd0dd04eae2f2830571c989c2f484f93913fabfde30e')
  const run = JSON.parse(receipt)
  const { runId, createdAt } = run
  assert.deepEqual(run,{runId,createdAt,...checkFlight(raw,run),decision:null})
  assert.equal(run.source.sha256,hash(raw))
  assert.equal(run.source.platform,'Sandcovery')
  assert.equal(run.applied,false)
  const { connector, cleanup, attempts } = run.fly
  assert.equal(connector.merged,true)
  assert.equal(connector.ancestry,'unverified')
  assert.equal(connector.reviewedCommit,run.recommendation.commit)
  assert.equal(cleanup.workerAbsent,true)
  assert.equal(cleanup.restores,4)
  const times = [connector.checkedAt,cleanup.createdAt,cleanup.checkpointCreatedAt,
    ...attempts.map(a=>a.restoredAt),cleanup.lastRestoreAt,cleanup.finishedAt,createdAt].map(Date.parse)
  for(let i=1;i<times.length;i++)assert.ok(times[i]>times[i-1],'out of order at event '+i)
  assert.deepEqual(attempts.map(a=>a.role),['baseline','candidate','fixed'])
  for(const [i,{disk}] of attempts.entries()){
    const {before,after,repeat} = run.attempts[i].probe
    assert.equal(disk.startSha256,cleanup.seedSha256)
    assert.equal(disk.startSha256,hash(JSON.stringify(before)))
    assert.equal(disk.afterSha256,hash(JSON.stringify(after)))
    assert.equal(disk.repeatSha256,hash(JSON.stringify(repeat)))
    assert.equal(disk.repeatSha256,disk.afterSha256)
  }
})
