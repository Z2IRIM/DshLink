// Focused test for the avatar-derived static icon (GIF first-frame extraction).
import fsp from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { inflateSync } from 'node:zlib'
import { cropGifToSquare, decodeGifFirstFrame, encodeRgbaPng, gifFirstFrameToPng, imageSize } from '../avatar-icon.js'

let failures = 0
function check(label, ok, extra = '') {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`)
}
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

// Minimal reader for the PNG subset our encoder writes (8-bit RGBA, filter 0).
function readRgbaPng(bytes) {
  if (!bytes.subarray(0, 8).equals(PNG_SIG)) throw new Error('not a PNG')
  let offset = 8
  let width = 0
  let height = 0
  const idat = []
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.toString('ascii', offset + 4, offset + 8)
    const data = bytes.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error('unexpected PNG layout')
    } else if (type === 'IDAT') {
      idat.push(data)
    } else if (type === 'IEND') {
      break
    }
    offset += 12 + length
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * 4
  const rgba = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1)
    if (raw[row] !== 0) throw new Error('unexpected PNG filter')
    raw.copy(rgba, y * stride, row + 1, row + 1 + stride)
  }
  return { width, height, rgba }
}

const cases = [
  ['preset h first frame', new URL('../web/avatars/h.gif', import.meta.url), '224x224', '33d0ffb781f75fc74fc7b182d68acf3d607f0ffa8f7b02a125458314683f981e'],
  ['preset i first frame', new URL('../web/avatars/i.gif', import.meta.url), '224x224', '802a1607d83cb0cf6debcbc258413aff70fe574f2510c8100d9392db3f6095b6'],
  ['preset j first frame', new URL('../web/avatars/j.gif', import.meta.url), '224x224', '3945f77239e007b4e511fecccbec4c6dcb05b96dff7149a2d513388d92154a56'],
  ['partial transparent first frame', new URL('./fixtures/gif-partial-transparent.gif', import.meta.url), '120x90', '98284dc7ad978f4af09504bbacfc4e7a31bdc96cd65b823c8d533388d1892c9f'],
  ['interlaced first frame', new URL('./fixtures/gif-interlaced.gif', import.meta.url), '73x51', 'c2d470dc390432508464a7c3fe0ae3895dfa808d5743f5b62ed552f4b4409346'],
  ['small palette first frame', new URL('./fixtures/gif-small-palette.gif', import.meta.url), '17x9', '14471f04acb2c5aecbfecc1efac3d88950a55c643bc085f633c4069e97a6e244'],
]

for (const [label, file, size, expectedHash] of cases) {
  try {
    const gif = await fsp.readFile(file)
    const frame = decodeGifFirstFrame(gif)
    check(`${label}: decoded size and pixels`, `${frame.width}x${frame.height}` === size
      && sha256(frame.rgba) === expectedHash, `${frame.width}x${frame.height} ${sha256(frame.rgba)}`)
    const png = gifFirstFrameToPng(gif)
    check(`${label}: encodes a still PNG`, png.subarray(0, 8).equals(PNG_SIG)
      && sha256(png.subarray(0, 6)) !== sha256(gif.subarray(0, 6)) && png.toString('ascii', 1, 4) === 'PNG')
    const decoded = readRgbaPng(png)
    check(`${label}: PNG round-trips the first frame`, `${decoded.width}x${decoded.height}` === size
      && sha256(decoded.rgba) === expectedHash)
    check(`${label}: imageSize reads GIF and PNG dimensions`,
      `${imageSize(gif, 'image/gif')?.width}x${imageSize(gif, 'image/gif')?.height}` === size
      && `${imageSize(png, 'image/png')?.width}x${imageSize(png, 'image/png')?.height}` === size)
  } catch (error) {
    check(`${label}: no error`, false, error?.stack ?? error)
  }
}

// Static avatar formats are passed through unchanged, and imageSize reads them.
try {
  const jpg = await fsp.readFile(new URL('../web/avatars/a.jpg', import.meta.url))
  check('imageSize reads JPEG dimensions', `${imageSize(jpg, 'image/jpeg')?.width}x${imageSize(jpg, 'image/jpeg')?.height}` === '256x256')
  const pif = await fsp.readFile(new URL('./fixtures/avatar.png', import.meta.url))
  check('imageSize reads PNG dimensions', `${imageSize(pif, 'image/png')?.width}x${imageSize(pif, 'image/png')?.height}` === '64x64')
  check('encodeRgbaPng rejects nothing for a tiny image', encodeRgbaPng(1, 1, new Uint8Array([1, 2, 3, 255])).subarray(0, 8).equals(PNG_SIG))
} catch (error) {
  check('static formats: no error', false, error?.stack ?? error)
}

// Center-crop animated GIF avatars to a 1:1 square while preserving animation.
function scanGif(bytes) {
  let offset = 13
  const packed = bytes[10]
  let globalBits = 0
  if ((packed & 0x80) !== 0) {
    globalBits = (packed & 0x07) + 1
    offset += (1 << globalBits) * 3
  }
  const skip = () => {
    while (offset < bytes.length) {
      const n = bytes[offset++]
      if (n === 0) return
      offset += n
    }
  }
  const delays = []
  let frames = 0
  let loop = null
  let pendingDelay = null
  while (offset < bytes.length) {
    const marker = bytes[offset++]
    if (marker === 0x3b) break
    if (marker === 0x21) {
      const label = bytes[offset++]
      if (label === 0xf9) {
        const size = bytes[offset]
        pendingDelay = bytes[offset + 2] | (bytes[offset + 3] << 8)
        offset += 1 + size
        skip()
      } else if (label === 0xff) {
        const size = bytes[offset]
        const id = bytes.toString('ascii', offset + 1, offset + 1 + size)
        offset += 1 + size
        if (id === 'NETSCAPE2.0') {
          while (offset < bytes.length) {
            const n = bytes[offset++]
            if (n === 0) break
            if (n >= 3 && bytes[offset] === 1) loop = bytes[offset + 1] | (bytes[offset + 2] << 8)
            offset += n
          }
        } else skip()
      } else skip()
      continue
    }
    if (marker === 0x2c) {
      frames += 1
      delays.push(pendingDelay)
      pendingDelay = null
      const imagePacked = bytes[offset + 8]
      offset += 9
      if ((imagePacked & 0x80) !== 0) offset += (1 << ((imagePacked & 0x07) + 1)) * 3
      offset += 1
      skip()
      continue
    }
    throw new Error(`unexpected GIF block 0x${marker.toString(16)}`)
  }
  return { frames, delays, loop }
}

try {
  const square = await fsp.readFile(new URL('../web/avatars/h.gif', import.meta.url))
  check('square GIF is returned unchanged by crop', cropGifToSquare(square).equals(square))

  const source = await fsp.readFile(new URL('./fixtures/gif-non-square.gif', import.meta.url))
  const cropped = cropGifToSquare(source)
  check('non-square GIF is center-cropped to 1:1', cropped.subarray(0, 6).toString('ascii') === 'GIF89a'
    && cropped.readUInt16LE(6) === 100 && cropped.readUInt16LE(8) === 100,
  `${cropped.readUInt16LE(6)}x${cropped.readUInt16LE(8)}`)
  const first = decodeGifFirstFrame(cropped)
  check('cropped GIF first frame matches the centered square',
    sha256(first.rgba) === 'd30c9465f290c5cefa8327ffabc5d68fe5dd93d41a36da86c99989731cbfe4ef',
    sha256(first.rgba))
  const info = scanGif(cropped)
  check('cropped GIF preserves frames, delays and loop',
    info.frames === 4 && JSON.stringify(info.delays) === '[8,12,16,10]' && info.loop === 3,
    JSON.stringify(info))

  try {
    cropGifToSquare(Buffer.from('GIF89a-damaged'))
    check('damaged non-square GIF rejected by crop', false)
  } catch {
    check('damaged non-square GIF rejected by crop', true)
  }
} catch (error) {
  check('animated GIF crop: no error', false, error?.stack ?? error)
}

// Malformed or hostile GIFs must fail cleanly rather than allocate arbitrarily.
try {
  decodeGifFirstFrame(Buffer.from('GIF89a'))
  check('truncated GIF rejected', false)
} catch {
  check('truncated GIF rejected', true)
}
try {
  const bomb = Buffer.alloc(13)
  bomb.write('GIF89a', 0, 'ascii')
  bomb.writeUInt16LE(60000, 6)
  bomb.writeUInt16LE(60000, 8)
  decodeGifFirstFrame(bomb)
  check('oversized GIF dimensions rejected', false)
} catch {
  check('oversized GIF dimensions rejected', true)
}

console.log(failures === 0 ? 'AVATAR ICON TEST DONE: all passed' : `AVATAR ICON TEST DONE: ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
