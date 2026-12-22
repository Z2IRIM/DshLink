/**
 * Archive listing and in-memory entry extraction for DshLink remote previews.
 *
 * Formats are read from buffers only; no archive path is ever created on disk.
 * Supported inputs: ZIP (store/deflate), TAR, TAR.GZ/TGZ and single-file GZ.
 * Other archive extensions are recognised so callers can offer download-only.
 */
import zlib from 'node:zlib'

export class ArchiveError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ArchiveError'
    this.code = code
  }
}

export const ARCHIVE_MAX_ENTRIES = 2000
export const ARCHIVE_MAX_ENTRY_BYTES = 50 * 1024 * 1024
export const ARCHIVE_MAX_EXPANDED_BYTES = 128 * 1024 * 1024

const ZIP_EOCD_SIG = 0x06054b50
const ZIP64_LOCATOR_SIG = 0x07064b50
const ZIP64_EOCD_SIG = 0x06064b50
const ZIP_CDH_SIG = 0x02014b50
const ZIP_LFH_SIG = 0x04034b50
const ZIP_UTF8_FLAG = 0x0800
const ZIP_ENCRYPTED_FLAG = 0x0001

export function archiveFormatOf(name) {
  const base = String(name ?? '').replace(/\\/gu, '/').split('/').pop()?.toLowerCase() ?? ''
  if (base === '') return null
  if (/\.(?:tar\.gz|tgz)$/u.test(base)) return 'tar.gz'
  if (/\.tar$/u.test(base)) return 'tar'
  if (/\.gz$/u.test(base)) return 'gz'
  if (/\.7z$/u.test(base)) return '7z'
  if (/\.rar$/u.test(base)) return 'rar'
  if (/\.(?:tar\.bz2|tbz2|tbz)$/u.test(base)) return 'tar.bz2'
  if (/\.(?:tar\.xz|txz)$/u.test(base)) return 'tar.xz'
  if (/\.(?:tar\.zst|tzst)$/u.test(base)) return 'tar.zst'
  if (/\.zip$/u.test(base)) return 'zip'
  return null
}

function decodeName(bytes) {
  const data = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(data) } catch {}
  try { return new TextDecoder('gbk').decode(data) } catch {}
  return data.toString('latin1')
}

function normalizeArchivePath(raw) {
  let value = String(raw ?? '').replace(/\\/gu, '/').replace(/\u0000/gu, '')
  value = value.replace(/\/{2,}/gu, '/').replace(/^\.\//u, '')
  return value === '' ? '(未命名)' : value
}

function baseName(path) {
  const trimmed = String(path).replace(/\/+$/u, '')
  const at = trimmed.lastIndexOf('/')
  return at >= 0 ? trimmed.slice(at + 1) : trimmed
}

function safeNumber(value, label) {
  const number = typeof value === 'bigint' ? Number(value) : value
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new ArchiveError('invalid-archive', `${label} 超出可预览范围`)
  }
  return number
}

// ───────────────────────────── ZIP ─────────────────────────────

function zip64Extra(extra, entry) {
  let at = 0
  while (at + 4 <= extra.length) {
    const id = extra.readUInt16LE(at)
    const length = extra.readUInt16LE(at + 2)
    const start = at + 4
    const end = start + length
    at = end
    if (end > extra.length) break
    if (id !== 0x0001) continue
    let cursor = start
    if (entry.size === 0xffffffff && cursor + 8 <= end) {
      entry.size = safeNumber(extra.readBigUInt64LE(cursor), 'ZIP 原始大小')
      cursor += 8
    }
    if (entry.compressedSize === 0xffffffff && cursor + 8 <= end) {
      entry.compressedSize = safeNumber(extra.readBigUInt64LE(cursor), 'ZIP 压缩大小')
      cursor += 8
    }
    if (entry.localOffset === 0xffffffff && cursor + 8 <= end) {
      entry.localOffset = safeNumber(extra.readBigUInt64LE(cursor), 'ZIP 本地头位置')
      cursor += 8
    }
    if (entry.diskStart === 0xffff && cursor + 4 <= end) {
      entry.diskStart = extra.readUInt32LE(cursor)
    }
  }
}

function zipDosTime(time, date) {
  const year = 1980 + ((date >>> 9) & 0x7f)
  const month = ((date >>> 5) & 0x0f)
  const day = date & 0x1f
  const hour = (time >>> 11) & 0x1f
  const minute = (time >>> 5) & 0x3f
  const second = (time & 0x1f) * 2
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null
  const value = Date.UTC(year, month - 1, day, hour, minute, second)
  return Number.isFinite(value) ? value : null
}

