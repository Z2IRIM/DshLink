// Static icon helpers for the remote client.
//
// Browsers render favicons and home-screen icons as static images, so an
// animated GIF avatar must be reduced to its first frame for the page icon.
// The decoder below is intentionally self-contained (no native image
// dependencies) and only decodes the first frame of a GIF, composited onto
// the logical screen and encoded as a still RGBA PNG.
import { deflateSync } from 'node:zlib'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const MAX_ICON_DIMENSION = 2048
const MAX_ICON_PIXELS = 2048 * 2048

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer, start = 0, end = buffer.length) {
  let crc = 0xffffffff
  for (let i = start; i < end; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0)
  return Buffer.concat([length, name, data, crc])
}

/** Encode straight RGBA pixels as a non-interlaced 8-bit PNG. */
export function encodeRgbaPng(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const at = y * (stride + 1)
    raw[at] = 0 // filter: none
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), at + 1)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type: RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function readSubBlocks(buffer, offset) {
  const parts = []
  let total = 0
  let cursor = offset
  while (cursor < buffer.length) {
    const size = buffer[cursor++]
    if (size === 0) return { data: Buffer.concat(parts, total), offset: cursor }
    if (cursor + size > buffer.length) throw new Error('gif: truncated data sub-block')
    parts.push(buffer.subarray(cursor, cursor + size))
    total += size
    cursor += size
  }
  throw new Error('gif: missing block terminator')
}

function skipSubBlocks(buffer, offset) {
  let cursor = offset
  while (cursor < buffer.length) {
    const size = buffer[cursor++]
    if (size === 0) return cursor
    cursor += size
    if (cursor > buffer.length) break
  }
  throw new Error('gif: missing block terminator')
}

function decodeLzw(minCodeSize, data, pixelCount) {
  if (!Number.isInteger(minCodeSize) || minCodeSize < 2 || minCodeSize > 11) {
    throw new Error('gif: unsupported LZW code size')
  }
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1
  const prefix = new Int16Array(4096)
  const suffix = new Uint8Array(4096)
  const firstChar = new Uint8Array(4096)
  for (let i = 0; i < clearCode; i++) {
    prefix[i] = -1
    suffix[i] = i
    firstChar[i] = i
  }
  const out = new Uint8Array(pixelCount)
  const stack = new Uint8Array(4096)
  let outLength = 0
  let codeSize = minCodeSize + 1
  let nextCode = endCode + 1
  let previous = -1
  let bitPosition = 0
  const totalBits = data.length * 8
  const readCode = () => {
    if (bitPosition + codeSize > totalBits) return -1
    let value = 0
    for (let i = 0; i < codeSize; i++) {
      const bit = bitPosition + i
      value |= ((data[bit >> 3] >> (bit & 7)) & 1) << i
    }
    bitPosition += codeSize
    return value
  }
  while (outLength < pixelCount) {
    const code = readCode()
    if (code < 0) break
    if (code === clearCode) {
      codeSize = minCodeSize + 1
      nextCode = endCode + 1
      previous = -1
      continue
    }
    if (code === endCode) break
    let cursor = code
    let stackLength = 0
    if (cursor >= nextCode) {
      if (previous < 0 || cursor > nextCode) throw new Error('gif: invalid LZW code')
      // KwKwK: previous string followed by its first character.
      stack[stackLength++] = firstChar[previous]
      cursor = previous
    }
    while (cursor >= clearCode) {
      if (stackLength >= stack.length || cursor >= 4096) throw new Error('gif: LZW dictionary overflow')
      stack[stackLength++] = suffix[cursor]
      cursor = prefix[cursor]
      if (cursor < 0) throw new Error('gif: invalid LZW dictionary chain')
    }
    const root = cursor
    if (stackLength >= stack.length) throw new Error('gif: LZW stack overflow')
    stack[stackLength++] = root
    for (let i = stackLength - 1; i >= 0 && outLength < pixelCount; i--) out[outLength++] = stack[i]
    if (previous >= 0 && nextCode < 4096) {
      prefix[nextCode] = previous
      suffix[nextCode] = firstChar[root]
      firstChar[nextCode] = firstChar[previous]
      nextCode += 1
      if (nextCode === (1 << codeSize) && codeSize < 12) codeSize += 1
    }
    previous = code
  }
  if (outLength < pixelCount) throw new Error('gif: truncated LZW image data')
  return out
}

