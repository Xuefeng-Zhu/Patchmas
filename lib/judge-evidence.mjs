// Build-time only. No controller, user state or connector calls in the replay.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { checkFlight, sourceHash } from './flight.mjs'
import { checkPartners } from './partners.mjs'
import { verifyProgress } from '../fly/progress.mjs'

const inputs=[
  ['recorded.json','26cd3ef7f7a333f522d3676b1cdbd29d89b348afd8a7c0820c7b8f200fbbcec3'],
  ['fly-p3.shared.json','affac154e69d7c22f833384f1577b94a22f2bac714f809935ceb1203071c88c6'],
  ['fly-p3-progress.shared.json','d554cf6d502992cfe806c2b7dc3b060e0df5318abb43f3b4a1ce11a9da59d0cb']
]

export async function judgeEvidence(read=readFile) {
  const [raw,receipt,timeline]=await Promise.all(inputs.map(async ([file,digest])=>{
    const bytes=await read(new URL('../data/'+file,import.meta.url))
    if(sourceHash(bytes)!==digest)throw Error('Unexpected replay input '+file)
    return bytes
  }))

  const run=JSON.parse(receipt)
  const {runId,createdAt}=run
  const expected={runId,createdAt,...checkFlight(raw,run),decision:null}
  assert.deepEqual(run,{...expected,partners:checkPartners(expected,run.partners)})
  const log=verifyProgress(run,JSON.parse(timeline))
  const start=Date.parse(log[0].at)

  // Select values explicitly, including inside checks and events. Receiver
  // code never gets draft bodies, run IDs, file references or approval keys.
  const events=log.map(({step,at})=>({
    step:step==='budget'?'access':step,
    ms:Date.parse(at)-start,
    utc:at.slice(11,19)
  }))
  const versions=run.attempts.map(({role,tag,checks,probe})=>({
    role,tag,
    checks:checks.map(({id,status,value})=>({id,status,value})),
    workerPassed:probe.checks.filter(c=>c.passed).length,
    drafts:[probe.before,probe.after,probe.repeat].map(s=>s.drafts.length),
    outbox:probe.repeat.outbox.length
  }))
  return {
    date:log[0].at.slice(0,10),rule:run.source.rule,durationMs:events.at(-1).ms,versions,events,
    githubPull:run.fly.connector.pull,caseCount:run.partners.pinecone.caseCount,
    score:run.partners.pinecone.match.score,restores:run.fly.restores,
    reportBytes:run.partners.box.bytes,workerRemoved:run.fly.cleanup.workerAbsent,
    decision:run.decision,applied:run.applied
  }
}
