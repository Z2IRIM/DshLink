// Single-certificate management test: the origin certificate is edited in
// place (name, SAN list, validity) and regenerated from config settings
// without creating extra certificate entries.
import https from 'node:https'
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createTlsFixture } from './tls-fixture.mjs'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-cert-test-'))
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
await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1',
  port,
  allowCidrs: ['127.0.0.0/8'],
  tls: { pfxFile: testPfx, passphrase: testTls.passphrase },
  extraHosts: ['old.example.test:18788'],
  publicUrl: 'https://login.example.test/',
  domains: ['demo.example.test'],
}))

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

function requestJson(pathname, { method = 'GET', body, cookie = 'owner=ok' } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body)
    const req = https.request({
      host: '127.0.0.1',
      port,
      path: pathname,
      method,
      rejectUnauthorized: false,
      agent: false,
      timeout: 90000,
      headers: {
        host: `127.0.0.1:${port}`,
        ...(payload === null ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }),
        ...(cookie ? { cookie } : {}),
      },
    }, (res) => {
      const chunks = []
      const cert = res.socket.getPeerCertificate()
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let data = {}
        try { data = JSON.parse(text) } catch {}
        resolve({ status: res.statusCode, data, text, cert })
      })
    })
    req.on('timeout', () => req.destroy(new Error('request timeout')))
    req.on('error', reject)
    if (payload !== null) req.write(payload)
    req.end()
  })
}

function peerSan(cert) {
  return String(cert.subjectaltname ?? cert.subjectAltName ?? '')
}

