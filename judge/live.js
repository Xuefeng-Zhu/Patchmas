const hosted=location.hostname.endsWith('.sprites.app')
const scope=hosted?'Fly Sprite':'Local server'
const roles=[...$('roles').children]
const versions=['baseline','candidate','fixed']
const stamp=at=>new Date(at).toISOString().slice(11,23)
const dateTime=at=>new Date(at).toISOString().slice(0,19).replace('T',' ')+' UTC'
const planLabel=({risk,action})=>(risk==='high'?'High risk':'Uncertain risk')+' · '+
  (action==='test_repair'?'Test the repair':'Hold for review')
// Keep the exact model output in the download. Normalize trailing commas in
// the display, and show the actual draft counts separately from model prose.
const explanation=planner=>planner.summary.trim().replace(/,+$/,'.')

$('record').before($('luna'))
$('taskOrigin').textContent=scope
$('rule').textContent=scenario.rule
roles.forEach((row,i)=>row.querySelector('strong').textContent=scenario.tags[i])
function mode(label){
  $('host').textContent=label+' · '+scope
  $('mobileHost').textContent=label
}
function landing(){
  mode(hosted?'Rudy + GPT-6 Luna':'Quick check')
  $('launch').hidden=false
  $('findings').hidden=picker.hidden=$('luna').hidden=true
  for(const id of ['compare','trace','again'])$(id).hidden=true
  $('status').textContent='Human review required'
  roles.forEach((row,i)=>{delete row.dataset.state;row.querySelector('b').textContent=String(i+1)})
  $('garment').dataset.role='waiting'
  $('garment').replaceChildren($('knit-waiting').content.cloneNode(true))
  $('heading').textContent='Rudy’s checklist'
  $('release').textContent='Rudy the Knitpicker'
  $('headline').textContent='Naughty or nice?'
  $('hint').textContent='Three versions · One rule'
  $('stamp').textContent='Ready'
  $('stamp').className=''
  $('failure').textContent=''
  $('fast').hidden=!hosted
  $('start').disabled=$('fast').disabled=false
  $('start').innerHTML='Check my upgrade <span aria-hidden="true">→</span>'
  $('environment').textContent=scope+' · Fresh draft files'
  $('how').textContent='Rudy uses recorded Hermes memory results to run fresh tests on synthetic drafts. No mailbox or installation needed.'
  if(hosted){
    $('intro').textContent='A new session can forget your rule even when storage tests pass. GPT-6 Luna helps Rudy decide whether to test a repair or pause for review.'
    $('repairHint').textContent='Test for duplicate drafts if Luna selects it.'
    $('environment').textContent='Rudy · GitHub · Pinecone · OpenAI · Box'
    $('how').textContent='Rudy tests synthetic drafts using saved Hermes resets. During cooldown you’ll see a recent result, clearly labeled.'
  }
}
landing()

