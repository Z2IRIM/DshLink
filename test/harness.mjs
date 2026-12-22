// Standalone harness for the Host plugin: fake DSH services + real HTTPS edge.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
import http from 'node:http'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { createTlsFixture } from './tls-fixture.mjs'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-test-'))
process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

const routes = []
const disposers = []
const calls = []
const eventQueue = []
let queueWaiter

const fakeServer = http.createServer((req, res) => {
  const route = routes.find((r) => req.url === r.path || req.url.startsWith(r.path + '/') || req.url.startsWith(r.path + '?'))
  if (!route) { res.writeHead(404); res.end('no route'); return }
  Promise.resolve(route.handler(req, res)).catch((error) => {
    if (!res.headersSent) { res.writeHead(500); res.end(String(error)) } else res.destroy()
  })
})
await new Promise((resolve) => fakeServer.listen(0, '127.0.0.1', resolve))
const fakePort = fakeServer.address().port

const webServer = {
  protocol: 'http:', host: '127.0.0.1', port: fakePort,
  register(route) { routes.push(route); return () => { const i = routes.indexOf(route); if (i >= 0) routes.splice(i, 1) } },
  getOrigin() { return `http://127.0.0.1:${fakePort}` },
}

const ctx = {
  logger: { info: (...a) => console.log('[info]', ...a), warn: (...a) => console.log('[warn]', ...a), error: console.error },
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
  on() { return () => {} },
  webServer,
  connection: {
    authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer(options) { return { id: 'bridge-peer', options } },
    createSharedFetchHandler() {
      return {
        async fetch(request) {
          const body = await request.json()
          calls.push({ kind: 'gateway', body })
          if (queueWaiter) { const w = queueWaiter; queueWaiter = undefined; w({ type: 'cancel', eventId: body.payload.args.eventId }) }
          return Response.json({ type: 'server-response', rpcId: body.rpcId, result: { ok: true, value: null } })
        },
      }
    },
  },
  typertGateway: {
    wireStream: {
      async open(endpoint, payload, uplink, peer, signal) {
        calls.push({ kind: 'open-events', endpoint })
        return (async function* () {
          yield { type: 'ready', clientId: 'client-1', host: { home: tmp } }
          yield { type: 'waterfall', event: 'approval/request', eventId: 'evt-1', agentId: 's1', request: { toolName: 'bash', callId: 'c1', reason: 'run a command' } }
          while (!signal.aborted) {
            const next = await new Promise((resolve) => { queueWaiter = resolve })
            if (next) yield next
          }
        })()
      },
    },
  },
  sessionController: {
    async list() { return { items: [{ sessionId: 's1', cwd: 'C:/work/demo', running: false, blank: false, updatedAt: Date.now(), agentAvailable: true }] } },
    async projections() { return { kind: 'sequenced', values: { title: '演示会话' } } },
    async *follow(request, signal) {
      yield { type: 'snapshot', header: { id: 's1', version: 1, createdAt: 1, isSeeded: false }, cursor: 1, hasMore: false, records: [{ type: 'event', event: { type: 'user/message', seq: 0, time: Date.now(), data: { source: { kind: 'user' }, content: [{ type: 'text', text: '你好' }] } } }], projections: { values: { title: '演示会话' } } }
      yield { type: 'event', event: { type: 'assistant/message', seq: 1, time: Date.now(), data: { message: { content: [{ type: 'text', text: '这是测试回复' }] } } } }
      await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
    },
    async create(request) { calls.push({ kind: 'create', request }); return { sessionId: 's2' } },
    async prompt(request, signal) { calls.push({ kind: 'prompt', request, aborted: signal?.aborted }); return { accepted: true } },
    async cancel(request) { calls.push({ kind: 'cancel', request }); return { accepted: true } },
    async rename(request) { calls.push({ kind: 'rename', request }); return { title: request.title, seq: 2 } },
  },
}

const configFile = path.join(tmp, 'lan-remote.json')
const testPfx = path.join(tmp, 'tls-test.pfx')
const testTls = createTlsFixture()
await fsp.writeFile(testPfx, testTls.pfx)
await fsp.writeFile(path.join(tmp, 'server.cer'), testTls.serverCertPem)
await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1', port: 8799, allowCidrs: ['127.0.0.0/8'],
  tls: { pfxFile: testPfx, passphrase: testTls.passphrase },
  extraHosts: ['192.168.1.50:18788'],
  publicUrl: 'https://192.168.1.50:18788/m/',
  domains: ['demo.example.test'],
}))
await apply(ctx, { configFile })

