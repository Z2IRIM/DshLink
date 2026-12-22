// Unit tests for the cloudflared supervisor (no real processes are spawned).
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createCloudflareTunnelManager } from '../tunnel.js'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'lan-remote-tunnel-test-'))
const logFile = path.join(tmp, 'tunnel.log')
const config = {
  managed: true,
  autoStart: false,
  autoRestart: true,
  binary: path.join(tmp, 'cloudflared.exe'),
  configFile: path.join(tmp, 'config.yml'),
  tunnelName: 'dsh-remote',
  logFile,
}

class FakeChild extends EventEmitter {
  constructor(pid) {
    super()
    this.pid = pid
    this.stderr = new EventEmitter()
    this.exitCode = null
    this.killCalls = []
  }
  kill(signal) {
    this.killCalls.push(signal)
    this.exitCode = 0
    setImmediate(() => this.emit('exit', 0, signal ?? 'SIGTERM'))
    return true
  }
}

function makeSpawner(rows) {
  return (binary, args, options) => {
    const child = new FakeChild(1000 + rows.length)
    rows.push({ binary, args, options, child })
    return child
  }
}

const silent = { info() {}, warn() {} }
const baseOptions = {
  spawnImpl: makeSpawner([]),
  existsSyncImpl: () => true,
  detectProcessesImpl: async () => [],
  watchIntervalMs: 25,
  restartBaseMs: 25,
  restartMaxMs: 200,
  stopGraceMs: 300,
  killGraceMs: 100,
  logger: silent,
}

// ── not configured: status only, actions refused ───────────────────────────
{
  const manager = createCloudflareTunnelManager({ ...baseOptions, config: { managed: false } })
  const snapshot = await manager.status()
  assert.equal(snapshot.configured, false)
  assert.equal(snapshot.running, false)
  await assert.rejects(() => manager.start(), (error) => error?.status === 400 && /not configured/.test(error.message))
  await manager.dispose()
  console.log('ok: unmanaged status refuses actions')
}

// ── managed, autoStart off: init does nothing ──────────────────────────────
const spawns = []
const manager = createCloudflareTunnelManager({ ...baseOptions, config, spawnImpl: makeSpawner(spawns) })
await manager.init()
assert.equal(spawns.length, 0)
assert.equal((await manager.status()).running, false)
console.log('ok: init with autoStart off does not spawn')

// ── start spawns the expected command line ────────────────────────────────
let snapshot = await manager.start()
assert.equal(spawns.length, 1)
assert.equal(snapshot.running, true)
assert.equal(snapshot.owned, true)
assert.equal(snapshot.pid, 1000)
assert.deepEqual(spawns[0].args, [
  'tunnel', '--no-autoupdate', '--logfile', logFile, '--config', config.configFile, 'run', 'dsh-remote',
])
assert.equal(spawns[0].options.windowsHide, true)
console.log('ok: start spawns cloudflared with the configured args')

// ── log parsing: connections and meaningful errors ─────────────────────────
await fsp.writeFile(logFile, [
  JSON.stringify({ level: 'info', time: '2026-12-20T00:00:00Z', message: 'Starting tunnel' }),
  JSON.stringify({ level: 'info', connIndex: 0, connection: 'c0', location: 'nrt01', ip: '198.18.2.140', protocol: 'quic', time: '2026-12-20T00:00:01Z', message: 'Registered tunnel connection' }),
  JSON.stringify({ level: 'info', connIndex: 1, connection: 'c1', location: 'nrt02', ip: '198.18.2.141', protocol: 'quic', time: '2026-12-20T00:00:01Z', message: 'Registered tunnel connection' }),
  JSON.stringify({ level: 'error', time: '2026-12-20T00:00:05Z', message: 'failed to run the datagram handler', error: 'boom' }),
  JSON.stringify({ level: 'error', time: '2026-12-20T00:00:06Z', message: 'Request failed', dest: 'https://x/m/api/events' }),
].join('\n') + '\n')
snapshot = await manager.status()
assert.equal(snapshot.connectionCount, 2)
assert.equal(snapshot.connections[0].location, 'nrt01')
assert.equal(snapshot.lastError?.message, 'failed to run the datagram handler')
assert.equal(snapshot.lastError?.error, 'boom')
const tail = await manager.logTail(10)
assert.equal(tail.entries.length, 5)
assert.equal(tail.entries[4].message, 'Request failed')
console.log('ok: status parses connections and ignores Request-failed noise')

