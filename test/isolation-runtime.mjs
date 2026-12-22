// Runtime-mode test: the runtime only trusts its gateway token, only exposes
// workspaces/sessions under allowedRoot, and rejects attempts to address a
// workspace or session outside it.
import http from 'node:http'
import path from 'node:path'
import os from 'node:os'
import fsp from 'node:fs/promises'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'dshlink-isolation-runtime-'))
process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

const allowedRoot = await fsp.realpath(await fsp.mkdir(path.join(tmp, 'allowed'), { recursive: true }).then(() => path.join(tmp, 'allowed')))
const outsideRoot = await fsp.realpath(await fsp.mkdir(path.join(tmp, 'outside'), { recursive: true }).then(() => path.join(tmp, 'outside')))
const insideChild = path.join(allowedRoot, 'child')
const TOKEN = 'r'.repeat(32)

const calls = { createSession: [], createWorkspace: [], prompt: [], selectModel: [] }
let currentModel = { provider: 'p', model: 'm2' }
const workspaceItems = [
  { workspaceId: 'wa', path: allowedRoot, title: 'A', sessionIds: ['s1'], createdAt: 1, updatedAt: 1 },
  { workspaceId: 'wb', path: outsideRoot, title: 'B', sessionIds: ['s2'], createdAt: 1, updatedAt: 1 },
]
const sessionItems = [
  { sessionId: 's1', cwd: allowedRoot, running: false, blank: false, updatedAt: 1, agentAvailable: true, projections: { values: { title: 'Allowed' } } },
  { sessionId: 's2', cwd: outsideRoot, running: false, blank: false, updatedAt: 1, agentAvailable: true, projections: { values: { title: 'Outside' } } },
]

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

const workspaceController = {
  async *follow(signal) {
    yield {
      type: 'baseline',
      value: { items: workspaceItems, archivedSessionIds: ['s1', 's2'], pinnedSessionIds: ['s1', 's2'] },
    }
    await new Promise((resolve) => {
      if (signal.aborted) resolve()
      else signal.addEventListener('abort', resolve, { once: true })
    })
  },
  async create(request) {
    calls.createWorkspace.push(request)
    return { created: true, workspace: { workspaceId: 'wnew', path: request.path, title: path.basename(request.path), sessionIds: [] } }
  },
  async rename(request) { return { workspace: { ...workspaceItems[0], title: request.title } } },
  async delete() { return {} },
}

const ctx = {
  logger: { info() {}, warn: (...args) => console.log('[warn]', ...args), error: console.error },
  effect(fn) { return fn() },
  on() { return () => {} },
  webServer: {
    protocol: 'http:', host: '127.0.0.1', port: fakePort,
    register(route) { routes.push(route); return () => { const i = routes.indexOf(route); if (i >= 0) routes.splice(i, 1) } },
    getOrigin() { return `http://127.0.0.1:${fakePort}` },
  },
  connection: {
    authenticatedUrl(base) { return base },
    admit() { return { peer: { id: 'owner' } } },
    createPeer() { return { id: 'bridge-peer' } },
    createSharedFetchHandler() { return { fetch: async () => Response.json({}) } },
  },
  typertGateway: { wireStream: { async open() { return (async function* () {})() } } },
  sessionController: {
    async list() { return { items: sessionItems } },
    async events({ address, beforeSeq }) {
      if (address?.sessionId !== 's1' || beforeSeq !== undefined) {
        return { records: [], hasMore: false, cursor: 1 }
      }
      return {
        records: [
          {
            type: 'event',
            event: {
              type: 'assistant/message',
              seq: 0,
              time: Date.now() - 24 * 60 * 60 * 1000,
              data: {
                turn: 0, step: 0,
                usage: { inputTokens: 120_000_000, outputTokens: 30_000_000, cacheReadTokens: 0, cacheWriteTokens: 0 },
              },
            },
          },
          {
            type: 'event',
            event: {
              type: 'assistant/message',
              seq: 1,
              time: Date.now(),
              data: {
                turn: 1, step: 1,
                usage: { inputTokens: 70_000_000, outputTokens: 30_000_000, cacheReadTokens: 0, cacheWriteTokens: 0 },
              },
            },
          },
        ],
        hasMore: false,
        cursor: 1,
      }
    },
    async projections({ sessionId }) {
      return {
        kind: 'sequenced',
        values: {
          title: sessionId === 's1' ? 'Allowed' : 'Outside',
          tokenUsage: sessionId === 's1'
            ? { uncachedInputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 }
            : { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
          modelSelection: sessionId === 's1'
            ? { lastUsed: currentModel, next: currentModel }
            : { lastUsed: null, next: null },
        },
      }
    },
    async modelCatalog() {
      return {
        default: { provider: 'p', model: 'm2' },
        routableProviders: ['p'],
        groups: [{ id: 'p', name: 'Provider', models: [{ id: 'm1', name: 'M1' }, { id: 'm2', name: 'M2' }] }],
        failures: [],
      }
    },
    async selectModel(request) {
      calls.selectModel.push(request)
      currentModel = { provider: request.provider, model: request.model }
      return { selected: currentModel }
    },
    async create(request) { calls.createSession.push(request); return { sessionId: 's3' } },
    async prompt(request) { calls.prompt.push(request); return { accepted: true } },
    async cancel() { return { accepted: true } },
    async rename(request) { return { title: request.title, seq: 1 } },
    async *follow() {},
  },
  get(name) { return name === 'workspaceController' ? workspaceController : undefined },
}

const configFile = path.join(tmp, 'lan-remote.json')
await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1', port: 8798, allowCidrs: ['127.0.0.0/8'],
  allowInsecureHttp: true,
  isolation: { mode: 'runtime', runtimeToken: TOKEN, allowedRoot },
}))
await apply(ctx, { configFile })
await fsp.mkdir(insideChild, { recursive: true })

