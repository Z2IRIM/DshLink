// Focused test for mobile archive preview endpoints (ZIP / TAR / TAR.GZ / GZ).
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import zlib from 'node:zlib'

function makeZip(entries) {
  const locals = []
  const central = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const raw = Buffer.from(entry.data ?? '')
    const method = entry.method ?? 8
    const compressed = method === 8 ? zlib.deflateRawSync(raw) : raw
    const crc = zlib.crc32(raw) >>> 0
    const flags = 0x0800 | (entry.encrypted ? 1 : 0)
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
    header.writeUInt32LE(entry.name.endsWith('/') ? 0x10 : 0, 38)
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

function tarHeader(name, size, type = '0', mtime = Math.floor(Date.now() / 1000)) {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100, 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write('0000000\0', 108, 8, 'ascii')
  header.write('0000000\0', 116, 8, 'ascii')
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  header.write(`${mtime.toString(8).padStart(11, '0')}\0`, 136, 12, 'ascii')
  header.fill(0x20, 148, 156)
  header.write(type, 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return header
}

function makeTar(files) {
  const parts = []
  for (const file of files) {
    const data = Buffer.from(file.data ?? '')
    parts.push(tarHeader(file.name, data.length, file.type ?? '0', file.mtime ?? 1700000000))
    parts.push(data)
    const padding = (512 - (data.length % 512)) % 512
    if (padding > 0) parts.push(Buffer.alloc(padding))
  }
  parts.push(Buffer.alloc(1024))
  return Buffer.concat(parts)
}

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-archive-'))
const workspace = path.join(tmp, 'workspace')
await fsp.mkdir(path.join(workspace, 'docs'), { recursive: true })
await fsp.mkdir(path.join(tmp, 'outside'), { recursive: true })
await fsp.writeFile(path.join(tmp, 'outside', 'keep.txt'), 'outside\n')
await fsp.writeFile(path.join(tmp, 'outside', 'escape.zip'), makeZip([{ name: 'outside.txt', data: 'outside\n' }]))

const zipBuffer = makeZip([
  { name: 'docs/hello.txt', data: 'hello archive\n' },
  { name: 'docs/page.html', data: '<!doctype html><title>inside</title><h1>inside</h1>\n', method: 0 },
  { name: 'docs/', data: '', method: 0 },
  { name: 'inner.docx', data: 'fake-docx-inner' },
  { name: '../escape.txt', data: 'path traversal stays in memory\n' },
  { name: 'locked.txt', data: 'encrypted bytes', method: 0, encrypted: true },
])
const tarBuffer = makeTar([
  { name: 'a.txt', data: 'tar a\n' },
  { name: 'dir/', data: '', type: '5' },
  { name: 'dir/b.md', data: '# tar markdown\n' },
  { name: 'inner.pptx', data: 'fake-pptx-inner' },
])
await fsp.writeFile(path.join(workspace, 'bundle.zip'), zipBuffer)
await fsp.writeFile(path.join(workspace, 'bundle.tar'), tarBuffer)
await fsp.writeFile(path.join(workspace, 'bundle.tar.gz'), zlib.gzipSync(tarBuffer))
await fsp.writeFile(path.join(workspace, 'note.txt.gz'), zlib.gzipSync(Buffer.from('single gzip file\n')))
await fsp.writeFile(path.join(workspace, 'legacy.7z'), Buffer.from('7z fake'))
await fsp.writeFile(path.join(workspace, 'broken.zip'), Buffer.from('not a zip file'))
await fsp.writeFile(path.join(workspace, 'notes.md'), '# not an archive\n')

process.env.DSH_HOME = tmp
const { apply } = await import('../index.js')

const port = await new Promise((resolve) => {
  const probe = net.createServer()
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)) })
})
const routes = []
const disposers = []
const fakeServer = http.createServer((req, res) => {
  const route = routes.find((item) => req.url === item.path || req.url.startsWith(item.path + '/') || req.url.startsWith(item.path + '?'))
  if (!route) { res.writeHead(404); res.end('no route'); return }
  Promise.resolve(route.handler(req, res)).catch((error) => {
    if (!res.headersSent) { res.writeHead(500); res.end(String(error)) } else res.destroy()
  })
})
await new Promise((resolve) => fakeServer.listen(0, '127.0.0.1', resolve))
const fakePort = fakeServer.address().port

