import { digest, variants } from './state.mjs'
import { API_VERSION, FILE } from './sprites.mjs'

const expect=(condition,what)=>{
  if(!condition) throw new Error('Invalid Fly receipt · '+what)
}

// Public Sprites 2 rates observed on 2026-12-28. A missing measurement
// must stay unknown, even when an unsettled bucket contains partial numbers.
export function estimatedCost(meter) {
  const fields=['cpu_time_sec','reserved_memory_byte_sec','hot_storage_byte_sec',
    'storage_byte_sec','storage_write_requests']
  if(meter.partial!==false || !meter.usage.length ||
    meter.usage.some(row=>fields.some(k=>!Number.isFinite(row[k]) || row[k]<0)))return null
  return meter.usage.reduce((sum,r)=>sum + r.cpu_time_sec*.0385/3600 +
    (r.reserved_memory_byte_sec*.021875+r.hot_storage_byte_sec*.000683+r.storage_byte_sec*.000027)/
      (2**30*3600) + r.storage_write_requests*.005/1000,0)
}

function verifyRestoreTrace({requests, inventoryHashes}, shared) {
  if(!shared)expect(/^[a-f0-9]{64}$/.test(inventoryHashes?.before) &&
    inventoryHashes.before===inventoryHashes.after,'existing inventory fingerprints')
  const find=route=>requests.findIndex(r=>r.route===route && r.method==='POST')
  const checkpoint=find('/checkpoint'),stop=find('/stop'),restore=find('/restore')
  expect(requests[checkpoint]?.types?.join(',')==='info,complete' &&
    requests[stop]?.types?.join(',')==='sprite_status,sprite_stopped' &&
    requests[restore]?.types?.join(',')==='sprite_status,restore','recorded lifecycle events')
  const lists=requests.flatMap((r,i)=>r.route==='/checkpoints' && r.method==='GET'?[i]:[])
  const removed=requests.findIndex(r=>r.route==='/checkpoints/v1' && r.method==='DELETE')
  const detail=requests.findIndex(r=>r.route==='/checkpoints/v1' && r.method==='GET')
  expect(lists.length===3 && lists[0]<checkpoint && checkpoint<lists[1] && lists[1]<detail &&
    detail<stop && stop<restore && restore<removed && removed<lists[2] && lists[2]<requests.length-1,
    'checkpoint readbacks')
}

export function verifyEvidence(report,{shared=false}={}) {
  expect(shared ? report.redacted===true : !report.redacted,'receipt type')
  const {seed,a}=variants()
  expect(report.mode==='recorded-native' && report.source==='Fly Sprites 2' &&
    report.api===API_VERSION && report.path===FILE && report.fixture==='Orchard','provenance')
  expect(report.seedSha256===digest(seed) && report.editSha256===digest(a),'fixture')
  const names=new Set()
  let previous=0
  for (const attempt of report.attempts) {
    const {name,steps,requests,failure,meter}=attempt
    const get=key=>steps.find(s=>s.step===key)
    const stages=['preflight','create','write','initial']
    const mutations=['POST collection','POST /policy/network','PUT /fs/write','POST /exec','POST /checkpoint']
    if(!failure) {
      stages.push('checkpoint','edit','edited','stop','reopened','restore','restored','deleteCheckpoint')
      mutations.push('PUT /fs/write','POST /exec','POST /stop','POST /exec','POST /restore','POST /exec','DELETE /checkpoints/v1')
      expect(get('checkpoint')?.id==='v1' && get('restore')?.id==='v1' &&
        get('stop')?.status==='cold' && get('deleteCheckpoint')?.remaining===0,'restore checks')
      verifyRestoreTrace(attempt,shared)
    } else {
      expect(failure.stage==='checkpoint' && failure.message==='Failed or incomplete info stream','stop reason')
    }
    stages.push('deleteSprite','inventory')
    mutations.push('DELETE ')
    expect(steps.map(s=>s.step).join('|')===stages.join('|'),'step order')
    const validName=shared ? name==='attempt-'+(names.size+1) : /^acl-[a-f0-9]{10}-seed$/.test(name)
    expect(validName && !names.has(name) &&
      name===get('preflight').name && name===get('deleteSprite').name,'ownership')
    names.add(name)
    const pre=get('preflight'),post=get('inventory'),ready=get('create')
    expect(Date.parse(pre.time)>previous && Date.parse(post.time)>Date.parse(pre.time),'sequential runs')
    const credits=report.billing.observations.find(row=>row.at===pre.billingCheckedAt)
    const covered=shared ? pre.coverageConfirmed===true :
      credits?.plan==='Free' && credits.trialLimit-credits.trialUsed>pre.estimate &&
      credits.monthlyLimit-credits.monthlyUsed>pre.estimate
    expect(covered && credits && Date.parse(credits.at)>previous &&
      Date.parse(credits.at)<Date.parse(pre.time),'preflight billing')
    for(const series of [steps,requests]) {
      expect(series.every((r,i)=>Date.parse(r.time)>=Date.parse(i?series[i-1].time:pre.time) &&
        Date.parse(r.time)<=Date.parse(post.time)),'receipt timestamps')
    }
    previous=Date.parse(post.time)
    if(shared)expect(pre.restrictedAccess===true,'recorded access check')
    else {
      expect(pre.grants===0 && pre.connectors.global===0 && pre.connectors.unscoped===0 &&
        pre.connectors.matching===0 && pre.connectors.labelRestricted===pre.connectors.count,'scope')
      expect(Number.isInteger(pre.suspended) && post.count===pre.suspended &&
        post.suspended===pre.suspended,'inventory counts')
    }
    expect(ready.egress==='deny' && ready.labels===0 && ready.serviceGrants===0 &&
      ready.automations===0 && ready.auth==='sprite' && ready.status==='cold','isolation')
    expect(post.unchanged===true && post.absent===true,'cleanup')
    expect(requests.every(r=>!r.code && r.status===(r.method==='DELETE'?204:r.route==='collection'?201:200) &&
      !r.route.includes('fork')),'request status')
    expect(requests.filter(r=>r.method!=='GET').map(r=>r.method+' '+r.route).join('|')===mutations.join('|'),'request order')
    const reads=failure?{initial:seed}:{initial:seed,edited:a,reopened:a,restored:seed}
    for(const [key,fixture] of Object.entries(reads)) {
      const value=get(key)
      expect(value.equal===true && value.sha256===digest(fixture) &&
        value.bytes===Buffer.byteLength(JSON.stringify(fixture)),key+' bytes')
    }
    expect(typeof meter.partial==='boolean' && Array.isArray(meter.usage),'usage provenance')
    if(!meter.pending)expect(Date.parse(meter.start)<=Date.parse(pre.time) &&
      Date.parse(meter.end)>Date.parse(post.time) && Date.parse(meter.checkedAt)>=Date.parse(post.time),
      'meter interval')
  }
  expect(names.size>0,'missing run')
  expect(report.estimatedUsdByAttempt?.length===report.attempts.length &&
    report.attempts.every((r,i)=>report.estimatedUsdByAttempt[i]===estimatedCost(r.meter)),
    'usage estimate')
  const observations=report.billing.observations
  expect(Date.parse(observations[0].at)<Date.parse(report.attempts[0].steps[0].time) &&
    Date.parse(observations.at(-1).at)>previous,'billing observations')
  return report
}
