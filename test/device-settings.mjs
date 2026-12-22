// Device access settings test: real login / auth / honeypot hostnames are
// editable live from the settings card, the honeypot switch is persisted and
// turning the honeypot off rejects unverified requests instead of serving the decoy.
import https from 'node:https'
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { readFileSync } from 'node:fs'
import { createTlsFixture } from './tls-fixture.mjs'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-device-test-'))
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
  publicAccess: true,
  publicUrl: 'https://app.example.test/',
  deviceAccess: {
    enabled: true,
    appHost: 'app.example.test',
    authHost: 'auth.example.test',
    honeypotHost: 'honeypot.example.test',
    zoneId: 'a'.repeat(32),
    apiTokenFile: path.join(tmp, 'cf_api_token.txt'),
    certValidityDays: 3650,
    honeypotPrompt: '',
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

function request(pathname, { method = 'GET', body, hostHeader, cookie = 'owner=ok' } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body)
    const req = https.request({
      host: '127.0.0.1',
      port,
      path: pathname,
      method,
      rejectUnauthorized: false,
      agent: false,
      timeout: 30000,
      headers: {
        host: hostHeader ?? `127.0.0.1:${port}`,
        ...(payload === null ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }),
        ...(cookie ? { cookie } : {}),
      },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let data = {}
        try { data = JSON.parse(text) } catch {}
        resolve({ status: res.statusCode, data, text, type: res.headers['content-type'] ?? '' })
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
function patchSettings(body) {
  return request('/m/admin/api/settings', { method: 'PATCH', body })
}
function persistedAccess() {
  return JSON.parse(readFileSync(configFile, 'utf8')).deviceAccess
}

try {
  await apply(ctx, { configFile })

  console.log('--- initial device access view ---')
  let res = await request('/m/admin/api/settings')
  let access = res.data.settings?.deviceAccess
  check('settings expose editable device hosts',
    res.status === 200 && access?.enabled === true
      && access?.appHost === 'app.example.test' && access?.authHost === 'auth.example.test'
      && access?.honeypotHost === 'honeypot.example.test', JSON.stringify(access))
  check('honeypot defaults to enabled', access?.honeypotEnabled === true)
  res = await request('/m/admin/api/overview')
  check('overview exposes honeypot switch and hosts',
    res.data.deviceAccess?.honeypotEnabled === true && res.data.deviceAccess?.appHost === 'app.example.test')

  console.log('--- default decoy behavior ---')
  res = await request('/m/', { hostHeader: 'app.example.test', cookie: '' })
  check('unverified real login host gets the decoy page', res.status === 200 && res.type.includes('text/html'), `${res.status} ${res.type}`)
  res = await request('/m/', { hostHeader: 'honeypot.example.test', cookie: '' })
  check('honeypot host serves the decoy page', res.status === 200 && res.type.includes('text/html'), `${res.status} ${res.type}`)

  console.log('--- edit public login domains ---')
  res = await patchSettings({
    publicUrl: 'https://app.example.test/',
    deviceAccess: { appHost: 'app2.example.test', authHost: 'auth2.example.test', honeypotHost: 'honeypot2.example.test' },
  })
  check('real login domain must match publicUrl host', res.status === 400, `${res.status} ${res.text.slice(0, 200)}`)
  res = await patchSettings({
    publicUrl: 'https://app2.example.test/',
    deviceAccess: { appHost: 'app2.example.test', authHost: 'auth2.example.test', honeypotHost: 'honeypot2.example.test' },
  })
  check('hosts are editable from settings', res.status === 200 && res.data.settings?.deviceAccess?.appHost === 'app2.example.test', res.text.slice(0, 250))
  access = res.data.settings?.deviceAccess
  check('all three hosts are updated live',
    access?.authHost === 'auth2.example.test' && access?.honeypotHost === 'honeypot2.example.test', JSON.stringify(access))
  check('host edits persist to the config file',
    persistedAccess().appHost === 'app2.example.test' && persistedAccess().authHost === 'auth2.example.test'
      && persistedAccess().honeypotHost === 'honeypot2.example.test', JSON.stringify(persistedAccess()))
  res = await request('/m/', { hostHeader: 'app.example.test', cookie: '' })
  check('old host is rejected after the edit', res.status === 403, String(res.status))
  res = await request('/m/', { hostHeader: 'app2.example.test', cookie: '' })
  check('new real login host serves the decoy', res.status === 200, String(res.status))
  res = await request('/m/admin/api/authorize/start', { method: 'POST', body: {} })
  check('authorization QR/URL uses the edited auth host',
    res.status === 200 && String(res.data.authorization?.authUrl ?? '').startsWith('https://auth2.example.test/'), res.text.slice(0, 200))

  console.log('--- honeypot switch ---')
  res = await patchSettings({ deviceAccess: { honeypotEnabled: false } })
  check('honeypot switch can be turned off',
    res.status === 200 && res.data.settings?.deviceAccess?.honeypotEnabled === false, res.text.slice(0, 200))
  res = await request('/m/', { hostHeader: 'app2.example.test', cookie: '' })
  check('honeypot off rejects unverified app host with 403', res.status === 403, `${res.status} ${res.text.slice(0, 80)}`)
  res = await request('/m/', { hostHeader: 'honeypot2.example.test', cookie: '' })
  check('honeypot off stops serving the honeypot host', res.status === 403, String(res.status))
  res = await request('/m/api/auth/me', { hostHeader: 'app2.example.test', cookie: '' })
  check('honeypot off rejects API requests', res.status === 403, String(res.status))
  res = await request('/m/admin/api/overview')
  check('overview reflects honeypot off', res.data.deviceAccess?.honeypotEnabled === false)
  res = await patchSettings({ deviceAccess: { honeypotEnabled: true } })
  check('honeypot switch can be turned back on',
    res.status === 200 && res.data.settings?.deviceAccess?.honeypotEnabled === true, res.text.slice(0, 200))
  res = await request('/m/', { hostHeader: 'app2.example.test', cookie: '' })
  check('decoy returns after re-enabling', res.status === 200, String(res.status))
  res = await request('/m/', { hostHeader: 'honeypot2.example.test', cookie: '' })
  check('honeypot host serves decoy after re-enabling', res.status === 200, String(res.status))

  console.log('--- validation ---')
  res = await patchSettings({ deviceAccess: { honeypotHost: 'app2.example.test' } })
  check('honeypot host must differ from app host', res.status === 400, String(res.status))
  res = await patchSettings({ deviceAccess: { honeypotEnabled: 'yes' } })
  check('honeypotEnabled must be a boolean', res.status === 400, String(res.status))
  res = await patchSettings({ deviceAccess: { zoneId: 'b'.repeat(32) } })
  check('zone/token fields are not editable', res.status === 400, String(res.status))
  res = await patchSettings({ deviceAccess: { honeypotHost: '' } })
  check('honeypot host is required while enabled', res.status === 400, String(res.status))
  res = await patchSettings({ deviceAccess: { honeypotEnabled: false, honeypotHost: '' } })
  check('honeypot host can be cleared while disabled',
    res.status === 200 && res.data.settings?.deviceAccess?.honeypotHost === '', res.text.slice(0, 200))
  res = await patchSettings({ deviceAccess: { honeypotEnabled: true } })
  check('re-enabling without a honeypot host is rejected', res.status === 400, String(res.status))
  res = await patchSettings({ deviceAccess: { honeypotEnabled: true, honeypotHost: 'honeypot2.example.test' } })
  check('host and switch save together', res.status === 200 && res.data.settings?.deviceAccess?.honeypotEnabled === true, res.text.slice(0, 200))
  res = await request('/m/', { hostHeader: 'app2.example.test', cookie: '' })
  check('real login host serves decoy again', res.status === 200, String(res.status))
  check('final config keeps honeypot enabled with its host',
    persistedAccess().honeypotEnabled === true && persistedAccess().honeypotHost === 'honeypot2.example.test'
      && persistedAccess().appHost === 'app2.example.test', JSON.stringify(persistedAccess()))
} finally {
  for (const dispose of disposers.reverse()) {
    try { await dispose() } catch {}
  }
  fakeServer.closeAllConnections?.()
  await new Promise((resolve) => fakeServer.close(resolve))
  await fsp.rm(tmp, { recursive: true, force: true })
}

console.log(failed === 0 ? 'DEVICE SETTINGS TEST DONE: all passed' : `DEVICE SETTINGS TEST DONE: ${failed} failure(s)`)
process.exit(failed === 0 ? 0 : 1)
