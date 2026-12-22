// Hot-reload takeover: a second apply() must retire the previous instance
// (LAN listener, timers, SSE clients, tunnel child) before it binds the port.
import net from 'node:net'
import http from 'node:http'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-reload-'))
process.env.DSH_HOME = tmp

const { apply } = await import('../index.js')
const ACTIVE_INSTANCE = Symbol.for('dshlink.active-instance.v1')

async function freePort() {
  const probe = net.createServer()
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const port = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  return port
}

const port = await freePort()
// The LAN edge forwards /m/ to the Host web server; this stand-in answers it.
const upstream = http.createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end('<!doctype html><title>DshLink</title>')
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
  const routes = []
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
      admit() { return { rejection: 401 } },
      createPeer() { return { id: 'bridge-peer' } },
      createSharedFetchHandler() { return { async fetch() { return Response.json({ ok: true }) } } },
    },
    typertGateway: { wireStream: { async open() { return (async function* () {})() } } },
    sessionController: {
      async list() { return { items: [] } },
      async projections() { return { kind: 'sequenced', values: {} } },
      async *control(signal) { await new Promise((resolve) => signal?.addEventListener('abort', resolve, { once: true })) },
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
  return { ctx, routes, isDisposed: () => disposed }
}

const probe = async () => {
  const res = await fetch(`http://127.0.0.1:${port}/m/`)
  await res.arrayBuffer()
  return res.status
}

const first = makeContext()
await apply(first.ctx, { configFile })
if (await probe() !== 200) throw new Error('first instance did not serve /m/')

// Simulate HMR mounting a new module generation while the first instance is
// still live. It must tear the old instance down, then bind the same port.
const second = makeContext()
await apply(second.ctx, { configFile })
if (!first.isDisposed()) throw new Error('first plugin fiber was not disposed')
if (first.routes.length !== 0) throw new Error('first instance web route was not released')
if (globalThis[ACTIVE_INSTANCE]?.ctx !== second.ctx) throw new Error('active-instance slot was not replaced')
if (await probe() !== 200) throw new Error('second instance did not serve /m/')

await second.ctx.fiber.dispose()
if (globalThis[ACTIVE_INSTANCE] !== undefined) throw new Error('active-instance slot was not released on dispose')

upstream.closeAllConnections?.()
await new Promise((resolve) => upstream.close(resolve))
await fsp.rm(tmp, { recursive: true, force: true })
console.log('HOT RELOAD TEST DONE: all passed')
process.exit(0)
