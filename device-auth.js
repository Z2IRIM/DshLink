/**
 * Device enrollment and whitelist for the public DSH endpoint.
 *
 * Two device credential types are supported:
 *  - mTLS devices: Cloudflare-managed client certificates. The private key is
 *    generated only to build a one-time PKCS#12; only certificate metadata is
 *    persisted. Cloudflare validates the leaf at the edge and forwards it in
 *    the RFC 9440 Client-Cert header, which is checked against the whitelist.
 *  - Device-key devices: browser WebCrypto ECDSA P-256 keys. Only the public
 *    JWK is persisted; login uses a one-time challenge and signature proof.
 */
import https from 'node:https'
import path from 'node:path'
import fsp from 'node:fs/promises'
import { createRequire } from 'node:module'
import { randomBytes, randomUUID, generateKeyPairSync, X509Certificate, createPublicKey, verify as verifySignature } from 'node:crypto'

const require = createRequire(import.meta.url)
const forge = require('./vendor/node-forge/lib/index.js')
const qrcode = require('./vendor/qrcode-generator.cjs')

const AUTH_WINDOW_MS = 5 * 60 * 1000
const MAX_ENROLL_ATTEMPTS = 8
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 12
const MAX_ACTIVE_DEVICES = 100
const LAST_SEEN_PERSIST_MS = 60 * 1000
const DEVICE_CHALLENGE_TTL_MS = 60 * 1000
const MAX_DEVICE_CHALLENGES = 5000

const clientError = (status, message) => Object.assign(new Error(message), { status })

function now() { return Date.now() }
function clampString(value, max = 64) {
  return Array.from(String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, max).join('')
}
function normalizeCode(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}
function formatCode(code) {
  const value = normalizeCode(code)
  return `${value.slice(0, 4)}-${value.slice(4, 8)}-${value.slice(8, 12)}`
}
function generateEnrollmentCode() {
  let out = ''
  for (const byte of randomBytes(CODE_LENGTH)) out += CODE_ALPHABET[byte % CODE_ALPHABET.length]
  return out
}
function normalizeFingerprint(value) {
  return String(value ?? '').replace(/[^0-9a-f]/gi, '').toLowerCase()
}
function normalizeSerial(value) {
  return String(value ?? '').replace(/[^0-9a-f]/gi, '').replace(/^0+/, '').toLowerCase()
}
function safeFileName(name) {
  const base = clampString(name, 48).replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '')
  return base || 'device'
}

function parseClientCertificateHeader(header) {
  if (typeof header !== 'string') return undefined
  const value = header.trim()
  if (!value) return undefined
  let encoded = value
  const first = value.indexOf(':')
  const second = first >= 0 ? value.indexOf(':', first + 1) : -1
  // RFC 9440 byte sequence: :base64url: optionally followed by parameters.
  if (first >= 0 && second > first + 1) encoded = value.slice(first + 1, second)
  encoded = encoded.replace(/\s+/g, '')
  if (!encoded) return undefined
  try {
    return new X509Certificate(Buffer.from(encoded, 'base64url'))
  } catch {
    return undefined
  }
}

async function writeAtomic(file, contents) {
  const tmp = `${file}.${randomBytes(6).toString('hex')}.tmp`
  await fsp.writeFile(tmp, contents, { mode: 0o600 })
  try {
    await fsp.rename(tmp, file)
  } catch {
    await fsp.rm(file, { force: true })
    await fsp.rename(tmp, file)
  }
}

function makeKeyAndCsr(commonName) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' })
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' })
  const csr = forge.pki.createCertificationRequest()
  csr.publicKey = forge.pki.publicKeyFromPem(publicPem)
  csr.setSubject([
    { name: 'commonName', value: commonName },
    { name: 'organizationName', value: 'DshLink' },
  ])
  csr.sign(forge.pki.privateKeyFromPem(privatePem), forge.md.sha256.create())
  return { privatePem, csrPem: forge.pki.certificationRequestToPem(csr) }
}

function makePkcs12(privatePem, certificatePem, password, friendlyName) {
  const key = forge.pki.privateKeyFromPem(privatePem)
  const cert = forge.pki.certificateFromPem(certificatePem)
  const asn1 = forge.pkcs12.toPkcs12Asn1(key, [cert], password, {
    algorithm: '3des',
    count: 2048,
    friendlyName,
    generateLocalKeyId: true,
  })
  return Buffer.from(forge.asn1.toDer(asn1).getBytes(), 'binary')
}

