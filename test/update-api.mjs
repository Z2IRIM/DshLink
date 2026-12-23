// Host API integration test for one-click plugin updates. A fake GitHub server
// publishes v1.1.0 against a temporary plugin copy; the owner endpoints must
// check it, install it, and update the on-disk manifest.
import https from 'node:https'
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { createTlsFixture } from './tls-fixture.mjs'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'dshlink-update-api-test-'))
process.env.DSH_HOME = tmp

function tarHeader(name, size) {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100, 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write('0000000\0', 108, 8, 'ascii')
  header.write('0000000\0', 116, 8, 'ascii')
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  header.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136, 12, 'ascii')
  header.fill(0x20, 148, 156)
  header.write('0', 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return header
}

function makeTarGz(files) {
  const chunks = []
  for (const [relative, content] of Object.entries(files)) {
    const bytes = Buffer.from(content)
    chunks.push(tarHeader(`DshLink-api/${relative}`, bytes.length))
    chunks.push(bytes)
    const padding = (512 - (bytes.length % 512)) % 512
    if (padding > 0) chunks.push(Buffer.alloc(padding))
  }
  chunks.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(chunks))
}

async function startGitHub() {
  const routes = new Map()
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const route = routes.get(url.pathname)
    if (route === undefined) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end('{"message":"not found"}')
      return
    }
    if (Buffer.isBuffer(route)) {
      res.writeHead(200, { 'content-type': 'application/gzip', 'content-length': route.length })
      res.end(route)
      return
    }
    const body = Buffer.from(JSON.stringify(route))
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': body.length })
    res.end(body)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    routes,
    base: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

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

const pluginRoot = path.join(tmp, 'plugin-root')
const baseManifest = {
  name: 'dshlink',
  version: '1.0.2',
  repository: { type: 'git', url: 'git+https://github.com/Z2IRIM/DshLink.git' },
  type: 'module',
  exports: { '.': './index.js', './client': './client.js' },
  files: ['index.js', 'client.js', 'cordis.patch.yml', 'updater.js', 'archive-preview.js', 'docs'],
  dsh: { bundle: { patch: './cordis.patch.yml' } },
}
await fsp.mkdir(path.join(pluginRoot, 'docs'), { recursive: true })
await fsp.writeFile(path.join(pluginRoot, 'package.json'), JSON.stringify(baseManifest, null, 2))
await fsp.writeFile(path.join(pluginRoot, 'index.js'), "export const version = '1.0.2'\n")
await fsp.writeFile(path.join(pluginRoot, 'client.js'), '// old client\n')
await fsp.writeFile(path.join(pluginRoot, 'cordis.patch.yml'), '- insert: []\n')
await fsp.writeFile(path.join(pluginRoot, 'updater.js'), '// old updater\n')
await fsp.writeFile(path.join(pluginRoot, 'archive-preview.js'), '// old archive preview\n')

const nextManifest = { ...baseManifest, version: '1.1.0' }
const archive = makeTarGz({
  'package.json': JSON.stringify(nextManifest, null, 2),
  'index.js': "export const version = '1.1.0'\n",
  'client.js': '// new client\n',
  'cordis.patch.yml': '- insert: []\n',
  'updater.js': '// new updater\n',
  'archive-preview.js': '// new archive preview\n',
  'README.md': '# updated readme\n',
  'docs/whats-new.md': '# new in 1.1.0\n',
  'test/not-installed.js': 'no\n',
})

const github = await startGitHub()
github.routes.set('/api/repos/Z2IRIM/DshLink', { default_branch: 'main' })
github.routes.set('/api/repos/Z2IRIM/DshLink/releases', [{
  tag_name: 'v1.1.0', draft: false, prerelease: false,
  html_url: 'https://github.com/Z2IRIM/DshLink/releases/tag/v1.1.0',
  published_at: '2026-12-22T20:00:00Z', body: 'API update notes',
}])
github.routes.set('/api/repos/Z2IRIM/DshLink/tags', [{ name: 'v1.1.0' }])
github.routes.set('/raw/Z2IRIM/DshLink/main/package.json', nextManifest)
github.routes.set('/download/Z2IRIM/DshLink/tar.gz/refs/tags/v1.1.0', archive)

process.env.DSHLINK_UPDATE_ROOT = pluginRoot
process.env.DSHLINK_UPDATE_API_BASE = `${github.base}/api`
process.env.DSHLINK_UPDATE_RAW_BASE = `${github.base}/raw`
process.env.DSHLINK_UPDATE_DOWNLOAD_BASE = `${github.base}/download`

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
  tools: {},
  systemPrompt: {},
}

const { apply } = await import('../index.js')
await apply(ctx, { configFile })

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
      timeout: 30000,
      headers: {
        host: `127.0.0.1:${port}`,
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && detail ? ` — ${detail}` : ''}`)
}

try {
  const overview = await requestJson('/m/admin/api/overview')
  check('overview exposes current plugin version', overview.status === 200 && overview.data.version === '1.0.2', JSON.stringify(overview.data))

  const denied = await requestJson('/m/admin/api/update/check', { cookie: '' })
  check('update check requires owner while LAN access allows it', denied.status === 401, String(denied.status))

  const checked = await requestJson('/m/admin/api/update/check?force=1')
  check('update check finds newer release', checked.status === 200 && checked.data.latestVersion === '1.1.0'
    && checked.data.available === true && checked.data.source === 'release', JSON.stringify(checked.data))

  const applied = await requestJson('/m/admin/api/update/apply', { method: 'POST', body: { version: '1.1.0' } })
  check('one-click update installs release', applied.status === 200 && applied.data.updated === true
    && applied.data.toVersion === '1.1.0' && applied.data.restartRequired === true, JSON.stringify(applied.data))

  const manifest = JSON.parse(await fsp.readFile(path.join(pluginRoot, 'package.json'), 'utf8'))
  check('on-disk manifest is updated', manifest.version === '1.1.0', manifest.version)
  check('updated entry file was written', (await fsp.readFile(path.join(pluginRoot, 'index.js'), 'utf8')).includes('1.1.0'))
  check('new managed file was installed', (await fsp.readFile(path.join(pluginRoot, 'docs/whats-new.md'), 'utf8')).includes('1.1.0'))

  const after = await requestJson('/m/admin/api/update/check?force=1')
  check('post-update check reports current version', after.status === 200 && after.data.currentVersion === '1.1.0'
    && after.data.available === false, JSON.stringify(after.data))
} finally {
  for (const dispose of disposers.reverse()) {
    try { dispose() } catch {}
  }
  await github.close()
  await new Promise((resolve) => fakeServer.close(resolve))
}

console.log(failed === 0 ? 'UPDATE API TEST PASSED' : `UPDATE API TEST FAILED (${failed})`)
process.exit(failed === 0 ? 0 : 1)
