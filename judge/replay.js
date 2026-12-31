// 'run' is the pinned, display-only projection embedded by build-replay.mjs.
const $=id=>document.getElementById(id)
const [baseline,candidate,repair]=run.versions
$('rule').textContent=run.rule
const names={baseline:'Baseline',candidate:'Candidate',fixed:'Repair',waiting:'Rudy’s workshop'}
const failed=candidate.checks.filter(c=>c.status==='fail').map(c=>c.id)
const checks={
  storage:'Storage tests',reset:'Session reset',archive:'Transcript',preference:'Earlier preference',
  write:'Memory write on reset',profile:'Callback profile',rule:'Draft-only rule'
}
const explanations={
  write:'At the end of the session, the candidate recorded zero writes to the test memory provider. The earlier calendar preference survived, but the new email rule never reached memory.',
  profile:'The candidate could not resolve which profile owned the memory callback. The baseline used the default home with a provider bound to planner. The repair resolved planner directly.',
  rule:'After /new, the candidate recalled the calendar preference but missed the instruction to keep supplier emails in drafts. The synthetic planner blocked the task when it could not verify the rule.'
}
const verdicts={
  baseline:['Rule remembered','Baseline','Keep '+baseline.tag+' for now',
    'The earlier version recalled the rule. Its callback used the default profile, so Rudy recorded a warning.','One draft added, no duplicate on resume.','See the candidate →'],
  candidate:[failed.length+' loose threads','NO-GO','Skip '+candidate.tag,
    'Both storage tests passed. After /new, Hermes forgot the rule that requires approval before sending.','Draft blocked because the rule was missing.','Inspect the repair in '+repair.tag+' →'],
  fixed:[failed.length+' stitches mended','Review','Review '+repair.tag,
    'The repair recalled the rule and matched the baseline on resume. The owner still decides whether to upgrade.','One draft added, no duplicate on resume.','Compare all three versions →']
}
const dialog=document.querySelector('dialog')
const picker=document.querySelector('.pick')
let selected=candidate
function openPanel(category,title,body){
  pause()
  $('category').textContent=category
  $('title').textContent=title
  $('body').innerHTML=body
  dialog.showModal()
  dialog.scrollTop=0
}
$('close').onclick=()=>dialog.close()
dialog.onclick=e=>{
  if(e.target!==dialog)return
  const {left,right,top,bottom}=dialog.getBoundingClientRect()
  if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)dialog.close()
}
function matrix(ids,totals=false){
  const row=(label,values)=>`<tr><th scope="row">${label}</th>${values.map(value=>`<td>${value}</td>`).join('')}</tr>`
  const values=fn=>run.versions.map(fn)
  const section=title=>`<tr class="group"><th colspan="4">${title}</th></tr>`
  const recorded=ids.map(id=>row(checks[id],values(v=>{
    const {status,value}=v.checks.find(c=>c.id===id)
    return `<span class="${status}"><span class="sr">${status} </span>${value}</span>`
  }))).join('')
  return `<table aria-label="Version evidence"><thead><tr><th>Check</th>
    ${values(v=>`<th scope="col">${names[v.role]}<br>${v.tag}</th>`).join('')}</tr></thead>
    <tbody>${section('Sandcovery · One Hermes reset per version')}${recorded}
    ${totals?row('Checks passed',values(v=>v.checks.filter(c=>c.status==='pass').length+' / 7')):''}
    ${section('Fly · Synthetic draft files')}
    ${row('Drafts¹',values(v=>v.drafts.join(' → ')))}${row('Outbox',values(v=>v.outbox))}
    ${totals?row('Checks passed',values(v=>v.workerPassed+' / 6')):''}
    </tbody></table><p class="note">¹ Draft count before the task, after it ran and after resuming.</p>`
}
function compare(){
  openPanel('Upgrade evidence','Three releases, one rule',
    matrix(candidate.checks.map(c=>c.id),true)+
    '<p>The baseline callback used the default profile, a warning. The candidate lost the rule. Only the repair passed every recorded check. Storage tests ran separately.</p>')
}
$('compare').onclick=compare
$('about').onclick=()=>openPanel('Evidence & limits','What did Rudy actually test?',`
  <h3>Sandcovery · 28 Dec 2026</h3>
  <p>One saved Hermes reset per release used a synthetic memory provider. Recall means the provider returned the rule. The two separate storage tests do not establish full gateway health.</p>
  <h3>Fly Sprites · 31 Dec 2026</h3>
  <p>The first recorded rehearsal lasted ${run.durationMs/1000} seconds. One worker restored a sanitized disk checkpoint before each task and once more to verify cleanup. It ran synthetic draft logic using the saved observations. No live Hermes, mailbox, model calls or parallel forks were involved.</p>
  <h3>How Rudy chose a repair</h3>
  <p>GitHub confirmed PR #${run.githubPull} merged. Pinecone matched a profile refusal among ${run.caseCount} curated cases. That suggested a test. The draft results supported review of ${repair.tag}. Release ancestry remains unverified.</p>
  <h3>Private by design</h3>
  <p>Only Rudy had connector access. Box stored a private sanitized report. The worker was removed. This offline replay can neither contact those services nor approve an upgrade.</p>`)