function interlaceRows(height) {
  const rows = new Uint16Array(height)
  const starts = [0, 4, 2, 1]
  const steps = [8, 8, 4, 2]
  let index = 0
  for (let pass = 0; pass < 4; pass++) {
    for (let y = starts[pass]; y < height; y += steps[pass]) rows[index++] = y
  }
  return rows
}

/**
 * Decode the first frame of a GIF into straight RGBA pixels at logical screen
 * dimensions. Later frames, loop extensions and disposal of subsequent frames
 * are never decoded.
 */
export function decodeGifFirstFrame(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 13) throw new Error('gif: truncated header')
  const signature = buffer.toString('ascii', 0, 6)
  if (signature !== 'GIF87a' && signature !== 'GIF89a') throw new Error('gif: unsupported signature')
  const width = buffer.readUInt16LE(6)
  const height = buffer.readUInt16LE(8)
  if (width <= 0 || height <= 0 || width > MAX_ICON_DIMENSION || height > MAX_ICON_DIMENSION
    || width * height > MAX_ICON_PIXELS) {
    throw new Error('gif: unsupported dimensions')
  }
  const packed = buffer[10]
  let offset = 13
  let globalTable = null
  if ((packed & 0x80) !== 0) {
    const entries = 1 << ((packed & 0x07) + 1)
    const size = entries * 3
    if (offset + size > buffer.length) throw new Error('gif: truncated global color table')
    globalTable = buffer.subarray(offset, offset + size)
    offset += size
  }
  const backgroundIndex = globalTable === null ? -1 : buffer[11]
  let transparentIndex = -1
  const canvas = new Uint8Array(width * height * 4)

  while (offset < buffer.length) {
    const marker = buffer[offset++]
    if (marker === 0x3b) break
    if (marker === 0x21) {
      if (offset >= buffer.length) throw new Error('gif: truncated extension')
      const label = buffer[offset++]
      if (label === 0xf9) {
        if (offset >= buffer.length) throw new Error('gif: truncated graphic control extension')
        const blockSize = buffer[offset]
        if (blockSize >= 4) {
          const packedGce = buffer[offset + 1]
          transparentIndex = (packedGce & 0x01) !== 0 ? buffer[offset + 4] : -1
        } else {
          transparentIndex = -1
        }
        offset = skipSubBlocks(buffer, offset)
      } else {
        offset = skipSubBlocks(buffer, offset)
      }
      continue
    }
    if (marker !== 0x2c) throw new Error('gif: unexpected block')
    if (offset + 9 > buffer.length) throw new Error('gif: truncated image descriptor')
    const left = buffer.readUInt16LE(offset)
    const top = buffer.readUInt16LE(offset + 2)
    const frameWidth = buffer.readUInt16LE(offset + 4)
    const frameHeight = buffer.readUInt16LE(offset + 6)
    const imagePacked = buffer[offset + 8]
    offset += 9
    if (frameWidth <= 0 || frameHeight <= 0 || frameWidth > MAX_ICON_DIMENSION || frameHeight > MAX_ICON_DIMENSION) {
      throw new Error('gif: unsupported frame dimensions')
    }
    let localTable = null
    if ((imagePacked & 0x80) !== 0) {
      const entries = 1 << ((imagePacked & 0x07) + 1)
      const size = entries * 3
      if (offset + size > buffer.length) throw new Error('gif: truncated local color table')
      localTable = buffer.subarray(offset, offset + size)
      offset += size
    }
    if (offset >= buffer.length) throw new Error('gif: missing LZW code size')
    const minCodeSize = buffer[offset++]
    const { data, offset: afterData } = readSubBlocks(buffer, offset)
    offset = afterData
    const table = localTable ?? globalTable
    if (table === null) throw new Error('gif: missing color table')
    const paletteEntries = Math.floor(table.length / 3)

    // Uncovered areas of the first frame use the logical screen background
    // color unless the frame declares a transparent index.
    if (transparentIndex < 0 && width * height > 0) {
      let r = 0
      let g = 0
      let b = 0
      if (backgroundIndex >= 0 && backgroundIndex < paletteEntries) {
        r = table[backgroundIndex * 3]
        g = table[backgroundIndex * 3 + 1]
        b = table[backgroundIndex * 3 + 2]
      }
      for (let i = 0; i < canvas.length; i += 4) {
        canvas[i] = r
        canvas[i + 1] = g
        canvas[i + 2] = b
        canvas[i + 3] = 255
      }
    }

    const indices = decodeLzw(minCodeSize, data, frameWidth * frameHeight)
    const interlaced = (imagePacked & 0x40) !== 0
    const rowOrder = interlaced ? interlaceRows(frameHeight) : null
    for (let sourceRow = 0; sourceRow < frameHeight; sourceRow++) {
      const targetY = top + (rowOrder === null ? sourceRow : rowOrder[sourceRow])
      if (targetY < 0 || targetY >= height) continue
      const frameRow = sourceRow * frameWidth
      for (let x = 0; x < frameWidth; x++) {
        const targetX = left + x
        if (targetX < 0 || targetX >= width) continue
        const index = indices[frameRow + x]
        if (index === transparentIndex || index >= paletteEntries) continue
        const at = (targetY * width + targetX) * 4
        canvas[at] = table[index * 3]
        canvas[at + 1] = table[index * 3 + 1]
        canvas[at + 2] = table[index * 3 + 2]
        canvas[at + 3] = 255
      }
    }
    return { width, height, rgba: canvas }
  }
  throw new Error('gif: no image frame')
}

