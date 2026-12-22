// Focused test for markdown file-reference resolution/preview endpoints (no DSH runtime needed).
import http from 'node:http'
import net from 'node:net'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL } from 'node:url'

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-file-ref-'))
const workspace = path.join(tmp, 'workspace')
await fsp.mkdir(path.join(workspace, 'notes'), { recursive: true })
await fsp.mkdir(path.join(workspace, 'src'), { recursive: true })
await fsp.mkdir(path.join(workspace, 'docs'), { recursive: true })
await fsp.mkdir(path.join(workspace, 'folder'), { recursive: true })
await fsp.writeFile(path.join(workspace, 'notes', 'hello.md'), '# Hello\n\nfile reference fixture\n')
await fsp.writeFile(path.join(workspace, 'src', 'demo.js'), Array.from({ length: 30 }, (_, i) => `// line ${i + 1}`).join('\n') + '\n')
await fsp.writeFile(path.join(workspace, 'src', 'app.html'), '<!doctype html><title>fixture</title><h1>ok</h1>\n')
await fsp.writeFile(path.join(workspace, 'image.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>\n')
await fsp.writeFile(path.join(workspace, 'docs', 'my file.txt'), 'space path\n')
await fsp.writeFile(path.join(workspace, 'docs', 'literal%20name.txt'), 'literal percent name\n')
await fsp.writeFile(path.join(workspace, 'report.docx'), 'fake-docx-bytes')
await fsp.writeFile(path.join(workspace, 'report.pdf'), 'fake-pdf-bytes')
await fsp.writeFile(path.join(workspace, 'budget.xlsx'), 'fake-xlsx-bytes')
await fsp.writeFile(path.join(workspace, 'slides.pptx'), 'fake-pptx-bytes')
await fsp.writeFile(path.join(workspace, 'archive.bin'), Buffer.from([0, 1, 2, 3, 4]))
await fsp.writeFile(path.join(tmp, 'outside.txt'), 'outside secret\n')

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
let officeCall = null
let imageCall = null
const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const officeKit = {
  async convert(request) {
    officeCall = request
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
    if (ref.name === 'budget.xlsx') yield Buffer.from('fake-xlsx-bytes')
    else yield Buffer.from('fake-attachment-bytes')
  },
}
const workspaceChanges = {
  summary(sessionId, seq) {
    if (sessionId !== 's1' || seq !== 100) return undefined
    return {
      turn: 2, cwd: path.join(workspace), total: 3, added: 12, deleted: 4,
      snapshot: { before: 'before-tree', after: 'after-tree' },
      files: [
        { path: 'lan-remote/web/app.js', display: 'lan-remote/web/app.js', added: 9, deleted: 2 },
        { path: 'docs/notes.md', display: 'docs/notes.md', added: 3, deleted: 2 },
        { path: 'assets/logo.png', display: 'assets/logo.png', added: 0, deleted: 0, binary: true },
      ],
    }
  },
  async diff(sessionId, seq, index, signal) {
    if (sessionId !== 's1' || seq !== 100 || index !== 0 || signal.aborted) return undefined
    return {
      kind: 'text', path: 'lan-remote/web/app.js', display: 'lan-remote/web/app.js',
      before: true, after: true, coarse: false,
      hunks: [{
        oldStart: 10, oldLines: 4, newStart: 10, newLines: 5,
        lines: [' context', '-old line', '+new line', '+added line', ' context'],
      }],
    }
  },
}
const sessions = [
  { sessionId: 's1', cwd: workspace },
  { sessionId: 's2', cwd: '' },
]
const ctx = {
  logger: { info: () => {}, warn: (...a) => console.warn('[warn]', ...a), error: console.error },
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
  on() { return () => {} },
  get(name) {
    if (name === 'officeKit') return officeKit
    if (name === 'attachments') return attachmentStore
    if (name === 'workspaceChanges') return workspaceChanges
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
async function request(pathname, { cookie: authCookie = cookie } = {}) {
  return fetch(base + pathname, { headers: authCookie ? { cookie: authCookie } : {}, signal: AbortSignal.timeout(8000) })
}
async function json(res) { return res.json().catch(() => ({})) }
const ref = (sessionId, rawPath) => `/m/api/sessions/${sessionId}/reference?path=${encodeURIComponent(rawPath)}`
const rawFile = (sessionId, rawPath) => `/m/api/sessions/${sessionId}/reference-file?path=${encodeURIComponent(rawPath)}`
const officeFile = (sessionId, rawPath) => `/m/api/sessions/${sessionId}/reference-office?path=${encodeURIComponent(rawPath)}`
const documentPage = (sessionId, rawPath, page = 1) => `/m/api/sessions/${sessionId}/reference-document-page?path=${encodeURIComponent(rawPath)}&page=${page}`
const attachmentPage = (sessionId, id, name, bytes, page = 1) => `/m/api/sessions/${sessionId}/document-page?id=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}&bytes=${bytes}&page=${page}`

// 1. metadata + raw content for workspace-relative references
{
  const metaRes = await request(ref('s1', 'notes/hello.md'))
  const meta = await json(metaRes)
  check('relative reference metadata resolves', metaRes.status === 200 && meta.name === 'hello.md'
    && meta.path === 'notes/hello.md' && meta.bytes === Buffer.byteLength('# Hello\n\nfile reference fixture\n')
    && meta.mime === 'text/plain; charset=utf-8', JSON.stringify(meta))
  const fileRes = await request(rawFile('s1', 'notes/hello.md'))
  const text = await fileRes.text()
  check('relative reference serves bytes', fileRes.status === 200 && text === '# Hello\n\nfile reference fixture\n'
    && fileRes.headers.get('content-type') === 'text/plain; charset=utf-8'
    && fileRes.headers.get('cache-control') === 'private, no-store', `${fileRes.status} ${fileRes.headers.get('content-type')}`)

  const space = await request(rawFile('s1', 'docs/my file.txt'))
  check('URL-encoded spaced reference resolves', space.status === 200 && (await space.text()) === 'space path\n')
  const literalPercent = await request(rawFile('s1', 'docs/literal%20name.txt'))
  check('literal percent text in filename is not double-decoded', literalPercent.status === 200 && (await literalPercent.text()) === 'literal percent name\n')
  const spacedFileUrl = pathToFileURL(path.join(workspace, 'docs', 'my file.txt')).href
  const spacedUrlRes = await request(rawFile('s1', spacedFileUrl))
  check('file:// URL with percent-encoded space resolves', spacedUrlRes.status === 200 && (await spacedUrlRes.text()) === 'space path\n')
  const angle = await request(rawFile('s1', '<notes/hello.md>'))
  check('angle-bracket reference resolves', angle.status === 200 && (await angle.text()).startsWith('# Hello'))
}

// 2. absolute paths, file:// URLs and line suffixes
{
  const absolute = path.join(workspace, 'src', 'demo.js')
  const absRes = await request(rawFile('s1', absolute))
  check('absolute path inside workspace resolves', absRes.status === 200 && (await absRes.text()).includes('// line 30'))
  const fileUrl = pathToFileURL(absolute).href
  const urlRes = await request(rawFile('s1', fileUrl))
  check('file:// URL resolves', urlRes.status === 200 && (await urlRes.text()).includes('// line 1'))

  const hashMeta = await request(ref('s1', 'src/demo.js#L12-L18'))
  const hashJson = await json(hashMeta)
  check('hash line suffix is stripped for metadata', hashMeta.status === 200 && hashJson.path === 'src/demo.js'
    && hashJson.bytes === Buffer.byteLength(Array.from({ length: 30 }, (_, i) => `// line ${i + 1}`).join('\n') + '\n'), JSON.stringify(hashJson))
  const hashRaw = await request(rawFile('s1', 'src/demo.js#L12'))
  check('hash line suffix serves the underlying file', hashRaw.status === 200 && (await hashRaw.text()).includes('// line 1'))
  const colonRaw = await request(rawFile('s1', 'src/demo.js:12'))
  check('colon line suffix serves the underlying file', colonRaw.status === 200 && (await colonRaw.text()).includes('// line 1'))

  const winStyle = path.join(workspace, 'src', 'demo.js')
  if (process.platform === 'win32') {
    const withLine = `${winStyle}:12`
    const winRes = await request(rawFile('s1', withLine))
    check('Windows drive path with colon line suffix resolves', winRes.status === 200 && (await winRes.text()).includes('// line 1'))
  }
}

// 3. content types and security headers
{
  const html = await request(rawFile('s1', 'src/app.html'))
  check('HTML reference is served sandboxed', html.status === 200
    && html.headers.get('content-type') === 'text/html; charset=utf-8'
    && html.headers.get('content-security-policy') === 'sandbox')
  const svg = await request(rawFile('s1', 'image.svg'))
  check('SVG reference is served sandboxed', svg.status === 200
    && svg.headers.get('content-type') === 'image/svg+xml'
    && svg.headers.get('content-security-policy') === 'sandbox')
  const binary = await request(rawFile('s1', 'archive.bin'))
  check('binary reference is served as octet-stream', binary.status === 200
    && binary.headers.get('content-type') === 'application/octet-stream'
    && Buffer.from(await binary.arrayBuffer()).equals(Buffer.from([0, 1, 2, 3, 4])))
}

// 4. rejection paths
{
  check('reference endpoints require a remote session', (await request(ref('s1', 'notes/hello.md'), { cookie: '' })).status === 401)
  const missing = await request(ref('s1', 'notes/missing.md'))
  check('missing reference returns 404', missing.status === 404 && (await json(missing)).error === '引用文件不存在')
  const directory = await request(ref('s1', 'folder'))
  check('directory reference is rejected', directory.status === 400)
  const traversal = await request(ref('s1', '../outside.txt'))
  check('relative traversal outside workspace is rejected', traversal.status === 403)
  const encodedTraversal = await request('/m/api/sessions/s1/reference?path=%2e%2e%2foutside.txt')
  check('encoded traversal outside workspace is rejected', encodedTraversal.status === 403)
  const absoluteOutside = await request(rawFile('s1', path.join(tmp, 'outside.txt')))
  check('absolute path outside workspace is rejected', absoluteOutside.status === 403)
  const scheme = await request(ref('s1', 'https://example.com/file.txt'))
  check('non-file URL scheme is rejected', scheme.status === 400)
  const unknownSession = await request(ref('missing-session', 'notes/hello.md'))
  check('unknown session returns 404', unknownSession.status === 404)
  const noCwd = await request(ref('s2', 'notes/hello.md'))
  check('session without workspace is rejected', noCwd.status === 400)
}

// 5. Office conversion via the shared officeKit
{
  const response = await request(officeFile('s1', 'report.docx'))
  const body = Buffer.from(await response.arrayBuffer())
  check('Office reference converts through officeKit', response.status === 200
    && response.headers.get('content-type') === 'application/pdf'
    && body.equals(Buffer.from('%PDF-1.4 fake conversion')) && officeCall?.extension === 'docx'
    && officeCall?.source?.bytes === Buffer.byteLength('fake-docx-bytes'), JSON.stringify({ status: response.status, extension: officeCall?.extension }))
  const bytes = await officeCall.source.read(new AbortController().signal, 1024)
  check('Office source reader returns workspace bytes', Buffer.from(bytes.bytes).toString() === 'fake-docx-bytes')
  const nonOffice = await request(officeFile('s1', 'notes/hello.md'))
  check('non-Office reference rejected by office endpoint', nonOffice.status === 400)
}

// 5b. Mobile-friendly document page images (Word, PowerPoint, Excel, PDF)
{
  imageCall = null
  const docx = await request(documentPage('s1', 'report.docx', 2))
  const docxBody = Buffer.from(await docx.arrayBuffer())
  check('Word reference renders the requested page as PNG', docx.status === 200
    && docx.headers.get('content-type') === 'image/png'
    && docx.headers.get('x-document-page') === '2'
    && docx.headers.get('x-document-page-count') === '3'
    && docx.headers.get('x-document-width') === '800'
    && docx.headers.get('x-document-height') === '1100'
    && docxBody.equals(fakePng)
    && imageCall?.extension === 'docx' && Array.isArray(imageCall.pages)
    && imageCall.pages.length === 1 && imageCall.pages[0] === 2
    && imageCall.maxImages === 1 && imageCall.maxPixels > 0 && imageCall.maxBytes > 0,
  JSON.stringify({ status: docx.status, extension: imageCall?.extension, pages: imageCall?.pages }))
  const docxBytes = await imageCall.source.read(new AbortController().signal, 1024)
  check('Word page source reader returns workspace bytes', Buffer.from(docxBytes.bytes).toString() === 'fake-docx-bytes')

  imageCall = null
  const pdf = await request(documentPage('s1', 'report.pdf', 1))
  check('PDF reference renders directly through the image renderer', pdf.status === 200
    && pdf.headers.get('content-type') === 'image/png'
    && imageCall?.extension === 'pdf' && imageCall.pages?.[0] === 1,
  JSON.stringify({ status: pdf.status, extension: imageCall?.extension }))

  officeCall = null
  imageCall = null
  const xlsx = await request(documentPage('s1', 'budget.xlsx', 1))
  check('Excel reference converts to PDF and renders the page image', xlsx.status === 200
    && xlsx.headers.get('content-type') === 'image/png'
    && officeCall?.extension === 'xlsx' && imageCall?.extension === 'pdf'
    && imageCall.pages?.[0] === 1, JSON.stringify({ status: xlsx.status, convert: officeCall?.extension, render: imageCall?.extension }))
  const xlsxPdf = await imageCall.source.read(new AbortController().signal, 4096)
  check('Excel render source is the converted PDF', Buffer.from(xlsxPdf.bytes).toString().startsWith('%PDF-1.4'))

  officeCall = null
  imageCall = null
  const pptx = await request(attachmentPage('s1', 'att-1', 'slides.pptx', Buffer.byteLength('fake-pptx-bytes'), 1))
  check('PowerPoint attachment renders the requested page as PNG', pptx.status === 200
    && pptx.headers.get('content-type') === 'image/png'
    && imageCall?.extension === 'pptx' && imageCall.pages?.[0] === 1
    && imageCall.source?.bytes === Buffer.byteLength('fake-pptx-bytes'),
  JSON.stringify({ status: pptx.status, extension: imageCall?.extension }))
  const pptxBytes = await imageCall.source.read(new AbortController().signal, 1024)
  check('PowerPoint attachment source reader returns attachment bytes',
    Buffer.from(pptxBytes.bytes).toString() === 'fake-attachment-bytes')

  officeCall = null
  imageCall = null
  const xlsxAttachment = await request(attachmentPage('s1', 'att-2', 'budget.xlsx', Buffer.byteLength('fake-xlsx-bytes'), 2))
  check('Excel attachment converts and renders its page', xlsxAttachment.status === 200
    && officeCall?.extension === 'xlsx' && imageCall?.extension === 'pdf' && imageCall.pages?.[0] === 2)

  check('document page endpoints require a remote session',
    (await request(documentPage('s1', 'report.docx', 1), { cookie: '' })).status === 401
    && (await request(attachmentPage('s1', 'att-1', 'slides.pptx', Buffer.byteLength('fake-pptx-bytes')), { cookie: '' })).status === 401)
  check('invalid page coordinates are rejected',
    (await request(`/m/api/sessions/s1/reference-document-page?path=report.docx&page=0`)).status === 400
    && (await request(`/m/api/sessions/s1/reference-document-page?path=report.docx&page=abc`)).status === 400
    && (await request(`/m/api/sessions/s1/document-page?id=att-1&name=slides.pptx&bytes=15&page=-1`)).status === 400)
  check('non-document references are rejected by the page endpoint',
    (await request(documentPage('s1', 'notes/hello.md', 1))).status === 400)
  check('document page reference authorization matches other references',
    (await request(documentPage('s1', '../outside.txt', 1))).status === 403
    && (await request(documentPage('s1', 'missing.pdf', 1))).status === 404)
}

// 6. Turn workspace changes served by the Host workspaceChanges service
{
  const summaryRes = await request('/m/api/sessions/s1/changes-summary?seq=100')
  const summary = await json(summaryRes)
  check('change summary is served with counts and files', summaryRes.status === 200
    && summary.turn === 2 && summary.total === 3 && summary.added === 12 && summary.deleted === 4
    && summary.files?.length === 3 && summary.files[2].binary === true
    && summary.files[0].display === 'lan-remote/web/app.js', JSON.stringify(summary))
  check('change summary hides host cwd and snapshot ids', !Object.hasOwn(summary, 'cwd') && !Object.hasOwn(summary, 'snapshot'))

  const diffRes = await request('/m/api/sessions/s1/changes-diff?seq=100&index=0')
  const diff = await json(diffRes)
  check('change diff is served with hunks', diffRes.status === 200 && diff.kind === 'text'
    && diff.hunks?.[0]?.oldStart === 10 && diff.hunks[0].lines.includes('+new line'), JSON.stringify(diff))

  check('changes endpoints require a remote session', (await request('/m/api/sessions/s1/changes-summary?seq=100', { cookie: '' })).status === 401)
  check('invalid change coordinates are rejected', (await request('/m/api/sessions/s1/changes-summary?seq=abc')).status === 400)
  check('missing change coordinates are rejected', (await request('/m/api/sessions/s1/changes-diff?seq=100')).status === 400)
  check('missing change summary returns 404', (await request('/m/api/sessions/s1/changes-summary?seq=999')).status === 404)
  check('missing change diff returns 404', (await request('/m/api/sessions/s1/changes-diff?seq=100&index=9')).status === 404)
}

for (const dispose of disposers.reverse()) { try { await dispose() } catch {} }
fakeServer.closeAllConnections?.()
await new Promise((resolve) => fakeServer.close(resolve))
await fsp.rm(tmp, { recursive: true, force: true })
console.log(failures === 0 ? 'FILE REFERENCE TEST DONE: all passed' : `FILE REFERENCE TEST DONE: ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
