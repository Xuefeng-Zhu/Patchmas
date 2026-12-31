import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'

const repo = 'NousResearch/hermes-agent'
const pull = 152183
const sha = /^[0-9a-f]{40}$/
const signature = 'https://github.com/' + repo + '/pull/' + pull

export function validateUpstream(proof, repair) {
  assert.equal(proof.provider, 'github')
  assert.equal(proof.pull, pull)
  assert.equal(proof.merged, true)
  assert.match(proof.mergeCommit, sha)
  assert.equal(proof.reviewedCommit, repair)
  assert.equal(proof.ancestry, 'unverified')
  assert.ok(Number.isFinite(Date.parse(proof.checkedAt)))
}

// This is the controller's only connector operation. No key or user-supplied
// request path, and no direct Internet fallback if the gateway is unavailable.
export async function upstream(repair, { discover, get } = {}) {
  assert.match(repair, sha)
  const found = discover ? discover() : JSON.parse(execFileSync('sprite-env',
    ['connectors', 'find', 'github'], { encoding:'utf8', timeout:10000 }))
  if (found.match !== 'connected' || found.connector?.provider !== 'github') {
    throw Error('GitHub connector unavailable. No live repair recommendation.')
  }
  const base = new URL(found.connector.gateway_base_url)
  if (base.origin !== 'http://sprite.internal' || base.username || base.password ||
      !base.pathname.startsWith('/v1/gateway/') || base.search || base.hash) throw Error('Unexpected connector gateway')
  const read = async path => {
    const response = await (get ?? fetch)(base.href.replace(/\/$/,'') + '/repos/' + repo + path, {
      method:'GET', redirect:'error', signal:AbortSignal.timeout(20000),
      headers:{ Accept:'application/vnd.github+json', 'User-Agent':'Patchmas-Rudy' }
    })
    if (response.status !== 200) throw Error('GitHub connector returned HTTP ' + response.status)
    return response.json()
  }
  const pr = await read('/pulls/' + pull)
  if (pr.number !== pull || pr.html_url !== signature || pr.base?.repo?.full_name !== repo ||
      pr.merged !== true || !sha.test(pr.merge_commit_sha)) throw Error('Upstream repair could not be verified')
  const mergeCommit = pr.merge_commit_sha
  const proof = { provider:'github', pull, merged:true, mergeCommit, reviewedCommit:repair,
    ancestry:'unverified', checkedAt:new Date().toISOString() }
  validateUpstream(proof,repair)
  return proof
}
