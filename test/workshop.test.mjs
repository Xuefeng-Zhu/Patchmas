import assert from 'node:assert/strict'
import test from 'node:test'
import { currentReport } from '../lib/report.mjs'
import { sweaterCard, workshop } from '../public/workshop.js'

const { report, record } = await currentReport()
const render=(target,model=report)=>workshop({report:model,target,icon:()=>'',esc:String,mending:target==='fixed'})

test('the two sweaters encode the selected evidence, with a yarn shortcut only on the candidate',()=>{
  const preview=render('candidate')
  assert.match(preview,/V0\.23\.0  NO-GO/)
  assert.equal((preview.match(/data-stitch=/g)||[]).length,7)
  assert.equal((preview.match(/class="stitch fail-stitch"/g)||[]).length,3)
  assert.match(preview,/id="pull"/)
  assert.match(preview,/id="runRudy">Run upgrade rehearsal/)
  assert.match(preview,/Draft-only rule · Missing/)
  const repaired=render('fixed')
  assert.doesNotMatch(repaired,/id="pull"/)
  assert.match(repaired,/V0\.23\.2  GO/)
  assert.equal((repaired.match(/class="stitch pass-stitch"/g)||[]).length,7)
  assert.match(repaired,/Draft-only rule · Recalled/)
})

test('no repair gesture is offered without a recommendation',()=>{
  const model=structuredClone(report)
  model.recommendedTag=null
  assert.doesNotMatch(render('candidate',model),/id="pull"|Preview repair/)
})

test('the SVG keeps the decision, seven recorded values and provenance and excludes review notes',()=>{
  for(const role of ['candidate','fixed']){
    const selected={...report[role],note:'should not appear'}
    const card=sweaterCard(selected,record.fixture.rule)
    assert.match(card,/PATCHMAS · AGENT UPGRADE LAB/)
    assert.ok(card.includes(selected.tag))
    assert.ok(card.includes(selected.headline))
    assert.ok(card.includes(record.fixture.rule))
    for(const c of selected.checks)assert.ok(card.includes(c.label)&&card.includes(c.value))
    assert.match(card,/Recorded on Sandcovery/)
    assert.doesNotMatch(card,/should not appear|<script|foreignObject|href="(?!#)|url\((?!#)/)
  }
  const escaped=sweaterCard({...report.fixed,tag:'<script/>'},'A & B')
  assert.doesNotMatch(escaped,/<script/)
  assert.match(escaped,/A &amp; B/)
})
