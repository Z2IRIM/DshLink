/**
 * DshLink self-update.
 *
 * Resolves the newest version published by the project repository (GitHub
 * Releases, Git tags and the default branch manifest), then installs that
 * version's source archive over the running package's managed files.
 *
 * Only files selected by the archive's own package.json `files` list (plus the
 * root manifest and project documents) are written. User data lives under
 * $DSH_HOME and is never touched; repository metadata, tests and preview files
 * are left alone. Every write is backed up in memory and rolled back if a later
 * write fails.
 */
import fsp from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { inspectArchive, extractArchiveEntry, ArchiveError } from './archive-preview.js'

const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024
const MAX_HTTP_JSON_BYTES = 2 * 1024 * 1024
const MAX_MANIFEST_BYTES = 512 * 1024
const MAX_ARCHIVE_ENTRIES = 5000
const MAX_ARCHIVE_ENTRY_BYTES = 50 * 1024 * 1024
const MAX_CHECK_TIMEOUT_MS = 20000
const MAX_DOWNLOAD_TIMEOUT_MS = 60000
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000
const MAX_NOTES_CHARS = 4000

export class UpdateError extends Error {
  constructor(code, message, { status = 500, cause } = {}) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'UpdateError'
    this.code = code
    this.status = status
  }
}

// ───────────────────────────── semver ─────────────────────────────

export function parseSemver(input) {
  const match = /^[vV]?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/u.exec(String(input ?? '').trim())
  if (!match) return null
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])
  if (![major, minor, patch].every(Number.isSafeInteger)) return null
  const prerelease = match[4] === undefined ? [] : match[4].split('.')
  if (prerelease.some((part) => part === '' || !/^[0-9A-Za-z-]+$/u.test(part))) return null
  return { major, minor, patch, prerelease, raw: String(input).trim() }
}

function normalizeVersionText(version, prerelease) {
  return `${version.major}.${version.minor}.${version.patch}${prerelease.length > 0 ? `-${prerelease.join('.')}` : ''}`
}

export function compareSemver(left, right) {
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] < right[key] ? -1 : 1
  }
  const a = left.prerelease
  const b = right.prerelease
  if (a.length === 0 && b.length === 0) return 0
  if (a.length === 0) return 1
  if (b.length === 0) return -1
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (i >= a.length) return -1
    if (i >= b.length) return 1
    const x = a[i]
    const y = b[i]
    if (x === y) continue
    const xNumeric = /^\d+$/u.test(x)
    const yNumeric = /^\d+$/u.test(y)
    if (xNumeric && yNumeric) {
      const dx = Number(x)
      const dy = Number(y)
      if (dx !== dy) return dx < dy ? -1 : 1
      continue
    }
    if (xNumeric !== yNumeric) return xNumeric ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

// ───────────────────────────── helpers ─────────────────────────────

export function repositorySlug(manifest) {
  const raw = typeof manifest?.repository === 'string'
    ? manifest.repository
    : manifest?.repository?.url
  if (typeof raw !== 'string') return null
  const match = /github\.com[/:]([^/\s]+)\/([^/\s#?]+?)(?:\.git)?(?:[#?].*)?$/iu.exec(raw.trim())
  return match ? `${match[1]}/${match[2]}` : null
}

function normalizeRepository(value) {
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/u.exec(String(value ?? '').trim())
  if (!match) throw new UpdateError('config', '无法确定 DshLink 的 GitHub 仓库')
  return `${match[1]}/${match[2]}`
}

function joinUrl(base, ...parts) {
  return `${String(base).replace(/\/+$/u, '')}/${parts.map((part) => String(part).replace(/^\/+|\/+$/gu, '')).join('/')}`
}

function encodePath(value) {
  return String(value).split('/').map(encodeURIComponent).join('/')
}

function isManagedRepositoryPath(relative) {
  return /^(?:\.git|\.github|node_modules)(?:\/|$)/u.test(relative)
}

function normalizeFileSpec(spec) {
  return String(spec).replace(/\\/gu, '/').replace(/^\.\/+/u, '').replace(/^\/+/u, '').replace(/\/+$/u, '')
}

function globToRegExp(pattern) {
  let source = '^'
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i]
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        i += 1
        if (pattern[i + 1] === '/') i += 1
        source += '.*'
      } else {
        source += '[^/]*'
      }
    } else if (char === '?') {
      source += '[^/]'
    } else {
      source += char.replace(/[|\\{}()[\]^$+*?.]/gu, '\\$&')
    }
  }
  return new RegExp(`${source}$`, 'u')
}

