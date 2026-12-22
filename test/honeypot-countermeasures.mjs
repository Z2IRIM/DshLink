// Honeypot countermeasure modes: configurable prompt threshold, per-IP
// failure-count bandwidth throttling (hours + kbps), per-IP blocking and
// "none", plus settings validation and persistence.
import https from 'node:https'
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { createHash } from 'node:crypto'
import { createTlsFixture } from './tls-fixture.mjs'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-honeypot-modes-test-'))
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
const INITIAL_PROMPT = 'DEFAULT_COUNTER_PROMPT_4f7a'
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
    honeypotCountermeasure: 'prompt',
    honeypotPrompt: INITIAL_PROMPT,
    honeypotPromptAttempts: 10,
    // Legacy seconds-based values must still load and normalize to hours.
    honeypotRateLimit: { maxAttempts: 2, windowSeconds: 7200, durationSeconds: 5400 },
    honeypotBlock: { durationSeconds: 1 },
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
  tools: {
    register() { return () => {} },
    guard() { return () => {} },
  },
  systemPrompt: { section() { return () => {} } },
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

function request(pathname, { method = 'GET', body, hostHeader, cookie = 'owner=ok', headers = {} } = {}) {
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
        ...headers,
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
        resolve({ status: res.statusCode, data, text, type: res.headers['content-type'] ?? '', headers: res.headers })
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
function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}
const VISITOR_IP = '203.0.113.77'
function login(username, password, headers = {}) {
  return request('/m/api/auth/login', {
    method: 'POST',
    hostHeader: 'honeypot.example.test',
    cookie: '',
    body: { username, password },
    headers: { 'cf-connecting-ip': VISITOR_IP, ...headers },
  })
}
function visitorPage() {
  return request('/', {
    hostHeader: 'honeypot.example.test',
    cookie: '',
    headers: { 'cf-connecting-ip': VISITOR_IP },
  })
}
function patchSettings(body) {
  return request('/m/admin/api/settings', { method: 'PATCH', body })
}
function getLogs() {
  return request('/m/admin/api/honeypot/logs?limit=1000')
}
const realDateNow = Date.now
async function withClockShift(ms, fn) {
  Date.now = () => realDateNow() + ms
  try {
    return await fn()
  } finally {
    Date.now = realDateNow
  }
}

