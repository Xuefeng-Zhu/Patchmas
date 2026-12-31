// Runs only on the private controller. The public file worker can attest to
// one fixed scenario with two digests. It cannot submit a prompt or a task.
import assert from 'node:assert/strict'
import {randomUUID, createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {reserveJudge} from './judge-quota.mjs'
import {investigate} from './rudy.mjs'
import {versionEvidence} from './public-check.mjs'
import {digest,saveJSON,loadJSON} from './state.mjs'
import {upstream,validateUpstream} from './upstream.mjs'
import {retrieve,checkRetrieval} from './pinecone.mjs'
import {model,planOnce,checkPlan} from './planner.mjs'
import {archiveBox} from './box-archive.mjs'
import {gateway} from './gateway.mjs'

const raw=readFileSync(new URL('../data/recorded.json', import.meta.url))
const recorded=investigate(raw)
assert.equal(recorded.source.sha256,'26cd3ef7f7a333f522d3676b1cdbd29d89b348afd8a7c0820c7b8f200fbbcec3')
const [,candidate,repair]=recorded.attempts
function expected(attempts) {
  return attempts.map(a=>{
    const {seedSha256:startSha256,afterSha256,repeatSha256}=a.probe
    return versionEvidence(a.role,a,a.probe,{startSha256,afterSha256,repeatSha256})
  })
}

async function existingFolder(root,id,document) {
  // Only the existing verified Patchmas folder. Never provision a folder here.
  const binding=await loadJSON('/home/sprite/patchmas/.state/box','box-folder')
  assert.match(binding.id,/^[1-9]\d*$/)
  const dir=join(root,'box')
  await saveJSON(dir,'box-folder',{id:binding.id})
  const request=gateway('box')
  return archiveBox((path,init)=>{
    assert.notEqual(path,'/2.0/folders')
    return request(path,init)
  },dir,{runId:id,kind:'report',document})
}

export function createJudge({root,now=Date.now,github=upstream,pinecone=retrieve,openai=planOnce,
  box=(id,document)=>existingFolder(root,id,document)}) {
  let active, busy=false
  const ok=body=>({status:200,body})
  const wait=retryAfter=>({status:429,body:{retryAfter}})
  return async (op,input)=>{
    if (busy) return wait(5)
    busy=true
    try {
      if (op==='/reserve') {
        assert.deepEqual(input,{})
        const id=randomUUID()
        const quota=await reserveJudge(join(root,'quota'),id,now())
        if(!quota.allowed) return wait(quota.retryAfter)
        active={id,deadline:now()+180_000}
        return ok({id})
      }
      assert.ok(active && active.deadline>now())
      const {id}=active
      if(op==='/plan'){
        assert.ok(!active.plan)
        assert.deepEqual(input,{id,proof:digest(expected([recorded.attempts[0],candidate]))})
        // Consume before any async work. Failures never retry a paid operation.
        const job=active
        active=null
        const gh=await github(repair.commit)
        validateUpstream(gh,repair.commit)
        const pc=checkRetrieval(candidate,await pinecone(candidate))
        const plan=checkPlan(candidate,pc,await openai(root,id,candidate,pc))
        assert.equal(plan.model,model)
        const {risk,action,summary}=plan
        active={...job,gh,pc,plan}
        return ok({model,risk,action,summary})
      }
      assert.ok(op==='/finish' && active.plan)
      const {plan,pc,gh}=active
      const result=investigate(raw,null,()=>plan)
      const versions=expected(result.attempts)
      assert.deepEqual(input,{id,proof:digest({versions,cleaned:true})})
      active=null
      const {risk,action,summary,checkedAt,usage}=plan
      const document={
        format:'patchmas-judge-1',runId:id,scenario:'supplier drafts',sourceSha256:recorded.source.sha256,
        workflow:'fresh file copies on demo Sprite',cleaned:true,proof:input.proof,
        versions:versions.map(({tag,workerPassed,drafts,outbox,disk})=>({tag,workerPassed,drafts,outbox,disk})),
        pull:gh.pull,merged:gh.merged,ancestry:'unverified',matched:pc.match.id,
        planning:{model,risk,action,sha256:plan.sha256},recommendation:result.recommendation?.tag??null,
        decision:null,applied:false,externalSends:0
      }
      const bytes=Buffer.from(JSON.stringify(document,null,2)+'\n')
      const archived=await box(id,document)
      assert.ok(archived.verified===true && archived.bytes===bytes.length &&
        archived.sha256===createHash('sha256').update(bytes).digest('hex'))
      const evidence={
        github:{pull:gh.pull,merged:gh.merged,checkedAt:gh.checkedAt},
        pinecone:{caseCount:pc.caseCount,score:pc.match.score,checkedAt:pc.checkedAt},
        planner:{model,risk,action,summary,checkedAt,usage},
        box:{verified:true,bytes:archived.bytes,sha256:archived.sha256,checkedAt:archived.checkedAt}
      }
      await saveJSON(join(root,'receipts'),id,{document,evidence,plan})
      return ok(evidence)
    } finally { busy=false }
  }
}