function matchesFileSpec(relative, spec) {
  const pattern = normalizeFileSpec(spec)
  if (pattern === '') return false
  if (!/[*?]/u.test(pattern)) return relative === pattern || relative.startsWith(`${pattern}/`)
  return globToRegExp(pattern).test(relative)
}

function managedPathPredicate(manifest) {
  const listed = Array.isArray(manifest.files)
    ? manifest.files.filter((entry) => typeof entry === 'string' && entry.trim() !== '')
    : []
  const patterns = listed.length > 0
    ? listed.map(normalizeFileSpec)
    : []
  const documents = ['README.md', 'README.en.md', 'CHANGELOG.md', 'LICENSE']
  return (relative) => {
    if (relative === 'package.json') return true
    if (isManagedRepositoryPath(relative)) return false
    if (documents.includes(relative)) return true
    if (patterns.length === 0) {
      return !/^(?:test|preview|\.dockerignore|\.editorconfig|\.gitignore)(?:\/|$)/u.test(relative)
    }
    return patterns.some((pattern) => matchesFileSpec(relative, pattern))
  }
}

function isInside(root, target) {
  const relative = path.relative(root, target)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function resolveInside(root, relative) {
  const target = path.resolve(root, ...relative.split('/'))
  if (!isInside(root, target)) {
    throw new UpdateError('invalid-archive', `更新包包含不安全的路径：${relative}`)
  }
  return target
}

function archiveRelativePath(entryPath, prefix) {
  if (typeof entryPath !== 'string' || !entryPath.startsWith(prefix)) {
    throw new UpdateError('invalid-archive', '更新包目录结构不符合预期')
  }
  const relative = entryPath.slice(prefix.length)
  if (relative === '' || relative.endsWith('/')) return null
  if (relative.includes('\\') || relative.startsWith('/')
    || relative.split('/').some((part) => part === '' || part === '.' || part === '..')) {
    throw new UpdateError('invalid-archive', `更新包包含不安全的路径：${entryPath}`)
  }
  return relative
}

async function readResponseBuffer(response, maxBytes, label) {
  const declared = Number(response.headers?.get?.('content-length') ?? Number.NaN)
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new UpdateError('too-large', `${label}超过大小限制（${Math.round(maxBytes / 1024 / 1024)} MB）`, { status: 413 })
  }
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.byteLength > maxBytes) {
    throw new UpdateError('too-large', `${label}超过大小限制（${Math.round(maxBytes / 1024 / 1024)} MB）`, { status: 413 })
  }
  return buffer
}

function httpError(response, url) {
  const status = response.status
  const host = (() => { try { return new URL(url).host } catch { return url } })()
  if (status === 404) return new UpdateError('not-found', `仓库资源不存在（HTTP 404）：${host}`, { status: 404 })
  if (status === 403 || status === 429) {
    return new UpdateError('rate-limited', 'GitHub 请求受限（HTTP ' + status + '）。请稍后重试，或设置 DSHLINK_GITHUB_TOKEN 后重启 DSH。', { status: 503 })
  }
  return new UpdateError('network', `请求失败（HTTP ${status}）：${host}`, { status: 502 })
}