let failed = 0
function check(label, ok, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || detail === '' ? '' : `  (${detail})`}`)
}

const generatedThumbs = new Set()
function rememberCertificate(certificate) {
  if (certificate?.thumbprint && certificate.id !== firstId) generatedThumbs.add(certificate.thumbprint)
  if (certificate?.thumbprint) generatedThumbs.add(certificate.thumbprint)
}
function removeStoreCertificate(thumbprint) {
  if (process.platform !== 'win32' || !/^[0-9A-Fa-f]+$/.test(thumbprint)) return
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `Remove-Item -LiteralPath 'Cert:\\CurrentUser\\My\\${thumbprint}' -Force -ErrorAction SilentlyContinue`],
    { windowsHide: true, timeout: 15000, stdio: 'ignore' })
  } catch {}
}
function storeHas(thumbprint) {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `if (Test-Path -LiteralPath 'Cert:\\CurrentUser\\My\\${thumbprint}') { 'yes' } else { 'no' }`],
    { windowsHide: true, timeout: 15000, encoding: 'utf8' })
    return out.trim() === 'yes'
  } catch {
    return false
  }
}

let firstId = null
try {
  await apply(ctx, { configFile })

  console.log('--- initial certificate ---')
  let res = await requestJson('/m/admin/api/certificate')
  check('GET /certificate returns 200', res.status === 200, res.text.slice(0, 200))
  const initial = res.data.certificate
  firstId = initial?.id
  const initialFingerprint = initial?.fingerprint256
  check('existing server certificate is registered', Boolean(firstId) && initial?.available === true && initial?.name)
  const supported = res.data.supported === true
  console.log('generation supported:', supported)
  const noAuth = await requestJson('/m/admin/api/certificate', { cookie: '' })
  check('owner cookie required for certificate API', noAuth.status === 401)

  console.log('--- edit name ---')
  res = await requestJson('/m/admin/api/certificate', { method: 'PATCH', body: { name: '主证书' } })
  check('rename succeeds without reissue',
    res.status === 200 && res.data.reissued === false && res.data.certificate?.name === '主证书', res.text.slice(0, 300))
  check('rename keeps the same certificate id and fingerprint',
    res.data.certificate?.id === firstId && res.data.certificate?.fingerprint256 === initialFingerprint)
  check('rename persists in certificates.json',
    JSON.parse(readFileSync(path.join(tmp, 'lan-remote', 'certificates.json'), 'utf8')).certificates[0].name === '主证书')

  console.log('--- validation ---')
  check('empty name rejected', (await requestJson('/m/admin/api/certificate', { method: 'PATCH', body: { name: '' } })).status === 400)
  check('bad SAN rejected', (await requestJson('/m/admin/api/certificate', { method: 'PATCH', body: { domains: ['bad host!'] } })).status === 400)
  check('bad validity rejected', (await requestJson('/m/admin/api/certificate', { method: 'PATCH', body: { validityDays: 0 } })).status === 400)
  check('removed multi-certificate endpoints return 404',
    (await requestJson('/m/admin/api/certificates')).status === 404)
  check('DELETE is not exposed for the single certificate',
    (await requestJson('/m/admin/api/certificate', { method: 'DELETE' })).status === 405)

  if (supported) {
    console.log('--- regenerate from config settings (POST /certificate) ---')
    res = await requestJson('/m/admin/api/certificate', { method: 'POST', body: {} })
    check('POST /certificate reissues the same entry',
      res.status === 200 && res.data.certificate?.id === firstId && res.data.certificate?.name === '主证书', res.text.slice(0, 300))
    if (res.status !== 200) throw new Error(`certificate generation failed: ${res.text.slice(0, 600)}`)
    let current = res.data.certificate
    rememberCertificate(current)
    check('reissue replaces the stored certificate', current.thumbprint !== initial?.thumbprint)
    const expectedSan = ['127.0.0.1', 'login.example.test', 'old.example.test', 'demo.example.test']
    check('SAN matches config settings',
      expectedSan.every((entry) => current.domains?.includes(entry)), JSON.stringify(current.domains))
    let peer = await requestJson('/m/admin/api/certificate')
    check('TLS listener serves the regenerated certificate', peerSan(peer.cert).includes('login.example.test'), peerSan(peer.cert))

    console.log('--- edit SAN list / validity (reissue in place) ---')
    const previousThumbprint = current.thumbprint
    res = await requestJson('/m/admin/api/certificate', {
      method: 'PATCH',
      body: { domains: ['alt.example.test', '10.9.8.7'], validityDays: 200 },
    })
    check('edit reissues the same entry',
      res.status === 200 && res.data.reissued === true && res.data.certificate?.id === firstId, res.text.slice(0, 300))
    current = res.data.certificate
    rememberCertificate(current)
    check('edited SAN list applied',
      current.domains?.length === 2 && current.domains.includes('alt.example.test') && current.domains.includes('10.9.8.7'),
      JSON.stringify(current.domains))
    check('edited validity days stored', current.validityDays === 200)
    const editedDays = (Date.parse(current.validTo) - Date.now()) / 86400000
    check('edited validity reflected in certificate', editedDays > 198 && editedDays < 202, String(editedDays))
    peer = await requestJson('/m/admin/api/certificate')
    check('TLS listener serves the edited certificate', peerSan(peer.cert).includes('alt.example.test'), peerSan(peer.cert))
    check('previous leaf removed from the Windows certificate store',
      process.platform !== 'win32' || !storeHas(previousThumbprint))

    console.log('--- regenerate again keeps name/validity and single entry ---')
    res = await requestJson('/m/admin/api/certificate', { method: 'POST', body: {} })
    check('second regenerate still uses the same entry', res.status === 200 && res.data.certificate?.id === firstId)
    current = res.data.certificate
    rememberCertificate(current)
    check('name and edited validity survive config regeneration',
      current.name === '主证书' && current.validityDays === 200, JSON.stringify({ name: current.name, validityDays: current.validityDays }))
    check('config regeneration restores config SAN list',
      expectedSan.every((entry) => current.domains?.includes(entry)), JSON.stringify(current.domains))
    const registry = JSON.parse(readFileSync(path.join(tmp, 'lan-remote', 'certificates.json'), 'utf8'))
    check('registry keeps exactly one certificate', registry.certificates.length === 1 && registry.activeId === firstId)
    check('active files stay at configured paths',
      readFileSync(testPfx).length > 0 && readFileSync(path.join(tmp, 'server.cer')).length > 0)
  } else {
    console.log('SKIP generation/edit checks (local root CA / Windows PowerShell not available)')
  }
} finally {
  for (const dispose of disposers.reverse()) {
    try { await dispose() } catch {}
  }
  for (const thumbprint of generatedThumbs) removeStoreCertificate(thumbprint)
  fakeServer.closeAllConnections?.()
  await new Promise((resolve) => fakeServer.close(resolve))
  await fsp.rm(tmp, { recursive: true, force: true })
}

console.log(failed === 0 ? 'CERTIFICATES TEST DONE: all passed' : `CERTIFICATES TEST DONE: ${failed} failure(s)`)
process.exit(failed === 0 ? 0 : 1)