function parseZip(buffer, options = {}) {
  const maxEntries = options.maxEntries ?? ARCHIVE_MAX_ENTRIES
  if (buffer.length < 22) throw new ArchiveError('invalid-archive', 'ZIP 文件不完整')
  let eocd = -1
  const first = Math.max(0, buffer.length - 22 - 0xffff)
  for (let at = buffer.length - 22; at >= first; at -= 1) {
    if (buffer.readUInt32LE(at) === ZIP_EOCD_SIG) { eocd = at; break }
  }
  if (eocd < 0) throw new ArchiveError('invalid-archive', '找不到 ZIP 中央目录')

  let disk = buffer.readUInt16LE(eocd + 4)
  let cdDisk = buffer.readUInt16LE(eocd + 6)
  let entriesThisDisk = buffer.readUInt16LE(eocd + 8)
  let totalEntries = buffer.readUInt16LE(eocd + 10)
  let cdSize = buffer.readUInt32LE(eocd + 12)
  let cdOffset = buffer.readUInt32LE(eocd + 16)

  if (entriesThisDisk === 0xffff || totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const locator = eocd - 20
    if (locator < 0 || buffer.readUInt32LE(locator) !== ZIP64_LOCATOR_SIG) {
      throw new ArchiveError('invalid-archive', 'ZIP64 目录损坏')
    }
    const zip64Offset = safeNumber(buffer.readBigUInt64LE(locator + 8), 'ZIP64 目录位置')
    if (zip64Offset + 56 > buffer.length || buffer.readUInt32LE(zip64Offset) !== ZIP64_EOCD_SIG) {
      throw new ArchiveError('invalid-archive', 'ZIP64 目录损坏')
    }
    disk = buffer.readUInt32LE(zip64Offset + 16)
    cdDisk = buffer.readUInt32LE(zip64Offset + 20)
    entriesThisDisk = safeNumber(buffer.readBigUInt64LE(zip64Offset + 24), 'ZIP64 条目数')
    totalEntries = safeNumber(buffer.readBigUInt64LE(zip64Offset + 32), 'ZIP64 条目数')
    cdSize = safeNumber(buffer.readBigUInt64LE(zip64Offset + 40), 'ZIP64 目录大小')
    cdOffset = safeNumber(buffer.readBigUInt64LE(zip64Offset + 48), 'ZIP64 目录位置')
  }
  if (disk !== 0 || cdDisk !== 0 || entriesThisDisk !== totalEntries) {
    throw new ArchiveError('unsupported-format', '不支持分卷 ZIP 压缩包')
  }
  if (cdOffset > buffer.length || cdSize > buffer.length - cdOffset) {
    throw new ArchiveError('invalid-archive', 'ZIP 中央目录越界')
  }
  if (totalEntries > 5_000_000) throw new ArchiveError('too-large', 'ZIP 条目数量过多')

  const entries = []
  let at = cdOffset
  const limit = Math.min(totalEntries, maxEntries)
  for (let i = 0; i < limit; i += 1) {
    if (at + 46 > buffer.length || buffer.readUInt32LE(at) !== ZIP_CDH_SIG) {
      throw new ArchiveError('invalid-archive', 'ZIP 条目目录损坏')
    }
    const flags = buffer.readUInt16LE(at + 8)
    const method = buffer.readUInt16LE(at + 10)
    const modTime = buffer.readUInt16LE(at + 12)
    const modDate = buffer.readUInt16LE(at + 14)
    const crc = buffer.readUInt32LE(at + 16)
    const nameLength = buffer.readUInt16LE(at + 28)
    const extraLength = buffer.readUInt16LE(at + 30)
    const commentLength = buffer.readUInt16LE(at + 32)
    const nameStart = at + 46
    const extraStart = nameStart + nameLength
    const next = extraStart + extraLength + commentLength
    if (next > buffer.length) throw new ArchiveError('invalid-archive', 'ZIP 条目越界')

    const entry = {
      index: i,
      path: normalizeArchivePath(decodeName(buffer.subarray(nameStart, extraStart))),
      name: '',
      dir: false,
      size: buffer.readUInt32LE(at + 24),
      compressedSize: buffer.readUInt32LE(at + 20),
      mtime: zipDosTime(modTime, modDate),
      encrypted: (flags & ZIP_ENCRYPTED_FLAG) !== 0,
      method,
      unsupportedCompression: method !== 0 && method !== 8,
      link: false,
      localOffset: buffer.readUInt32LE(at + 42),
      crc,
      diskStart: buffer.readUInt16LE(at + 34),
    }
    entry.name = baseName(entry.path)
    const extra = buffer.subarray(extraStart, extraStart + extraLength)
    if (entry.size === 0xffffffff || entry.compressedSize === 0xffffffff
      || entry.localOffset === 0xffffffff || entry.diskStart === 0xffff) {
      zip64Extra(extra, entry)
    }
    if (entry.diskStart !== 0) throw new ArchiveError('unsupported-format', '不支持分卷 ZIP 压缩包')

    const externalAttr = buffer.readUInt32LE(at + 38)
    const mode = (externalAttr >>> 16) & 0xffff
    const unixType = mode & 0o170000
    entry.dir = entry.path.endsWith('/') || (externalAttr & 0x10) !== 0 || unixType === 0o040000
    entry.link = !entry.dir && unixType === 0o120000
    if (entry.dir) entry.name = baseName(entry.path) || entry.path
    if (!Number.isSafeInteger(entry.size) || entry.size < 0
      || !Number.isSafeInteger(entry.compressedSize) || entry.compressedSize < 0) {
      throw new ArchiveError('invalid-archive', 'ZIP 条目大小无效')
    }
    entries.push(entry)
    at = next
  }
  const totalSize = entries.reduce((sum, entry) => Math.min(Number.MAX_SAFE_INTEGER, sum + entry.size), 0)
  return {
    format: 'zip',
    buffer,
    entries,
    totalEntries,
    totalSize,
    truncated: totalEntries > entries.length,
  }
}