/** Reduce an animated GIF avatar to a still PNG of its first frame. */
export function gifFirstFrameToPng(buffer) {
  const frame = decodeGifFirstFrame(buffer)
  return encodeRgbaPng(frame.width, frame.height, frame.rgba)
}

// ── animated GIF square crop ────────────────────────────────────────────────
// Custom GIF avatars are center-cropped to a 1:1 square on import. Cropping
// keeps every frame, delay, loop, disposal method, palette and transparency:
// each frame's image descriptor is clipped to the crop window and its LZW
// indices are re-encoded, so the animation is preserved without re-quantizing
// or flattening it.

const MAX_GIF_CROP_DIMENSION = 4096
const MAX_GIF_CROP_PIXELS = 4096 * 4096

function writeGifSubBlocks(data) {
  const parts = []
  for (let offset = 0; offset < data.length; offset += 255) {
    const chunk = data.subarray(offset, offset + 255)
    parts.push(Buffer.from([chunk.length]), Buffer.from(chunk))
  }
  parts.push(Buffer.from([0]))
  return Buffer.concat(parts)
}

function encodeGifLzw(indices, minCodeSize) {
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1
  const bytes = []
  let dictionary = new Map()
  let codeSize = minCodeSize + 1
  let nextCode = endCode + 1
  let bitBuffer = 0
  let bitCount = 0
  const emit = (code) => {
    bitBuffer |= code << bitCount
    bitCount += codeSize
    while (bitCount >= 8) {
      bytes.push(bitBuffer & 0xff)
      bitBuffer >>>= 8
      bitCount -= 8
    }
  }
  const resetDictionary = () => {
    dictionary = new Map()
    codeSize = minCodeSize + 1
    nextCode = endCode + 1
  }
  emit(clearCode)
  if (indices.length > 0) {
    let prefix = indices[0]
    for (let i = 1; i < indices.length; i++) {
      const value = indices[i]
      const key = (prefix << 8) | value
      const found = dictionary.get(key)
      if (found !== undefined) {
        prefix = found
        continue
      }
      emit(prefix)
      if (nextCode < 4096) {
        dictionary.set(key, nextCode)
        nextCode += 1
        // The decoder adds the same entry one code later, so the encoder only
        // widens codes once its dictionary has passed the current limit.
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize += 1
      } else {
        emit(clearCode)
        resetDictionary()
      }
      prefix = value
    }
    emit(prefix)
    // The decoder adds a final dictionary entry for the last emitted code
    // before reading EOI, which can widen the EOI code.
    if (nextCode === (1 << codeSize) && codeSize < 12) codeSize += 1
  }
  emit(endCode)
  if (bitCount > 0) bytes.push(bitBuffer & 0xff)
  return Buffer.from(bytes)
}

