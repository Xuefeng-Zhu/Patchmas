import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewServer } from '../fly/review.mjs'

const host='127.0.0.1:4318'
const key='67fc2d43-bf1f-49c2-bac7-c87788830f6a'
const nextKey='e7b046b3-ed7c-40e6-97ba-ca6c421a241b'
const owner={origin:'http://'+host,'x-lab-mode':'local','x-rudy-run':key}
const launch='/api/live/start'
const context='/api/context'
const reply=(fly=true,status=200)=>({status,headers:{'content-type':'application/json'},
  body:Buffer.from(JSON.stringify({fly}))})

// Exercise the owner relay without opening a socket or spawning flyctl.
function fixture({enabled=true,read=()=>reply(),onStart}={}) {
  let state={status:'idle',key,events:[],runId:null}
  const sent=[],starts=[]
  const live={
    snapshot:()=>state,
    start(expected){
      starts.push(expected)
      if(state.status==='running'||state.key!==expected)return null
      onStart?.()
      state={...state,status:'running',key:nextKey}
      return state
    }
  }
  const app=reviewServer((path,method,headers)=>{
    sent.push([path,method,headers])
    return read()
  },async()=>{},enabled?live:null)
  const request=(url,method='GET',headers={})=>new Promise(resolve=>{
    app.emit('request',{url,method,headers:{host,...headers}},{
      writeHead(status){this.status=status},
      end(body){resolve({status:this.status,body:JSON.parse(body)})}
    })
  })
  return {sent,starts,request,snapshot:live.snapshot,change:patch=>{state={...state,...patch}}}
}

test('only an enabled owner relay advertises and serves live controls',async()=>{
  const {request,sent}=fixture({enabled:false})
  assert.deepEqual(await request(context),{status:200,body:{fly:true}})
  assert.equal((await request('/api/live')).status,405)
  assert.equal((await request(launch,'POST',owner)).status,405)
  assert.deepEqual(sent,[[context,'GET',{host}]])
})

test('a live start checks Rudy once and all progress reads stay on the owner relay',async()=>{
  const {request,sent,starts,snapshot,change}=fixture()
  assert.deepEqual(await request(context),{status:200,body:{fly:true,live:true}})
  assert.deepEqual(await request('/api/live'),{status:200,body:snapshot()})
  assert.deepEqual(starts,[])
  assert.deepEqual(await request(launch,'POST',owner),{status:202,body:snapshot()})
  change({events:[{step:'baseline'}]})
  assert.deepEqual(await request('/api/live'),{status:200,body:snapshot()})
  assert.deepEqual(starts,[key])
  assert.deepEqual(sent,[[context,'GET',{host}],[context,'GET',{host}]])
})

test('live launch requires an empty same-origin owner POST with a key',async()=>{
  const {request,sent,starts}=fixture()
  for(const invalid of [{host:'example.invalid'},{origin:'https://example.invalid'},{origin:undefined},
    {'x-lab-mode':undefined},{'x-rudy-run':undefined},{'content-length':'1'},{'transfer-encoding':'chunked'}]){
    assert.equal((await request(launch,'POST',{...owner,...invalid})).status,403)
  }
  assert.equal((await request('/api/live','GET',{origin:'https://example.invalid'})).status,403)
  assert.equal((await request('/api/live','POST',owner)).status,405)
  assert.equal((await request(launch)).status,405)
  assert.deepEqual(sent,[])
  assert.deepEqual(starts,[])
})

test('an unverified controller cannot launch and an uncertain start is never retried',async()=>{
  for(const response of [reply(false),reply(true,503)]){
    const {request,starts}=fixture({read:()=>response})
    assert.equal((await request(launch,'POST',owner)).status,503)
    assert.deepEqual(starts,[])
  }
  const {request,starts}=fixture({onStart(){throw Object.assign(Error('uncertain'),{code:'ECONNRESET'})}})
  assert.equal((await request(launch,'POST',owner)).status,503)
  assert.deepEqual(starts,[key])
})

test('only one launch wins a double click, stale tabs cannot launch again or decide mid-run',async()=>{
  const {request,sent,change}=fixture()
  const results=await Promise.all([request(launch,'POST',owner),request(launch,'POST',owner)])
  assert.deepEqual(results.map(r=>r.status).sort(),[202,409])
  assert.equal((await request(launch,'POST',{...owner,'x-rudy-run':nextKey})).status,409)
  for(const choice of ['approve','hold']){
    assert.equal((await request('/api/rudy/'+choice,'POST',owner)).status,409)
  }
  change({status:'complete',runId:key})
  assert.equal((await request(launch,'POST',owner)).status,409)
  assert.ok(sent.every(([url,method])=>url===context && method==='GET'))
})
