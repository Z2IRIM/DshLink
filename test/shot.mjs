// Quick headless screenshot of the mobile UI for visual verification.
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = 'https://127.0.0.1:8799'
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const outDir = path.join(pluginRoot, 'preview', 'new-features')
await fsp.mkdir(outDir, { recursive: true })
const bootstrap = await fsp.readFile(path.join(pluginRoot, '.dev-home', 'lan-remote', 'bootstrap.txt'), 'utf8')
const password = /password:\s*(.+)/.exec(bootstrap)[1].trim()
const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-shot-'))
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--ignore-certificate-errors', '--remote-debugging-port=9335', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i = 0; i < 100 && !target; i++) {
  try { target = await (await fetch('http://127.0.0.1:9335/json/new?' + encodeURIComponent(BASE + '/m/'), { method: 'PUT' })).json() } catch { await sleep(150) }
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
let id = 0
const pending = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id) }
})
const send = (method, params = {}) => new Promise((resolve) => { const callId = ++id; pending.set(callId, resolve); ws.send(JSON.stringify({ id: callId, method, params })) })
const evalJs = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value
async function shot(name) {
  const res = await send('Page.captureScreenshot', { format: 'png' })
  await fsp.writeFile(path.join(outDir, name), Buffer.from(res.data, 'base64'))
  console.log('saved', name)
}
await send('Runtime.enable')
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true })
await send('Page.navigate', { url: BASE + '/m/' })
await sleep(1200)
await evalJs(`(() => { const u = document.getElementById('loginUser'); const p = document.getElementById('loginPass');
  u.value = 'admin'; u.dispatchEvent(new Event('input', { bubbles: true }));
  p.value = ${JSON.stringify(password)}; p.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('loginSubmit').click(); return true })()`)
await sleep(1800)
await shot('26-floating-glass-composer.png')
await evalJs(`document.getElementById('slashBtn').click()`)
await sleep(250)
await shot('28-mode-menu.png')
try { ws.close() } catch {}
try { edge.kill() } catch {}
await sleep(300)
await fsp.rm(profile, { recursive: true, force: true }).catch(() => {})
console.log('done')
process.exit(0)
