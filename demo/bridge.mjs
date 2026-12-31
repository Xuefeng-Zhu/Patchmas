// Runs on the public Sprite. Only the fixed internal service is reachable.
// A visitor supplies neither a URL nor an ID. Never repeat a mutating RPC.
import assert from 'node:assert/strict'
import {setTimeout as pause} from 'node:timers/promises'
import {loadJSON,saveJSON} from '../lib/state.mjs'
import {runPublicCheck} from '../lib/public-check.mjs'

const base='http://judge--patchmas-rudy.sprite.internal:4319'
const cooldown=600_000
async function call(path,data) {
  const response=await fetch(base+path,{
    method:data?'POST':'GET',redirect:'error',credentials:'omit',
    ...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{}),
    signal:AbortSignal.timeout(path==='/ready'?15000:path==='/reserve'?10000:90000)
  })
  return {status:response.status,body:await response.json()}
}

export function judgeBridge({root,request=call,now=Date.now}){
  let next=0
  async function cached(seconds){
    try {
      const result=await loadJSON(root,'visitor')
      assert.ok(result.cached===false && result.cleaned && result.connected.box.verified && result.events.length)
      return {result:{...result,cached:true}}
    }catch { return {retryAfter:seconds} }
  }
  async function ready(){
    // TCP can wake a sleeping Sprite before its service starts listening.
    for(let i=0;i<3;i++){
      try {
        const response=await request('/ready')
        if(response.status===200 && response.body.ready===true)return
      } catch {}
      if(i<2)await pause(500*(i+1))
    }
    throw Error('Judge unavailable')
  }
  return async function prepare(){
    if(!next){
      // Most cold starts in the cooldown window can avoid waking Rudy.
      const prior=await cached(1)
      const started=Date.parse(prior.result?.startedAt)
      if(Number.isFinite(started) && started<=now())next=started+cooldown
    }
    if(now()<next)return cached(Math.ceil((next-now())/1000))
    next=now()+30_000
    await ready()
    const {status,body}=await request('/reserve',{})
    if(status===429) {
      const seconds=body.retryAfter
      assert.ok(Number.isSafeInteger(seconds) && seconds>=1 && seconds<=86400)
      next=now()+1000*seconds
      return cached(seconds)
    }
    assert.equal(status,200)
    const {id}=body
    assert.match(id,/^[a-f0-9-]{36}$/)
    next=now()+cooldown
    const proofFor=path=>async proof=>{
      const response=await request(path,{id,proof})
      assert.equal(response.status,200)
      return response.body
    }
    return {run:async emit=>{
      const events=[]
      const result=await runPublicCheck(event=>{events.push(event);emit(event)},{
        id,plan:proofFor('/plan'),finish:proofFor('/finish')
      })
      // Shared synthetic receipt only. No visitor reviews or identifiers.
      await saveJSON(root,'visitor',{...result,events})
      return result
    }}
  }
}
