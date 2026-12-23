// Regression: plugin teardown (hot reload / config reload) ends open SSE
// responses. Their keep-alive ping timers must stop with them: a ping written
// after res.end() becomes an asynchronous response 'error'
// (ERR_STREAM_WRITE_AFTER_END) that used to escape try/catch and crash the
// whole DSH host.
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-sse-'))
process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

const uncaught = []
process.on('uncaughtException', (error) => { uncaught.push(error) })

async function freePort() {
  const probe = net.createServer()
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const port = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  return port
}

const port = await freePort()
const routes = []
const upstream = http.createServer((req, res) => {
  const route = routes.find((r) => req.url === r.path || req.url.startsWith(r.path + '/') || req.url.startsWith(r.path + '?'))
  if (!route) { res.writeHead(404); res.end('no route'); return }
  Promise.resolve(route.handler(req, res)).catch((error) => {
    if (!res.headersSent) { res.writeHead(500); res.end(String(error)) } else res.destroy()
  })
})
await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve))
const upstreamPort = upstream.address().port
const configFile = path.join(tmp, 'lan-remote.json')
await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1',
  port,
  lanAccess: true,
  allowCidrs: ['127.0.0.0/8'],
  allowInsecureHttp: true,
}))

function makeContext() {
  const disposers = []
  let disposed = false
  const ctx = {
    logger: { info: () => {}, warn: (...a) => console.log('[warn]', ...a), error: (...a) => console.error(...a) },
    effect(fn) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
      return d
    },
    on() { return () => {} },
    get() { return undefined },
    webServer: {
      protocol: 'http:', host: '127.0.0.1', port: upstreamPort,
      register(route) {
        routes.push(route)
        return () => { const i = routes.indexOf(route); if (i >= 0) routes.splice(i, 1) }
      },
      getOrigin() { return `http://127.0.0.1:${upstreamPort}` },
    },
    connection: {
      authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
      admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
      createPeer() { return { id: 'bridge-peer' } },
      createSharedFetchHandler() { return { async fetch() { return Response.json({ ok: true }) } } },
    },
    typertGateway: {
      wireStream: {
        async open(_endpoint, _payload, _uplink, _peer, signal) {
          return (async function* () {
            yield { type: 'ready', clientId: 'client-1', host: { home: tmp } }
            await new Promise((resolve) => signal?.addEventListener('abort', resolve, { once: true }))
          })()
        },
      },
    },
    sessionController: {
      async list() {
        return {
          items: [{ sessionId: 's1', cwd: 'C:/work/demo', running: false, blank: false, updatedAt: Date.now(), agentAvailable: true }],
        }
      },
      async projections() { return { kind: 'sequenced', values: {} } },
      async *follow(_request, signal) {
        yield {
          type: 'snapshot', header: { id: 's1', version: 4, createdAt: 1, isSeeded: false },
          cursor: 0, hasMore: false, records: [], projections: { values: {} },
        }
        await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
      },
    },
    sessionPersistence: {},
    agents: { get() { return undefined } },
    sessions: { get() { return undefined } },
    fileUploads: {},
    tools: { register: () => () => {}, guard: () => () => {} },
    systemPrompt: { section: () => () => {} },
  }
  ctx.fiber = {
    state: 2,
    dispose: async () => {
      if (disposed) return
      disposed = true
      while (disposers.length) {
        try { await disposers.pop()() } catch (error) { console.error('[disposer]', error?.message ?? error) }
      }
    },
  }
  return ctx
}

const first = makeContext()
await apply(first, { configFile })
const base = `http://127.0.0.1:${port}`
const bootstrap = await fsp.readFile(path.join(tmp, 'lan-remote', 'bootstrap.txt'), 'utf8')
const password = /password:\s*(.+)/.exec(bootstrap)[1].trim()
const login = await fetch(`${base}/m/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password }),
})
if (login.status !== 200) throw new Error(`login failed: ${login.status}`)
const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]

const readers = []
async function readWithin(reader, ms) {
  let timer
  try {
    return await Promise.race([
      reader.read(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('read timed out')), ms) }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
async function openSse(pathname, marker) {
  const res = await fetch(base + pathname, { headers: { cookie } })
  if (res.status !== 200 || !(res.headers.get('content-type') ?? '').includes('text/event-stream')) {
    throw new Error(`SSE ${pathname} failed: ${res.status}`)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  const deadline = Date.now() + 4000
  while (Date.now() < deadline && !text.includes(marker)) {
    const { value, done } = await readWithin(reader, Math.max(50, deadline - Date.now()))
    if (done) break
    text += decoder.decode(value, { stream: true })
  }
  if (!text.includes(marker)) throw new Error(`SSE ${pathname} did not reach ${marker}`)
  readers.push(reader)
}

await openSse('/m/api/events', 'event: sessions')
await openSse('/m/api/sessions/s1/stream', 'snapshot-start')

// Simulate HMR mounting a new generation while both SSE endpoints are live.
// The previous instance ends its responses during teardown.
const second = makeContext()
await apply(second, { configFile })

// Ping interval is 15 s; wait past one full interval so an orphaned timer fires.
await new Promise((resolve) => setTimeout(resolve, 17000))
await second.fiber.dispose()
for (const reader of readers) { try { await reader.cancel() } catch {} }
upstream.closeAllConnections?.()
await new Promise((resolve) => upstream.close(resolve))
await fsp.rm(tmp, { recursive: true, force: true })

if (uncaught.length > 0) {
  console.error('uncaught exception(s) after SSE teardown:', uncaught.map((error) => error?.code ?? error?.message ?? String(error)))
  process.exit(1)
}
console.log('SSE TEARDOWN TEST DONE: all passed')
process.exit(0)
