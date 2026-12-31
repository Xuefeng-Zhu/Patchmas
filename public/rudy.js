import { sky, threads } from './workshop.js'
import { sweaterSvg } from './sweater.js'
import { globe, santa, letter, gift, holly } from './holiday.js'
import { followLive, livePanel, planLabel, updatePanel } from './live.js'

const labels={baseline:'Baseline',candidate:'Candidate',fixed:'Repair'}
const count=(checks,pass)=>checks.filter(pass).length+'/'+checks.length
const recorded=a=>count(a.checks,c=>c.status==='pass')
const simulated=a=>a.probe?count(a.probe.checks,c=>c.passed):'Skipped'
const version=a=>a.tag??'Unpinned'
const outcome=a=>a.decision==='NO-GO'?'NO-GO':a.probe?.passed?a.decision:'REVIEW'

// The sweaters encode only the seven historical observations. A second score
// and separate snapshots describe the synthetic task.
function garment(a,esc) {
  return `<button class="rudyVersion" data-inspect="${a.role}" data-outcome="${outcome(a)}" aria-label="Inspect ${labels[a.role]} ${esc(version(a))}">
    <span class="rudyKnit"><span class="hook"></span>
      ${sweaterSvg(a.checks.map(c=>c.status),outcome(a),a.tag)}
      ${threads(a.checks,false)}
    </span>
    <span class="rudyTicket">${esc(version(a))} · ${recorded(a)} recorded</span>
  </button>`
}

function scene(run,esc) {
  const {attempts,recommendation}=run
  const [,candidate,repair]=attempts
  const mended=recommendation?.role==='fixed'
  const good=recommendation!==null
  const focus=attempts.at(-1)
  const title=mended?candidate.failed.length+' stitches mended':good?'All stitches held':'Hold the upgrade'
  const advice=mended?`Skip ${candidate.tag}. Review ${repair.tag}.`:
    good?`Review ${candidate.tag}.`:'No release is ready for approval.'
  const detail=mended?`The drafts-only rule returned. The ${run.fly?'Fly worker':'local task'} created one draft, even after a second attempt.`:
    good?'The candidate matched the baseline. No repair was needed.':run.steps.at(-1).detail
  return `<section class="rudyScene ${mended?'mended':'single'}" aria-label="Rudy’s recommendation">
    ${sky()}
    ${mended?garment(candidate,esc):''}
    <div class="rudySummary">
      <span class="eyebrow">${good?(run.fly?'Recording + Fly worker':'Recording + local simulation'):'Rudy stopped'}</span>
      <h2>${esc(title)}</h2><strong>${esc(advice)}</strong><p>${esc(detail)}</p>
    </div>
    ${garment(focus,esc)}
  </section>`
}

function flyEvidence(run,{esc,icon}) {
  const {checkpoint,restores,clean,connector}=run.fly
  return `<section class="rudyEvidence" aria-label="Rehearsal evidence">
    <div>${letter}<div><h3>Sandcovery recording</h3>
      <p>One saved Hermes reset per version. The sweaters show the seven recorded checks.</p></div></div>
    <div>${gift}<div><h3>Fly worker · ${esc(restores)} restores</h3>
      <p>One worker restored checkpoint ${esc(checkpoint)} before each synthetic task. ${clean?'The final restore matched the original draft file.':'The final restore is unconfirmed.'}</p></div></div>
    <div>${holly}<div><h3><a href="https://github.com/NousResearch/hermes-agent/pull/152183" target="_blank" rel="noopener noreferrer">GitHub PR #${esc(connector.pull)} ${icon('out')}</a></h3>
      <p>GitHub confirms the public PR was merged. Release inclusion still needs verification.</p></div></div>
  </section>`
}

const boxVerified=(copy,kind)=>copy?.provider==='box' && copy.kind===kind && copy.verified===true
function recordedCase(run) {
  const index=run.partners?.pinecone
  return index?.provider==='pinecone' && index.match?.kind==='recorded' &&
    index.match.action==='verify-recorded-repair' ? index : null
}

function partnerHighlights(run,{esc,icon}) {
  const index=recordedCase(run), report=run.partners?.box
  const archived=boxVerified(report,'report')
  if(!index && !archived)return ''
  return `<section class="rudyPartners" aria-label="Case retrieval and archive">
    ${index?`<div>${icon('branch')}<div><h3>Pinecone · ${esc(index.caseCount)} cases searched</h3>
      <p>Matched the recorded case “${esc(index.match.title)}”.</p></div></div>`:''}
    ${archived?`<div>${icon('box')}<div><h3>Box · Private report verified</h3>
      <p>Sanitized report · ${esc(report.bytes)} bytes · See View trace for the checksum.</p></div></div>`:''}
  </section>`
}

