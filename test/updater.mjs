// Self-update tests: semver selection, release/tag/branch discovery, verified
// archive installation, preservation of non-package files and failure rollback.
import assert from 'node:assert/strict'
import http from 'node:http'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { createPluginUpdater, compareSemver, parseSemver, repositorySlug, UpdateError } from '../updater.js'

function tarHeader(name, size) {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100, 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write('0000000\0', 108, 8, 'ascii')
  header.write('0000000\0', 116, 8, 'ascii')
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  header.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136, 12, 'ascii')
  header.fill(0x20, 148, 156)
  header.write('0', 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return header
}

function makeTarGz(files, root = 'DshLink-test') {
  const chunks = []
  for (const [relative, content] of Object.entries(files)) {
    const bytes = Buffer.from(content)
    chunks.push(tarHeader(`${root}/${relative}`, bytes.length))
    chunks.push(bytes)
    const padding = (512 - (bytes.length % 512)) % 512
    if (padding > 0) chunks.push(Buffer.alloc(padding))
  }
  chunks.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(chunks))
}

async function startServer(routes) {
  const requests = []
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    requests.push(url.pathname)
    const route = routes[url.pathname]
    if (route === undefined) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ message: 'not found' }))
      return
    }
    if (Buffer.isBuffer(route)) {
      res.writeHead(200, { 'content-type': 'application/gzip', 'content-length': route.length })
      res.end(route)
      return
    }
    const body = Buffer.from(JSON.stringify(route))
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': body.length })
    res.end(body)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  return { base, requests, close: () => new Promise((resolve) => server.close(resolve)) }
}

const manifestV102 = {
  name: 'dshlink',
  version: '1.0.2',
  repository: { type: 'git', url: 'git+https://github.com/Z2IRIM/DshLink.git' },
  type: 'module',
  exports: { '.': './index.js' },
  files: ['index.js', 'client.js', 'cordis.patch.yml', 'updater.js', 'archive-preview.js', 'docs', 'web', 'z.txt'],
  dsh: { bundle: { patch: './cordis.patch.yml' } },
}

const manifestV110 = { ...manifestV102, version: '1.1.0' }

function updatedFiles(version = '1.1.0', manifest = manifestV110) {
  return {
    'package.json': JSON.stringify(manifest, null, 2),
    'index.js': `export const version = '${version}'\n`,
    'client.js': `// client ${version}\n`,
    'cordis.patch.yml': '- insert: []\n',
    'updater.js': '// updated updater\n',
    'archive-preview.js': '// updated archive preview\n',
    'README.md': `# DshLink ${version}\n`,
    'docs/new.md': `# new docs ${version}\n`,
    'web/app.js': `// web ${version}\n`,
    'z.txt': `z ${version}\n`,
    'test/ignored.js': 'must not be installed\n',
    'preview/ignored.txt': 'must not be installed\n',
    '.git/config': 'must not be installed\n',
  }
}

async function writeRoot(version = '1.0.2', manifest = manifestV102) {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'dshlink-updater-test-'))
  await fsp.mkdir(path.join(root, 'docs'), { recursive: true })
  await fsp.mkdir(path.join(root, 'preview'), { recursive: true })
  await fsp.mkdir(path.join(root, '.git'), { recursive: true })
  await fsp.writeFile(path.join(root, 'package.json'), JSON.stringify(manifest, null, 2))
  await fsp.writeFile(path.join(root, 'index.js'), `export const version = '${version}'\n`)
  await fsp.writeFile(path.join(root, 'client.js'), `// old client ${version}\n`)
  await fsp.writeFile(path.join(root, 'cordis.patch.yml'), '- insert: []\n')
  await fsp.writeFile(path.join(root, 'updater.js'), '// old updater\n')
  await fsp.writeFile(path.join(root, 'archive-preview.js'), '// old archive preview\n')
  await fsp.writeFile(path.join(root, 'README.md'), '# old readme\n')
  await fsp.writeFile(path.join(root, 'docs/old.md'), 'old docs\n')
  await fsp.writeFile(path.join(root, 'preview/keep.txt'), 'local preview\n')
  await fsp.writeFile(path.join(root, '.git/config'), '[core]\n')
  await fsp.writeFile(path.join(root, 'local-note.txt'), 'keep me\n')
  return root
}

{
  const v = parseSemver('v1.2.3-beta.2+build.7')
  assert.equal(v.major, 1)
  assert.deepEqual(v.prerelease, ['beta', '2'])
  assert.equal(parseSemver('release-1.2.3'), null)
  assert.equal(compareSemver(parseSemver('1.2.3'), parseSemver('1.2.3-beta.9')), 1)
  assert.equal(compareSemver(parseSemver('1.2.3-beta.2'), parseSemver('1.2.3-beta.10')), -1)
  assert.equal(compareSemver(parseSemver('1.2.3-beta'), parseSemver('1.2.3-beta.1')), -1)
  assert.equal(repositorySlug({ repository: { url: 'git+https://github.com/Z2IRIM/DshLink.git' } }), 'Z2IRIM/DshLink')
  console.log('PASS semver and repository parsing')
}

