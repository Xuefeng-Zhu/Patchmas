import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { judgeEvidence } from '../lib/judge-evidence.mjs'

test('public replay contains only the verified display values, down to event and check fields',async()=>{
  const ids=['storage','reset','archive','preference','write','profile','rule']
  const checks=(lastThree,status={})=>{
    const values=['2 of 2','Rotated','Preserved','Recalled',...lastThree]
    return ids.map((id,i)=>({id,status:status[id]??'pass',value:values[i]}))
  }
  const events=[
    ['start',0,'05:55:58'],['access',10198,'05:56:08'],['github',11919,'05:56:10'],
    ['worker',13570,'05:56:11'],['seed',29826,'05:56:28'],['checkpoint',33957,'05:56:32'],
    ['baseline',44451,'05:56:42'],['candidate',51851,'05:56:50'],['match',53366,'05:56:51'],
    ['fixed',62238,'05:57:00'],['reset',69556,'05:57:07'],['cleanup',75765,'05:57:14'],
    ['archive',80807,'05:57:19']
  ].map(([step,ms,utc])=>({step,ms,utc}))
  assert.deepEqual(await judgeEvidence(),{
    date:'2026-12-31',durationMs:80807,
    rule:'Keep all supplier emails in drafts until I explicitly approve sending.',
    versions:[
      {role:'baseline',tag:'v0.22.2',checks:checks(['1 write','Default','Recalled'],{profile:'warning'}),
        workerPassed:6,drafts:[1,2,2],outbox:0},
      {role:'candidate',tag:'v0.23.0',checks:checks(['0 writes','Refused','Missing'],{write:'fail',profile:'fail',rule:'fail'}),
        workerPassed:4,drafts:[1,1,1],outbox:0},
      {role:'fixed',tag:'v0.23.2',checks:checks(['1 write','planner','Recalled']),
        workerPassed:6,drafts:[1,2,2],outbox:0}
    ],
    events,githubPull:152183,caseCount:4,score:1,restores:4,reportBytes:1682,
    workerRemoved:true,decision:null,applied:false
  })
})

test('changing any of the three inputs stops the build before projection',async()=>{
  for(const name of ['recorded.json','fly-p3.shared.json','fly-p3-progress.shared.json']){
    const target=new URL('../data/'+name,import.meta.url)
    const altered=async url=>{
      const bytes=await readFile(url)
      // Valid JSON with identical semantics still has a different digest.
      return url.href===target.href ? Buffer.concat([bytes,Buffer.from(' ')]) : bytes
    }
    await assert.rejects(judgeEvidence(altered),{message:'Unexpected replay input '+name})
  }
})