try {
  await apply(ctx, { configFile })

  console.log('--- defaults, legacy normalization and validation ---')
  let res = await request('/m/admin/api/settings')
  const s = res.data.settings ?? {}
  check('settings normalize legacy seconds-based rate-limit fields to hours',
    res.status === 200 && s.honeypotCountermeasure === 'prompt' && s.honeypotPromptAttempts === 10
      && s.honeypotPrompt === INITIAL_PROMPT
      && s.honeypotPromptWindowHours === 24 && s.honeypotPromptAfter === 'none'
      && s.honeypotRateLimit?.maxAttempts === 2 && s.honeypotRateLimit?.windowHours === 2
      && s.honeypotRateLimit?.durationHours === 2 && s.honeypotRateLimit?.kbps === 64
      && s.honeypotBlock?.maxAttempts === 5 && s.honeypotBlock?.windowHours === 1
      && s.honeypotBlock?.durationSeconds === 1,
    JSON.stringify({ c: s.honeypotCountermeasure, p: s.honeypotPromptAttempts, r: s.honeypotRateLimit, b: s.honeypotBlock }))

  const invalidUpdates = [
    ['unknown countermeasure', { honeypotCountermeasure: 'bogus' }],
    ['zero prompt threshold', { honeypotPromptAttempts: 0 }],
    ['fractional prompt threshold', { honeypotPromptAttempts: 1.5 }],
    ['zero prompt window', { honeypotPromptWindowHours: 0 }],
    ['fractional prompt window', { honeypotPromptWindowHours: 1.5 }],
    ['oversized prompt window', { honeypotPromptWindowHours: 8761 }],
    ['invalid prompt after behavior', { honeypotPromptAfter: 'bogus' }],
    ['non-string prompt after behavior', { honeypotPromptAfter: 1 }],
    ['zero rate failure limit', { honeypotRateLimit: { maxAttempts: 0 } }],
    ['unsupported rate-limit field', { honeypotRateLimit: { unknown: 1 } }],
    ['oversized rate window', { honeypotRateLimit: { windowHours: 8761 } }],
    ['rate duration between max and sentinel', { honeypotRateLimit: { durationHours: 9000 } }],
    ['zero kbps limit', { honeypotRateLimit: { kbps: 0 } }],
    ['fractional kbps limit', { honeypotRateLimit: { kbps: 1.5 } }],
    ['oversized block duration', { honeypotBlock: { durationSeconds: 604801 } }],
    ['zero block failure count', { honeypotBlock: { maxAttempts: 0 } }],
    ['fractional block failure count', { honeypotBlock: { maxAttempts: 1.5 } }],
    ['oversized block window', { honeypotBlock: { windowHours: 8761 } }],
    ['unsupported block field', { honeypotBlock: { unknown: 1 } }],
    ['non-object block settings', { honeypotBlock: 3 }],
    ['non-object rate-limit settings', { honeypotRateLimit: 3 }],
  ]
  for (const [label, body] of invalidUpdates) {
    res = await patchSettings(body)
    check(`settings reject ${label}`, res.status === 400, `${res.status} ${res.text.slice(0, 140)}`)
  }

  console.log('--- prompt countermeasure uses the configured threshold ---')
  const customPrompt = 'CUSTOM_COUNTER_PROMPT_b81d'
  res = await patchSettings({ honeypotCountermeasure: 'prompt', honeypotPrompt: customPrompt, honeypotPromptAttempts: 3 })
  check('prompt settings are accepted and returned',
    res.status === 200 && res.data.settings?.honeypotCountermeasure === 'prompt'
      && res.data.settings?.honeypotPromptAttempts === 3 && res.data.settings?.honeypotPrompt === customPrompt,
    res.text.slice(0, 200))
  const promptNames = ['prompt-1', 'prompt-2', 'prompt-3']
  const promptResults = []
  for (const name of promptNames) promptResults.push(await login(name, 'pw'))
  check('first two attempts return the generic failure',
    promptResults[0].status === 401 && promptResults[0].data.error === '用户名或密码错误'
      && promptResults[1].status === 401 && promptResults[1].data.error === '用户名或密码错误',
    promptResults.slice(0, 2).map((r) => `${r.status}:${r.data.error}`).join(' | '))
  check('third attempt returns the configured counter prompt',
    promptResults[2].status === 401 && promptResults[2].data.error === customPrompt,
    `${promptResults[2].status} ${promptResults[2].text.slice(0, 140)}`)

  res = await getLogs()
  const promptEntry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('prompt-3'))
  check('prompt injection is logged with its countermeasure and hash only',
    promptEntry?.injected === true && promptEntry?.countermeasure === 'prompt'
      && /^[0-9a-f]{16}$/.test(promptEntry?.promptHash ?? '')
      && !res.text.includes(customPrompt),
    JSON.stringify(promptEntry?.countermeasure))

  console.log('--- prompt countermeasure honors its N-hour window ---')
  res = await patchSettings({
    honeypotCountermeasure: 'prompt',
    honeypotPrompt: customPrompt,
    honeypotPromptAttempts: 2,
    honeypotPromptWindowHours: 1,
    honeypotPromptAfter: 'none',
  })
  check('prompt window settings are accepted',
    res.status === 200 && res.data.settings?.honeypotPromptWindowHours === 1
      && res.data.settings?.honeypotPromptAfter === 'none',
    res.text.slice(0, 200))
  const promptWin1 = await login('prompt-win-1', 'pw')
  const promptWin2 = await withClockShift(3600 * 1000 + 1000, () => login('prompt-win-2', 'pw'))
  check('prompt threshold resets after the N-hour window elapses',
    promptWin1.status === 401 && promptWin1.data.error === '用户名或密码错误'
      && promptWin2.status === 401 && promptWin2.data.error === '用户名或密码错误',
    `${promptWin1.status}:${promptWin1.data.error} | ${promptWin2.status}:${promptWin2.data.error}`)
  const promptWin3 = await login('prompt-win-3', 'pw')
  check('a second failure inside the restarted window returns the prompt',
    promptWin3.status === 401 && promptWin3.data.error === customPrompt,
    `${promptWin3.status}:${promptWin3.data.error}`)

  console.log('--- prompt countermeasure with rate-limit IP after send ---')
  res = await patchSettings({
    honeypotCountermeasure: 'prompt',
    honeypotPrompt: customPrompt,
    honeypotPromptAttempts: 2,
    honeypotPromptWindowHours: 1,
    honeypotPromptAfter: 'rateLimit',
    honeypotRateLimit: { maxAttempts: 1, windowHours: 1, durationHours: 1, kbps: 64 },
  })
  check('prompt after-send rate-limit settings are accepted',
    res.status === 200 && res.data.settings?.honeypotPromptAfter === 'rateLimit'
      && res.data.settings?.honeypotRateLimit?.maxAttempts === 1,
    res.text.slice(0, 200))
  const afterRate1 = await login('after-rate-1', 'pw')
  const afterRatePage1Start = Date.now()
  const afterRatePage1 = await visitorPage()
  const afterRatePage1Ms = Date.now() - afterRatePage1Start
  check('rate limit is not enforced before the prompt is sent',
    afterRate1.status === 401 && afterRate1.data.error === '用户名或密码错误'
      && afterRatePage1.status === 200 && afterRatePage1Ms < 1000,
    `${afterRate1.status}:${afterRate1.data.error} page=${afterRatePage1.status} in ${afterRatePage1Ms}ms`)
  const afterRate2 = await login('after-rate-2', 'pw')
  check('the prompt is sent and the rate limit engages on the same attempt',
    afterRate2.status === 401 && afterRate2.data.error === customPrompt,
    `${afterRate2.status}:${afterRate2.data.error}`)
  res = await getLogs()
  const afterRateEntry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('after-rate-2'))
  check('prompt after-send rate limit is logged with kbps and expiry',
    afterRateEntry?.injected === true && afterRateEntry?.countermeasure === 'rateLimit'
      && afterRateEntry?.kbps === 64 && /^\d{4}-\d{2}-\d{2}T/.test(afterRateEntry?.until ?? ''),
    JSON.stringify({ i: afterRateEntry?.injected, c: afterRateEntry?.countermeasure, k: afterRateEntry?.kbps, u: afterRateEntry?.until }))
  res = await request('/m/admin/api/honeypot/blacklist')
  check('prompt after-send rate limit appears in the blacklist',
    res.data.entries?.some((entry) => entry.ip === VISITOR_IP && entry.type === 'rateLimit' && entry.kbps === 64),
    JSON.stringify(res.data.entries))
  const afterRatePage2Start = Date.now()
  const afterRatePage2 = await visitorPage()
  const afterRatePage2Ms = Date.now() - afterRatePage2Start
  check('honeypot responses are throttled after the prompt-triggered rate limit',
    afterRatePage2.status === 200 && afterRatePage2.text.includes('<!doctype html>')
      && afterRatePage2Ms >= 1500 && afterRatePage2Ms < 10000,
    `${afterRatePage2.status} ${afterRatePage2.text.length} chars in ${afterRatePage2Ms}ms`)
  await withClockShift(3600 * 1000 + 1000, visitorPage)

  console.log('--- prompt countermeasure with block IP after send ---')
  res = await patchSettings({
    honeypotCountermeasure: 'prompt',
    honeypotPrompt: customPrompt,
    honeypotPromptAttempts: 2,
    honeypotPromptWindowHours: 1,
    honeypotPromptAfter: 'block',
    honeypotBlock: { maxAttempts: 1, windowHours: 1, durationSeconds: 5 },
  })
  check('prompt after-send block settings are accepted',
    res.status === 200 && res.data.settings?.honeypotPromptAfter === 'block'
      && res.data.settings?.honeypotBlock?.maxAttempts === 1
      && res.data.settings?.honeypotBlock?.durationSeconds === 5,
    res.text.slice(0, 200))
  const afterBlock1 = await login('after-block-1', 'pw')
  const afterBlockPage1 = await visitorPage()
  check('block is not enforced before the prompt is sent',
    afterBlock1.status === 401 && afterBlock1.data.error === '用户名或密码错误' && afterBlockPage1.status === 200,
    `${afterBlock1.status}:${afterBlock1.data.error} page=${afterBlockPage1.status}`)
  const afterBlock2 = await login('after-block-2', 'pw')
  check('the prompt is sent and the block engages on the same attempt',
    afterBlock2.status === 401 && afterBlock2.data.error === customPrompt,
    `${afterBlock2.status}:${afterBlock2.data.error}`)
  res = await getLogs()
  const afterBlockEntry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('after-block-2'))
  check('prompt after-send block is logged with expiry',
    afterBlockEntry?.injected === true && afterBlockEntry?.countermeasure === 'block'
      && /^\d{4}-\d{2}-\d{2}T/.test(afterBlockEntry?.until ?? ''),
    JSON.stringify({ i: afterBlockEntry?.injected, c: afterBlockEntry?.countermeasure, u: afterBlockEntry?.until }))
  const afterBlockPage2 = await visitorPage()
  check('blocked IP gets HTTP 403 on the honeypot page after the prompt-triggered block',
    afterBlockPage2.status === 403 && afterBlockPage2.text === 'forbidden',
    `${afterBlockPage2.status} ${afterBlockPage2.text.slice(0, 60)}`)
  const afterBlockLogin2 = await login('after-block-3', 'pw')
  check('blocked IP gets HTTP 403 on login too after the prompt-triggered block',
    afterBlockLogin2.status === 403, String(afterBlockLogin2.status))
  res = await request('/m/admin/api/honeypot/blacklist')
  check('prompt after-send block appears in the blacklist',
    res.data.entries?.some((entry) => entry.ip === VISITOR_IP && entry.type === 'block'),
    JSON.stringify(res.data.entries))
  const afterBlockExpired = await withClockShift(6000, visitorPage)
  check('prompt-triggered block expires after the configured duration',
    afterBlockExpired.status === 200 && afterBlockExpired.type.includes('text/html'),
    `${afterBlockExpired.status} ${afterBlockExpired.type}`)

  console.log('--- rate-limit IP (N hours, M failures, L hours, K kbps) ---')
  res = await patchSettings({
    honeypotCountermeasure: 'rateLimit',
    honeypotRateLimit: { maxAttempts: 2, windowHours: 1, durationHours: 1, kbps: 64 },
  })
  check('rate-limit settings are accepted',
    res.status === 200 && res.data.settings?.honeypotCountermeasure === 'rateLimit'
      && res.data.settings?.honeypotRateLimit?.maxAttempts === 2
      && res.data.settings?.honeypotRateLimit?.windowHours === 1
      && res.data.settings?.honeypotRateLimit?.durationHours === 1
      && res.data.settings?.honeypotRateLimit?.kbps === 64,
    res.text.slice(0, 200))
  const rate1 = await login('rate-1', 'pw')
  const rate2 = await login('rate-2', 'pw')
  check('failures within the limit get the generic failure',
    rate1.status === 401 && rate2.status === 401,
    `${rate1.status} ${rate2.status}`)
  const baselineStart = Date.now()
  const baselinePage = await visitorPage()
  const baselineMs = Date.now() - baselineStart
  check('honeypot page loads at normal speed before the limit',
    baselinePage.status === 200 && baselinePage.text.includes('<!doctype html>') && baselineMs < 1000,
    `${baselinePage.status} in ${baselineMs}ms`)
  const rate3 = await login('rate-3', 'pw')
  check('failure over the limit is still answered generically (throttled, not blocked)',
    rate3.status === 401 && rate3.data.error === '用户名或密码错误',
    `${rate3.status} ${rate3.text.slice(0, 120)}`)
  res = await getLogs()
  const rateEntry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('rate-3'))
  check('throttle trigger is logged with expiry and kbps',
    rateEntry?.countermeasure === 'rateLimit' && rateEntry?.injected === false
      && /^\d{4}-\d{2}-\d{2}T/.test(rateEntry?.until ?? '') && rateEntry?.kbps === 64,
    JSON.stringify({ c: rateEntry?.countermeasure, u: rateEntry?.until, k: rateEntry?.kbps }))
  const throttleStart = Date.now()
  const throttledPage = await visitorPage()
  const throttleMs = Date.now() - throttleStart
  check('subsequent honeypot page response is paced at K kbps',
    throttledPage.status === 200 && throttledPage.text.includes('<!doctype html>')
      && throttleMs >= 1500 && throttleMs < 10000,
    `${throttledPage.status} ${throttledPage.text.length} chars in ${throttleMs}ms`)
  const rate4 = await login('rate-4', 'pw')
  check('attempts during the throttled period still get the generic failure', rate4.status === 401, String(rate4.status))
  res = await getLogs()
  const rate4Entry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('rate-4'))
  check('throttled attempts are logged with the active rateLimit and kbps',
    rate4Entry?.countermeasure === 'rateLimit' && rate4Entry?.kbps === 64 && rate4Entry?.injected === false,
    JSON.stringify({ c: rate4Entry?.countermeasure, k: rate4Entry?.kbps }))
  const afterRate = await withClockShift(3600 * 1000 + 1000, async () => {
    const started = Date.now()
    const response = await visitorPage()
    return { response, ms: Date.now() - started }
  })
  check('throttling expires after L hours',
    afterRate.response.status === 200 && afterRate.ms < 1000,
    `${afterRate.response.status} in ${afterRate.ms}ms`)

  console.log('--- block IP (M failures within N hours, then L seconds) ---')
  res = await patchSettings({
    honeypotCountermeasure: 'block',
    honeypotBlock: { maxAttempts: 3, windowHours: 1, durationSeconds: 5 },
  })
  check('block settings are accepted',
    res.status === 200 && res.data.settings?.honeypotCountermeasure === 'block'
      && res.data.settings?.honeypotBlock?.maxAttempts === 3
      && res.data.settings?.honeypotBlock?.windowHours === 1
      && res.data.settings?.honeypotBlock?.durationSeconds === 5,
    res.text.slice(0, 200))
  const block1 = await login('block-1', 'pw')
  const block2 = await login('block-2', 'pw')
  const pageBeforeThreshold = await visitorPage()
  check('failures below the trigger count are answered generically and not blocked',
    block1.status === 401 && block2.status === 401 && pageBeforeThreshold.status === 200,
    `${block1.status} ${block2.status} page=${pageBeforeThreshold.status}`)
  const block3 = await login('block-3', 'pw')
  check('the attempt reaching the trigger count is still answered with the generic failure',
    block3.status === 401, String(block3.status))
  res = await getLogs()
  const blockEntry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('block-3'))
  check('block trigger is logged with the block countermeasure',
    blockEntry?.countermeasure === 'block' && /^\d{4}-\d{2}-\d{2}T/.test(blockEntry?.until ?? ''),
    JSON.stringify({ c: blockEntry?.countermeasure, u: blockEntry?.until }))
  const belowThresholdEntry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('block-2'))
  check('below-threshold failures are logged without the block countermeasure',
    belowThresholdEntry?.countermeasure === 'none' && belowThresholdEntry?.until === undefined,
    JSON.stringify({ c: belowThresholdEntry?.countermeasure, u: belowThresholdEntry?.until }))
  const totalBeforeBlocked = res.data.total
  const pageBlocked = await visitorPage()
  check('blocked IP gets HTTP 403 on the honeypot page',
    pageBlocked.status === 403 && pageBlocked.text === 'forbidden'
      && Number(pageBlocked.headers['retry-after']) >= 1,
    `${pageBlocked.status} ${pageBlocked.text.slice(0, 80)} retry=${pageBlocked.headers['retry-after']}`)
  const blockLogin = await login('block-4', 'pw')
  check('blocked IP gets HTTP 403 on login too', blockLogin.status === 403, String(blockLogin.status))
  res = await getLogs()
  check('requests from a blocked IP are not logged again',
    res.data.total === totalBeforeBlocked,
    `${res.data.total} !== ${totalBeforeBlocked}`)
  const pageAfterBlock = await withClockShift(6000, visitorPage)
  check('the block expires after the configured duration',
    pageAfterBlock.status === 200 && pageAfterBlock.type.includes('text/html'),
    `${pageAfterBlock.status} ${pageAfterBlock.type}`)

  console.log('--- block IP: the failure window expires after N hours ---')
  res = await patchSettings({
    honeypotCountermeasure: 'block',
    honeypotBlock: { maxAttempts: 2, windowHours: 1, durationSeconds: 5 },
  })
  check('block window settings are accepted',
    res.status === 200 && res.data.settings?.honeypotBlock?.maxAttempts === 2
      && res.data.settings?.honeypotBlock?.windowHours === 1,
    res.text.slice(0, 200))
  const window1 = await login('window-1', 'pw')
  const window2 = await withClockShift(3600 * 1000 + 1000, () => login('window-2', 'pw'))
  const pageAfterWindow = await visitorPage()
  check('a failure after the window starts a fresh count and does not block yet',
    window1.status === 401 && window2.status === 401 && pageAfterWindow.status === 200,
    `${window1.status} ${window2.status} page=${pageAfterWindow.status}`)
  const window3 = await login('window-3', 'pw')
  const pageAfterSecondFailure = await visitorPage()
  check('reaching the trigger count inside one window blocks the IP again',
    window3.status === 401 && pageAfterSecondFailure.status === 403,
    `${window3.status} page=${pageAfterSecondFailure.status}`)
  await withClockShift(6000, visitorPage)

  console.log('--- permanent block, blacklist listing and manual release ---')
  res = await patchSettings({
    honeypotCountermeasure: 'block',
    honeypotBlock: { maxAttempts: 1, windowHours: 1, durationSeconds: 9999 },
  })
  check('block duration 9999 is accepted as permanent',
    res.status === 200 && res.data.settings?.honeypotBlock?.durationSeconds === 9999
      && res.data.settings?.honeypotBlock?.maxAttempts === 1,
    res.text.slice(0, 200))
  const permBlock = await login('perm-block-1', 'pw')
  check('permanent block trigger returns the generic failure', permBlock.status === 401, String(permBlock.status))
  res = await request('/m/admin/api/honeypot/blacklist')
  let blackEntry = res.data.entries?.find((entry) => entry.ip === VISITOR_IP && entry.type === 'block')
  check('blacklist lists the permanently blocked IP',
    res.status === 200 && blackEntry?.permanent === true && blackEntry?.until === null,
    JSON.stringify(res.data.entries))
  let persistedBlacklist = JSON.parse(await fsp.readFile(path.join(tmp, 'lan-remote', 'honeypot-blacklist.json'), 'utf8'))
  check('blacklist is persisted to disk',
    persistedBlacklist.entries?.some((entry) => entry.ip === VISITOR_IP && entry.type === 'block' && entry.permanent === true && entry.until === null),
    JSON.stringify(persistedBlacklist))
  const stillBlocked = await withClockShift(100 * 365 * 24 * 3600 * 1000, visitorPage)
  check('permanent block survives a 100-year clock shift',
    stillBlocked.status === 403 && stillBlocked.text === 'forbidden',
    `${stillBlocked.status} ${stillBlocked.text.slice(0, 60)}`)
  res = await request('/m/admin/api/honeypot/blacklist/release', { method: 'POST', body: { ip: VISITOR_IP } })
  check('manual release removes the IP from the blacklist',
    res.status === 200 && res.data.ok === true && Array.isArray(res.data.entries) && res.data.entries.length === 0,
    res.text.slice(0, 200))
  const pageAfterRelease = await visitorPage()
  check('released IP can access the honeypot page again',
    pageAfterRelease.status === 200 && pageAfterRelease.type.includes('text/html'),
    `${pageAfterRelease.status} ${pageAfterRelease.type}`)
  persistedBlacklist = JSON.parse(await fsp.readFile(path.join(tmp, 'lan-remote', 'honeypot-blacklist.json'), 'utf8'))
  check('manual release is persisted', Array.isArray(persistedBlacklist.entries) && persistedBlacklist.entries.length === 0,
    JSON.stringify(persistedBlacklist))
  res = await request('/m/admin/api/honeypot/blacklist/release', { method: 'POST', body: { ip: VISITOR_IP } })
  check('releasing an unrestricted IP reports not found', res.status === 404, String(res.status))

  console.log('--- permanent rate limit and manual release ---')
  res = await patchSettings({
    honeypotCountermeasure: 'rateLimit',
    honeypotRateLimit: { maxAttempts: 1, windowHours: 1, durationHours: 9999, kbps: 64 },
  })
  check('rate-limit duration 9999 is accepted as permanent',
    res.status === 200 && res.data.settings?.honeypotRateLimit?.durationHours === 9999,
    res.text.slice(0, 200))
  const permRate1 = await login('perm-rate-1', 'pw')
  const permRate2 = await login('perm-rate-2', 'pw')
  check('permanent throttle starts after exceeding the failure limit',
    permRate1.status === 401 && permRate2.status === 401,
    `${permRate1.status} ${permRate2.status}`)
  res = await request('/m/admin/api/honeypot/blacklist')
  blackEntry = res.data.entries?.find((entry) => entry.ip === VISITOR_IP && entry.type === 'rateLimit')
  check('blacklist lists the permanently throttled IP with kbps',
    res.status === 200 && blackEntry?.permanent === true && blackEntry?.until === null && blackEntry?.kbps === 64,
    JSON.stringify(res.data.entries))
  const stillThrottled = await withClockShift(100 * 365 * 24 * 3600 * 1000, async () => {
    const started = Date.now()
    const response = await visitorPage()
    return { response, ms: Date.now() - started }
  })
  check('permanent throttle survives a 100-year clock shift',
    stillThrottled.response.status === 200 && stillThrottled.ms >= 1500,
    `${stillThrottled.response.status} in ${stillThrottled.ms}ms`)
  res = await request('/m/admin/api/honeypot/blacklist/release', { method: 'POST', body: { ip: VISITOR_IP } })
  check('manual release removes the throttled IP from the blacklist',
    res.status === 200 && res.data.entries?.length === 0,
    res.text.slice(0, 200))
  const afterPermReleaseStart = Date.now()
  const pageAfterPermRelease = await visitorPage()
  const afterPermReleaseMs = Date.now() - afterPermReleaseStart
  check('released IP is no longer throttled',
    pageAfterPermRelease.status === 200 && afterPermReleaseMs < 1000,
    `${pageAfterPermRelease.status} in ${afterPermReleaseMs}ms`)

  console.log('--- no countermeasure ---')
  const nonePrompt = 'NONE_COUNTER_PROMPT_c6e2'
  res = await patchSettings({
    honeypotCountermeasure: 'none',
    honeypotPrompt: nonePrompt,
    honeypotPromptAttempts: 1,
  })
  check('none settings are accepted',
    res.status === 200 && res.data.settings?.honeypotCountermeasure === 'none'
      && res.data.settings?.honeypotPromptAttempts === 1,
    res.text.slice(0, 200))
  const noneResults = []
  for (let index = 1; index <= 3; index += 1) noneResults.push(await login(`none-${index}`, 'pw'))
  check('none mode never returns the prompt, limits or blocks',
    noneResults.every((item) => item.status === 401 && item.data.error === '用户名或密码错误'),
    noneResults.map((item) => `${item.status}:${item.data.error}`).join(' | '))
  res = await getLogs()
  const noneEntry = res.data.entries?.find((entry) => entry.fields?.username?.sha256 === sha256('none-3'))
  check('none mode events are still logged', noneEntry?.countermeasure === 'none' && noneEntry?.injected === false,
    JSON.stringify({ c: noneEntry?.countermeasure, i: noneEntry?.injected }))

  console.log('--- persistence ---')
  const saved = JSON.parse(await fsp.readFile(configFile, 'utf8'))
  check('all countermeasure settings are persisted in lan-remote.json',
    saved.deviceAccess?.honeypotCountermeasure === 'none'
      && saved.deviceAccess?.honeypotPrompt === nonePrompt
      && saved.deviceAccess?.honeypotPromptAttempts === 1
      && saved.deviceAccess?.honeypotPromptWindowHours === 1
      && saved.deviceAccess?.honeypotPromptAfter === 'block'
      && saved.deviceAccess?.honeypotRateLimit?.maxAttempts === 1
      && saved.deviceAccess?.honeypotRateLimit?.windowHours === 1
      && saved.deviceAccess?.honeypotRateLimit?.durationHours === 9999
      && saved.deviceAccess?.honeypotRateLimit?.kbps === 64
      && !Object.hasOwn(saved.deviceAccess?.honeypotRateLimit ?? {}, 'windowSeconds')
      && !Object.hasOwn(saved.deviceAccess?.honeypotRateLimit ?? {}, 'durationSeconds')
      && saved.deviceAccess?.honeypotBlock?.maxAttempts === 1
      && saved.deviceAccess?.honeypotBlock?.windowHours === 1
      && saved.deviceAccess?.honeypotBlock?.durationSeconds === 9999,
    JSON.stringify(saved.deviceAccess))
  res = await request('/m/admin/api/settings')
  check('settings endpoint reflects the persisted countermeasure',
    res.data.settings?.honeypotCountermeasure === 'none' && res.data.settings?.honeypotPrompt === nonePrompt
      && res.data.settings?.honeypotPromptAttempts === 1,
    res.text.slice(0, 200))
} finally {
  Date.now = realDateNow
  for (const dispose of disposers.reverse()) {
    try { await dispose() } catch {}
  }
  fakeServer.closeAllConnections?.()
  await new Promise((resolve) => fakeServer.close(resolve))
  await fsp.rm(tmp, { recursive: true, force: true })
}

console.log(failed === 0 ? 'HONEYPOT COUNTERMEASURE TEST DONE: all passed' : `HONEYPOT COUNTERMEASURE TEST DONE: ${failed} failure(s)`)
process.exit(failed === 0 ? 0 : 1)
