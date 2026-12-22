// HTTP-level harness for the tunnel admin API: mock DSH services + real plugin.
// Pointed at a missing cloudflared binary so nothing real is spawned.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
import assert from 'node:assert/strict'
import http from 'node:http'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { createTlsFixture } from './tls-fixture.mjs'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-tunnel-api-'))
process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

const routes = []
const disposers = []
let bridgeAbort
const fakeServer = http.createServer((req, res) => {
  const route = routes.find((r) => req.url === r.path || req.url.startsWith(r.path + '/') || req.url.startsWith(r.path + '?'))
  if (!route) { res.writeHead(404); res.end('no route'); return }
  Promise.resolve(route.handler(req, res)).catch((error) => {
    if (!res.headersSent) { res.writeHead(500); res.end(String(error)) } else res.destroy()
  })
})
await new Promise((resolve) => fakeServer.listen(0, '127.0.0.1', resolve))
const fakePort = fakeServer.address().port

const ctx = {
  logger: { info: (...a) => console.log('[info]', ...a), warn: (...a) => console.log('[warn]', ...a), error: console.error },
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
  on() { return () => {} },
  webServer: {
    protocol: 'http:', host: '127.0.0.1', port: fakePort,
    register(route) { routes.push(route); return () => { const i = routes.indexOf(route); if (i >= 0) routes.splice(i, 1) } },
    getOrigin() { return `http://127.0.0.1:${fakePort}` },
  },
  connection: {
    authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer(options) { return { id: 'bridge-peer', options } },
    createSharedFetchHandler() { return { async fetch() { return Response.json({ ok: true }) } } },
  },
  typertGateway: {
    wireStream: {
      async open(endpoint, payload, uplink, peer, signal) {
        return (async function* () {
          yield { type: 'ready', clientId: 'client-1', host: { home: tmp } }
          await new Promise((resolve) => {
            bridgeAbort = resolve
            signal.addEventListener('abort', resolve, { once: true })
          })
        })()
      },
    },
  },
  sessionController: {
    async list() { return { items: [] } },
    async projections() { return { kind: 'sequenced', values: {} } },
    async *follow() {},
    async create() { return { sessionId: 's2' } },
    async prompt() { return { accepted: true } },
    async cancel() { return { accepted: true } },
    async rename() { return { title: 'x', seq: 2 } },
  },
}

const port = 8797
const configFile = path.join(tmp, 'lan-remote.json')
const pfxFile = path.join(tmp, 'tls-test.pfx')
const testTls = createTlsFixture()
await fsp.writeFile(pfxFile, testTls.pfx)
const logFile = path.join(tmp, 'tunnel.log')
await fsp.writeFile(logFile, [
  JSON.stringify({ level: 'info', time: '2026-12-20T00:00:00Z', message: 'Starting tunnel' }),
  JSON.stringify({ level: 'info', connIndex: 0, location: 'nrt01', ip: '198.18.2.140', protocol: 'quic', time: '2026-12-20T00:00:01Z', message: 'Registered tunnel connection' }),
].join('\n') + '\n')

await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1', port, allowCidrs: ['127.0.0.0/8'],
  tls: { pfxFile, passphrase: testTls.passphrase },
  cloudflareTunnel: {
    managed: true,
    autoStart: true,
    autoRestart: true,
    binary: path.join(tmp, 'missing-cloudflared.exe'),
    configFile: path.join(tmp, 'missing-cloudflared-config.yml'),
    tunnelName: 'dsh-remote-test',
    logFile,
  },
}))
await apply(ctx, { configFile })

const base = `https://127.0.0.1:${port}`
async function req(pathname, { method = 'GET', body, cookie = 'owner=ok' } = {}) {
  return fetch(base + pathname, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
}

// Without owner admission the tunnel API is closed.
assert.equal((await req('/m/admin/api/tunnel', { cookie: '' })).status, 401)

// GET reports the configured state; the binary is missing so it cannot run.
let res = await req('/m/admin/api/tunnel')
assert.equal(res.status, 200)
let { tunnel } = await res.json()
assert.equal(tunnel.configured, true)
assert.equal(tunnel.autoStart, true)
assert.equal(tunnel.autoRestart, true)
assert.equal(tunnel.running, false)
assert.match(tunnel.problem, /cloudflared executable not found/)
assert.equal(tunnel.tunnelName, 'dsh-remote-test')
// Log-derived connections from the existing log file are visible after adoption scan.
assert.equal(tunnel.connectionCount, 1)

// Log tail endpoint returns parsed entries.
res = await req('/m/admin/api/tunnel/logs?limit=5')
assert.equal(res.status, 200)
const tail = await res.json()
assert.equal(tail.entries.length, 2)
assert.equal(tail.entries[1].message, 'Registered tunnel connection')

// PATCH toggles persist into lan-remote.json and keep unrelated fields.
res = await req('/m/admin/api/tunnel', { method: 'PATCH', body: { autoStart: false, autoRestart: false } })
assert.equal(res.status, 200)
tunnel = (await res.json()).tunnel
assert.equal(tunnel.autoStart, false)
assert.equal(tunnel.autoRestart, false)
let persisted = JSON.parse(await fsp.readFile(configFile, 'utf8'))
assert.equal(persisted.cloudflareTunnel.autoStart, false)
assert.equal(persisted.cloudflareTunnel.autoRestart, false)
assert.equal(persisted.cloudflareTunnel.tunnelName, 'dsh-remote-test')
assert.equal(persisted.host, '127.0.0.1')

// Invalid toggle values are rejected.
res = await req('/m/admin/api/tunnel', { method: 'PATCH', body: { autoStart: 'yes' } })
assert.equal(res.status, 400)

// Lifecycle actions return status even when the binary is missing.
res = await req('/m/admin/api/tunnel/start', { method: 'POST' })
assert.equal(res.status, 200)
assert.equal((await res.json()).tunnel.running, false)
res = await req('/m/admin/api/tunnel/stop', { method: 'POST' })
assert.equal(res.status, 200)
assert.equal((await res.json()).tunnel.running, false)
res = await req('/m/admin/api/tunnel/restart', { method: 'POST' })
assert.equal(res.status, 200)
res = await req('/m/admin/api/tunnel/stop', { method: 'POST' })

console.log('TUNNEL API TESTS DONE')
for (const dispose of disposers.reverse()) { try { await dispose() } catch {} }
bridgeAbort?.()
fakeServer.close()
await fsp.rm(tmp, { recursive: true, force: true })
process.exit(0)