/**
 * Center-crop an animated GIF to a 1:1 square, preserving all frames, delays,
 * loop count, transparency, disposal methods and palettes. A GIF that is
 * already square is returned unchanged.
 */
export function cropGifToSquare(source) {
  const buffer = Buffer.isBuffer(source) ? source : Buffer.from(source)
  if (buffer.length < 13) throw new Error('gif: truncated header')
  const signature = buffer.toString('ascii', 0, 6)
  if (signature !== 'GIF87a' && signature !== 'GIF89a') throw new Error('gif: unsupported signature')
  const width = buffer.readUInt16LE(6)
  const height = buffer.readUInt16LE(8)
  if (width <= 0 || height <= 0 || width > MAX_GIF_CROP_DIMENSION || height > MAX_GIF_CROP_DIMENSION
    || width * height > MAX_GIF_CROP_PIXELS) {
    throw new Error('gif: unsupported dimensions')
  }
  if (width === height) return buffer

  const sourcePacked = buffer[10]
  let offset = 13
  let globalTable = null
  let globalBits = 0
  if ((sourcePacked & 0x80) !== 0) {
    globalBits = (sourcePacked & 0x07) + 1
    const size = (1 << globalBits) * 3
    if (offset + size > buffer.length) throw new Error('gif: truncated global color table')
    globalTable = Buffer.from(buffer.subarray(offset, offset + size))
    offset += size
  }
  const backgroundIndex = globalTable === null ? 0 : buffer[11]
  let loopCount = null
  let pendingGce = null
  const frames = []

  while (offset < buffer.length) {
    const marker = buffer[offset++]
    if (marker === 0x3b) break
    if (marker === 0x21) {
      if (offset >= buffer.length) throw new Error('gif: truncated extension')
      const label = buffer[offset++]
      if (label === 0xf9) {
        if (offset >= buffer.length) throw new Error('gif: truncated graphic control extension')
        const blockSize = buffer[offset]
        if (offset + 1 + blockSize > buffer.length) throw new Error('gif: truncated graphic control extension')
        if (blockSize >= 4) {
          const data = buffer.subarray(offset + 1, offset + 1 + blockSize)
          pendingGce = { packed: data[0], delay: data[1] | (data[2] << 8), transparentIndex: data[3] }
        }
        offset = skipSubBlocks(buffer, offset)
        continue
      }
      if (label === 0xff) {
        if (offset >= buffer.length) throw new Error('gif: truncated application extension')
        const blockSize = buffer[offset]
        if (offset + 1 + blockSize > buffer.length) throw new Error('gif: truncated application extension')
        const identifier = buffer.toString('latin1', offset + 1, offset + 1 + blockSize)
        let cursor = offset + 1 + blockSize
        const parts = []
        let total = 0
        while (cursor < buffer.length) {
          const size = buffer[cursor++]
          if (size === 0) break
          if (cursor + size > buffer.length) throw new Error('gif: truncated application extension')
          parts.push(buffer.subarray(cursor, cursor + size))
          total += size
          cursor += size
        }
        if (identifier === 'NETSCAPE2.0' && total >= 3) {
          const data = Buffer.concat(parts, total)
          if (data[0] === 1) loopCount = data[1] | (data[2] << 8)
        }
        offset = cursor
        continue
      }
      offset = skipSubBlocks(buffer, offset)
      continue
    }
    if (marker !== 0x2c) throw new Error('gif: unexpected block')
    if (offset + 9 > buffer.length) throw new Error('gif: truncated image descriptor')
    const left = buffer.readUInt16LE(offset)
    const top = buffer.readUInt16LE(offset + 2)
    const frameWidth = buffer.readUInt16LE(offset + 4)
    const frameHeight = buffer.readUInt16LE(offset + 6)
    const imagePacked = buffer[offset + 8]
    offset += 9
    if (frameWidth <= 0 || frameHeight <= 0 || frameWidth > MAX_GIF_CROP_DIMENSION || frameHeight > MAX_GIF_CROP_DIMENSION) {
      throw new Error('gif: unsupported frame dimensions')
    }
    let localTable = null
    let localBits = 0
    if ((imagePacked & 0x80) !== 0) {
      localBits = (imagePacked & 0x07) + 1
      const size = (1 << localBits) * 3
      if (offset + size > buffer.length) throw new Error('gif: truncated local color table')
      localTable = Buffer.from(buffer.subarray(offset, offset + size))
      offset += size
    }
    if (offset >= buffer.length) throw new Error('gif: missing LZW code size')
    const minCodeSize = buffer[offset++]
    const { data, offset: afterData } = readSubBlocks(buffer, offset)
    offset = afterData
    frames.push({
      left, top, width: frameWidth, height: frameHeight,
      interlaced: (imagePacked & 0x40) !== 0,
      localTable, localBits, minCodeSize, data, gce: pendingGce,
    })
    pendingGce = null
  }
  if (frames.length === 0) throw new Error('gif: no image frame')

  const side = Math.min(width, height)
  const cropLeft = Math.floor((width - side) / 2)
  const cropTop = Math.floor((height - side) / 2)
  const cropRight = cropLeft + side
  const cropBottom = cropTop + side
  const outputFrames = []

  for (const frame of frames) {
    const palette = frame.localTable ?? globalTable
    if (palette === null) throw new Error('gif: missing color table')
    const x0 = Math.max(frame.left, cropLeft)
    const y0 = Math.max(frame.top, cropTop)
    const x1 = Math.min(frame.left + frame.width, cropRight)
    const y1 = Math.min(frame.top + frame.height, cropBottom)
    if (x1 <= x0 || y1 <= y0) continue
    const outWidth = x1 - x0
    const outHeight = y1 - y0
    const indices = decodeLzw(frame.minCodeSize, frame.data, frame.width * frame.height)
    const streamRowForTarget = new Uint16Array(frame.height)
    if (frame.interlaced) {
      const rowOrder = interlaceRows(frame.height)
      for (let streamRow = 0; streamRow < rowOrder.length; streamRow++) {
        streamRowForTarget[rowOrder[streamRow]] = streamRow
      }
    } else {
      for (let y = 0; y < frame.height; y++) streamRowForTarget[y] = y
    }
    const cropped = Buffer.alloc(outWidth * outHeight)
    const localX = x0 - frame.left
    const localY = y0 - frame.top
    for (let y = 0; y < outHeight; y++) {
      const sourceRow = streamRowForTarget[localY + y] * frame.width + localX
      cropped.set(indices.subarray(sourceRow, sourceRow + outWidth), y * outWidth)
    }
    const bits = frame.localTable === null ? globalBits : frame.localBits
    outputFrames.push({
      left: x0 - cropLeft, top: y0 - cropTop, width: outWidth, height: outHeight,
      localTable: frame.localTable, localBits: frame.localBits,
      minCodeSize: Math.max(2, bits), data: cropped, gce: frame.gce,
    })
  }
  if (outputFrames.length === 0) throw new Error('gif: no frame intersects the square crop')

  const parts = []
  const header = Buffer.alloc(13)
  header.write('GIF89a', 0, 'ascii')
  header.writeUInt16LE(side, 6)
  header.writeUInt16LE(side, 8)
  header[10] = globalTable === null
    ? (sourcePacked & 0x70)
    : (0x80 | (sourcePacked & 0x70) | ((globalBits - 1) & 0x07))
  header[11] = backgroundIndex
  header[12] = 0
  parts.push(header)
  if (globalTable !== null) parts.push(globalTable)
  if (loopCount !== null) {
    const loop = Buffer.alloc(19)
    loop[0] = 0x21
    loop[1] = 0xff
    loop[2] = 0x0b
    loop.write('NETSCAPE2.0', 3, 'ascii')
    loop[14] = 0x03
    loop[15] = 0x01
    loop.writeUInt16LE(loopCount, 16)
    loop[18] = 0x00
    parts.push(loop)
  }
  for (const frame of outputFrames) {
    if (frame.gce !== null) {
      const gce = Buffer.from([
        0x21, 0xf9, 0x04, frame.gce.packed,
        frame.gce.delay & 0xff, (frame.gce.delay >> 8) & 0xff,
        frame.gce.transparentIndex, 0x00,
      ])
      parts.push(gce)
    }
    const descriptor = Buffer.alloc(10)
    descriptor[0] = 0x2c
    descriptor.writeUInt16LE(frame.left, 1)
    descriptor.writeUInt16LE(frame.top, 3)
    descriptor.writeUInt16LE(frame.width, 5)
    descriptor.writeUInt16LE(frame.height, 7)
    descriptor[9] = frame.localTable === null ? 0 : (0x80 | ((frame.localBits - 1) & 0x07))
    parts.push(descriptor)
    if (frame.localTable !== null) parts.push(frame.localTable)
    parts.push(Buffer.from([frame.minCodeSize]))
    parts.push(writeGifSubBlocks(encodeGifLzw(frame.data, frame.minCodeSize)))
  }
  parts.push(Buffer.from([0x3b]))
  return Buffer.concat(parts)
}

