import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { draftProbe } from '../lib/draft-probe.mjs'
import { advance, flightEvidence } from '../lib/flight.mjs'
import { latestRun, startRun } from '../lib/rudy-store.mjs'
import { upstream } from '../lib/upstream.mjs'
import { server } from '../server.mjs'

// Synthetic receipts only. All connector discovery, HTTP and worker replies are fakes.
const raw = await readFile(new URL('../data/recorded.json', import.meta.url))
const { releases, sources } = JSON.parse(raw)
const repair = releases[2].commit
const merge = 'a'.repeat(40)
const at = '2026-12-31T01:00:00.000Z'
const proof = { provider:'github', pull:152183, merged:true, mergeCommit:merge,
  ancestry:'unverified', reviewedCommit:repair, checkedAt:at }
const replies = releases.map(({ role, recall }, i) => {
  const probe = draftProbe(recall)
  const disk = { startSha256:probe.seedSha256, afterSha256:probe.afterSha256, repeatSha256:probe.repeatSha256 }
  return { role, variant:i===1?'utc':'both', probe, disk, restoredAt:at }
})
const cleanup = { restores:4, checkpoint:'v1', workerAbsent:true, seedSha256:replies[0].disk.startSha256,
  workerIdSha256:'b'.repeat(64), workerBundleSha256:'c'.repeat(64), finishedAt:at }

test('connector checks only the pinned public PR with one gateway GET',async()=>{
  const gateway = 'http://sprite.internal/v1/gateway/test'
  const repo = 'NousResearch/hermes-agent'
  const pr = { number:152183, html_url:sources.fix, merged:true, base:{repo:{full_name:repo}}, merge_commit_sha:merge }
  const discover = () => ({match:'connected', connector:{provider:'github',gateway_base_url:gateway}})
  const calls = []
  const fake = (...results) => async (url,opts) => {
    calls.push([url,opts.method,opts.redirect])
    return Response.json(results.shift())
  }
  const got = await upstream(repair,{discover,get:fake(pr)})
  assert.deepEqual({...got,checkedAt:at},proof)
  const base = gateway+'/repos/'+repo
  assert.deepEqual(calls,[[base+'/pulls/152183','GET','error']])
  await assert.rejects(upstream(repair,{discover:()=>({match:'none'}),get:fake()}),/unavailable/)
  await assert.rejects(upstream(repair,{discover,get:fake({...pr,merged:false})}),/could not be verified/)
  await assert.rejects(upstream(repair,{discover,get:fake({...pr,number:12})}),/could not be verified/)
  assert.equal(calls.length,3)
})

test('dispatch follows the observed failure and stops early for an unrelated failure or a good candidate',()=>{
  for(const [i,{role,variant}] of replies.entries()){
    assert.deepEqual(advance(raw,proof,replies.slice(0,i)),{next:{role,variant}})
  }
  assert.equal(advance(raw,proof,replies).analysis.recommendation.commit,repair)
  const record = JSON.parse(raw)
  const [,candidate,fixed] = record.releases
  candidate.refusal = 'different_failure'
  assert.equal(advance(JSON.stringify(record),proof,replies.slice(0,2)).analysis.recommendation,null)
  Object.assign(candidate,fixed,{ role:candidate.role, tag:candidate.tag,
    commit:candidate.commit, newSession:candidate.newSession })
  const good = [replies[0],{...replies[2],role:'candidate'}]
  assert.equal(advance(JSON.stringify(record),proof,good).analysis.recommendation.role,'candidate')
  assert.throws(()=>advance(JSON.stringify(record),proof,[...good,replies[2]]))
})

test('bad proof, reordered replies, changed worker output or incomplete cleanup cannot reach review',()=>{
  for(const bad of [{pull:1},{merged:false},{ancestry:'verified'},{reviewedCommit:merge},{checkedAt:'invalid'}]){
    assert.throws(()=>advance(raw,{...proof,...bad},[]))
  }
  assert.throws(()=>advance(raw,proof,replies.toReversed()))
  assert.throws(()=>advance(raw,proof,[{...replies[0],variant:'utc'}]))
  const changed = structuredClone(replies)
  changed[1].probe.passed = true
  assert.throws(()=>advance(raw,proof,changed),/Worker output/)
  for(const key of Object.keys(replies[0].disk)){
    const bad = structuredClone(replies)
    bad[2].disk[key] = '0'.repeat(64)
    assert.throws(()=>advance(raw,proof,bad),/disk digest/)
  }
  assert.throws(()=>flightEvidence(raw,proof,replies.slice(0,2),cleanup),/incomplete/)
  for(const bad of [{restores:3},{workerAbsent:false},{seedSha256:merge},{checkpoint:'v2'},
    {workerIdSha256:''},{workerBundleSha256:''},{finishedAt:'invalid'}]){
    assert.throws(()=>flightEvidence(raw,proof,replies,{...cleanup,...bad}))
  }
})

test('controller mode serves the verified receipt and records a human choice without launching work',async t=>{
  const root = await mkdtemp(join(tmpdir(),'patchmas-flight-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const run = await startRun(root,flightEvidence(raw,proof,replies,cleanup))
  assert.equal(run.decision,null)
  await assert.rejects(latestRun(root),/deployment/)
  const app = server(root,true)
  const call = (url,method='GET') => new Promise(resolve=>{
    const host = '127.0.0.1:4317'
    const headers = {host,origin:'http://'+host,'x-lab-mode':'local','x-rudy-run':run.runId}
    app.emit('request',{url,method,headers,socket:{localPort:4317}},{
      writeHead(status){this.status=status},
      end(body){resolve([this.status,JSON.parse(body)])}
    })
  })
  assert.deepEqual(await call('/api/context'),[200,{fly:true}])
  for(const args of [['/api/demo'],['/api/demo','POST'],['/api/rudy','POST'],['/api/context','POST']]){
    assert.equal((await call(...args))[0],405)
  }
  assert.deepEqual(await call('/api/rudy'),[200,run])
  const [status,reviewed] = await call('/api/rudy/approve','POST')
  assert.equal(status,200)
  assert.equal(reviewed.decision.choice,'approve')
  assert.deepEqual(reviewed.decision.target,run.recommendation)
  assert.equal(reviewed.applied,false)
  assert.deepEqual(await latestRun(root,true),reviewed)
})