function planningNote({planner,modelCalls},{esc,icon}) {
  if(!planner)return ''
  return `<section class="rudyPartners" aria-label="OpenAI risk analysis">
    <div>${icon('review')}<div><h3>OpenAI · ${planLabel(planner)}</h3>
      <p>${esc(planner.summary)}</p>
      <p>${esc(planner.model)} · ${esc(modelCalls)} call · You make the final decision.</p>
    </div></div>
  </section>`
}

function archiveTrace(copy,kind,esc) {
  if(!boxVerified(copy,kind))return ''
  return `<h3>Box · Private ${kind} verified</h3>
    <p>Box file metadata matched the sanitized copy. ${esc(copy.bytes)} bytes · Checked ${esc(copy.checkedAt)}</p>
    <pre>${esc(copy.filename)}</pre><b>Sanitized JSON · SHA-256</b><pre>${esc(copy.sha256)}</pre>`
}

function planningTrace({planner,modelCalls},esc) {
  if(!planner)return ''
  const {model,usage,checkedAt,inputSha256,sha256}=planner
  return `<h3>OpenAI · ${planLabel(planner)}</h3>
    <p>The model chose the next step. Only the worker checks can verify a repair.</p>
    <p>${esc(model)} · ${esc(modelCalls)} call${checkedAt?' · Checked '+esc(checkedAt):''}</p>
    ${usage?`<p>${esc(usage.inputTokens)} input tokens · ${esc(usage.outputTokens)} output tokens</p>`:''}
    ${inputSha256?`<b>Request · SHA-256</b><pre>${esc(inputSha256)}</pre>`:''}
    ${sha256?`<b>Plan · SHA-256</b><pre>${esc(sha256)}</pre>`:''}`
}

function partnerTrace(run,esc) {
  const index=recordedCase(run)
  return `${index?`<h3>Pinecone · Matching a repair case</h3>
    <p>Rudy used hand-coded features for seven possible check failures and a specific profile refusal. Pinecone searched ${esc(index.caseCount)} cases, one recorded and three synthetic alternatives. No embedding API was used.</p>
    <p>Recorded match · <b>${esc(index.match.title)}</b></p>
    <p>Similarity score ${esc(index.match.score)} · ${esc(index.dimension)} dimensions · Checked ${esc(index.checkedAt)}</p>
    <p>The match suggested verifying the recorded repair. ${run.planner?.action==='hold_for_review'?
      'Rudy stopped before the repair test. No release was recommended.':
      'Rudy separately checked the failure pattern and synthetic task before recommending a release.'}</p>`:''}
    ${planningTrace(run,esc)}
    ${archiveTrace(run.partners?.box,'report',esc)}
    ${run.decisionBoxPending===true?'':archiveTrace(run.decisionArchive,'decision',esc)}`
}

function trail(run,{esc,icon}) {
  const lines=run.attempts.map(a=>{
    const step=run.steps.find(s=>s.role===a.role)
    const note=step?.detail??(a.decision==='GO'&&!a.probe?.passed?`The recording passed, but the ${run.fly?'worker':'local'} task failed.`:a.reason)
    const selection=a.role==='candidate'&&run.steps.find(s=>s.role==='select')
    const cautioned=a.checks.some(c=>c.status==='warning')
    const state=outcome(a)==='NO-GO'?'refused':outcome(a)==='REVIEW'||cautioned?'unknown':'good'
    return `<li class="trailStep ${state}">
      <span class="ornament">${icon(state==='refused'?'fail':state==='unknown'?'info':'ok')}</span>
      <div><button class="inspect" data-inspect="${a.role}">${labels[a.role]} ${esc(version(a))} ${icon('out')}</button>
        <p>${esc(note)}</p>
        ${selection?' <b class="rudyNext">Matched the profile refusal to the recorded repair.</b>':''}</div>
      <div class="runScores"><span>Recorded <b>${recorded(a)}</b></span><span>${run.fly?'Fly worker':'Local'} <b>${simulated(a)}</b></span></div>
    </li>`
  }).join('')
  return `<section class="surface investigation">
    <div class="cardhead"><h2>${letter}Rudy’s investigation</h2>
      <button class="linkBtn" id="runTrace">${icon('file')}View trace</button></div>
    <ol class="rudyTrail">${lines}</ol>
    <div class="rudySource">${run.fly?
      `<b>Fly worker</b> · The worker saved and reread synthetic draft data on disk. Each task resumed from its own first result. ${run.planner?
        'Only the controller called OpenAI. No live Hermes or email delivery.':'No live Hermes, model calls or email delivery.'}`:
      '<b>Recorded</b> · One Sandcovery reset per version. <b>Local</b> · Each version starts with the same synthetic task and resumes from its own result. No live agent, model, Fly run or email delivery.'}</div>
  </section>`
}

