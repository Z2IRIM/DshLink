// Local-only HTTPS fixture for the remote-client screenshot pack.
// It serves the real files under web/ and answers /m/api with fixed demo data,
// so no real account, session, hostname, token or workspace path is involved.
import https from 'node:https'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTlsFixture } from './tls-fixture.mjs'

const testDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(testDir, '..')
const webRoot = path.join(root, 'web')
const docsRoot = path.join(root, 'docs')

export const PREVIEW_HOSTS = {
  app: 'login.example.com',
  auth: 'auth.example.com',
  honeypot: 'dsh.example.com',
}

const DEMO_USER = {
  id: 'u_demo',
  username: 'demo',
  role: 'operator',
  disabled: false,
  dailyTokenLimit: 0,
  allowedModels: [],
  createdAt: 1766400000000,
  lastLoginAt: 1766400000000,
}
const DEMO_COOKIE = 'dshlink_demo_session'
const DEMO_LOGIN = { username: 'demo', password: 'demo-pass' }
const DEMO_AUTH_CODE = 'DEMO7K2M9QX4'
const DEMO_DEVICE_KEY = 'demo-device-key'

const DEMO_AVATAR = 'h'

const SCREENSHOT_README = `# DshLink 远程端示例图

这组示例图由项目自带的页面生成，所有账号、会话和路径均为演示内容。

## 页面清单

- 登录页：\`web/index.html\`
- 设备授权页：\`web/auth.html\`
- 配置指引：\`web/guide.html\`

主机名统一使用 \`example.com\`，不会出现真实账号、路径或令牌。

## 生成方式

1. 启动本地演示数据服务；
2. 使用无头浏览器打开对应页面；
3. 按移动端或桌面端视口保存 PNG。

\`\`\`bash
node test/remote-preview-capture.mjs
\`\`\`

截图仅用于展示界面与功能，不代表真实部署配置。
`

const SCREENSHOT_FILES = [
  { path: 'web/app.js', display: 'web/app.js', added: 34, deleted: 6 },
  { path: 'web/app.css', display: 'web/app.css', added: 18, deleted: 4 },
  { path: 'web/auth.html', display: 'web/auth.html', added: 3, deleted: 0 },
  { path: 'preview/remote/README.md', display: 'preview/remote/README.md', added: 46, deleted: 0 },
]

function mimeType(fileName) {
  const ext = path.extname(fileName).toLowerCase()
  if (ext === '.html' || ext === '.htm') return 'text/html; charset=utf-8'
  if (ext === '.css') return 'text/css; charset=utf-8'
  if (ext === '.js' || ext === '.mjs') return 'text/javascript; charset=utf-8'
  if (ext === '.json' || ext === '.webmanifest') return 'application/json; charset=utf-8'
  if (ext === '.gif') return 'image/gif'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.png') return 'image/png'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.svg') return 'image/svg+xml'
  if (ext === '.md') return 'text/markdown; charset=utf-8'
  return 'application/octet-stream'
}

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data))
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.byteLength,
    'cache-control': 'no-store',
  })
  res.end(body)
}

function sendText(res, status, body, contentType = 'text/plain; charset=utf-8') {
  const payload = Buffer.from(body)
  res.writeHead(status, {
    'content-type': contentType,
    'content-length': payload.byteLength,
    'cache-control': 'no-store',
  })
  res.end(payload)
}

function parseCookies(header) {
  const cookies = new Map()
  for (const part of String(header ?? '').split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    cookies.set(part.slice(0, index).trim(), part.slice(index + 1).trim())
  }
  return cookies
}

async function readJsonBody(req, limit = 1024 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) throw new Error('request body too large')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return {} }
}

function hostNameOf(req) {
  const raw = String(req.headers.host ?? '').toLowerCase()
  if (raw.startsWith('[')) return raw
  return raw.split(':')[0]
}

function pageSseHeaders(extra = {}) {
  return {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
    ...extra,
  }
}

function writeSse(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  } catch {}
}

function writeSseLine(res, line) {
  try { res.write(line) } catch {}
}