function extractZipEntry(archive, entry, maxBytes) {
  if (entry.encrypted) throw new ArchiveError('encrypted', '压缩包条目已加密，无法预览')
  if (entry.unsupportedCompression) throw new ArchiveError('unsupported-method', '该 ZIP 压缩算法暂不支持预览')
  if (!Number.isFinite(entry.size) || entry.size < 0 || entry.size > maxBytes) {
    throw new ArchiveError('too-large', '压缩包条目过大，无法在远程端预览')
  }
  const buffer = archive.buffer
  const localOffset = entry.localOffset
  if (!Number.isSafeInteger(localOffset) || localOffset < 0 || localOffset + 30 > buffer.length
    || buffer.readUInt32LE(localOffset) !== ZIP_LFH_SIG) {
    throw new ArchiveError('invalid-archive', 'ZIP 本地文件头损坏')
  }
  const nameLength = buffer.readUInt16LE(localOffset + 26)
  const extraLength = buffer.readUInt16LE(localOffset + 28)
  const dataStart = localOffset + 30 + nameLength + extraLength
  const dataEnd = dataStart + entry.compressedSize
  if (dataStart > buffer.length || dataEnd > buffer.length) {
    throw new ArchiveError('invalid-archive', 'ZIP 条目数据越界')
  }
  let out
  if (entry.method === 0) {
    out = Buffer.from(buffer.subarray(dataStart, dataEnd))
  } else {
    const compressed = buffer.subarray(dataStart, dataEnd)
    try {
      out = zlib.inflateRawSync(compressed, { maxOutputLength: Math.min(maxBytes, entry.size) + 1 })
    } catch (error) {
      if (error?.code === 'ERR_BUFFER_TOO_LARGE' || /too large|larger than/iu.test(String(error?.message ?? ''))) {
        throw new ArchiveError('too-large', '压缩包条目解压后过大，无法在远程端预览')
      }
      throw new ArchiveError('invalid-archive', 'ZIP 条目解压失败')
    }
  }
  if (out.byteLength > maxBytes) throw new ArchiveError('too-large', '压缩包条目过大，无法在远程端预览')
  if (out.byteLength !== entry.size) throw new ArchiveError('invalid-archive', 'ZIP 条目大小不匹配')
  if (typeof zlib.crc32 === 'function' && (zlib.crc32(out) >>> 0) !== (entry.crc >>> 0)) {
    throw new ArchiveError('invalid-archive', 'ZIP 条目校验失败')
  }
  return out
}

// ───────────────────────────── TAR ─────────────────────────────

function tarString(buffer, offset, length) {
  const raw = buffer.subarray(offset, offset + length)
  const end = raw.indexOf(0)
  return decodeName(end >= 0 ? raw.subarray(0, end) : raw)
}