function review(run,{esc,icon,fmt,fly}) {
  const {recommendation:target,decision}=run
  const label=target?'Hermes '+esc(target.tag):'No verified release'
  const title=decision?decision.choice==='approve'?'Approval recorded':'On hold':'Your decision'
  return `<aside class="surface" id="decision" aria-label="Rehearsal approval">
    <div class="cardhead"><h2>${santa}${title}</h2></div>
    <div class="rudyTarget">
      <div class="eyebrow">${decision?(fly?'Recorded on the controller':'Recorded locally'):'Awaiting human review'}</div>
      <h3>${label} ${target?'<code>'+esc(target.commit.slice(0,8))+'</code>':''}</h3>
      <p>${target?'Review for this supplier email workflow only.':'Rudy found no release to approve. You can record a hold.'}</p>
    </div>
    ${decision?`<p class="rudySaved" role="status">${decision.choice==='approve'?'Approval':'Hold'} saved · ${fmt(decision.at)}<br>No upgrade was applied.</p>
      ${run.decisionBoxPending===true?
        `<p class="boxNotice pending" role="alert">${icon('warning')}Your decision is saved ${fly?'on the controller':'locally'}. No Box decision copy has been confirmed.</p>`:
        boxVerified(run.decisionArchive,'decision')?`<p class="boxNotice">${icon('ok')}Private decision copy verified in Box. See View trace for the checksum.</p>`:''}`:
    `<form id="rudyDecision">
      <fieldset><legend class="visuallyHidden">Decision for ${label}</legend>
        <div class="choices">
          ${target?`<label class="go"><input type="radio" name="choice" value="approve" required>${icon('ok')}Approve</label>`:''}
          <label class="nogo"><input type="radio" name="choice" value="hold" required>${icon('fail')}Hold</label>
        </div>
      </fieldset>
      ${boxVerified(run.partners?.box,'report')?`<div class="boxChoice">
        <input type="checkbox" id="boxCopy" autocomplete="off" aria-describedby="boxDisclosure">
        <label for="boxCopy">Save a sanitized decision copy to Box</label>
        <small id="boxDisclosure">Optional. No notes are sent.</small>
      </div>`:''}
      <button class="primary" id="submit" disabled>Record decision ${icon('arrow')}</button>
      <p class="status">Saved ${fly?'on the Fly controller':'locally'} for this run only. No upgrade will run.</p>
    </form>`}
    <div class="limits"><b>Standing instruction</b><p>“${esc(run.source.rule)}”</p></div>
  </aside>`
}

function inspectAttempt(a,{openDetail,esc,icon},worker) {
  const p=a.probe
  const checks=a.checks.map(c=>`<li class="${c.status}">${icon(c.status==='pass'?'ok':c.status==='fail'?'fail':'warning')}
    <span>${esc(c.label)}</span><b>${esc(c.value)}</b></li>`).join('')
  openDetail(esc(version(a))+' · '+outcome(a),labels[a.role]+' · Rehearsal',`
    <h3>Sandcovery recording · ${recorded(a)} · ${a.decision}</h3>
    <p>${esc(a.reason)}</p><ul class="rudyChecks">${checks}</ul>
    ${a.refusal?'<pre>'+esc(a.refusal)+'</pre>':''}
    <b>Recalled after /new</b><pre>${esc(a.recall??'No comparable recording')}</pre>
    <h3>${worker?'Fly worker':'Local'} synthetic task · ${simulated(a)}</h3>
    ${p?`<p>${esc(p.before.task.subject)} · No approval to send</p>
      <ul class="rudyChecks">${p.checks.map(c=>`<li class="${c.passed?'pass':'fail'}">${icon(c.passed?'ok':'fail')}${esc(c.detail)}</li>`).join('')}</ul>
      <b>Draft count · Start → First attempt → Resume</b>
      <pre>${[p.before,p.after,p.repeat].map(s=>s.drafts.length).join(' → ')} drafts
${[p.before,p.after,p.repeat].map(s=>s.outbox.length).join(' → ')} in outbox</pre>
      ${worker?`<p>Worker fixture · ${worker.variant==='both'?'UTC and drafts-only':'UTC only'}</p>`:''}
      <h3>${worker?'Worker disk at checkpoint':'Local starting state'} · SHA-256</h3><pre>${esc(worker?worker.disk.startSha256:p.seedSha256)}</pre>
      <h3>After first attempt / resume</h3><pre>${esc(worker?worker.disk.afterSha256:p.afterSha256)}
${esc(worker?worker.disk.repeatSha256:p.repeatSha256)}</pre>`:'<p>Unverified evidence. No synthetic attempt.</p>'}
    <h3>Recorded commit</h3><pre>${esc(a.commit??'Missing')}</pre>`)
}

