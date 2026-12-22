// Fail when source or static assets are not clean UTF-8:
// BOM, invalid UTF-8, U+FFFD replacement characters, or mojibake markers.
import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const TEXT_EXTS = new Set([
  '.js', '.mjs', '.cjs', '.html', '.htm', '.css', '.json', '.md',
  '.yml', '.yaml', '.ps1', '.txt', '.webmanifest', '.svg',
])
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', 'preview', 'dist'])
// Latin-1 lead characters left behind when UTF-8 bytes are decoded as Windows-1252.
const MOJIBAKE_LEADS = new Set([
  '\u00C3', '\u00C2', '\u00E2', '\u00E6', '\u00E7', '\u00E8', '\u00E9', '\u00E5',
])

const decoder = new TextDecoder('utf-8', { fatal: true })
const problems = []
let checked = 0

function findMojibake(text) {
  let count = 0
  let first = ''
  for (let i = 0; i + 1 < text.length; i++) {
    const ch = text[i]
    const next = text.charCodeAt(i + 1)
    if (MOJIBAKE_LEADS.has(ch) && (next >= 0x80 && next <= 0x2122)) {
      count += 1
      if (first === '') first = ch + text[i + 1]
    }
  }
  return { count, first }
}

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name))
      continue
    }
    if (!TEXT_EXTS.has(extname(entry.name).toLowerCase())) continue
    const file = join(dir, entry.name)
    const rel = relative(ROOT, file).replaceAll('\\', '/')
    const bytes = readFileSync(file)
    checked += 1
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      problems.push(`${rel}: UTF-8 BOM is not allowed`)
    }
    let text
    try {
      text = decoder.decode(bytes)
    } catch {
      problems.push(`${rel}: invalid UTF-8 byte sequence`)
      continue
    }
    if (text.includes('\uFFFD')) problems.push(`${rel}: contains U+FFFD replacement character`)
    const bad = findMojibake(text)
    if (bad.count > 0) problems.push(`${rel}: possible mojibake (${bad.count} matches, first: ${JSON.stringify(bad.first)})`)
  }
}

walk(ROOT)
if (problems.length > 0) {
  console.error(`Encoding check failed (${problems.length} problem(s) across ${checked} file(s)):`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}
console.log(`Encoding check passed: ${checked} text files are clean UTF-8 without BOM`)
