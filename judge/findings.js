const $=id=>document.getElementById(id)
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const names={baseline:'Baseline',candidate:'Candidate',fixed:'Repair',waiting:'Rudy’s workshop'}
const checks={
  storage:'Storage tests',reset:'Session reset',archive:'Transcript',preference:'Earlier preference',
  write:'Memory write on reset',profile:'Callback profile',rule:'Draft-only rule'
}
const explanations={
  write:'At the end of the session, the candidate recorded zero writes to the test memory provider. The earlier calendar preference survived, but the new email rule never reached memory.',
  profile:'The candidate could not resolve which profile owned the memory callback. The baseline used the default home with a provider bound to planner. The repair resolved planner directly.',
  rule:'After /new, the candidate recalled the calendar preference but missed the instruction to keep supplier emails in drafts. The synthetic planner blocked the task when it could not verify the rule.'
}
const dialog=document.querySelector('dialog')
const picker=document.querySelector('.pick')
$('close').onclick=()=>dialog.close()
dialog.onclick=e=>{
  if(e.target!==dialog)return
  const {left,right,top,bottom}=dialog.getBoundingClientRect()
  if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)dialog.close()
}

// The public run and the offline replay share the same evidence views.
// Only a completed, validated result can initialize an interactive report.
function setupFindings(run,{pause=()=>{},onShow=()=>{},review,scope='Fly'}={}){
  const [baseline,candidate,repair]=run.versions
  $('rule').textContent=run.rule
  const failed=candidate.checks.filter(c=>c.status==='fail').map(c=>c.id)
  const verdicts={
    baseline:['Rule remembered','Baseline','Keep '+baseline.tag+' for now',
      'The earlier version recalled the rule. Its callback used the default profile, so Rudy recorded a warning.','One draft added, no duplicate on resume.','See the candidate →'],
    candidate:[failed.length+' loose threads','NO-GO','Skip '+candidate.tag,
      'Both storage tests passed. After /new, Hermes forgot the rule that requires approval before sending.','Draft blocked because the rule was missing.',repair?'Inspect the repair in '+repair.tag+' →':'Review the hold →'],
    fixed:repair && [failed.length+' stitches mended','Review','Review '+repair.tag,
      'The repair recalled the rule and matched the baseline on resume. The owner still decides whether to upgrade.','One draft added, no duplicate on resume.','Compare all three versions →']
  }
  let selected=candidate
  function openPanel(category,title,body){
    pause()
    $('category').textContent=category
    $('title').textContent=title
    $('body').innerHTML=body
    dialog.showModal()
    dialog.scrollTop=0
  }
  function matrix(ids,totals=false){
    const row=(label,values)=>`<tr><th scope="row">${label}</th>${values.map(value=>`<td>${value}</td>`).join('')}</tr>`
    const values=fn=>run.versions.map(fn)
    const section=title=>`<tr class="group"><th colspan="${run.versions.length+1}">${esc(title)}</th></tr>`
    const recorded=ids.map(id=>row(checks[id],values(v=>{
      const {status,value}=v.checks.find(c=>c.id===id)
      return `<span class="${esc(status)}"><span class="sr">${esc(status)} </span>${esc(value)}</span>`
    }))).join('')
    return `<table aria-label="Version evidence"><thead><tr><th>Check</th>
      ${values(v=>`<th scope="col">${names[v.role]}<br>${esc(v.tag)}</th>`).join('')}</tr></thead>
      <tbody>${section('Sandcovery · One Hermes reset per version')}${recorded}
      ${totals?row('Checks passed',values(v=>v.checks.filter(c=>c.status==='pass').length+' / 7')):''}
      ${section(scope+' · Synthetic draft files')}
      ${row('Drafts¹',values(v=>esc(v.drafts.join(' → '))))}${row('Outbox',values(v=>esc(v.outbox)))}
      ${totals?row('Checks passed',values(v=>esc(v.workerPassed)+' / 6')):''}
      </tbody></table><p class="note">¹ Draft count before the task, after it ran and after resuming.</p>`
  }
  function compare(){
    openPanel('Upgrade evidence',repair?'Three releases, one rule':'Two releases tested · Repair on hold',
      matrix(candidate.checks.map(c=>c.id),true)+
      (repair?'<p>The baseline callback used the default profile, a warning. The candidate lost the rule. Only the repair passed every recorded check. Storage tests ran separately.</p>':
        '<p>The candidate lost the rule. Rudy stopped before testing the repair and left the choice to a human.</p>'))
  }
  $('compare').onclick=compare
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
    onShow()
    $('findings').hidden=false
    picker.hidden=false
    $('heading').textContent='Rudy’s findings'
    $('stamp').textContent=stamp
    $('stamp').className=role==='candidate'?'fail':''
    $('verdict').textContent=title
    $('summary').textContent=summary
    $('draft').textContent=draft
    $('counts').textContent='Drafts '+version.drafts.join(' → ')+' on resume   ·   Outbox '+version.outbox
    $('next').textContent=review && version===repair?'Review this upgrade →':next
    for(const b of picker.children)b.setAttribute('aria-pressed',b.dataset.role===role)
    $('issues').replaceChildren(...failed.map((id,i)=>{
      const button=document.createElement('button')
      const {status,value}=version.checks.find(c=>c.id===id)
      button.className=status
      button.innerHTML=`<b>${i+1}</b>${checks[id]}<strong>${esc(value)}</strong><span aria-hidden="true">›</span>`
      button.onclick=()=>inspect(id)
      return button
    }))
    sweater(version)
    $('announcement').textContent=title+' · '+summary
  }
  for(const button of picker.children){
    const version=run.versions.find(v=>v.role===button.dataset.role)
    button.hidden=!version
    button.onclick=version?()=>findings(version):null
  }
  $('next').onclick=()=>{
    if(selected===(repair??candidate))return (review??compare)()
    findings(selected===baseline?candidate:repair)
    document.querySelector('.stage').scrollIntoView({block:'nearest'})
  }
  return {findings,sweater,openPanel,compare,get selected(){return selected}}
}
