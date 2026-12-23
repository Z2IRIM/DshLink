// Focused test for GIF / video preview serving and HTTP byte-range support.
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const testDir = path.dirname(fileURLToPath(import.meta.url))
const mp4Bytes = await fsp.readFile(path.join(testDir, 'fixtures', 'media-sample.mp4'))
const gifBytes = await fsp.readFile(path.join(testDir, 'fixtures', 'gif-non-square.gif'))

function makeZip(entries) {
  const locals = []
  const central = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const raw = Buffer.from(entry.data ?? '')
    const method = 8
    const compressed = zlib.deflateRawSync(raw)
    const crc = zlib.crc32(raw) >>> 0
    const flags = 0x0800
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(flags, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0x21, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, name, compressed)

    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(20, 6)
    header.writeUInt16LE(flags, 8)
    header.writeUInt16LE(method, 10)
    header.writeUInt16LE(0, 12)
    header.writeUInt16LE(0x21, 14)
    header.writeUInt32LE(crc, 16)
    header.writeUInt32LE(compressed.length, 20)
    header.writeUInt32LE(raw.length, 24)
    header.writeUInt16LE(name.length, 28)
    header.writeUInt16LE(0, 30)
    header.writeUInt16LE(0, 32)
    header.writeUInt16LE(0, 34)
    header.writeUInt16LE(0, 36)
    header.writeUInt32LE(0, 38)
    header.writeUInt32LE(offset, 42)
    central.push(header, name)
    offset += local.length + name.length + compressed.length
  }
  const directory = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(directory.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, eocd])
}

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-media-'))
const workspace = path.join(tmp, 'workspace')
await fsp.mkdir(path.join(workspace, 'media'), { recursive: true })
await fsp.writeFile(path.join(workspace, 'media', 'clip.mp4'), mp4Bytes)
await fsp.writeFile(path.join(workspace, 'media', 'clip.webm'), mp4Bytes)
await fsp.writeFile(path.join(workspace, 'media', 'clip.mov'), mp4Bytes)
await fsp.writeFile(path.join(workspace, 'media', 'anim.gif'), gifBytes)
await fsp.writeFile(path.join(workspace, 'media', 'bundle.zip'), makeZip([
  { name: 'clips/clip.mp4', data: mp4Bytes },
  { name: 'images/anim.gif', data: gifBytes },
  { name: 'notes/readme.txt', data: 'archive note\n' },
]))

process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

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

const attachmentBytes = new Map([['clip.mp4', mp4Bytes], ['anim.gif', gifBytes]])
const attachmentStore = {
  async *readFileStream(ref, signal) {
    if (signal?.aborted) return
    const data = attachmentBytes.get(ref.name)
    if (!data) throw new Error('missing attachment')
    // Emit small chunks so a ranged read must skip and trim across boundaries.
    for (let offset = 0; offset < data.length; offset += 61) {
      if (signal?.aborted) return
      yield data.subarray(offset, Math.min(data.length, offset + 61))
    }
  },
}
const sessions = [{ sessionId: 's1', cwd: workspace }]
const ctx = {
  logger: { info: () => {}, warn: (...a) => console.warn('[warn]', ...a), error: console.error },
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
  on() { return () => {} },
  get(name) {
    if (name === 'attachments') return attachmentStore
    return undefined
  },
  webServer,
  connection: {
    authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer(options) { return { id: 'bridge-peer', options } },
    createSharedFetchHandler() { return { async fetch() { return Response.json({ type: 'server-response', result: { ok: true, value: null } }) } } },
  },
  typertGateway: { wireStream: { async open() { return (async function* () {})() } } },
  sessionController: {
    async list() { return { items: sessions } },
  },
}

const configFile = path.join(tmp, 'lan-remote.json')
await fsp.writeFile(configFile, JSON.stringify({
  host: '127.0.0.1', port, allowCidrs: ['127.0.0.0/8'], allowInsecureHttp: true,
}))
await apply(ctx, { configFile })

