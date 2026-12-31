import { sky } from './workshop.js'
import { liveSweater } from './live-sweater.js'
import { letter } from './holiday.js'

const versions=['baseline','candidate','fixed']
const labels={waiting:'Getting ready',baseline:'Baseline',candidate:'Candidate',fixed:'Repair'}
const breaks={write:'No memory write',profile:'Profile refused',rule:'Draft rule lost'}
const clock=event=>event.at.slice(11,19)

export function planLabel(plan) {
  const risk=plan.risk==='high'?'High risk':'Uncertain risk'
  return risk+' · '+(plan.action==='test_repair'?'Test the repair':'Hold for review')
}

export function observations(snapshot) {
  const facts=Object.fromEntries(snapshot.events.map(event=>[event.step,event]))
  const {github,baseline,candidate,match,plan,fixed,archive}=facts
  const planning=snapshot.planning===true || !!plan
  const steps=[
    ['github','Access & GitHub',github?`PR #${github.pull} merged`:
      facts.budget?'Checking the public repair PR':'Checking access and capacity'],
    ['checkpoint','Disposable Fly worker',facts.checkpoint?'Checkpoint v1 saved · no connectors':
      facts.seed?'Saving the clean checkpoint':facts.worker?'Verifying isolation and seed':'Creating a private Sprite'],
    ['baseline','Baseline',baseline?`${baseline.tag} · one new draft after resume`:'Restoring the seed and testing the baseline'],
    ['candidate','Candidate',candidate?`${candidate.tag} · ${candidate.failed.length} checks failed · draft blocked`:'Testing the same task after reset'],
    ['match','Pinecone',match?`${match.caseCount} cases · profile refusal · ${match.score.toFixed(2)} cosine`:'Looking for a matching repair case'],
    ...(planning?[['plan','OpenAI planning',plan?planLabel(plan):'Assessing risk and choosing the next step']]:[]),
    ...(!planning || plan?.action==='test_repair'?
      [['fixed','Repair',fixed?`${fixed.tag} · matches baseline on resume`:'Restoring v1 and checking the repair']]:[]),
    ['cleanup','Fly cleanup',facts.cleanup?'Worker and checkpoint removed':
      facts.reset?'Clean seed verified · removing worker':'Checking the final restore'],
    ['archive','Box archive',archive?`${archive.bytes.toLocaleString('en-US')} bytes · private copy verified`:'Verifying the private report']
  ]
  const index=steps.findIndex(([step])=>!facts[step])
  const current=versions.filter(role=>facts[role]).at(-1)??'waiting'
  return {facts,current,steps:steps.map(([step,title,detail],i)=>({
    step,title,detail:!facts[step] && i!==index?'':detail,
    state:facts[step]?step==='candidate' || (step==='plan' && plan.action==='hold_for_review')?'risk':'done':
      i===index?snapshot.status==='failed'?'stop':'current':'later',
    time:facts[step]?clock(facts[step]):''
  }))}
}

export function livePanel() {
  return `<section class="runBoard" aria-label="Fly rehearsal progress">
    <div class="knitStage">${sky()}
      <div class="stageTitle" aria-live="polite" aria-atomic="true"></div>
      <div class="stageWool"></div>
      <div class="stageHint"></div>
      <div class="stageSwitch" role="group" aria-label="Inspect a recorded version"></div>
    </div>
    <div class="runPaper">
      <div class="runPaperTitle">${letter}<h2>Rudy’s log</h2><span class="runStamp"></span></div>
      <ol class="runLines" aria-label="Verified milestones"></ol>
      <div class="runFoot"></div>
    </div>
  </section>`
}

export function updatePanel(panel,snapshot,{esc,icon},selected) {
  const {facts,current,steps}=observations(snapshot)
  const done=snapshot.status==='complete'
  const failed=snapshot.status==='failed'
  const role=done && selected && facts[selected]?selected:current
  const item=facts[role], holes=facts.candidate?.failed??[]
  const find=q=>panel.querySelector(q)
  const wool=find('.stageWool')
  if(wool.dataset.role!==role) {
    wool.dataset.role=role
    wool.innerHTML=liveSweater(role,holes,item?.statuses)
  }
  const waiting=facts.checkpoint?'Testing baseline':facts.worker?'Setting up the worker':
    facts.github?'Creating a Sprite':'Checking the setup'
  const title={waiting,baseline:'The draft rule held',candidate:holes.length+' broken stitches',
    fixed:holes.length+' stitches mended'}[role]
  const caption={waiting:snapshot.planning?'One seed · Same draft task':'One seed · three versions',baseline:'One new draft · zero sends',
    candidate:holes.map(id=>breaks[id]??id).join(' · '),fixed:'Draft rule restored · zero sends'}[role]
  const heading=`<span>${esc(labels[role])} ${esc(item?.tag??'')}</span><h2>${esc(title)}</h2>`
  if(find('.stageTitle').innerHTML!==heading)find('.stageTitle').innerHTML=heading
  find('.stageHint').textContent=caption
  panel.dataset.status=snapshot.status
  panel.dataset.version=role
  find('.runStamp').textContent=done?'Completed · UTC':failed?'Stopped':'Live on Fly'
  find('.runLines').innerHTML=steps.map(({step,title,detail,state,time},i)=>
    `<li class="line-${state}"><i>${state==='done'?icon('ok'):state==='risk'||state==='stop'?'!':i+1}</i>
      <div><b>${esc(title)}</b>${detail?`<span>${esc(detail)}</span>`:''}</div>
      <time>${esc(time)}</time></li>`).join('')
  const currentStep=steps.find(s=>s.state==='current')
  find('.runFoot').innerHTML=done?
    `<strong>${facts.fixed?`Skip ${esc(facts.candidate.tag)} · Review ${esc(facts.fixed.tag)}`:'Hold the upgrade · No repair tested'}</strong>
      <button type="button" class="linkBtn" id="jumpDecision">Your review ${icon('down')}</button>`:
    failed?'Rehearsal stopped. Check the last verified event.':
    `<span role="status">${esc(currentStep?.detail||'Checking the final report')}</span><small>UTC</small>`
  if(done) {
    const group=find('.stageSwitch')
    if(!group.children.length)group.innerHTML=versions.filter(v=>facts[v]).map(v=>
      `<button type="button" data-phase="${v}">${labels[v]}</button>`).join('')
    for(const button of group.querySelectorAll('button')){
      button.setAttribute('aria-pressed',String(button.dataset.phase===role))
      button.onclick=()=>updatePanel(panel,snapshot,{esc,icon},button.dataset.phase)
    }
    find('#jumpDecision').onclick=()=>document.getElementById('decision')?.scrollIntoView({block:'center'})
  }
}

// One non-retried start. Polling reads the local relay's event buffer, so a
// reload can follow the same worker without polling Fly or restarting it.
export function followLive({request,onProgress,onFinish,onError,delay=900}) {
  let timer,stopped=false
  async function read(key) {
    try {
      const snapshot=key?await request('/api/live/start','POST',key):await request('/api/live')
      if(stopped)return
      if(snapshot.status!=='running')return await onFinish(snapshot)
      onProgress(snapshot)
      timer=setTimeout(()=>read(),delay)
    } catch(error) { if(!stopped)onError(error) }
  }
  return {read,stop(){stopped=true; clearTimeout(timer)}}
}
