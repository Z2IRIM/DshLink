// Public-access switch test: LAN-only default, persisted toggle, LAN URL
// fallback and tunnel guards while public access is off.
import https from 'node:https'
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { readFileSync } from 'node:fs'
import { createTlsFixture } from './tls-fixture.mjs'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-public-test-'))
process.env.DSH_HOME = tmp

async function freePort() {
  return await new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port
      probe.close(() => resolve(port))
    })
  })
}

const port = await freePort()
const testPfx = path.join(tmp, 'tls-test.pfx')
const testTls = createTlsFixture()
await fsp.writeFile(testPfx, testTls.pfx)
await fsp.writeFile(path.join(tmp, 'server.cer'), testTls.serverCertPem)
const configFile = path.join(tmp, 'lan-remote.json')
const config = {
  host: '127.0.0.1',
  port,
  allowCidrs: ['127.0.0.0/8'],
  tls: { pfxFile: testPfx, passphrase: testTls.passphrase },
  domains: ['lan.example.test'],
  publicAccess: false,
  cloudflareTunnel: {
    managed: true,
    autoStart: true,
    autoRestart: true,
    binary: path.join(tmp, 'missing-cloudflared.exe'),
    configFile: path.join(tmp, 'missing-cloudflared.yml'),
    tunnelName: 'dsh-remote-public-test',
    logFile: path.join(tmp, 'tunnel.log'),
  },
}
await fsp.writeFile(configFile, JSON.stringify(config))

const routes = []
const disposers = []
const fakeServer = http.createServer((req, res) => {
  const route = routes.find((item) => req.url === item.path || req.url.startsWith(item.path + '/') || req.url.startsWith(item.path + '?'))
  if (!route) { res.writeHead(404); res.end('no route'); return }
  Promise.resolve(route.handler(req, res)).catch((error) => {
    if (!res.headersSent) { res.writeHead(500); res.end(String(error)) } else res.destroy()
  })
})
await new Promise((resolve) => fakeServer.listen(0, '127.0.0.1', resolve))
const fakePort = fakeServer.address().port
const ctx = {
  logger: { info: () => {}, warn: (...args) => console.log('[warn]', ...args), error: () => {} },
  effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose) },
  on() { return () => {} },
  webServer: {
    register(route) { routes.push(route); return () => { const index = routes.indexOf(route); if (index >= 0) routes.splice(index, 1) } },
    getOrigin() { return `http://127.0.0.1:${fakePort}` },
  },
  connection: {
    authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer(options) { return { id: 'bridge-peer', options } },
    createSharedFetchHandler() {
      return { async fetch() { return Response.json({ type: 'server-response', result: { ok: true, value: null } }) } }
    },
  },
  typertGateway: { wireStream: { async open() { throw new Error('not used') } } },
  sessionController: {},
  sessions: {},
  sessionPersistence: {},
  fileUploads: {},
  agents: {},
}

const { apply } = await import('../index.js')

function requestJson(pathname, { method = 'GET', body, hostHeader, targetPort = port } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body)
    const req = https.request({
      host: '127.0.0.1',
      port: targetPort,
      path: pathname,
      method,
      rejectUnauthorized: false,
      agent: false,
      timeout: 30000,
      headers: {
        host: hostHeader ?? `127.0.0.1:${targetPort}`,
        ...(payload === null ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }),
        cookie: 'owner=ok',
      },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let data = {}
        try { data = JSON.parse(text) } catch {}
        resolve({ status: res.statusCode, data, text })
      })
    })
    req.on('timeout', () => req.destroy(new Error('request timeout')))
    req.on('error', reject)
    if (payload !== null) req.write(payload)
    req.end()
  })
}

// Requests routed through the Host's own web server (loopback), which the
// settings card uses in DSH and which stays reachable while LAN access is off.
function webRequestJson(pathname, { method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body)
    const req = http.request({
      host: '127.0.0.1',
      port: fakePort,
      path: pathname,
      method,
      agent: false,
      timeout: 30000,
      headers: {
        host: `127.0.0.1:${fakePort}`,
        ...(payload === null ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }),
        cookie: 'owner=ok',
      },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let data = {}
        try { data = JSON.parse(text) } catch {}
        resolve({ status: res.statusCode, data, text })
      })
    })
    req.on('timeout', () => req.destroy(new Error('request timeout')))
    req.on('error', reject)
    if (payload !== null) req.write(payload)
    req.end()
  })
}

