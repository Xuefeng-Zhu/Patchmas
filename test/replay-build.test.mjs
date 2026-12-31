import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Script} from 'node:vm'
import {buildLive,buildReplay} from '../tools/build-replay.mjs'
import {judgeEvidence} from '../lib/judge-evidence.mjs'

test('a deterministic file contains only the verified replay and embedded artwork',async()=>{
  const html=await buildReplay()
  assert.equal(html===await buildReplay(),true)
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.equal(scripts.length,1)
  const script=scripts[0][1]
  new Script(script)
  const hash=createHash('sha256').update(script).digest('base64')
  assert.ok(html.includes("script-src 'sha256-"+hash+"'"))
  assert.ok(html.includes("default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data:"))
  assert.deepEqual(JSON.parse(script.match(/^const run = (.+)$/m)[1]),await judgeEvidence())
  assert.equal(html.match(/<template id="knit-/g)?.length,4)
  for(const key of ['write','profile','rule']){
    for(const mark of ['hole','patch'])assert.ok(html.includes('data-'+mark+'="'+key+'"'))
  }
  for(const ref of html.matchAll(/(?:\b(?:href|src)="|url\()([^")\s]+)/gi)){
    assert.match(ref[1].slice(0,32),/^(#|data:image\/svg\+xml;base64,)/)
  }
})

test('no owner controls, external requests, writes or private service details are shipped in the replay',async()=>{
  const html=await buildReplay()
  const forbidden=[
    /<form|<iframe|<object|<embed|<base\b|<script\s/i,
    /fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|serviceWorker|import\s*\(/,
    /indexedDB|localStorage|sessionStorage|document\.cookie|window\.open|\.location\b/,
    /\/api\/|localhost|127\.0\.0\.1|https:|sprites\.app|patchmas-rudy|\.shared\.json/,
    /Check my upgrade|Record decision|free credit|trial credit|\.state\/|\/Users\//i,
    /runId|newSession|\.hermes|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-/
  ]
  for(const pattern of forbidden)assert.equal(pattern.test(html),false,String(pattern))
  const receipt=JSON.parse(await readFile(new URL('../data/fly-p3.shared.json',import.meta.url)))
  assert.equal(html.includes(receipt.runId),false)
})

test('the live page starts without a receipt and can request only the two fixed checks',async()=>{
  const html=await buildLive()
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1]
  new Script(script)
  const hash=createHash('sha256').update(script).digest('base64')
  assert.ok(html.includes("script-src 'sha256-"+hash+"'"))
  assert.ok(html.includes("connect-src 'self'"))
  assert.deepEqual([...script.matchAll(/fetch\('([^']+)'/g)].map(m=>m[1]),['/check','/judge'])
  assert.ok(html.includes('Check my upgrade') && html.includes('href="/replay"'))
  assert.equal(/\/api\/|patchmas-rudy|runId|\.shared\.json|localStorage|document\.cookie/.test(html),false)
  const initial=JSON.parse(script.match(/^const scenario = (.+)$/m)[1])
  const {rule,versions}=await judgeEvidence()
  assert.deepEqual(initial,{rule,tags:versions.map(v=>v.tag)})
})