function readTarNumber(buffer, offset, length) {
  if (offset + length > buffer.length) throw new ArchiveError('invalid-archive', 'TAR 数字字段越界')
  const first = buffer[offset]
  if ((first & 0x80) !== 0) {
    let value = 0n
    for (let i = 0; i < length; i += 1) value = (value << 8n) | BigInt(buffer[offset + i])
    return safeNumber(value, 'TAR 大小')
  }
  let text = buffer.subarray(offset, offset + length).toString('ascii').replace(/\0.*$/u, '').trim()
  if (text === '') return 0
  if (!/^[0-7]+$/u.test(text)) throw new ArchiveError('invalid-archive', 'TAR 数字字段无效')
  const value = Number.parseInt(text, 8)
  if (!Number.isSafeInteger(value) || value < 0) throw new ArchiveError('invalid-archive', 'TAR 数字字段无效')
  return value
}

function tarChecksumValid(buffer, offset) {
  let stored
  try { stored = readTarNumber(buffer, offset + 148, 8) } catch { return false }
  let sum = 0
  for (let i = 0; i < 512; i += 1) {
    sum += i >= 148 && i < 156 ? 0x20 : buffer[offset + i]
  }
  return sum === stored
}

function parsePax(content) {
  const result = {}
  let at = 0
  while (at < content.length) {
    const space = content.indexOf(0x20, at)
    if (space < 0) break
    const lengthText = content.subarray(at, space).toString('ascii')
    if (!/^[1-9]\d*$/u.test(lengthText)) break
    const length = Number(lengthText)
    if (!Number.isSafeInteger(length) || length <= space - at || at + length > content.length) break
    const line = content.subarray(space + 1, at + length).toString('utf8').replace(/\n$/u, '')
    const equal = line.indexOf('=')
    if (equal > 0) result[line.slice(0, equal)] = line.slice(equal + 1)
    at += length
  }
  return result
}

function parseTar(buffer, options = {}) {
  const maxEntries = options.maxEntries ?? ARCHIVE_MAX_ENTRIES
  const entries = []
  let offset = 0
  let totalEntries = 0
  let totalSize = 0
  let truncated = false
  let zeroBlocks = 0
  let pendingName = null
  let pendingPax = null
  let globalPax = null

  while (offset + 512 <= buffer.length) {
    let allZero = true
    for (let i = 0; i < 512; i += 1) {
      if (buffer[offset + i] !== 0) { allZero = false; break }
    }
    if (allZero) {
      zeroBlocks += 1
      offset += 512
      if (zeroBlocks >= 2) break
      continue
    }
    zeroBlocks = 0
    if (!tarChecksumValid(buffer, offset)) {
      throw new ArchiveError('invalid-archive', 'TAR 文件头校验失败')
    }
    const headerSize = readTarNumber(buffer, offset + 124, 12)
    const typeByte = buffer[offset + 156]
    const type = typeByte === 0 ? '0' : String.fromCharCode(typeByte)
    const dataOffset = offset + 512
    if (dataOffset + headerSize > buffer.length) throw new ArchiveError('invalid-archive', 'TAR 条目数据越界')
    const headerPadded = Math.ceil(headerSize / 512) * 512
    if (type === 'x' || type === 'g') {
      const pax = parsePax(buffer.subarray(dataOffset, dataOffset + headerSize))
      if (type === 'g') globalPax = { ...(globalPax ?? {}), ...pax }
      else pendingPax = { ...(pendingPax ?? {}), ...pax }
      offset = dataOffset + headerPadded
      continue
    }
    if (type === 'L') {
      pendingName = tarString(buffer, dataOffset, headerSize)
      offset = dataOffset + headerPadded
      continue
    }
    if (type === 'K') {
      offset = dataOffset + headerPadded
      continue
    }

    const pax = { ...(globalPax ?? {}), ...(pendingPax ?? {}) }
    let size = headerSize
    if (typeof pax.size === 'string' && /^\d+$/u.test(pax.size)) {
      size = safeNumber(BigInt(pax.size), 'TAR 条目大小')
    }
    const padded = Math.ceil(size / 512) * 512
    if (dataOffset + size > buffer.length) throw new ArchiveError('invalid-archive', 'TAR 条目数据越界')

    const rawName = tarString(buffer, offset, 100)
    const prefix = tarString(buffer, offset + 345, 155)
    const magic = buffer.subarray(offset + 257, offset + 263).toString('ascii')
    const composedName = prefix !== '' && magic.startsWith('ustar') ? `${prefix}/${rawName}` : rawName
    const path = normalizeArchivePath(pax.path ?? pendingName ?? composedName)
    const isDir = type === '5' || path.endsWith('/')
    const isLink = type === '1' || type === '2' || type === '3' || type === '4' || type === '6'
    const mtimeSeconds = readTarNumber(buffer, offset + 136, 12)

    totalEntries += 1
    if (entries.length < maxEntries) {
      const entry = {
        index: entries.length,
        path,
        name: baseName(path),
        dir: isDir,
        size: isDir ? 0 : size,
        compressedSize: size,
        mtime: Number.isFinite(mtimeSeconds) && mtimeSeconds > 0 ? mtimeSeconds * 1000 : null,
        encrypted: false,
        method: 'tar',
        unsupportedCompression: false,
        link: isLink,
        dataOffset: dataOffset,
      }
      entries.push(entry)
      totalSize += entry.size
    } else {
      truncated = true
      break
    }
    pendingName = null
    pendingPax = null
    offset = dataOffset + padded
  }
  return {
    format: 'tar',
    buffer,
    entries,
    totalEntries: truncated ? null : totalEntries,
    totalSize,
    truncated,
  }
}

