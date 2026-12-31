import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { runPublicCheck } from '../lib/public-check.mjs'
import { judgeBridge } from './bridge.mjs'

const local = 'http://127.0.0.1:4320'
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // Each built document also pins its own inline script with a CSP hash.
  'Content-Security-Policy': "base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'; connect-src 'self'"
}

// One shared budget per Sprite. A short burst lets a visitor run a comparison
// twice. The server keeps no client identifiers, receipts or pending queue.
function checkBudget(now) {
  const interval = 5000
  let available = 3
  let last = now()
  return () => {
    const time = now()
    available = Math.min(3, available + (time - last) / interval)
    last = time
    if (available < 1) return Math.ceil((1 - available) * interval / 1000)
    available--
    return 0
  }
}

export function createDemoServer({ origin, home, replay, check = runPublicCheck, judge, now = () => performance.now() }) {
  if (new URL(origin).origin !== origin) throw Error('Expected a canonical origin')
  const pages = new Map([['/', Buffer.from(home)], ['/replay', Buffer.from(replay)]])
  const reserve = checkBudget(now)
  let busy = false

  return http.createServer({ headersTimeout: 10000, requestTimeout: 15000 }, async (req, res) => {
    const { method, url, headers: h } = req
    const fail = (code, error, extra) => {
      res.writeHead(code, { ...headers, 'Content-Type': 'application/json', ...extra })
      res.end(JSON.stringify({ error }))
    }
    if (h['transfer-encoding'] || Number(h['content-length'] ?? 0) !== 0) {
      return fail(400, 'No request body accepted', { Connection: 'close' })
    }
    // Shared links can carry tracking queries. Never pass them to a check.
    const pagePath = url.split('?', 1)[0]
    if (pages.has(pagePath)) {
      if (method !== 'GET' && method !== 'HEAD') return fail(405, 'Read only', { Allow: 'GET, HEAD' })
      const page = pages.get(pagePath)
      res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': page.length })
      return res.end(method === 'HEAD' ? undefined : page)
    }
    const connected = url === '/judge' && !!judge
    if (url !== '/check' && !connected) return fail(404, 'Unavailable')
    if (method !== 'POST') return fail(405, 'Use POST', { Allow: 'POST' })
    if (h.origin !== origin || h['x-patchmas'] !== (connected ? 'judge' : 'check')) return fail(403, 'Use the demo page')
    const retry = busy ? 1 : reserve()
    if (retry) return fail(429, 'Please try again shortly', { 'Retry-After': retry })

    busy = true
    const emit = record => {
      if (!res.destroyed) res.write(JSON.stringify(record) + '\n')
    }
    try {
      const session = connected ? await judge() : null
      if (session?.retryAfter) return fail(429, 'Please try again later', { 'Retry-After': session.retryAfter })
      res.writeHead(200, { ...headers, 'Content-Type': 'application/x-ndjson; charset=utf-8' })
      res.flushHeaders()
      const result = connected ? session.result ?? await session.run(emit) : await check(emit)
      emit({ step: 'result', result })
    } catch {
      if (connected && !res.headersSent) fail(503,'Live review unavailable')
      else emit({ step: 'error' })
    } finally {
      // Let a disconnected check finish cleaning up before accepting another.
      busy = false
      if (!res.writableEnded) res.end()
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [argument, ...extra] = process.argv.slice(2)
  if (extra.length || (argument !== undefined && !/^https:\/\/[a-z0-9.-]+\.sprites\.app\/?$/.test(argument))) {
    throw Error('Pass only the HTTPS origin of the dedicated demo Sprite, or no argument for loopback')
  }
  const origin = argument ? new URL(argument).origin : local
  const home = await readFile(new URL('../work/public/index.html', import.meta.url))
  const replay = await readFile(new URL('../work/public/replay.html', import.meta.url))
  const judge = argument ? judgeBridge({root:'/home/sprite/patchmas-live-state'}) : undefined
  createDemoServer({ origin, home, replay, judge }).listen(argument ? 8080 : 4320, argument ? '0.0.0.0' : '127.0.0.1',
    () => console.log('Patchmas demo ready at ' + origin))
}