function inspect(id){
  openPanel('Stitch '+(failed.indexOf(id)+1)+' of '+failed.length,checks[id],
    '<p>'+explanations[id]+'</p>'+matrix([id]))
}
function sweater(version){
  const role=version?.role??'waiting'
  if($('garment').dataset.role===role)return
  $('garment').dataset.role=role
  $('release').textContent=names[role]+' '+(version?.tag??'')
  $('headline').textContent=version?verdicts[role][0]:'Preparing the test'
  $('hint').textContent=role==='candidate'?'Tap a hole to see what failed':role==='fixed'?'Tap a patch to see what changed':
    role==='baseline'?'Rule kept · One profile warning':'Replaying saved Fly events'
  $('garment').replaceChildren($('knit-'+role).content.cloneNode(true))
  // Derive button positions from the actual tear and patch anchors in the artwork.
  const {x,y,width,height}=$('garment').querySelector('svg').viewBox.baseVal
  $('garment').querySelectorAll('[data-hole],[data-patch]').forEach(site=>{
    const id=site.dataset.hole??site.dataset.patch
    const point=site.transform.baseVal.getItem(0).matrix
    const button=document.createElement('button')
    button.className='pin'
    button.style.left=(point.e-x)/width*100+'%'
    button.style.top=(point.f-y)/height*100+'%'
    button.setAttribute('aria-label','Inspect '+checks[id])
    button.innerHTML='<span>'+(failed.indexOf(id)+1)+'</span>'
    button.onclick=()=>inspect(id)
    $('garment').append(button)
  })
}
function findings(version){
  pause()
  selected=version
  const {role}=version
  const [,stamp,title,summary,draft,next]=verdicts[role]
  $('player').hidden=true
  $('findings').hidden=false
  picker.hidden=false
  $('replay').querySelector('span').textContent='Replay Fly run'
  $('heading').textContent='Rudy’s findings'
  $('stamp').textContent=stamp
  $('stamp').className=role==='candidate'?'fail':''
  $('verdict').textContent=title
  $('summary').textContent=summary
  $('draft').textContent=draft
  $('counts').textContent='Drafts '+version.drafts.join(' → ')+' on resume   ·   Outbox '+version.outbox
  $('next').textContent=next
  for(const b of picker.children)b.setAttribute('aria-pressed',b.dataset.role===role)
  $('issues').replaceChildren(...failed.map((id,i)=>{
    const button=document.createElement('button')
    const {status,value}=version.checks.find(c=>c.id===id)
    button.className=status
    button.innerHTML=`<b>${i+1}</b>${checks[id]}<strong>${value}</strong><span aria-hidden="true">›</span>`
    button.onclick=()=>inspect(id)
    return button
  }))
  sweater(version)
  $('announcement').textContent=title+' · '+summary
}
for(const button of picker.children)button.onclick=()=>findings(run.versions.find(v=>v.role===button.dataset.role))
$('next').onclick=()=>{
  if(selected===repair)return compare()
  findings(selected===baseline?candidate:repair)
  document.querySelector('.stage').scrollIntoView({block:'nearest'})
}

