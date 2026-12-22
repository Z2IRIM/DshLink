// Capture the remote-client preview screenshots from the real web/ pages.
// Usage: node test/remote-preview-capture.mjs
// Requires Microsoft Edge (or set EDGE_PATH) and a free TCP port 443.
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { startRemotePreviewFixture, PREVIEW_HOSTS } from './remote-preview-fixture.mjs'

const testDir = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.resolve(testDir, '..')
const outDir = path.join(pluginRoot, 'preview', 'remote')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean)

async function firstExisting(candidates) {
  for (const candidate of candidates) {
    try { await fsp.access(candidate) ; return candidate } catch {}
  }
  throw new Error(`Edge/Chrome not found. Tried: ${candidates.join(', ')}`)
}

async function freePort() {
  return await new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
  })
}

class CdpPage {
  constructor(ws) {
    this.ws = ws
    this.nextId = 0
    this.pending = new Map()
    ws.addEventListener('message', (event) => {
      let message
      try { message = JSON.parse(event.data) } catch { return }
      if (message.id === undefined) return
      const entry = this.pending.get(message.id)
      if (!entry) return
      this.pending.delete(message.id)
      clearTimeout(entry.timer)
      if (message.error) entry.reject(new Error(`${message.error.code ?? 'cdp'}: ${message.error.message ?? 'CDP error'}`))
      else entry.resolve(message.result ?? {})
    })
    ws.addEventListener('close', () => {
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer)
        entry.reject(new Error('CDP socket closed'))
      }
      this.pending.clear()
    })
  }

  send(method, params = {}, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const id = ++this.nextId
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP timeout: ${method}`))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      try { this.ws.send(JSON.stringify({ id, method, params })) } catch (error) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error)
      }
    })
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true, userGesture: true,
    })
    if (result.exceptionDetails) {
      const description = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate failed'
      throw new Error(description)
    }
    return result.result?.value
  }

  async waitFor(expression, { label = expression, timeoutMs = 8000, intervalMs = 80 } = {}) {
    const started = Date.now()
    let lastError = null
    while (Date.now() - started < timeoutMs) {
      try {
        if (await this.evaluate(`Boolean(${expression})`)) return
      } catch (error) { lastError = error }
      await sleep(intervalMs)
    }
    throw new Error(`Timed out waiting for ${label}${lastError ? ` (${lastError.message})` : ''}`)
  }

  async viewport(width, height, deviceScaleFactor = 2, mobile = true) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor, mobile, screenWidth: width, screenHeight: height,
    })
  }

  async navigate(url) {
    await this.send('Page.navigate', { url })
    await this.waitFor('document.readyState === "complete"', { label: `load ${url}`, timeoutMs: 12000 })
  }

  async settle(ms = 350) {
    await this.evaluate(`(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready
      const images = Array.from(document.images || [])
      await Promise.all(images.map((img) => img.complete ? true : new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true })
        img.addEventListener('error', resolve, { once: true })
        setTimeout(resolve, 2500)
      })))
      return true
    })()`)
    await sleep(ms)
  }

  async waitRateSettled() {
    const inApp = await this.evaluate(`Boolean(document.querySelector('#app') && !document.querySelector('#app').hidden && document.querySelector('#connRate'))`)
    if (!inApp) return
    await this.waitFor(`document.querySelector('#connRate').textContent.trim() === '↕ 0 B/s'`, {
      label: 'idle connection rate', timeoutMs: 4500, intervalMs: 120,
    }).catch(() => {})
  }

  async screenshot(fileName) {
    await this.waitRateSettled()
    await sleep(80)
    const result = await this.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    if (!result?.data) throw new Error(`Empty screenshot: ${fileName}`)
    const filePath = path.join(outDir, fileName)
    await fsp.writeFile(filePath, Buffer.from(result.data, 'base64'))
    console.log('saved', fileName)
  }
}

async function connectPage(debugPort) {
  let target = null
  for (let attempt = 0; attempt < 120 && !target; attempt += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()
      target = list.find((item) => item.type === 'page' && item.webSocketDebuggerUrl)
      if (!target) {
        target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json()
      }
    } catch {
      await sleep(100)
    }
  }
  if (!target?.webSocketDebuggerUrl) throw new Error('Could not connect to the Edge DevTools endpoint')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('DevTools WebSocket failed')), { once: true })
  })
  const page = new CdpPage(ws)
  await page.send('Page.enable')
  await page.send('Runtime.enable')
  await page.send('Emulation.setLocaleOverride', { locale: 'zh-CN' }).catch(() => {})
  await page.send('Emulation.setScrollbarsHidden', { hidden: true }).catch(() => {})
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  }).catch(() => {})
  return { page, ws }
}

const fixture = await startRemotePreviewFixture()
let edge = null
let profile = null
let ws = null
let failed = false

try {
  const edgePath = await firstExisting(EDGE_CANDIDATES)
  const debugPort = await freePort()
  profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'dshlink-preview-'))
  const hostRules = Object.values(PREVIEW_HOSTS)
    .map((hostName) => `MAP ${hostName} 127.0.0.1`).join(', ')
  edge = spawn(edgePath, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--ignore-certificate-errors', '--no-proxy-server', '--lang=zh-CN',
    `--host-resolver-rules=${hostRules}`,
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' })

  await fsp.mkdir(outDir, { recursive: true })
  const connected = await connectPage(debugPort)
  const { page } = connected
  ws = connected.ws
  await page.send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {})
  await page.send('Page.setDownloadBehavior', { behavior: 'deny' }).catch(() => {})

  const readyApp = async () => {
    await page.waitFor(
      `location.host === ${JSON.stringify(PREVIEW_HOSTS.app)}
        && document.querySelector('#app') && !document.querySelector('#app').hidden
        && document.querySelector('#sessionList') && document.querySelector('#sessionList').children.length > 0
        && document.querySelector('.msg.user') && document.querySelector('.changes-card')`,
      { label: 'remote app on demo session', timeoutMs: 12000 },
    )
    await page.settle(450)
  }
  const reloadApp = async () => {
    await page.navigate(fixture.appUrl)
    await readyApp()
  }

  // ── 01 · login ──────────────────────────────────────────────────────
  await page.viewport(390, 844, 2, true)
  await page.navigate(fixture.appUrl)
  await page.waitFor(`!document.querySelector('#loginView').hidden && document.querySelector('#loginUser')`, { label: 'login view' })
  await page.evaluate(`(() => {
    const setValue = (el, value) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    setValue(document.querySelector('#loginUser'), ${JSON.stringify(fixture.demoLogin.username)})
    setValue(document.querySelector('#loginPass'), ${JSON.stringify(fixture.demoLogin.password)})
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur()
    return true
  })()`)
  await page.settle(450)
  await page.screenshot('01-login.png')

  // Log in with the demo account created by the fixture.
  await page.evaluate(`document.querySelector('#loginSubmit').click()`)
  await readyApp()
  await page.settle(3000)
  await page.screenshot('04-chat.png')

  // ── 14 · file preview (real Markdown reference → /m/api reference) ──
  await page.evaluate(`document.querySelector('.file-ref-link').click()`)
  await page.waitFor(`!document.querySelector('#filePreview').hidden && document.querySelector('#filePreviewBody .file-preview-markdown')`, { label: 'markdown file preview' })
  await page.settle(400)
  await page.screenshot('14-file-preview.png')
  await page.evaluate(`document.querySelector('#filePreviewClose').click()`)
  await page.waitFor(`document.querySelector('#filePreview').hidden`)

  // ── 15 · unified diff ───────────────────────────────────────────────
  await page.evaluate(`document.querySelector('.changes-head').click()`)
  await page.waitFor(`!document.querySelector('#diffModal').hidden && document.querySelector('#diffModalBody .diff-view')`, { label: 'diff modal' })
  await page.settle(350)
  await page.screenshot('15-changes-diff.png')
  await page.evaluate(`document.querySelector('#diffModalClose').click()`)
  await page.waitFor(`document.querySelector('#diffModal').hidden`)

  // ── 05 · image attachment → image preview ──────────────────────────
  fixture.broadcastSessionFrame({
    type: 'event',
    event: {
      type: 'user/message', seq: 7, time: Date.now(),
      data: {
        source: { kind: 'user' },
        content: [
          { type: 'text', text: '把项目图标也加入示例附件。' },
          {
            type: 'image',
            attachment: {
              attachmentId: 'demo-logo', name: 'dshlink-logo.webp', bytes: 153384,
              mediaType: 'image/webp', width: 1004, height: 1004,
            },
          },
        ],
      },
    },
  })
  await page.waitFor(`document.querySelector('.msg.user .sent-image img')`, { label: 'image attachment thumbnail' })
  await page.settle(500)
  await page.evaluate(`document.querySelector('.msg.user .sent-image').click()`)
  await page.waitFor(`!document.querySelector('#imagePreview').hidden && document.querySelector('#imagePreviewImg').complete && document.querySelector('#imagePreviewImg').naturalWidth > 0`, { label: 'image preview' })
  await page.settle(450)
  await page.screenshot('05-chat-image-preview.png')
  await page.evaluate(`document.querySelector('#imagePreviewClose').click()`)

  // ── 12 · connection & account sheet ────────────────────────────────
  await reloadApp()
  await page.evaluate(`document.querySelector('#statusChip').click()`)
  await page.waitFor(`!document.querySelector('#settingsSheet').hidden`, { label: 'account sheet' })
  await page.settle(350)
  await page.screenshot('12-account-sheet.png')
  await page.evaluate(`document.querySelector('#sheetClose').click()`)
  await page.waitFor(`document.querySelector('#settingsSheet').hidden`)

  // ── 10 · model & reasoning sheet ───────────────────────────────────
  await page.evaluate(`document.querySelector('#modelChip').click()`)
  await page.waitFor(`!document.querySelector('#modelSheet').hidden && document.querySelector('#modelSheetBody .model-group')`, { label: 'model sheet' })
  await page.settle(350)
  await page.screenshot('10-model-sheet.png')
  await page.evaluate(`document.querySelector('#modelSheetClose').click()`)
  await page.waitFor(`document.querySelector('#modelSheet').hidden`)

  // ── 11 · token / context popover ───────────────────────────────────
  await page.evaluate(`document.querySelector('#usageMeter').click()`)
  await page.waitFor(`!document.querySelector('#statsPopover').hidden && document.querySelector('#statsDetails').children.length > 0`, { label: 'stats popover' })
  await page.settle(350)
  await page.screenshot('11-context-stats.png')
  await page.evaluate(`document.querySelector('#statsClose').click()`)
  await page.waitFor(`document.querySelector('#statsPopover').hidden`)

  // ── 13 · mode menu (Goal / Plan) ───────────────────────────────────
  await page.evaluate(`document.querySelector('#slashBtn').click()`)
  await page.waitFor(`!document.querySelector('#modeMenu').hidden`, { label: 'mode menu' })
  await page.settle(300)
  await page.screenshot('13-mode-menu.png')

  // ── 06 · session drawer / workspaces ───────────────────────────────
  await reloadApp()
  await page.evaluate(`document.querySelector('#menuBtn').click()`)
  await page.waitFor(`document.querySelector('#drawer').classList.contains('open')`, { label: 'session drawer' })
  await page.settle(500)
  await page.screenshot('06-sessions.png')

  // ── 07 · new chat / welcome state ──────────────────────────────────
  await reloadApp()
  await page.evaluate(`document.querySelector('#newChatBtn').click()`)
  await page.waitFor(
    `document.querySelector('#sessionTitle').textContent.trim() === '新对话' && Boolean(document.querySelector('.empty h2')) && document.querySelector('.empty h2').textContent.includes('开始对话')`,
    { label: 'new chat welcome state' },
  )
  await page.settle(500)
  await page.screenshot('07-new-chat.png')

  // ── 08 · approval request card ─────────────────────────────────────
  await reloadApp()
  fixture.broadcastSessionFrame({
    type: 'event',
    event: {
      type: 'user/message', seq: 7, time: Date.now(),
      data: { source: { kind: 'user' }, content: [{ type: 'text', text: '先预览一下页面，确认示例图都能正常生成。' }] },
    },
  })
  fixture.broadcastSessionFrame({
    type: 'event',
    event: {
      type: 'tool/call', seq: 8, time: Date.now() + 100,
      data: { callId: 'call-approval', name: 'bash', arguments: JSON.stringify({ command: 'npm run preview' }) },
    },
  })
  await page.waitFor(`document.body.textContent.includes('npm run preview')`, { label: 'pending preview tool call' })
  await page.settle(300)
  fixture.broadcastGlobal('waterfall', {
    id: 'wf-demo-approval', sessionId: 's-demo', event: 'approval/request',
    request: { toolName: 'bash', callId: 'call-approval', reason: '运行预览命令，确认所有示例页面都能正常打开。' },
  })
  await page.waitFor(`!document.querySelector('#waterfallBox').hidden && document.querySelector('#waterfallBox .approval')`, { label: 'approval card' })
  await page.settle(450)
  await page.screenshot('08-approval.png')

  // ── 09 · user-question card ────────────────────────────────────────
  await reloadApp()
  fixture.broadcastSessionFrame({
    type: 'event',
    event: {
      type: 'user/message', seq: 7, time: Date.now(),
      data: { source: { kind: 'user' }, content: [{ type: 'text', text: '生成前先确认一下风格。' }] },
    },
  })
  await page.waitFor(`document.body.innerText.includes('生成前先确认一下风格')`, { label: 'question context message' })
  fixture.broadcastGlobal('waterfall', {
    id: 'wf-demo-question', sessionId: 's-demo', event: 'user-questions/request',
    request: {
      questions: [{
        id: 'q-theme',
        question: '需要同时生成浅色主题的示例图吗？',
        detail: '远程端当前默认使用深色外观。',
        options: [
          { label: '不需要，深色即可', description: '保持与默认界面一致' },
          { label: '需要，深浅各一套', description: '额外补充浅色版本' },
        ],
      }],
    },
  })
  await page.waitFor(`document.querySelector('#waterfallBox .question')`, { label: 'question card' })
  await page.settle(450)
  await page.screenshot('09-question.png')

  // ── 16 · active Goal + queued inbox message ────────────────────────
  await reloadApp()
  fixture.broadcastGlobal('session-projection', {
    sessionId: 's-demo',
    values: {
      goal: { goal: { objective: '整理并发布远程端示例图', phase: 'active' }, phase: 'active' },
      inbox: {
        'next-step': [],
        'next-turn': [{ id: 'q-demo-1', content: [{ type: 'text', text: '再补一张模型选择面板的示例图。' }] }],
      },
    },
  })
  await page.waitFor(`!document.querySelector('#goalTray').hidden && !document.querySelector('#inboxTray').hidden`, { label: 'goal and inbox trays' })
  await page.settle(450)
  await page.screenshot('16-goal-inbox.png')

  // ── 02 / 03 · device authorization page ────────────────────────────
  await page.viewport(390, 844, 2, true)
  await page.navigate(`${fixture.authUrl}?code=${encodeURIComponent(fixture.demoAuthCode)}`)
  await page.waitFor(`document.querySelector('#enrollForm') && document.querySelector('#code').value !== ''`, { label: 'device auth form' })
  await page.evaluate(`(() => {
    const input = document.querySelector('#deviceName')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '演示手机')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.blur()
    return true
  })()`)
  await page.settle(450)
  await page.screenshot('02-device-auth.png')

  await page.evaluate(`document.querySelector('#submitBtn').click()`)
  await page.waitFor(`!document.querySelector('#success').hidden`, { label: 'device auth success state' })
  await page.settle(450)
  const authPageHeight = await page.evaluate(`Math.max(844, Math.ceil(document.documentElement.scrollHeight))`)
  if (authPageHeight > 844) {
    await page.viewport(390, authPageHeight, 2, true)
    await page.settle(250)
  }
  await page.screenshot('03-device-auth-success.png')

  // ── 17 / 18 · standalone setup guide ───────────────────────────────
  await page.viewport(1400, 1100, 1, false)
  await page.navigate(fixture.guideUrl)
  await page.evaluate(`window.scrollTo(0, 0)`)
  await page.settle(450)
  await page.screenshot('17-guide.png')
  await page.evaluate(`(() => {
    document.documentElement.style.scrollBehavior = 'auto'
    const section = document.querySelector('#tunnel')
    window.scrollTo(0, Math.max(0, section.getBoundingClientRect().top + window.scrollY - 18))
    return true
  })()`)
  await page.settle(450)
  await page.screenshot('18-guide-tunnel.png')

  console.log(`\nCaptured ${18} screenshots in ${outDir}`)
} catch (error) {
  failed = true
  console.error(error?.stack ?? error)
} finally {
  try { ws?.close() } catch {}
  try { edge?.kill() } catch {}
  await sleep(400)
  try { await fixture.close() } catch {}
  if (profile) await fsp.rm(profile, { recursive: true, force: true }).catch(() => {})
}
process.exit(failed ? 1 : 0)
