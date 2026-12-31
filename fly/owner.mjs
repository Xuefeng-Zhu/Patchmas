// Owner-side transport only. flyctl keeps its existing login on the Mac.
import { strict as assert } from 'node:assert'
import { execFileSync as exec } from 'node:child_process'
import { readFileSync, lstatSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { checkGrants } from '../lib/gateway.mjs'

const cwd=fileURLToPath(new URL('../',import.meta.url))
const options={cwd,encoding:'utf8',timeout:150000,maxBuffer:2**21}
export const controller='patchmas-rudy', worker='patchmas-worker'
export const judgeGrant='patchmas-demo-to-judge'

// The default private-only deployment has no service grants. In judge mode
// only the dedicated demo may reach the separate judge service.
export function checkJudgeGrant(link) {
  assert.equal(link.id,judgeGrant)
  assert.equal(link.service_name,'judge')
  for (const [side,name] of [['source','patchmas-demo'],['target',controller]]) {
    assert.deepEqual(link[side],{labels_all:['sprite.cluster:default','sprite.sprite:'+name]})
  }
}

export function checkServiceGrants(name,grants) {
  if(name===controller && grants?.target?.length===1) {
    assert.deepEqual(grants.source,[])
    checkJudgeGrant(grants.target[0])
  } else assert.deepEqual(grants,{source:[],target:[]})
}
export const root='/home/sprite/patchmas'
export const hash=data=>createHash('sha256').update(data).digest('hex')
export function fly(args,input) {
  const result=exec('flyctl',['sprites',...args,'-o','personal'],{...options,input})
  return result.trim()
}
export function api(path,body) {
  const args=['sprites','api','-o','personal','/v1/'+path,'-H','Sprites-Api-Version: 2026-12-01']
  if(body) args.push('-X','POST','-H','Content-Type: application/json','-d',JSON.stringify(body))
  return JSON.parse(exec('flyctl',args,options))
}
export function remote(sprite,args,input,dir=root) {
  assert.ok([controller,worker].includes(sprite))
  return exec('flyctl',['sprites','exec','-o','personal','-s',sprite,'--http-post','--dir',dir,
    input?'--stdin':'--no-stdin','--',...args],{...options,input}).trim()
}
export function identity(name,id) {
  assert.ok(id && [controller,worker].includes(name))
  const info=JSON.parse(fly(['info',name,'--json']))
  assert.equal(info.id,id)
  assert.equal(info.name,name)
  return info
}
export function guard(name,id,planning=false) {
  const info=identity(name,id)
  assert.equal(info.url_settings.auth,'sprite')
  assert.equal(info.url_settings.private_access??'admins','admins')
  assert.deepEqual((info.labels??[]).sort(),name===controller?['connector-github','patchmas-rudy-only']:[])
  const allowed=info.connectors.filter(c=>c.allowed).map(c=>c.provider)
  if (name===controller) checkGrants(allowed,planning)
  else assert.deepEqual(allowed,[])
  checkServiceGrants(name,info.service_grants)
  assert.ok(info.spend_limit.amount_cents>0 && info.spend_limit.amount_cents<=25 && !info.spend_limit.reached)
  const policy=JSON.parse(fly(['network-policy','show','-s',name,'--json']))
  assert.deepEqual(policy,{rules:[{domain:'*',action:'deny'}]})
  return info
}

const shared=['data/project.json','lib/state.mjs','lib/draft-probe.mjs']
const onlyWorker=[...shared,'lib/worker-task.mjs']
const onlyRudy=[...shared,'server.mjs','rudy-controller.mjs','package.json',
  'data/recorded.json','data/fly-replay.shared.json','data/fly-restore.shared.json',
  ...['evidence','replay-evidence','risk','report','rudy','rudy-store','flight','upstream',
    'rehearsal','simulator','sprites','gateway','box-archive','case-library','partners','pinecone','planner'].map(x=>'lib/'+x+'.mjs'),
  ...['index.html','style.css','knit.css','rudy.css','patchmas.svg','village.svg','wool.svg',
    'app.js','holiday.js','workshop.js','replay.js','rudy.js','sweater.js',
    'live.js','live.css','live-sweater.js','live-sweater.css'].map(x=>'public/'+x)]

export function installFiles(name,id) {
  guard(name,id)
  const files=name===worker?onlyWorker:onlyRudy
  const expected=files.map(path=>{
    assert.ok(lstatSync(cwd+path).isFile())
    return hash(readFileSync(cwd+path))+'  '+path
  }).join('\n')
  const archive=exec('/usr/bin/tar',['--format','ustar','-cf','-',...files],
    {...options,encoding:'buffer',env:{...process.env,COPYFILE_DISABLE:'1'}})
  remote(name,['mkdir','-p',root],null,'/home/sprite')
  remote(name,['tar','-xf','-'],archive)
  const actual=remote(name,['sha256sum',...files])
  assert.equal(actual,expected,'Uploaded file digests do not match the allowlist')
  return hash(expected)
}
export function dispatch(command,message) {
  assert.ok(['create-starter-index','catalog','begin','begin-openai','current','observe','finish'].includes(command))
  return JSON.parse(remote(controller,['node','rudy-controller.mjs',command],
    message?JSON.stringify(message):null))
}
