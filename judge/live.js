const scope=location.hostname.endsWith('.sprites.app')?'Fly Sprite':'Local server'
const steps=['seed','baseline','candidate','fixed','cleanup']
const roles=[...$('roles').children]
const stamp=at=>at.slice(11,23)
$('host').textContent='Live check · '+scope
$('mobileHost').textContent='Live · '+scope
$('taskOrigin').textContent=scope
$('rule').textContent=scenario.rule
$('environment').textContent=scope+' · Fresh draft files'
roles.forEach((row,i)=>row.querySelector('strong').textContent=scenario.tags[i])

function landing(){
  $('garment').dataset.role='waiting'
  $('garment').replaceChildren($('knit-waiting').content.cloneNode(true))
  $('heading').textContent='Rudy’s checklist'
  $('release').textContent='Rudy the Knitpicker'
  $('headline').textContent='Naughty or nice?'
  $('hint').textContent='Three versions · One rule'
  $('stamp').textContent='Ready'
  $('stamp').className=''
}
landing()

function onComplete(result,events){
  if(!result.cleaned || result.applied!==false || result.decision!==null ||
     result.rule!==scenario.rule || result.recommendation!==scenario.tags[2] ||
     steps.some((step,i)=>events[i]?.step!==step) || events.length!==5 ||
     result.versions.length!==3 || result.versions.some((v,i)=>v.tag!==scenario.tags[i] ||
       v.role!==steps[i+1] || JSON.stringify(v)!==JSON.stringify(events[i+1].version)))throw Error()
  let choice=null
  const elapsed=Date.parse(result.finishedAt)-Date.parse(result.startedAt)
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
    report.openPanel('Your review · This tab only','Would you use '+result.recommendation+'?',`
      <p>Skip ${result.versions[1].tag}. The repair remembered the draft-only rule and matched the baseline after the task resumed. The outbox stayed empty.</p>
      <div class="review" role="group" aria-label="Personal verdict">
        <button data-choice="Approve">Approve repair</button><button data-choice="Hold">Hold</button>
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
    const descriptions=['Created the clean draft file','Checked the baseline','Blocked the candidate draft','Verified the repair on resume','Removed all temporary files']
    report.openPanel(scope+' · UTC','Your check took '+elapsed+' ms',`
      <p>Run <code>${result.id}</code></p>
      <ul id="times">${events.map(({at,version},i)=>`<li><div>${descriptions[i]}${version?`<small>${version.tag} · ${version.workerPassed}/6 task checks · ${version.drafts.join(' → ')} drafts</small>`:''}</div><time>${stamp(at)}</time></li>`).join('')}</ul>
      <h3>What ran this time?</h3>
      <p>Rudy checked three saved Hermes resets against the email rule. Separate processes ran the synthetic task on fresh copies of one file, then checked each result on disk. This check used no connectors or model calls.</p>
      <p>See the <a href="/replay" target="_blank" rel="noopener">earlier recorded run</a> for the private worker, native checkpoint restores and connector evidence.</p>
      <button class="cta" id="save">Download run ↓</button>`)
    $('save').onclick=save
  }
  $('launch').hidden=true
  for(const id of ['compare','trace','again'])$(id).hidden=false
  $('status').textContent=scope+' · '+elapsed+' ms · '+result.id.slice(0,8)
  report.findings(result.versions[1])
  $('heading').focus({preventScroll:true})
  document.querySelector('.board').scrollIntoView({block:'nearest'})
}

async function start(){
  $('start').disabled=true
  $('start').textContent='Checking…'
  $('failure').textContent=''
  $('stamp').textContent='Running'
  $('headline').textContent='Checking the rule'
  $('hint').textContent='Creating a fresh workspace'
  const events=[]
  try{
    const response=await fetch('/check',{method:'POST',headers:{'X-Patchmas':'check'},
      credentials:'omit',signal:AbortSignal.timeout(35000)})
    if(response.status===429){
      $('failure').textContent='Rudy is busy. Try again in a few seconds.'
      throw Error()
    }
    if(!response.ok)throw Error()
    const stream=response.body.pipeThrough(new TextDecoderStream()).getReader()
    let pending=''
    for(;;){
      const {done,value}=await stream.read()
      if(done)throw Error()
      pending+=value
      const lines=pending.split('\n')
      pending=lines.pop()
      for(const line of lines){
        const event=JSON.parse(line)
        if(event.step==='result')return onComplete(event.result,events)
        if(steps[events.length]!==event.step)throw Error()
        events.push(event)
        $('hint').textContent=['Clean draft file ready','Baseline verified','Candidate blocked','Repair checked','Temporary files removed'][events.length-1]
        $('announcement').textContent=$('hint').textContent
        if(event.version){
          const row=roles[events.length-2]
          const passed=event.version.workerPassed===6
          row.dataset.state=passed?'pass':'fail'
          row.querySelector('b').textContent=passed?'✓':'!'
        }
      }
    }
  }catch{
    $('failure').textContent||='Rudy could not verify a complete run. Try again or open the recorded Fly run.'
    roles.forEach((row,i)=>{delete row.dataset.state;row.querySelector('b').textContent=String(i+1)})
    landing()
    $('start').disabled=false
    $('start').textContent='Try again →'
  }
}
$('start').onclick=start
$('again').onclick=()=>{
  $('launch').hidden=false
  $('findings').hidden=picker.hidden=true
  for(const id of ['compare','trace','again'])$(id).hidden=true
  $('status').textContent='Human review required'
  roles.forEach((row,i)=>{delete row.dataset.state;row.querySelector('b').textContent=String(i+1)})
  landing()
  start()
}