const base = `http://127.0.0.1:${fakePort}`
async function req(pathname, { method = 'GET', body, token, headers = {} } = {}) {
  return fetch(base + pathname, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token !== undefined ? { 'x-dshlink-runtime-token': token } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}
const authed = (pathname, options = {}) => req(pathname, { ...options, token: TOKEN })
function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`)
}

assert((await req('/m/api/sessions')).status === 401, 'runtime rejects requests without a token')
assert((await req('/m/api/sessions', { token: 'x'.repeat(32) })).status === 401, 'runtime rejects a wrong token')
assert((await req('/m/api/auth/login', { method: 'POST', body: { username: 'a', password: 'b' } })).status === 404, 'runtime has no login endpoint')
assert((await req('/m/admin/api/overview', { token: TOKEN })).status === 404, 'runtime has no admin API')

const sessionsRes = await authed('/m/api/sessions')
const sessionsBody = await sessionsRes.json()
assert(sessionsRes.status === 200, 'authed session list succeeds')
assert(sessionsBody.sessions.length === 1 && sessionsBody.sessions[0].id === 's1', 'only allowed-root sessions are listed')

const workspacesRes = await authed('/m/api/workspaces')
const workspacesBody = await workspacesRes.json()
assert(workspacesRes.status === 200, 'authed workspace list succeeds')
assert(workspacesBody.workspaces.length === 1 && workspacesBody.workspaces[0].workspaceId === 'wa', 'only allowed-root workspaces are listed')
assert(workspacesBody.archivedSessionIds.length === 1 && workspacesBody.archivedSessionIds[0] === 's1', 'archived ids are filtered')
assert(workspacesBody.pinnedSessionIds.length === 1 && workspacesBody.pinnedSessionIds[0] === 's1', 'pinned ids are filtered')

assert((await authed('/m/api/sessions/s2/projections')).status === 404, 'outside session route is rejected')
assert((await authed('/m/api/sessions/s2/prompt', { method: 'POST', body: { text: 'x' } })).status === 404, 'outside session cannot be prompted')
assert(calls.prompt.length === 0, 'rejected prompt never reached DSH')
assert((await authed('/m/api/sessions/s1/projections')).status === 200, 'allowed session route works')

const outsideCreate = await authed('/m/api/sessions', { method: 'POST', body: { cwd: outsideRoot } })
assert(outsideCreate.status === 403, 'session cwd outside the root is rejected')
assert(calls.createSession.length === 0, 'rejected cwd never created a session')
const outsideWorkspaceCreate = await authed('/m/api/sessions', { method: 'POST', body: { workspaceId: 'wb' } })
assert(outsideWorkspaceCreate.status === 403, 'outside workspace id is rejected')
assert(calls.createSession.length === 0, 'rejected workspace id never created a session')
const allowedCreate = await authed('/m/api/sessions', { method: 'POST', body: { cwd: insideChild } })
assert(allowedCreate.status === 200, 'session inside the root is allowed')
assert(calls.createSession.length === 1 && calls.createSession[0].cwd === insideChild, 'allowed cwd reached DSH')

const outsideWorkspaceCreateApi = await authed('/m/api/workspaces', { method: 'POST', body: { path: outsideRoot } })
assert(outsideWorkspaceCreateApi.status === 403, 'workspace outside the root cannot be created')
assert(calls.createWorkspace.length === 0, 'rejected workspace creation never reached DSH')
const allowedWorkspaceCreate = await authed('/m/api/workspaces', { method: 'POST', body: { path: insideChild } })
assert(allowedWorkspaceCreate.status === 200, 'workspace inside the root can be created')
assert(calls.createWorkspace.length === 1 && calls.createWorkspace[0].path === insideChild, 'allowed workspace creation reached DSH')
assert((await authed('/m/api/workspaces/wb', { method: 'DELETE' })).status === 404, 'outside workspace cannot be renamed or deleted')
assert((await authed('/m/api/workspaces/wb', { method: 'PATCH', body: { title: 'x' } })).status === 404, 'outside workspace patch is rejected')

// Model permissions and token quota are evaluated per request from gateway policy headers.
const onlyM1 = { 'x-dshlink-allowed-models': JSON.stringify(['p/m1']) }
const promptDisallowedModel = await authed('/m/api/sessions/s1/prompt', {
  method: 'POST', body: { text: 'x' }, headers: onlyM1,
})
assert(promptDisallowedModel.status === 403, 'prompt with a disallowed session model is rejected')
assert(calls.prompt.length === 0, 'disallowed model prompt never reached DSH')

const quotaLow = await authed('/m/api/sessions/s1/prompt', {
  method: 'POST', body: { text: 'x' }, headers: { 'x-dshlink-daily-token-limit': '1' },
})
assert(quotaLow.status === 429, 'token quota blocks a prompt once usage reaches the limit')
assert((await quotaLow.json()).code === 'token/quota-exceeded', 'quota error carries a stable code')
assert(calls.prompt.length === 0, 'quota-blocked prompt never reached DSH')

const quotaHigh = await authed('/m/api/sessions/s1/prompt', {
  method: 'POST', body: { text: 'x' }, headers: { 'x-dshlink-daily-token-limit': '2' },
})
assert(quotaHigh.status === 200 && calls.prompt.length === 1, 'prompt passes when quota remains')

const models = await authed('/m/api/models', { headers: onlyM1 })
const modelsBody = await models.json()
assert(models.status === 200, 'filtered model catalog succeeds')
assert(modelsBody.groups.length === 1 && modelsBody.groups[0].models.length === 1
  && modelsBody.groups[0].models[0].id === 'm1', 'model catalog only exposes allowed models')
assert(modelsBody.default?.model === 'm1', 'disallowed default is replaced by an allowed model')

const disallowedSelect = await authed('/m/api/sessions/s1/model', {
  method: 'POST', body: { provider: 'p', model: 'm2' }, headers: onlyM1,
})
assert(disallowedSelect.status === 403, 'selecting a disallowed model is rejected')
assert(calls.selectModel.length === 0, 'disallowed model selection never reached DSH')
const allowedSelect = await authed('/m/api/sessions/s1/model', {
  method: 'POST', body: { provider: 'p', model: 'm1' }, headers: onlyM1,
})
assert(allowedSelect.status === 200 && calls.selectModel.length === 1, 'allowed model selection succeeds')
assert((await authed('/m/api/sessions/s1/prompt', {
  method: 'POST', body: { text: 'x' }, headers: onlyM1,
})).status === 200, 'prompt with an allowed model succeeds')

const usage = await authed('/m/api/usage', { headers: { 'x-dshlink-daily-token-limit': '2' } })
const usageBody = await usage.json()
assert(usage.status === 200 && usageBody.total === 100_000_000 && usageBody.usedUnits === 1
  && usageBody.limitUnits === 2 && usageBody.limit === 200_000_000
  && usageBody.remaining === 100_000_000, 'usage endpoint reports daily usage in 100M units and tokens')

const createdWithPolicy = await authed('/m/api/sessions', {
  method: 'POST', body: { cwd: insideChild }, headers: onlyM1,
})
assert(createdWithPolicy.status === 200, 'session creation with a model policy succeeds')
assert(calls.selectModel.at(-1)?.provider === 'p' && calls.selectModel.at(-1)?.model === 'm1',
  'a new session selects an allowed model when DSH default is disallowed')

console.log('isolation runtime test passed')
fakeServer.close()
process.exit(0)