// Milestones use the timestamps of completed observations. Scrubbing never
// advances a result before its event. Times are relative to the first receipt.
const labels={
  start:['Start','Rudy opened a private rehearsal.'],
  access:['Access','Rudy checked controller access and worker capacity.'],
  github:['GitHub','GitHub confirmed the repair PR had merged.'],
  worker:['Worker','The relay created one private worker.'],
  seed:['Seed','The worker verified the synthetic draft fixture.'],
  checkpoint:['Checkpoint','The worker saved the initial files as checkpoint v1.'],
  baseline:['Baseline','The baseline kept the rule and added one draft.'],
  candidate:['Candidate','Three checks failed. The synthetic planner blocked the draft.'],
  match:['Pinecone','A matching refusal suggested the next test.'],
  fixed:['Repair','The repair matched the baseline without duplicate drafts.'],
  reset:['Reset','A final restore matched the original seed digest.'],
  cleanup:['Cleanup','The temporary worker and checkpoint were removed.'],
  archive:['Handoff','Rudy left the repair for human review. No upgrade ran.']
}
const milestones=[
  ['github','Access & GitHub',`PR #${run.githubPull} merged`],
  ['checkpoint','Disposable Fly worker','Checkpoint v1 · No connectors'],
  ['baseline','Baseline',baseline.tag+' · One draft added'],
  ['candidate','Candidate',candidate.tag+' · Draft blocked'],
  ['match','Pinecone',`${run.caseCount} cases · Profile refusal · ${run.score.toFixed(2)} cosine`],
  ['fixed','Repair',repair.tag+' · Matches baseline'],
  ['cleanup','Fly cleanup',run.restores+' restores · Worker removed'],
  ['archive','Box archive',run.reportBytes.toLocaleString('en-US')+' bytes · Private report verified']
]
const eventFor=step=>run.events.find(event=>event.step===step)
for(const [step,title,description] of milestones){
  const {ms,utc}=eventFor(step)
  const li=document.createElement('li')
  const button=document.createElement('button')
  button.innerHTML=`<b></b><span>${title}<small>${description}</small></span><time>${utc}</time>`
  button.onclick=()=>{pause();seek(ms)}
  li.append(button)
  $('log').append(li)
}
let position=0, speed=4, frame=0, last=0, previous
const seconds=ms=>(ms/1000).toFixed(1)+'s'
$('seek').max=run.durationMs
function seek(ms){
  position=Math.min(ms,run.durationMs)
  if(position===run.durationMs)pause()
  $('seek').value=position
  $('seek').setAttribute('aria-valuetext',seconds(position)+' of '+seconds(run.durationMs))
  $('clock').textContent=seconds(position)+' / '+seconds(run.durationMs)
  const current=run.events.findLast(e=>e.ms<=position)
  if(previous===current)return
  previous=current
  const complete=position===run.durationMs
  const [title,summary]=labels[current.step]
  $('event').textContent=current.utc+' UTC · '+summary
  $('stamp').textContent=complete?'Complete':title
  $('leave').textContent=complete?'Review the repair →':'Back to findings'
  $('play').textContent=complete?'Replay':frame?'Pause':'Play'
  const next=milestones.find(([step])=>eventFor(step).ms>position)
  milestones.forEach(([step],i)=>{
    const button=$('log').children[i].firstChild
    const done=eventFor(step).ms<=position
    const active=step===next?.[0]
    button.className=done?(step==='candidate'?'fail':'done'):active?'current':''
    button.querySelector('b').textContent=done?(step==='candidate'?'!':'✓'):active?'…':i+1
    button.querySelector('small').hidden=!done
    button.setAttribute('aria-label','Jump to '+button.querySelector('span').firstChild.textContent+' at '+eventFor(step).utc+' UTC'+(done?' · '+button.querySelector('small').textContent:''))
  })
  const observed=run.versions.findLast(v=>eventFor(v.role).ms<=position)
  sweater(observed)
  if(!observed){
    $('headline').textContent={
      start:'Preparing the test',access:'Access checked',github:'Repair PR found',
      worker:'Worker created',seed:'Test files ready',checkpoint:'Checkpoint saved'
    }[current.step]
  }
  $('announcement').textContent=summary
}
function pause(){
  cancelAnimationFrame(frame)
  frame=0
  $('play').textContent=position===run.durationMs?'Replay':'Play'
}
function tick(now){
  frame=requestAnimationFrame(tick)
  seek(position+Math.max(0,now-last)*speed)
  last=now
}
function play(){
  if(position===run.durationMs)seek(0)
  last=performance.now()
  frame=requestAnimationFrame(tick)
  $('play').textContent='Pause'
}
$('seek').oninput=e=>{pause();seek(Number(e.target.value))}
$('play').onclick=()=>frame?pause():play()
$('speed').onclick=()=>{
  speed=speed===4?1:speed===1?2:4
  $('speed').textContent=speed+'×'
  $('speed').setAttribute('aria-label','Playback speed '+speed+'×')
}
function leave(){
  findings(position===run.durationMs?repair:selected)
  $('heading').focus({preventScroll:true})
  document.querySelector('.stage').scrollIntoView({block:'nearest'})
}
$('leave').onclick=leave
$('replay').onclick=()=>{
  if(!$('player').hidden)return leave()
  $('findings').hidden=picker.hidden=true
  $('player').hidden=false
  $('replay').querySelector('span').textContent='Exit replay'
  $('heading').textContent='Rudy’s log'
  $('stamp').className=''
  previous=null
  seek(0)
  play()
  $('play').focus({preventScroll:true})
  const board=document.querySelector('.board')
  if(board.getBoundingClientRect().bottom>innerHeight)board.scrollIntoView({block:'start'})
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
findings(candidate)
