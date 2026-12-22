(() => {
  'use strict'

  const $ = (id) => document.getElementById(id)
  const form = $('enrollForm')
  const codeInput = $('code')
  const nameInput = $('deviceName')
  const submitBtn = $('submitBtn')
  const deviceKeyBtn = $('deviceKeyBtn')
  const scanBtn = $('scanBtn')
  const scanPanel = $('scanPanel')
  const scanVideo = $('scanVideo')
  const scanCanvas = $('scanCanvas')
  const scanStop = $('scanStop')
  const errorBox = $('error')
  const successBox = $('success')
  const successName = $('successName')
  const successExpires = $('successExpires')
  const successAppUrl = $('successAppUrl')
  const browserWarning = $('browserWarning')
  if (browserWarning && /CriOS\//i.test(navigator.userAgent)) {
    browserWarning.textContent = '检测到 iPhone 上的 Chrome。它通常不能使用系统安装的客户端证书；请点击“使用设备密钥”继续，或改用 Safari 安装客户端证书。'
    browserWarning.hidden = false
  }
  const passwordInput = $('installPassword')
  const downloadBtn = $('downloadBtn')

  let scanStream
  let scanFrame
  let scanRunning = false
  let pendingDownload

  const params = new URLSearchParams(location.search)
  const prefilled = params.get('code')
  if (prefilled) codeInput.value = prefilled

  function showError(message) {
    errorBox.textContent = message
    errorBox.hidden = false
  }
  function clearError() {
    errorBox.textContent = ''
    errorBox.hidden = true
  }
  function normalizeCode(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  }
  function formatCode(value) {
    const code = normalizeCode(value)
    if (code.length !== 12) return value
    return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`
  }
  function formatTime(value) {
    if (!value) return '未知'
    try { return new Date(value).toLocaleString() } catch { return String(value) }
  }
  function base64UrlFromText(value) {
    const bytes = new TextEncoder().encode(value)
    let binary = ''
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }
  function makeDownload({ p12Base64, filename }) {
    const binary = atob(p12Base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    const blob = new Blob([bytes], { type: 'application/x-pkcs12' })
    return { blob, filename }
  }
  function startDownload() {
    if (!pendingDownload) return
    const { blob, filename } = makeDownload(pendingDownload)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  function extractCode(text) {
    try {
      const url = new URL(text)
      const code = url.searchParams.get('code')
      if (code) return code
    } catch {}
    return text
  }

  function stopScan() {
    scanRunning = false
    if (scanFrame !== undefined) {
      cancelAnimationFrame(scanFrame)
      scanFrame = undefined
    }
    if (scanStream) {
      for (const track of scanStream.getTracks()) track.stop()
      scanStream = undefined
    }
    scanVideo.srcObject = undefined
    scanPanel.hidden = true
  }

  function scanLoop() {
    if (!scanRunning) return
    if (scanVideo.readyState >= 2) {
      const scale = Math.min(1, 640 / Math.max(1, scanVideo.videoWidth))
      const width = Math.max(1, Math.round(scanVideo.videoWidth * scale))
      const height = Math.max(1, Math.round(scanVideo.videoHeight * scale))
      if (scanCanvas.width !== width || scanCanvas.height !== height) {
        scanCanvas.width = width
        scanCanvas.height = height
      }
      const context = scanCanvas.getContext('2d', { willReadFrequently: true })
      context.drawImage(scanVideo, 0, 0, width, height)
      const image = context.getImageData(0, 0, width, height)
      if (typeof window.jsQR === 'function') {
        const found = window.jsQR(image.data, width, height, { inversionAttempts: 'dontInvert' })
        if (found?.data) {
          codeInput.value = formatCode(extractCode(found.data))
          stopScan()
          submitBtn.focus()
          return
        }
      }
    }
    scanFrame = requestAnimationFrame(scanLoop)
  }

  async function startScan() {
    clearError()
    if (!navigator.mediaDevices?.getUserMedia) {
      showError('当前浏览器不支持摄像头扫码，请手动输入授权码。')
      return
    }
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      scanPanel.hidden = false
      scanVideo.srcObject = scanStream
      await scanVideo.play()
      scanRunning = true
      scanFrame = requestAnimationFrame(scanLoop)
    } catch (error) {
      stopScan()
      showError(`无法使用摄像头：${error?.message || error}`)
    }
  }

  async function submit(event) {
    event.preventDefault()
    clearError()
    const code = normalizeCode(codeInput.value)
    const name = nameInput.value.trim()
    if (!code) { showError('请输入授权码，或使用扫码填入。'); codeInput.focus(); return }
    submitBtn.disabled = true
    submitBtn.textContent = '正在签发证书…'
    try {
      const response = await fetch('/api/enroll', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code, name }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 403) throw new Error(data.error || '授权流程未激活或已过期')
        throw new Error(data.error || `${response.status} ${response.statusText}`)
      }
      pendingDownload = {
        p12Base64: data.certificate.p12Base64,
        filename: data.certificate.filename,
      }
      form.hidden = true
      scanBtn.hidden = true
      successBox.hidden = false
      successName.textContent = data.device?.name || name
      successExpires.textContent = formatTime(data.certificate.expiresAt)
      if (data.appUrl) {
        successAppUrl.href = data.appUrl
        successAppUrl.textContent = data.appUrl
      }
      passwordInput.value = data.certificate.password
      startDownload()
    } catch (error) {
      showError(error?.message || String(error))
    } finally {
      submitBtn.disabled = false
      submitBtn.textContent = '授权并下载证书'
    }
  }

  async function enrollWithDeviceKey() {
    clearError()
    const code = normalizeCode(codeInput.value)
    const name = nameInput.value.trim()
    if (!code) { showError('请输入授权码，或使用扫码填入。'); codeInput.focus(); return }
    if (!globalThis.crypto?.subtle) {
      showError('当前浏览器不支持 WebCrypto，请改用 Safari 和客户端证书。')
      return
    }
    deviceKeyBtn.disabled = true
    submitBtn.disabled = true
    const originalText = deviceKeyBtn.textContent
    deviceKeyBtn.textContent = '正在生成设备密钥…'
    try {
      const keyPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
      const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey)
      const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey)
      const response = await fetch('/api/enroll-key', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code, name, publicKeyJwk }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 403) throw new Error(data.error || '授权流程未激活或已过期')
        throw new Error(data.error || `${response.status} ${response.statusText}`)
      }
      if (!data?.appUrl || !data?.device?.id) throw new Error('服务器未返回真实登录入口')
      const payload = base64UrlFromText(JSON.stringify({
        version: 1,
        deviceId: data.device.id,
        privateKeyJwk,
      }))
      deviceKeyBtn.textContent = '正在进入真实登录入口…'
      window.location.replace(`${data.appUrl}#dshDeviceKey=${payload}`)
    } catch (error) {
      deviceKeyBtn.disabled = false
      submitBtn.disabled = false
      deviceKeyBtn.textContent = originalText
      showError(error?.message || String(error))
    }
  }

  form.addEventListener('submit', submit)
  deviceKeyBtn.addEventListener('click', () => { void enrollWithDeviceKey() })
  scanBtn.addEventListener('click', () => { void startScan() })
  scanStop.addEventListener('click', stopScan)
  downloadBtn.addEventListener('click', startDownload)
  window.addEventListener('pagehide', stopScan)
  // A pasted fully-qualified auth URL is also accepted.
  codeInput.addEventListener('blur', () => {
    if (/^https?:\/\//i.test(codeInput.value.trim())) codeInput.value = formatCode(extractCode(codeInput.value.trim()))
  })
})()
