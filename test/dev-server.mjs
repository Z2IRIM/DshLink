// Long-lived dev harness for UI checks: fake DSH services + the real plugin HTTP/TLS edge.
import http from 'node:http'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTlsFixture } from './tls-fixture.mjs'

const testDir = path.dirname(fileURLToPath(import.meta.url))
const home = path.resolve(testDir, '..', '.dev-home')
await fsp.rm(home, { recursive: true, force: true })
await fsp.mkdir(home, { recursive: true })
process.env.DSH_HOME = home
const { apply } = await import('../index.js')

const routes = []
const disposers = []
const calls = []
let eventSeq = 100
let slowTurnCancel = null
const eventStreamSinks = new Set()
function pushEventStreamFrame(frame) {
  for (const sink of [...eventStreamSinks]) sink(frame)
}

const fakeServer = http.createServer((req, res) => {
  const route = routes.find((r) => req.url === r.path || req.url.startsWith(r.path + '/') || req.url.startsWith(r.path + '?'))
  if (!route) { res.writeHead(404); res.end('no route'); return }
  Promise.resolve(route.handler(req, res)).catch((error) => {
    if (!res.headersSent) { res.writeHead(500); res.end(String(error)) } else res.destroy()
  })
})
await new Promise((resolve) => fakeServer.listen(0, '127.0.0.1', resolve))
const fakePort = fakeServer.address().port

// replay queue for follow streams
const waiters = new Set()
const buffered = []
function publish(events) {
  for (const ev of events) {
    if (waiters.size === 0) { buffered.push(ev); continue }
    for (const waiter of [...waiters]) { waiters.delete(waiter); waiter(ev) }
  }
}
function nextEvent(signal) {
  if (buffered.length) return Promise.resolve(buffered.shift())
  if (signal.aborted) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const waiter = (ev) => resolve(ev)
    waiters.add(waiter)
    signal.addEventListener('abort', () => { waiters.delete(waiter); resolve(undefined) }, { once: true })
  })
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const sessions = [
  { sessionId: 's1', cwd: path.resolve(testDir, '..'), running: false, blank: false, updatedAt: Date.now(), agentAvailable: true },
  { sessionId: 's2', cwd: 'C:/work/docs', running: false, blank: false, updatedAt: Date.now() - 3600_000, agentAvailable: true },
]

const s1ProjectionValues = {
  title: 'DshLink · 移动端',
  goal: { goal: null, phase: null },
  plan: { active: false },
  sessionStats: { turns: 3, steps: 7, decodeMs: 10000, decodeTokens: 800, llmMs: 4500, toolMs: 2300 },
  tokenUsage: { uncachedInputTokens: 1100000, cacheReadTokens: 38000000, cacheWriteTokens: 0, outputTokens: 210000 },
  contextPressure: { contextWindow: 200000, pressureTokens: 76000 },
  modelSelection: {
    lastUsed: { provider: 'deepseek', model: 'deepseek-chat' },
    next: { provider: 'deepseek', model: 'deepseek-chat' },
  },
  agentTeam: { enabled: false },
}

const modelCatalog = {
  default: { provider: 'deepseek', model: 'deepseek-chat' },
  routableProviders: ['deepseek', 'openai'],
  groups: [
    {
      id: 'deepseek', name: 'DeepSeek', models: [
        { id: 'deepseek-chat', name: 'DeepSeek Chat', description: '通用对话模型' },
        {
          id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', description: '深度推理',
          reasoning: { efforts: [{ id: 'low', name: '低' }, { id: 'high', name: '高' }], defaultEffort: 'high' },
        },
      ],
    },
    { id: 'openai', name: 'OpenAI', models: [{ id: 'gpt-x', name: 'GPT-X', description: '示例提供方模型' }] },
  ],
  failures: [],
}