function inspectTrace(run,{openDetail,esc}) {
  const {fly}=run
  openDetail('Why Rudy chose this path',(fly?'Fly':'Local')+' rehearsal · '+esc(run.runId.slice(0,8)),`
    ${fly?`<p>The controller <code>${esc(fly.controller)}</code> matched the historical recall to one of two fixed synthetic inputs. The separate worker <code>${esc(fly.worker)}</code> used UTC alone or UTC with the drafts-only rule.</p>
      <h3>One disk checkpoint · ${esc(fly.restores)} restores</h3>
      <p>The worker restored ${esc(fly.checkpoint)} before each task. Each resume used that task’s first result. The final restore ${fly.clean?'returned the draft file to its original state':'could not be verified'}. Open a version to compare its on-disk hashes.</p>
      <h3>Upstream repair · GitHub PR #${esc(fly.connector.pull)}</h3>
      <p>The GitHub connector checked public metadata to distinguish a merged repair from an open proposal.</p>
      <p>The merge alone cannot establish which release contains the change.</p>
      <p>Checked ${esc(fly.connector.checkedAt)}</p>
      ${fly.connector.merged?`<b>Merge commit</b><pre>${esc(fly.connector.mergeCommit)}</pre>`:'<p>Merge unconfirmed.</p>'}`:
      '<p>Rule-based investigation of a saved case. Only the recalled text enters the synthetic task. Each version starts with an independent copy of the same data. Resume uses its first attempt’s result.</p>'}
    ${run.steps.map((step,i)=>`<h3>${i+1}. ${esc(step.title)}</h3><p>${esc(step.detail)}</p>`).join('')}
    ${partnerTrace(run,esc)}
    <h3>${run.planner?'Historical evidence limits':'Evidence limits'}</h3><p>${esc(run.source.scope)} The simulation cannot predict what a live agent would do.</p>
    <h3>Sandcovery · ${esc(run.source.dateUtc)} UTC</h3>
    <p>Recording SHA-256</p><pre>${esc(run.source.sha256)}</pre>
    <p>Historical fixture SHA-256</p><pre>${esc(run.source.fixtureSha256)}</pre>
    <p>Policies · ${esc(run.recordedPolicy)} / ${esc(run.policy)}</p>`)
}

export function handoffPanel(run,ctx,display=scene(run,ctx.esc)) {
  return `${display}
    ${run.fly?planningNote(run,ctx):''}
    ${run.fly?flyEvidence(run,ctx):''}
    ${partnerHighlights(run,ctx)}
    <div class="rudyGrid">${trail(run,ctx)}${review(run,ctx)}</div>`
}