async function fetchWithLimit(fetchImpl, url, { timeoutMs, token, maxBytes, label } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers = {
      accept: 'application/vnd.github+json',
      'user-agent': 'dshlink-updater',
    }
    if (token) headers.authorization = `Bearer ${token}`
    let response
    try {
      response = await fetchImpl(url, { headers, signal: controller.signal, redirect: 'follow' })
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new UpdateError('timeout', '连接 GitHub 超时，请检查网络或代理设置。', { status: 504 })
      }
      throw new UpdateError('network', `无法连接 GitHub：${error?.message ?? error}`, { status: 502, cause: error })
    }
    if (!response.ok) throw httpError(response, url)
    try {
      return await readResponseBuffer(response, maxBytes, label)
    } catch (error) {
      if (error instanceof UpdateError) throw error
      if (error?.name === 'AbortError') {
        throw new UpdateError('timeout', '读取 GitHub 响应超时，请稍后重试。', { status: 504 })
      }
      throw new UpdateError('network', `读取 GitHub 响应失败：${error?.message ?? error}`, { status: 502, cause: error })
    }
  } finally {
    clearTimeout(timer)
  }
}

async function fetchJson(fetchImpl, url, options = {}) {
  const bytes = await fetchWithLimit(fetchImpl, url, {
    ...options,
    maxBytes: MAX_HTTP_JSON_BYTES,
    label: 'GitHub 响应',
  })
  try {
    return JSON.parse(bytes.toString('utf8'))
  } catch (error) {
    throw new UpdateError('network', `GitHub 返回了无法解析的数据：${error?.message ?? error}`, { status: 502, cause: error })
  }
}

async function fetchManifest(fetchImpl, url, options = {}) {
  const bytes = await fetchWithLimit(fetchImpl, url, {
    ...options,
    maxBytes: MAX_MANIFEST_BYTES,
    label: '仓库 package.json',
  })
  try {
    return JSON.parse(bytes.toString('utf8'))
  } catch (error) {
    throw new UpdateError('network', `仓库 package.json 无法解析：${error?.message ?? error}`, { status: 502, cause: error })
  }
}

function priorityOf(source) {
  if (source === 'release') return 3
  if (source === 'tag') return 2
  return 1
}

function chooseTarget(candidates, currentVersion) {
  if (candidates.length === 0) return null
  const unique = new Map()
  for (const candidate of candidates) {
    const existing = unique.get(candidate.normalized)
    if (existing === undefined || priorityOf(candidate.source) > priorityOf(existing.source)) {
      unique.set(candidate.normalized, candidate)
    }
  }
  const all = [...unique.values()]
  const stable = all.filter((candidate) => candidate.prerelease !== true)
  const maxOf = (items) => items.reduce((best, item) => {
    if (best === null) return item
    const order = compareSemver(item.version, best.version)
    if (order > 0 || (order === 0 && priorityOf(item.source) > priorityOf(best.source))) return item
    return best
  }, null)
  let target = maxOf(stable)
  if (currentVersion.prerelease.length > 0) {
    const latest = maxOf(all)
    if (latest !== null && (target === null || compareSemver(latest.version, target.version) > 0)) target = latest
  }
  return target
}

function candidateFromVersion(rawVersion, base, { prerelease = false } = {}) {
  const version = parseSemver(rawVersion)
  if (version === null) return null
  const hasPrerelease = prerelease || version.prerelease.length > 0
  return {
    ...base,
    version,
    normalized: normalizeVersionText(version, hasPrerelease ? version.prerelease : []),
    prerelease: hasPrerelease,
  }
}

function publicCheckResult(result) {
  return {
    repository: result.repository,
    currentVersion: result.currentVersion,
    latestVersion: result.latestVersion,
    available: result.available,
    source: result.source,
    htmlUrl: result.htmlUrl,
    publishedAt: result.publishedAt,
    notes: result.notes,
    checkedAt: result.checkedAt,
  }
}

