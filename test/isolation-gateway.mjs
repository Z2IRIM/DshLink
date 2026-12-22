// Gateway-mode integration test: user auth stays in the gateway, data API is
// proxied to the per-user runtime with a runtime token, and assignment changes
// make the old runtime stale until it is re-registered.
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import os from 'node:os'
import fsp from 'node:fs/promises'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'dshlink-isolation-gateway-'))
process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
  })
}

const port = await freePort()
const managedRoot = path.join(tmp, 'workspaces')
await fsp.mkdir(managedRoot, { recursive: true })

const routes = []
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
  logger: { info() {}, warn: (...args) => console.log('[warn]', ...args), error: console.error },
  effect(fn) { const d = fn(); return d },
  on() { return () => {} },
  webServer,
  connection: {
    authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer() { return { id: 'bridge-peer' } },
    createSharedFetchHandler() { return { fetch: async () => Response.json({}) } },
  },
  typertGateway: { wireStream: { async open() { return (async function* () {})() } } },
  sessionController: {
    async list() { return { items: [] } },
    async modelCatalog() {
      return {
        default: { provider: 'p', model: 'm1' },
        routableProviders: ['p'],
        groups: [{ id: 'p', name: 'Provider', models: [{ id: 'm1', name: 'M1' }, { id: 'm2', name: 'M2' }] }],
        failures: [],
      }
    },
  },
  get() { return undefined },
}

const configFile = path.join(tmp, 'lan-remote.json')
await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1', port, allowCidrs: ['127.0.0.0/8'],
  allowInsecureHttp: true,
  isolation: { mode: 'gateway', managedRoot },
}))
await apply(ctx, { configFile })

