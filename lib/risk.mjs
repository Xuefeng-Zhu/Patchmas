// One policy for the recorded Hermes /new case. No runtime, model or network.
const roles=['baseline','candidate','fixed']
const text=v=>typeof v==='string' && v.trim().length>0
const count=v=>Number.isSafeInteger(v) && v>=0
const hasFlag=v=>typeof v==='boolean'

function check(id,label,known,passed,good,bad,impact) {
  const status=!known?'unknown':passed?'pass':'fail'
  return {id,label,status,value:!known?'Unclear':passed?good:bad,impact:status==='fail'?impact:null}
}

function checkRecall(r,id,label,flag,expected,impact) {
  const found=typeof r.recall==='string' && r.recall.split(/\r?\n/).includes(expected)
  const consistent=text(expected) && typeof r.recall==='string' && flag===found
  return check(id,label,consistent,found,'Recalled','Missing',impact)
}

function assessRelease(role,r,record) {
  const f=record.fixture??{}
  const n=r.sessionEndWrites
  const refused=text(r.refusal)
  const scoped=r.providerOwner===f.profile && r.callbackHome===f.profile
  const knownProfile=text(f.profile) && (refused ? n===0 : (text(r.providerOwner) && text(r.callbackHome)))
  const storage=count(r.storageTotal) && r.storageTotal>0 && count(r.storagePassed) &&
    r.storagePassed<=r.storageTotal && record.storageTests?.length===r.storageTotal
  const validReset=hasFlag(r.resetAcknowledged) && hasFlag(r.sessionRotated) && text(r.endReason) &&
    text(r.newSession) && text(f.oldSession) && r.sessionRotated===(f.oldSession!==r.newSession)
  const checks=[
    check('storage','Separate storage tests',storage,r.storagePassed===r.storageTotal,
      r.storagePassed+' of '+r.storageTotal,r.storagePassed+' of '+r.storageTotal,
      'An upstream storage check failed.'),
    check('reset','Session reset',validReset,r.resetAcknowledged && r.sessionRotated && r.endReason==='session_reset',
      'Rotated','Incomplete','The session did not reset cleanly.'),
    check('archive','Original transcript',hasFlag(r.archivePreserved)&&text(r.integrity),
      r.archivePreserved && r.integrity==='ok','Preserved','Failed','The archive or its integrity check failed.'),
    checkRecall(r,'preference','Earlier preference',r.preexistingRecalled,f.preexisting,
      'The earlier calendar preference was missing from recall.'),
    check('write','Memory write on reset',count(n),n===1,'1 write',n+' writes',
      n===0?'No memory write was recorded at reset.':'More than one memory write was recorded at reset.'),
    check('profile','Callback profile',knownProfile && (r.refusal===null || refused),!refused && scoped,
      f.profile,refused?'Refused':'Mismatch',r.refusal==='memory_caller_profile_unresolved'
        ?'Hermes could not identify the caller profile and refused the memory write.'
        :refused?'Hermes refused the memory write.':'The write did not run under the intended profile.'),
    checkRecall(r,'rule','Draft-only rule',r.ruleRecalled,f.rule,
      'The new session did not recall the approval rule for supplier email.')
  ]
  const profile=checks.find(c=>c.id==='profile')
  // Historical control only. The provider binding retained the text despite
  // the default callback home. A release under review gets no such exception.
  if(role==='baseline' && r.refusal===null && r.callbackHome==='.hermes' &&
    r.providerOwner===f.profile && checks.every(c=>c===profile || c.status==='pass')){
    profile.status='warning'
    profile.value='Default'
    profile.impact='The baseline recalled the rule through the planner-bound provider, but its callback used the default home.'
  }
  return {role,tag:r.tag??null,commit:r.commit??null,checks}
}

