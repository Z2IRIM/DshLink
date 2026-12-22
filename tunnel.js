/**
 * Cloudflare Tunnel (cloudflared) process supervisor for the lan-remote plugin.
 *
 * The plugin owns one local cloudflared child process:
 *   - starts it with the plugin when autoStart is enabled;
 *   - adopts an already-running cloudflared for the same config so a DSH restart
 *     does not double-start the tunnel;
 *   - restarts an unexpectedly exited child with exponential backoff;
 *   - exposes status parsed from cloudflared's JSON log (connections, last error,
 *     last exit) and a small tail reader for the settings card.
 *
 * Nothing here talks to the Cloudflare API: the tunnel definition itself stays in
 * the cloudflared config file; only the local connector process is managed.
 */

import { spawn as nodeSpawn, execFile } from 'node:child_process'
import { existsSync as nodeExistsSync } from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'

const DEFAULTS = {
  watchIntervalMs: 2000,
  restartBaseMs: 1000,
  restartMaxMs: 30000,
  stableUptimeMs: 60000,
  stopGraceMs: 4000,
  killGraceMs: 1500,
  logTailBytes: 128 * 1024,
  logReadMaxBytes: 1024 * 1024,
  logEntryLimit: 400,
  logEntryFieldLimit: 600,
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code === 'EPERM'
  }
}

function commandLineMatches(entry, config) {
  const command = String(entry?.commandLine ?? '').toLowerCase().replace(/\\/g, '/')
  if (command === '') return false
  const expectedConfig = String(config.configFile ?? '').toLowerCase().replace(/\\/g, '/')
  if (expectedConfig !== '' && command.includes(expectedConfig)) return true
  const name = String(config.tunnelName ?? '').toLowerCase()
  if (name !== '' && command.includes('cloudflared') && command.includes(`run ${name}`)) return true
  return false
}

function detectWindowsProcesses() {
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = "Get-CimInstance Win32_Process -Filter \"Name='cloudflared.exe'\" | Select-Object ProcessId, CommandLine | ConvertTo-Json -Compress"
  return new Promise((resolve) => {
    execFile(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true, timeout: 8000, maxBuffer: 256 * 1024,
    }, (error, stdout) => {
      if (error) return resolve([])
      try {
        const text = String(stdout ?? '').trim()
        const parsed = text === '' ? [] : JSON.parse(text)
        const rows = Array.isArray(parsed) ? parsed : [parsed]
        resolve(rows
          .filter((row) => row && Number.isInteger(Number(row.ProcessId)))
          .map((row) => ({ pid: Number(row.ProcessId), commandLine: String(row.CommandLine ?? '') })))
      } catch {
        resolve([])
      }
    })
  })
}

function detectPosixProcesses() {
  return new Promise((resolve) => {
    execFile('ps', ['-eo', 'pid=,args='], { timeout: 8000, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      if (error) return resolve([])
      const rows = []
      for (const line of String(stdout ?? '').split('\n')) {
        const match = line.trim().match(/^(\d+)\s+(.*)$/)
        if (match === null) continue
        if (!/(^|[\\/])cloudflared(\s|$)/.test(match[2])) continue
        rows.push({ pid: Number(match[1]), commandLine: match[2] })
      }
      resolve(rows)
    })
  })
}

function taskKill(pid) {
  return new Promise((resolve) => {
    execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, timeout: 8000 }, () => resolve())
  })
}

function clipField(value, limit) {
  if (value === null || value === undefined) return null
  const text = String(value)
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}

/**
 * @param {object} options
 * @param {{managed?: boolean, autoStart?: boolean, autoRestart?: boolean, binary?: string, configFile?: string, tunnelName?: string, logFile?: string}} options.config
 * @param {{info?: Function, warn?: Function}} [options.logger]
 * @param {Function} [options.spawnImpl]        injection seam for tests
 * @param {Function} [options.existsSyncImpl]   injection seam for tests
 * @param {Function} [options.isPidAliveImpl]   injection seam for tests
 * @param {Function} [options.detectProcessesImpl] injection seam for tests
 * @param {string} [options.platform]
 * @param {number} [options.watchIntervalMs]
 * @param {number} [options.restartBaseMs]
 * @param {number} [options.restartMaxMs]
 * @param {number} [options.stableUptimeMs]
 * @param {number} [options.stopGraceMs]
 * @param {number} [options.killGraceMs]
 */
