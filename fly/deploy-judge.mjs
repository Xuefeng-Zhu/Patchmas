// Operator-only. Never uploaded. Keep owner and judge services in separate
// directories, and keep the quota and receipts outside both release trees.
import assert from 'node:assert/strict'
import {execFileSync as exec} from 'node:child_process'
import {lstatSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {api,fly,controller,hash,checkJudgeGrant,judgeGrant as grant} from './owner.mjs'
import {checkFreePlan,checkPlannerScope} from './live.mjs'
import {buildLive,buildReplay} from '../tools/build-replay.mjs'

const op=process.argv[2]
assert.ok(['stage','grant','verify','publish','rollback'].includes(op))
const cwd=fileURLToPath(new URL('../',import.meta.url))
const demo='patchmas-demo', origin='https://patchmas-demo-b6wgc.sprites.app'
const home='/home/sprite', privateDir=home+'/patchmas-judge', publicDir=home+'/patchmas-live'
const {id,rudy}=JSON.parse(readFileSync(cwd+'.state/hosted-public.json'))
const bill=(...args)=>JSON.parse(exec('flyctl',['billing',...args,'-o','personal','--json'],{timeout:20000}))
if(op!=='rollback')checkFreePlan(bill(),bill('credits'))
const inventory=JSON.parse(fly(['list','--json'])).sprites
assert.deepEqual(inventory.map(s=>s.name).sort(),[demo,controller])
checkPlannerScope(inventory,api('oauth/connections').connections)
const services=name=>JSON.parse(fly(['services','list','-s',name,'--json'])).services
function inspect(name) {
  const s=JSON.parse(fly(['info',name,'--json']))
  const owner=name===controller
  assert.ok(s.name===name && s.id===(owner?rudy:id))
  assert.equal(s.url_settings.auth,owner?'sprite':'public')
  if(owner)assert.equal(s.url_settings.private_access??'admins','admins')
  assert.deepEqual(s.connectors.filter(c=>c.allowed).map(c=>c.provider).sort(),owner?['box','github','openai','pinecone']:[])
  assert.deepEqual(JSON.parse(fly(['network-policy','show','-s',name,'--json'])),{rules:[{domain:'*',action:'deny'}]})
  if(op!=='rollback')assert.ok(s.spend_limit.amount_cents>0 && s.spend_limit.amount_cents<=25 && !s.spend_limit.reached)
  return s.service_grants
}
const a=inspect(demo), b=inspect(controller)
assert.deepEqual(a.target.map(x=>x.service_name),['http'])
assert.deepEqual(b.source,[])
const links=[a.source,b.target]
const connected=links.every(side=>side.length===1 && side[0].id===grant && side[0].service_name==='judge')
assert.ok(connected || links.every(side=>side.length===0))
if(connected)for(const [link] of links)checkJudgeGrant(link)
const original=services(demo).http
assert.equal(original.process.argv.at(-1),origin)
assert.ok([home+'/patchmas-demo',publicDir].includes(original.process.cwd))
const privateServices=services(controller)
assert.ok(privateServices.rudy && privateServices.http.exposure!=='public')
if(privateServices.judge){
  assert.equal(privateServices.judge.process.cwd,privateDir)
  assert.deepEqual(privateServices.judge.endpoint,{port:4319,protocol:'tcp'})
  assert.ok(privateServices.judge.exposure!=='public')
}

const shared=['data/project.json','data/recorded.json',...['state','draft-probe','rudy','risk','public-check'].map(x=>'lib/'+x+'.mjs')]
const privateFiles=[...shared,'fly/judge.mjs',...['judge-service','judge-quota','upstream','gateway','planner','box-archive','pinecone','case-library'].map(x=>'lib/'+x+'.mjs')]
const publicFiles=[...shared,'demo/server.mjs','demo/bridge.mjs','lib/worker-task.mjs','work/public/index.html','work/public/replay.html']
function command(name,dir,args,input) {
  return exec('flyctl',['sprites','exec','-o','personal','-s',name,'--http-post','--dir',dir,
    input?'--stdin':'--no-stdin','--',...args],{encoding:'utf8',input,timeout:90000}).trim()
}
function install(name,dir,files,upload) {
  const manifest=files.map(file=>{
    assert.ok(lstatSync(cwd+file).isFile())
    return hash(readFileSync(cwd+file))+'  '+file
  }).join('\n')
  if(upload) {
    const tar=exec('/usr/bin/tar',['--format','ustar','-cf','-',...files],{cwd,env:{...process.env,COPYFILE_DISABLE:'1'},maxBuffer:4*1024**2})
    command(name,home,['mkdir','-p',dir])
    command(name,dir,['tar','-xf','-'],tar)
  }
  assert.ok(command(name,dir,['sha256sum',...files])===manifest,'Unexpected deployment manifest')
  console.log(name,hash(manifest))
}
function start(name,service,dir,port,protocol,...argv){
  exec('flyctl',['sprites','services','register','-o','personal','-s',name,service,'--cwd',dir,
    '--port',String(port),'--protocol',protocol,'--restart','on-failure','--json','--',...argv],{timeout:90000})
}
const startWeb=dir=>start(demo,'http',dir,8080,'http','node','demo/server.mjs',origin)
if(op==='stage' || op==='publish'){
  assert.equal(await buildLive(),readFileSync(cwd+'work/public/index.html','utf8'),'Rebuild public assets')
  assert.equal(await buildReplay(),readFileSync(cwd+'work/public/replay.html','utf8'),'Rebuild replay')
  install(controller,privateDir,privateFiles,op==='stage')
  install(demo,publicDir,publicFiles,true)
}
if(op==='stage') {
  start(controller,'judge',privateDir,4319,'tcp','node','fly/judge.mjs')
  console.log('Staged judge and demo. No model calls.')
}
if(op==='grant'){
  assert.ok(privateServices.judge && !connected)
  fly(['grants','create',grant,'--source',demo,'--target',controller+'/judge','--json'])
  console.log('One named service grant created.')
}
if(op==='publish' || op==='verify'){
  assert.ok(privateServices.judge && connected)
  const health=command(demo,publicDir,['node','--input-type=module','-e',
    "const response=await fetch('http://judge--patchmas-rudy.sprite.internal:4319/ready',{redirect:'error',signal:AbortSignal.timeout(30000)});console.log(JSON.stringify(await response.json()))"])
  assert.deepEqual(JSON.parse(health),{ready:true})
  console.log('Private service reachable from the demo.')
  if(op==='publish'){
    if(original.process.cwd===publicDir)fly(['services','restart','-s',demo,'http','--json'])
    else startWeb(publicDir)
  }
}
if(op==='rollback'){
  startWeb(home+'/patchmas-demo')
  if(connected)fly(['grants','delete',grant,'--service','judge','--yes'])
  if(privateServices.judge)fly(['services','unregister','-s',controller,'judge','--yes'])
}