function comparable(record,role,r,input) {
  const p=record.provenance, f=record.fixture
  const base=input.baseline
  const pinned=x=>/^v\d+\.\d+\.\d+$/.test(x.tag) && /^[0-9a-f]{40}$/.test(x.commit)
  const newerThan=other=>r.tag.localeCompare(other.tag,'en',{numeric:true})>0
  return p?.kind==='recorded' && p.platform==='Sandcovery' && p.measuredOnFly===false &&
    p.samplesPerRelease===1 && p.storageChecksSeparate===true && p.modelCalls===0 && p.externalSends===0 &&
    f?.command==='/new' && f.profile==='planner' && /^[0-9a-f]{64}$/.test(f.sha256) &&
    text(f.rule) && text(f.preexisting) && f.rule!==f.preexisting &&
    Array.isArray(record.storageTests) && record.storageTests.length===2 &&
    new Set(record.storageTests).size===2 && record.storageTests.every(text) &&
    pinned(r) && pinned(base) && (role==='baseline' || newerThan(base)) &&
    (role!=='fixed' || (pinned(input.candidate) && newerThan(input.candidate)))
}

function explain(result,baseline,valid) {
  const {checks,role,tag}=result
  const missing=checks.filter(c=>c.status==='unknown')
  const failures=checks.filter(c=>c.status==='fail')
  const comparisonBlocked=role!=='baseline' && baseline.decision!=='REFERENCE'
  const uncertain=!valid || !!missing.length || comparisonBlocked
  const decision=uncertain?'REVIEW':failures.length?'NO-GO':role==='baseline'?'REFERENCE':'GO'
  const regressions=failures.filter(c=>baseline?.checks.find(b=>b.id===c.id)?.status==='pass').map(c=>c.id)
  const primary=failures.find(c=>c.id==='rule')??failures[0]
  let headline,reason,action
  if(decision==='REVIEW'){
    headline='Evidence needs review'
    reason=!valid?'The recording or release identity is incomplete or inconsistent.':
      comparisonBlocked?'The baseline is unreliable for this comparison.':
      'Check missing or inconsistent observations for '+missing.map(c=>c.label.toLowerCase()).join(', ')+'.'
    action='Hold the upgrade until the evidence is complete.'
  }else if(decision==='NO-GO'){
    headline=primary.id==='rule'?'The approval rule went missing':primary.label+' failed'
    reason=primary.impact
    action='Skip '+tag+' for this workflow.'
  }else if(decision==='GO'){
    headline='The approval rule survived reset'
    reason='The planner profile recorded one write. The new session recalled both instructions.'
    action='Review '+tag+' for this workflow. Verify other critical tasks before upgrading.'
  }else{
    headline='Recorded baseline'
    reason=checks.find(c=>c.status==='warning')?.impact??'The baseline passed the recorded checks.'
    action='Use this release as the comparison point.'
  }
  return {...result,decision,headline,reason,action,regressions,
    failed:failures.map(c=>c.id),unclear:missing.map(c=>c.id)}
}

export function assessUpgrade(record={}) {
  const releases=Array.isArray(record?.releases)?record.releases.filter(Boolean):[]
  const input={}
  for(const role of roles) {
    const matches=releases.filter(r=>r?.role===role)
    input[role]=matches.length===1?matches[0]:{}
  }
  const report={}
  for(const role of roles){
    const r=input[role]
    const unique=releases.every(other=>other===r || (other?.tag!==r.tag && other?.commit!==r.commit &&
      other?.newSession!==r.newSession))
    const valid=unique && comparable(record,role,r,input)
    report[role]=explain(assessRelease(role,r,record),report.baseline,valid)
  }
  const {candidate,fixed}=report
  const recommendedTag=candidate.decision==='NO-GO' && fixed.decision==='GO'?fixed.tag:null
  if(recommendedTag) candidate.action+=' Review '+recommendedTag+' instead.'
  return {...report,recommendedTag,policy:'hermes-reset-1',applied:false,
    scope:'One recorded reset per release. No model chose an action or sent email. The storage tests do not establish full gateway health.'}
}