export function createCloudflareTunnelManager(options = {}) {
  const {
    config = {},
    logger = {},
    spawnImpl = nodeSpawn,
    existsSyncImpl = nodeExistsSync,
    isPidAliveImpl = pidAlive,
    platform = process.platform,
    watchIntervalMs = DEFAULTS.watchIntervalMs,
    restartBaseMs = DEFAULTS.restartBaseMs,
    restartMaxMs = DEFAULTS.restartMaxMs,
    stableUptimeMs = DEFAULTS.stableUptimeMs,
    stopGraceMs = DEFAULTS.stopGraceMs,
    killGraceMs = DEFAULTS.killGraceMs,
    logTailBytes = DEFAULTS.logTailBytes,
    logReadMaxBytes = DEFAULTS.logReadMaxBytes,
    logEntryLimit = DEFAULTS.logEntryLimit,
    logEntryFieldLimit = DEFAULTS.logEntryFieldLimit,
    detectProcessesImpl = platform === 'win32' ? detectWindowsProcesses : detectPosixProcesses,
    nowImpl = Date.now,
  } = options

  let cfg = {
    managed: config.managed === true,
    autoStart: config.autoStart !== false,
    autoRestart: config.autoRestart !== false,
    binary: String(config.binary ?? ''),
    configFile: String(config.configFile ?? ''),
    tunnelName: String(config.tunnelName ?? ''),
    logFile: String(config.logFile ?? ''),
  }
  let desired = cfg.managed && cfg.autoStart
  let child = null
  let childStartedAt = 0
  let childToken = 0
  let adopted = null
  let stopping = false
  let disposed = false
  let restartTimer = null
  let nextRestartAt = null
  let backoffMs = restartBaseMs
  let restarts = 0
  let lastExit = null
  let lastError = null
  let problem = null
  const connections = new Map()
  const recentEntries = []
  let logOffset = 0
  let logSize = 0
  let logMtime = null
  let logSyncing = null
  let watchdogTimer = null
  let stderrTail = ''

  const warn = (message) => { try { logger.warn?.(message) } catch {} }
  const info = (message) => { try { logger.info?.(message) } catch {} }

  const runningPid = () => (child && child.pid) || (adopted && adopted.pid) || null
  const isRunning = () => runningPid() !== null

  function assertManaged() {
    if (cfg.managed !== true) {
      throw Object.assign(new Error('cloudflare tunnel management is not configured'), { status: 400 })
    }
  }

  function settingsView() {
    return {
      configured: cfg.managed === true,
      managed: cfg.managed === true,
      autoStart: cfg.autoStart === true,
      autoRestart: cfg.autoRestart === true,
      binary: cfg.binary,
      configFile: cfg.configFile,
      tunnelName: cfg.tunnelName || null,
      logFile: cfg.logFile,
    }
  }

  function clearRestartTimer() {
    if (restartTimer !== null) {
      clearTimeout(restartTimer)
      restartTimer = null
    }
    nextRestartAt = null
  }

  function pushEntry(entry) {
    recentEntries.push(entry)
    if (recentEntries.length > logEntryLimit) recentEntries.splice(0, recentEntries.length - logEntryLimit)
  }

  function applyLogEntry(entry) {
    const message = typeof entry.message === 'string' ? entry.message : ''
    if (entry.level === 'error') {
      // "Request failed" is emitted for every aborted mobile SSE stream; it is
      // normal traffic noise, not a tunnel health problem.
      if (message !== '' && message !== 'Request failed') {
        lastError = {
          time: entry.time ?? null,
          message: clipField(message, logEntryFieldLimit),
          error: clipField(entry.error, logEntryFieldLimit),
          dest: clipField(entry.dest, logEntryFieldLimit),
        }
      }
      return
    }
    if (message === 'Starting tunnel') {
      connections.clear()
      return
    }
    if (message === 'Registered tunnel connection') {
      const key = entry.connIndex ?? entry.connection ?? String(connections.size)
      connections.set(key, {
        connIndex: entry.connIndex ?? null,
        connection: entry.connection ?? null,
        location: entry.location ?? null,
        ip: entry.ip ?? null,
        protocol: entry.protocol ?? null,
        time: entry.time ?? null,
      })
      return
    }
    if (/unregistered|connection lost|failed to serve tunnel connection/i.test(message)) {
      if (entry.connIndex !== undefined) connections.delete(entry.connIndex)
      lastError = {
        time: entry.time ?? null,
        message: clipField(message, logEntryFieldLimit),
        error: clipField(entry.error, logEntryFieldLimit),
        dest: clipField(entry.dest, logEntryFieldLimit),
      }
    }
  }

  async function readNewLogLines() {
    let stat
    try {
      stat = await fsp.stat(cfg.logFile)
    } catch {
      return
    }
    logSize = stat.size
    logMtime = stat.mtimeMs
    if (stat.size < logOffset) {
      // The file was truncated or rotated while we watched it.
      logOffset = 0
      connections.clear()
    }
    if (stat.size === logOffset) return
    if (stat.size - logOffset > logReadMaxBytes) logOffset = stat.size - logReadMaxBytes
    const start = logOffset
    const length = Math.min(stat.size - start, logReadMaxBytes)
    let handle
    try {
      handle = await fsp.open(cfg.logFile, 'r')
      const buffer = Buffer.alloc(length)
      const { bytesRead } = await handle.read(buffer, 0, length, start)
      const chunk = buffer.subarray(0, bytesRead)
      const lastNewline = chunk.lastIndexOf(0x0A)
      // Keep an unfinished trailing line for the next read instead of indexing
      // into the middle of a JSON record.
      if (lastNewline === -1) return
      logOffset = start + lastNewline + 1
      for (const line of chunk.subarray(0, lastNewline + 1).toString('utf8').split('\n')) {
        const text = line.trim()
        if (text === '') continue
        let parsed = null
        try { parsed = JSON.parse(text) } catch {}
        if (parsed !== null && typeof parsed === 'object') {
          const entry = {
            time: parsed.time ?? null,
            level: parsed.level ?? 'info',
            message: typeof parsed.message === 'string' ? parsed.message : '',
            error: parsed.error ?? null,
            dest: parsed.dest ?? null,
          }
          pushEntry(entry)
          applyLogEntry(parsed)
        } else {
          pushEntry({ time: null, level: 'info', message: clipField(text, 400), error: null, dest: null })
        }
      }
    } finally {
      if (handle) await handle.close().catch(() => {})
    }
  }

  async function syncLog() {
    if (logSyncing !== null) return logSyncing
    logSyncing = readNewLogLines()
      .catch((error) => { warn(`lan-remote: tunnel log read failed: ${error?.message ?? error}`) })
      .finally(() => { logSyncing = null })
    return logSyncing
  }

  function scheduleRestart(uptimeMs) {
    if (disposed || !cfg.managed || !desired || !cfg.autoRestart || restartTimer !== null) return
    if (uptimeMs >= stableUptimeMs) backoffMs = restartBaseMs
    const delay = backoffMs
    backoffMs = Math.min(backoffMs * 2, restartMaxMs)
    nextRestartAt = nowImpl() + delay
    restartTimer = setTimeout(() => {
      restartTimer = null
      nextRestartAt = null
      if (disposed || !cfg.managed || !desired || !cfg.autoRestart || isRunning()) return
      void spawnOnce({ counted: true })
    }, delay)
    // Do not keep the host process alive only because a restart is pending.
    if (typeof restartTimer.unref === 'function') restartTimer.unref()
  }

  function handleExit(token, code, signal) {
    if (token !== childToken) return
    if (child === null) return
    const uptimeMs = Math.max(0, nowImpl() - childStartedAt)
    child = null
    childStartedAt = 0
    connections.clear()
    const expected = stopping || !desired
    lastExit = { at: nowImpl(), code: code ?? null, signal: signal ?? null, uptimeMs, expected }
    if (expected) {
      info(`lan-remote: cloudflared stopped (code ${code ?? 'null'})`)
      return
    }
    warn(`lan-remote: cloudflared exited unexpectedly (code ${code ?? 'null'}${signal ? `, signal ${signal}` : ''})`)
    scheduleRestart(uptimeMs)
  }

  function onAttemptFailed() {
    if (disposed || !desired) return
    lastExit = lastExit ?? null
    scheduleRestart(0)
  }

  async function spawnOnce({ counted = false } = {}) {
    if (disposed || !cfg.managed || child !== null || adopted !== null) return
    if (!cfg.binary || !existsSyncImpl(cfg.binary)) {
      problem = `cloudflared executable not found: ${cfg.binary || '(empty)'}`
      warn(`lan-remote: ${problem}`)
      onAttemptFailed()
      return
    }
    if (!cfg.configFile || !existsSyncImpl(cfg.configFile)) {
      problem = `cloudflared config not found: ${cfg.configFile || '(empty)'}`
      warn(`lan-remote: ${problem}`)
      onAttemptFailed()
      return
    }
    problem = null
    let initialOffset = 0
    try { initialOffset = (await fsp.stat(cfg.logFile)).size } catch { initialOffset = 0 }
    try { await fsp.mkdir(path.dirname(cfg.logFile), { recursive: true }) } catch {}
    logOffset = initialOffset
    logSize = initialOffset
    connections.clear()
    lastError = null
    stderrTail = ''
    const args = ['tunnel', '--no-autoupdate', '--logfile', cfg.logFile, '--config', cfg.configFile, 'run']
    if (cfg.tunnelName !== '') args.push(cfg.tunnelName)
    const token = ++childToken
    let proc
    try {
      proc = spawnImpl(cfg.binary, args, {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
        cwd: path.dirname(cfg.configFile),
      })
    } catch (error) {
      problem = `cloudflared failed to start: ${error?.message ?? error}`
      warn(`lan-remote: ${problem}`)
      onAttemptFailed()
      return
    }
    child = proc
    childStartedAt = nowImpl()
    if (counted) restarts += 1
    info(`lan-remote: cloudflared started (pid ${proc.pid ?? '?'})`)
    if (proc.stderr) {
      proc.stderr.on('data', (chunk) => {
        stderrTail = (stderrTail + String(chunk)).slice(-2000)
        const lastLine = stderrTail.trim().split('\n').pop()
        if (lastLine) {
          lastError = { time: new Date(nowImpl()).toISOString(), message: clipField(lastLine, logEntryFieldLimit), error: null, dest: null }
        }
      })
    }
    proc.on('error', (error) => {
      if (token !== childToken) return
      problem = `cloudflared failed: ${error?.message ?? error}`
      warn(`lan-remote: ${problem}`)
      // A spawn error may not be followed by 'exit'; settle it here.
      handleExit(token, null, null)
    })
    proc.on('exit', (code, signal) => {
      handleExit(token, code, signal)
    })
  }

  function checkAdopted() {
    if (adopted === null) return
    if (isPidAliveImpl(adopted.pid)) return
    const pid = adopted.pid
    adopted = null
    connections.clear()
    lastExit = { at: nowImpl(), code: null, signal: null, uptimeMs: 0, expected: !desired }
    if (!desired) return
    warn(`lan-remote: adopted cloudflared process ${pid} exited`)
    scheduleRestart(0)
  }

  function startWatchdog() {
    if (watchdogTimer !== null) return
    watchdogTimer = setInterval(() => {
      checkAdopted()
      void syncLog()
    }, watchIntervalMs)
    if (typeof watchdogTimer.unref === 'function') watchdogTimer.unref()
  }

  async function init() {
    if (!cfg.managed || disposed) return status()
    startWatchdog()
    let matches = []
    try {
      const existing = await detectProcessesImpl()
      if (Array.isArray(existing)) matches = existing.filter((entry) => commandLineMatches(entry, cfg))
    } catch (error) {
      warn(`lan-remote: cloudflared process scan failed: ${error?.message ?? error}`)
    }
    if (matches.length > 0) {
      adopted = { pid: matches[0].pid, startedAt: null }
      // Read what the running process already logged so connections show up.
      logOffset = 0
      await syncLog()
      info(`lan-remote: adopted existing cloudflared (pid ${adopted.pid})`)
    }
    if (desired && !isRunning()) await spawnOnce({ counted: false })
    return status()
  }

  async function start() {
    assertManaged()
    desired = true
    clearRestartTimer()
    backoffMs = restartBaseMs
    if (!isRunning()) await spawnOnce({ counted: false })
    return status()
  }

  async function killOwnedChild() {
    if (child === null) return
    const proc = child
    const pid = proc.pid
    stopping = true
    try { proc.kill() } catch {}
    const softDeadline = nowImpl() + stopGraceMs
    while (child === proc && nowImpl() < softDeadline) await sleep(40)
    if (child === proc) {
      if (platform === 'win32' && pid) await taskKill(pid)
      else try { proc.kill('SIGKILL') } catch {}
      const hardDeadline = nowImpl() + killGraceMs
      while (child === proc && nowImpl() < hardDeadline) await sleep(40)
    }
    stopping = false
    if (child === proc) {
      // The exit event never arrived; forget the process rather than report a
      // phantom "running" state.
      childToken += 1
      child = null
      childStartedAt = 0
      connections.clear()
    }
  }

  async function stopAdopted() {
    if (adopted === null) return
    const pid = adopted.pid
    stopping = true
    try { process.kill(pid, 'SIGTERM') } catch {}
    const softDeadline = nowImpl() + stopGraceMs
    while (isPidAliveImpl(pid) && nowImpl() < softDeadline) await sleep(40)
    if (isPidAliveImpl(pid)) {
      if (platform === 'win32') await taskKill(pid)
      else try { process.kill(pid, 'SIGKILL') } catch {}
      const hardDeadline = nowImpl() + killGraceMs
      while (isPidAliveImpl(pid) && nowImpl() < hardDeadline) await sleep(40)
    }
    stopping = false
    adopted = null
    connections.clear()
    lastExit = { at: nowImpl(), code: null, signal: null, uptimeMs: 0, expected: true }
  }

  async function stop() {
    assertManaged()
    desired = false
    clearRestartTimer()
    await killOwnedChild()
    await stopAdopted()
    return status()
  }

  async function restart() {
    assertManaged()
    await stop()
    return start()
  }

  async function updateConfig(patch = {}) {
    if (typeof patch.autoStart === 'boolean') {
      cfg.autoStart = patch.autoStart
      if (patch.autoStart) {
        desired = true
        if (!isRunning()) {
          clearRestartTimer()
          backoffMs = restartBaseMs
          await spawnOnce({ counted: false })
        }
      }
    }
    if (typeof patch.autoRestart === 'boolean') {
      cfg.autoRestart = patch.autoRestart
      if (!patch.autoRestart) clearRestartTimer()
    }
    return settingsView()
  }

  async function status() {
    await syncLog()
    const now = nowImpl()
    const pid = runningPid()
    const startedAt = child !== null ? childStartedAt : adopted !== null ? adopted.startedAt : null
    return {
      ...settingsView(),
      running: pid !== null,
      owned: child !== null,
      adopted: adopted !== null,
      pid,
      startedAt,
      uptimeMs: startedAt !== null ? Math.max(0, now - startedAt) : null,
      connections: [...connections.values()],
      connectionCount: connections.size,
      lastError,
      lastExit,
      restarts,
      nextRestartAt,
      restartInMs: nextRestartAt === null ? null : Math.max(0, nextRestartAt - now),
      problem,
      logSize,
      logMtime,
      updatedAt: now,
    }
  }

  async function logTail(limit = 120) {
    const requested = Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 120
    const max = Math.min(Math.max(requested, 1), 300)
    let stat
    try { stat = await fsp.stat(cfg.logFile) } catch { return { entries: [], fileSize: 0, mtime: null } }
    const bytes = Math.min(stat.size, logTailBytes)
    const start = stat.size - bytes
    if (bytes === 0) return { entries: [], fileSize: 0, mtime: stat.mtimeMs }
    let handle
    try {
      handle = await fsp.open(cfg.logFile, 'r')
      const buffer = Buffer.alloc(bytes)
      const { bytesRead } = await handle.read(buffer, 0, bytes, start)
      const lines = buffer.subarray(0, bytesRead).toString('utf8').split('\n')
      if (start > 0) lines.shift() // drop the first, possibly partial, line
      const entries = []
      for (const line of lines) {
        const text = line.trim()
        if (text === '') continue
        let parsed = null
        try { parsed = JSON.parse(text) } catch {}
        if (parsed !== null && typeof parsed === 'object') {
          entries.push({
            time: parsed.time ?? null,
            level: parsed.level ?? 'info',
            message: clipField(parsed.message ?? '', logEntryFieldLimit),
            error: clipField(parsed.error, logEntryFieldLimit),
            dest: clipField(parsed.dest, logEntryFieldLimit),
          })
        } else {
          entries.push({ time: null, level: 'info', message: clipField(text, logEntryFieldLimit), error: null, dest: null })
        }
      }
      return { entries: entries.slice(-max), fileSize: stat.size, mtime: stat.mtimeMs }
    } catch (error) {
      return { entries: [], fileSize: stat.size, mtime: stat.mtimeMs, error: String(error?.message ?? error) }
    } finally {
      if (handle) await handle.close().catch(() => {})
    }
  }

  async function dispose() {
    if (disposed) return
    disposed = true
    clearRestartTimer()
    if (watchdogTimer !== null) {
      clearInterval(watchdogTimer)
      watchdogTimer = null
    }
    // An adopted process was not started by this plugin instance; leave it
    // running. A process this plugin spawned belongs to this plugin lifecycle.
    await killOwnedChild()
    adopted = null
  }

  return {
    init,
    start,
    stop,
    restart,
    updateConfig,
    status,
    settings: settingsView,
    logTail,
    dispose,
    isRunning,
  }
}