const base = 'https://127.0.0.1:8799'
const bootstrap = await fsp.readFile(path.join(tmp, 'lan-remote', 'bootstrap.txt'), 'utf8')
const password = /password: (.+)/.exec(bootstrap)[1].trim()

async function req(pathname, { method = 'GET', body, cookie, headers = {} } = {}) {
  return fetch(base + pathname, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
}
let cookie = ''
{
  const res = await req('/m/api/auth/login', { method: 'POST', body: { username: 'admin', password } })
  cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]
  console.log('login:', res.status, (await res.json()).user?.username, 'cookie?', cookie.length > 0)
}
console.log('session list:', (await (await req('/m/api/sessions', { cookie })).json()).sessions?.map((s) => `${s.id}:${s.title}`).join(', '))
console.log('bad password:', (await req('/m/api/auth/login', { method: 'POST', body: { username: 'admin', password: 'wrong-password-xx' } })).status)
console.log('no cookie:', (await req('/m/api/sessions')).status)
console.log('admin without owner:', (await req('/m/admin/api/users', { cookie })).status)
console.log('admin with owner:', (await req('/m/admin/api/users', { cookie: 'owner=ok' })).status)

console.log('prompt:', (await (await req('/m/api/sessions/s1/prompt', { method: 'POST', body: { text: '测试' }, cookie })).json()))
console.log('cancel:', (await (await req('/m/api/sessions/s1/cancel', { method: 'POST', body: {}, cookie })).json()))
console.log('create:', (await (await req('/m/api/sessions', { method: 'POST', body: {}, cookie })).json()))

// SSE follow
{
  const res = await req('/m/api/sessions/s1/stream', { cookie })
  console.log('follow status/type:', res.status, res.headers.get('content-type'))
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  const deadline = Date.now() + 1500
  while (Date.now() < deadline && !text.includes('assistant/message')) {
    const { value, done } = await reader.read()
    if (done) break
    text += decoder.decode(value, { stream: true })
  }
  console.log('follow got snapshot+event:', text.includes('snapshot-start') && text.includes('snapshot-chunk'), text.includes('assistant/message'))
  await reader.cancel()
}
// global SSE + waterfall + answer
{
  const res = await req('/m/api/events', { cookie })
  console.log('events status/type:', res.status, res.headers.get('content-type'))
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  const deadline = Date.now() + 1500
  while (Date.now() < deadline && !text.includes('waterfall')) {
    const { value, done } = await reader.read()
    if (done) break
    text += decoder.decode(value, { stream: true })
  }
  console.log('events got waterfall:', text.includes('evt-1'), 'bridge open:', calls.some((c) => c.kind === 'open-events'))
  const answer = await req('/m/api/waterfalls/evt-1', { method: 'POST', body: { action: 'allow' }, cookie })
  console.log('answer:', answer.status, await answer.json())
  const gw = calls.find((c) => c.kind === 'gateway')
  console.log('gateway value:', gw?.body?.payload?.args?.outcome?.value, 'clientId:', gw?.body?.payload?.args?.clientId)
  await reader.cancel()
}
// viewer demo: create through admin, then login as viewer
{
  const created = await req('/m/admin/api/users', { method: 'POST', cookie: 'owner=ok', body: { username: 'viewer1', password: 'short', role: 'viewer' } })
  console.log('create viewer (short password):', created.status)
  const login = await req('/m/api/auth/login', { method: 'POST', body: { username: 'viewer1', password: 'short' } })
  const vcookie = (login.headers.get('set-cookie') ?? '').split(';')[0]
  console.log('viewer login:', login.status, 'prompt forbidden:', (await req('/m/api/sessions/s1/prompt', { method: 'POST', body: { text: 'x' }, cookie: vcookie })).status, 'read allowed:', (await req('/m/api/sessions', { cookie: vcookie })).status)
}