function makeQrDataUrl(text) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const svg = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true })
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`
}

export function createDeviceAuth({ config, dataDir, audit = () => {}, logger = console }) {
  const devicesFile = path.join(dataDir, 'devices.json')
  const enabled = config?.enabled === true
  let appHost = enabled ? config.appHost : undefined
  let authHost = enabled ? config.authHost : undefined
  let honeypotHost = enabled ? config.honeypotHost : undefined
  const zoneId = enabled ? config.zoneId : undefined
  const apiTokenFile = enabled ? config.apiTokenFile : undefined
  const certValidityDays = enabled ? (config.certValidityDays ?? 3650) : 3650

  let devices = []
  let deviceWriteChain = Promise.resolve()
  let authorization
  let enrolling = false
  const deviceChallenges = new Map()

  function publicDevice(device) {
    return {
      id: device.id,
      name: device.name,
      authType: device.authType ?? 'mtls',
      commonName: device.commonName ?? null,
      serial: device.serial ?? null,
      fingerprint: device.fingerprint ?? null,
      createdAt: device.createdAt ?? null,
      lastSeenAt: device.lastSeenAt ?? null,
      expiresAt: device.expiresAt ?? null,
      revokedAt: device.revokedAt ?? null,
      status: device.revokedAt ? 'revoked' : 'active',
    }
  }

  function normalizeWebcryptoPublicKey(value) {
    if (!value || typeof value !== 'object' || value.kty !== 'EC' || value.crv !== 'P-256'
      || typeof value.x !== 'string' || typeof value.y !== 'string' || value.x === '' || value.y === '') {
      throw clientError(400, 'invalid WEBCRYPTO public key')
    }
    const jwk = { kty: 'EC', crv: 'P-256', x: value.x, y: value.y }
    try {
      createPublicKey({ key: jwk, format: 'jwk' })
    } catch {
      throw clientError(400, 'invalid WEBCRYPTO public key')
    }
    return jwk
  }

  function persistDevices() {
    const snapshot = JSON.stringify({ version: 1, devices }, null, 2)
    deviceWriteChain = deviceWriteChain
      .then(() => writeAtomic(devicesFile, snapshot))
      .catch((error) => { logger.warn?.(`lan-remote: devices persist failed: ${error?.message ?? error}`) })
    return deviceWriteChain
  }

  async function load() {
    if (!enabled) return
    try {
      const doc = JSON.parse(await fsp.readFile(devicesFile, 'utf8'))
      const stored = Array.isArray(doc.devices)
        ? doc.devices.filter((item) => item && (typeof item.fingerprint === 'string'
          || (item.authType === 'webcrypto' && item.publicKeyJwk && typeof item.publicKeyJwk.x === 'string')))
        : []
      // Revoked records are kept for the current session (visible in the admin
      // card), then dropped on the next reload. The audit log keeps the history.
      devices = stored.filter((item) => !item.revokedAt)
      if (devices.length !== stored.length) void persistDevices()
    } catch (error) {
      if (error?.code !== 'ENOENT') logger.warn?.(`lan-remote: devices load failed: ${error?.message ?? error}`)
      devices = []
    }
  }

  function activeDevices() {
    return devices.filter((device) => !device.revokedAt)
  }

  function clearExpiredWindow() {
    if (!authorization) return undefined
    if (now() >= authorization.expiresAt) {
      audit('authorization-window-expired', { windowId: authorization.windowId })
      authorization = undefined
      return undefined
    }
    return authorization
  }

  function isActive() {
    return clearExpiredWindow() !== undefined
  }

  function authorizationView() {
    const active = clearExpiredWindow()
    if (!active) return { active: false }
    return {
      active: true,
      windowId: active.windowId,
      code: formatCode(active.code),
      authUrl: active.authUrl,
      qrDataUrl: active.qrDataUrl,
      issuedAt: active.issuedAt,
      expiresAt: active.expiresAt,
      remainingMs: Math.max(0, active.expiresAt - now()),
      attemptsRemaining: Math.max(0, MAX_ENROLL_ATTEMPTS - active.attempts),
    }
  }

  function startAuthorization() {
    if (!enabled) throw clientError(400, 'device access is disabled')
    if (activeDevices().length >= MAX_ACTIVE_DEVICES) throw clientError(409, 'active device limit reached (100)')
    const code = generateEnrollmentCode()
    const issuedAt = now()
    const authUrl = `https://${authHost}/?code=${encodeURIComponent(formatCode(code))}`
    authorization = {
      windowId: `auth_${randomBytes(8).toString('hex')}`,
      code,
      issuedAt,
      expiresAt: issuedAt + AUTH_WINDOW_MS,
      attempts: 0,
      authUrl,
      qrDataUrl: makeQrDataUrl(authUrl),
    }
    audit('authorization-window-started', { windowId: authorization.windowId, expiresAt: authorization.expiresAt })
    return authorizationView()
  }

  function stopAuthorization() {
    if (authorization) {
      audit('authorization-window-stopped', { windowId: authorization.windowId })
      authorization = undefined
    }
    return { active: false }
  }

  /* Hostnames are editable from the settings card; keep the authorization URL in sync. */
  function updateHosts(next = {}) {
    if (typeof next.appHost === 'string' && next.appHost !== '') appHost = next.appHost
    if (typeof next.authHost === 'string' && next.authHost !== '') authHost = next.authHost
    if (typeof next.honeypotHost === 'string') honeypotHost = next.honeypotHost
    return { appHost, authHost, honeypotHost }
  }

  function issueChallenge() {
    const stamp = now()
    for (const [key, value] of deviceChallenges) {
      if (value.expiresAt <= stamp) deviceChallenges.delete(key)
    }
    while (deviceChallenges.size >= MAX_DEVICE_CHALLENGES) {
      const oldest = deviceChallenges.keys().next().value
      if (oldest === undefined) break
      deviceChallenges.delete(oldest)
    }
    const challenge = randomBytes(32).toString('base64url')
    const expiresAt = stamp + DEVICE_CHALLENGE_TTL_MS
    deviceChallenges.set(challenge, { expiresAt })
    return { challenge, expiresAt, algorithm: 'ECDSA-P256-SHA256', messageFormat: 'dsh-device-login-v1' }
  }

  function verifyWebcryptoProof({ deviceId, challenge, signature, username } = {}) {
    if (typeof deviceId !== 'string' || typeof challenge !== 'string' || typeof signature !== 'string'
      || typeof username !== 'string') {
      return { ok: false, reason: 'invalid_request' }
    }
    const pending = deviceChallenges.get(challenge)
    if (!pending) return { ok: false, reason: 'unknown_challenge' }
    deviceChallenges.delete(challenge)
    if (pending.expiresAt <= now()) return { ok: false, reason: 'expired_challenge' }
    const device = devices.find((item) => item.id === deviceId && item.authType === 'webcrypto' && !item.revokedAt)
    if (!device) return { ok: false, reason: 'unknown_device' }
    const message = `dsh-device-login-v1\n${deviceId}\n${challenge}\n${username}`
    let valid = false
    try {
      const publicKey = createPublicKey({ key: device.publicKeyJwk, format: 'jwk' })
      valid = verifySignature('sha256', Buffer.from(message, 'utf8'), {
        key: publicKey,
        dsaEncoding: 'ieee-p1363',
      }, Buffer.from(signature, 'base64url'))
    } catch {}
    if (!valid) return { ok: false, reason: 'bad_signature' }
    const stamp = now()
    if (!device.lastSeenAt || stamp - device.lastSeenAt > LAST_SEEN_PERSIST_MS) {
      device.lastSeenAt = stamp
      void persistDevices()
    }
    return { ok: true, device: publicDevice(device) }
  }

  function isActiveWebcryptoDevice(deviceId) {
    return devices.some((item) => item.id === deviceId && item.authType === 'webcrypto' && !item.revokedAt)
  }

  function checkRequest(req) {
    if (!enabled) return { allowed: true }
    if (!req.headers || !req.headers['client-cert']) return { allowed: false, reason: 'missing_certificate' }
    const certificate = parseClientCertificateHeader(req.headers['client-cert'])
    if (!certificate) return { allowed: false, reason: 'invalid_certificate' }
    if (Date.parse(certificate.validTo) <= now()) return { allowed: false, reason: 'expired_certificate' }
    const fingerprint = normalizeFingerprint(certificate.fingerprint256)
    const device = devices.find((item) => item.authType !== 'webcrypto' && !item.revokedAt && normalizeFingerprint(item.fingerprint) === fingerprint)
    if (!device) {
      return { allowed: false, reason: 'not_whitelisted' }
    }
    if (device.expiresAt && Date.parse(device.expiresAt) <= now()) {
      return { allowed: false, reason: 'expired_whitelist' }
    }
    const stamp = now()
    if (!device.lastSeenAt || stamp - device.lastSeenAt > LAST_SEEN_PERSIST_MS) {
      device.lastSeenAt = stamp
      void persistDevices()
    }
    return { allowed: true, device: publicDevice(device) }
  }

  async function readCloudflareToken() {
    if (!apiTokenFile) throw clientError(500, 'Cloudflare API token path is not configured')
    let token
    try {
      token = (await fsp.readFile(apiTokenFile, 'utf8')).trim()
    } catch {
      throw clientError(500, 'Cloudflare API token file is not readable')
    }
    if (!token) throw clientError(500, 'Cloudflare API token is empty')
    return token
  }

  async function cloudflareRequest(method, apiPath, body) {
    const token = await readCloudflareToken()
    const response = await new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : JSON.stringify(body)
      const req = https.request({
        host: 'api.cloudflare.com',
        path: `/client/v4${apiPath}`,
        method,
        headers: {
          authorization: `Bearer ${token}`,
          'user-agent': 'dshlink',
          ...(payload === undefined ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }),
        },
        timeout: 20000,
      }, (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json
          try { json = JSON.parse(text) } catch { return reject(clientError(502, `Cloudflare returned an invalid response (HTTP ${res.statusCode})`)) }
          resolve({ status: res.statusCode, json })
        })
      })
      req.on('timeout', () => req.destroy(new Error('timeout')))
      req.on('error', (error) => reject(clientError(502, `Cloudflare API request failed: ${error?.message ?? error}`)))
      if (payload !== undefined) req.write(payload)
      req.end()
    })
    if (!response.json?.success) {
      const detail = (response.json?.errors ?? []).map((item) => item?.message).filter(Boolean).slice(0, 3).join('; ')
      throw clientError(502, `Cloudflare API error (HTTP ${response.status}): ${detail || 'unknown error'}`)
    }
    return response.json
  }

  async function revokeCloudflareCertificate(certId) {
    if (!certId) return false
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await cloudflareRequest('DELETE', `/zones/${zoneId}/client_certificates/${encodeURIComponent(certId)}`)
        return true
      } catch (error) {
        if (attempt === 2) {
          audit('cloudflare-certificate-revoke-failed', { certId, error: String(error?.message ?? error).slice(0, 200) })
          return false
        }
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
      }
    }
    return false
  }

  async function enroll(body, { ip } = {}) {
    if (!enabled) throw clientError(400, 'device access is disabled')
    const active = clearExpiredWindow()
    if (!active) throw clientError(403, 'authorization is not active or has expired')
    if (enrolling) throw clientError(409, 'another device enrollment is already in progress')
    const code = normalizeCode(body?.code)
    if (!code || code !== active.code) {
      active.attempts += 1
      audit('device-enrollment-failed', { ip, attempts: active.attempts })
      if (active.attempts >= MAX_ENROLL_ATTEMPTS) {
        audit('authorization-window-locked', { windowId: active.windowId, ip })
        authorization = undefined
      }
      throw clientError(403, 'invalid authorization code')
    }
    const name = clampString(body?.name, 64) || '未命名设备'
    if (activeDevices().length >= MAX_ACTIVE_DEVICES) throw clientError(409, 'active device limit reached (100)')
    enrolling = true
    let issuedCertId
    try {
      const deviceId = `dev_${randomUUID().replaceAll('-', '').slice(0, 12)}`
      const commonName = `dsh-${deviceId.slice(4)}`
      const { privatePem, csrPem } = makeKeyAndCsr(commonName)
      const created = await cloudflareRequest('POST', `/zones/${zoneId}/client_certificates`, {
        csr: csrPem,
        validity_days: certValidityDays,
      })
      const result = created.result
      if (!result?.id || typeof result.certificate !== 'string') throw clientError(502, 'Cloudflare did not return a client certificate')
      issuedCertId = result.id
      const certificate = new X509Certificate(result.certificate)
      const fingerprint = normalizeFingerprint(certificate.fingerprint256)
      const serial = normalizeSerial(certificate.serialNumber)
      const expiresAt = Date.parse(result.expires_on) || Date.parse(certificate.validTo)
      const password = randomBytes(12).toString('base64url')
      const p12 = makePkcs12(privatePem, result.certificate, password, commonName)
      const device = {
        id: deviceId,
        name,
        authType: 'mtls',
        commonName,
        certId: result.id,
        serial,
        fingerprint,
        createdAt: now(),
        lastSeenAt: null,
        expiresAt: Number.isFinite(expiresAt) ? expiresAt : null,
        revokedAt: null,
      }
      devices.push(device)
      await persistDevices()
      authorization = undefined
      audit('device-enrolled', { deviceId, name, certId: result.id })
      return {
        device: publicDevice(device),
        appUrl: `https://${appHost}/`,
        certificate: {
          filename: `dsh-${safeFileName(name)}.p12`,
          password,
          p12Base64: p12.toString('base64'),
          expiresAt: device.expiresAt,
          commonName,
        },
      }
    } catch (error) {
      if (issuedCertId) await revokeCloudflareCertificate(issuedCertId)
      throw error
    } finally {
      enrolling = false
    }
  }

  async function enrollKey(body, { ip } = {}) {
    if (!enabled) throw clientError(400, 'device access is disabled')
    const active = clearExpiredWindow()
    if (!active) throw clientError(403, 'authorization is not active or has expired')
    if (enrolling) throw clientError(409, 'another device enrollment is already in progress')
    const code = normalizeCode(body?.code)
    if (!code || code !== active.code) {
      active.attempts += 1
      audit('device-enrollment-failed', { ip, attempts: active.attempts })
      if (active.attempts >= MAX_ENROLL_ATTEMPTS) {
        audit('authorization-window-locked', { windowId: active.windowId, ip })
        authorization = undefined
      }
      throw clientError(403, 'invalid authorization code')
    }
    const name = clampString(body?.name, 64) || '未命名设备'
    if (activeDevices().length >= MAX_ACTIVE_DEVICES) throw clientError(409, 'active device limit reached (100)')
    const publicKeyJwk = normalizeWebcryptoPublicKey(body?.publicKeyJwk)
    enrolling = true
    try {
      const deviceId = `dev_${randomUUID().replaceAll('-', '').slice(0, 12)}`
      const device = {
        id: deviceId,
        name,
        authType: 'webcrypto',
        publicKeyJwk,
        createdAt: now(),
        lastSeenAt: null,
        expiresAt: null,
        revokedAt: null,
      }
      devices.push(device)
      await persistDevices()
      authorization = undefined
      audit('device-enrolled', { deviceId, name, authType: 'webcrypto' })
      return { device: publicDevice(device), appUrl: `https://${appHost}/` }
    } finally {
      enrolling = false
    }
  }

  function listDevices() {
    return [...devices]
      .sort((a, b) => Number(Boolean(b.revokedAt)) - Number(Boolean(a.revokedAt)) || (b.createdAt ?? 0) - (a.createdAt ?? 0))
      .map(publicDevice)
  }

  async function revokeDevice(id) {
    const index = devices.findIndex((item) => item.id === id)
    if (index < 0) throw clientError(404, 'device not found')
    const device = devices[index]
    if (device.revokedAt) {
      devices.splice(index, 1)
      await persistDevices()
      return { device: publicDevice(device), cloudflareRevoked: true }
    }
    device.revokedAt = now()
    audit('device-revoked', { deviceId: device.id, name: device.name, authType: device.authType ?? 'mtls', certId: device.certId ?? null })
    const cloudflareRevoked = device.authType === 'webcrypto'
      ? true
      : await revokeCloudflareCertificate(device.certId)
    devices.splice(index, 1)
    await persistDevices()
    return { device: publicDevice(device), cloudflareRevoked }
  }

  return {
    enabled,
    appHost,
    authHost,
    honeypotHost,
    load,
    isEnabled: () => enabled,
    isActive,
    authorizationView,
    startAuthorization,
    stopAuthorization,
    updateHosts,
    enroll,
    enrollKey,
    issueChallenge,
    verifyWebcryptoProof,
    isActiveWebcryptoDevice,
    checkRequest,
    listDevices,
    revokeDevice,
    activeDeviceCount: () => activeDevices().length,
    authWindowMs: AUTH_WINDOW_MS,
  }
}

export { parseClientCertificateHeader, normalizeFingerprint, normalizeSerial }
