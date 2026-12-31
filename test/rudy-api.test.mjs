import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { server } from '../server.mjs'
import { currentReport } from '../lib/report.mjs'

// Exercise the loopback handler directly. Decisions stay in a fresh test folder.
async function workspace(t) {
  const folder=await mkdtemp(join(tmpdir(),'patchmas-rudy-'))
  t.after(()=>rm(folder,{recursive:true,force:true}))
  return function open(){
    const app=server(folder)
    return function call(method,path='',runId,extra={}){
      const host='127.0.0.1:4317'
      const headers={host,origin:'http://'+host,'x-lab-mode':'local',...extra}
      if(runId)headers['x-rudy-run']=runId
      return new Promise(resolve=>{
        app.emit('request',{method,url:'/api/rudy'+path,socket:{localPort:4317},headers},{
          writeHead(status,headers){this.status=status;this.headers=headers},
          end(body){resolve({status:this.status,headers:this.headers,body:JSON.parse(body)})}
        })
      })
    }
  }
}

test('Rudy leaves the pinned repair pending and records only the explicit choice for this run',async t=>{
  const open=await workspace(t)
  const call=open()
  const empty=await call('GET')
  assert.equal(empty.status,200)
  assert.equal(empty.body,null)
  const {report}=await currentReport()
  let previous
  for(const choice of ['approve','hold']){
    const {status,body:run}=await call('POST')
    assert.equal(status,201)
    assert.ok(run.runId)
    assert.notEqual(run.runId,previous)
    assert.equal(run.decision,null)
    assert.equal(run.applied,false)
    assert.equal(run.recommendation.role,'fixed')
    assert.equal(run.recommendation.tag,'v0.23.2')
    assert.equal(run.recommendation.commit,report.fixed.commit)
    assert.equal((await call('POST','/'+choice)).status,409)
    if(previous)assert.equal((await call('POST','/approve',previous)).status,409)
    const pending=await open()('GET')
    assert.equal(pending.status,200)
    assert.equal(pending.headers['Cache-Control'],'no-store')
    assert.deepEqual(pending.body,run)
    const saved=await call('POST','/'+choice,run.runId)
    assert.equal(saved.status,200)
    assert.equal(saved.body.decision.choice,choice)
    assert.equal(saved.body.runId,run.runId)
    assert.equal(saved.body.applied,false)
    assert.deepEqual(saved.body.recommendation,run.recommendation)
    for(const path of ['/approve','/hold']){
      assert.equal((await call('POST',path,run.runId)).status,409)
    }
    assert.deepEqual((await open()('GET')).body,saved.body)
    previous=run.runId
  }
})

test('Rudy only accepts empty local POSTs and never changes the run on invalid requests',async t=>{
  const open=await workspace(t)
  const call=open()
  const {body:run}=await call('POST')
  for(const path of ['','/approve','/hold']){
    for(const extra of [
      {host:'localhost:4317'}, {origin:'https://example.invalid'}, {origin:undefined},
      {'x-lab-mode':undefined}, {'x-lab-mode':'remote'}, {'content-length':'1'}, {'transfer-encoding':'chunked'}
    ]){
      assert.equal((await call('POST',path,run.runId,extra)).status,403)
    }
    for(const method of ['PUT','DELETE','PATCH',...(path?['GET']:[])]){
      assert.equal((await call(method,path,run.runId)).status,405)
    }
  }
  assert.equal((await call('GET','',null,{origin:'https://example.invalid'})).status,403)
  assert.deepEqual((await open()('GET')).body,run)
})

test('simultaneous decisions cannot both commit',async t=>{
  const open=await workspace(t)
  const call=open()
  const {body:run}=await call('POST')
  const results=await Promise.all(['approve','hold'].map(choice=>call('POST','/'+choice,run.runId)))
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  const winner=results.find(r=>r.status===200)
  assert.equal(winner.body.applied,false)
  assert.equal(winner.body.decision.choice,results[0]===winner?'approve':'hold')
  assert.deepEqual((await open()('GET')).body,winner.body)
})