let failed = 0
function check(label, ok, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || detail === '' ? '' : `  (${detail})`}`)
}

try {
  await apply(ctx, { configFile })
  const lanUrl = `https://127.0.0.1:${port}/m/`

  console.log('--- LAN-only default ---')
  let res = await requestJson('/m/admin/api/overview')
  check('overview reports public access off', res.status === 200 && res.data.publicAccess === false)
  check('LAN-only mobile URL is the LAN URL', res.data.mobileUrl === lanUrl && res.data.lanUrl === lanUrl, res.data.mobileUrl)
  check('LAN-only overview has no public URL', res.data.publicUrl === null)
  res = await requestJson('/m/admin/api/settings')
  check('settings report public access off', res.status === 200 && res.data.settings?.publicAccess === false)
  check('settings expose the LAN URL', res.data.settings?.lanUrl === lanUrl)
  check('settings expose allowCidrs as a list',
    Array.isArray(res.data.settings?.allowCidrs) && res.data.settings.allowCidrs.length === 1
      && res.data.settings.allowCidrs[0] === '127.0.0.0/8')
  res = await requestJson('/m/admin/api/tunnel')
  check('tunnel does not auto-start while public access is off',
    res.status === 200 && res.data.tunnel?.configured === true && res.data.tunnel?.autoStart === false
      && res.data.tunnel?.running === false && res.data.tunnel?.problem === null, JSON.stringify(res.data.tunnel))
  check('tunnel start is rejected while public access is off',
    (await requestJson('/m/admin/api/tunnel/start', { method: 'POST' })).status === 400)
  check('tunnel settings are rejected while public access is off',
    (await requestJson('/m/admin/api/tunnel', { method: 'PATCH', body: { autoStart: true } })).status === 400)
  check('tunnel stop is still allowed', (await requestJson('/m/admin/api/tunnel/stop', { method: 'POST' })).status === 200)
  check('invalid publicAccess value is rejected',
    (await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { publicAccess: 'yes' } })).status === 400)

  console.log('--- enable public access ---')
  res = await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { publicAccess: true } })
  check('public access toggle persists', res.status === 200 && res.data.settings?.publicAccess === true, res.text.slice(0, 200))
  check('no public URL yet still falls back to LAN URL', res.data.settings?.mobileUrl === lanUrl)
  res = await requestJson('/m/admin/api/tunnel')
  check('enabling starts the configured tunnel supervisor',
    res.data.tunnel?.autoStart === true && res.data.tunnel?.running === false
      && /cloudflared executable not found/.test(String(res.data.tunnel?.problem)), JSON.stringify(res.data.tunnel))

  console.log('--- public URL + switch off retains configuration ---')
  res = await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { publicUrl: 'login.example.test' } })
  check('public URL is normalized and becomes the mobile URL',
    res.status === 200 && res.data.settings?.publicUrl === 'https://login.example.test/' && res.data.settings?.mobileUrl === 'https://login.example.test/', res.text.slice(0, 200))
  res = await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { publicAccess: false } })
  check('turning public access off restores the LAN URL',
    res.status === 200 && res.data.settings?.publicAccess === false && res.data.settings?.mobileUrl === lanUrl, res.text.slice(0, 200))
  res = await requestJson('/m/admin/api/overview')
  check('overview reflects LAN mode after the toggle', res.data.publicAccess === false && res.data.mobileUrl === lanUrl)
  const persisted = JSON.parse(readFileSync(configFile, 'utf8'))
  check('public URL is retained while public access is off',
    persisted.publicAccess === false && persisted.publicUrl === 'https://login.example.test/')
  res = await requestJson('/m/admin/api/tunnel')
  check('turning public access off stops the tunnel supervisor', res.data.tunnel?.running === false)
  check('tunnel start is rejected again',
    (await requestJson('/m/admin/api/tunnel/start', { method: 'POST' })).status === 400)

  console.log('--- unified extraHosts / domains list ---')
  res = await requestJson('/m/admin/api/settings', {
    method: 'PATCH', body: { extraHosts: ['lan-alias.example.test'], domains: [] },
  })
  check('unified host list saves into extraHosts',
    res.status === 200 && res.data.settings?.extraHosts?.includes('lan-alias.example.test')
      && Array.isArray(res.data.settings?.domains) && res.data.settings.domains.length === 0, res.text.slice(0, 200))
  const alias = await requestJson('/m/admin/api/overview', { hostHeader: `lan-alias.example.test:${port}` })
  check('bare extraHosts entry is allowed with the external port', alias.status === 200, String(alias.status))

  console.log('--- allowCidrs list editing ---')
  res = await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { allowCidrs: ['127.0.0.1/32'] } })
  check('allowCidrs list is saved', res.status === 200 && JSON.stringify(res.data.settings?.allowCidrs) === JSON.stringify(['127.0.0.1/32']), res.text.slice(0, 200))
  res = await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { allowCidrs: ['127.0.0.1/32', '10.1.2.3'] } })
  check('single IPv4 entries are accepted', res.status === 200 && res.data.settings?.allowCidrs?.includes('10.1.2.3'), res.text.slice(0, 200))
  res = await requestJson('/m/admin/api/overview')
  check('overview reflects the edited allowCidrs list',
    Array.isArray(res.data.allowCidrs) && res.data.allowCidrs.length === 2 && res.data.allowCidrs.includes('10.1.2.3'))
  check('invalid allowCidrs entry is rejected',
    (await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { allowCidrs: ['not-an-ip'] } })).status === 400)
  check('empty allowCidrs list is rejected',
    (await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { allowCidrs: [] } })).status === 400)
  const persistedCidrs = JSON.parse(readFileSync(configFile, 'utf8')).allowCidrs
  check('allowCidrs list persists in the config file',
    Array.isArray(persistedCidrs) && persistedCidrs.length === 2 && persistedCidrs.includes('10.1.2.3'))
  res = await requestJson('/m/admin/api/settings', { method: 'PATCH', body: { allowCidrs: ['10.9.9.0/24'] } })
  check('allowCidrs change is applied live', res.status === 200)
  const blocked = await requestJson('/m/admin/api/overview')
  check('requests outside allowCidrs are rejected immediately', blocked.status === 403)

  console.log('--- LAN access switch ---')
  res = await webRequestJson('/m/admin/api/settings', { method: 'PATCH', body: { allowCidrs: ['127.0.0.0/8'] } })
  check('allowCidrs reset through the Host web server', res.status === 200, res.text.slice(0, 200))
  res = await requestJson('/m/admin/api/overview')
  check('overview reports LAN access on by default', res.status === 200 && res.data.lanAccess === true && res.data.port === port,
    JSON.stringify({ lanAccess: res.data.lanAccess, port: res.data.port }))
  res = await webRequestJson('/m/admin/api/settings', { method: 'PATCH', body: { lanAccess: false } })
  check('LAN access toggle persists', res.status === 200 && res.data.settings?.lanAccess === false, res.text.slice(0, 200))
  check('LAN access toggle is written to config', JSON.parse(readFileSync(configFile, 'utf8')).lanAccess === false)
  const lanBlocked = await requestJson('/m/admin/api/overview')
  check('LAN requests are rejected while LAN access is off', lanBlocked.status === 403 && /lan access disabled/i.test(lanBlocked.text),
    `${lanBlocked.status} ${lanBlocked.text.slice(0, 120)}`)
  const publicHostReachable = await requestJson('/m/admin/api/overview', { hostHeader: 'login.example.test' })
  check('public host is not blocked by the LAN switch', publicHostReachable.status === 200, `${publicHostReachable.status} ${publicHostReachable.text.slice(0, 120)}`)
  res = await webRequestJson('/m/admin/api/settings', { method: 'PATCH', body: { lanAccess: true } })
  check('LAN access can be re-enabled from the Host web server', res.status === 200 && res.data.settings?.lanAccess === true, res.text.slice(0, 200))
  res = await requestJson('/m/admin/api/overview')
  check('edge works again after re-enabling LAN access', res.status === 200)

  console.log('--- LAN port setting ---')
  res = await webRequestJson('/m/admin/api/settings', { method: 'PATCH', body: { port: 70000 } })
  check('out-of-range port is rejected', res.status === 400)
  const newPort = await freePort()
  check('a different free port was chosen', newPort !== port)
  res = await webRequestJson('/m/admin/api/settings', { method: 'PATCH', body: { port: newPort } })
  check('port update is accepted and reported', res.status === 200 && res.data.settings?.port === newPort, res.text.slice(0, 200))
  check('port is persisted to config', JSON.parse(readFileSync(configFile, 'utf8')).port === newPort)
  const onNewPort = await requestJson('/m/admin/api/overview', { targetPort: newPort })
  check('edge is listening on the new port', onNewPort.status === 200 && onNewPort.data.port === newPort, `${onNewPort.status} ${onNewPort.text.slice(0, 120)}`)
  let oldPortReachable = true
  try { await requestJson('/m/admin/api/overview') } catch { oldPortReachable = false }
  check('old LAN port is closed after the port change', oldPortReachable === false)

  console.log('--- firewall detection ---')
  res = await requestJson('/m/admin/api/lan/firewall?refresh=1', { targetPort: newPort })
  check('firewall diagnostics respond on the new port', res.status === 200 && res.data.port === newPort
    && Array.isArray(res.data.lanAddresses) && Array.isArray(res.data.problems) && Array.isArray(res.data.hints)
    && typeof res.data.listening === 'boolean' && res.data.firewall !== null && typeof res.data.firewall === 'object',
    res.text.slice(0, 200))
  check('firewall diagnostics report the listener is up', res.data.listening === true)
  check('firewall diagnostics include platform and firewall detail',
    typeof res.data.platform === 'string' && typeof res.data.firewall?.detail === 'string')
} finally {
  for (const dispose of disposers.reverse()) {
    try { await dispose() } catch {}
  }
  fakeServer.closeAllConnections?.()
  await new Promise((resolve) => fakeServer.close(resolve))
  await fsp.rm(tmp, { recursive: true, force: true })
}

console.log(failed === 0 ? 'PUBLIC ACCESS TEST DONE: all passed' : `PUBLIC ACCESS TEST DONE: ${failed} failure(s)`)
process.exit(failed === 0 ? 0 : 1)