let renderCall = null
let imageCall = null
const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const officeKit = {
  async convert(request) {
    renderCall = request
    return { pdf: Buffer.from('%PDF-1.4 fake conversion') }
  },
  async renderImages(request) {
    imageCall = request
    const page = Array.isArray(request.pages) ? request.pages[0] : 1
    return {
      images: [{ png: fakePng, width: 800, height: 1100, page }],
      pageCount: 3, dpi: request.dpi, missingFonts: [],
    }
  },
}
const attachmentStore = {
  async *readFileStream(ref, signal) {
    if (signal?.aborted) return
    yield ref.name === 'cards.zip' ? zipBuffer : Buffer.from('attachment archive bytes')
  },
}
const sessions = [{ sessionId: 's1', cwd: workspace }]
const ctx = {
  logger: { info: () => {}, warn: (...args) => console.warn('[warn]', ...args), error: console.error },
  effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose); return dispose },
  on() { return () => {} },
  get(name) {
    if (name === 'officeKit') return officeKit
    if (name === 'attachments') return attachmentStore
    return undefined
  },
  webServer: {
    protocol: 'http:', host: '127.0.0.1', port: fakePort,
    register(route) { routes.push(route); return () => { const index = routes.indexOf(route); if (index >= 0) routes.splice(index, 1) } },
    getOrigin() { return `http://127.0.0.1:${fakePort}` },
  },
  connection: {
    authenticatedUrl(base) { return `${base}/?token=test-owner-token` },
    admit(req) { return (req.headers.cookie ?? '').includes('owner=ok') ? { peer: { id: 'owner' } } : { rejection: 401 } },
    createPeer(options) { return { id: 'bridge-peer', options } },
    createSharedFetchHandler() { return { async fetch() { return Response.json({ type: 'server-response', result: { ok: true, value: null } }) } } },
  },
  typertGateway: { wireStream: { async open() { return (async function* () {})() } } },
  sessionController: { async list() { return { items: sessions } } },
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
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`)
}
async function request(pathname, { cookie: authCookie = cookie } = {}) {
  return fetch(base + pathname, { headers: authCookie ? { cookie: authCookie } : {}, signal: AbortSignal.timeout(8000) })
}
async function json(response) { return response.json().catch(() => ({})) }
const archiveUrl = (sessionId, rawPath) => `/m/api/sessions/${sessionId}/archive?path=${encodeURIComponent(rawPath)}`
const entryUrl = (sessionId, rawPath, index) => `/m/api/sessions/${sessionId}/archive-entry?path=${encodeURIComponent(rawPath)}&index=${index}`
const pageUrl = (sessionId, rawPath, index, page = 1) => `/m/api/sessions/${sessionId}/archive-page?path=${encodeURIComponent(rawPath)}&index=${index}&page=${page}`
const indexOf = (listing, target) => listing.entries.find((entry) => entry.path === target)?.index

// 1. ZIP listing and entry extraction
{
  const response = await request(archiveUrl('s1', 'bundle.zip'))
  const listing = await json(response)
  const hello = listing.entries?.find((entry) => entry.path === 'docs/hello.txt')
  const folder = listing.entries?.find((entry) => entry.path === 'docs/')
  const locked = listing.entries?.find((entry) => entry.path === 'locked.txt')
  check('ZIP listing returns entries', response.status === 200 && listing.format === 'zip'
    && listing.entryCount === 6 && listing.totalEntries === 6 && listing.truncated === false
    && hello?.size === Buffer.byteLength('hello archive\n') && hello?.dir === false
    && folder?.dir === true && locked?.encrypted === true, JSON.stringify({ status: response.status, format: listing.format, count: listing.entryCount }))

  const helloResponse = await request(entryUrl('s1', 'bundle.zip', hello.index))
  check('ZIP deflated text entry extracts', helloResponse.status === 200
    && helloResponse.headers.get('content-type') === 'text/plain; charset=utf-8'
    && (await helloResponse.text()) === 'hello archive\n')

  const htmlResponse = await request(entryUrl('s1', 'bundle.zip', indexOf(listing, 'docs/page.html')))
  check('ZIP HTML entry is served sandboxed', htmlResponse.status === 200
    && htmlResponse.headers.get('content-security-policy') === 'sandbox')

  const traversalResponse = await request(entryUrl('s1', 'bundle.zip', indexOf(listing, '../escape.txt')))
  check('archive traversal names stay in memory', traversalResponse.status === 200
    && (await traversalResponse.text()) === 'path traversal stays in memory\n'
    && !(await fsp.stat(path.join(tmp, 'escape.txt')).catch(() => null)))

  const lockedResponse = await request(entryUrl('s1', 'bundle.zip', locked.index))
  const lockedJson = await json(lockedResponse)
  check('encrypted ZIP entry is rejected', lockedResponse.status === 422 && lockedJson.code === 'encrypted')
  const folderResponse = await request(entryUrl('s1', 'bundle.zip', folder.index))
  check('ZIP directory entry is rejected', folderResponse.status === 400)
  const badIndex = await request(entryUrl('s1', 'bundle.zip', 99))
  check('missing archive entry returns 404', badIndex.status === 404)
  const invalidIndex = await request(entryUrl('s1', 'bundle.zip', 'abc'))
  check('invalid archive entry index is rejected', invalidIndex.status === 400)
}

// 2. TAR, TAR.GZ and single GZ
{
  const tarResponse = await request(archiveUrl('s1', 'bundle.tar'))
  const tarListing = await json(tarResponse)
  check('TAR listing returns entries', tarResponse.status === 200 && tarListing.format === 'tar'
    && tarListing.entryCount === 4 && tarListing.entries?.some((entry) => entry.path === 'dir/' && entry.dir)
    && tarListing.entries?.some((entry) => entry.path === 'dir/b.md' && !entry.dir))
  const tarEntry = await request(entryUrl('s1', 'bundle.tar', indexOf(tarListing, 'dir/b.md')))
  check('TAR entry extracts', tarEntry.status === 200 && (await tarEntry.text()) === '# tar markdown\n')

  const tgzResponse = await request(archiveUrl('s1', 'bundle.tar.gz'))
  const tgzListing = await json(tgzResponse)
  check('TAR.GZ listing decompresses and lists TAR', tgzResponse.status === 200
    && tgzListing.format === 'tar.gz' && tgzListing.entryCount === 4)
  const tgzEntry = await request(entryUrl('s1', 'bundle.tar.gz', indexOf(tgzListing, 'a.txt')))
  check('TAR.GZ entry extracts', tgzEntry.status === 200 && (await tgzEntry.text()) === 'tar a\n')

  const gzResponse = await request(archiveUrl('s1', 'note.txt.gz'))
  const gzListing = await json(gzResponse)
  check('GZ listing exposes the decompressed file', gzResponse.status === 200 && gzListing.format === 'gz'
    && gzListing.entryCount === 1 && gzListing.entries?.[0]?.path === 'note.txt')
  const gzEntry = await request(entryUrl('s1', 'note.txt.gz', 0))
  check('GZ entry extracts', gzEntry.status === 200 && (await gzEntry.text()) === 'single gzip file\n')
}

// 3. Attachment archives (chat file cards)
{
  const bytes = zipBuffer.length
  const query = `id=att-zip&name=cards.zip&bytes=${bytes}`
  const listingResponse = await request(`/m/api/sessions/s1/archive?${query}`)
  const listing = await json(listingResponse)
  check('attachment ZIP listing works', listingResponse.status === 200 && listing.format === 'zip'
    && listing.entryCount === 6)
  const entryResponse = await request(`/m/api/sessions/s1/archive-entry?${query}&index=${indexOf(listing, 'docs/hello.txt')}`)
  check('attachment ZIP entry extracts', entryResponse.status === 200 && (await entryResponse.text()) === 'hello archive\n')
}

// 4. Nested documents render through officeKit
{
  const listingResponse = await request(archiveUrl('s1', 'bundle.zip'))
  const listing = await json(listingResponse)
  const docxIndex = indexOf(listing, 'inner.docx')
  renderCall = null
  imageCall = null
  const pageResponse = await request(pageUrl('s1', 'bundle.zip', docxIndex, 2))
  check('archive Office entry renders page images', pageResponse.status === 200
    && pageResponse.headers.get('content-type') === 'image/png'
    && pageResponse.headers.get('x-document-page') === '2'
    && pageResponse.headers.get('x-document-page-count') === '3'
    && (Buffer.from(await pageResponse.arrayBuffer())).equals(fakePng)
    && imageCall?.extension === 'docx' && imageCall.pages?.[0] === 2,
  JSON.stringify({ status: pageResponse.status, extension: imageCall?.extension, pages: imageCall?.pages }))
  const sourceBytes = await imageCall.source.read(new AbortController().signal, 1024)
  check('archive Office page source returns the entry bytes',
    Buffer.from(sourceBytes.bytes).toString() === 'fake-docx-inner')

  const nonDoc = await request(pageUrl('s1', 'bundle.zip', indexOf(listing, 'docs/hello.txt'), 1))
  check('archive page rejects non-document entries', nonDoc.status === 400)
  const badPage = await request(pageUrl('s1', 'bundle.zip', docxIndex, 0))
  check('archive page rejects invalid page numbers', badPage.status === 400)
}

// 5. Unsupported and invalid archives
{
  const unsupported = await request(archiveUrl('s1', 'legacy.7z'))
  const unsupportedJson = await json(unsupported)
  check('unsupported 7Z returns a clear error', unsupported.status === 415
    && /7Z/u.test(unsupportedJson.error) && unsupportedJson.code === 'unsupported-format')
  const broken = await request(archiveUrl('s1', 'broken.zip'))
  check('broken ZIP is rejected', broken.status === 400 && (await json(broken)).code === 'invalid-archive')
  const nonArchive = await request(archiveUrl('s1', 'notes.md'))
  check('non-archive reference is rejected', nonArchive.status === 400)
  const outside = await request(archiveUrl('s1', '../outside/keep.txt'))
  check('archive reference outside workspace is rejected', outside.status === 403)
  const traversalOutside = await request(archiveUrl('s1', '../outside/escape.zip'))
  check('archive path traversal outside workspace is rejected', traversalOutside.status === 403)
  const missing = await request(archiveUrl('s1', 'missing.zip'))
  check('missing archive reference returns 404', missing.status === 404)
  const anonymous = await request(archiveUrl('s1', 'bundle.zip'), { cookie: '' })
  check('archive endpoints require a remote session', anonymous.status === 401)
}

for (const dispose of disposers.reverse()) { try { await dispose() } catch {} }
fakeServer.closeAllConnections?.()
await new Promise((resolve) => fakeServer.close(resolve))
await fsp.rm(tmp, { recursive: true, force: true })
console.log(failures === 0 ? 'ARCHIVE PREVIEW TEST DONE: all passed' : `ARCHIVE PREVIEW TEST DONE: ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
