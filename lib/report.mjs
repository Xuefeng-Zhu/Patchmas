import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {assessUpgrade} from './risk.mjs'

const label={baseline:'Baseline',candidate:'Candidate',fixed:'Repair'}
const code=s=>'`'+s+'`'
const version=r=>r.tag??'Unknown tag'
const releaseLink=r=>r.commit?'['+version(r)+'](https://github.com/NousResearch/hermes-agent/commit/'+r.commit+')':version(r)

function markdown(record,report) {
  const {baseline,candidate,fixed,scope}=report
  const {fixture,provenance,sources}=record
  const columns=[baseline,candidate,fixed]
  const lines=[
    '# Patchmas · Hermes upgrade risk report',
    '',
    '**'+candidate.decision+' · '+version(baseline)+' → '+version(candidate)+'**',
    '',
    candidate.action+' '+candidate.reason,
    '',
    '> '+fixture.rule,
    '',
    '## What changed after '+code(fixture.command),
    '',
    '| Recorded check | '+columns.map(r=>label[r.role]+' '+version(r)).join(' | ')+' |',
    '| --- | --- | --- | --- |',
    ...baseline.checks.map((row,i)=>'| '+row.label+' | '+columns.map(r=>{
      const cell=r.checks[i]
      return cell.value+(cell.status==='pass'?'':' ('+cell.status+')')
    }).join(' | ')+' |'),
    '',
    '## Recommendation by release',
    ''
  ]
  for(const r of [candidate,fixed]){
    lines.push('### '+r.decision+' · '+releaseLink(r),'')
    if(r===fixed)lines.push(r.reason+' '+r.action,'')
    else if(!r.failed.length)lines.push(r.reason,'')
    for(const c of r.checks.filter(c=>c.status==='fail' && c.impact!==r.reason)){
      lines.push('- '+c.impact)
    }
    const row=record.releases.find(x=>x.role===r.role)
    if(row?.refusal)lines.push('- Recorded refusal '+code(row.refusal)+'.')
    if(r.failed.includes('rule'))lines.push('- The next session could lack the reminder to wait for approval. The recording contains no sending attempt.')
    if(r.failed.length || row?.refusal)lines.push('')
  }
  lines.push('## Evidence and limits','',
    baseline.reason,
    '',
    'Historical '+provenance.platform+' observations from '+provenance.dateUtc+' UTC. '+provenance.provider+'. '+scope,
    '',
    'This review uses a transcribed summary. The separate Fly disk test contributes no version evidence. GO means the recorded scenario passed. Only a human can decide to upgrade. No change was applied.',
    '',
    'The reviewer requires seven passing checks for GO. A failed check blocks the upgrade. Missing or conflicting data requires REVIEW. A repair recommendation requires a passing result on the same workflow.',
    '',
    'Recall query — '+fixture.query,
    '')
  for(const r of columns){
    const source=record.releases.find(x=>x.role===r.role)
    lines.push('- '+releaseLink(r)+' · '+code(r.commit??'unavailable'))
    lines.push('  - '+(source?.recall?.split(/\r?\n/).join(' ')||'No recall text available.'))
  }
  lines.push('', 'Separate storage tests','',...record.storageTests.map(name=>'- '+code(name)),
    '', '[Reported issue]('+sources.issue+') · [Upstream repair]('+sources.fix+')',
    '', 'Policy '+code(report.policy),
    '', 'Fixture SHA-256 '+code(fixture.sha256),
    '', 'Recorded summary SHA-256 '+code(report.sourceSha256),'')
  return lines.join('\n')
}

export function buildReport(raw) {
  const record=JSON.parse(raw)
  const report={...assessUpgrade(record),sourceSha256:createHash('sha256').update(raw).digest('hex')}
  return {record,report,markdown:markdown(record,report)}
}

export async function currentReport() {
  return buildReport(await readFile(new URL('../data/recorded.json',import.meta.url)))
}
