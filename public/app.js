import {workshop,wireWorkshop,sweaterCard} from './workshop.js'
import {showReplay} from './replay.js'
import {showRudy} from './rudy.js'
import {globe,letter,santa,holly,gift} from './holiday.js'
const $=q=>document.querySelector(q)
const main=$('#main')
const modal=$('#detail')
const icons={
  ok:'M5 12l5 5 9-10',fail:'M6 6l12 12M18 6 6 18',arrow:'M5 12h14m-6-6 6 6-6 6',
  out:'M6 18 18 6M7 6h11v11',db:'M4 5a8 3 0 1 0 16 0 8 3 0 1 0-16 0v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0',
  file:'M5 3h10l4 4v14H5zM14 3v6h5M9 13h6M9 17h6',
  info:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M12 11v5M12 7v.3',
  branch:'M6 8v8m0 0c0-5 12-1 12-8M6 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M18 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M6 22a3 3 0 1 0 0-6 3 3 0 1 0 0 6',
  note:'M6 3h12v18l-6-4-6 4z',review:'M3 21v-2a7 5 0 0 1 14-3M10 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8m5 8 2 2 5-6',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  reload:'M3 10a9 9 0 1 1 2 8M3 4v6h6',play:'M6 4v16l13-8z',down:'M6 9l6 6 6-6',
  clock:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M12 6v6l4 2',
  warning:'M12 3 2 20h20zM12 9v4m0 3v.3',box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
}
const icon=name=>`<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const fmt=d=>new Date(d).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
const mark=ok=>`<span class="mark ${ok?'pass':'miss'}">${icon(ok?'ok':'fail')}</span>`
const link=(url,text)=>`<a class="external" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}${icon('out')}</a>`
const sources=()=>`${link(record.sources.issue,'Issue #151672')} ${link(record.sources.fix,'Fix #152183')}`
async function request(path,method='GET',runId,saveCopy=false){
  const headers=method==='POST'?{'X-Lab-Mode':'local'}:{}
  if(runId)headers['X-Rudy-Run']=runId
  if(saveCopy===true && runId && method==='POST' && /^\/api\/rudy\/(approve|hold)$/.test(path)){
    headers['X-Patchmas-Box']='decision'
  }
  const res=await fetch(path,{method,headers})
  const data=await res.json()
  if(!res.ok)throw Error(data.error)
  return data
}
let record,report,markdown,target='candidate',demo=null
const roles={baseline:'Baseline',candidate:'Candidate',fixed:'Repair'}
const drafts=new Map()
const release=()=>record.releases.find(r=>r.role===target)
const key=()=>`acl-review-${record.fixture.sha256}-${release().commit}`
function saved(){
  try{
    const prior=JSON.parse(localStorage.getItem(key()))
    if(!prior || prior.commit!==release().commit || prior.fixture!==record.fixture.sha256)return null
    return prior
  }catch{return null}
}
function download(data,name,format='json'){
  const a=document.createElement('a')
  const type={md:'text/markdown;charset=utf-8',svg:'image/svg+xml',json:'application/json'}[format]
  a.href=URL.createObjectURL(new Blob([format==='json'?JSON.stringify(data,null,2)+'\n':data],{type}))
  a.download='patchmas-'+name+'.'+format
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function openDetail(title,subtitle,body){
  modal.innerHTML=`<div class="modalhead"><div class="reportName">${letter}<div><p class="eyebrow">${subtitle}</p><h2 id="detail-title">${title}</h2></div></div><button id="close" aria-label="Close">${icon('fail')}</button></div><div class="scroll">${body}</div>`
  $('#close').onclick=()=>modal.close()
  modal.showModal()
}
modal.addEventListener('click',e=>{if(e.target===modal)modal.close()})
function evidence(){
  const {provenance:p,fixture:f,releases}=record
  openDetail('Recorded evidence','Sandcovery · Read only',`
    <p>${esc(p.source)} These observations came from Sandcovery on ${esc(p.dateUtc)} UTC. No Fly run is represented here.</p>
    <div class="refs">${sources()}</div>
    <h3>What ran</h3><p>${esc(p.runtime)} with a synthetic SQLite memory provider bound to the planner profile. One observation per release. No model calls or external sends.</p>
    <h3>Recall query</h3><blockquote>${esc(f.query)}</blockquote>
    ${releases.map(r=>`<section class="entry"><b>${roles[r.role]} · ${esc(r.tag)}</b> ${link('https://github.com/NousResearch/hermes-agent/commit/'+r.commit,esc(r.commit?.slice(0,8)??'Unknown commit'))}
    <p class="mono">Session ${esc(r.newSession)}</p><small>Returned memory</small><pre>${esc(r.recall??'No recorded text')}</pre>
    <p>${r.refusal?'Refusal <code>'+esc(r.refusal)+'</code>':'Provider owner <code>'+esc(r.providerOwner)+'</code> · Callback home <code>'+esc(r.callbackHome)+'</code>'}</p></section>`).join('')}
    <h3>Separate upstream checks</h3>${record.storageTests.map(t=>`<pre>${esc(t)}</pre>`).join('')}
    <h3>Fixture SHA-256</h3><pre>${esc(f.sha256)}</pre>
    <h3>Recorded summary SHA-256</h3><pre>${report.sourceSha256}</pre>
    <h3>Limits</h3><ul>${p.limits.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul>
    <button class="secondary" id="export">${icon('save')}Download recorded JSON</button>`)
  $('#export').onclick=()=>download(record,'hermes-151672-recording')
}
const checkMark=c=>['pass','fail'].includes(c.status)?mark(c.status==='pass'):
  `<span class="mark caution">${icon(c.status==='warning'?'warning':'info')}</span>`
const cellClass=c=>c.status==='fail'?'bad':c.status==='pass'?'':'concern'
const level=r=>r.decision==='GO'?'positive':r.decision==='NO-GO'?'negative':'unclear'

function riskDetails() {
  const r=report[target]
  const row=release()
  const regressions=r.checks.filter(c=>r.regressions.includes(c.id))
  openDetail('How the recommendation works',esc(r.tag)+' · '+r.decision,`
    <p><b>${esc(r.action)}</b></p>
    <p>${esc(r.reason)}</p>
    <h3>Compared with ${esc(report.baseline.tag)}</h3>
    ${regressions.length?`<ul>${regressions.map(c=>`<li>${esc(c.impact)}</li>`).join('')}</ul>`:
      '<p>No confirmed pass-to-fail changes in these checks.</p>'}
    <h3>Expected instruction</h3><blockquote>${esc(record.fixture.rule)}</blockquote>
    <h3>Memory returned after /new</h3><pre>${esc(row?.recall??'No recorded text')}</pre>
    ${row?.refusal?`<h3>Recorded refusal</h3><code>${esc(row.refusal)}</code>`:''}
    <h3>Baseline caveat</h3><p>${esc(report.baseline.reason)}</p>
    <h3>Decision rules</h3>
    <ul><li><b>GO</b> requires all seven checks to pass under the planner profile. It applies only to this recorded workflow.</li>
    <li><b>NO-GO</b> means one or more required checks failed on complete evidence. A repair is suggested only if it passes the same checks.</li>
    <li><b>REVIEW</b> means evidence is missing, contradictory or unsuitable for comparison. No repair is recommended.</li></ul>
    <p>${esc(report.scope)} An upgrade always requires a separate human decision.</p>
    <div class="refs">${sources()}</div><h3>Policy</h3><code>${esc(report.policy)}</code>
    <h3>Recorded summary SHA-256</h3><pre>${esc(report.sourceSha256)}</pre>
    <button class="secondary" id="export">${icon('save')}Download assessment JSON</button>`)
  $('#export').onclick=()=>download({report,record},'hermes-risk-assessment')
}

function summaryPanel(){
  const r=report[target], other=target==='candidate'?'fixed':'candidate'
  const alternative=report[other]
  const suggested=target==='candidate' && report.recommendedTag
  const rule=r.checks.find(c=>c.id==='rule')
  const profile=r.checks.find(c=>c.id==='profile')
  const impact=rule.status==='fail' && r.decision==='NO-GO'
    ?'The new session lost the reminder to keep supplier email in drafts. No email was sent.'
    :r.decision==='NO-GO'?r.reason+' '+r.action:r.reason
  const next=suggested?'Review '+report.recommendedTag:'Compare '+(alternative.tag??'release')
  return `<section class="outcome surface ${level(r)}" aria-label="Automatic recommendation">
    <div class="result"><span class="eyebrow">Recommendation</span>
      <strong>${r.decision}</strong>
      <div class="versions">${esc(report.baseline.tag)} ${icon('arrow')} ${esc(r.tag)}</div></div>
    <div class="rationale">
      <h2>${esc(r.headline)}</h2>
      <p>${esc(rule.status==='fail' && r.decision==='NO-GO'?'Skip '+r.tag+'. ': '')}${esc(impact)}</p>
      <button class="linkBtn" id="explain">${icon('info')}Why this decision?</button></div>
    <div class="alternative">
      <span class="eyebrow">${suggested?'Suggested repair':'Also recorded'}</span>
      ${alternative.tag?`<button class="jump" id="switchRelease">${esc(next)} ${icon('arrow')}</button>`:'No comparison available'}
      <small>${suggested?'Passed all seven checks':alternative.decision+' · '+roles[other]}</small>
    </div>
  </section>
  <div class="grid reportgrid">
    <div class="surface matrix">
      <div class="cardhead"><h2>${letter}Version comparison</h2><button id="evidence" class="linkBtn">${icon('file')}View evidence</button></div>
      <div class="rule">${icon('note')}${holly}<div><div class="eyebrow">Standing instruction</div><p>“${esc(record.fixture.rule)}”</p></div></div>
      ${matrix()}
      <div class="finding">${icon('info')}<div><strong>${profile.status==='fail'?'Profile check failed':'Profile check'}</strong>
        <p>${esc(profile.status==='fail'?profile.impact:profile.status==='pass'?
          'The callback and the memory provider both used the planner profile.':'The recording does not establish the callback profile.')}</p>
        ${release()?.refusal?`<code>${esc(release().refusal)}</code>`:''}
      </div></div>
    </div>
    <aside id="decision" class="surface"></aside>
  </div>`
}

function matrix(){
  const list=[report.baseline,report.candidate,report.fixed]
  return `<div class="tablewrap"><table aria-label="Recorded checks by release"><thead><tr><th scope="col">Check</th>
    ${list.map(r=>`<th scope="col" class="${r.role} ${target===r.role?'selected':''}">
      ${gift}<span class="kind">${roles[r.role]}</span><strong>${esc(r.tag??'Unknown')}</strong></th>`).join('')}</tr></thead>
    <tbody>${list[0].checks.map((check,i)=>`<tr data-check="${i}"><th scope="row">${esc(check.label)}</th>
      ${list.map(r=>{
        const c=r.checks[i]
        return `<td class="${cellClass(c)}"><span class="cell">${checkMark(c)}${esc(c.value)}</span></td>`
      }).join('')}</tr>`).join('')}</tbody></table></div>`
}

function keepDraft(){
  const current=$('#reviewForm')
  if(current)drafts.set(target,{verdict:current.elements.verdict.value,note:$('#reason').value})
}
function choose(role,fromSweater=false){
  keepDraft()
  const mending=target==='candidate' && role==='fixed' && !!report.recommendedTag
  target=role
  review(mending)
  $(fromSweater?'#knitSwitch':'#version')?.focus({preventScroll:true})
}

function decision(){
  if(fly){
    $('#decision').innerHTML=`<div class="cardhead"><h2>${santa}Human review</h2>${holly}</div>
      <div class="limits"><b>Historical comparison</b><p>${esc(report.scope)}</p>
        <p>Review the worker’s synthetic task and the upstream repair evidence before deciding.</p>
        <p><a href="#rudy" class="external">Open Fly rehearsal ${icon('arrow')}</a></p></div>`
    return
  }
  const r=release(), assessment=report[target]
  if(!r?.commit || !r.tag){
    $('#decision').innerHTML='<div class="scope">The release identity is incomplete. Review is unavailable.</div>'
    return
  }
  const prior=saved()
  const stale=prior && (prior.sourceSha256!==report.sourceSha256 || prior.policy!==report.policy)
  const draft=drafts.get(target)??(stale?null:prior)
  const failing=assessment.decision!=='GO'
  $('#decision').innerHTML=`<div class="cardhead"><h2>${santa}Human review</h2>${icon('review')}${holly}</div>
    <form id="reviewForm">
      <label for="version">Release to review</label><div class="select"><select id="version">
      ${[report.candidate,report.fixed].filter(x=>x.tag).map(x=>`<option value="${x.role}" ${target===x.role?'selected':''}>${esc(x.tag)} · ${roles[x.role]}</option>`).join('')}</select>${icon('down')}</div>
      <div class="reviewAdvice ${level(assessment)}"><b>${assessment.decision}</b> ${failing?'Hold for this workflow':'Recorded scenario only'}</div>
      <fieldset><legend>Your decision</legend><div class="choices">${['Go','No-go'].map((v,i)=>`<label class="${i?'nogo':'go'}"><input type="radio" name="verdict" value="${v}" ${draft?.verdict===v?'checked':''} required>${icon(i?'fail':'ok')}${v}</label>`).join('')}</div></fieldset>
      <label for="reason">Review note <span id="hint">Optional</span></label>
      <textarea maxlength="600" rows="3" id="reason" placeholder="Add a reason for your decision…">${esc(draft?.note??'')}</textarea>
      <button class="primary" id="submit" disabled>${prior?'Update':'Save'} decision ${icon('arrow')}</button>
      <p role="status" class="status" id="decisionStatus">${stale?'Saved on an earlier policy or recording. Review again.':prior?`Saved ${esc(prior.verdict)} · ${fmt(prior.at)}`:'Saved in this browser only. No update will run.'}</p>
      ${prior?'<button class="linkBtn exportDecision" type="button" id="downloadDecision">Download saved review</button>':''}
    </form>
    <div class="limits"><b>Evidence limits</b><p>${esc(report.scope)}</p>
      <p>This browser review is separate from <a class="external" href="#rudy">Rudy’s rehearsal approval</a>.</p></div>`
  $('#version').onchange=e=>choose(e.target.value)
  const f=$('#reviewForm')
  const validate=()=>{
    const needsNote=failing&&f.elements.verdict.value==='Go'
    $('#hint').textContent=needsNote?'Required to override':'Optional'
    $('#reason').required=needsNote
    $('#submit').disabled=!f.elements.verdict.value||(needsNote&&!$('#reason').value.trim())||
      (!stale&&prior?.verdict===f.elements.verdict.value&&prior?.note===$('#reason').value.trim())
  }
  f.oninput=validate
  if(prior)$('#downloadDecision').onclick=()=>download(prior,'review-'+r.tag)
  f.onsubmit=e=>{
    e.preventDefault()
    validate()
    if($('#submit').disabled)return
    try{
      localStorage.setItem(key(),JSON.stringify({tag:r.tag,commit:r.commit,verdict:f.elements.verdict.value,note:$('#reason').value.trim(),
        at:new Date().toISOString(),source:'Recorded Sandcovery observation',fixture:record.fixture.sha256,
        policy:report.policy,recommendation:assessment.decision,sourceSha256:report.sourceSha256,applied:false}))
      drafts.delete(target)
      decision()
    }catch{$('#decisionStatus').textContent='Browser storage unavailable. Your decision was not saved.'}
  }
  validate()
}

function review(mending=false){
  main.innerHTML=`${workshop({report,target,icon,esc,mending})}
    <div class="heading riskTitle"><div class="reportName">${globe}<div><div class="eyebrow">Hermes Agent <span>/</span> Memory after /new</div>
    <h1>Upgrade risk report</h1></div></div>
    <div class="reportTools"><div class="source">${icon('db')}<div><b>Recorded on Sandcovery</b><small>${new Date(record.provenance.dateUtc).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})} UTC · 1 run per version</small></div></div>
    <button id="card" class="linkBtn">${icon('save')}Save sweater</button>
    <button id="downloadReport" class="secondary">${icon('save')}Download report</button></div></div>
    <div aria-live="polite" class="visuallyHidden">${esc(report[target].tag)} · ${report[target].decision}</div>
    ${summaryPanel()}
    <div class="foot">Based on a historical Sandcovery recording. Fly results are separate. No upgrade will run.<div class="refs">${sources()}</div></div>`
  $('#evidence').onclick=evidence
  $('#explain').onclick=riskDetails
  if(fly)$('#runRudy').innerHTML='Open Fly rehearsal '+icon('arrow')
  $('#runRudy').onclick=()=>{
    startRudy=!fly
    location.hash='rudy'
  }
  wireWorkshop({root:main,result:report[target],candidate:report.candidate,explain:riskDetails,
    switchVersion:()=>choose(target==='candidate'?'fixed':'candidate',true)})
  $('#downloadReport').onclick=()=>download(markdown,'hermes-upgrade-risk','md')
  $('#card').onclick=()=>download(sweaterCard(report[target],record.fixture.rule),'hermes-'+target+'-sweater','svg')
  if($('#switchRelease'))$('#switchRelease').onclick=()=>choose(target==='candidate'?'fixed':'candidate')
  decision()
}
function labReceipt(){
  openDetail('Local verification','Orchard · Data only',`
    <p>Run <code>${demo.run}</code> used the local filesystem simulator. The checks below describe local data. They provide no evidence about Fly speed, durability or billing.</p>
    <h3>Verified steps</h3><ol>${demo.checks.map(x=>'<li>'+esc(x.step)+'</li>').join('')}</ol>
    <h3>Saved JSON · SHA-256</h3>${['seed','a','b'].map((key,i)=>`<section class="entry"><b>${['Template','Branch A','Branch B'][i]}</b><pre>${demo.hashes[key]}</pre><pre>${esc(JSON.stringify(demo.state[key],null,2))}</pre></section>`).join('')}
    <button class="secondary" id="export">${icon('save')}Download local receipt</button>`)
  $('#export').onclick=()=>download(demo,'orchard-local-'+demo.run)
}
function branch(key,label,desc){
  const state=demo.state[key]
  return `<article class="branch ${key}">
    <div class="branchhead">${icon(key==='seed'?'box':'branch')}${gift}<strong>${label}</strong><code>${demo.hashes[key].slice(0,8)}</code></div>
    <p>${desc}</p><div class="sheet"><b>Orchard</b>
    ${state.tasks.map(t=>`<div class="task ${t.done?'done':''}"><span>${t.done?icon('ok'):''}</span>${esc(t.title)}</div>`).join('')}
    <div class="pair">Layout <b class="${key==='b'?'changed':''}">${esc(state.preferences.layout)}</b></div>
    <div class="pair">Units <b>${esc(state.preferences.units)}</b></div></div>
  </article>`
}
function labBody(error){
  $('#labContent').innerHTML=error?`<div class="surface blank" role="alert">${esc(error)}</div>`:demo?`
  <div class="surface forkpanel">
    <div class="cardhead"><h2>${globe}Orchard project</h2><button class="linkBtn" id="receipt">${icon('file')}View receipt</button></div>
    <div class="diagram">
      ${branch('seed','Checkpoint v1','Original JSON, unchanged')}
      <div class="forkline" aria-hidden="true"><i></i></div>
      ${branch('a','Branch A','Field notes marked complete')}
      ${branch('b','Branch B','Layout switched to board')}
    </div>
    <div class="verified">${mark(true)}<div><strong>${demo.checks.length} checks passed · State verified on disk</strong>
    <p>Both branches started from v1. Neither changed the other branch or the original project.</p></div>
    <button class="secondary" id="verify">${icon('reload')}Verify again</button></div>
  </div><div class="foot"><span>Local run <code>${demo.run}</code> · ${fmt(demo.createdAt)}</span><span role="status" id="verifyStatus">Read from disk at ${new Date(demo.verifiedAt).toLocaleTimeString()}</span></div>
  `:`<div class="surface blank">${icon('branch')}${globe}<h2>Start with one project</h2><p>Save Orchard as checkpoint v1, then make a different change in each of two local copies.</p></div>`
  if($('#receipt'))$('#receipt').onclick=labReceipt
  if($('#verify'))$('#verify').onclick=()=>loadDemo('GET',true)
}
async function loadDemo(method,verify=false){
  const btn=$('#start')
  if(!btn||btn.disabled)return
  btn.disabled=true
  if($('#verify'))$('#verify').disabled=true
  try {
    const result=await request('/api/demo',method)
    if(!btn.isConnected)return
    demo=result
    labBody()
    if(verify&&demo)$('#verifyStatus').textContent='Rechecked saved files at '+new Date(demo.verifiedAt).toLocaleTimeString()
  } catch(e){ if(btn.isConnected)labBody(e.message) }
  finally{btn.disabled=false}
}
function lab(){
  main.innerHTML=`<div class="heading"><div class="reportName">${gift}<div><div class="eyebrow">Fly Sprites 2 <span>/</span> Local simulation</div>
    <h1>Local forks</h1></div></div>
    <button class="primary" id="start">${icon('play')}Run local demo</button></div>
    <p class="intro">Test independent edits on a synthetic task list. No Fly resources, credentials or agent code are used.</p>
    <div id="labContent" aria-live="polite">Reading local state…</div>
    <details class="scope surface"><summary>Why are these forks simulated? ${icon('down')}</summary>
    <p>Testing both branches on Fly would need one private Sprite with a persistent disk, one checkpoint and two temporary forks.</p>
    <p>On Fly, <a class="linkBtn" href="#replay">two edits ran sequentially</a> on one Sprite. Native forks remain untested.</p>
    ${link('https://docs.fly.io/sprites/concepts/checkpoints','Fly checkpoint documentation')}</details>`
  $('#start').onclick=()=>loadDemo('POST')
  loadDemo('GET')
}
const price=value=>Number.isFinite(value)?'$'+value.toFixed(6):'Pending'
function showReceipt(report) {
  openDetail('Fly run details','Recorded evidence · Read only',`
    <p>Orchard is a fixed task list. Each read compares the exact file bytes with the local fixture and computes SHA-256 on this Mac.</p>
    ${report.attempts.map((run,i)=>`
      <section class="entry"><h3>Attempt ${i+1} · ${run.failure?'Incomplete':'Verified'}</h3>
      <code>${esc(run.name)}</code>
      <p>${run.failure?esc(run.failure.detail):'The edit survived a cold stop. The restored bytes matched the original file.'}</p>
      ${run.steps.filter(x=>x.sha256).map(x=>`<small>${esc(x.step)} · ${x.bytes} bytes</small><pre>${esc(x.sha256)}</pre>`).join('')}
      <h3>Lifecycle requests · UTC</h3>
      <pre>${run.requests.filter(r=>r.method!=='GET').map(r=>esc(r.time.slice(11,23)+'  '+r.status+'  '+r.method+' '+
        (r.route==='collection'?'/sprites':r.route||'/'+run.name)+(r.types?'\n              '+r.types.join(' → '):''))).join('\n')}</pre>
      <small>POST /exec only reads the fixed file. No shell or agent ran.</small>
      <h3>Usage estimate · ${price(report.estimatedUsdByAttempt[i])}</h3>
      <pre>${esc(JSON.stringify(run.meter.usage,null,2))}</pre>
      <small>Fly counts platform tunnels in network egress. This meter alone cannot identify the destination.</small></section>`).reverse().join('')}
    <h3>${report.redacted?'Redacted receipt':'Billing observations · USD'}</h3>
    ${report.redacted?'':`<pre>${esc(JSON.stringify(report.billing.observations,null,2))}</pre>`}
    <p>${esc(report.billing.source)}</p>
    <button class="secondary" id="export">${icon('save')}Download Fly receipt</button>`)
  $('#export').onclick=()=>download(report,'orchard-fly-restore')
}

async function restore(){
  main.innerHTML='<p id="loading" role="status">Verifying the local copy of the Fly receipt…</p>'
  const loading=$('#loading')
  let report
  try{report=await request('/api/restore')}
  catch(e){if(loading.isConnected)loading.textContent=e.message;return}
  if(!loading.isConnected)return
  const run=report.attempts.at(-1)
  const step=key=>run.steps.find(x=>x.step===key)
  const verified=!run.failure
  const measures=[
    ['initial','Original file','Field notes open'],
    ['edited','After edit','Field notes complete'],
    ['reopened','After cold stop','Field notes complete'],
    ['restored','After restore','Field notes open']
  ]
  const bills=report.billing.observations
  const before=bills.find(b=>b.at===step('preflight').billingCheckedAt),after=bills.at(-1)
  const usd=n=>'$'+n.toFixed(2)
  const observed=field=>usd(before[field])+' → '+usd(after[field])
  const count=report.attempts.length
  const costs=report.estimatedUsdByAttempt
  const combined=costs.every(Number.isFinite)?costs.reduce((sum,n)=>sum+n,0):null
  const elapsed=(Date.parse(step('inventory').time)-Date.parse(step('preflight').time))/1000
  main.innerHTML=`
    <div class="heading"><div class="reportName">${globe}<div><div class="eyebrow">Fly Sprites 2 <span>/</span> Orchard</div>
      <h1>Checkpoint restore</h1></div></div>
      <div class="source">${icon('db')}<div><b>Recorded on Fly</b><small>${fmt(step('create').time)} · Read only</small></div></div></div>
    <div class="advice ${verified?'clear':'hold'}">${icon(verified?'ok':'warning')}<div>
      <b>${verified?'Restore verified':'Restore unverified'} · Attempt ${count} · ${elapsed.toFixed(3)} s including cleanup</b>
      <p>${verified?'The edit survived a cold stop. Restoring v1 returned the original 173 bytes.':
        'The original file matched. The checkpoint request returned HTTP 200, but the client could not confirm completion. Testing stopped before the edit.'}</p>
      </div></div>
    <div class="grid flygrid">
      <section class="surface"><div class="cardhead"><h2>${letter}File checks</h2>
        <button class="linkBtn" id="flyReceipt">${icon('file')}View receipt</button></div>
        <div class="timeline">${measures.map(([key,label,desc])=>{
          const item=step(key)
          return `<div class="readback">${item?mark(true):'<span class="unrun" aria-hidden="true"></span>'}
            <div><b>${label}</b><small>${item?desc:'Not run'}</small></div>
            ${item?`<div class="checksum"><code>${esc(item.sha256.slice(0,12))}…</code><small>${item.bytes} bytes · SHA-256</small></div>`:''}</div>`
        }).join('')}</div>
        <div class="finding">${icon('info')}<div><strong>Scope of this test</strong>
          <p>One private Sprite at a time, one synthetic JSON file. No model, agent or external service ran. The two forks run only in the local simulation.</p>
          <a class="linkBtn" href="#lab">See local forks ${icon('arrow')}</a></div></div>
      </section>
      <aside class="surface"><div class="cardhead"><h2>${gift}Cleanup &amp; billing</h2>${icon('box')}</div>
      <div class="flyfacts">
        <div class="cell">${mark(true)}<b>${count===1?'Temporary Sprite deleted':'Both temporary Sprites deleted'}</b></div>
        <p>${verified?'After deleting v1, the checkpoint list was empty. ':''}The operator confirmed the existing inventory was unchanged.</p>
        ${report.redacted?'<small>Account balances and Sprite names withheld.</small>':`<div class="pair">Trial used <b>${observed('trialUsed')}</b></div>
        <div class="pair">Monthly used <b>${observed('monthlyUsed')}</b></div>
        <div class="pair">Upcoming invoice <b>${observed('upcoming')}</b></div>`}
        <div class="pair">This run, estimated <b>${price(costs.at(-1))}</b></div>
        ${count>1?`<div class="pair">Both runs, estimated <b>${price(combined)}</b></div>`:''}
        <small>USD · ${fmt(after.at)}<br>${report.redacted?'Public rates applied to metered usage.':'Billing rounds to cents. Usage may post later.'}</small>
        <button class="secondary" id="saveFly">${icon('save')}Download receipt</button>
      </div></aside>
    </div>
    <div class="foot"><span>${report.redacted?'Run alias':'Last Sprite'} <code>${esc(run.name)}</code> · API ${esc(report.api)}</span>
      <span>Read-only record · Offline review</span></div>
    ${count>1?'<details class="scope surface"><summary>First attempt · Incomplete '+icon('down')+'</summary><p>'+esc(report.attempts[0].failure.detail)+'</p><p>The second attempt received both <code>info</code> and <code>complete</code>. The client also verified v1 through its listing and detail record before changing the file.</p></details>':''}
    <details class="scope surface"><summary>Cost estimate and test limits ${icon('down')}</summary>
      <p>The usage estimate applies public rates to Fly’s CPU seconds, memory and storage byte-seconds and storage writes and listings. The separate preflight estimate of $0.063 assumed five minutes, 1 CPU, 2 GB RAM, 100 GiB hot, 200 GiB cold and 10,000 writes and listings.</p>
      <p>A checkpoint covers the filesystem and service definitions. It cannot recover live memory or external accounts. The version review uses a separate earlier recording from Sandcovery.</p>
      ${link(report.estimate.source,'Fly pricing')}</details>`
  $('#flyReceipt').onclick=()=>showReceipt(report)
  $('#saveFly').onclick=()=>download(report,'orchard-fly-restore')
}
let stopPage, reportError, startRudy=false
function route(){
  keepDraft()
  stopPage?.()
  stopPage=null
  modal.close()
  const selected=[...document.querySelectorAll('nav a')].find(a=>a.hash===location.hash)?.hash??
    (fly?'#rudy':'#review')
  main.classList.toggle('reviewPage',selected==='#review')
  for(const tab of document.querySelectorAll('nav a')){
    tab.setAttribute('aria-current',tab.hash===selected?'page':'false')
  }
  if(selected==='#rudy')stopPage=showRudy({main,request,icon,esc,download,openDetail,fmt,fly,live,start:startRudy})
  else if(selected==='#replay')stopPage=showReplay({main,request,icon,esc,download,openDetail,fmt,price})
  else if(selected==='#lab')lab()
  else if(selected==='#restore')restore()
  else if(reportError)main.textContent=reportError
  else review()
  startRudy=false
}
function setTheme(knit){
  document.body.classList.toggle('knit',knit)
  $('#theme').setAttribute('aria-pressed',String(knit))
  $('#theme span').textContent=knit?'Plain mode':'Sweater mode'
}
let knit=true
try{knit=localStorage.getItem('acl-theme')!=='plain'}catch{}
setTheme(knit)
$('#theme').onclick=()=>{
  knit=!knit
  setTheme(knit)
  try{localStorage.setItem('acl-theme',knit?'knit':'plain')}catch{}
}
// Resolve the deployment before exposing any controls that start local work.
let fly,live=false
try{
  const context=await request('/api/context')
  if(typeof context?.fly!=='boolean') throw Error('Missing deployment context.')
  fly=context.fly
  live=fly && context.live===true
}catch{
  main.textContent='Patchmas could not verify the workspace mode. Reload before reviewing.'
}
if(fly!==undefined){
  if(fly){
    $('#labTab').remove()
    $('#rudyTab').textContent='Fly rehearsal'
  }
  try{
    const result=await request('/api/report')
    record=result.record
    report=result.report
    markdown=result.markdown
  }catch(e){reportError='Unable to load the version review. '+e.message}
  route()
  window.addEventListener('hashchange',route)
}
