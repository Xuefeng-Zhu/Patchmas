import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {digest} from '../lib/state.mjs'
import {investigate} from '../lib/rudy.mjs'
import {checkPlan} from '../lib/planner.mjs'
import {caseVectors} from '../lib/case-library.mjs'
import sample from '../data/public-check.shared.json' with {type:'json'}

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
test('public Fly receipt links the file evidence, Luna decision and verified archive',async()=>{
  const bytes=await readFile(new URL('../data/fly-judge.shared.json',import.meta.url))
  assert.equal(hash(bytes),'d05affb7a2ff964879c5294b1759fc30f0b4885eb7971ecca3925ef0213e0a5b')
  const {run,document,plan}=JSON.parse(bytes)
  const {planner,github,pinecone,box}=run.connected
  const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
  const candidate=investigate(raw).attempts[1]
  const vectors=caseVectors(8)
  const found=vectors.find(v=>v.id===document.matched)
  const pc={provider:'pinecone',dimension:8,caseCount:pinecone.caseCount,checkedAt:pinecone.checkedAt,
    catalogSha256:digest(vectors),match:{id:found.id,...found.metadata,score:pinecone.score}}
  assert.deepEqual(checkPlan(candidate,pc,plan),plan)
  assert.equal(planner.model,'gpt-6-luna')
  assert.equal(planner.action,'test_repair')
  for(const field in planner)assert.deepEqual(planner[field],plan[field])
  assert.deepEqual(run.events.map(e=>e.step),['seed','baseline','candidate','planning','plan','fixed','cleanup'])
  const times=[run.startedAt,...run.events.slice(0,4).map(e=>e.at),github.checkedAt,pinecone.checkedAt,
    planner.checkedAt,...run.events.slice(4).map(e=>e.at),box.checkedAt,run.finishedAt]
  assert.deepEqual(times,[...times].sort())
  assert.deepEqual(run.versions,sample.versions)
  assert.deepEqual(run.events.filter(e=>e.version).map(e=>e.version),run.versions)
  assert.equal(document.proof,digest({versions:run.versions,cleaned:true}))
  assert.equal(document.runId,run.id)
  assert.equal(document.planning.sha256,plan.sha256)
  assert.equal(document.sourceSha256,hash(raw))
  assert.equal(document.recommendation,'v0.23.2')
  assert.ok(!run.cached && run.cleaned && !run.applied && run.decision===null && !document.externalSends)
  const report=Buffer.from(JSON.stringify(document,null,2)+'\n')
  assert.ok(box.verified)
  assert.equal(report.length,box.bytes)
  assert.equal(hash(report),box.sha256)
})