{
  const v110Archive = makeTarGz(updatedFiles(), 'DshLink-111')
  const routes = {
    '/api/repos/Z2IRIM/DshLink': { default_branch: 'main' },
    '/api/repos/Z2IRIM/DshLink/releases': [
      { tag_name: 'v1.1.0', draft: false, prerelease: false, html_url: 'https://github.com/Z2IRIM/DshLink/releases/tag/v1.1.0', published_at: '2026-12-22T20:00:00Z', body: 'Update notes' },
      { tag_name: 'v1.2.0-beta.1', draft: false, prerelease: true, html_url: 'https://github.com/Z2IRIM/DshLink/releases/tag/v1.2.0-beta.1', published_at: '2026-12-22T21:00:00Z', body: 'beta notes' },
      { tag_name: 'v1.0.0', draft: false, prerelease: false, html_url: 'https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.0', published_at: '2026-12-20T20:00:00Z', body: 'old' },
    ],
    '/api/repos/Z2IRIM/DshLink/tags': [{ name: 'v1.1.0' }, { name: 'v1.0.1' }],
    '/raw/Z2IRIM/DshLink/main/package.json': manifestV110,
    '/download/Z2IRIM/DshLink/tar.gz/refs/tags/v1.1.0': v110Archive,
  }
  const server = await startServer(routes)
  try {
    const root = await writeRoot()
    const updater = createPluginUpdater({
      rootDir: root,
      apiBaseUrl: `${server.base}/api`,
      rawBaseUrl: `${server.base}/raw`,
      downloadBaseUrl: `${server.base}/download`,
      cacheTtlMs: 0,
    })
    const checked = await updater.check({ force: true })
    assert.equal(checked.currentVersion, '1.0.2')
    assert.equal(checked.latestVersion, '1.1.0')
    assert.equal(checked.available, true)
    assert.equal(checked.source, 'release')
    assert.equal(checked.notes, 'Update notes')
    console.log('PASS update check selects newest stable release')

    const applied = await updater.apply({ expectedVersion: '1.1.0' })
    assert.equal(applied.updated, true)
    assert.equal(applied.fromVersion, '1.0.2')
    assert.equal(applied.toVersion, '1.1.0')
    assert.equal(applied.restartRequired, true)
    assert.equal(JSON.parse(await fsp.readFile(path.join(root, 'package.json'), 'utf8')).version, '1.1.0')
    assert.equal(await fsp.readFile(path.join(root, 'index.js'), 'utf8'), "export const version = '1.1.0'\n")
    assert.equal(await fsp.readFile(path.join(root, 'README.md'), 'utf8'), '# DshLink 1.1.0\n')
    assert.equal(await fsp.readFile(path.join(root, 'docs/new.md'), 'utf8'), '# new docs 1.1.0\n')
    assert.equal(await fsp.readFile(path.join(root, 'docs/old.md'), 'utf8'), 'old docs\n')
    assert.equal(await fsp.readFile(path.join(root, 'local-note.txt'), 'utf8'), 'keep me\n')
    assert.equal(await fsp.readFile(path.join(root, 'preview/keep.txt'), 'utf8'), 'local preview\n')
    assert.equal(await fsp.readFile(path.join(root, '.git/config'), 'utf8'), '[core]\n')
    await assert.rejects(fsp.access(path.join(root, 'test/ignored.js')))
    await assert.rejects(fsp.access(path.join(root, 'preview/ignored.txt')))
    const leftovers = (await fsp.readdir(root)).filter((name) => name.includes('.dshlink-update-'))
    assert.deepEqual(leftovers, [])
    console.log('PASS archive installs managed files and preserves non-package files')

    const after = await updater.check({ force: true })
    assert.equal(after.currentVersion, '1.1.0')
    assert.equal(after.latestVersion, '1.1.0')
    assert.equal(after.available, false)
    console.log('PASS re-check reports current version after update')
  } finally {
    await server.close()
  }
}

