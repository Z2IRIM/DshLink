// Focused test for the custom avatar + avatar size support (no DSH runtime needed).
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-avatar-'))
process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

// Pick a free loopback port for the plugin's edge listener.
const port = await new Promise((resolve) => {
  const probe = net.createServer()
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)) })
})

const routes = []
const disposers = []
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
  logger: { info: () => {}, warn: (...a) => console.warn('[warn]', ...a), error: console.error },
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
  on() { return () => {} },
  webServer,
  connection: {
    authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer(options) { return { id: 'bridge-peer', options } },
    createSharedFetchHandler() { return { async fetch() { return Response.json({ type: 'server-response', result: { ok: true, value: null } }) } } },
  },
  typertGateway: { wireStream: { async open() { return (async function* () {})() } } },
  sessionController: {
    async list() { return { items: [] } },
  },
}

const configFile = path.join(tmp, 'lan-remote.json')
await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1', port, allowCidrs: ['127.0.0.0/8'], allowInsecureHttp: true,
}))
await apply(ctx, { configFile })

const base = `http://127.0.0.1:${port}`
const owner = { cookie: 'owner=ok' }
let failures = 0
function check(label, ok, extra = '') {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`)
}
async function request(pathname, { method = 'GET', body, headers = {}, ownerOnly = false } = {}) {
  const init = { method, headers: { ...(ownerOnly ? owner : {}), ...headers }, signal: AbortSignal.timeout(8000) }
  if (body !== undefined) {
    if (Buffer.isBuffer(body) || body instanceof Uint8Array) { init.body = body; init.headers['content-type'] ??= 'application/octet-stream' }
    else { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json' }
  }
  return fetch(base + pathname, init)
}
const json = async (res) => res.json().catch(() => ({}))

// 1. defaults
{
  const ui = await json(await request('/m/api/ui'))
  check('default ui avatarSize=24', ui.avatarSize === 24, JSON.stringify(ui))
  check('default ui avatarVersion=null', ui.avatarVersion === null)
  check('default ui avatar=h and avatarAnimated=true', ui.avatar === 'h' && ui.avatarAnimated === true, JSON.stringify(ui))
  check('default ui assistantName=DeepSeek', ui.assistantName === 'DeepSeek', JSON.stringify(ui))
  const settings = await json(await request('/m/admin/api/settings', { ownerOnly: true }))
  check('default settings avatar=h', settings.settings?.avatar === 'h')
  check('default settings avatarSize=24', settings.settings?.avatarSize === 24)
  check('default settings assistantName=DeepSeek', settings.settings?.assistantName === 'DeepSeek')
  check('default settings customAvatar=false', settings.settings?.customAvatar === false)
  check('admin settings requires owner', (await request('/m/admin/api/settings')).status === 401)
}

// 2. avatarSize persistence + validation
{
  const res = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatarSize: 40 } })
  const data = await json(res)
  check('PATCH avatarSize=40', res.status === 200 && data.settings?.avatarSize === 40, `${res.status} ${JSON.stringify(data)}`)
  const disk = JSON.parse(await fsp.readFile(configFile, 'utf8'))
  check('config persists avatarSize=40', disk.avatarSize === 40)
  const bad = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatarSize: 33 } })
  check('PATCH invalid avatarSize rejected', bad.status === 400)
  const ui = await json(await request('/m/api/ui'))
  check('ui reflects avatarSize=40', ui.avatarSize === 40)
}

// 2b. animated presets (GIF) and validation
{
  const gif = await fsp.readFile(new URL('../web/avatars/h.gif', import.meta.url))
  const res = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'h' } })
  const data = await json(res)
  check('switch to animated preset h', res.status === 200 && data.settings?.avatar === 'h'
    && data.settings?.avatarAnimated === true, `${res.status} ${JSON.stringify(data)}`)
  const served = await request('/m/avatar')
  const servedBytes = Buffer.from(await served.arrayBuffer())
  check('/m/avatar serves animated GIF preset', served.status === 200 && served.headers.get('content-type') === 'image/gif'
    && servedBytes.equals(gif) && servedBytes.subarray(0, 6).toString('ascii') === 'GIF89a')
  const asset = await request('/m/avatars/h.gif')
  check('animated preset static asset route', asset.status === 200 && asset.headers.get('content-type') === 'image/gif'
    && Buffer.from(await asset.arrayBuffer()).equals(gif))
  const ui = await json(await request('/m/api/ui'))
  check('ui reflects animated avatar', ui.avatar === 'h' && ui.avatarAnimated === true, JSON.stringify(ui))
  const disk = JSON.parse(await fsp.readFile(configFile, 'utf8'))
  check('config persists animated avatar h', disk.avatar === 'h')

  const bad = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'k' } })
  check('unknown avatar rejected', bad.status === 400)

  const back = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'a' } })
  check('switch back to static preset a', back.status === 200 && (await json(back)).settings?.avatarAnimated === false)
  const servedBack = await request('/m/avatar')
  check('/m/avatar returns static JPEG again', servedBack.headers.get('content-type') === 'image/jpeg')
}

// 2c. assistant display name persistence + validation
{
  const res = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: '  小D助手  ' } })
  const data = await json(res)
  check('PATCH assistantName trims and saves', res.status === 200 && data.settings?.assistantName === '小D助手',
    `${res.status} ${JSON.stringify(data)}`)
  const ui = await json(await request('/m/api/ui'))
  check('ui reflects assistantName', ui.assistantName === '小D助手', JSON.stringify(ui))
  const disk = JSON.parse(await fsp.readFile(configFile, 'utf8'))
  check('config persists assistantName', disk.assistantName === '小D助手', JSON.stringify(disk.assistantName))

  const empty = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: '   ' } })
  check('blank assistantName rejected', empty.status === 400)
  const tooLong = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: 'a'.repeat(25) } })
  check('25-character assistantName rejected', tooLong.status === 400)
  const tooManyEmoji = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: '✨'.repeat(25) } })
  check('25-codepoint emoji assistantName rejected', tooManyEmoji.status === 400)
  const wrongType = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: 123 } })
  check('non-string assistantName rejected', wrongType.status === 400)
  const control = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: 'line\nbreak' } })
  check('assistantName with control character rejected', control.status === 400)

  const emoji = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: '小星✨' } })
  check('emoji assistantName accepted', emoji.status === 200 && (await json(emoji)).settings?.assistantName === '小星✨')
  const max = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: '✨'.repeat(24) } })
  check('24-codepoint assistantName accepted', max.status === 200 && (await json(max)).settings?.assistantName === '✨'.repeat(24))
  const reset = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { assistantName: 'DeepSeek' } })
  check('assistantName reset to DeepSeek', reset.status === 200 && (await json(reset)).settings?.assistantName === 'DeepSeek')
  const uiReset = await json(await request('/m/api/ui'))
  check('ui reflects reset assistantName', uiReset.assistantName === 'DeepSeek')
}

// 3. custom avatar upload
const png = await fsp.readFile(new URL('./fixtures/avatar.png', import.meta.url))
{
  const early = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'custom' } })
  check('avatar=custom before upload rejected', early.status === 400)

  const noOwner = await request('/m/admin/api/avatar', { method: 'POST', body: png, headers: { 'content-type': 'image/png' } })
  check('avatar upload requires owner', noOwner.status === 401)

  const res = await request('/m/admin/api/avatar', { method: 'POST', ownerOnly: true, body: png, headers: { 'content-type': 'image/png' } })
  const data = await json(res)
  check('upload custom avatar', res.status === 200 && data.settings?.avatar === 'custom'
    && data.settings?.customAvatar === true && typeof data.settings?.avatarVersion === 'string', `${res.status} ${JSON.stringify(data)}`)

  const served = await request('/m/avatar')
  const servedBytes = Buffer.from(await served.arrayBuffer())
  check('/m/avatar serves uploaded PNG', served.status === 200 && served.headers.get('content-type') === 'image/png' && servedBytes.equals(png))

  const adminGet = await request('/m/admin/api/avatar', { ownerOnly: true })
  check('/m/admin/api/avatar returns bytes', adminGet.status === 200 && Buffer.from(await adminGet.arrayBuffer()).equals(png))
  check('/m/admin/api/avatar requires owner', (await request('/m/admin/api/avatar')).status === 401)

  const ui = await json(await request('/m/api/ui'))
  check('ui carries avatarVersion', typeof ui.avatarVersion === 'string' && ui.avatarVersion.length > 0)

  const disk = JSON.parse(await fsp.readFile(configFile, 'utf8'))
  check('config persists avatar=custom', disk.avatar === 'custom' && disk.avatarSize === 40)
  await fsp.access(path.join(tmp, 'lan-remote', 'avatar.custom'))
  check('custom avatar stored in data dir', true)
}

// 4. switching back and forth
{
  const toB = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'b' } })
  check('switch to preset b', toB.status === 200 && (await json(toB)).settings?.avatar === 'b')
  const servedB = await request('/m/avatar')
  check('/m/avatar serves preset JPEG', servedB.headers.get('content-type') === 'image/jpeg')

  const toCustom = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'custom' } })
  check('switch back to custom', toCustom.status === 200 && (await json(toCustom)).settings?.avatar === 'custom')
  const servedC = await request('/m/avatar')
  check('/m/avatar serves custom again', servedC.headers.get('content-type') === 'image/png'
    && Buffer.from(await servedC.arrayBuffer()).equals(png))

  const bad = await request('/m/admin/api/avatar', { method: 'POST', ownerOnly: true, body: Buffer.from('not an image at all'), headers: { 'content-type': 'image/png' } })
  check('non-image upload rejected', bad.status === 415)
  const empty = await request('/m/admin/api/avatar', { method: 'POST', ownerOnly: true, body: Buffer.alloc(0), headers: { 'content-type': 'image/png' } })
  check('empty upload rejected', empty.status === 400)
}

// 4b. animated custom GIF upload
{
  const gif = await fsp.readFile(new URL('../web/avatars/h.gif', import.meta.url))
  const res = await request('/m/admin/api/avatar', { method: 'POST', ownerOnly: true, body: gif, headers: { 'content-type': 'image/gif' } })
  const data = await json(res)
  check('upload animated custom GIF', res.status === 200 && data.settings?.avatar === 'custom'
    && data.settings?.customAvatarAnimated === true && data.settings?.avatarAnimated === true
    && typeof data.settings?.avatarVersion === 'string', `${res.status} ${JSON.stringify(data)}`)
  const version = data.settings?.avatarVersion
  const served = await request('/m/avatar')
  check('/m/avatar serves uploaded animated GIF', served.headers.get('content-type') === 'image/gif'
    && Buffer.from(await served.arrayBuffer()).equals(gif))
  const adminGet = await request('/m/admin/api/avatar', { ownerOnly: true })
  check('/m/admin/api/avatar returns GIF bytes', adminGet.headers.get('content-type') === 'image/gif'
    && Buffer.from(await adminGet.arrayBuffer()).equals(gif))
  const ui = await json(await request('/m/api/ui'))
  check('ui reports custom animated avatar', ui.avatar === 'custom' && ui.avatarAnimated === true
    && ui.avatarVersion === version, JSON.stringify(ui))

  const toI = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'i' } })
  const dataI = await json(toI)
  check('animated preset i keeps custom GIF animated flag separate', dataI.settings?.avatarAnimated === true
    && dataI.settings?.customAvatarAnimated === true)
  const toB = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'b' } })
  const dataB = await json(toB)
  check('static preset b reports avatarAnimated=false', dataB.settings?.avatarAnimated === false
    && dataB.settings?.customAvatarAnimated === true)
  const toCustom = await request('/m/admin/api/settings', { method: 'PATCH', ownerOnly: true, body: { avatar: 'custom' } })
  check('switching back restores animated custom avatar', (await json(toCustom)).settings?.avatarAnimated === true)
  const restored = await request('/m/avatar')
  check('/m/avatar serves GIF after switching back', restored.headers.get('content-type') === 'image/gif'
    && Buffer.from(await restored.arrayBuffer()).equals(gif))
}

// 5. delete custom avatar
{
  const del = await request('/m/admin/api/avatar', { method: 'DELETE', ownerOnly: true })
  const data = await json(del)
  check('DELETE custom avatar', del.status === 200 && data.settings?.customAvatar === false
    && data.settings?.avatar === 'h' && data.settings?.avatarVersion === null, `${del.status} ${JSON.stringify(data)}`)
  const served = await request('/m/avatar')
  check('/m/avatar falls back to default preset h (GIF)', served.headers.get('content-type') === 'image/gif')
  check('admin avatar GET 404 after delete', (await request('/m/admin/api/avatar', { ownerOnly: true })).status === 404)
  const ui = await json(await request('/m/api/ui'))
  check('ui avatarVersion null after delete', ui.avatarVersion === null)
  try { await fsp.access(path.join(tmp, 'lan-remote', 'avatar.custom')); check('avatar.custom removed', false) }
  catch { check('avatar.custom removed', true) }
  const disk = JSON.parse(await fsp.readFile(configFile, 'utf8'))
  check('config avatar back to default h', disk.avatar === 'h' && disk.avatarSize === 40)
}

// 6. oversized upload
{
  const big = Buffer.alloc(2 * 1024 * 1024 + 16)
  png.copy(big)
  const res = await request('/m/admin/api/avatar', { method: 'POST', ownerOnly: true, body: big, headers: { 'content-type': 'image/png' } })
  check('oversized upload rejected (413)', res.status === 413)
}

for (const dispose of disposers.reverse()) { try { await dispose() } catch {} }
fakeServer.closeAllConnections?.()
await new Promise((resolve) => fakeServer.close(resolve))
await fsp.rm(tmp, { recursive: true, force: true })
console.log(failures === 0 ? 'AVATAR TEST DONE: all passed' : `AVATAR TEST DONE: ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