const base = `http://127.0.0.1:${port}`
const bootstrap = await fsp.readFile(path.join(tmp, 'lan-remote', 'bootstrap.txt'), 'utf8')
const password = /password:\s*(.+)/.exec(bootstrap)[1].trim()
const login = await fetch(base + '/m/api/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin', password }),
})
const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]
let failures = 0
function check(label, ok, extra = '') {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`)
}
async function request(pathname, { headers = {}, cookie: authCookie = cookie } = {}) {
  return fetch(base + pathname, {
    headers: { ...(authCookie ? { cookie: authCookie } : {}), ...headers },
    signal: AbortSignal.timeout(8000),
  })
}
async function bytesOf(res) { return Buffer.from(await res.arrayBuffer()) }
const ref = (sessionId, rawPath) => `/m/api/sessions/${sessionId}/reference?path=${encodeURIComponent(rawPath)}`
const rawFile = (sessionId, rawPath) => `/m/api/sessions/${sessionId}/reference-file?path=${encodeURIComponent(rawPath)}`
const attachmentFile = (sessionId, id, name, bytes) => `/m/api/sessions/${sessionId}/file?id=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}&bytes=${bytes}`
const archiveEntry = (sessionId, rawPath, index) => `/m/api/sessions/${sessionId}/archive-entry?path=${encodeURIComponent(rawPath)}&index=${index}`

// 1. Metadata advertises GIF and browser-playable video MIME types.
{
  const expectations = [
    ['media/clip.mp4', 'video/mp4', mp4Bytes.length],
    ['media/clip.webm', 'video/webm', mp4Bytes.length],
    ['media/clip.mov', 'video/quicktime', mp4Bytes.length],
    ['media/anim.gif', 'image/gif', gifBytes.length],
  ]
  for (const [rawPath, mime, size] of expectations) {
    const res = await request(ref('s1', rawPath))
    const meta = await res.json()
    check(`reference metadata marks ${rawPath} as ${mime}`, res.status === 200 && meta.mime === mime && meta.bytes === size,
      JSON.stringify(meta))
  }
}

// 2. Full workspace-reference responses carry media headers.
{
  const res = await request(rawFile('s1', 'media/clip.mp4'))
  const body = await bytesOf(res)
  check('MP4 reference streams with Accept-Ranges', res.status === 200
    && res.headers.get('content-type') === 'video/mp4'
    && res.headers.get('accept-ranges') === 'bytes'
    && res.headers.get('content-length') === String(mp4Bytes.length)
    && res.headers.get('content-range') === null
    && body.equals(mp4Bytes), `${res.status} ${res.headers.get('content-type')} ${body.length}`)

  const gif = await request(rawFile('s1', 'media/anim.gif'))
  const gifBody = await bytesOf(gif)
  check('GIF reference streams with image/gif', gif.status === 200
    && gif.headers.get('content-type') === 'image/gif'
    && gif.headers.get('accept-ranges') === 'bytes'
    && gifBody.equals(gifBytes), `${gif.status} ${gif.headers.get('content-type')}`)
}

// 3. Byte ranges on workspace references (used by <video> for seeking/playback).
{
  const size = mp4Bytes.length
  const first = await request(rawFile('s1', 'media/clip.mp4'), { headers: { range: 'bytes=0-9' } })
  check('explicit reference range returns 206 and exact bytes', first.status === 206
    && first.headers.get('content-range') === `bytes 0-9/${size}`
    && first.headers.get('content-length') === '10'
    && first.headers.get('accept-ranges') === 'bytes'
    && (await bytesOf(first)).equals(mp4Bytes.subarray(0, 10)), `${first.status} ${first.headers.get('content-range')}`)

  const open = await request(rawFile('s1', 'media/clip.mp4'), { headers: { range: 'bytes=100-' } })
  check('open-ended reference range extends to the end', open.status === 206
    && open.headers.get('content-range') === `bytes 100-${size - 1}/${size}`
    && (await bytesOf(open)).equals(mp4Bytes.subarray(100)), `${open.status} ${open.headers.get('content-range')}`)

  const suffix = await request(rawFile('s1', 'media/clip.mp4'), { headers: { range: 'bytes=-16' } })
  check('suffix reference range returns the tail', suffix.status === 206
    && suffix.headers.get('content-range') === `bytes ${size - 16}-${size - 1}/${size}`
    && (await bytesOf(suffix)).equals(mp4Bytes.subarray(size - 16)), `${suffix.status} ${suffix.headers.get('content-range')}`)

  const clamped = await request(rawFile('s1', 'media/clip.mp4'), { headers: { range: `bytes=20-${size + 100}` } })
  check('range end is clamped to the resource size', clamped.status === 206
    && clamped.headers.get('content-range') === `bytes 20-${size - 1}/${size}`
    && (await bytesOf(clamped)).equals(mp4Bytes.subarray(20)), `${clamped.status} ${clamped.headers.get('content-range')}`)

  const unsatisfiable = await request(rawFile('s1', 'media/clip.mp4'), { headers: { range: `bytes=${size}-` } })
  check('out-of-bounds reference range returns 416', unsatisfiable.status === 416
    && unsatisfiable.headers.get('content-range') === `bytes */${size}`
    && unsatisfiable.headers.get('accept-ranges') === 'bytes', `${unsatisfiable.status} ${unsatisfiable.headers.get('content-range')}`)

  const multi = await request(rawFile('s1', 'media/clip.mp4'), { headers: { range: 'bytes=0-1,4-5' } })
  const multiBody = await bytesOf(multi)
  check('multi-range request falls back to the full 200 response', multi.status === 200
    && multi.headers.get('accept-ranges') === 'bytes' && multiBody.equals(mp4Bytes), `${multi.status} ${multiBody.length}`)

  const gifRange = await request(rawFile('s1', 'media/anim.gif'), { headers: { range: 'bytes=0-5' } })
  check('GIF also honours ranges', gifRange.status === 206
    && gifRange.headers.get('content-type') === 'image/gif'
    && (await bytesOf(gifRange)).equals(gifBytes.subarray(0, 6)), `${gifRange.status}`)
}

// 4. Attachment files (via the attachment store) support full and ranged reads.
{
  const size = mp4Bytes.length
  const fullRes = await request(attachmentFile('s1', 'att-video', 'clip.mp4', size))
  check('MP4 attachment streams with video/mp4 and Accept-Ranges', fullRes.status === 200
    && fullRes.headers.get('content-type') === 'video/mp4'
    && fullRes.headers.get('accept-ranges') === 'bytes'
    && (await bytesOf(fullRes)).equals(mp4Bytes), `${fullRes.status} ${fullRes.headers.get('content-type')}`)

  const range = await request(attachmentFile('s1', 'att-video', 'clip.mp4', size), { headers: { range: 'bytes=70-139' } })
  check('ranged attachment read skips and trims store chunks', range.status === 206
    && range.headers.get('content-range') === `bytes 70-139/${size}`
    && (await bytesOf(range)).equals(mp4Bytes.subarray(70, 140)), `${range.status} ${range.headers.get('content-range')}`)

  const suffix = await request(attachmentFile('s1', 'att-video', 'clip.mp4', size), { headers: { range: 'bytes=-12' } })
  check('suffix range works for attachments', suffix.status === 206
    && (await bytesOf(suffix)).equals(mp4Bytes.subarray(size - 12)), `${suffix.status}`)

  const bad = await request(attachmentFile('s1', 'att-video', 'clip.mp4', size), { headers: { range: 'bytes=999999-' } })
  check('out-of-bounds attachment range returns 416', bad.status === 416
    && bad.headers.get('content-range') === `bytes */${size}`, `${bad.status} ${bad.headers.get('content-range')}`)

  const gif = await request(attachmentFile('s1', 'att-gif', 'anim.gif', gifBytes.length))
  check('GIF attachment streams with image/gif', gif.status === 200
    && gif.headers.get('content-type') === 'image/gif'
    && (await bytesOf(gif)).equals(gifBytes), `${gif.status} ${gif.headers.get('content-type')}`)

  const noVideoMedia = await request(attachmentFile('s1', 'att-video', 'clip.mp4', size), { cookie: '' })
  check('media endpoints still require a remote session', noVideoMedia.status === 401)
}

// 5. Archive entries (already-validated bytes) can be ranged for in-place playback.
{
  const listingRes = await request(`/m/api/sessions/s1/archive?path=${encodeURIComponent('media/bundle.zip')}`)
  const listing = await listingRes.json()
  const indexOf = (suffix) => listing.entries?.find((entry) => entry.path.endsWith(suffix))?.index
  const videoIndex = indexOf('clips/clip.mp4')
  const gifIndex = indexOf('images/anim.gif')
  check('archive listing includes media entries', listingRes.status === 200
    && Number.isInteger(videoIndex) && Number.isInteger(gifIndex), JSON.stringify({ videoIndex, gifIndex }))

  const videoFull = await request(archiveEntry('s1', 'media/bundle.zip', videoIndex))
  check('archive video entry streams with video/mp4', videoFull.status === 200
    && videoFull.headers.get('content-type') === 'video/mp4'
    && videoFull.headers.get('accept-ranges') === 'bytes'
    && (await bytesOf(videoFull)).equals(mp4Bytes), `${videoFull.status} ${videoFull.headers.get('content-type')}`)

  const videoRange = await request(archiveEntry('s1', 'media/bundle.zip', videoIndex), { headers: { range: 'bytes=30-59' } })
  check('archive video entry honours byte ranges', videoRange.status === 206
    && videoRange.headers.get('content-range') === `bytes 30-59/${mp4Bytes.length}`
    && (await bytesOf(videoRange)).equals(mp4Bytes.subarray(30, 60)), `${videoRange.status} ${videoRange.headers.get('content-range')}`)

  const gifEntry = await request(archiveEntry('s1', 'media/bundle.zip', gifIndex))
  check('archive GIF entry streams with image/gif', gifEntry.status === 200
    && gifEntry.headers.get('content-type') === 'image/gif'
    && (await bytesOf(gifEntry)).equals(gifBytes), `${gifEntry.status} ${gifEntry.headers.get('content-type')}`)
}

for (const dispose of disposers.reverse()) { try { await dispose() } catch {} }
fakeServer.closeAllConnections?.()
await new Promise((resolve) => fakeServer.close(resolve))
await fsp.rm(tmp, { recursive: true, force: true })
console.log(failures === 0 ? 'MEDIA PREVIEW TEST DONE: all passed' : `MEDIA PREVIEW TEST DONE: ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