export async function startRemotePreviewFixture({
  port = Number(process.env.REMOTE_PREVIEW_PORT || 443),
  host = '127.0.0.1',
} = {}) {
  const now = Date.now()
  const minute = 60_000
  const hour = 60 * minute

  const sessions = [
    {
      id: 's-demo', title: '准备远程端截屏素材', cwd: '/workspace/dshlink',
      running: false, blank: false, updatedAt: now - 2 * minute, agentAvailable: true,
    },
    {
      id: 's-blank', title: '新对话', cwd: '/workspace/dshlink',
      running: false, blank: true, updatedAt: now - 18 * minute, agentAvailable: true,
    },
    {
      id: 's-layout', title: '调整移动端布局', cwd: '/workspace/dshlink',
      running: false, blank: false, updatedAt: now - 3 * hour, agentAvailable: true,
    },
    {
      id: 's-release', title: '整理发布说明', cwd: '/workspace/docs',
      running: false, blank: false, updatedAt: now - 27 * hour, agentAvailable: true,
    },
    {
      id: 's-archive', title: '旧版部署记录', cwd: '/workspace/docs',
      running: false, blank: false, updatedAt: now - 72 * hour, agentAvailable: true,
    },
  ]

  const workspaces = [
    {
      workspaceId: 'w-dshlink', path: '/workspace/dshlink', title: 'DshLink 示例项目',
      sessionIds: ['s-demo', 's-blank', 's-layout'],
      createdAt: new Date(now - 30 * 24 * hour).toISOString(), updatedAt: new Date(now - 2 * minute).toISOString(),
    },
    {
      workspaceId: 'w-docs', path: '/workspace/docs', title: '文档与发布',
      sessionIds: ['s-release', 's-archive'],
      createdAt: new Date(now - 14 * 24 * hour).toISOString(), updatedAt: new Date(now - 27 * hour).toISOString(),
    },
  ]
  const archivedSessionIds = ['s-archive']

  const demoProjections = {
    title: '准备远程端截屏素材',
    goal: { goal: null, phase: null },
    plan: { active: false },
    tokenUsage: {
      uncachedInputTokens: 42000, cacheReadTokens: 128000, cacheWriteTokens: 0, outputTokens: 6800,
    },
    contextPressure: { contextWindow: 200000, pressureTokens: 62000 },
    modelSelection: {
      lastUsed: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' },
      next: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' },
    },
    agentTeam: { enabled: false },
  }

  const blankProjections = {
    goal: { goal: null, phase: null },
    plan: { active: false },
    modelSelection: {
      lastUsed: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' },
      next: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' },
    },
    agentTeam: { enabled: false },
  }

  const modelCatalog = {
    default: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' },
    routableProviders: ['deepseek', 'example'],
    groups: [
      {
        id: 'deepseek',
        name: 'DeepSeek',
        models: [
          { id: 'deepseek-chat', name: 'DeepSeek Chat' },
          {
            id: 'deepseek-reasoner',
            name: 'DeepSeek Reasoner',
            reasoning: {
              efforts: [{ id: 'low', name: '低' }, { id: 'medium', name: '中' }, { id: 'high', name: '高' }],
              defaultEffort: 'high',
            },
          },
        ],
      },
      {
        id: 'example',
        name: 'Example Lab',
        models: [
          {
            id: 'example-pro',
            name: 'Example Pro',
            reasoning: {
              efforts: [{ id: 'fast', name: '快速' }, { id: 'deep', name: '深度' }],
              defaultEffort: 'fast',
            },
          },
          { id: 'example-lite', name: 'Example Lite' },
        ],
      },
    ],
    failures: [],
  }

  function projectionsFor(sessionId) {
    if (sessionId === 's-demo') return { ...demoProjections }
    if (sessionId === 's-blank') return { ...blankProjections }
    return {}
  }

  function snapshotFor(sessionId) {
    const eventTime = now - 6 * minute
    const records = sessionId === 's-demo'
      ? [
          {
            type: 'event',
            event: {
              type: 'user/message', seq: 1, time: eventTime,
              data: { source: { kind: 'user' }, content: [{ type: 'text', text: '帮我把远程端整理成一套示例图，不要出现任何真实信息。' }] },
            },
          },
          {
            type: 'event',
            event: {
              type: 'assistant/message', seq: 2, time: eventTime + 4000,
              data: {
                message: {
                  content: [
                    { type: 'reasoning', text: '先核对需要覆盖的页面，再准备一份完全脱敏的示例数据，最后逐页检查移动端渲染。' },
                    { type: 'text', text: '我先看一下项目里的页面结构，再准备演示数据。' },
                  ],
                },
              },
            },
          },
          {
            type: 'event',
            event: {
              type: 'tool/call', seq: 3, time: eventTime + 9000,
              data: { callId: 'call-read-index', name: 'read', arguments: JSON.stringify({ path: 'web/index.html' }) },
            },
          },
          {
            type: 'event',
            event: {
              type: 'tool/result', seq: 4, time: eventTime + 13000,
              data: { message: { toolCallId: 'call-read-index', content: [{ type: 'text', text: 'web/index.html · 283 行' }] } },
            },
          },
          {
            type: 'event',
            event: {
              type: 'assistant/message', seq: 5, time: eventTime + 22000,
              data: {
                message: {
                  content: [
                    { type: 'reasoning', text: '登录页、对话页和设置面板都来自同一份前端入口；示例数据至少要覆盖会话、工作区、模型和用量。' },
                    {
                      type: 'text',
                      text: '可以。示例图直接使用 `web/` 里的真实页面，并统一换成脱敏数据：\n\n- 主机名固定为 `login.example.com` 与 `auth.example.com`\n- 账号、会话、工作区与文件路径均为演示内容\n\n页面清单见 [示例图说明](preview/remote/README.md)。',
                    },
                  ],
                },
              },
            },
          },
          {
            type: 'event',
            event: { type: 'workspace/changes', seq: 6, time: eventTime + 25000, data: { turn: 1 } },
          },
        ]
      : []

    return {
      type: 'snapshot',
      header: { id: sessionId, version: 1, createdAt: now, isSeeded: false },
      cursor: sessionId === 's-demo' ? 6 : 0,
      hasMore: false,
      records,
      projections: { values: projectionsFor(sessionId) },
    }
  }

  function diffFor(index) {
    if (index === 0) {
      return {
        kind: 'text', path: 'web/app.js', display: 'web/app.js', before: true, after: true, coarse: false,
        hunks: [
          {
            oldStart: 112, oldLines: 6, newStart: 112, newLines: 9,
            lines: [
              ' export function paintPreview(el) {',
              '-  const host = location.hostname',
              '-  const ok = host === "localhost"',
              '+  const host = location.hostname',
              '+  const ok = host.endsWith(DEMO_HOST)',
              '+  if (!ok) return',
              '   const view = createView(el)',
              '+  view.setTheme("dark")',
              '+  view.showDemoBadge()',
              '   return view',
              ' }',
            ],
          },
          {
            oldStart: 204, oldLines: 2, newStart: 207, newLines: 6,
            lines: [
              ' // render one sample page',
              '+const pages = [',
              '+  "login", "chat", "models",',
              '+]',
              '+const data = createDemoData()',
              ' render(pages, data)',
            ],
          },
        ],
      }
    }
    const file = SCREENSHOT_FILES[index]
    if (!file) return null
    return {
      kind: 'text', path: file.path, display: file.display, before: false, after: true, coarse: false,
      hunks: [{
        oldStart: 0, oldLines: 0, newStart: 1, newLines: 4,
        lines: [
          `+# ${file.display}`,
          '+# Demo-only preview fixture content',
          '+# Replace with the real generated asset before publishing',
          '+',
        ],
      }],
    }
  }

  const screenshotReadmeBytes = Buffer.byteLength(SCREENSHOT_README)
  const logoPath = path.join(docsRoot, 'assets', 'logo.webp')
  const logoBytes = await fsp.readFile(logoPath)

  const globalSse = new Set()
  const sessionSse = new Set()
  const timers = new Set()

  function openSse(res, set) {
    res.writeHead(200, pageSseHeaders())
    res.flushHeaders?.()
    writeSseLine(res, 'retry: 3000\n\n')
    set.add(res)
    const timer = setInterval(() => writeSseLine(res, ': ping\n\n'), 15000)
    timer.unref?.()
    timers.add(timer)
    res.on('close', () => {
      set.delete(res)
      clearInterval(timer)
      timers.delete(timer)
    })
  }

  function broadcastGlobal(event, data) {
    for (const res of [...globalSse]) writeSse(res, event, data)
  }

  function broadcastSessionFrame(frame) {
    for (const res of [...sessionSse]) writeSse(res, 'frame', frame)
  }

  async function serveFile(res, relativePath, contentType) {
    const filePath = path.join(webRoot, relativePath)
    const bytes = await fsp.readFile(filePath)
    res.writeHead(200, {
      'content-type': contentType ?? mimeType(filePath),
      'content-length': bytes.byteLength,
      'cache-control': 'no-store',
    })
    res.end(bytes)
  }

  async function serveUiSettings(res) {
    sendJson(res, 200, {
      avatar: DEMO_AVATAR,
      avatarVersion: '',
      avatarAnimated: true,
      avatarSize: 26,
      assistantName: 'DeepSeek',
    })
  }

  function demoUserView() {
    return { ...DEMO_USER }
  }

  function isLoggedIn(req) {
    return parseCookies(req.headers.cookie).get(DEMO_COOKIE) === 'demo-ok'
  }

  async function handleAuthHost(req, res, url, method) {
    const pathname = url.pathname
    if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) return serveFile(res, 'auth.html')
    if (method === 'GET' && pathname === '/auth.css') return serveFile(res, 'auth.css')
    if (method === 'GET' && pathname === '/auth.js') return serveFile(res, 'auth.js')
    if (method === 'GET' && pathname === '/jsQR.js') return serveFile(res, 'jsQR.js')
    if (pathname === '/api/enroll' && method === 'POST') {
      const body = await readJsonBody(req)
      const code = String(body.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (code !== DEMO_AUTH_CODE) return sendJson(res, 403, { error: '授权窗口未激活或已过期（演示数据）' })
      const name = typeof body.name === 'string' && body.name.trim() !== '' ? body.name.trim() : '演示手机'
      return sendJson(res, 200, {
        device: { id: 'dev-demo-001', name },
        certificate: {
          p12Base64: Buffer.from('demo-pkcs12-placeholder').toString('base64'),
          filename: 'dshlink-demo-device.p12',
          password: 'demo-install-pass',
          expiresAt: '2027-12-31T12:00:00.000Z',
        },
        appUrl: `https://${PREVIEW_HOSTS.app}/m/`,
      })
    }
    if (pathname === '/api/enroll-key' && method === 'POST') {
      return sendJson(res, 200, {
        device: { id: 'dev-demo-002' },
        appUrl: `https://${PREVIEW_HOSTS.app}/m/`,
      })
    }
    return sendText(res, 404, 'not found')
  }

  async function handleApi(req, res, url, method) {
    const pathname = url.pathname

    if (pathname === '/m/api/auth/me' && method === 'GET') {
      if (!isLoggedIn(req)) return sendJson(res, 401, { error: 'unauthorized' })
      return sendJson(res, 200, { user: demoUserView() })
    }
    if (pathname === '/m/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req)
      if (body.username !== DEMO_LOGIN.username || body.password !== DEMO_LOGIN.password) {
        return sendJson(res, 401, { error: '用户名或密码错误（演示账号：demo / demo-pass）' })
      }
      res.setHeader('set-cookie', `${DEMO_COOKIE}=demo-ok; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=86400`)
      return sendJson(res, 200, { user: demoUserView() })
    }
    if (pathname === '/m/api/auth/logout' && method === 'POST') {
      res.setHeader('set-cookie', `${DEMO_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`)
      return sendJson(res, 200, { ok: true })
    }
    if (pathname === '/m/api/auth/password' && method === 'POST') {
      return sendJson(res, 200, { ok: true })
    }
    if (pathname === '/m/api/ui' && method === 'GET') return serveUiSettings(res)
    if (pathname === '/m/api/device/challenge' && method === 'GET') {
      return sendJson(res, 200, { challenge: 'demo-challenge' })
    }
    if (pathname === '/m/api/device/login' && method === 'POST') {
      res.setHeader('set-cookie', `${DEMO_COOKIE}=demo-ok; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=86400`)
      return sendJson(res, 200, { user: demoUserView() })
    }

    if (!isLoggedIn(req)) return sendJson(res, 401, { error: 'unauthorized' })

    if (pathname === '/m/api/events' && method === 'GET') {
      openSse(res, globalSse)
      writeSse(res, 'sessions', { sessions })
      writeSse(res, 'workspaces', { available: true, workspaces, archivedSessionIds, pinnedSessionIds: [] })
      return
    }
    if (pathname === '/m/api/models' && method === 'GET') return sendJson(res, 200, { available: true, ...modelCatalog })
    if (pathname === '/m/api/workspaces' && method === 'GET') {
      return sendJson(res, 200, { available: true, workspaces, archivedSessionIds, pinnedSessionIds: [] })
    }
    if (pathname === '/m/api/usage' && method === 'GET') {
      return sendJson(res, 200, {
        total: 176800, used: 176800, usedUnits: 0.001768, dayStart: now - 5 * hour,
        resetAt: now + 19 * hour, limitUnits: 0, limit: 0, remaining: null, unlimited: true, enforced: false,
      })
    }
    if (pathname === '/m/api/sessions' && method === 'GET') return sendJson(res, 200, { sessions })
    if (pathname === '/m/api/sessions' && method === 'POST') return sendJson(res, 200, { sessionId: 's-blank' })

    const match = pathname.match(/^\/m\/api\/sessions\/([^/]+)(?:\/([^/]+))?$/)
    if (match) {
      const sessionId = decodeURIComponent(match[1])
      const action = match[2]
      if (!action && method === 'DELETE') return sendJson(res, 200, { ok: true, sessionId, removedFiles: false })
      if (action === 'stream' && method === 'GET') {
        openSse(res, sessionSse)
        writeSse(res, 'frame', snapshotFor(sessionId))
        return
      }
      if (action === 'stats' && method === 'GET') {
        return sendJson(res, 200, { kind: 'sequenced', asOfSeq: sessionId === 's-demo' ? 6 : 0, values: projectionsFor(sessionId) })
      }
      if (action === 'changes-summary' && method === 'GET') {
        const seq = Number(url.searchParams.get('seq'))
        if (sessionId !== 's-demo' || seq !== 6) return sendJson(res, 404, { error: '本轮改动不可用' })
        return sendJson(res, 200, {
          turn: 1,
          files: SCREENSHOT_FILES,
          total: SCREENSHOT_FILES.length,
          added: SCREENSHOT_FILES.reduce((sum, file) => sum + file.added, 0),
          deleted: SCREENSHOT_FILES.reduce((sum, file) => sum + file.deleted, 0),
        })
      }
      if (action === 'changes-diff' && method === 'GET') {
        const seq = Number(url.searchParams.get('seq'))
        const index = Number(url.searchParams.get('index'))
        if (sessionId !== 's-demo' || seq !== 6) return sendJson(res, 404, { error: '差异不可用' })
        const diff = diffFor(index)
        if (!diff) return sendJson(res, 404, { error: '差异不可用' })
        return sendJson(res, 200, diff)
      }
      if (action === 'reference' && method === 'GET') {
        const refPath = url.searchParams.get('path') ?? ''
        if (refPath !== 'preview/remote/README.md') return sendJson(res, 404, { error: '引用文件不存在' })
        return sendJson(res, 200, {
          name: 'README.md', path: 'preview/remote/README.md', bytes: screenshotReadmeBytes,
          mime: 'text/markdown; charset=utf-8',
        })
      }
      if (action === 'reference-file' && method === 'GET') {
        const refPath = url.searchParams.get('path') ?? ''
        if (refPath !== 'preview/remote/README.md') return sendJson(res, 404, { error: '引用文件不存在' })
        return sendText(res, 200, SCREENSHOT_README, 'text/markdown; charset=utf-8')
      }
      if (action === 'image' && method === 'GET') {
        res.writeHead(200, {
          'content-type': 'image/webp',
          'content-length': logoBytes.byteLength,
          'cache-control': 'private, max-age=3600',
          'x-content-type-options': 'nosniff',
        })
        return res.end(logoBytes)
      }
      if (action === 'projections' && method === 'GET') {
        return sendJson(res, 200, { kind: 'sequenced', values: projectionsFor(sessionId) })
      }
      if (method === 'POST') {
        const body = await readJsonBody(req)
        if (action === 'rename') return sendJson(res, 200, { title: body.title ?? '新对话', seq: 7 })
        if (action === 'archive') return sendJson(res, 200, { ok: true, archivedSessionIds })
        if (action === 'unarchive') return sendJson(res, 200, { ok: true, archivedSessionIds })
        if (action === 'model') {
          return sendJson(res, 200, {
            ok: true,
            selected: {
              provider: body.provider, model: body.model,
              ...(typeof body.reasoningEffort === 'string' && body.reasoningEffort !== '' ? { reasoningEffort: body.reasoningEffort } : {}),
            },
          })
        }
        if (action === 'team') return sendJson(res, 200, { ok: true, enabled: body.enabled === true })
        if (action === 'plan') return sendJson(res, 200, { ok: true, active: body.active === true })
        if (action === 'goal') return sendJson(res, 200, { ok: true, action: 'toggle' })
        if (action === 'queue') return sendJson(res, 200, { ok: true })
        if (action === 'prompt' || action === 'cancel') return sendJson(res, 200, { accepted: true })
      }
    }
    return sendJson(res, 404, { error: 'not found' })
  }

  async function handleAppHost(req, res, url, method) {
    const pathname = url.pathname
    if (method === 'GET' && (pathname === '/m' || pathname === '/m/')) return serveFile(res, 'index.html')
    if (method === 'GET' && (pathname === '/m/guide' || pathname === '/m/guide/')) return serveFile(res, 'guide.html')
    if (method === 'GET' && (pathname === '/m/avatar' || pathname === '/m/avatar.jpg')) {
      return serveFile(res, 'avatars/h.gif', 'image/gif')
    }
    if (method === 'GET' && (pathname === '/m/icon' || pathname === '/m/favicon.ico')) {
      // Preview fixture only: the real plugin serves the static first frame.
      return serveFile(res, 'avatars/h.gif', 'image/gif')
    }
    if (method === 'GET' && pathname.startsWith('/m/avatars/')) {
      const name = path.basename(pathname.slice('/m/avatars/'.length))
      if (!/^[a-z]\.(?:jpg|gif)$/i.test(name)) return sendText(res, 404, 'not found')
      return serveFile(res, `avatars/${name}`)
    }
    if (method === 'GET' && pathname.startsWith('/m/')) {
      const name = pathname.slice(3)
      if (['app.css', 'app.js', 'jsQR.js', 'manifest.webmanifest'].includes(name)) {
        return serveFile(res, name)
      }
    }
    if (pathname.startsWith('/m/api/')) return handleApi(req, res, url, method)
    return sendText(res, 404, 'not found')
  }

  const tls = createTlsFixture({
    dnsNames: [PREVIEW_HOSTS.app, PREVIEW_HOSTS.auth, PREVIEW_HOSTS.honeypot, 'localhost'],
    ipAddresses: ['127.0.0.1'],
  })

  const server = https.createServer({ key: tls.serverKeyPem, cert: tls.serverCertPem }, async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `https://${req.headers.host ?? PREVIEW_HOSTS.app}`)
      const method = req.method ?? 'GET'
      const host = hostNameOf(req)
      if (host === PREVIEW_HOSTS.auth) return await handleAuthHost(req, res, url, method)
      return await handleAppHost(req, res, url, method)
    } catch (error) {
      if (!res.headersSent) sendJson(res, 500, { error: error?.message ?? 'fixture error' })
      else res.destroy()
    }
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => resolve())
  })

  return {
    port,
    hosts: PREVIEW_HOSTS,
    appUrl: `https://${PREVIEW_HOSTS.app}/m/`,
    authUrl: `https://${PREVIEW_HOSTS.auth}/`,
    guideUrl: `https://${PREVIEW_HOSTS.app}/m/guide`,
    demoLogin: DEMO_LOGIN,
    demoAuthCode: `${DEMO_AUTH_CODE.slice(0, 4)}-${DEMO_AUTH_CODE.slice(4, 8)}-${DEMO_AUTH_CODE.slice(8, 12)}`,
    broadcastGlobal,
    broadcastSessionFrame,
    async close() {
      for (const timer of timers) clearInterval(timer)
      timers.clear()
      for (const res of [...globalSse, ...sessionSse]) {
        try { res.end() } catch {}
      }
      globalSse.clear()
      sessionSse.clear()
      await new Promise((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections?.()
      })
    },
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('remote-preview-fixture.mjs')) {
  const fixture = await startRemotePreviewFixture()
  console.log(`Remote preview fixture ready:
  app    ${fixture.appUrl}
  auth   ${fixture.authUrl}
  guide  ${fixture.guideUrl}
  login  ${fixture.demoLogin.username} / ${fixture.demoLogin.password}
  code   ${fixture.demoAuthCode}
Hosts must resolve to 127.0.0.1 (see test/remote-preview-capture.mjs).`)
  const stop = async () => { await fixture.close(); process.exit(0) }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}
