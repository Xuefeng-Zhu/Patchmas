import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {currentReport,buildReport} from '../lib/report.mjs'
import {server} from '../server.mjs'

test('the Markdown artifact and API data derive from the same immutable summary',async()=>{
  const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
  const {record,report,markdown}=await currentReport()
  assert.equal(report.sourceSha256,createHash('sha256').update(raw).digest('hex'))
  assert.notEqual(report.sourceSha256,record.fixture.sha256)
  assert.equal(report.applied,false)
  assert.equal(report.baseline.checks.find(c=>c.id==='profile').status,'warning')
  assert.deepEqual(report.candidate.regressions,['write','rule'])
  assert.equal(report.fixed.checks.length,7)
  assert.ok(report.fixed.checks.every(c=>c.status==='pass' && c.impact===null))
  assert.equal(markdown,await readFile(new URL('../reports/upgrade-risk.md',import.meta.url),'utf8'))
  assert.match(markdown,/^# Patchmas · Hermes upgrade risk report/)
  for(const snippet of ['NO-GO','v0.23.2',record.fixture.rule,'Sandcovery','memory_caller_profile_unresolved',
    'No model','full gateway health',report.sourceSha256,record.fixture.sha256,...record.releases.map(r=>r.commit)]){
    assert.ok(markdown.includes(snippet),snippet)
  }
  assert.doesNotMatch(markdown,/trialUsed|acl-[a-z0-9]{10}-seed|billingCheckedAt|reviewForm/)
})

test('unreliable release identities and evidence cannot produce a repair recommendation',async()=>{
  const {record}=await currentReport()
  for (const change of [
    r=>r.provenance.measuredOnFly=true,
    r=>r.provenance.samplesPerRelease=0,
    r=>r.releases[2].commit=r.releases[1].commit,
    r=>r.releases[2].newSession=r.fixture.oldSession,
    r=>r.releases[2].tag='v0.22.3',
    r=>r.releases[2].refusal='contradicts_write',
    r=>r.releases.push({...r.releases[2]}),
    r=>r.releases.pop()
  ]){
    const input=structuredClone(record)
    change(input)
    const {report,markdown}=buildReport(JSON.stringify(input))
    assert.equal(report.fixed.decision,'REVIEW')
    assert.equal(report.recommendedTag,null)
    assert.doesNotMatch(markdown,/Review v0\.23\.2 instead/)
  }
})

// Exercise the actual request handler without starting another listener.
for(const [url,expected] of [
  ['/api/report',currentReport],
  ['/api/replay',async()=>JSON.parse(await readFile(new URL('../data/fly-replay.shared.json',import.meta.url),'utf8'))]
]) test(`${url} is read only and restricted to the loopback origin`,async()=>{
  const app=server()
  function call(method,origin){
    return new Promise(resolve=>{
      const request={method,url,socket:{localPort:4317},headers:{host:'127.0.0.1:4317',origin}}
      const response={writeHead(status,headers){this.status=status;this.headers=headers},
        end(body){resolve({status:this.status,headers:this.headers,body:JSON.parse(body)})}}
      app.emit('request',request,response)
    })
  }
  const got=await call('GET')
  assert.equal(got.status,200)
  assert.equal(got.headers['Cache-Control'],'no-store')
  assert.deepEqual(got.body,await expected())
  for(const method of ['POST','PUT','PATCH','DELETE']) assert.equal((await call(method)).status,405)
  assert.equal((await call('GET','https://example.invalid')).status,403)
})
