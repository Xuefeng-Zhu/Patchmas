import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { archiveBox } from './box-archive.mjs'
import { gateway } from './gateway.mjs'
import { checkRetrieval } from './pinecone.mjs'

// Explicit projections. Do not export prompts, draft bodies, notes, worker IDs,
// gateway details, file IDs or the raw recording to either provider.
export function documentFor(run,kind) {
  const common={format:'patchmas-1',kind,runId:run.runId,applied:false}
  if (kind==='decision') {
    const {choice,at,target}=run.decision
    return {...common,reportSha256:run.partners.box.sha256,choice,at,release:target?.tag??null}
  }
  assert.equal(kind,'report')
  const {source,attempts,fly,recommendation}=run
  const retrieval=run.partners?.pinecone
  return {...common,createdAt:run.createdAt,
    recording:{platform:source.platform,samplesPerRelease:source.samplesPerRelease,sha256:source.sha256},
    syntheticReplay:{platform:'Fly Sprites',seedSha256:fly.cleanup.seedSha256,restores:fly.restores,
      workerRemoved:fly.cleanup.workerAbsent},
    upstream:{pr:fly.connector.pull,merged:fly.connector.merged,ancestry:fly.connector.ancestry},
    attempts:attempts.map(({role,tag,decision,failed,probe})=>({
      role,tag,decision,failed,draftCheckPassed:probe.passed,repeatSha256:probe.repeatSha256,
      drafts:probe.repeat.drafts.length,outbox:probe.repeat.outbox.length
    })),
    retrieval:retrieval?{provider:'pinecone',caseId:retrieval.match.id,score:retrieval.match.score,
      count:retrieval.caseCount}:null,
    proposedForReview:recommendation?.tag??null,modelCalls:run.modelCalls,emailSends:0,
    ...(run.planner?{planning:{provider:'openai',model:run.planner.model,action:run.planner.action,
      risk:run.planner.risk,sha256:run.planner.sha256}}:{})}
}

export function checkCopy(run,kind,receipt) {
  const bytes=Buffer.from(JSON.stringify(documentFor(run,kind),null,2)+'\n')
  const {checkedAt}=receipt
  assert.ok(Number.isFinite(Date.parse(checkedAt)))
  assert.deepEqual(receipt,{provider:'box',kind,filename:'patchmas-'+run.runId+'-'+kind+'.json',
    sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,verified:true,checkedAt})
  return receipt
}

export function checkPartners(run,partners) {
  assert.ok(run.fly?.cleanup.workerAbsent && run.applied===false)
  const expected={}
  if (partners.pinecone) expected.pinecone=checkRetrieval(run.attempts[1],partners.pinecone)
  expected.box=checkCopy({...run,partners:expected},'report',partners.box)
  assert.deepEqual(expected,partners)
  return expected
}

export async function copyToBox(root,run,kind,request=gateway('box')) {
  const receipt=await archiveBox(request,join(root,'box'),{
    runId:run.runId,kind,document:documentFor(run,kind)
  })
  return checkCopy(run,kind,receipt)
}
