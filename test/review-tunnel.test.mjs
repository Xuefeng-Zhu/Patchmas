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
