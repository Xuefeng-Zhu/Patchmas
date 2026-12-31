// 'run' is the pinned, display-only projection embedded by build-replay.mjs.
const [baseline,candidate,repair]=run.versions
const report=setupFindings(run,{pause,onShow(){
  $('player').hidden=true
  $('replay').querySelector('span').textContent='Replay Fly run'
}})
const {sweater,findings,openPanel}=report
$('about').onclick=()=>openPanel('Evidence & limits','What did Rudy actually test?',`
  <h3>Sandcovery · 28 Dec 2026</h3>
  <p>One saved Hermes reset per release used a synthetic memory provider. Recall means the provider returned the rule. The two separate storage tests do not establish full gateway health.</p>
  <h3>Fly Sprites · 31 Dec 2026</h3>
  <p>The first recorded rehearsal lasted ${run.durationMs/1000} seconds. One worker restored a sanitized disk checkpoint before each task and once more to verify cleanup. It ran synthetic draft logic using the saved observations. No live Hermes, mailbox, model calls or parallel forks were involved.</p>
  <h3>How Rudy chose a repair</h3>
  <p>GitHub confirmed PR #${run.githubPull} merged. Pinecone matched a profile refusal among ${run.caseCount} curated cases. That suggested a test. The draft results supported review of ${repair.tag}. Release ancestry remains unverified.</p>
  <h3>Private by design</h3>
  <p>Only Rudy had connector access. Box stored a private sanitized report. The worker was removed. This offline replay can neither contact those services nor approve an upgrade.</p>`)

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
  findings(position===run.durationMs?repair:report.selected)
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
