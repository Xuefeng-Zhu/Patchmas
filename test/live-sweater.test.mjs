import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { liveSweater } from '../public/live-sweater.js'
import { investigate } from '../lib/rudy.mjs'

const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
const [baseline,candidate,repair]=investigate(raw).attempts
const rows=attempt=>attempt.checks.map(check=>check.status)
const count=(markup,pattern)=>markup.match(pattern)?.length??0
const sites=markup=>Array.from(markup.matchAll(/transform="([^"]+)" data-(?:hole|patch)="([^"]+)"/g),
  match=>[match[2],match[1]])

test('waiting and baseline cannot show tears or a recovered result',()=>{
  const waiting=liveSweater('waiting',candidate.failed,rows(repair))
  const control=liveSweater('baseline',candidate.failed,rows(baseline))
  assert.equal(count(waiting,/class="stitch unknown-stitch"/g),7)
  assert.equal(count(control,/class="stitch warning-stitch"/g),1)
  assert.equal(count(control,/class="stitch pass-stitch"/g),6)
  assert.doesNotMatch(waiting+control,/data-(?:hole|patch)=|liveNeedle|liveTail/)
})

test('each lost check gets a separate tear, then the same spot gets its own needle and patch',()=>{
  const torn=liveSweater('candidate',candidate.failed,rows(candidate))
  const mended=liveSweater('fixed',candidate.failed.toReversed(),rows(repair))
  assert.deepEqual(sites(torn).map(([id])=>id),candidate.failed)
  assert.equal(new Set(sites(torn).map(([,place])=>place)).size,3)
  assert.deepEqual(sites(mended),sites(torn))
  assert.equal(count(torn,/class="liveTail"/g),3)
  assert.equal(count(torn,/class="stitch fail-stitch"/g),3)
  assert.doesNotMatch(torn,/data-patch|liveNeedle/)
  assert.equal(count(mended,/class="liveNeedle"/g),3)
  assert.equal(count(mended,/class="livePatch"/g),3)
  assert.equal(count(mended,/class="stitch pass-stitch"/g),7)
  assert.doesNotMatch(mended,/data-hole=/)
})

test('render only known event keys, ignore repeats, and keep paint references local',()=>{
  const injected='" onload="unsafe'
  const one=liveSweater('candidate',['rule',injected,'rule'],[injected])
  assert.deepEqual(sites(one).map(([id])=>id),['rule'])
  assert.equal(sites(liveSweater('fixed')).length,0)
  assert.doesNotMatch(one+liveSweater(injected,['rule']),/unsafe|onload=|<script/)
  const fixed=liveSweater('fixed',['rule'],rows(repair))
  const ids=new Set(Array.from(fixed.matchAll(/id="([^"]+)"/g),m=>m[1]))
  for(const [,target] of fixed.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids.has(target))
})