// A complete streamed run and a cached receipt must tell the same story.
// On a hold, no repair event, recommendation or approval control is valid.
function sequence(connected,hold){
  return ['seed','baseline','candidate',...(connected?['planning','plan']:[]),...(hold?[]:['fixed']),'cleanup']
}
function verify(result,events,connected){
  const proof=result.connected
  const hold=proof?.planner.action==='hold_for_review'
  const expected=sequence(connected,hold)
  if(!result.cleaned || result.applied!==false || result.decision!==null || !!proof!==connected ||
     result.rule!==scenario.rule || result.recommendation!==(hold?null:scenario.tags[2]) ||
     expected.length!==events.length || expected.some((step,i)=>events[i].step!==step) ||
     result.versions.length!==(hold?2:3) || result.versions.some((v,i)=>v.tag!==scenario.tags[i] ||
       v.role!==versions[i] || JSON.stringify(v)!==JSON.stringify(events.find(e=>e.step===v.role).version)))throw Error()
  if(!connected)return
  const {github,pinecone,planner,box}=proof
  const plan=events.find(e=>e.step==='plan').plan
  if(typeof result.cached!=='boolean' || github.pull!==152183 || github.merged!==true ||
     pinecone.caseCount!==4 || !Number.isFinite(pinecone.score) ||
     planner.model!=='gpt-6-luna' || !['high','uncertain'].includes(planner.risk) ||
     (!hold && (planner.action!=='test_repair'||planner.risk!=='high')) ||
     typeof planner.summary!=='string' || !planner.summary.trim() ||
     ![planner.usage.inputTokens,planner.usage.outputTokens,box.bytes].every(n=>Number.isSafeInteger(n)&&n>0) ||
     ['model','action','risk','summary'].some(key=>plan[key]!==planner[key]) ||
     ![github,pinecone,planner,box].every(p=>Number.isFinite(Date.parse(p.checkedAt))) ||
     box.verified!==true || !/^[a-f0-9]{64}$/.test(box.sha256))throw Error()
}
function connectorDetails({github,pinecone,planner,box}){
  return `<h3>Connector receipts · UTC</h3>
    <div class="receipt">
      <p><b>GitHub</b> · PR #${github.pull} merged. Release inclusion remains unverified. <time>${stamp(github.checkedAt)}</time></p>
      <p><b>Pinecone</b> · Profile refusal matched among ${esc(pinecone.caseCount)} cases, similarity ${esc(pinecone.score)}. <time>${stamp(pinecone.checkedAt)}</time></p>
      <p><b>OpenAI · GPT-6 Luna</b> · ${planLabel(planner)}. <time>${stamp(planner.checkedAt)}</time></p>
      <p>${esc(explanation(planner))}</p>
      <p class="note">The candidate kept the existing draft and created zero new ones. The draft counts come from the file checks.</p>
      <p class="note">One call · ${esc(planner.usage.inputTokens)} input tokens · ${esc(planner.usage.outputTokens)} output tokens</p>
      <p><b>Box</b> · Verified private report, ${esc(box.bytes)} bytes. <time>${stamp(box.checkedAt)}</time></p>
      <p class="note">SHA-256 <code>${esc(box.sha256)}</code></p>
    </div>`
}
function onComplete(result,events,connected){
  const cached=connected && result.cached===true
  if(cached)events=result.events
  verify(result,events,connected)
  const proof=result.connected
  const label=cached?'Saved Rudy run':connected?'Live Rudy run':'Quick check'
  const hold=!result.recommendation
  const elapsed=Date.parse(result.finishedAt)-Date.parse(result.startedAt)
  let choice=null
  const report=setupFindings(result,{review,scope})
  function save(){
    const payload={...result,environment:scope,source:'Saved Hermes resets · Sandcovery · 2026-12-28',
      events:events.map(({step,at})=>({step,at})),visitorNote:choice}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)+'\n'],{type:'application/json'}))
    link.download='patchmas-'+result.id+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  function review(){
    report.openPanel('Your review · This tab only',hold?'Hold for human review':'Would you use '+result.recommendation+'?',`
      <p>${hold?'Rudy stopped before testing a repair. No release is ready for approval.':
        'Skip '+esc(result.versions[1].tag)+'. The repair remembered the draft-only rule and matched the baseline after the task resumed. The outbox stayed empty.'}</p>
      <div class="review" role="group" aria-label="Personal verdict">
        ${hold?'':'<button data-choice="Approve">Approve repair</button>'}<button data-choice="Hold">Hold</button>
      </div>
      <p id="choice" role="status"></p>
      <p class="note">Only your downloaded copy includes your choice. No decision goes to the project owner. Nothing gets installed.</p>
      <button class="cta" id="save">Download my report ↓</button>`)
    const buttons=[...document.querySelectorAll('[data-choice]')]
    function select(value){
      choice=value
      for(const b of buttons)b.setAttribute('aria-pressed',choice===b.dataset.choice)
      $('choice').textContent=choice?'Your verdict · '+choice:'No verdict selected.'
    }
    for(const b of buttons)b.onclick=()=>select(b.dataset.choice)
    select(choice)
    $('save').onclick=save
  }
  $('trace').onclick=()=>{
    const descriptions={seed:'Created the clean draft file',baseline:'Checked the baseline',candidate:'Blocked the candidate draft',
      planning:'Asked Rudy to investigate',plan:connected?planLabel(proof.planner):'',
      fixed:'Verified the repair on resume',cleanup:'Removed temporary draft files'}
    report.openPanel(scope+' · UTC',label+' · '+elapsed+' ms',`
      <p>${dateTime(result.startedAt)} · <code>${esc(result.id)}</code></p>
      ${cached?'<p>Showing a saved result. This visit made no new model call.</p>':''}
      ${connected?connectorDetails(proof):''}
      <ul id="times">${events.map(({step,at,version})=>`<li><div>${descriptions[step]}${version?`<small>${esc(version.tag)} · ${esc(version.workerPassed)}/6 task checks · ${esc(version.drafts.join(' → '))} drafts</small>`:''}</div><time>${stamp(at)}</time></li>`).join('')}</ul>
      <h3>What ran?</h3>
      <p>Separate processes ran the synthetic task on fresh file copies using saved Hermes observations. ${connected?'Only Rudy had connector access.':'This check used no connectors or model calls.'}</p>
      <p>See the <a href="/replay" target="_blank" rel="noopener">earlier recorded run</a> for the private worker and native checkpoint restores.</p>
      <button class="cta" id="save">Download run ↓</button>`)
    $('save').onclick=save
  }
  if(connected){
    $('origin').textContent=label+' · '+dateTime(result.finishedAt)+(cached?' · No new call':'')
    $('action').textContent='GPT-6 Luna · '+planLabel(proof.planner)
    $('reason').textContent=explanation(proof.planner)
    $('proof').textContent='GitHub PR #152183 · Pinecone '+proof.pinecone.caseCount+' cases · Box verified →'
    $('proof').onclick=$('trace').onclick
  }
  mode(label)
  $('launch').hidden=true
  $('luna').hidden=!connected
  for(const id of ['compare','trace','again'])$(id).hidden=false
  $('status').textContent=label+' · '+elapsed+' ms · '+result.id.slice(0,8)
  report.findings(result.versions[1])
  $('heading').focus({preventScroll:true})
  document.querySelector('.board').scrollIntoView({block:'nearest'})
}

