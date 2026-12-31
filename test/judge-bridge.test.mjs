import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {judgeBridge} from '../demo/bridge.mjs'
import {createDemoServer} from '../demo/server.mjs'
import {createJudge} from '../lib/judge-service.mjs'
import {choosePlan} from '../lib/planner.mjs'
import luna from '../data/fly-luna.shared.json' with {type:'json'}

for(const hold of [false,true])test('public file tasks follow the private plan and cache only complete evidence, hold='+hold,async t=>{
  const root=await mkdtemp(join(tmpdir(),'patchmas-link-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const now=()=>Date.parse('2026-12-31T21:00:00Z')
  let calls=0, reports=0
  const options={root:join(root,'private'),now,
    github:async()=>luna.fly.connector, pinecone:async()=>luna.partners.pinecone,
    openai:async(dir,id,candidate,pc)=>{
      calls++
      if(!hold)return luna.planner
      const text=JSON.stringify({outcome:'uncertain_hold_for_review',summary:'The evidence requires review.'})
      return choosePlan(candidate,pc,async()=>Response.json({model:'gpt-6-luna',status:'completed',
        output:[{type:'message',status:'completed',role:'assistant',content:[{type:'output_text',text}]}],
        usage:{input_tokens:315,output_tokens:30}}))
    },
    box:async(id,document)=>{
      reports++
      assert.equal(document.cleaned,true)
      assert.equal(document.versions.length,hold?2:3)
      assert.equal(document.recommendation,hold?null:'v0.23.2')
      const body=Buffer.from(JSON.stringify(document,null,2)+'\n')
      return {verified:true,bytes:body.length,sha256:createHash('sha256').update(body).digest('hex'),checkedAt:'2026-12-31T21:00:10.123Z'}
    }}
  function restart() {
    const dispatch=createJudge(options)
    return judgeBridge({root:join(root,'demo'),now,request:(url,params)=>
      url==='/ready'?{status:200,body:{ready:true}}:dispatch(url,params)})
  }
  const prepare=restart(), events=[]
  const {run}=await prepare()
  const result=await run(event=>events.push(event))
  assert.equal(result.cached,false)
  assert.deepEqual(events.map(e=>e.step),['seed','baseline','candidate','planning','plan',...hold?[]:['fixed'],'cleanup'])
  assert.equal(result.recommendation,hold?null:'v0.23.2')
  assert.equal(result.connected.planner.action,hold?'hold_for_review':'test_repair')
  assert.doesNotMatch(JSON.stringify(result),/sprite\.internal|\.state|inputSha256|gateway|folderId|filename|subject/)
  for(const bridge of [prepare,restart()]){
    const cached=await bridge()
    assert.deepEqual(cached.result,{...result,cached:true,events})
  }
  assert.equal(calls,1)
  assert.equal(reports,1)
})

test('only a fixed browser action reaches the judge and busy or limited responses cannot start work',async()=>{
  const origin='https://demo.sprites.app'
  let count=0
  const wait=Promise.withResolvers()
  const server=createDemoServer({origin,home:'home',replay:'replay',judge:async()=>{
    count++
    await wait.promise
    return {retryAfter:600}
  }})
  function post(url='/judge',headers={}) {
    const done=Promise.withResolvers()
    const res={writeHead(status,h){this.status=status;this.headers=h},end(){this.writableEnded=true;done.resolve(this)}}
    server.emit('request',{url,method:'POST',headers:{origin,'x-patchmas':'judge',...headers}},res)
    return done.promise
  }
  assert.equal((await post('/judge?release=other')).status,404)
  assert.equal((await post('/judge',{origin:'https://other.invalid'})).status,403)
  assert.equal((await post('/judge',{'content-length':'7'})).status,400)
  assert.equal((await post('/judge',{'x-patchmas':'check'})).status,403)
  const first=post()
  assert.equal((await post()).status,429)
  wait.resolve()
  const limited=await first
  assert.equal(limited.status,429)
  assert.equal(limited.headers['Retry-After'],600)
  assert.equal(count,1)
})
