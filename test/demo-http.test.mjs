import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemoServer } from '../demo/server.mjs'

const origin = 'https://demo.sprites.app'
const headers = { origin, 'x-patchmas': 'check' }

// Exercise the real Node request handler without requiring a listening socket.
function fixture(check, now) {
  const app = createDemoServer({ origin, home: 'Ready ☃', replay: 'Recording', check, now })
  return (url = '/check', method = 'POST', requestHeaders = headers) => {
    const done = Promise.withResolvers()
    const response = { body: '', done: done.promise }
    app.emit('request', { url, method, headers: requestHeaders }, {
      writeHead(status, values) {
        response.status = status
        response.headers = new Headers(values)
      },
      flushHeaders() {},
      write(chunk) { response.body += chunk },
      end(chunk) {
        if (chunk) response.body += chunk
        done.resolve()
      }
    })
    return response
  }
}

test('public demo reads only two built pages and accepts no visitor inputs', () => {
  let calls = 0
  const request = fixture(() => { calls++ })
  for (const [path, text] of [['/', 'Ready ☃'], ['/replay', 'Recording']]) {
    const page = request(path, 'GET')
    assert.equal(page.status, 200)
    assert.equal(page.headers.get('cache-control'), 'no-store')
    assert.equal(page.headers.get('x-frame-options'), 'DENY')
    assert.equal(page.headers.has('set-cookie'), false)
    assert.equal(page.body, text)
    assert.equal(request(path+'?utm_source=linkedin','GET').body, text)
    const head = request(path, 'HEAD')
    assert.equal(head.headers.get('content-length'), String(Buffer.byteLength(text)))
    assert.equal(head.body, '')
    assert.equal(request(path).status, 405)
  }
  for (const path of ['/api/live/start', '/api/rudy/approve', '/data/recorded.json', '/check?mode=custom']) {
    assert.equal(request(path).status, 404)
  }
  assert.equal(request('/check', 'GET').status, 405)
  assert.equal(request('/check', 'POST', { ...headers, 'content-length': '5' }).status, 400)
  for (const h of [{ origin }, { ...headers, origin: 'https://other.invalid' }]) {
    assert.equal(request('/check', 'POST', h).status, 403)
  }
  assert.equal(calls, 0)
})

test('events arrive before the result and one running check leaves the pages available', async () => {
  const gate = Promise.withResolvers()
  const start = { step: 'seed', at: '2026-12-31T18:01:21.000Z' }
  const result = { recommendation: 'v0.23.2', cleaned: true }
  let calls = 0
  const request = fixture(async emit => {
    calls++
    emit(start)
    await gate.promise
    return result
  })
  const stream = request()
  assert.equal(stream.status, 200)
  assert.match(stream.headers.get('content-type'), /^application\/x-ndjson/)
  assert.equal(stream.body, JSON.stringify(start) + '\n')
  const retry = request()
  assert.equal(retry.status, 429)
  assert.equal(retry.headers.get('retry-after'), '1')
  assert.equal(request('/', 'GET').status, 200)
  gate.resolve()
  await stream.done
  assert.deepEqual(stream.body.trimEnd().split('\n').map(JSON.parse), [start, { step: 'result', result }])
  assert.equal(calls, 1)
})

test('public failures hide implementation details and share the same bounded launch budget', async () => {
  let clock = 0, calls = 0
  const request = fixture(async () => {
    calls++
    throw Error('Internal worker diagnostic')
  }, () => clock)
  for (let i = 0; i < 3; i++) {
    const res = request()
    await res.done
    assert.equal(res.body, '{"step":"error"}\n')
  }
  const limited = request()
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('retry-after'), '5')
  clock = 5000
  const next = request()
  assert.equal(next.status, 200)
  await next.done
  assert.equal(calls, 4)
})