// ───────────────────────────── updater ─────────────────────────────

export function createPluginUpdater({
  rootDir,
  repository,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = 'https://api.github.com',
  rawBaseUrl = 'https://raw.githubusercontent.com',
  downloadBaseUrl = 'https://codeload.github.com',
  token = process.env.DSHLINK_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '',
  checkTimeoutMs = MAX_CHECK_TIMEOUT_MS,
  downloadTimeoutMs = MAX_DOWNLOAD_TIMEOUT_MS,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  now = Date.now,
} = {}) {
  if (typeof rootDir !== 'string' || rootDir === '') throw new UpdateError('config', '更新器缺少插件目录')
  if (typeof fetchImpl !== 'function') throw new UpdateError('config', '当前运行环境不支持 fetch，无法检查更新')
  const root = path.resolve(rootDir)
  let cache = null
  let applying = null

  async function readManifest() {
    let text
    try {
      text = await fsp.readFile(path.join(root, 'package.json'), 'utf8')
    } catch (error) {
      throw new UpdateError('config', `无法读取当前插件清单：${error?.message ?? error}`, { status: 500, cause: error })
    }
    try {
      return JSON.parse(text)
    } catch (error) {
      throw new UpdateError('config', '当前插件 package.json 无法解析', { status: 500, cause: error })
    }
  }

  async function readCurrentVersionInfo() {
    const manifest = await readManifest()
    if (typeof manifest?.name !== 'string' || manifest.name === '') {
      throw new UpdateError('config', '当前插件 package.json 缺少包名', { status: 500 })
    }
    const parsed = parseSemver(manifest.version)
    if (parsed === null) throw new UpdateError('config', '当前插件版本号不是有效的语义化版本', { status: 500 })
    return { manifest, parsed, text: normalizeVersionText(parsed, parsed.prerelease) }
  }

  async function loadCandidates(repo) {
    if (typeof fetchImpl !== 'function') throw new UpdateError('config', '无法访问网络')
    const headers = { token }
    const repoInfo = await fetchJson(fetchImpl, joinUrl(apiBaseUrl, 'repos', repo), { ...headers, timeoutMs: checkTimeoutMs })
    if (typeof repoInfo?.default_branch !== 'string' || repoInfo.default_branch === '') {
      throw new UpdateError('network', 'GitHub 仓库信息缺少默认分支', { status: 502 })
    }
    const defaultBranch = repoInfo.default_branch
    const [releasesRaw, tagsRaw] = await Promise.all([
      fetchJson(fetchImpl, joinUrl(apiBaseUrl, 'repos', repo, 'releases') + '?per_page=100', { ...headers, timeoutMs: checkTimeoutMs }),
      fetchJson(fetchImpl, joinUrl(apiBaseUrl, 'repos', repo, 'tags') + '?per_page=100', { ...headers, timeoutMs: checkTimeoutMs }),
    ])
    const candidates = []
    if (Array.isArray(releasesRaw)) {
      for (const release of releasesRaw) {
        if (release === null || typeof release !== 'object' || release.draft === true) continue
        const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : ''
        if (tag === '') continue
        const candidate = candidateFromVersion(tag, {
          source: 'release',
          refKind: 'tag',
          ref: tag,
          htmlUrl: typeof release.html_url === 'string' ? release.html_url : '',
          publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
          notes: typeof release.body === 'string' ? release.body.slice(0, MAX_NOTES_CHARS) : '',
        }, { prerelease: release.prerelease === true })
        if (candidate !== null) candidates.push(candidate)
      }
    }
    if (Array.isArray(tagsRaw)) {
      for (const tagEntry of tagsRaw) {
        const tag = typeof tagEntry?.name === 'string' ? tagEntry.name.trim() : ''
        if (tag === '') continue
        const candidate = candidateFromVersion(tag, {
          source: 'tag',
          refKind: 'tag',
          ref: tag,
          htmlUrl: `${joinUrl('https://github.com', repo)}/releases/tag/${encodeURIComponent(tag)}`,
          publishedAt: null,
          notes: '',
        })
        if (candidate !== null && !candidates.some((item) => item.source === 'release' && item.normalized === candidate.normalized)) {
          candidates.push(candidate)
        }
      }
    }
    let branchError = null
    try {
      const branchManifest = await fetchManifest(
        fetchImpl,
        joinUrl(rawBaseUrl, encodePath(repo), encodePath(defaultBranch), 'package.json'),
        { ...headers, timeoutMs: checkTimeoutMs },
      )
      const candidate = candidateFromVersion(branchManifest?.version, {
        source: 'branch',
        refKind: 'branch',
        ref: defaultBranch,
        htmlUrl: `${joinUrl('https://github.com', repo)}/tree/${encodePath(defaultBranch)}`,
        publishedAt: null,
        notes: '',
      })
      if (candidate !== null) candidates.push(candidate)
    } catch (error) {
      // A repository without a root manifest can still publish releases; only
      // surface the branch lookup error when it leaves no usable source at all.
      branchError = error
    }
    if (candidates.length === 0 && branchError !== null
      && !(branchError instanceof UpdateError && branchError.code === 'not-found')) {
      throw branchError
    }
    return { repo, defaultBranch, candidates }
  }

  async function checkInternal({ force = false } = {}) {
    const { manifest, parsed: currentVersion, text: currentText } = await readCurrentVersionInfo()
    const repo = normalizeRepository(repository ?? repositorySlug(manifest))
    const cacheKey = `${repo}@${currentText}`
    if (!force && cache !== null && cache.key === cacheKey && now() - cache.at < cacheTtlMs) {
      return cache.value
    }
    const { candidates } = await loadCandidates(repo)
    const target = chooseTarget(candidates, currentVersion)
    const latestText = target === null ? currentText : target.normalized
    const available = target !== null && compareSemver(target.version, currentVersion) > 0
    const result = {
      repository: repo,
      packageName: manifest.name,
      currentVersion: currentText,
      latestVersion: latestText,
      available,
      source: target?.source ?? null,
      htmlUrl: target?.htmlUrl ?? `${joinUrl('https://github.com', repo)}/releases`,
      publishedAt: target?.publishedAt ?? null,
      notes: target?.notes ?? '',
      checkedAt: new Date(now()).toISOString(),
      target: available ? target : null,
    }
    cache = { key: cacheKey, at: now(), value: result }
    return result
  }

  async function check(options = {}) {
    return publicCheckResult(await checkInternal(options))
  }

  async function applyInternal({ expectedVersion } = {}) {
    const latest = await checkInternal({ force: true })
    if (!latest.available || latest.target === null) {
      return {
        updated: false,
        fromVersion: latest.currentVersion,
        toVersion: latest.currentVersion,
        latestVersion: latest.latestVersion,
        source: latest.source,
        restartRequired: false,
        message: `当前已是最新版本 v${latest.currentVersion}。`,
      }
    }
    if (expectedVersion !== undefined && expectedVersion !== null && expectedVersion !== '') {
      const expected = parseSemver(expectedVersion)
      const expectedText = expected === null ? String(expectedVersion) : normalizeVersionText(expected, expected.prerelease)
      if (expectedText !== latest.latestVersion) {
        throw new UpdateError('version-changed', `最新版本已变为 v${latest.latestVersion}，请重新检查后再更新。`, { status: 409 })
      }
    }
    const target = latest.target
    const prefix = target.refKind === 'tag' ? 'refs/tags' : 'refs/heads'
    const archiveUrl = `${joinUrl(downloadBaseUrl, encodePath(latest.repository))}/tar.gz/${prefix}/${encodePath(target.ref)}`
    const archiveBytes = await fetchWithLimit(fetchImpl, archiveUrl, {
      timeoutMs: downloadTimeoutMs,
      token,
      maxBytes: MAX_ARCHIVE_BYTES,
      label: '更新包',
    })
    if (archiveBytes.length < 2 || archiveBytes[0] !== 0x1f || archiveBytes[1] !== 0x8b) {
      throw new UpdateError('invalid-archive', '下载的更新包不是有效的 tar.gz 文件', { status: 502 })
    }
    let archive
    try {
      archive = inspectArchive(archiveBytes, 'tar.gz', { maxEntries: MAX_ARCHIVE_ENTRIES })
    } catch (error) {
      if (error instanceof ArchiveError) {
        throw new UpdateError('invalid-archive', `更新包无法解析：${error.message}`, { status: 502, cause: error })
      }
      throw error
    }
    if (archive.truncated || archive.totalEntries === null || archive.totalEntries > MAX_ARCHIVE_ENTRIES) {
      throw new UpdateError('too-large', '更新包条目过多，已拒绝安装', { status: 413 })
    }
    const fileEntries = archive.entries.filter((entry) => !entry.dir)
    if (fileEntries.length === 0) throw new UpdateError('invalid-archive', '更新包为空', { status: 502 })
    const first = fileEntries[0]
    const slash = first.path.indexOf('/')
    if (slash <= 0) throw new UpdateError('invalid-archive', '更新包缺少顶层目录', { status: 502 })
    const rootPrefix = first.path.slice(0, slash + 1)
    for (const entry of archive.entries) {
      if (!entry.path.startsWith(rootPrefix)) throw new UpdateError('invalid-archive', '更新包目录结构不符合预期', { status: 502 })
    }

    let manifestEntry = null
    const relativeEntries = []
    for (const entry of fileEntries) {
      const relative = archiveRelativePath(entry.path, rootPrefix)
      if (relative === null) continue
      if (relative === 'package.json') manifestEntry = entry
      relativeEntries.push({ entry, relative })
    }
    if (manifestEntry === null) throw new UpdateError('invalid-archive', '更新包缺少 package.json', { status: 502 })
    let manifest
    try {
      const bytes = extractArchiveEntry(archive, manifestEntry.index, { maxBytes: MAX_MANIFEST_BYTES })
      manifest = JSON.parse(bytes.toString('utf8'))
    } catch (error) {
      if (error instanceof UpdateError) throw error
      throw new UpdateError('invalid-archive', `更新包 package.json 无法解析：${error?.message ?? error}`, { status: 502, cause: error })
    }
    if (manifest?.name !== latest.packageName) {
      throw new UpdateError('invalid-archive', '更新包不是当前插件', { status: 502 })
    }
    const normalizedManifestVersion = parseSemver(manifest?.version)
    const manifestVersionText = normalizedManifestVersion === null
      ? ''
      : normalizeVersionText(normalizedManifestVersion, normalizedManifestVersion.prerelease)
    if (manifestVersionText !== latest.latestVersion) {
      throw new UpdateError('version-mismatch', `更新包版本 v${manifestVersionText || '未知'} 与目标版本 v${latest.latestVersion} 不一致，未做任何修改。`, { status: 502 })
    }
    const managed = managedPathPredicate(manifest)

    const payload = new Map()
    for (const { entry, relative } of relativeEntries) {
      if (!managed(relative)) continue
      if (entry.link === true) {
        throw new UpdateError('invalid-archive', `更新包包含不支持的链接文件：${relative}`, { status: 502 })
      }
      let bytes
      try {
        bytes = extractArchiveEntry(archive, entry.index, { maxBytes: MAX_ARCHIVE_ENTRY_BYTES })
      } catch (error) {
        if (error instanceof ArchiveError) {
          throw new UpdateError('invalid-archive', `无法读取更新包文件 ${relative}：${error.message}`, { status: 502, cause: error })
        }
        throw error
      }
      payload.set(relative, bytes)
    }
    if (!payload.has('package.json')) throw new UpdateError('invalid-archive', '更新包缺少根 package.json', { status: 502 })
    const patch = typeof manifest?.dsh?.bundle?.patch === 'string' ? normalizeFileSpec(manifest.dsh.bundle.patch) : ''
    if (patch === '' || !payload.has(patch)) {
      throw new UpdateError('invalid-archive', '更新包缺少 DSH bundle patch 文件', { status: 502 })
    }
    const entryFile = typeof manifest?.exports?.['.'] === 'string' ? normalizeFileSpec(manifest.exports['.']) : 'index.js'
    if (!payload.has(entryFile)) {
      throw new UpdateError('invalid-archive', '更新包缺少插件入口文件', { status: 502 })
    }

    const runId = randomUUID()
    const staged = []
    const committed = []
    try {
      const ordered = [...payload.entries()].sort(([left], [right]) => {
        if (left === 'package.json') return 1
        if (right === 'package.json') return -1
        return left.localeCompare(right)
      })
      // Stage every byte first so the visible replacement phase is only a
      // sequence of same-directory renames, with package.json renamed last.
      for (const [relative, bytes] of ordered) {
        const targetPath = resolveInside(root, relative)
        let original = null
        let mode = null
        try {
          const stat = await fsp.lstat(targetPath)
          if (!stat.isFile()) {
            throw new UpdateError('apply-failed', `目标路径不是普通文件：${relative}`)
          }
          original = await fsp.readFile(targetPath)
          mode = stat.mode & 0o777
        } catch (error) {
          if (error?.code !== 'ENOENT') throw error
        }
        await fsp.mkdir(path.dirname(targetPath), { recursive: true })
        const temporary = `${targetPath}.dshlink-update-${runId}-${staged.length}`
        const record = { relative, targetPath, original, mode, temporary }
        staged.push(record)
        await fsp.writeFile(temporary, bytes, mode === null ? undefined : { mode })
      }
      for (const record of staged) {
        await fsp.rename(record.temporary, record.targetPath)
        record.temporary = null
        committed.push(record)
      }
    } catch (error) {
      for (const record of staged) {
        if (record.temporary !== null) await fsp.rm(record.temporary, { force: true }).catch(() => {})
      }
      const rollbackErrors = []
      for (const record of committed) {
        try {
          if (record.original === null) await fsp.rm(record.targetPath, { force: true })
          else {
            await fsp.writeFile(record.targetPath, record.original)
            if (record.mode !== null) await fsp.chmod(record.targetPath, record.mode).catch(() => {})
          }
        } catch (rollbackError) {
          rollbackErrors.push(`${record.relative}: ${rollbackError?.message ?? rollbackError}`)
        }
      }
      const suffix = rollbackErrors.length > 0 ? `；回滚时仍有文件失败：${rollbackErrors.join('; ')}` : '；已回滚所有已写入文件'
      throw new UpdateError('apply-failed', `更新安装失败：${error?.message ?? error}${suffix}`, { status: 500, cause: error })
    }
    cache = null
    return {
      updated: true,
      fromVersion: latest.currentVersion,
      toVersion: latest.latestVersion,
      latestVersion: latest.latestVersion,
      source: latest.source,
      sourceUrl: latest.htmlUrl,
      updatedFiles: payload.size,
      restartRequired: true,
      message: `已更新到 v${latest.latestVersion}，重启 DSH 后生效；用户数据与配置不受影响。`,
    }
  }

  async function apply(options = {}) {
    if (applying !== null) {
      throw new UpdateError('busy', '已有更新正在安装，请稍候。', { status: 409 })
    }
    applying = applyInternal(options)
    try {
      return await applying
    } finally {
      applying = null
    }
  }

  return {
    rootDir: root,
    currentVersion: async () => (await readCurrentVersionInfo()).text,
    currentManifest: readManifest,
    check,
    apply,
  }
}