// ── unexpected exit: auto restart with backoff ─────────────────────────────
spawns[0].child.emit('exit', 137, null)
await sleep(160)
assert.equal(spawns.length, 2)
snapshot = await manager.status()
assert.equal(snapshot.running, true)
assert.equal(snapshot.owned, true)
assert.equal(snapshot.restarts, 1)
assert.equal(snapshot.lastExit?.code, 137)
console.log('ok: unexpected exit is restarted')

// ── manual stop: no restart afterwards ─────────────────────────────────────
await manager.stop()
snapshot = await manager.status()
assert.equal(snapshot.running, false)
assert.ok(spawns[1].child.killCalls.length > 0)
await sleep(120)
assert.equal(spawns.length, 2)
console.log('ok: manual stop does not restart')

// ── autoRestart off: crash is not restarted ────────────────────────────────
await manager.updateConfig({ autoRestart: false })
await manager.start()
assert.equal(spawns.length, 3)
spawns[2].child.emit('exit', 1, null)
await sleep(120)
assert.equal(spawns.length, 3)
snapshot = await manager.status()
assert.equal(snapshot.running, false)
console.log('ok: autoRestart=false keeps a crashed tunnel stopped')

// ── toggling autoStart off then on starts a stopped tunnel ─────────────────
await manager.updateConfig({ autoRestart: true, autoStart: false })
await manager.updateConfig({ autoStart: true })
await sleep(80)
assert.equal(spawns.length, 4)
snapshot = await manager.status()
assert.equal(snapshot.running, true)
assert.equal(snapshot.autoStart, true)
await manager.stop()

// ── existing process for the same config is adopted, then watched ──────────
let alive = true
const adoptedPid = 4242
const adoptedSpawns = []
const adoptedManager = createCloudflareTunnelManager({
  ...baseOptions,
  config: { ...config, autoStart: true },
  spawnImpl: makeSpawner(adoptedSpawns),
  detectProcessesImpl: async () => [
    { pid: 9999, commandLine: '"cloudflared.exe" tunnel --config "C:/other/config.yml" run other' },
    { pid: adoptedPid, commandLine: `"cloudflared.exe" tunnel --no-autoupdate --logfile "${logFile}" --config "${config.configFile}" run dsh-remote` },
  ],
  isPidAliveImpl: () => alive,
})
await adoptedManager.init()
snapshot = await adoptedManager.status()
assert.equal(adoptedSpawns.length, 0, 'adoption must not spawn a duplicate connector')
assert.equal(snapshot.running, true)
assert.equal(snapshot.adopted, true)
assert.equal(snapshot.owned, false)
assert.equal(snapshot.pid, adoptedPid)
// adopted process disappears -> watchdog restarts it as an owned child
alive = false
await sleep(200)
assert.equal(adoptedSpawns.length, 1)
snapshot = await adoptedManager.status()
assert.equal(snapshot.running, true)
assert.equal(snapshot.owned, true)
assert.equal(snapshot.adopted, false)
await adoptedManager.dispose()
console.log('ok: adoption avoids duplicates and watchdog restarts a dead adopted process')

await manager.dispose()

// ── dispose stops an owned child but leaves an adopted process alone ───────
{
  const rows = []
  const owned = createCloudflareTunnelManager({ ...baseOptions, config: { ...config, autoStart: true }, spawnImpl: makeSpawner(rows) })
  await owned.init()
  assert.equal(rows.length, 1)
  await owned.dispose()
  assert.ok(rows[0].child.killCalls.length > 0, 'dispose must stop a child this plugin spawned')
  await sleep(60)
  assert.equal(rows.length, 1, 'dispose must not trigger a restart')
}
{
  let alive = true
  const adoptedOnly = createCloudflareTunnelManager({
    ...baseOptions,
    config: { ...config, autoStart: true },
    detectProcessesImpl: async () => [
      { pid: 5151, commandLine: `cloudflared tunnel --config "${config.configFile}" run dsh-remote` },
    ],
    isPidAliveImpl: () => alive,
  })
  await adoptedOnly.init()
  await adoptedOnly.dispose()
  assert.equal(alive, true, 'dispose must leave an adopted external process running')
  assert.equal((await adoptedOnly.status()).running, false)
}
console.log('ok: dispose kills owned children and leaves adopted processes alone')

await fsp.rm(tmp, { recursive: true, force: true })
console.log('TUNNEL TESTS DONE')
process.exit(0)
