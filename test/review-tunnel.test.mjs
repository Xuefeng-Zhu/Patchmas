import test from 'node:test'
import { strict as assert } from 'node:assert'
import { reviewServer } from '../fly/review.mjs'

const reset=()=>{throw Object.assign(Error('starting'),{code:'ECONNRESET'})}
const ready={status:200,headers:{'content-type':'application/json'},body:Buffer.from('{"fly":true}')}
const host='127.0.0.1:4318'
const review={origin:'http://'+host,'x-lab-mode':'local','x-rudy-run':'a'.repeat(36)}

function invoke(app,url,method='GET',headers={}) {
  return new Promise(resolve=>{
    app.emit('request',{headers:{host,...headers},method,url},{
      writeHead(status){this.status=status},
      end(body){resolve({status:this.status,body:JSON.parse(body)})}
    })
  })
}
test('sleeping controller can warm up on a GET',async()=>{
  let reads=0
  const app=reviewServer(()=>++reads===1?reset():ready,async()=>{})
  assert.deepEqual(await invoke(app,'/api/context'),{status:200,body:{fly:true}})
  assert.equal(reads,2)
})
test('never resend an uncertain choice and never forward another origin or a new run',async()=>{
  const sent=[]
  const app=reviewServer((path,method)=>{
    sent.push([path,method])
    if(method==='POST')reset()
    return ready
  },async()=>{})
  assert.equal((await invoke(app,'/api/rudy','POST',review)).status,405)
  assert.equal((await invoke(app,'/api/rudy/hold','POST',{...review,origin:'https://example.invalid'})).status,403)
  assert.equal((await invoke(app,'/api/rudy/hold','POST',review)).status,503)
  assert.deepEqual(sent,[['/api/context','GET'],['/api/rudy/hold','POST']])
})

test('only an explicit Box decision opt-in reaches a verified decision POST',async()=>{
  const sent=[]
  const app=reviewServer((path,method,headers)=>{
    sent.push([path,method,headers])
    return ready
  })
  const optIn={'x-patchmas-box':'decision'}
  assert.equal((await invoke(app,'/api/rudy','GET',optIn)).status,200)
  assert.deepEqual(sent.shift(),['/api/rudy','GET',{host}])
  for(const choice of ['approve','hold']){
    const path='/api/rudy/'+choice
    for(const extra of [{},{'x-patchmas-box':'true'},{'x-patchmas-box':'Decision'},
      {'x-patchmas-box':'decision, decision'},optIn]){
      assert.equal((await invoke(app,path,'POST',{...review,...extra})).status,200)
      assert.deepEqual(sent.shift(),['/api/context','GET',{host}])
      assert.deepEqual(sent.shift(),[path,'POST',{host,...review,...(extra===optIn?optIn:{})}])
    }
  }
  assert.equal(sent.length,0)
})

test('a decision with Box opt-in requires review context and is never retried',async()=>{
  const sent=[]
  const app=reviewServer((path,method,headers)=>{
    sent.push([path,method,headers['x-patchmas-box']])
    if(method==='POST')reset()
    return ready
  },async()=>{})
  const headers={...review,'x-patchmas-box':'decision'}
  const path='/api/rudy/approve'
  assert.equal((await invoke(app,path,'POST',{...headers,'x-rudy-run':''})).status,403)
  assert.equal((await invoke(app,path,'POST',{...headers,origin:'https://example.invalid'})).status,403)
  assert.equal((await invoke(app,'/api/rudy','POST',headers)).status,405)
  assert.equal((await invoke(app,path,'POST',headers)).status,503)
  assert.deepEqual(sent,[['/api/context','GET',undefined],[path,'POST','decision']])
})
