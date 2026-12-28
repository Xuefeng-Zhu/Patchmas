import {digest,variants} from './state.mjs'
import {API_VERSION,FILE} from './sprites.mjs'
import {estimatedCost} from './evidence.mjs'

const order=['preflight','create','write','initial','checkpoint','restoreA','beforeA','writeA','afterA',
  'restoreB','beforeB','writeB','afterB','restoreFinal','final','deleteCheckpoint','deleteSprite','inventory']
const expectedReads={initial:'seed',beforeA:'seed',afterA:'a',beforeB:'seed',afterB:'b',final:'seed'}
const expect=(valid,label)=>{if(!valid)throw Error('Invalid sequential replay receipt · '+label)}

export function verifyReplay(report){
  const {steps,requests,meter}=report
  expect(report.mode==='recorded-sequential' && report.source==='Fly Sprites 2' &&
    report.fixture==='Orchard' && report.api===API_VERSION && report.path===FILE && report.redacted===true,'source')
  const s=Object.fromEntries(steps.map(row=>[row.step,row]))
  expect(steps.map(e=>e.step).join('|')===order.join('|'),'order')
  expect(s.preflight.coverageConfirmed===true && s.preflight.restrictedAccess===true &&
    s.create.status==='cold' && s.create.backend==='sprites_2' && s.create.auth==='sprite' &&
    s.create.labels===0 && s.create.egress==='deny' && s.create.serviceGrants===0 && s.create.automations===0,'scope')
  for(const rows of [steps,requests]){
    expect(rows.every((e,i)=>Date.parse(e.time)>=Date.parse(i?rows[i-1].time:s.preflight.time) &&
      Date.parse(e.time)<=Date.parse(s.inventory.time)),'timestamps')
  }
  expect(s.checkpoint.id==='v1' && Date.parse(s.checkpoint.created)>=Date.parse(s.initial.time) &&
    Date.parse(s.checkpoint.created)<=Date.parse(s.checkpoint.time) &&
    [s.restoreA,s.restoreB,s.restoreFinal].every(r=>r.id===s.checkpoint.id),'checkpoint')
  const states=variants()
  const size=key=>Buffer.byteLength(JSON.stringify(states[key]))
  for(const [key,state] of Object.entries(expectedReads)){
    const r=s[key]
    expect(r.equal===true && r.sha256===digest(states[state]) && r.bytes===size(state),key)
  }
  expect(s.write.bytes===size('seed') && s.writeA.bytes===size('a') && s.writeB.bytes===size('b'),'writes')
  // Compare each write, file read, checkpoint operation and lifecycle call in order.
  const trace=requests.filter(r=>r.method!=='GET'||r.route.startsWith('/checkpoints'))
  const ops=['POST collection','POST /policy/network','PUT /fs/write','POST /exec',
    'GET /checkpoints','POST /checkpoint','GET /checkpoints','GET /checkpoints/v1']
  for(const edit of [true,true,false]){
    ops.push('GET /checkpoints/v1','POST /restore','POST /exec')
    if(edit)ops.push('PUT /fs/write','POST /exec')
  }
  ops.push('GET /checkpoints/v1','DELETE /checkpoints/v1','GET /checkpoints','DELETE ')
  expect(trace.map(r=>r.method+' '+r.route).join('|')===ops.join('|'),'single Sprite lifecycle')
  for(const r of requests){
    expect(!r.code && r.status===(r.method==='DELETE'?204:r.route==='collection'?201:200),'HTTP status')
    if(r.method==='GET' && r.route==='/checkpoints/v1'){
      expect(r.checkpointCreated===s.checkpoint.created,'checkpoint creation time')
    }else if(r.route==='/checkpoint' || r.route==='/restore'){
      expect(r.checkpointId==='v1' && r.types?.at(-1)===(r.route==='/restore'?'restore':'complete') &&
        !r.types.includes('error'),'operation completion')
    }else if(r.method==='GET'){
      expect(['','/policy/network','/automations','/service-grants','/checkpoints'].includes(r.route),'read scope')
    }
  }
  const actions=trace.filter(r=>r.method!=='GET' && r.route!=='/policy/network')
  for(const [i,r] of actions.entries()){
    expect(Date.parse(r.time)>=Date.parse(steps[i].time) &&
      Date.parse(r.time)<=Date.parse(steps[i+1].time),'request timing')
  }
  expect(s.deleteCheckpoint.remaining===0 && s.inventory.absent===true && s.inventory.unchanged===true &&
    s.deleteSprite.owned===true,'cleanup')
  expect(typeof meter.partial==='boolean' && Array.isArray(meter.usage) &&
    report.estimatedUsd===estimatedCost(meter),'meter')
  if(meter.pending)expect(meter.partial && meter.usage.length===0,'pending usage')
  else expect(Date.parse(meter.start)<=Date.parse(s.preflight.time) &&
    Date.parse(meter.end)>Date.parse(s.inventory.time) && Date.parse(meter.checkedAt)>Date.parse(s.inventory.time),'usage interval')
  return report
}