let workspaceSeq = 0
const workspaces = [
  { workspaceId: 'w1', path: 'C:/work/dshlink', title: 'DshLink', sessionIds: ['s1'], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { workspaceId: 'w2', path: 'C:/work/docs', title: '文档', sessionIds: ['s2'], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
]
const workspaceListeners = new Set()
const controlListeners = new Set()
const archivedSessions = new Set()
const pinnedSessions = []
function publishWorkspaceFrame(frame) { for (const fn of [...workspaceListeners]) fn(frame) }
function publishProjectionFrame(frame) { for (const fn of [...controlListeners]) fn(frame) }
let agentTeamEnabled = false
const agentTeams = {
  async setEnabled(agent, enabled, signal) {
    calls.push({ kind: 'agent-teams', agentId: agent?.id ?? null, enabled: enabled === true })
    if (agent?.session?.header?.origin === 'subagent') {
      const error = new Error('change Team mode from the root Session')
      error.code = 'TEAM_LEAD_REQUIRED'
      throw error
    }
    agentTeamEnabled = enabled === true
    s1ProjectionValues.agentTeam = { enabled: agentTeamEnabled }
    publishProjectionFrame({
      type: 'projection', sessionId: 's1', seq: ++eventSeq,
      changes: [{ key: 'agentTeam', val: s1ProjectionValues.agentTeam }],
    })
  },
}
const agents = {
  get(sessionId) {
    return sessionId === 's1' ? { id: 's1', session: { header: { origin: 'root' } } } : undefined
  },
}

function workspaceView(ws) { return { ...ws, sessionIds: [...ws.sessionIds] } }

const workspaceController = {
  async *follow(signal) {
    const snapshot = () => ({ items: workspaces.map(workspaceView), archivedSessionIds: [...archivedSessions], pinnedSessionIds: [...pinnedSessions] })
    yield { type: 'baseline', value: snapshot() }
    while (!signal.aborted) {
      const frame = await new Promise((resolve) => {
        const fn = (f) => { workspaceListeners.delete(fn); signal.removeEventListener('abort', onAbort); resolve(f) }
        const onAbort = () => { workspaceListeners.delete(fn); resolve(null) }
        workspaceListeners.add(fn)
        signal.addEventListener('abort', onAbort, { once: true })
      })
      if (!frame) break
      yield frame
    }
  },
  async create({ path: targetPath }) {
    calls.push({ kind: 'workspaceCreate', path: targetPath })
    const existing = workspaces.find((ws) => ws.path === targetPath)
    if (existing) return { workspace: workspaceView(existing), created: false }
    const id = `w-new-${++workspaceSeq}`
    const ws = {
      workspaceId: id, path: targetPath,
      title: targetPath.split(/[\\/]/).filter(Boolean).pop() || id,
      sessionIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }
    workspaces.push(ws)
    publishWorkspaceFrame({ type: 'upsert', workspace: workspaceView(ws) })
    publishWorkspaceFrame({ type: 'order', workspaceIds: workspaces.map((item) => item.workspaceId) })
    return { workspace: workspaceView(ws), created: true }
  },
  async rename({ workspaceId, title }) {
    calls.push({ kind: 'workspaceRename', workspaceId, title })
    const ws = workspaces.find((item) => item.workspaceId === workspaceId)
    if (!ws) { const error = new Error('workspace not found'); error.code = 'workspace/not-found'; throw error }
    if (workspaces.some((item) => item.workspaceId !== workspaceId && item.title === title)) {
      const error = new Error('workspace name conflict'); error.code = 'workspace/name-conflict'; throw error
    }
    ws.title = title
    ws.updatedAt = new Date().toISOString()
    publishWorkspaceFrame({ type: 'upsert', workspace: workspaceView(ws) })
    return { workspace: workspaceView(ws) }
  },
  async delete({ workspaceId }) {
    calls.push({ kind: 'workspaceDelete', workspaceId })
    const index = workspaces.findIndex((item) => item.workspaceId === workspaceId)
    if (index >= 0) workspaces.splice(index, 1)
    publishWorkspaceFrame({ type: 'remove', workspaceId })
    return { deleted: true }
  },
  async archiveSession({ sessionId, stopActivity }) {
    calls.push({ kind: 'archiveSession', sessionId, stopActivity: stopActivity === true })
    archivedSessions.add(sessionId)
    publishWorkspaceFrame({ type: 'archived', archivedSessionIds: [...archivedSessions] })
    return { archivedSessionIds: [...archivedSessions] }
  },
  async unarchiveSession({ sessionId }) {
    calls.push({ kind: 'unarchiveSession', sessionId })
    archivedSessions.delete(sessionId)
    publishWorkspaceFrame({ type: 'archived', archivedSessionIds: [...archivedSessions] })
    return { archivedSessionIds: [...archivedSessions] }
  },
}

// Fake Host workspace-change summaries for the deliverables/diff UI.
let fakeChanges = null
const fakeChangedFiles = [
  { path: 'lan-remote/README.md', display: 'lan-remote/README.md', added: 1, deleted: 0 },
  { path: 'lan-remote/index.js', display: 'lan-remote/index.js', added: 138, deleted: 2 },
  { path: 'lan-remote/test/file-reference.mjs', display: 'lan-remote/test/file-reference.mjs', added: 209, deleted: 0 },
  { path: 'lan-remote/test/run.mjs', display: 'lan-remote/test/run.mjs', added: 1, deleted: 0 },
  { path: 'lan-remote/web/app.js', display: 'lan-remote/web/app.js', added: 115, deleted: 20 },
  { path: 'lan-remote/web/app.css', display: 'lan-remote/web/app.css', added: 40, deleted: 0 },
  { path: 'lan-remote/web/index.html', display: 'lan-remote/web/index.html', added: 2, deleted: 0 },
  { path: 'lan-remote/web/guide.html', display: 'lan-remote/web/guide.html', added: 1, deleted: 0 },
]
const fakeChangesSummary = {
  turn: 1, cwd: 'C:/work/dshlink', total: 8, added: 507, deleted: 22, files: fakeChangedFiles,
  snapshot: { before: 'fake-before', after: 'fake-after' },
}
const workspaceChanges = {
  summary(sessionId, seq) {
    return sessionId === 's1' && fakeChanges !== null && fakeChanges.seq === seq ? fakeChangesSummary : undefined
  },
  async diff(sessionId, seq, index, signal) {
    if (sessionId !== 's1' || fakeChanges === null || fakeChanges.seq !== seq || signal.aborted) return undefined
    const file = fakeChangedFiles[index]
    if (!file) return undefined
    if (index === 1) {
      return {
        kind: 'text', path: file.path, display: file.display, before: true, after: true, coarse: false,
        hunks: [
          {
            oldStart: 10, oldLines: 3, newStart: 10, newLines: 4,
            lines: [' // context before', '-const oldCount = 1', '+const count = 2', '+const extra = 3', ' // context after'],
          },
          {
            oldStart: 40, oldLines: 2, newStart: 42, newLines: 2,
            lines: [' function unchanged() {', '   return true', ' }'].slice(0, 2),
          },
        ],
      }
    }
    const addedLines = Array.from({ length: index === 2 ? 15 : Math.max(1, Math.min(file.added, 8)) }, (_, at) =>
      `+// ${file.display} line ${at + 1}: ` + (index === 2
        ? ['Focused test for markdown file-reference resolution/preview endpoints', 'import http from \'node:http\'', 'import net from \'node:net\'', 'import fsp from \'node:fs/promises\'', 'import path from \'node:path\'', 'import os from \'node:os\'', 'import { pathToFileURL } from \'node:url\'', 'const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), \'lan-remote-file-ref-\'))', 'const workspace = path.join(tmp, \'workspace\')', 'await fsp.mkdir(path.join(workspace, \'notes\'), { recursive: true })', 'await fsp.writeFile(path.join(workspace, \'notes\', \'hello.md\'), \'# Hello\\n\\nfixture\\n\')', 'const port = await freePort()', 'const server = await startFakeServer(workspace)', 'await apply(ctx, { configFile })', '// all fixture assertions passed'][at] ?? 'added line'
        : 'generated diff fixture'))
    return {
      kind: 'text', path: file.path, display: file.display, before: false, after: true, coarse: false,
      hunks: [{ oldStart: 0, oldLines: 0, newStart: 1, newLines: addedLines.length, lines: addedLines }],
    }
  },
}

const ctxListeners = new Map()
function ctxOn(name, handler) {
  const set = ctxListeners.get(name) ?? new Set()
  set.add(handler)
  ctxListeners.set(name, set)
  return () => { set.delete(handler) }
}
function ctxEmit(name, ...args) {
  for (const handler of [...(ctxListeners.get(name) ?? [])]) {
    try { handler(...args) } catch (error) { console.error(error) }
  }
}
const ctx = {
  logger: { info: (...a) => console.log('[info]', ...a), warn: (...a) => console.log('[warn]', ...a), error: console.error },
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
  on: ctxOn,
  emit: ctxEmit,
  get(name) {
    if (name === 'workspaceController') return workspaceController
    if (name === 'workspaceChanges') return workspaceChanges
    if (name === 'agentTeams') return agentTeams
    return undefined
  },
  agents,
  webServer: {
    protocol: 'http:', host: '127.0.0.1', port: fakePort,
    register(route) { routes.push(route); return () => { const i = routes.indexOf(route); if (i >= 0) routes.splice(i, 1) } },
    getOrigin() { return `http://127.0.0.1:${fakePort}` },
  },
  connection: {
    authenticatedUrl(base) { return `${base}/?token=dev-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer(options) { return { id: 'bridge-peer', options } },
    createSharedFetchHandler() {
      return {
        async fetch(request) {
          const body = await request.json()
          calls.push({ kind: 'gateway', body })
          return Response.json({ type: 'server-response', rpcId: body.rpcId, result: { ok: true, value: null } })
        },
      }
    },
  },
  typertGateway: {
    wireStream: {
      async open(endpoint, payload, uplink, peer, signal) {
        calls.push({ kind: 'open-events', endpoint })
        return (async function* () {
          const wait = (ms) => new Promise((resolve) => {
            const timer = setTimeout(resolve, ms)
            signal.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
          })
          const queued = []
          let wake = null
          const sink = (frame) => {
            if (wake !== null) {
              const resolve = wake
              wake = null
              resolve(frame)
            } else {
              queued.push(frame)
            }
          }
          if (!signal.aborted) eventStreamSinks.add(sink)
          try {
            yield { type: 'ready', clientId: 'client-1', host: { home } }
            await wait(1500)
            if (!signal.aborted) {
              yield {
                type: 'waterfall', event: 'approval/request', eventId: 'evt-demo', agentId: 's1',
                request: { toolName: 'bash', callId: 'call-1', reason: '运行构建命令以确认产物可用' },
              }
            }
            while (!signal.aborted) {
              const frame = queued.shift() ?? await new Promise((resolve) => {
                wake = resolve
                signal.addEventListener('abort', () => { if (wake === resolve) wake = null; resolve(null) }, { once: true })
              })
              if (frame === null) break
              yield frame
            }
          } finally {
            eventStreamSinks.delete(sink)
            calls.push({ kind: 'close-events' })
          }
        })()
      },
    },
  },
  sessionController: {
    async list() { return { items: sessions } },
    async projections(request) {
      return { kind: 'sequenced', values: request.sessionId === 's2' ? { title: '整理部署说明' } : { ...s1ProjectionValues } }
    },
    async *follow(request, signal) {
      const t = Date.now()
      if (request.address.sessionId === 's1') {
        yield {
          type: 'snapshot', header: { id: 's1', version: 1, createdAt: t, isSeeded: false }, cursor: 5, hasMore: false,
          records: [
            { type: 'event', event: { type: 'user/message', seq: 1, time: t - 60000, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '帮我把这个项目构建一遍，并告诉我结果。' }] } } },
            { type: 'event', event: { type: 'assistant/message', seq: 2, time: t - 58000, data: { message: { content: [{ type: 'reasoning', text: '先检查构建脚本，然后运行 npm run build。' }, { type: 'text', text: '我先看一下项目结构，然后运行构建。' }] } } } },
            { type: 'event', event: { type: 'tool/call', seq: 3, time: t - 57000, data: { callId: 'call-1', name: 'bash', arguments: JSON.stringify({ command: 'npm run build' }) } } },
            { type: 'event', event: { type: 'tool/result', seq: 4, time: t - 55000, data: { message: { toolCallId: 'call-1', content: [{ type: 'text', text: 'vite v7.0.4 building for production...\n✓ 47 modules transformed.\n✓ built in 1.8s' }] } } } },
            { type: 'event', event: { type: 'assistant/message', seq: 5, time: t - 54000, data: { message: { content: [{ type: 'text', text: '构建通过。\n\n- 47 个模块完成转换\n- 产物位于 `dist/`\n\n```bash\nnpm run preview\n```\n\n可以在手机上继续检查页面。\n\n媒体示例：[GIF 动图](test/fixtures/gif-non-square.gif)、[视频](test/fixtures/media-sample.mp4)。' }] } } } },
          ],
          projections: { values: { ...s1ProjectionValues } },
        }
      } else {
        yield { type: 'snapshot', header: { id: 's2', version: 1, createdAt: t, isSeeded: false }, cursor: 0, hasMore: false, records: [], projections: { values: { title: '整理部署说明' } } }
      }
      while (!signal.aborted) {
        const ev = await nextEvent(signal)
        if (!ev) break
        if (ev.assistantStream) yield { type: 'assistant-stream', frame: ev.assistantStream }
        else yield { type: 'event', event: ev }
      }
    },
    async create(request) { calls.push({ kind: 'create', request }); return { sessionId: 's1' } },
    async modelCatalog() { return modelCatalog },
    async selectModel(request) {
      calls.push({ kind: 'selectModel', request })
      const selected = {
        provider: request.provider, model: request.model,
        ...(request.reasoningEffort === undefined ? {} : { reasoningEffort: request.reasoningEffort }),
      }
      s1ProjectionValues.modelSelection = {
        lastUsed: s1ProjectionValues.modelSelection?.lastUsed ?? null,
        next: selected,
      }
      publishProjectionFrame({ type: 'projection', sessionId: request.sessionId, seq: ++eventSeq, changes: [{ key: 'modelSelection', val: s1ProjectionValues.modelSelection }] })
      return { selected }
    },
    async *control(signal) {
      yield { type: 'baseline', value: { projections: { s1: { asOfSeq: 5, values: { ...s1ProjectionValues } } } } }
      while (!signal.aborted) {
        const frame = await new Promise((resolve) => {
          const fn = (f) => { controlListeners.delete(fn); signal.removeEventListener('abort', onAbort); resolve(f) }
          const onAbort = () => { controlListeners.delete(fn); resolve(null) }
          controlListeners.add(fn)
          signal.addEventListener('abort', onAbort, { once: true })
        })
        if (!frame) break
        yield frame
      }
    },
    async prompt(request) {
      calls.push({ kind: 'prompt', request })
      const text = request.content?.[0]?.text ?? ''
      const base = eventSeq + 1
      eventSeq = base + 3
      const attemptId = `attempt-${base}`
      console.log('prompt', base, JSON.stringify(text).slice(0, 60))
      publish([
        { type: 'turn/start', seq: base, time: Date.now(), data: { turn: 1 } },
        { type: 'user/message', seq: base + 1, time: Date.now(), data: { source: { kind: 'user' }, content: [{ type: 'text', text }] } },
      ])
      setTimeout(() => publish([{ assistantStream: { type: 'start', attemptId } }]), 100)
      setTimeout(() => publish([{ assistantStream: { type: 'chunk', attemptId, chunk: { type: 'reasoning-delta', text: '先分析问题，' } } }]), 200)
      setTimeout(() => publish([{ assistantStream: { type: 'chunk', attemptId, chunk: { type: 'reasoning-delta', text: '再组织回答。' } } }]), 300)
      setTimeout(() => publish([{ assistantStream: { type: 'chunk', attemptId, chunk: { type: 'text-delta', text: '收到：' + text } } }]), 400)
      setTimeout(() => publish([{ assistantStream: { type: 'chunk', attemptId, chunk: { type: 'text-delta', text: '\n\n（这是开发桩的模拟回复）' } } }]), 500)
      setTimeout(() => publish([{ assistantStream: { type: 'end', attemptId } }]), 700)
      let finished = false
      const finish = () => {
        if (finished) return
        finished = true
        slowTurnCancel = null
        const endEvent = {
          type: 'turn/end', seq: base + 3, time: Date.now(),
          data: { turn: 1, reason: { kind: 'completed' } },
        }
        publish([
          { type: 'assistant/message', seq: base + 2, time: Date.now(), data: { message: { content: [{ type: 'reasoning', text: '先分析问题，再组织回答。' }, { type: 'text', text: '收到：' + text + '\n\n（这是开发桩的模拟回复）' }] } } },
          endEvent,
        ])
        // Mirror DSH's `session/event` notification for the answer-completed signal.
        if (typeof request.sessionId === 'string') ctxEmit('session/event', { id: request.sessionId }, endEvent)
      }
      if (text.includes('__slow_turn__')) {
        const timer = setTimeout(finish, 4000)
        slowTurnCancel = () => { clearTimeout(timer); finish() }
      } else {
        setTimeout(finish, 900)
      }
      return { accepted: true }
    },
    async cancel() {
      calls.push({ kind: 'cancel' })
      if (slowTurnCancel !== null) {
        const finish = slowTurnCancel
        slowTurnCancel = null
        finish()
      }
      return { accepted: true }
    },
    async rename(request) {
      calls.push({ kind: 'rename', request })
      if (request.sessionId === 's1') {
        s1ProjectionValues.title = request.title
        publishProjectionFrame({ type: 'projection', sessionId: 's1', seq: ++eventSeq, changes: [{ key: 'title', val: request.title }] })
      }
      return { title: request.title, seq: ++eventSeq }
    },
  },
}

const testTls = createTlsFixture()
const testPfx = path.join(home, 'tls-test.pfx')
await fsp.writeFile(testPfx, testTls.pfx)
await fsp.writeFile(path.join(home, 'lan-remote.json'), JSON.stringify({
  host: '127.0.0.1', port: 8799, allowCidrs: ['127.0.0.0/8'],
  tls: { pfxFile: testPfx, passphrase: testTls.passphrase },
}))
await apply(ctx, { configFile: path.join(home, 'lan-remote.json') })
console.log('DEV SERVER READY https://127.0.0.1:8799/m/')

// Dev-only control endpoint: simulate DSH finishing a turn in any Session
// (used by ui-check.mjs to exercise the session-reply signal).
const control = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://dev-control.local')
  if (url.pathname === '/reply') {
    const sessionId = url.searchParams.get('sessionId') || 's1'
    const seq = ++eventSeq
    const event = { type: 'turn/end', seq, time: Date.now(), data: { turn: 1, reason: { kind: 'completed' } } }
    ctxEmit('session/event', { id: sessionId }, event)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, sessionId, seq }))
    return
  }
  // Push one assistant stream frame (used by streaming-disclosure UI checks).
  if (url.pathname === '/assistant') {
    const type = url.searchParams.get('type') || 'chunk'
    const attemptId = url.searchParams.get('attemptId') || 'control-1'
    const frame = { type, attemptId }
    if (type === 'chunk') {
      frame.chunk = { type: 'reasoning-delta', text: url.searchParams.get('reasoning') || '' }
    }
    publish([{ assistantStream: frame }])
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, frame }))
    return
  }
  // Push one forwarded approval/request waterfall into the active $events bridge.
  if (url.pathname === '/waterfall') {
    const sessionId = url.searchParams.get('sessionId') || 's1'
    const eventId = url.searchParams.get('eventId') || `evt-${++eventSeq}`
    const reason = url.searchParams.get('reason') || '运行命令以确认产物可用'
    pushEventStreamFrame({
      type: 'waterfall', event: 'approval/request', eventId, agentId: sessionId,
      request: { toolName: 'bash', callId: 'call-1', reason },
    })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, sessionId, eventId }))
    return
  }
  // Publish a turn workspace/changes announcement for UI checks. (used by changes UI checks)
  if (url.pathname === '/changes') {
    const sessionId = url.searchParams.get('sessionId') || 's1'
    const seq = ++eventSeq
    const event = { type: 'workspace/changes', seq, time: Date.now(), data: { turn: 1 } }
    if (sessionId === 's1') fakeChanges = { seq }
    publish([event])
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, sessionId, seq }))
    return
  }
  if (url.pathname === '/calls') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ calls }))
    return
  }
  // Simulate the DSH desktop changing a Session's model (no Remote selectModel call).
  if (url.pathname === '/dsh-model') {
    const sessionId = url.searchParams.get('sessionId') || 's1'
    const provider = url.searchParams.get('provider') || 'openai'
    const model = url.searchParams.get('model') || 'gpt-x'
    const effort = url.searchParams.get('effort') || ''
    const selected = { provider, model, ...(effort === '' ? {} : { reasoningEffort: effort }) }
    s1ProjectionValues.modelSelection = { lastUsed: s1ProjectionValues.modelSelection?.next ?? null, next: selected }
    publishProjectionFrame({ type: 'projection', sessionId, seq: ++eventSeq, changes: [{ key: 'modelSelection', val: s1ProjectionValues.modelSelection }] })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, selected }))
    return
  }
  if (url.pathname === '/dsh-team') {
    agentTeamEnabled = url.searchParams.get('enabled') === 'true'
    s1ProjectionValues.agentTeam = { enabled: agentTeamEnabled }
    publishProjectionFrame({
      type: 'projection', sessionId: 's1', seq: ++eventSeq,
      changes: [{ key: 'agentTeam', val: s1ProjectionValues.agentTeam }],
    })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, enabled: agentTeamEnabled }))
    return
  }
  // Simulate the DSH desktop renaming a Workspace.
  if (url.pathname === '/dsh-workspace') {
    const id = url.searchParams.get('id') || 'w2'
    const title = url.searchParams.get('title') || ''
    const ws = workspaces.find((item) => item.workspaceId === id)
    if (ws && title !== '') {
      ws.title = title
      ws.updatedAt = new Date().toISOString()
      publishWorkspaceFrame({ type: 'upsert', workspace: workspaceView(ws) })
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, title: ws?.title ?? '' }))
    return
  }
  // Simulate the DSH desktop archiving / restoring a Session.
  if (url.pathname === '/dsh-archive') {
    const sessionId = url.searchParams.get('sessionId') || 's2'
    const archived = url.searchParams.get('archived') !== '0'
    if (archived) archivedSessions.add(sessionId)
    else archivedSessions.delete(sessionId)
    publishWorkspaceFrame({ type: 'archived', archivedSessionIds: [...archivedSessions] })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, archivedSessionIds: [...archivedSessions] }))
    return
  }
  // Simulate the DSH desktop renaming a Session (title projection frame).
  if (url.pathname === '/dsh-rename') {
    const sessionId = url.searchParams.get('sessionId') || 's1'
    const title = url.searchParams.get('title') || ''
    if (sessionId === 's1' && title !== '') {
      s1ProjectionValues.title = title
      publishProjectionFrame({ type: 'projection', sessionId: 's1', seq: ++eventSeq, changes: [{ key: 'title', val: title }] })
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, title }))
    return
  }
  res.writeHead(404, { 'content-type': 'text/plain' })
  res.end('not found')
})
const controlPort = Number(process.env.DEV_CONTROL_PORT || 8798)
await new Promise((resolve) => control.listen(controlPort, '127.0.0.1', resolve))
console.log(`DEV CONTROL READY http://127.0.0.1:${controlPort}/reply?sessionId=s1`)

const keepAlive = setInterval(() => {}, 60000)
process.on('SIGTERM', () => { clearInterval(keepAlive); control.close(); process.exit(0) })
process.on('SIGINT', () => { clearInterval(keepAlive); control.close(); process.exit(0) })