/** Read pixel dimensions for the image formats accepted as avatars. */
export function imageSize(buffer, mime) {
  if (!Buffer.isBuffer(buffer)) return null
  try {
    if (mime === 'image/png') {
      if (buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
    }
    if (mime === 'image/gif') {
      if (buffer.length < 10) return null
      const signature = buffer.toString('ascii', 0, 6)
      if (signature !== 'GIF87a' && signature !== 'GIF89a') return null
      return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) }
    }
    if (mime === 'image/jpeg') {
      if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null
      let offset = 2
      while (offset + 4 <= buffer.length) {
        if (buffer[offset] !== 0xff) { offset += 1; continue }
        const marker = buffer[offset + 1]
        if (marker === 0xff) { offset += 1; continue }
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue }
        if (marker === 0xd9 || marker === 0xda) break
        const length = buffer.readUInt16BE(offset + 2)
        if (length < 2) break
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)
          || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
          if (offset + 9 <= buffer.length) {
            return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) }
          }
          break
        }
        offset += 2 + length
      }
      return null
    }
    if (mime === 'image/webp') {
      if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF'
        || buffer.toString('ascii', 8, 12) !== 'WEBP') return null
      const chunk = buffer.toString('ascii', 12, 16)
      if (chunk === 'VP8X') {
        return {
          width: 1 + buffer.readUIntLE(24, 3),
          height: 1 + buffer.readUIntLE(27, 3),
        }
      }
      if (chunk === 'VP8L') {
        const bits = buffer.readUInt32LE(21)
        return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
      }
      if (chunk === 'VP8 ') {
        return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff }
      }
    }
  } catch {}
  return null
}