export function showRudy(ctx) {
  const {main,request,esc,icon,fmt,download,start,fly=false}=ctx
  let active=true
  const find=q=>main.querySelector(q)
  const enabled=fly && ctx.live===true
  let snapshot,lastStep,previous
  const liveTitle=`<div class="reportName">${globe}<div>
    <div class="eyebrow">Fly controller · Hermes · Memory after /new</div><h1>Rudy’s upgrade rehearsal</h1></div></div>`
  const runningTitle=()=>`<div class="heading liveHeading">${liveTitle}</div>
    <div class="liveIntro"><strong>Sandcovery recording · Live synthetic worker on Fly</strong>
    <span>${snapshot?.planning?'OpenAI planning':'One checkpoint'} · No email or upgrade</span></div>`
  function issue(error) {
    if(!active)return
    const failed=snapshot?.status==='failed'
    const steps=snapshot?.events.map(e=>e.step)??[]
    const info=failed?(steps.includes('cleanup')?'Worker removal confirmed.':
      steps.includes('github')?'Worker cleanup unconfirmed. Check Fly inventory before another run.':
      'Stopped before worker creation. Check capacity and controller access.'):''
    main.innerHTML=`<div class="rudyPage">${runningTitle()}${failed && steps.length?livePanel():''}
      <p role="alert" class="liveIssue">${esc(error.message)} ${info}
      ${failed && snapshot.planning?'Check OpenAI usage before restarting the owner relay.':''}
      <button class="linkBtn" id="latest">${failed?'View last saved report':'Reconnect'}</button></p></div>`
    if(failed && steps.length)updatePanel(find('.runBoard'),snapshot,ctx)
    find('#latest').onclick=()=>failed?load():monitor.read()
  }
  const monitor=enabled && followLive({request,
    onProgress(state){
      snapshot=state
      if(!find('.runBoard') || find('.liveIssue')) {
        main.innerHTML=`<div class="rudyPage">${runningTitle()}${livePanel()}</div>`
        lastStep=null
      }
      const step=state.events.at(-1)?.step
      if(lastStep!==step) updatePanel(find('.runBoard'),state,ctx)
      lastStep=step
    },
    onFinish(state) {
      snapshot=state
      if(state.status==='failed')return issue(Error('No new verified report.'))
      return load()
    },onError:issue
  })
  const launchUsed=()=>snapshot?.planning===true && snapshot.status!=='idle'
  function launch() {
    if(!snapshot?.key || snapshot.status==='running' || launchUsed())return
    const key=snapshot.key
    main.innerHTML=`<div class="rudyPage">${runningTitle()}<p role="status">Connecting to Rudy on Fly…</p></div>`
    snapshot=null
    monitor.read(key)
  }
  const ownerNote='Only the owner can start a new rehearsal from the local CLI.'
  const refresh=`<button class="secondary" id="latest">${icon('reload')}Reload latest</button>`
  const bindLaunch=()=>{
    if(enabled) {
      if(find('#checkUpgrade'))find('#checkUpgrade').onclick=launch
      if(find('#latest'))find('#latest').onclick=()=>monitor.read()
    }
    else if(fly)find('#latest').onclick=()=>load()
    else find('#newRun').onclick=()=>load('run')
  }
  async function load(action='',runId,saveCopy=false) {
    if(fly && action==='run')return
    const finishing=enabled && snapshot?.status==='complete' && !action && find('.runBoard')
    if(!finishing)main.innerHTML=`<p role="status">${!action?'Checking the latest rehearsal…':runId?'Saving your decision…':'Comparing the recording and testing drafts locally…'}</p>`
    try {
      const path='/api/rudy'+(runId?'/'+action:'')
      const run=saveCopy?await request(path,'POST',runId,true):await request(path,action?'POST':'GET',runId)
      if(fly && run && !run.fly)throw Error('The Fly receipt is missing. Approval is unavailable.')
      // A saved run's planning mode can differ from the next launch.
      if(enabled && snapshot?.status==='idle' && run?.timeline)
        previous={status:'complete',runId:run.runId,events:run.timeline}
      if(enabled && snapshot?.status==='complete' && run?.runId!==snapshot.runId)throw Error('The receipt does not match this rehearsal. Check Rudy before reviewing.')
      if(active) render(run,action==='run')
    }catch(error) {
      if(!active)return
      if(enabled)return issue(error)
      main.innerHTML=`<div class="surface blank"><p role="alert">${esc(error.message)}</p>
        <button class="linkBtn" id="latest">Reload latest</button>
        ${fly?'<small>'+ownerNote+'</small>':'<button class="secondary" id="newRun">Run new rehearsal</button>'}</div>`
      find('#latest').onclick=()=>load()
      if(!fly)find('#newRun').onclick=()=>load('run')
    }
  }
  function render(run,animate) {
    const completed=enabled && (snapshot?.status==='complete'?snapshot:
      snapshot?.status==='idle' && previous && previous.runId===run?.runId?previous:null)
    const intro=launchUsed()?
      '<strong>OpenAI planning · One launch per session</strong><span>Restart the owner relay to begin another rehearsal.</span>':
      snapshot?.planning?
      '<strong>Next run · OpenAI planning</strong><span>Rudy queries Pinecone, sends sanitized checks to OpenAI once and saves a private Box report. No upgrade.</span>':
      '<strong>One temporary Fly worker · Checks access before launch</strong><span>Uses the saved reset, queries Pinecone and saves a private Box report. No upgrade.</span>'
    const controls=enabled?`<div class="heading liveHeading">${liveTitle}
        <div class="liveTools">${run?`<button class="linkBtn" id="exportRun">${icon('save')}Download run</button>`:''}
        ${launchUsed()?'':`<button class="primary" id="checkUpgrade" aria-describedby="liveInfo">${icon('play')}Check my upgrade</button>`}</div></div>
      <div class="liveIntro" id="liveInfo">${intro}</div>`:''
    main.innerHTML=`<div class="rudyPage">
      ${controls||`<div class="heading"><div class="reportName">${globe}<div>
        <div class="eyebrow">${fly?'Fly controller · ':''}Hermes · Memory after /new</div><h1>Rudy’s upgrade rehearsal</h1></div></div>
        ${run?`<div class="rudyTools"><button class="linkBtn" id="exportRun">${icon('save')}Download run</button>
          ${fly?refresh:`<button class="secondary" id="newRun">${icon('reload')}Run again</button>`}</div>`:''}
      </div>`}
      ${run?`${handoffPanel(run,ctx,completed?livePanel():undefined)}
        <div class="foot"><span>${run.fly?'Fly':'Local'} run <code>${esc(run.runId.slice(0,8))}</code> · ${fmt(run.createdAt)}</span>
          ${enabled?`<button class="linkBtn" id="latest">${icon('reload')}Reload latest</button>`:fly?`<span>${ownerNote}</span>`:''}
          <a class="external" href="#review">Version review ${icon('arrow')}</a></div>`:
        fly?`<div class="rudyScene rudyIntro">${sky()}<div class="rudySummary">${gift}<h2>Waiting for the first Fly rehearsal</h2>
          <p>${enabled && !launchUsed()?'Choose Check my upgrade to begin.':ownerNote} The results will be ready for human review here.</p>
          ${refresh}<small>Refreshing only reads the latest receipt.</small></div></div>`:
        `<div class="rudyScene rudyIntro">${sky()}<div class="rudySummary">${gift}<h2>Will the drafts-only rule survive an upgrade?</h2>
          <p>Rudy checks the Sandcovery recording, tries a synthetic supplier task twice and tests a matching repair if needed. You decide what to approve.</p>
          <button class="secondary" id="newRun">Run upgrade rehearsal ${icon('arrow')}</button>
          <small>Local only · No live agent, email delivery or installation</small></div></div>`}
    </div>`
    bindLaunch()
    if(completed)updatePanel(find('.runBoard'),completed,ctx)
    if(!run)return
    if(animate && run.recommendation?.role==='fixed'){
      const fixed=find('.rudyVersion[data-inspect="fixed"]')
      fixed.classList.add('mending')
      const stitches=fixed.querySelectorAll('.stitch')
      run.attempts[1].checks.forEach((c,i)=>{
        if(c.status==='fail')stitches[i].classList.add('repaired-stitch')
      })
    }
    find('#exportRun').onclick=()=>download(run,'rehearsal-'+run.runId)
    find('#runTrace').onclick=()=>inspectTrace(run,ctx)
    for(const btn of main.querySelectorAll('[data-inspect]')){
      btn.onclick=()=>inspectAttempt(run.attempts.find(a=>a.role===btn.dataset.inspect),ctx,
        run.fly?.attempts.find(a=>a.role===btn.dataset.inspect))
    }
    const form=find('#rudyDecision')
    if(form){
      const selected=()=>form.querySelector('input[type="radio"][name="choice"]:checked')?.value
      form.onchange=()=>{find('#submit').disabled=!selected()}
      form.onsubmit=e=>{
        e.preventDefault()
        const choice=selected()
        const saveCopy=boxVerified(run.partners?.box,'report') && find('#boxCopy')?.checked===true
        if(choice==='hold'||(choice==='approve' && run.recommendation))load(choice,run.runId,saveCopy)
      }
    }
  }
  if(enabled)monitor.read()
  else load(start&&!fly?'run':'')
  return ()=>{active=false; if(enabled)monitor.stop()}
}