{
  // The default branch can advertise a version before a release is published.
  const branchArchive = makeTarGz(updatedFiles('2.0.0', { ...manifestV102, version: '2.0.0' }), 'DshLink-branch')
  const routes = {
    '/api/repos/Z2IRIM/DshLink': { default_branch: 'main' },
    '/api/repos/Z2IRIM/DshLink/releases': [],
    '/api/repos/Z2IRIM/DshLink/tags': [],
    '/raw/Z2IRIM/DshLink/main/package.json': { ...manifestV102, version: '2.0.0' },
    '/download/Z2IRIM/DshLink/tar.gz/refs/heads/main': branchArchive,
  }
  const server = await startServer(routes)
  try {
    const root = await writeRoot()
    const updater = createPluginUpdater({
      rootDir: root,
      apiBaseUrl: `${server.base}/api`,
      rawBaseUrl: `${server.base}/raw`,
      downloadBaseUrl: `${server.base}/download`,
      cacheTtlMs: 0,
    })
    const checked = await updater.check({ force: true })
    assert.equal(checked.latestVersion, '2.0.0')
    assert.equal(checked.source, 'branch')
    const applied = await updater.apply({ expectedVersion: 'v2.0.0' })
    assert.equal(applied.updated, true)
    assert.equal(applied.toVersion, '2.0.0')
    assert.match(server.requests.join('\n'), /\/download\/Z2IRIM\/DshLink\/tar\.gz\/refs\/heads\/main/)
    assert.equal(JSON.parse(await fsp.readFile(path.join(root, 'package.json'), 'utf8')).version, '2.0.0')
    console.log('PASS default-branch version is discovered and installed')
  } finally {
    await server.close()
  }
}

{
  // A write failure after some files were replaced must restore every original.
  const badArchive = makeTarGz(updatedFiles(), 'DshLink-rollback')
  const routes = {
    '/api/repos/Z2IRIM/DshLink': { default_branch: 'main' },
    '/api/repos/Z2IRIM/DshLink/releases': [
      { tag_name: 'v1.1.0', draft: false, prerelease: false, html_url: '', published_at: null, body: '' },
    ],
    '/api/repos/Z2IRIM/DshLink/tags': [{ name: 'v1.1.0' }],
    '/raw/Z2IRIM/DshLink/main/package.json': manifestV110,
    '/download/Z2IRIM/DshLink/tar.gz/refs/tags/v1.1.0': badArchive,
  }
  const server = await startServer(routes)
  try {
    const root = await writeRoot()
    await fsp.mkdir(path.join(root, 'z.txt'))
    const updater = createPluginUpdater({
      rootDir: root,
      apiBaseUrl: `${server.base}/api`,
      rawBaseUrl: `${server.base}/raw`,
      downloadBaseUrl: `${server.base}/download`,
      cacheTtlMs: 0,
    })
    await assert.rejects(
      updater.apply({ expectedVersion: '1.1.0' }),
      (error) => error instanceof UpdateError && error.code === 'apply-failed',
    )
    assert.equal(await fsp.readFile(path.join(root, 'index.js'), 'utf8'), "export const version = '1.0.2'\n")
    assert.equal(JSON.parse(await fsp.readFile(path.join(root, 'package.json'), 'utf8')).version, '1.0.2')
    assert.equal(await fsp.readFile(path.join(root, 'README.md'), 'utf8'), '# old readme\n')
    await assert.rejects(fsp.access(path.join(root, 'docs/new.md')))
    console.log('PASS failed install rolls back replaced files')
  } finally {
    await server.close()
  }
}

{
  // A package whose version does not match the checked tag is refused untouched.
  const wrongArchive = makeTarGz(updatedFiles('9.9.9', { ...manifestV102, version: '9.9.9' }), 'DshLink-wrong')
  const routes = {
    '/api/repos/Z2IRIM/DshLink': { default_branch: 'main' },
    '/api/repos/Z2IRIM/DshLink/releases': [
      { tag_name: 'v1.1.0', draft: false, prerelease: false, html_url: '', published_at: null, body: '' },
    ],
    '/api/repos/Z2IRIM/DshLink/tags': [{ name: 'v1.1.0' }],
    '/raw/Z2IRIM/DshLink/main/package.json': manifestV110,
    '/download/Z2IRIM/DshLink/tar.gz/refs/tags/v1.1.0': wrongArchive,
  }
  const server = await startServer(routes)
  try {
    const root = await writeRoot()
    const updater = createPluginUpdater({
      rootDir: root,
      apiBaseUrl: `${server.base}/api`,
      rawBaseUrl: `${server.base}/raw`,
      downloadBaseUrl: `${server.base}/download`,
      cacheTtlMs: 0,
    })
    await assert.rejects(
      updater.apply({ expectedVersion: '1.1.0' }),
      (error) => error instanceof UpdateError && error.code === 'version-mismatch',
    )
    assert.equal(await fsp.readFile(path.join(root, 'index.js'), 'utf8'), "export const version = '1.0.2'\n")
    assert.equal(JSON.parse(await fsp.readFile(path.join(root, 'package.json'), 'utf8')).version, '1.0.2')
    console.log('PASS version-mismatched archive is rejected without changes')
  } finally {
    await server.close()
  }
}

console.log('UPDATER TESTS PASSED')
