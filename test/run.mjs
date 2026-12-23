// Run the non-browser test suite sequentially. Test processes use isolated
// temporary data directories and ephemeral TLS certificates.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const testDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(testDir, '..')
const files = [
  'tunnel.mjs',
  'tunnel-api.mjs',
  'hot-reload.mjs',
  'sse-teardown.mjs',
  'harness.mjs',
  'certificates.mjs',
  'public-access.mjs',
  'device-settings.mjs',
  'honeypot-injection.mjs',
  'honeypot-countermeasures.mjs',
  'updater.mjs',
  'update-api.mjs',
  'client-card-smoke.mjs',
  'avatar-icon.mjs',
  'avatar.mjs',
  'file-reference.mjs',
  'media-preview.mjs',
  'archive-preview.mjs',
  'isolation-gateway.mjs',
  'isolation-runtime.mjs',
]

let failed = 0
for (const file of files) {
  console.log(`\n===== ${file} =====`)
  const result = spawnSync(process.execPath, [path.join(testDir, file)], {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
    timeout: 180000,
  })
  if (result.error) console.error(`${file}: ${result.error.message}`)
  if (result.status !== 0) {
    failed++
    console.error(`FAILED ${file} (exit ${result.status ?? result.signal ?? 'unknown'})`)
  }
}
console.log(`\n${failed === 0 ? 'TEST SUITE PASSED' : `TEST SUITE FAILED (${failed})`}`)
process.exit(failed === 0 ? 0 : 1)
