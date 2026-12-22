// Verify the page icon / manifest icon follow the configured avatar.
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
const BASE = process.env.DEV_BASE || 'https://127.0.0.1:8799'
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const DEBUG_PORT = Number(process.env.CDP_PORT || 9337)
let failures = 0
const check = (label, ok, extra = '') => {
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const bootstrap = await fsp.readFile(new URL('../.dev-home/lan-remote/bootstrap.txt', import.meta.url), 'utf8')
const password = /password:\s*(.+)/.exec(bootstrap)[1].trim()

// manifest + avatar endpoint
{
  const manifest = await (await fetch(BASE + '/m/manifest.webmanifest')).json()
  const icon = manifest.icons?.[0]
  check('manifest icon points at /m/avatar', icon?.src === '/m/avatar' && icon?.sizes === '256x256', JSON.stringify(icon))
  const avatar = await fetch(BASE + '/m/avatar')
  check('/m/avatar serves image', avatar.status === 200 && /^image\//.test(avatar.headers.get('content-type') || ''), avatar.headers.get('content-type'))
}

const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-icon-'))
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--ignore-certificate-errors',
  `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' })
let target
for (let i = 0; i < 100 && !target; i++) {
  try { target = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?${encodeURIComponent(BASE + '/m/')}`, { method: 'PUT' })).json() } catch { await sleep(150) }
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
async function waitFor(expr, timeout = 10000) {
  const end = Date.now() + timeout
  while (Date.now() < end) { try { if (await evalJs(expr)) return true } catch {} await sleep(80) }
  throw new Error('timeout ' + expr)
}

try {
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Page.navigate', { url: BASE + '/m/' })
  await waitFor(`document.getElementById('loginView') && !document.getElementById('loginView').hidden`)
  await evalJs(`(() => { const u = document.getElementById('loginUser'); const p = document.getElementById('loginPass');
    u.value = 'admin'; u.dispatchEvent(new Event('input', { bubbles: true }));
    p.value = ${JSON.stringify(password)}; p.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('loginSubmit').click(); return true })()`)
  await waitFor(`!document.getElementById('app').hidden`)
  await sleep(500)
  const links = await evalJs(`(() => ({
    icon: document.getElementById('favicon')?.href ?? '',
    touch: document.getElementById('touchIcon')?.href ?? '',
  }))()`)
  check('favicon uses the avatar endpoint', links.icon.startsWith(BASE + '/m/avatar'), links.icon)
  check('apple touch icon uses the avatar endpoint', links.touch.startsWith(BASE + '/m/avatar'), links.touch)

  // upload a custom avatar, then reload: both icons must carry the new version
  const png = await fsp.readFile(new URL('./fixtures/avatar.png', import.meta.url))
  const upload = await fetch(BASE + '/m/admin/api/avatar', {
    method: 'POST', headers: { cookie: 'owner=ok', 'content-type': 'image/png' }, body: png,
  })
  const version = (await upload.json()).settings?.avatarVersion
  check('custom avatar uploaded', upload.status === 200 && typeof version === 'string' && version.length > 0)
  await send('Page.reload')
  await waitFor(`document.getElementById('favicon')?.href.includes(${JSON.stringify('?v=' + version)})`, 8000)
  const links2 = await evalJs(`(() => ({
    icon: document.getElementById('favicon')?.href ?? '',
    touch: document.getElementById('touchIcon')?.href ?? '',
  }))()`)
  check('favicon switches to the new avatar version', links2.icon === `${BASE}/m/avatar?v=${version}`, links2.icon)
  check('touch icon switches to the new avatar version', links2.touch === `${BASE}/m/avatar?v=${version}`, links2.touch)

  // restore: back to preset f, drop the custom upload
  await fetch(BASE + '/m/admin/api/settings', { method: 'PATCH', headers: { cookie: 'owner=ok', 'content-type': 'application/json' }, body: JSON.stringify({ avatar: 'f' }) })
  await fetch(BASE + '/m/admin/api/avatar', { method: 'DELETE', headers: { cookie: 'owner=ok' } })
} catch (error) {
  failures += 1
  console.log('ERROR', error.stack || error.message)
} finally {
  try { ws.close() } catch {}
  try { edge.kill() } catch {}
  await sleep(300)
  await fsp.rm(profile, { recursive: true, force: true }).catch(() => {})
}
console.log(failures === 0 ? 'ICON CHECK DONE: all passed' : `ICON CHECK DONE: ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