async function start(connected){
  const button=$(hosted&&!connected?'fast':'start')
  if(button.disabled)return
  $('start').disabled=$('fast').disabled=true
  button.textContent='Checking…'
  mode(connected?'Checking with Rudy':'Quick check')
  $('failure').textContent=''
  $('stamp').textContent='Running'
  $('headline').textContent='Checking the rule'
  $('repairHint').textContent=connected?'Test if Luna selects it.':'Check for a missing or duplicate draft.'
  $('environment').textContent=connected?'Rudy · On Fly':'Quick check · No connectors'
  function progress(message){
    for(const id of ['hint','how','announcement'])$(id).textContent=message
  }
  progress('Preparing the draft check')
  const events=[]
  let failure='Rudy could not verify a complete run. '+(connected?'Try the quick check or open the recorded Fly run.':'Please try again.')
  try{
    const options={method:'POST',credentials:'omit',signal:AbortSignal.timeout(connected?150000:35000)}
    const response=!connected
      ?await fetch('/check',{...options,headers:{'X-Patchmas':'check'}})
      :await fetch('/judge',{...options,headers:{'X-Patchmas':'judge'}})
    if(response.status===429){
      const seconds=Number(response.headers.get('Retry-After'))
      const wait=seconds>0?(seconds<60?seconds+' s':Math.ceil(seconds/60)+' min'):'a few moments'
      failure='Rudy is busy. Try again in '+wait+(connected?' or run a quick file check.':'.')
      throw Error()
    }
    if(!response.ok)throw Error()
    const stream=response.body.pipeThrough(new TextDecoderStream()).getReader()
    let pending=''
    let order=sequence(connected,false)
    const notes={seed:'Clean draft file ready',baseline:'Baseline verified',candidate:'Candidate blocked',
      planning:'Rudy checks GitHub and Pinecone, then asks Luna',fixed:'Repair checked',
      cleanup:connected?'Draft files removed · Verifying Box report':'Temporary files removed'}
    for(;;){
      const {done,value}=await stream.read()
      if(done)throw Error()
      pending+=value
      const lines=pending.split('\n')
      pending=lines.pop()
      for(const line of lines){
        const event=JSON.parse(line)
        if(event.step==='result')return onComplete(event.result,events,connected)
        if(order[events.length]!==event.step)throw Error()
        events.push(event)
        if(event.step==='plan'){
          const hold=event.plan.action==='hold_for_review'
          order=sequence(true,hold)
          progress('GPT-6 Luna · '+planLabel(event.plan))
          if(hold)$('repairHint').textContent='Skipped for human review.'
        }else progress(notes[event.step])
        if(event.version){
          const row=roles[versions.indexOf(event.step)]
          const passed=event.version.workerPassed===6
          row.dataset.state=passed?'pass':'fail'
          row.querySelector('b').textContent=passed?'✓':'!'
        }
      }
    }
  }catch{
    landing()
    $('failure').textContent=failure
  }
}
$('start').onclick=()=>start(hosted)
$('fast').onclick=()=>start(false)
$('again').onclick=()=>{
  landing()
  if(hosted)$('start').focus()
  else start(false)
}