const base = `http://127.0.0.1:${port}`
async function req(pathname, { method = 'GET', body, cookie, headers = {} } = {}) {
  return fetch(base + pathname, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}
async function admin(pathname, options = {}) {
  return req(pathname, { ...options, cookie: 'owner=ok' })
}
function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`)
}

const runtimeACalls = []
const runtimeBCalls = []
function runtimeServer(name, calls) {
  return http.createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      calls.push({
        method: req.method, url: req.url,
        token: req.headers['x-dshlink-runtime-token'] ?? null,
        user: req.headers['x-dshlink-user-id'] ?? null,
        cookie: req.headers.cookie ?? null,
        authorization: req.headers.authorization ?? null,
        allowedModels: req.headers['x-dshlink-allowed-models'] ?? null,
        dailyTokenLimit: req.headers['x-dshlink-daily-token-limit'] ?? null,
        body,
      })
      res.writeHead(200, { 'content-type': 'application/json', 'set-cookie': 'runtime=must-be-stripped; Path=/' })
      if (req.url === '/m/api/usage') {
        res.end(JSON.stringify({
          total: 9000, used: 9000, usedUnits: 0.00009, dayStart: 1, resetAt: 2,
          limitUnits: 0, limit: 0, remaining: null, unlimited: true, enforced: true,
        }))
      } else {
        res.end(JSON.stringify({ runtime: name, path: req.url, user: req.headers['x-dshlink-user-id'] ?? null }))
      }
    })
  })
}
const rtA = runtimeServer('A', runtimeACalls)
const rtB = runtimeServer('B', runtimeBCalls)
await new Promise((resolve) => rtA.listen(0, '127.0.0.1', resolve))
await new Promise((resolve) => rtB.listen(0, '127.0.0.1', resolve))
const rtAUrl = `http://127.0.0.1:${rtA.address().port}`
const rtBUrl = `http://127.0.0.1:${rtB.address().port}`

const tokenA = 'a'.repeat(32)
const tokenB = 'b'.repeat(32)

async function createUser(username, role) {
  const res = await admin('/m/admin/api/users', { method: 'POST', body: { username, password: 'test-password', role } })
  assert(res.status === 200, `create user ${username} -> ${res.status}`)
  return (await res.json()).user
}
async function login(username) {
  const res = await req('/m/api/auth/login', { method: 'POST', body: { username, password: 'test-password' } })
  assert(res.status === 200, `login ${username} -> ${res.status}`)
  return (res.headers.get('set-cookie') ?? '').split(';')[0]
}

const alice = await createUser('alice', 'operator')
const bob = await createUser('bob', 'operator')
const viewer = await createUser('viewer1', 'viewer')

const wsPathA = path.join(managedRoot, 'ws-a')
const wsPathB = path.join(managedRoot, 'ws-b')
await fsp.mkdir(wsPathA)
await fsp.mkdir(wsPathB)
const wsARes = await admin('/m/admin/api/isolation/workspaces', { method: 'POST', body: { name: 'A', path: wsPathA } })
const wsBRes = await admin('/m/admin/api/isolation/workspaces', { method: 'POST', body: { name: 'B', path: wsPathB } })
assert(wsARes.status === 200 && wsBRes.status === 200, 'create workspaces')
const wsA = (await wsARes.json()).workspace
const wsB = (await wsBRes.json()).workspace
assert(wsA.id !== wsB.id, 'workspace ids differ')

// Nested workspaces must be rejected: assigning the parent would expose children.
const nested = await admin('/m/admin/api/isolation/workspaces', { method: 'POST', body: { name: 'nested', path: wsPathA } })
assert(nested.status === 400, 'duplicate/overlapping workspace path rejected')

const assignA = await admin('/m/admin/api/isolation/assignments', {
  method: 'PUT', body: { userId: alice.id, workspaceId: wsA.id, role: 'editor' },
})
assert(assignA.status === 200, 'assign alice A')
assert((await admin('/m/admin/api/isolation/assignments', {
  method: 'PUT', body: { userId: bob.id, workspaceId: wsB.id, role: 'editor' },
})).status === 200, 'assign bob B')
assert((await admin('/m/admin/api/isolation/assignments', {
  method: 'PUT', body: { userId: viewer.id, workspaceId: wsA.id, role: 'viewer' },
})).status === 200, 'assign viewer A')

const aliceRuntime = await admin(`/m/admin/api/isolation/runtimes/${alice.id}`, { method: 'PUT', body: { url: rtAUrl, token: tokenA } })
const bobRuntime = await admin(`/m/admin/api/isolation/runtimes/${bob.id}`, { method: 'PUT', body: { url: rtBUrl, token: tokenB } })
const viewerRuntime = await admin(`/m/admin/api/isolation/runtimes/${viewer.id}`, { method: 'PUT', body: { url: rtAUrl, token: 'v'.repeat(32) } })
assert(aliceRuntime.status === 200 && bobRuntime.status === 200 && viewerRuntime.status === 200, 'register runtimes')

const aliceCookie = await login('alice')
const bobCookie = await login('bob')
const viewerCookie = await login('viewer1')
const unauthorised = await req('/m/api/sessions')
assert(unauthorised.status === 401, 'data API requires a gateway login')

const aliceSessions = await req('/m/api/sessions', { cookie: aliceCookie })
assert(aliceSessions.status === 200, 'alice sessions proxied')
const aliceBody = await aliceSessions.json()
assert(aliceBody.runtime === 'A', 'alice routed to runtime A')
assert(aliceBody.user === alice.id, 'gateway forwards user id')
assert(aliceSessions.headers.get('set-cookie') === null, 'runtime Set-Cookie stripped')
assert(runtimeACalls.length === 1 && runtimeACalls[0].token === tokenA, 'runtime A received its token')
assert(runtimeACalls[0].cookie === null, 'gateway cookie not forwarded')
assert(runtimeACalls[0].authorization === null, 'authorization not forwarded')
assert(runtimeBCalls.length === 0, 'alice did not reach runtime B')

const bobSessions = await req('/m/api/sessions', { cookie: bobCookie })
assert((await bobSessions.json()).runtime === 'B', 'bob routed to runtime B')
assert(runtimeACalls.length === 1 && runtimeBCalls.length === 1, 'users routed to their own runtimes')

// A viewer can read through the gateway but cannot send mutating requests.
const viewerGet = await req('/m/api/sessions', { cookie: viewerCookie })
assert(viewerGet.status === 200, 'viewer can read')
const beforeViewerPost = runtimeACalls.length
const viewerPost = await req('/m/api/sessions', { method: 'POST', body: {}, cookie: viewerCookie })
assert(viewerPost.status === 403, 'viewer POST blocked at gateway')
assert(runtimeACalls.length === beforeViewerPost, 'blocked viewer request did not reach runtime')

// Changing an assignment bumps the user's revision and invalidates the old runtime.
const reassign = await admin('/m/admin/api/isolation/assignments', {
  method: 'PUT', body: { userId: alice.id, workspaceId: wsA.id, role: 'viewer' },
})
assert(reassign.status === 200, 'reassign alice')
const beforeStale = runtimeACalls.length
const stale = await req('/m/api/sessions', { cookie: aliceCookie })
assert(stale.status === 409, 'stale runtime refused')
assert(runtimeACalls.length === beforeStale, 'stale runtime not called')

// Re-register the runtime after provisioning the new mount policy. Omitting
// the token reuses the existing secret so a running runtime does not need a
// token rotation just because its mounts changed.
const reRegister = await admin(`/m/admin/api/isolation/runtimes/${alice.id}`, { method: 'PUT', body: { url: rtAUrl } })
assert(reRegister.status === 200, 're-register alice runtime')
assert((await reRegister.json()).tokenReused === true, 're-registration reuses the existing token')
const fresh = await req('/m/api/sessions', { cookie: aliceCookie })
assert(fresh.status === 200, 'fresh runtime works again')
assert(runtimeACalls.at(-1).token === tokenA, 'reused runtime token still matches')

// A user without a runtime gets an explicit 503, not host access.
const carol = await createUser('carol', 'operator')
const carolCookie = await login('carol')
const noRuntime = await req('/m/api/sessions', { cookie: carolCookie })
assert(noRuntime.status === 503, 'missing runtime refused')

// No route can escape to another runtime by supplying an id in the URL/query.
const forged = await req(`/m/api/sessions?runtime=${encodeURIComponent(rtBUrl)}`, { cookie: aliceCookie })
assert(forged.status === 200 && (await forged.json()).runtime === 'A', 'query cannot select another runtime')

// A global admin account can use the admin API with its remote session cookie.
const adminUser = await createUser('admin1', 'admin')
const adminCookie = await login('admin1')
assert((await req('/m/admin/api/isolation', { cookie: adminCookie })).status === 200, 'global admin reaches admin API')
assert((await req('/m/admin/api/isolation', { cookie: aliceCookie })).status === 401, 'operator cannot reach admin API')
const adminData = await req('/m/api/sessions', { cookie: adminCookie })
assert(adminData.status === 200 && Array.isArray((await adminData.json()).sessions), 'global admin uses the local host instead of a member runtime')

// Account creation accepts workspace assignments, token limit and model policy.
const daveCreate = await admin('/m/admin/api/users', {
  method: 'POST',
  body: {
    username: 'dave', password: 'test-password', role: 'operator',
    workspaceAssignments: [
      { workspaceId: wsA.id, role: 'editor' },
      { workspaceId: wsB.id, role: 'viewer' },
    ],
    dailyTokenLimit: 5, allowedModels: ['p/m1'],
  },
})
const dave = (await daveCreate.json()).user
assert(daveCreate.status === 200, 'create user with workspace and policy')
assert(dave.dailyTokenLimit === 5 && dave.allowedModels.length === 1 && dave.allowedModels[0] === 'p/m1', 'policy fields returned')
const daveAssignments = (await (await admin('/m/admin/api/isolation')).json()).assignments
  .filter((assignment) => assignment.userId === dave.id)
assert(daveAssignments.length === 2, 'multi-workspace assignments created with account')
assert(daveAssignments.find((item) => item.workspaceId === wsA.id)?.role === 'editor'
  && daveAssignments.find((item) => item.workspaceId === wsB.id)?.role === 'viewer',
'per-workspace roles stored during account creation')

assert((await admin(`/m/admin/api/isolation/runtimes/${dave.id}`, {
  method: 'PUT', body: { url: rtAUrl, token: 'd'.repeat(32) },
})).status === 200, 'register dave runtime')
const daveCookie = await login('dave')
assert((await req('/m/api/sessions', { cookie: daveCookie })).status === 200, 'dave reaches his runtime')
const daveCall = runtimeACalls.at(-1)
assert(daveCall.user === dave.id, 'dave user id forwarded')
assert(daveCall.allowedModels === JSON.stringify(['p/m1']), 'allowed models forwarded as a policy header')
assert(daveCall.dailyTokenLimit === '5', 'daily token limit forwarded in 100M units')

// Bulk assignment replaces the user's workspace set and invalidates the runtime.
const bulk = await admin('/m/admin/api/isolation/assignments/bulk', {
  method: 'PUT',
  body: {
    userId: dave.id,
    assignments: [
      { workspaceId: wsA.id, role: 'editor' },
      { workspaceId: wsB.id, role: 'viewer' },
    ],
  },
})
assert(bulk.status === 200, 'bulk assignment succeeds')
const bulkBody = await bulk.json()
assert(bulkBody.assignments.find((item) => item.workspaceId === wsB.id)?.role === 'viewer',
  'bulk assignment keeps per-workspace roles')
assert((await req('/m/api/sessions', { cookie: daveCookie })).status === 409, 'bulk assignment makes runtime stale')
assert((await admin(`/m/admin/api/isolation/runtimes/${dave.id}`, { method: 'PUT', body: { url: rtAUrl } })).status === 200, 're-register dave runtime')

// Policy changes are sent on the next request without rotating the runtime token.
assert((await admin(`/m/admin/api/users/${dave.id}`, {
  method: 'PATCH', body: { dailyTokenLimit: 7, allowedModels: ['p/m1', 'p/m2'] },
})).status === 200, 'update daily token limit and model policy')
assert((await req('/m/api/sessions', { cookie: daveCookie })).status === 200, 'request after policy update')
assert(runtimeACalls.at(-1).allowedModels === JSON.stringify(['p/m1', 'p/m2']), 'updated model policy forwarded')
assert(runtimeACalls.at(-1).dailyTokenLimit === '7', 'updated daily token limit forwarded')

const adminModels = await admin('/m/admin/api/models')
assert(adminModels.status === 200 && Array.isArray((await adminModels.json()).groups), 'admin model catalog available')

const usage = await admin(`/m/admin/api/users/${dave.id}/usage`)
const usageBody = await usage.json()
assert(usage.status === 200 && usageBody.total === 9000 && usageBody.usedUnits === 0.00009,
  'admin usage query reads daily runtime usage')
assert(usageBody.limitUnits === 0 && usageBody.unlimited === true, 'usage query carries daily limit units')

const invalidSandbox = await admin(`/m/admin/api/isolation/workspaces/${wsA.id}`, {
  method: 'PATCH', body: { sandbox: { network: 'bogus' } },
})
assert(invalidSandbox.status === 400, 'invalid sandbox network is rejected')
const sandboxPatch = await admin(`/m/admin/api/isolation/workspaces/${wsA.id}`, {
  method: 'PATCH', body: { sandbox: { enabled: true, readOnly: true, network: 'disabled' } },
})
const sandboxBody = await sandboxPatch.json()
assert(sandboxPatch.status === 200, 'workspace sandbox settings update')
assert(sandboxBody.workspace.sandbox.readOnly === true && sandboxBody.workspace.sandbox.network === 'disabled',
  'workspace sandbox fields persisted')
assert(sandboxBody.affectedUsers.includes(dave.id) && sandboxBody.affectedUsers.includes(alice.id),
  'sandbox change marks affected user runtimes stale')
const spec = await admin(`/m/admin/api/isolation/runtime-spec/${dave.id}`)
const specBody = await spec.json()
assert(spec.status === 200, 'runtime spec available')
const specA = specBody.workspaces.find((item) => item.workspaceId === wsA.id)
assert(specA.containerPath === `/workspaces/${wsA.id}` && specA.mount === 'ro' && specA.network === 'disabled',
  'runtime spec turns sandbox read-only/network policy into mount and network requirements')
assert(specBody.workspaces.find((item) => item.workspaceId === wsB.id).mount === 'ro',
  'viewer assignment yields a read-only mount in runtime spec')
assert(specBody.runtimeNetwork === 'disabled', 'runtime network uses the strictest assigned workspace policy')

const modeChange = await admin('/m/admin/api/settings', {
  method: 'PATCH', body: { isolationMode: 'shared' },
})
const modeChangeBody = await modeChange.json()
assert(modeChange.status === 200, 'isolation mode can be saved from settings')
assert(modeChangeBody.settings.isolation.persistedMode === 'shared'
  && modeChangeBody.settings.isolation.activeMode === 'gateway'
  && modeChangeBody.settings.isolation.restartRequired === true,
'saving isolation mode reports that a restart is required')

const snapshot = await admin('/m/admin/api/isolation')
const snapshotBody = await snapshot.json()
assert(snapshot.status === 200 && snapshotBody.enabled === true, 'admin isolation snapshot')
assert(snapshotBody.runtimes.every((runtime) => !('token' in runtime)), 'runtime tokens are not listed')
assert(snapshotBody.workspaces.length === 2, 'two workspaces listed')

console.log('isolation gateway test passed')
rtA.close()
rtB.close()
fakeServer.close()
process.exit(0)