function extractTarEntry(archive, entry, maxBytes) {
  if (entry.link) throw new ArchiveError('unsupported-format', '链接条目无法预览')
  if (!Number.isFinite(entry.size) || entry.size < 0 || entry.size > maxBytes) {
    throw new ArchiveError('too-large', '压缩包条目过大，无法在远程端预览')
  }
  const start = entry.dataOffset
  const end = start + entry.size
  if (!Number.isSafeInteger(start) || start < 0 || end > archive.buffer.length) {
    throw new ArchiveError('invalid-archive', 'TAR 条目数据越界')
  }
  return Buffer.from(archive.buffer.subarray(start, end))
}

// ───────────────────────────── GZip ─────────────────────────────

function gunzipBuffer(buffer) {
  try {
    return zlib.gunzipSync(buffer, { maxOutputLength: ARCHIVE_MAX_EXPANDED_BYTES })
  } catch (error) {
    if (error?.code === 'ERR_BUFFER_TOO_LARGE' || /too large|larger than/iu.test(String(error?.message ?? ''))) {
      throw new ArchiveError('too-large', '压缩包解压后过大，无法在远程端预览')
    }
    throw new ArchiveError('invalid-archive', 'GZip 解压失败')
  }
}

function parseGz(buffer, options = {}) {
  const out = gunzipBuffer(buffer)
  const sourceName = typeof options.sourceName === 'string' ? options.sourceName : 'data'
  const inner = sourceName.replace(/\.(?:gz|gzip)$/iu, '') || 'data'
  const path = normalizeArchivePath(inner)
  return {
    format: 'gz',
    buffer: out,
    entries: [{
      index: 0,
      path,
      name: baseName(path),
      dir: false,
      size: out.byteLength,
      compressedSize: buffer.byteLength,
      mtime: null,
      encrypted: false,
      method: 'gzip',
      unsupportedCompression: false,
      link: false,
      dataOffset: 0,
    }],
    totalEntries: 1,
    totalSize: out.byteLength,
    truncated: false,
  }
}

// ───────────────────────────── public API ─────────────────────────────

export function inspectArchive(input, format, options = {}) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input)
  switch (format) {
    case 'zip':
      return parseZip(buffer, options)
    case 'tar':
      return parseTar(buffer, options)
    case 'tar.gz': {
      const decompressed = gunzipBuffer(buffer)
      const archive = parseTar(decompressed, options)
      return { ...archive, format: 'tar.gz' }
    }
    case 'gz':
      return parseGz(buffer, options)
    case '7z':
    case 'rar':
    case 'tar.bz2':
    case 'tar.xz':
    case 'tar.zst':
      throw new ArchiveError('unsupported-format', `暂不支持 ${format.toUpperCase()} 压缩包预览，请下载查看`)
    default:
      throw new ArchiveError('unsupported-format', '不支持的压缩包格式')
  }
}

export function extractArchiveEntry(archive, index, options = {}) {
  const maxBytes = options.maxBytes ?? ARCHIVE_MAX_ENTRY_BYTES
  if (!Number.isSafeInteger(index) || index < 0) throw new ArchiveError('invalid-request', '无效的压缩包条目编号')
  const entry = archive.entries.find((item) => item.index === index)
  if (!entry) throw new ArchiveError('not-found', '压缩包条目不存在')
  if (entry.dir) throw new ArchiveError('invalid-request', '目录不能预览')
  if (archive.format === 'zip') return extractZipEntry(archive, entry, maxBytes)
  if (archive.format === 'tar' || archive.format === 'tar.gz') return extractTarEntry(archive, entry, maxBytes)
  if (archive.format === 'gz') {
    if (archive.buffer.byteLength > maxBytes) throw new ArchiveError('too-large', '压缩包条目过大，无法在远程端预览')
    return Buffer.from(archive.buffer)
  }
  throw new ArchiveError('unsupported-format', '不支持的压缩包格式')
}