// external host allowlist + public URL
{
  const https = await import('node:https')
  const rawGet = (path, hostHeader) => new Promise((resolve, reject) => {
    const request = https.request({ host: '127.0.0.1', port: 8799, path, method: 'GET', headers: { host: hostHeader }, rejectUnauthorized: false }, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString('utf8') }))
    })
    request.on('error', reject)
    request.end()
  })
  const allowed = await rawGet('/m/', '192.168.1.50:18788')
  const rejected = await rawGet('/m/', 'evil.example.test:18788')
  console.log('public host allowed:', allowed.status, allowed.body.includes('DshLink'), 'unknown host rejected:', rejected.status)
  const rootEntry = await rawGet('/', '192.168.1.50:18788')
  const blockedRoot = await rawGet('/admin', '192.168.1.50:18788')
  console.log('root entry:', rootEntry.status, rootEntry.body.includes('DshLink'), 'blocked root path:', blockedRoot.status)
  const rawGetWith = (path, headers) => new Promise((resolve, reject) => {
    const request = https.request({ host: '127.0.0.1', port: 8799, path, method: 'GET', headers, rejectUnauthorized: false }, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString('utf8') }))
    })
    request.on('error', reject)
    request.end()
  })
  const navHeaders = { host: '192.168.1.50:18788', 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' }
  const crossRoot = await rawGetWith('/', navHeaders)
  const crossApi = await rawGetWith('/m/api/sessions', navHeaders)
  console.log('cross-site top-level root:', crossRoot.status, 'cross-site api blocked:', crossApi.status)
  const overview = await req('/m/admin/api/overview', { headers: { cookie: 'owner=ok' } })
  const overviewBody = await overview.json()
  console.log('overview external mobileUrl:', overviewBody.mobileUrl, 'publicUrl:', overviewBody.publicUrl)
  const settingsGet = await req('/m/admin/api/settings', { headers: { cookie: 'owner=ok' } })
  console.log('settings get:', settingsGet.status, JSON.stringify((await settingsGet.json()).settings))
  const settingsPatch = await req('/m/admin/api/settings', { method: 'PATCH', headers: { cookie: 'owner=ok' }, body: { publicUrl: '192.168.1.60:18788' } })
  const settingsPatchBody = await settingsPatch.json()
  console.log('settings patch:', settingsPatch.status, JSON.stringify(settingsPatchBody.settings))
  const rawNew = await rawGet('/m/', '192.168.1.60:18788')
  console.log('new public host allowed:', rawNew.status)
  console.log('persisted publicUrl:', JSON.parse(await fsp.readFile(configFile, 'utf8')).publicUrl)
  const rootPatch = await req('/m/admin/api/settings', { method: 'PATCH', headers: { cookie: 'owner=ok' }, body: { publicUrl: 'https://192.168.1.60:18788/' } })
  const rootPatchBody = await rootPatch.json()
  console.log('root publicUrl accepted:', rootPatch.status, rootPatchBody.settings?.publicUrl)
  const rootNew = await rawGet('/', '192.168.1.60:18788')
  console.log('root entry on new host:', rootNew.status)
  const rawDomain = await rawGet('/m/', 'demo.example.test:18788')
  console.log('configured domain allowed:', rawDomain.status)
  const certGet = await req('/m/admin/api/certificate', { headers: { cookie: 'owner=ok' } })
  console.log('certificate get:', certGet.status, (await certGet.json()).certificate?.available)
  // Certificate reissue invokes the Windows certificate-store script; that is
  // an operator workflow, not a portable CI test. Keep the TLS check focused
  // on the generated fixture and the listener's current certificate.
  const { X509Certificate } = await import('node:crypto')
  const rootPem = new X509Certificate(testTls.caPem).toString()
  const tlsCheck = await new Promise((resolve) => {
    const request = https.request({ host: '127.0.0.1', port: 8799, path: '/m/', method: 'GET', headers: { host: '127.0.0.1:8799' }, ca: [rootPem], rejectUnauthorized: true, timeout: 4000 }, (response) => {
      response.resume()
      response.on('end', () => resolve({ status: response.statusCode }))
    })
    request.on('timeout', () => request.destroy(new Error('timeout')))
    request.on('error', (error) => resolve({ error: error.message }))
    request.end()
  })
  console.log('TLS after reload:', tlsCheck)
}
for (const dispose of disposers.reverse()) { try { await dispose() } catch {} }
fakeServer.closeAllConnections?.()
await new Promise((resolve) => fakeServer.close(resolve))
await fsp.rm(tmp, { recursive: true, force: true })
console.log('HARNESS DONE')
process.exit(0)
