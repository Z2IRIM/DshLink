/* DshLink mobile client — talks only to same-origin /m/api. */
(() => {
  'use strict'

  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]

  // ── motion helpers ─────────────────────────────────────────────────
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const MOTION_EASE = 'cubic-bezier(.22, 1, .36, 1)'
  const MOTION_SPRING = 'cubic-bezier(.34, 1.56, .64, 1)'
  const RIPPLE_SELECTOR = 'button, .question-option, a.file-preview-btn'
  function motionEnabled() { return !reducedMotion.matches }
  function playMotion(node, keyframes, options = {}) {
    if (!node || !motionEnabled() || typeof node.animate !== 'function') return null
    try {
      return node.animate(keyframes, {
        duration: 240, easing: MOTION_EASE, fill: 'backwards', ...options,
      })
    } catch { return null }
  }
  function restartCssAnimation(node) {
    if (!node || !motionEnabled()) return
    node.style.animation = 'none'
    void node.offsetWidth
    node.style.animation = ''
  }
  function spawnRipple(host, clientX, clientY) {
    if (!host || host.disabled || host.getAttribute('aria-disabled') === 'true') return
    const rect = host.getBoundingClientRect()
    const size = Math.max(rect.width, rect.height) * 2.1
    if (size <= 0) return
    const ink = document.createElement('span')
    ink.className = 'press-ripple'
    ink.setAttribute('aria-hidden', 'true')
    ink.style.width = ink.style.height = `${size}px`
    ink.style.left = `${clientX - rect.left - size / 2}px`
    ink.style.top = `${clientY - rect.top - size / 2}px`
    host.classList.add('ripple-host')
    host.append(ink)
    ink.addEventListener('animationend', () => ink.remove(), { once: true })
    setTimeout(() => { if (ink.isConnected) ink.remove() }, 800)
  }
  document.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isTrusted || !motionEnabled()) return
    const host = event.target.closest?.(RIPPLE_SELECTOR)
    if (!host) return
    spawnRipple(host, event.clientX, event.clientY)
  }, { passive: true })
  document.addEventListener('click', (event) => {
    if (event.detail !== 0 || !event.isTrusted || !motionEnabled()) return
    const host = event.target.closest?.(RIPPLE_SELECTOR)
    if (!host) return
    const rect = host.getBoundingClientRect()
    spawnRipple(host, rect.left + rect.width / 2, rect.top + rect.height / 2)
  })
  async function copyCode(button) {
    const code = button.closest('.code')?.querySelector('code')?.innerText ?? ''
    let copied = false
    try {
      await navigator.clipboard.writeText(code)
      button.textContent = '已复制'
      copied = true
    } catch {
      button.textContent = '复制失败'
    }
    button.classList.remove('copied', 'failed')
    void button.offsetWidth
    button.classList.add(copied ? 'copied' : 'failed')
    clearTimeout(button._copyTimer)
    button._copyTimer = setTimeout(() => {
      button.textContent = '复制'
      button.classList.remove('copied', 'failed')
    }, 1400)
  }

  const loginView = $('#loginView')
  const loginForm = $('#loginForm')
  const loginUser = $('#loginUser')
  const loginPass = $('#loginPass')
  const loginModeField = $('#loginModeField')
  const loginMode = $('#loginMode')
  const loginError = $('#loginError')
  const loginSubmit = $('#loginSubmit')
  const app = $('#app')
  const appbar = $('.appbar')
  const chat = $('#chat')
  const stream = $('#stream')
  const drawer = $('#drawer')
  const scrim = $('#scrim')
  const menuBtn = $('#menuBtn')
  const closeDrawerBtn = $('#closeDrawer')
  const sessionList = $('#sessionList')
  const sessionSearch = $('#sessionSearch')
  const newChatBtn = $('#newChatBtn')
  const newWorkspaceBtn = $('#newWorkspaceBtn')
  const drawerHintEl = $('#drawerHint')
  const sessionTitle = $('#sessionTitle')
  const connDot = $('#connDot')
  const connText = $('#connText')
  const connRate = $('#connRate')
  const statusChip = $('#statusChip')
  const statusText = $('#statusText')
  const turnbar = $('#turnbar')
  const input = $('#input')
  const composer = $('#composer')
  const composerAttachBtn = $('#composerAttachBtn')
  const goalModeBtn = $('#goalModeBtn')
  const planModeBtn = $('#planModeBtn')
  const slashBtn = $('#slashBtn')
  const modeMenu = $('#modeMenu')
  const goalModeDesc = $('#goalModeDesc')
  const planModeDesc = $('#planModeDesc')
  const goalTray = $('#goalTray')
  const composerMenu = $('#composerMenu')
  const addImageBtn = $('#addImageBtn')
  const addFileBtn = $('#addFileBtn')
  const imageInput = $('#imageInput')
  const fileInput = $('#fileInput')
  const inboxTray = $('#inboxTray')
  const attachmentTray = $('#attachmentTray')
  const usageMeter = $('#usageMeter')
  const usageMeterArc = $('#usageMeterArc')
  const usageMeterValue = $('#usageMeterValue')
  const sendBtn = $('#sendBtn')
  const waterfallBox = $('#waterfallBox')
  const settingsSheet = $('#settingsSheet')
  const statsPopover = $('#statsPopover')
  const statsClose = $('#statsClose')
  const statsDetails = $('#statsDetails')
  const sheetScrim = $('#sheetScrim')
  const sheetStatus = $('#sheetStatus')
  const sheetUser = $('#sheetUser')
  const sheetRole = $('#sheetRole')
  const sheetOrigin = $('#sheetOrigin')
  const composerHint = $('#composerHint')
  const loadProgress = $('#loadProgress')
  const bottomDock = $('#bottomDock')
  const jumpLatestWrap = $('#jumpLatestWrap')
  const jumpLatestBtn = $('#jumpLatestBtn')
  const imagePreview = $('#imagePreview')
  const imagePreviewImg = $('#imagePreviewImg')
  const imagePreviewClose = $('#imagePreviewClose')
  const imagePreviewBadge = $('#imagePreviewBadge')
  const imagePreviewStatus = $('#imagePreviewStatus')
  const imagePreviewLoading = $('#imagePreviewLoading')
  const imagePreviewLoadingLabel = $('#imagePreviewLoadingLabel')
  const imagePreviewLoadingPercent = $('#imagePreviewLoadingPercent')
  const imagePreviewProgress = $('#imagePreviewProgress')
  const imagePreviewProgressFill = $('#imagePreviewProgressFill')
  const textSelectBar = $('#textSelectBar')
  const textSelectLayer = $('#textSelectLayer')
  const filePreview = $('#filePreview')
  const filePreviewName = $('#filePreviewName')
  const filePreviewToggle = $('#filePreviewToggle')
  const filePreviewDownload = $('#filePreviewDownload')
  const filePreviewClose = $('#filePreviewClose')
  const filePreviewBody = $('#filePreviewBody')
  const diffModal = $('#diffModal')
  const diffModalTitle = $('#diffModalTitle')
  const diffModalMeta = $('#diffModalMeta')
  const diffModalBody = $('#diffModalBody')
  const diffModalClose = $('#diffModalClose')
  const diffModalPrev = $('#diffModalPrev')
  const diffModalNext = $('#diffModalNext')
  const modelChip = $('#modelChip')
  const modelChipLabel = $('#modelChipLabel')
  const modelChipEffort = $('#modelChipEffort')
  const modelSheet = $('#modelSheet')
  const modelSheetClose = $('#modelSheetClose')
  const modelSheetBody = $('#modelSheetBody')
  const state = {
    me: null,
    sessions: [],
    workspaces: [],
    workspacesAvailable: false,
    workspaceBusy: false,
    workspaceMenuId: null,
    sessionMenuId: null,
    archivedSessionIds: [],
    collapsedWorkspaces: new Set(),
    modelCatalog: null,
    modelCatalogLoaded: false,
    modelCatalogError: '',
    modelPicker: null,
    modelSelecting: null,
    teamModeSelecting: false,
    teamInfoOpen: false,
    currentId: null,
    currentTitle: '',
    globalEvents: null,
    sessionEvents: null,
    items: [],
    lastSeq: -1,
    running: false,
    live: null,
    replyReminder: false,
    pending: new Map(),
    sending: false,
    hintTimer: 0,
    rafLive: 0,
    historyOldestSeq: null,
    historyHasOlder: false,
    historyLoading: false,
    historyLoadId: 0,
    sessionLoading: false,
    projections: null,
    statsTimer: 0,
    attachments: [],
    creatingSession: false,
    deletingSessionId: null,
    modeBusy: null,
    goalArmed: false,
    inboxEditing: null,
    inboxBusyId: null,
    avatar: 'h',
    avatarSize: 24,
    avatarVersion: '',
    avatarAnimated: false,
    assistantName: 'DeepSeek',
    following: true,
    lastScrollTop: 0,
    touchActive: false,
    touchReleaseAt: 0,
    pendingReplies: new Map(),
    loadingLatestReply: false,
    loadingTail: false,
    loadingStage: '',
    loadingPercent: null,
  }

  const PENDING_REPLIES_KEY = 'dsh-pending-replies'
  function loadPendingReplies() {
    try {
      const stored = JSON.parse(localStorage.getItem(PENDING_REPLIES_KEY) || '{}')
      if (stored && typeof stored === 'object') {
        for (const [sessionId, value] of Object.entries(stored)) {
          if (typeof sessionId === 'string' && value && typeof value.time === 'number') {
            state.pendingReplies.set(sessionId, {
              time: value.time,
              seq: Number.isFinite(value.seq) ? value.seq : null,
            })
          }
        }
      }
    } catch {}
  }
  function savePendingReplies() {
    try {
      const stored = {}
      for (const [sessionId, value] of state.pendingReplies) stored[sessionId] = value
      localStorage.setItem(PENDING_REPLIES_KEY, JSON.stringify(stored))
    } catch {}
  }
  loadPendingReplies()

  let itemRevCounter = 0
  function nextItemRev() {
    itemRevCounter += 1
    return itemRevCounter
  }

  const netMeter = { rx: 0, tx: 0, lastRx: 0, lastTx: 0, lastAt: performance.now(), samples: [] }
  let attachmentRenderRaf = 0
  let goalTrayRenderKey = ''
  let filePreviewState = null
  let filePreviewRequestId = 0
  const changesSummaryCache = new Map()
  const expandedChangesCards = new Set()
  let diffModalState = null
  let diffModalRequestId = 0
  let imagePreviewCloseTimer = 0
  let imagePreviewCloseToken = 0
  let imagePreviewLoadToken = 0
  let imagePreviewAbort = null
  let imagePreviewBlobUrl = null
  const imageDrag = {
    suppressClickUntil: 0,
  }
  // Image preview zoom / pan state and the active touch pointers.
  const imageZoom = { scale: 1, x: 0, y: 0 }
  const imagePointers = new Map()
  let imageGesture = null
  // Custom text selection (the browser's native text options are disabled).
  let textSelection = null
  let textPress = null
  let textPressTimer = 0
  let textSelectSuppressUntil = 0
  let lastMeterPercent = null
  let connectionState = null
  const seenSessionIds = new Set()
  const seenStreamKeys = new Set()
  const animatedInboxKeys = new Set()

  const INBOX_ICONS = {
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4Z"/></svg>',
    remove: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>',
    steer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    cancel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  }

  function noteRxBytes(bytes) {
    if (Number.isFinite(bytes) && bytes > 0) netMeter.rx += bytes
  }
  function noteTxBytes(bytes) {
    if (Number.isFinite(bytes) && bytes > 0) netMeter.tx += bytes
  }
  function noteRxText(text) {
    if (typeof text === 'string' && text.length > 0) netMeter.rx += text.length
  }
  function formatRate(bytesPerSecond) {
    if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '0 B/s'
    if (bytesPerSecond >= 1024 * 1024) return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`
    if (bytesPerSecond >= 1024) return `${(bytesPerSecond / 1024).toFixed(bytesPerSecond >= 10240 ? 0 : 1)} KB/s`
    return `${Math.round(bytesPerSecond)} B/s`
  }
  function startNetRateMeter() {
    setInterval(() => {
      const now = performance.now()
      const seconds = Math.max(0.25, (now - netMeter.lastAt) / 1000)
      const delta = (netMeter.rx - netMeter.lastRx) + (netMeter.tx - netMeter.lastTx)
      netMeter.lastRx = netMeter.rx
      netMeter.lastTx = netMeter.tx
      netMeter.lastAt = now
      netMeter.samples.push(delta / seconds)
      if (netMeter.samples.length > 3) netMeter.samples.shift()
      const rate = netMeter.samples.reduce((sum, value) => sum + value, 0) / netMeter.samples.length
      connRate.textContent = `↕ ${formatRate(rate)}`
      connRate.title = `当前设备与 DSH 之间的传输速率（近 3 秒）：${formatRate(rate)}`
    }, 1000)
  }

  // ── tiny DOM helpers ───────────────────────────────────────────────
  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
  }
  function clockTime(value) {
    const date = toDate(value)
    if (!date) return ''
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  }
  function dayLabel(value) {
    const date = toDate(value)
    if (!date) return ''
    return date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
  }
  function toDate(value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined
    return new Date(value < 1e12 ? value * 1000 : value)
  }
  function relativeTime(value) {
    if (typeof value !== 'number' || value <= 0) return ''
    const diff = Date.now() - value
    if (diff < 60_000) return '刚刚'
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
    return new Date(value).toLocaleDateString()
  }
  function isOperator() { return state.me?.role === 'operator' || state.me?.role === 'admin' }

  async function api(path, { auth = true, ...options } = {}) {
    if (typeof options.body === 'string') noteTxBytes(options.body.length)
    let response
    try {
      response = await fetch(path, {
        credentials: 'same-origin',
        ...options,
        headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers ?? {}) },
      })
    } catch {
      throw new Error('网络错误，请检查连接')
    }
    const type = response.headers.get('content-type') ?? ''
    const text = await response.text()
    noteRxText(text)
    let data = {}
    if (type.includes('json') && text) {
      try { data = JSON.parse(text) } catch {}
    }
    if (response.status === 401) {
      if (auth) onAuthLost()
      const error = new Error(data.error ?? 'unauthorized')
      error.auth = true
      throw error
    }
    if (!response.ok) {
      const error = new Error(data.error ?? `请求失败 (${response.status})`)
      error.status = response.status
      if (typeof data.code === 'string') error.code = data.code
      if (data.details !== undefined) error.details = data.details
      throw error
    }
    return data
  }

  // ── optional WebCrypto device key (for browsers without mTLS support) ──
  const DEVICE_KEY_DB = 'dsh-device-auth'
  const DEVICE_KEY_STORE = 'keys'
  const DEVICE_KEY_ID = 'primary'
  let deviceKeyLoaded = false
  let deviceKeyRecord = null

  function bytesToBase64Url(bytes) {
    let binary = ''
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  function base64UrlToBytes(value) {
    const text = String(value).replace(/-/g, '+').replace(/_/g, '/')
    const padded = text + '='.repeat((4 - (text.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
    return bytes
  }

  function openDeviceKeyDb() {
    return new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new Error('IndexedDB unavailable'))
        return
      }
      const request = indexedDB.open(DEVICE_KEY_DB, 1)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(DEVICE_KEY_STORE)) db.createObjectStore(DEVICE_KEY_STORE)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  function idbGetDeviceKey(db) {
    return new Promise((resolve, reject) => {
      const request = db.transaction(DEVICE_KEY_STORE, 'readonly').objectStore(DEVICE_KEY_STORE).get(DEVICE_KEY_ID)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  function idbPutDeviceKey(db, record) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DEVICE_KEY_STORE, 'readwrite')
      tx.objectStore(DEVICE_KEY_STORE).put(record, DEVICE_KEY_ID)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  }

  async function loadStoredDeviceKey() {
    if (deviceKeyLoaded) return deviceKeyRecord
    deviceKeyLoaded = true
    try {
      const db = await openDeviceKeyDb()
      const record = await idbGetDeviceKey(db)
      db.close()
      if (record?.deviceId && record?.key) deviceKeyRecord = record
    } catch {}
    return deviceKeyRecord
  }

  async function storeDeviceKey(record) {
    const db = await openDeviceKeyDb()
    await idbPutDeviceKey(db, record)
    db.close()
    deviceKeyRecord = record
    deviceKeyLoaded = true
  }

  async function importDeviceKeyFromFragment() {
    if (!location.hash) return
    const encoded = new URLSearchParams(location.hash.slice(1)).get('dshDeviceKey')
    if (!encoded) return
    try {
      const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded)))
      if (!payload?.deviceId || !payload?.privateKeyJwk) throw new Error('invalid device key payload')
      const existing = await loadStoredDeviceKey()
      if (existing?.deviceId) return
      if (!globalThis.crypto?.subtle) throw new Error('WebCrypto unavailable')
      const key = await crypto.subtle.importKey('jwk', payload.privateKeyJwk, {
        name: 'ECDSA', namedCurve: 'P-256',
      }, false, ['sign'])
      await storeDeviceKey({ deviceId: String(payload.deviceId), key })
    } catch (error) {
      console.warn('device key import failed', error)
    } finally {
      if (location.hash) history.replaceState(null, '', location.pathname + location.search)
    }
  }

  function deviceLoginMessage(deviceId, challenge, username) {
    return `dsh-device-login-v1\n${deviceId}\n${challenge}\n${username}`
  }

  async function loginWithDeviceKey(stored, username, password) {
    const { challenge } = await api('/m/api/device/challenge', { auth: false })
    if (typeof challenge !== 'string' || challenge === '') throw new Error('设备挑战获取失败')
    const message = new TextEncoder().encode(deviceLoginMessage(stored.deviceId, challenge, username))
    const signature = new Uint8Array(await crypto.subtle.sign({
      name: 'ECDSA', hash: 'SHA-256',
    }, stored.key, message))
    return api('/m/api/device/login', {
      auth: false,
      method: 'POST',
      body: JSON.stringify({
        username,
        password,
        deviceId: stored.deviceId,
        challenge,
        signature: bytesToBase64Url(signature),
      }),
    })
  }

  async function refreshLoginMode() {
    if (!loginModeField || !loginMode) return
    const stored = await loadStoredDeviceKey()
    if (!stored?.key) {
      loginModeField.hidden = true
      return
    }
    loginModeField.hidden = false
    try {
      const saved = localStorage.getItem('dsh-login-mode')
      if (saved === 'device-key' || saved === 'certificate') loginMode.value = saved
    } catch {}
  }

  function hint(message) {
    if (!message) return
    composerHint.textContent = message
    playMotion(composerHint, [
      { opacity: 0, transform: 'translateY(3px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 190 })
    clearTimeout(state.hintTimer)
    state.hintTimer = setTimeout(() => {
      composerHint.textContent = isOperator() ? '' : '只读'
    }, 4000)
  }

  // ── login / session lifecycle ──────────────────────────────────────
  function showLoginError(message) {
    loginError.textContent = message
    loginError.hidden = !message
    if (message) restartCssAnimation(loginError)
  }
  function showLogin(message) {
    closeConnection()
    state.me = null
    state.currentId = null
    state.sessions = []
    state.sessionLoading = false
    state.loadingLatestReply = false
    state.loadingTail = false
    state.loadingStage = ''
    state.loadingPercent = null
    state.historyLoading = false
    state.creatingSession = false
    state.deletingSessionId = null
    state.modeBusy = null
    state.goalArmed = false
    state.inboxEditing = null
    state.inboxBusyId = null
    clearTimeout(state.statsTimer)
    state.statsTimer = 0
    state.projections = null
    clearAttachments()
    renderStats()
    renderInbox()
    closeSettings()
    closeStats()
    closeFilePreview()
    closeChangesDiffModal()
    closeImagePreview({ immediate: true })
    changesSummaryCache.clear()
    expandedChangesCards.clear()
    syncLoadingIndicator()
    app.hidden = true
    document.documentElement.classList.remove('app-live')
    scheduleAppViewport()
    loginView.hidden = false
    $('#loginServer').textContent = location.origin
    showLoginError(message ?? '')
    void refreshLoginMode()
    setTimeout(() => loginUser.focus(), 0)
  }
  function onAuthLost() {
    if (loginView.hidden === false) return
    state.pending.clear()
    showLogin('登录已失效，请重新登录。')
  }
  function closeConnection() {
    if (state.globalEvents) { state.globalEvents.close(); state.globalEvents = null }
    if (state.sessionEvents) { state.sessionEvents.close(); state.sessionEvents = null }
    state.items = []
    state.lastSeq = -1
    state.running = false
    state.live = null
    state.replyReminder = false
    state.pending.clear()
    clearTimeout(state.hintTimer)
  }

  function avatarTag() {
    return state.avatar === 'custom' ? state.avatarVersion : state.avatar
  }
  function avatarUrl() {
    const tag = avatarTag()
    return tag ? `/m/avatar?v=${encodeURIComponent(tag)}` : '/m/avatar'
  }
  // The tab / home-screen icon is always the still version of the avatar
  // (GIF avatars are reduced to their first frame by the server).
  function iconUrl() {
    const tag = avatarTag()
    return tag ? `/m/icon?v=${encodeURIComponent(tag)}` : '/m/icon'
  }
  function refreshAvatarImages() {
    const href = avatarUrl()
    for (const image of document.querySelectorAll('img[data-avatar-image]')) {
      if (image.getAttribute('src') !== href) image.setAttribute('src', href)
      image.classList.toggle('is-animated', state.avatarAnimated)
    }
    for (const mark of document.querySelectorAll('.empty-mark')) {
      mark.classList.toggle('is-animated', state.avatarAnimated)
    }
  }
  function assistantPlaceholder() {
    const name = state.assistantName
    const latinEdge = /^[A-Za-z0-9]/.test(name) || /[A-Za-z0-9]$/.test(name)
    return latinEdge ? `给 ${name} 发消息…` : `给${name}发消息…`
  }
  function refreshAssistantName() {
    for (const label of document.querySelectorAll('.who-name')) label.textContent = state.assistantName
    if (!app.hidden) syncControls()
  }
  function applyUiSettings(data) {
    const size = Number(data?.avatarSize)
    if (Number.isInteger(size) && size >= 16 && size <= 96) {
      state.avatarSize = size
      document.documentElement.style.setProperty('--chat-avatar-size', `${size}px`)
    }
    if (typeof data?.avatar === 'string' && data.avatar !== '') state.avatar = data.avatar
    state.avatarVersion = typeof data?.avatarVersion === 'string' ? data.avatarVersion : ''
    state.avatarAnimated = data?.avatarAnimated === true
    if (typeof data?.assistantName === 'string' && data.assistantName.trim() !== '') state.assistantName = data.assistantName.trim()
    // The page icon (tab + home screen) and every visible avatar follow the configured avatar.
    const iconHref = iconUrl()
    for (const link of [$('#favicon'), $('#touchIcon')]) {
      if (link) link.href = iconHref
    }
    const manifest = $('#manifestLink')
    if (manifest) {
      const tag = avatarTag()
      manifest.href = tag ? `/m/manifest.webmanifest?v=${encodeURIComponent(tag)}` : '/m/manifest.webmanifest'
    }
    refreshAvatarImages()
    refreshAssistantName()
  }
  async function loadUiSettings() {
    try {
      applyUiSettings(await api('/m/api/ui', { auth: false }))
    } catch {}
  }

  async function boot() {
    await importDeviceKeyFromFragment()
    await refreshLoginMode()
    await loadUiSettings()
    try {
      const { user } = await api('/m/api/auth/me', { auth: false })
      state.me = user
      enterApp()
    } catch (error) {
      if (!error.auth) console.error(error)
      showLogin()
    }
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    const username = loginUser.value.trim()
    const password = loginPass.value
    if (!username || !password) return
    loginSubmit.disabled = true
    loginSubmit.textContent = '登录中…'
    showLoginError('')
    try {
      const storedDeviceKey = await loadStoredDeviceKey()
      const useDeviceKey = Boolean(storedDeviceKey?.key) && loginMode?.value !== 'certificate'
      const { user } = useDeviceKey
        ? await loginWithDeviceKey(storedDeviceKey, username, password)
        : await api('/m/api/auth/login', {
            auth: false,
            method: 'POST',
            body: JSON.stringify({ username, password }),
          })
      state.me = user
      loginPass.value = ''
      enterApp()
    } catch (error) {
      showLoginError(error.message || '登录失败')
    } finally {
      loginSubmit.disabled = false
      loginSubmit.textContent = '登录'
    }
  })

  loginMode?.addEventListener('change', () => {
    try { localStorage.setItem('dsh-login-mode', loginMode.value) } catch {}
  })

  function enterApp() {
    loginView.hidden = true
    document.documentElement.classList.add('app-live')
    app.hidden = false
    scheduleAppViewport()
    autosize()
    const operator = isOperator()
    const roleLabel = state.me?.role === 'admin' ? '管理员' : (operator ? '操作员' : '只读')
    $('#drawerUser').textContent = `${state.me.username} · ${roleLabel}`
    sheetUser.textContent = state.me.username
    sheetRole.textContent = roleLabel
    sheetOrigin.textContent = location.origin
    input.disabled = !operator
    input.placeholder = operator ? assistantPlaceholder() : '只读账户，无法发送消息'
    newChatBtn.hidden = !operator
    composerAttachBtn.hidden = !operator
    composerHint.textContent = operator ? '' : '只读'
    syncControls()
    openGlobalEvents()
    void loadWorkspaces()
    void loadModelCatalog()
    loadSessions().then(() => {
      if (state.currentId && !state.sessions.some((session) => session.id === state.currentId)) state.currentId = null
      if (!state.currentId) {
        const first = state.sessions.find((session) => !session.blank) ?? state.sessions[0]
        if (first) selectSession(first.id)
        else renderStream()
      }
    })
  }

  function bindGlobalEvents() {
    const source = new EventSource('/m/api/events')
    state.globalEvents = source
    source.onopen = () => setConnection(true)
    source.onerror = () => {
      setConnection(false)
      fetch('/m/api/auth/me', { credentials: 'same-origin' }).then((response) => {
        if (response.status === 401) onAuthLost()
      }).catch(() => {})
    }
    source.addEventListener('ui', (event) => {
      noteRxText(event.data)
      try { applyUiSettings(JSON.parse(event.data)) } catch {}
    })
    source.addEventListener('sessions', (event) => {
      noteRxText(event.data)
      try {
        const data = JSON.parse(event.data)
        state.sessions = Array.isArray(data.sessions) ? data.sessions : []
        const current = state.sessions.find((session) => session.id === state.currentId)
        if (current) {
          const running = current.running === true
          if (running && !state.running) {
            state.running = true
            setRunning(true)
            renderStream()
          } else if (!running && state.running && !state.live) {
            state.running = false
            setRunning(false)
            renderStream()
            if (!state.following) {
              state.replyReminder = true
              syncTurnbar()
            }
          }
        }
        renderSessions()
        syncCurrentTitle()
      } catch {}
    })
    source.addEventListener('session-reply', (event) => {
      noteRxText(event.data)
      try {
        const data = JSON.parse(event.data)
        const sessionId = typeof data?.sessionId === 'string' ? data.sessionId : ''
        if (sessionId === '') return
        // The open conversation's own stream already delivers this reply live.
        if (sessionId === state.currentId && state.sessionEvents?.readyState === 1) return
        if (!state.sessions.some((session) => session.id === sessionId)) return
        const seq = Number.isFinite(data.seq) ? data.seq : null
        const previous = state.pendingReplies.get(sessionId)
        if (previous && previous.seq !== null && seq !== null && seq <= previous.seq) return
        state.pendingReplies.set(sessionId, { time: Number(data.time) || Date.now(), seq })
        savePendingReplies()
        renderSessions()
      } catch {}
    })
    source.addEventListener('session-error', (event) => {
      noteRxText(event.data)
      try {
        const data = JSON.parse(event.data)
        const sessionId = typeof data?.sessionId === 'string' ? data.sessionId : ''
        const message = typeof data?.message === 'string' ? data.message : ''
        if (sessionId === '' || message === '' || sessionId !== state.currentId) return
        // Live failures have no turn position to place a durable row at; show
        // them in the composer status line like other immediate failures.
        hint(message)
      } catch {}
    })
    source.addEventListener('waterfall', (event) => {
      noteRxText(event.data)
      try {
        const data = JSON.parse(event.data)
        if (data?.id) {
          state.pending.set(data.id, data)
          renderWaterfall()
          renderSessions()
        }
      } catch {}
    })
    source.addEventListener('waterfall-cancel', (event) => {
      noteRxText(event.data)
      try {
        const data = JSON.parse(event.data)
        state.pending.delete(data.id)
        renderWaterfall()
        renderSessions()
      } catch {}
    })
    source.addEventListener('workspaces', (event) => {
      noteRxText(event.data)
      try { applyWorkspaceState(JSON.parse(event.data)) } catch {}
    })
    source.addEventListener('session-projection', (event) => {
      noteRxText(event.data)
      try {
        const data = JSON.parse(event.data)
        if (!data || typeof data.sessionId !== 'string' || !data.values || typeof data.values !== 'object') return
        if (typeof data.values.title === 'string' && data.values.title !== '') {
          const target = state.sessions.find((session) => session.id === data.sessionId)
          if (target && target.title !== data.values.title) {
            target.title = data.values.title
            if (data.sessionId === state.currentId) {
              state.currentTitle = data.values.title
              setSessionTitle(data.values.title)
            }
            renderSessions()
          }
        }
        if (data.sessionId !== state.currentId) return
        state.projections = { ...(state.projections ?? {}), ...data.values }
        renderStats()
        renderInbox()
        if (!modelSheet.hidden && (Object.hasOwn(data.values, 'agentTeam') || Object.hasOwn(data.values, 'modelSelection'))) {
          renderModelSheet()
        }
      } catch {}
    })
  }
  function openGlobalEvents() {
    if (state.globalEvents) state.globalEvents.close()
    bindGlobalEvents()
  }
  function setConnection(ok) {
    const changed = connectionState !== ok
    connectionState = ok
    connDot.classList.toggle('offline', !ok)
    connDot.classList.toggle('reconnecting', !ok)
    connText.textContent = ok ? `已连接 · ${location.host}` : '连接已断开，正在重连…'
    sheetStatus.textContent = ok ? '已连接' : '正在重连…'
    if (changed) {
      playMotion(connText, [
        { opacity: 0, transform: 'translateY(2px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 190 })
      playMotion(connDot, ok
        ? [
            { transform: 'scale(.5)', opacity: .4 },
            { transform: 'scale(1.28)', opacity: 1 },
            { transform: 'scale(1)', opacity: 1 },
          ]
        : [
            { transform: 'scale(1.2)', opacity: .65 },
            { transform: 'scale(.82)', opacity: 1 },
          ], { duration: 380, easing: MOTION_SPRING })
    }
  }

  async function loadSessions() {
    try {
      const data = await api('/m/api/sessions')
      state.sessions = Array.isArray(data.sessions) ? data.sessions : []
      renderSessions()
      syncCurrentTitle()
    } catch (error) {
      if (!error.auth) hint(error.message)
    }
  }

  function sessionInWorkspace(session, workspaceId) {
    if (!workspaceId) return true
    const workspace = workspaceById(workspaceId)
    return Boolean(workspace && Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(session.id))
  }
  let rowEntering = 0
  function sessionMatchesQuery(session, query) {
    if (!query) return true
    return (session.title ?? '').toLowerCase().includes(query) || (session.cwd ?? '').toLowerCase().includes(query)
  }
  function buildSessionRow(session, options = {}) {
    const showWorkspace = options.showWorkspace !== false
    const row = el('div', 'session-row')
    if (!seenSessionIds.has(session.id)) {
      seenSessionIds.add(session.id)
      row.classList.add('session-enter')
      row.style.setProperty('--enter-i', String(Math.min(rowEntering, 8)))
      rowEntering += 1
    }
    const pendingReply = state.pendingReplies.has(session.id)
    const interactionEntries = [...state.pending.values()].filter((entry) => entry.sessionId === session.id)
    const hasApproval = interactionEntries.some((entry) => entry.event === 'approval/request')
    const hasQuestion = interactionEntries.some((entry) => entry.event === 'user-questions/request')
    const pendingKind = hasApproval ? '待审批' : (hasQuestion ? '待回答' : '')
    const button = el('button', 'session-item' + (session.id === state.currentId ? ' active' : '')
      + (pendingReply ? ' has-reply' : '') + (pendingKind ? ' has-pending' : ''))
    button.type = 'button'
    button.dataset.id = session.id
    const dot = el('span', 's-dot' + (session.running ? ' running' : ''))
    dot.setAttribute('aria-hidden', 'true')
    const main = el('span', 's-main')
    main.append(el('span', 's-title', session.blank ? '新对话' : (session.title || session.id)))
    const metaBits = []
    if (pendingKind) metaBits.push(pendingKind)
    if (pendingReply) metaBits.push('新回复')
    const workspace = showWorkspace ? workspaceOfSession(session) : null
    if (workspace) metaBits.push(workspace.title || workspace.path || '工作区')
    else if (session.cwd) metaBits.push(session.cwd.split(/[\\/]/).filter(Boolean).pop() ?? '')
    if (session.blank) metaBits.push('空白')
    if (session.running) metaBits.push('运行中')
    else if (session.updatedAt) metaBits.push(relativeTime(session.updatedAt))
    main.append(el('span', 's-meta', metaBits.filter(Boolean).join(' · ') || ' '))
    button.append(dot, main)
    row.append(button)
    if (session.blank && isOperator()) {
      const remove = el('button', 'session-delete')
      remove.type = 'button'
      remove.dataset.deleteId = session.id
      remove.disabled = state.deletingSessionId === session.id
      remove.setAttribute('aria-label', '删除空白对话')
      remove.title = '删除空白对话'
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>'
      row.append(remove)
    }
    if (isOperator()) {
      const actions = el('div', 'session-actions')
      const more = el('button', 'session-more')
      more.type = 'button'
      more.dataset.sessionMenu = session.id
      more.title = '对话操作'
      more.setAttribute('aria-label', `对话操作：${session.blank ? '新对话' : (session.title || session.id)}`)
      more.setAttribute('aria-expanded', String(state.sessionMenuId === session.id))
      more.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>'
      actions.append(more)
      if (state.sessionMenuId === session.id) {
        const menu = el('div', 'session-menu')
        const rename = el('button', 'session-menu-item', '重命名')
        rename.type = 'button'
        rename.dataset.sessionRename = session.id
        menu.append(rename)
        if (state.workspacesAvailable) {
          const archived = state.archivedSessionIds.includes(session.id)
          const archive = el('button', 'session-menu-item', archived ? '取消归档' : '归档')
          archive.type = 'button'
          archive.dataset.sessionArchive = session.id
          archive.dataset.sessionArchived = archived ? '1' : '0'
          menu.append(archive)
        }
        actions.append(menu)
      }
      row.append(actions)
    }
    return row
  }
  function appendWorkspaceSection(host, workspace, sessions, ungrouped = false) {
    const key = ungrouped ? '__ungrouped__' : `ws:${workspace.workspaceId}`
    const collapsed = state.collapsedWorkspaces.has(key)
    const section = el('section', 'ws-section' + (collapsed ? ' collapsed' : ''))
    const head = el('div', 'ws-section-head')
    const toggle = el('button', 'ws-toggle')
    toggle.type = 'button'
    toggle.dataset.wsToggle = key
    toggle.setAttribute('aria-expanded', String(!collapsed))
    toggle.innerHTML = '<span class="ws-chevron" aria-hidden="true"></span>'
      + '<span class="ws-folder" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></span>'
    const title = ungrouped ? '未分组' : (workspace.title || workspace.path || workspace.workspaceId)
    toggle.append(el('span', 'ws-name', title))
    if (sessions.length > 0) toggle.append(el('span', 'ws-count', String(sessions.length)))
    head.append(toggle)
    if (!ungrouped && state.workspacesAvailable && isOperator()) {
      const newChat = el('button', 'ws-icon-btn')
      newChat.type = 'button'
      newChat.dataset.wsNew = workspace.workspaceId
      newChat.title = '在此工作区新建对话'
      newChat.setAttribute('aria-label', `在工作区 ${title} 新建对话`)
      newChat.disabled = state.creatingSession || state.workspaceBusy
      newChat.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
      const menu = el('button', 'ws-icon-btn')
      menu.type = 'button'
      menu.dataset.wsMenu = workspace.workspaceId
      menu.title = '工作区操作'
      menu.setAttribute('aria-label', `工作区操作：${title}`)
      menu.setAttribute('aria-expanded', String(state.workspaceMenuId === workspace.workspaceId))
      menu.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>'
      head.append(newChat, menu)
    }
    section.append(head)
    if (!ungrouped && state.workspaceMenuId === workspace.workspaceId) {
      const menu = el('div', 'ws-menu')
      const rename = el('button', 'ws-menu-item', '重命名工作区')
      rename.type = 'button'
      rename.dataset.wsRename = workspace.workspaceId
      rename.disabled = state.workspaceBusy
      const remove = el('button', 'ws-menu-item danger', '删除工作区（保留文件与会话）')
      remove.type = 'button'
      remove.dataset.wsDelete = workspace.workspaceId
      remove.disabled = state.workspaceBusy
      menu.append(rename, remove)
      // Anchor the popup to the "⋯" button, directly underneath it.
      head.append(menu)
    }
    if (!collapsed) {
      const list = el('div', 'ws-sessions')
      for (const session of sessions) list.append(buildSessionRow(session, { showWorkspace: false }))
      section.append(list)
    }
    host.append(section)
  }
  function appendArchivedSection(host, sessions) {
    const key = '__archived__'
    const collapsed = state.collapsedWorkspaces.has(key)
    const section = el('section', 'ws-section ws-archived' + (collapsed ? ' collapsed' : ''))
    const head = el('div', 'ws-section-head')
    const toggle = el('button', 'ws-toggle')
    toggle.type = 'button'
    toggle.dataset.wsToggle = key
    toggle.setAttribute('aria-expanded', String(!collapsed))
    toggle.innerHTML = '<span class="ws-chevron" aria-hidden="true"></span>'
      + '<span class="ws-folder" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 6h16v12H4z"/><path d="M4 10h16M9 6V4h6v2"/></svg></span>'
    toggle.append(el('span', 'ws-name', '已归档'))
    toggle.append(el('span', 'ws-count', String(sessions.length)))
    head.append(toggle)
    section.append(head)
    if (!collapsed) {
      const list = el('div', 'ws-sessions')
      for (const session of sessions) list.append(buildSessionRow(session))
      section.append(list)
    }
    host.append(section)
  }
  function renderSessions() {
    const query = sessionSearch.value.trim().toLowerCase()
    sessionList.replaceChildren()
    rowEntering = 0
    const visible = state.sessions.filter((session) => sessionMatchesQuery(session, query))
    const grouped = state.workspacesAvailable && state.workspaces.length > 0
    if (!grouped) {
      if (visible.length === 0) {
        sessionList.append(el('div', 'empty-sessions', query ? '没有匹配的会话' : '暂无会话'))
        return
      }
      for (const session of visible) sessionList.append(buildSessionRow(session))
      return
    }
    const archivedSet = new Set(state.archivedSessionIds)
    const assigned = new Set()
    for (const workspace of state.workspaces) {
      const ids = Array.isArray(workspace.sessionIds) ? workspace.sessionIds : []
      const sessions = []
      for (const id of ids) {
        const session = visible.find((item) => item.id === id)
        if (session && !assigned.has(session.id) && !archivedSet.has(session.id)) {
          assigned.add(session.id)
          sessions.push(session)
        }
      }
      appendWorkspaceSection(sessionList, workspace, sessions)
    }
    const ungrouped = visible.filter((session) => !assigned.has(session.id) && !archivedSet.has(session.id))
    if (ungrouped.length > 0) appendWorkspaceSection(sessionList, null, ungrouped, true)
    const archived = visible.filter((session) => archivedSet.has(session.id))
    if (archived.length > 0) appendArchivedSection(sessionList, archived)
    if (ungrouped.length === 0 && archived.length === 0
      && state.workspaces.every((workspace) => (Array.isArray(workspace.sessionIds) ? workspace.sessionIds.length : 0) === 0)) {
      sessionList.append(el('div', 'empty-sessions', query ? '没有匹配的会话' : '暂无会话'))
    }
  }
  // ── workspace & model (synced with the DSH instance) ────────────────
  function workspaceById(id) {
    return state.workspaces.find((workspace) => workspace.workspaceId === id) ?? null
  }
  function workspaceOfSession(session) {
    if (!session) return null
    return state.workspaces.find((workspace) => Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(session.id)) ?? null
  }
  let drawerHintTimer = 0
  function drawerHint(message) {
    if (!drawerHintEl) return
    if (!message) {
      drawerHintEl.hidden = true
      drawerHintEl.textContent = ''
      return
    }
    drawerHintEl.textContent = message
    drawerHintEl.hidden = false
    clearTimeout(drawerHintTimer)
    drawerHintTimer = setTimeout(() => {
      drawerHintEl.hidden = true
      drawerHintEl.textContent = ''
    }, 4000)
  }
  function applyWorkspaceState(data) {
    if (!data || typeof data !== 'object') return
    if (data.available === false) {
      state.workspacesAvailable = false
      state.workspaces = []
      state.archivedSessionIds = []
    } else {
      state.workspacesAvailable = true
      state.workspaces = Array.isArray(data.workspaces)
        ? data.workspaces.filter((workspace) => workspace && typeof workspace.workspaceId === 'string')
        : []
      state.archivedSessionIds = Array.isArray(data.archivedSessionIds)
        ? data.archivedSessionIds.filter((id) => typeof id === 'string')
        : []
    }
    if (state.workspaceMenuId && !state.workspaces.some((workspace) => workspace.workspaceId === state.workspaceMenuId)) {
      state.workspaceMenuId = null
    }
    if (state.sessionMenuId && !state.sessions.some((session) => session.id === state.sessionMenuId)) {
      state.sessionMenuId = null
    }
    renderSessions()
    syncControls()
  }
  async function loadWorkspaces() {
    try {
      const data = await api('/m/api/workspaces')
      applyWorkspaceState(data)
    } catch (error) {
      if (!error.auth) hint(error.message)
    }
  }
  async function workspaceMutation(action) {
    if (state.workspaceBusy) return
    if (!isOperator()) { drawerHint('只读账户，无法管理工作区'); return }
    state.workspaceBusy = true
    syncControls()
    renderSessions()
    try {
      await action()
    } catch (error) {
      if (!error.auth) drawerHint(error.message)
    } finally {
      state.workspaceBusy = false
      syncControls()
      renderSessions()
    }
  }
  function renameWorkspace(workspaceId) {
    const workspace = workspaceById(workspaceId)
    if (!workspace) return
    if (!isOperator()) { drawerHint('只读账户，无法管理工作区'); return }
    const title = window.prompt('新的工作区名称', workspace.title || '')
    if (title === null) return
    const nextTitle = title.trim()
    if (nextTitle === '') { drawerHint('工作区名称不能为空'); return }
    void workspaceMutation(async () => {
      await api(`/m/api/workspaces/${encodeURIComponent(workspaceId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: nextTitle }),
      })
      drawerHint('工作区已重命名')
      await loadWorkspaces()
    })
  }
  function deleteWorkspace(workspaceId) {
    const workspace = workspaceById(workspaceId)
    if (!workspace) return
    if (!isOperator()) { drawerHint('只读账户，无法管理工作区'); return }
    if (!window.confirm(`删除工作区“${workspace.title || workspaceId}”？文件夹和会话会保留。`)) return
    void workspaceMutation(async () => {
      await api(`/m/api/workspaces/${encodeURIComponent(workspaceId)}`, { method: 'DELETE' })
      drawerHint('工作区已删除')
      await loadWorkspaces()
    })
  }
  function createWorkspaceFromSidebar() {
    if (!isOperator()) { drawerHint('只读账户，无法管理工作区'); return }
    if (state.workspaceBusy) return
    const targetPath = window.prompt('输入主机上的文件夹绝对路径，例如 C:\\work\\project', '')
    if (targetPath === null) return
    const trimmed = targetPath.trim()
    if (trimmed === '') { drawerHint('目录路径不能为空'); return }
    void workspaceMutation(async () => {
      const value = await api('/m/api/workspaces', { method: 'POST', body: JSON.stringify({ path: trimmed }) })
      drawerHint(value?.created ? '已创建工作区' : '该目录已在工作区列表中')
      await loadWorkspaces()
    })
  }
  function applyArchivedSessionIds(ids) {
    if (Array.isArray(ids)) state.archivedSessionIds = ids.filter((id) => typeof id === 'string')
  }
  function renameSession(sessionId) {
    const session = state.sessions.find((item) => item.id === sessionId)
    if (!session) return
    if (!isOperator()) { drawerHint('只读账户，无法重命名对话'); return }
    const title = window.prompt('重命名对话', session.title || '')
    if (title === null) return
    const nextTitle = title.trim()
    if (nextTitle === '') { drawerHint('对话标题不能为空'); return }
    void (async () => {
      try {
        const value = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/rename`, {
          method: 'POST',
          body: JSON.stringify({ title: nextTitle }),
        })
        const saved = typeof value?.title === 'string' && value.title !== '' ? value.title : nextTitle
        session.title = saved
        if (sessionId === state.currentId) {
          state.currentTitle = saved
          setSessionTitle(saved)
        }
        drawerHint('对话已重命名')
        renderSessions()
        void loadSessions().catch(() => {})
      } catch (error) {
        if (!error.auth) drawerHint(error.message)
      }
    })()
  }
  function archiveSessionById(sessionId, stopActivity = false) {
    if (!isOperator()) { drawerHint('只读账户，无法归档对话'); return }
    void (async () => {
      try {
        const value = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/archive`, {
          method: 'POST',
          body: JSON.stringify(stopActivity ? { stopActivity: true } : {}),
        })
        applyArchivedSessionIds(value?.archivedSessionIds)
        drawerHint('对话已归档')
        renderSessions()
      } catch (error) {
        if (error.auth) return
        if (error.code === 'workspace/session-active' && !stopActivity) {
          if (window.confirm('会话仍在运行，停止它并归档？')) archiveSessionById(sessionId, true)
          return
        }
        drawerHint(error.message)
      }
    })()
  }
  function unarchiveSessionById(sessionId) {
    if (!isOperator()) { drawerHint('只读账户，无法取消归档'); return }
    void (async () => {
      try {
        const value = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/unarchive`, {
          method: 'POST',
          body: JSON.stringify({}),
        })
        applyArchivedSessionIds(value?.archivedSessionIds)
        drawerHint('已取消归档')
        renderSessions()
      } catch (error) {
        if (!error.auth) drawerHint(error.message)
      }
    })()
  }

  function modelSelectionOf() {
    const selection = state.projections?.modelSelection
    const next = selection?.next ?? selection?.lastUsed ?? null
    if (!next || typeof next !== 'object') return null
    if (typeof next.provider !== 'string' || typeof next.model !== 'string') return null
    return next
  }
  function catalogModelInfo(provider, model) {
    const groups = Array.isArray(state.modelCatalog?.groups) ? state.modelCatalog.groups : []
    const group = groups.find((item) => item.id === provider)
    return group && Array.isArray(group.models) ? (group.models.find((item) => item.id === model) ?? null) : null
  }
  function modelReasoningEfforts(model) {
    return model && Array.isArray(model.reasoning?.efforts) ? model.reasoning.efforts : []
  }
  function reasoningEffortLabel(model, effortId) {
    if (typeof effortId !== 'string' || effortId === '') return ''
    return modelReasoningEfforts(model).find((item) => item?.id === effortId)?.name || effortId
  }
  function currentEffortLabel(selection) {
    if (!selection) return ''
    const model = catalogModelInfo(selection.provider, selection.model)
    const explicit = typeof selection.reasoningEffort === 'string' ? selection.reasoningEffort : ''
    if (explicit !== '') return reasoningEffortLabel(model, explicit) || explicit
    const fallbackId = typeof model?.reasoning?.defaultEffort === 'string' ? model.reasoning.defaultEffort : ''
    return fallbackId === '' ? '' : (reasoningEffortLabel(model, fallbackId) || fallbackId)
  }
  function modelDisplayName(selection) {
    if (!selection) return ''
    return catalogModelInfo(selection.provider, selection.model)?.name || selection.model || selection.provider || '模型'
  }
  function effectiveModelSelection() {
    return modelSelectionOf() ?? (state.modelCatalog?.default ?? null)
  }
  function renderModelChip() {
    if (!modelChip) return
    const hasSession = Boolean(state.currentId)
    modelChip.hidden = !hasSession
    if (!hasSession) return
    const selection = effectiveModelSelection()
    const label = selection ? modelDisplayName(selection) : '模型'
    const effortLabel = currentEffortLabel(selection)
    const displayLabel = effortLabel ? `${label} · ${effortLabel}` : label
    modelChipLabel.textContent = label
    if (modelChipEffort) {
      modelChipEffort.hidden = !effortLabel
      modelChipEffort.textContent = effortLabel
    }
    const title = selection ? `${displayLabel}（${selection.provider}/${selection.model}）` : '切换模型'
    modelChip.title = title
    modelChip.setAttribute('aria-label', `当前模型：${displayLabel}，点击切换`)
    modelChip.disabled = state.modelSelecting !== null
  }
  async function loadModelCatalog() {
    try {
      const data = await api('/m/api/models')
      if (data?.available === false) {
        state.modelCatalog = null
        state.modelCatalogError = data?.error || '当前 DSH 实例不支持模型目录'
      } else {
        state.modelCatalog = data
        state.modelCatalogError = ''
      }
    } catch (error) {
      state.modelCatalog = null
      state.modelCatalogError = error?.message || '模型目录读取失败'
    }
    state.modelCatalogLoaded = true
    renderModelChip()
    if (!modelSheet.hidden) renderModelSheet()
  }
  function openModelSheet() {
    if (!state.currentId) return
    closeDrawer()
    closeSettings()
    state.modelPicker = { view: 'list' }
    state.teamInfoOpen = false
    modelSheet.hidden = false
    modelChip.setAttribute('aria-expanded', 'true')
    syncSheetScrim()
    renderModelSheet()
    void loadModelCatalog()
  }
  function closeModelSheet() {
    if (!modelSheet) return
    modelSheet.hidden = true
    if (modelChip) modelChip.setAttribute('aria-expanded', 'false')
    syncSheetScrim()
  }
  function renderModelSheet() {
    if (!modelSheetBody) return
    modelSheetBody.replaceChildren()
    const picker = state.modelPicker ?? { view: 'list' }
    if (!state.modelCatalog) {
      if (state.modelCatalogError) modelSheetBody.append(el('p', 'hint', state.modelCatalogError))
      else modelSheetBody.append(el('p', 'hint', '正在加载模型列表…'))
      return
    }
    const catalog = state.modelCatalog
    if (!isOperator()) modelSheetBody.append(el('p', 'hint', '只读账户，无法切换模型。'))
    if (state.modelCatalogError) modelSheetBody.append(el('p', 'hint', state.modelCatalogError))
    const current = modelSelectionOf()
    const busy = state.modelSelecting !== null
    if (picker.view === 'effort') {
      const group = (catalog.groups ?? []).find((item) => item.id === picker.provider)
      const model = (group?.models ?? []).find((item) => item.id === picker.model)
      if (!group || !model) {
        state.modelPicker = { view: 'list' }
        renderModelSheet()
        return
      }
      const head = el('div', 'model-pick-head')
      const back = el('button', 'btn ghost', '← 返回')
      back.type = 'button'
      back.addEventListener('click', () => { state.modelPicker = { view: 'list' }; renderModelSheet() })
      head.append(back, el('strong', 'model-pick-title', model.name || model.id))
      modelSheetBody.append(head)
      const efforts = Array.isArray(model.reasoning?.efforts) ? model.reasoning.efforts : []
      const list = el('div', 'model-list')
      const defaultEffortId = model.reasoning?.defaultEffort
      const defaultEffortName = efforts.find((effort) => effort.id === defaultEffortId)?.name ?? defaultEffortId
      const addEffort = (effortId, label) => {
        const active = Boolean(current && current.provider === picker.provider && current.model === picker.model
          && (current.reasoningEffort ?? '') === (effortId ?? ''))
        const button = el('button', 'model-option' + (active ? ' current' : ''))
        button.type = 'button'
        button.disabled = busy || !isOperator()
        button.dataset.effortId = effortId ?? ''
        const row = el('span', 'model-option-main')
        row.append(el('span', 'model-option-name', label))
        if (active) row.append(el('span', 'model-option-check', '✓'))
        button.append(row)
        button.addEventListener('click', () => { void selectSessionModel(picker.provider, picker.model, effortId) })
        list.append(button)
      }
      addEffort(undefined, defaultEffortId ? `默认（${defaultEffortName}）` : '默认')
      for (const effort of efforts) addEffort(effort.id, effort.name || effort.id)
      modelSheetBody.append(list)
      return
    }
    const displayedSelection = effectiveModelSelection()
    const settings = el('div', 'model-settings')
    if (displayedSelection) {
      const displayModel = catalogModelInfo(displayedSelection.provider, displayedSelection.model)
      if (modelReasoningEfforts(displayModel).length > 0) {
        const effortRow = el('button', 'model-setting-row model-setting-button')
        effortRow.type = 'button'
        effortRow.id = 'modelEffortRow'
        effortRow.disabled = busy || !isOperator()
        effortRow.append(
          el('span', 'model-setting-label', '推理强度'),
          el('span', 'model-setting-value', currentEffortLabel(displayedSelection) || '默认'),
        )
        const chevron = el('span', 'model-setting-chevron')
        chevron.setAttribute('aria-hidden', 'true')
        chevron.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>'
        effortRow.append(chevron)
        effortRow.addEventListener('click', () => {
          if (busy || !isOperator()) return
          state.modelPicker = {
            view: 'effort', provider: displayedSelection.provider, model: displayedSelection.model,
          }
          renderModelSheet()
        })
        settings.append(effortRow)
      }
    }
    const teamState = state.projections?.agentTeam
    if (teamState && typeof teamState === 'object') {
      const teamEnabled = teamState.enabled === true
      const teamRow = el('div', 'model-setting-row')
      const teamLabel = el('span', 'model-setting-label-wrap')
      const infoText = '子代理模式：通过共享任务板协调多个子代理的分工与进度，复杂任务表现更佳，token 开销也相应更高。'
      const infoOpen = state.teamInfoOpen === true
      const info = el('button', 'model-info-btn', 'i')
      info.type = 'button'
      info.setAttribute('aria-label', '关于智能体团队协作')
      info.setAttribute('aria-expanded', String(infoOpen))
      if (infoOpen) info.setAttribute('aria-controls', 'modelTeamInfo')
      info.title = infoText
      info.addEventListener('click', (event) => {
        event.stopPropagation()
        state.teamInfoOpen = !infoOpen
        renderModelSheet()
      })
      teamLabel.append(el('span', 'model-setting-label', '启用智能体团队协作'), info)
      const toggle = el('button', 'model-switch' + (teamEnabled ? ' on' : ''))
      toggle.type = 'button'
      toggle.id = 'modelTeamToggle'
      toggle.setAttribute('role', 'switch')
      toggle.setAttribute('aria-checked', String(teamEnabled))
      toggle.setAttribute('aria-label', '启用智能体团队协作')
      toggle.title = teamEnabled ? '点击停用智能体团队协作' : '点击启用智能体团队协作'
      const currentSession = state.sessions.find((item) => item.id === state.currentId)
      const inactive = currentSession !== undefined && currentSession.agentAvailable !== true
      toggle.disabled = !isOperator() || busy || state.teamModeSelecting || inactive
      if (inactive) {
        toggle.title = '会话尚未激活，请先在对话中发送消息'
        toggle.setAttribute('aria-label', '启用智能体团队协作（会话尚未激活）')
      }
      toggle.append(el('span', 'model-switch-thumb'))
      toggle.addEventListener('click', () => { void selectAgentTeam(!teamEnabled) })
      teamRow.append(teamLabel, toggle)
      settings.append(teamRow)
      if (infoOpen) {
        const note = el('div', 'model-info-note')
        note.id = 'modelTeamInfo'
        note.setAttribute('role', 'note')
        note.append(el('p', 'model-info-note-text', infoText))
        settings.append(note)
      }
    }
    if (settings.childElementCount > 0) modelSheetBody.append(settings)
    const groups = Array.isArray(catalog.groups) ? catalog.groups : []
    for (const group of groups) {
      const section = el('section', 'model-group')
      section.append(el('div', 'model-group-title', group.name || group.id))
      const list = el('div', 'model-list')
      for (const model of Array.isArray(group.models) ? group.models : []) {
        const active = Boolean(current && current.provider === group.id && current.model === model.id)
        const button = el('button', 'model-option' + (active ? ' current' : ''))
        button.type = 'button'
        button.disabled = busy || !isOperator()
        button.dataset.modelProvider = group.id
        button.dataset.modelId = model.id
        const main = el('span', 'model-option-main')
        main.append(el('span', 'model-option-name', model.name || model.id))
        if (active) main.append(el('span', 'model-option-check', '✓'))
        button.append(main)
        const efforts = Array.isArray(model.reasoning?.efforts) ? model.reasoning.efforts : []
        button.addEventListener('click', () => {
          if (!isOperator() || state.modelSelecting !== null) return
          if (efforts.length > 0) {
            state.modelPicker = { view: 'effort', provider: group.id, model: model.id }
            renderModelSheet()
          } else {
            void selectSessionModel(group.id, model.id, undefined)
          }
        })
        list.append(button)
      }
      section.append(list)
      modelSheetBody.append(section)
    }
    if (groups.length === 0) modelSheetBody.append(el('p', 'hint', '没有可用的模型。'))
    const failures = Array.isArray(catalog.failures) ? catalog.failures : []
    if (failures.length > 0) {
      modelSheetBody.append(el('p', 'hint', `部分提供方加载失败：${failures.map((item) => item.name || item.id).join('、')}`))
    }
  }
  async function selectSessionModel(provider, model, reasoningEffort) {
    if (!state.currentId || state.modelSelecting !== null) return
    if (!isOperator()) { hint('只读账户，无法切换模型'); return }
    const sessionId = state.currentId
    state.modelSelecting = `${provider}/${model}`
    renderModelSheet()
    renderModelChip()
    try {
      const payload = { provider, model, ...(typeof reasoningEffort === 'string' && reasoningEffort !== '' ? { reasoningEffort } : {}) }
      const value = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/model`, { method: 'POST', body: JSON.stringify(payload) })
      if (state.currentId !== sessionId) return
      const selected = value?.selected && typeof value.selected === 'object' ? value.selected : payload
      const previous = state.projections?.modelSelection && typeof state.projections.modelSelection === 'object'
        ? state.projections.modelSelection : {}
      state.projections = { ...(state.projections ?? {}), modelSelection: { ...previous, next: selected } }
      state.modelSelecting = null
      state.modelPicker = { view: 'list' }
      closeModelSheet()
      const selectedEffort = currentEffortLabel(selected)
      hint(`已切换模型：${modelDisplayName(selected)}${selectedEffort ? ` · ${selectedEffort}` : ''}`)
      renderStats()
    } catch (error) {
      state.modelSelecting = null
      if (!error.auth) hint(error.message)
      renderModelSheet()
      renderModelChip()
    }
  }
  async function selectAgentTeam(enabled) {
    if (!state.currentId || state.teamModeSelecting || !isOperator()) return
    const sessionId = state.currentId
    state.teamModeSelecting = true
    renderModelSheet()
    try {
      const value = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/team`, {
        method: 'POST', body: JSON.stringify({ enabled }),
      })
      if (state.currentId !== sessionId) return
      const previous = state.projections?.agentTeam && typeof state.projections.agentTeam === 'object'
        ? state.projections.agentTeam : {}
      state.projections = {
        ...(state.projections ?? {}),
        agentTeam: { ...previous, enabled: typeof value?.enabled === 'boolean' ? value.enabled : enabled },
      }
      hint(enabled ? '已启用智能体团队协作' : '已停用智能体团队协作')
    } catch (error) {
      if (!error.auth) hint(error?.message ?? '智能体团队协作设置失败')
    } finally {
      state.teamModeSelecting = false
      if (state.currentId === sessionId && !modelSheet.hidden) renderModelSheet()
    }
  }

  function setSessionTitle(text) {
    if (sessionTitle.textContent === text) return
    sessionTitle.textContent = text
    playMotion(sessionTitle, [
      { opacity: .25, transform: 'translateY(3px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 220 })
  }
  function syncCurrentTitle() {
    const session = state.sessions.find((candidate) => candidate.id === state.currentId)
    if (session) {
      state.currentTitle = session.blank ? '新对话' : (session.title || session.id)
      setSessionTitle(state.currentTitle)
    }
  }

  function closeSessionStream() {
    if (state.sessionEvents) { state.sessionEvents.close(); state.sessionEvents = null }
  }
  function showSessionReload(sessionId, { latest = true } = {}) {
    if (state.currentId !== sessionId) return
    const cached = state.items.length > 0
    const waitingForReply = state.running || Boolean(state.live)
      || state.pendingReplies.has(sessionId) || state.loadingLatestReply
    if (latest && waitingForReply) state.loadingLatestReply = true
    if (cached) {
      // Keep the cached conversation visible. If there is no reply in flight,
      // let the fresh snapshot replace it silently; only an unfinished reply
      // gets a loading bubble at the tail.
      if (!waitingForReply) {
        state.sessionLoading = false
        state.loadingStage = ''
        setLoadingPercent(null)
        if (state.loadingTail) {
          state.loadingTail = false
          renderStream()
        }
        syncLoadingIndicator()
        syncControls()
        return
      }
      state.loadingStage = 'connecting'
      if (state.loadingTail) {
        syncLoadingIndicator()
        return
      }
      setLoadingPercent(null)
      state.loadingTail = true
      state.sessionLoading = false
      state.historyLoading = false
      state.historyLoadId += 1
      state.live = null
      renderStream()
      syncLoadingIndicator()
      syncControls()
      return
    }
    if (state.sessionLoading) {
      syncLoadingIndicator()
      return
    }
    setLoadingPercent(null)
    state.loadingTail = false
    state.sessionLoading = true
    state.loadingStage = 'connecting'
    state.historyLoading = false
    state.historyLoadId += 1
    renderStream()
    syncLoadingIndicator()
    syncControls()
  }
  function openSessionStream(sessionId) {
    closeSessionStream()
    setLoadingPercent(null)
    const source = new EventSource(`/m/api/sessions/${encodeURIComponent(sessionId)}/stream`)
    state.sessionEvents = source
    let opened = false
    let snapshotBuffer = ''
    let snapshotTotalChars = 0
    let snapshotLoadedChars = 0
    source.addEventListener('frame', (event) => {
      if (state.sessionEvents !== source) return
      noteRxText(event.data)
      try {
        const frame = JSON.parse(event.data)
        if (frame?.type === 'snapshot') setLoadingPercent(null)
        applyFrame(frame)
      } catch (error) { console.error('frame', error) }
    })
    source.addEventListener('snapshot-start', (event) => {
      if (state.sessionEvents !== source) return
      noteRxText(event.data)
      let data
      try { data = JSON.parse(event.data) } catch { return }
      snapshotBuffer = ''
      snapshotTotalChars = Number(data?.totalChars) > 0 ? Number(data.totalChars) : 0
      snapshotLoadedChars = 0
      if (state.sessionLoading || state.loadingTail) setLoadingPercent(0)
    })
    source.addEventListener('snapshot-chunk', (event) => {
      if (state.sessionEvents !== source) return
      noteRxText(event.data)
      let data
      try { data = JSON.parse(event.data) } catch { return }
      if (typeof data?.data !== 'string') return
      snapshotBuffer += data.data
      if (Number(data.totalChars) > 0) snapshotTotalChars = Number(data.totalChars)
      snapshotLoadedChars = Number(data.loadedChars) > 0 ? Number(data.loadedChars) : snapshotBuffer.length
      if (snapshotTotalChars > 0 && (state.sessionLoading || state.loadingTail)) {
        setLoadingPercent((snapshotLoadedChars / snapshotTotalChars) * 100)
      }
      if (snapshotTotalChars > 0 && snapshotLoadedChars >= snapshotTotalChars) {
        const text = snapshotBuffer
        snapshotBuffer = ''
        snapshotTotalChars = 0
        snapshotLoadedChars = 0
        try {
          applyFrame(JSON.parse(text))
        } catch (error) { console.error('snapshot', error) }
        setLoadingPercent(null)
      }
    })
    source.onopen = () => {
      if (state.sessionEvents !== source) return
      // EventSource reconnects silently after background suspension; the server
      // follows with a fresh snapshot, so show the reply-fetch loader meanwhile.
      if (opened) showSessionReload(sessionId, { latest: true })
      opened = true
      if (state.currentId === sessionId && (state.sessionLoading || state.loadingTail)) {
        setLoadingPercent(null)
        setLoadingStage('reading')
      }
    }
    source.onerror = () => {
      if (state.sessionEvents !== source) return
      snapshotBuffer = ''
      snapshotTotalChars = 0
      snapshotLoadedChars = 0
      showSessionReload(sessionId, { latest: true })
      if (state.currentId === sessionId && (state.sessionLoading || state.loadingTail)) {
        setLoadingPercent(null)
        setLoadingStage('retrying')
      }
      fetch('/m/api/auth/me', { credentials: 'same-origin' }).then((response) => {
        if (response.status === 401) onAuthLost()
      }).catch(() => {})
    }
  }
  function selectSession(sessionId) {
    if (!sessionId) return
    clearTextSelection()
    closeSessionStream()
    closeComposerMenu()
    closeStats()
    closeModelSheet()
    clearAttachments()
    clearTimeout(state.statsTimer)
    state.statsTimer = 0
    state.currentId = sessionId
    state.items = []
    state.lastSeq = -1
    state.modeBusy = null
    state.goalArmed = false
    state.inboxEditing = null
    state.inboxBusyId = null
    state.running = false
    state.live = null
    state.replyReminder = false
    state.projections = null
    renderStats()
    renderInbox()
    state.historyOldestSeq = null
    state.historyHasOlder = false
    state.historyLoading = false
    state.historyLoadId += 1
    state.loadingTail = false
    state.sessionLoading = true
    state.loadingStage = 'connecting'
    state.loadingPercent = null
    state.following = true
    state.lastScrollTop = 0
    state.touchActive = false
    state.touchReleaseAt = 0
    // DSH signalled that this conversation gained a fresh reply; keep the
    // marker until its snapshot is applied so reopening shows the hint again.
    state.loadingLatestReply = state.pendingReplies.has(sessionId)
    const session = state.sessions.find((candidate) => candidate.id === sessionId)
    state.running = session?.running === true
    state.currentTitle = session ? (session.blank ? '新对话' : (session.title || session.id)) : sessionId
    setSessionTitle(state.currentTitle)
    renderSessions()
    renderWaterfall()
    setRunning(state.running)
    syncLoadingIndicator()
    syncControls()
    resetStreamRenderCache()
    renderStream()
    state.lastScrollTop = chat.scrollTop
    closeDrawer()
    openSessionStream(sessionId)
  }

  // ── follow frames → UI items ───────────────────────────────────────
  function contentText(content) {
    if (!Array.isArray(content)) return ''
    return content
      .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('')
  }
  function splitUserContent(content) {
    let text = ''
    const attachments = []
    for (const block of Array.isArray(content) ? content : []) {
      if (block?.type === 'text' && typeof block.text === 'string') {
        text += block.text
      } else if ((block?.type === 'image' || block?.type === 'file') && block.attachment) {
        attachments.push({
          kind: block.type,
          name: typeof block.attachment.name === 'string' && block.attachment.name !== ''
            ? block.attachment.name
            : (block.type === 'image' ? '图片' : '文件'),
          bytes: typeof block.attachment.bytes === 'number' ? block.attachment.bytes : null,
          attachment: block.attachment,
        })
      }
    }
    return { text, attachments }
  }

  function imageAttachmentUrl(attachment) {
    if (!state.currentId || !attachment || typeof attachment.attachmentId !== 'string' || attachment.attachmentId === '') return ''
    const mediaType = typeof attachment.mediaType === 'string' && attachment.mediaType.startsWith('image/') ? attachment.mediaType : ''
    const bytes = Number(attachment.bytes)
    const width = Number(attachment.width)
    const height = Number(attachment.height)
    if (mediaType === '' || !Number.isInteger(bytes) || bytes <= 0
      || !Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) return ''
    const params = new URLSearchParams({
      id: attachment.attachmentId,
      mediaType,
      bytes: String(bytes),
      width: String(width),
      height: String(height),
    })
    if (typeof attachment.name === 'string' && attachment.name !== '') params.set('name', attachment.name)
    return `/m/api/sessions/${encodeURIComponent(state.currentId)}/image?${params.toString()}`
  }

  const IMAGE_FILE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'ico', 'avif'])
  const VIDEO_FILE_EXTENSIONS = new Set(['mp4', 'm4v', 'webm', 'mov', 'ogv', 'ogg', '3gp'])
  const OFFICE_FILE_EXTENSIONS = new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'])
  const TEXT_FILE_EXTENSIONS = new Set([
    'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'json', 'css', 'scss', 'less', 'txt', 'log', 'yaml', 'yml',
    'xml', 'csv', 'tsv', 'py', 'sh', 'ps1', 'c', 'h', 'cpp', 'hpp', 'java', 'go', 'rs', 'php', 'rb',
    'sql', 'ini', 'conf', 'toml', 'env', 'gitignore',
  ])
  const MAX_TEXT_PREVIEW_BYTES = 2 * 1024 * 1024
  const ARCHIVE_FILE_PATTERN = /\.(?:zip|tar|tgz|gz|7z|rar|tbz2?|bz2|txz|xz|tzst|zst)$/iu

  function fileExtensionOf(name) {
    const base = String(name).replace(/\\/gu, '/').split('/').pop() ?? ''
    const dot = base.lastIndexOf('.')
    return dot >= 0 ? base.slice(dot + 1).toLowerCase() : ''
  }

  function isImageFileName(name) {
    return IMAGE_FILE_EXTENSIONS.has(fileExtensionOf(name))
  }

  function isVideoFileName(name) {
    return VIDEO_FILE_EXTENSIONS.has(fileExtensionOf(name))
  }

  function isGifPreview(url, name) {
    return fileExtensionOf(name || '') === 'gif'
      || /\.gif(?:$|[?#])/iu.test(String(url || ''))
      || /[?&]mediaType=image%2Fgif(?:&|$)/iu.test(String(url || ''))
  }

  function attachmentKindLabel(attachment) {
    if (attachment.kind === 'image') return '图片'
    if (isVideoFileName(attachment.name)) return '视频'
    return fileExtensionOf(attachment.name).toUpperCase().slice(0, 8) || '文件'
  }

  function isArchiveFileName(name) {
    const base = String(name).replace(/\\/gu, '/').split('/').pop() ?? ''
    return ARCHIVE_FILE_PATTERN.test(base)
  }

  function filePreviewKind(name) {
    const ext = fileExtensionOf(name)
    if (IMAGE_FILE_EXTENSIONS.has(ext)) return 'image'
    if (VIDEO_FILE_EXTENSIONS.has(ext)) return 'video'
    if (isArchiveFileName(name)) return 'archive'
    if (ext === 'html' || ext === 'htm') return 'html'
    if (ext === 'md' || ext === 'markdown') return 'markdown'
    if (ext === 'pdf') return 'pdf'
    if (OFFICE_FILE_EXTENSIONS.has(ext)) return 'office'
    if (TEXT_FILE_EXTENSIONS.has(ext)) return 'text'
    return 'binary'
  }

  function fileAttachmentUrl(attachment) {
    if (!state.currentId || !attachment || typeof attachment.attachmentId !== 'string' || attachment.attachmentId === '') return ''
    const name = typeof attachment.name === 'string' ? attachment.name : ''
    const bytes = Number(attachment.bytes)
    if (name === '' || !Number.isInteger(bytes) || bytes <= 0) return ''
    const params = new URLSearchParams({ id: attachment.attachmentId, name, bytes: String(bytes) })
    return `/m/api/sessions/${encodeURIComponent(state.currentId)}/file?${params.toString()}`
  }

  function officeAttachmentUrl(attachment) {
    const fileUrl = fileAttachmentUrl(attachment)
    return fileUrl === '' ? '' : fileUrl.replace(/\/file\?/u, '/office?')
  }

  function documentAttachmentUrl(attachment) {
    const fileUrl = fileAttachmentUrl(attachment)
    return fileUrl === '' ? '' : fileUrl.replace(/\/file\?/u, '/document-page?')
  }

  function archiveAttachmentUrl(attachment) {
    const fileUrl = fileAttachmentUrl(attachment)
    return fileUrl === '' ? '' : fileUrl.replace(/\/file\?/u, '/archive?')
  }

  function syncPreviewScrollLock() {
    document.documentElement.classList.toggle('image-preview-open', !imagePreview.hidden || !filePreview.hidden || !diffModal.hidden)
  }

  function stopImagePreviewClose() {
    imagePreviewCloseToken += 1
    if (imagePreviewCloseTimer) {
      clearTimeout(imagePreviewCloseTimer)
      imagePreviewCloseTimer = 0
    }
  }
  function resetImagePreviewState() {
    imagePointers.clear()
    imageGesture = null
    imageZoom.scale = 1
    imageZoom.x = 0
    imageZoom.y = 0
    imagePreview.classList.remove('dragging', 'closing')
    imagePreview.style.backgroundColor = ''
    imagePreview.style.opacity = ''
    imagePreviewImg.style.transform = ''
    imagePreviewImg.style.opacity = ''
    imagePreviewImg.style.animation = ''
  }
  function cancelImagePreviewLoad() {
    if (imagePreviewAbort) {
      try { imagePreviewAbort.abort() } catch {}
      imagePreviewAbort = null
    }
    imagePreviewLoadToken += 1
    return imagePreviewLoadToken
  }
  function releaseImagePreviewBlob() {
    if (!imagePreviewBlobUrl) return
    URL.revokeObjectURL(imagePreviewBlobUrl)
    imagePreviewBlobUrl = null
  }
  function setImagePreviewLoadingProgress({ label = '正在加载图片…', loaded = 0, total = null } = {}) {
    const knownTotal = Number.isFinite(total) && total > 0
    imagePreviewLoading.classList.toggle('indeterminate', !knownTotal)
    imagePreviewLoadingLabel.textContent = label
    if (!knownTotal) {
      imagePreviewLoadingPercent.hidden = true
      imagePreviewLoadingPercent.textContent = ''
      imagePreviewProgress.removeAttribute('aria-valuenow')
      imagePreviewProgress.setAttribute('aria-valuetext', '正在加载')
      imagePreviewProgressFill.style.width = ''
      return
    }
    const percent = Math.max(0, Math.min(100, Math.floor((loaded / total) * 100)))
    imagePreviewLoadingPercent.hidden = false
    imagePreviewLoadingPercent.textContent = `${percent}%`
    imagePreviewProgress.setAttribute('aria-valuenow', String(percent))
    imagePreviewProgress.removeAttribute('aria-valuetext')
    imagePreviewProgressFill.style.width = `${percent}%`
  }
  function showImagePreviewLoading(label) {
    imagePreviewLoading.hidden = false
    setImagePreviewLoadingProgress({ label })
  }
  async function loadImagePreviewSource(preview) {
    const { token, url } = preview
    const stale = () => token !== imagePreviewLoadToken || imagePreview.hidden
    if (/^(?:blob:|data:)/iu.test(url)) {
      imagePreviewImg.src = url
      return
    }
    const controller = new AbortController()
    imagePreviewAbort = controller
    try {
      showImagePreviewLoading(preview.label)
      const response = await fetch(url, { credentials: 'same-origin', signal: controller.signal })
      if (response.status === 401) {
        onAuthLost()
        throw new Error('unauthorized')
      }
      if (!response.ok) throw new Error('图片读取失败')
      const headerTotal = Number(response.headers.get('content-length'))
      const total = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : null
      let loaded = 0
      const chunks = []
      const reader = response.body && typeof response.body.getReader === 'function' ? response.body.getReader() : null
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          if (!value || value.byteLength === 0) continue
          if (stale()) return
          chunks.push(value)
          loaded += value.byteLength
          setImagePreviewLoadingProgress({ label: preview.label, loaded, total })
        }
      } else {
        const buffer = await response.arrayBuffer()
        if (stale()) return
        loaded = buffer.byteLength
        chunks.push(new Uint8Array(buffer))
      }
      if (stale()) return
      setImagePreviewLoadingProgress({ label: preview.decodeLabel, loaded: total ?? loaded, total: total ?? loaded })
      const blob = new Blob(chunks, { type: response.headers.get('content-type') ?? '' })
      chunks.length = 0
      releaseImagePreviewBlob()
      const blobUrl = URL.createObjectURL(blob)
      imagePreviewBlobUrl = blobUrl
      imagePreviewImg.src = blobUrl
    } catch (error) {
      if (stale() || error?.name === 'AbortError') return
      imagePreviewLoading.hidden = true
      imagePreviewImg.hidden = true
      imagePreviewStatus.hidden = false
    } finally {
      if (imagePreviewAbort === controller) imagePreviewAbort = null
    }
  }
  function openImagePreview(url, name) {
    if (!url) return
    clearTextSelection()
    if (!filePreview.hidden) closeFilePreview()
    stopImagePreviewClose()
    const token = cancelImagePreviewLoad()
    releaseImagePreviewBlob()
    resetImagePreviewState()
    const gif = isGifPreview(url, name)
    const label = gif ? '正在加载 GIF…' : '正在加载图片…'
    imagePreviewStatus.hidden = true
    imagePreviewBadge.hidden = !gif
    imagePreviewImg.hidden = true
    imagePreviewImg.removeAttribute('src')
    imagePreviewImg.dataset.sourceUrl = url
    imagePreviewImg.alt = name || '图片'
    imagePreviewImg.title = name || ''
    imagePreview.hidden = false
    syncPreviewScrollLock()
    imagePreviewClose.focus({ preventScroll: true })
    void loadImagePreviewSource({
      token, url, name, label,
      decodeLabel: gif ? '正在解码 GIF…' : '正在解码图片…',
    })
  }
  function finishImagePreviewClose() {
    stopImagePreviewClose()
    cancelImagePreviewLoad()
    releaseImagePreviewBlob()
    resetImagePreviewState()
    imagePreview.hidden = true
    imagePreviewImg.hidden = true
    imagePreviewImg.removeAttribute('src')
    imagePreviewImg.alt = ''
    imagePreviewImg.title = ''
    imagePreviewImg.dataset.sourceUrl = ''
    imagePreviewBadge.hidden = true
    imagePreviewLoading.hidden = true
    imagePreviewStatus.hidden = true
    syncPreviewScrollLock()
  }
  function closeImagePreview({ immediate = false } = {}) {
    if (imagePreview.hidden) return
    cancelImagePreviewLoad()
    if (immediate || !motionEnabled()) {
      finishImagePreviewClose()
      return
    }
    if (imagePreview.classList.contains('closing')) return
    imagePointers.clear()
    imageGesture = null
    imageZoom.scale = 1
    imageZoom.x = 0
    imageZoom.y = 0
    imagePreview.classList.remove('dragging')
    imagePreviewImg.style.animation = 'none'
    imagePreviewImg.style.transform = ''
    imagePreviewImg.style.opacity = ''
    imagePreview.style.backgroundColor = ''
    const token = ++imagePreviewCloseToken
    imagePreview.classList.add('closing')
    if (imagePreviewCloseTimer) clearTimeout(imagePreviewCloseTimer)
    imagePreviewCloseTimer = setTimeout(() => {
      if (token !== imagePreviewCloseToken) return
      finishImagePreviewClose()
    }, 220)
  }
  // ── image preview gestures: pinch zoom, pan while zoomed, drag to dismiss ──
  const IMAGE_PREVIEW_MAX_SCALE = 5
  function applyImageZoomTransform() {
    const { scale, x, y } = imageZoom
    if (scale <= 1.0001) {
      imagePreviewImg.style.transform = x || y ? `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)` : ''
      return
    }
    imagePreviewImg.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
  }
  function clampImageZoom() {
    const maxX = Math.max(0, (imagePreviewImg.clientWidth * imageZoom.scale - window.innerWidth) / 2)
    const maxY = Math.max(0, (imagePreviewImg.clientHeight * imageZoom.scale - window.innerHeight) / 2)
    imageZoom.x = Math.min(maxX, Math.max(-maxX, imageZoom.x))
    imageZoom.y = Math.min(maxY, Math.max(-maxY, imageZoom.y))
  }
  function imagePinchPair() {
    const entries = [...imagePointers.values()].slice(0, 2)
    if (entries.length < 2) return null
    return {
      distance: Math.max(1, Math.hypot(entries[0].x - entries[1].x, entries[0].y - entries[1].y)),
      midX: (entries[0].x + entries[1].x) / 2,
      midY: (entries[0].y + entries[1].y) / 2,
    }
  }
  function startImagePinch() {
    const pair = imagePinchPair()
    if (!pair) return
    imageGesture = {
      mode: 'pinch',
      startDistance: pair.distance,
      startScale: imageZoom.scale,
      startX: imageZoom.x,
      startY: imageZoom.y,
      startMidX: pair.midX,
      startMidY: pair.midY,
    }
    imagePreview.classList.add('dragging')
    imagePreview.style.backgroundColor = ''
  }
  function imagePreviewDragTransform(dx, dy) {
    const distance = Math.hypot(dx, dy)
    const scale = Math.max(0.88, 1 - distance / 2000)
    return `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
  }
  function applyImagePreviewDrag(dx, dy) {
    if (!imageGesture) return
    imageGesture.dx = dx
    imageGesture.dy = dy
    const distance = Math.hypot(dx, dy)
    imageGesture.alpha = Math.max(0.15, 0.95 * (1 - distance / 360))
    imagePreviewImg.style.transform = imagePreviewDragTransform(dx, dy)
    imagePreview.style.backgroundColor = `rgba(0, 0, 0, ${imageGesture.alpha.toFixed(3)})`
  }
  function closeImagePreviewFromDrag(dx, dy, vx, vy) {
    if (imagePreview.hidden || imagePreview.classList.contains('closing')) return
    imageGesture = null
    imagePointers.clear()
    imagePreview.classList.remove('dragging')
    imagePreviewImg.style.animation = 'none'
    const exitX = dx + vx * 120
    const exitY = dy + vy * 120
    imagePreviewImg.style.transform = `translate3d(${exitX.toFixed(2)}px, ${exitY.toFixed(2)}px, 0) scale(.82)`
    imagePreviewImg.style.opacity = '0'
    imagePreview.style.backgroundColor = 'rgba(0, 0, 0, 0)'
    const token = ++imagePreviewCloseToken
    imagePreview.classList.add('closing')
    if (imagePreviewCloseTimer) clearTimeout(imagePreviewCloseTimer)
    imagePreviewCloseTimer = setTimeout(() => {
      if (token !== imagePreviewCloseToken) return
      finishImagePreviewClose()
    }, 230)
  }
  function onImagePreviewPointerDown(event) {
    if (imagePreview.hidden || imagePreview.classList.contains('closing')) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const onImage = event.target === imagePreviewImg
    // A second finger may land on the backdrop and still pinch-zoom the image.
    if (!onImage && imagePointers.size === 0) return
    imagePointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    try { imagePreview.setPointerCapture(event.pointerId) } catch {}
    if (imagePointers.size >= 2) {
      startImagePinch()
      if (event.cancelable) event.preventDefault()
      return
    }
    imagePreviewImg.style.animation = 'none'
    imageGesture = imageZoom.scale > 1.01
      ? { mode: 'pan', pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: imageZoom.x, originY: imageZoom.y }
      : {
        mode: 'dismiss', pointerId: event.pointerId, active: false,
        startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY, lastTime: performance.now(),
        velocityX: 0, velocityY: 0, dx: 0, dy: 0, alpha: 0.95,
      }
    if (event.cancelable) event.preventDefault()
  }
  function onImagePreviewPointerMove(event) {
    const pointer = imagePointers.get(event.pointerId)
    if (!pointer) return
    pointer.x = event.clientX
    pointer.y = event.clientY
    const gesture = imageGesture
    if (!gesture) return
    if (gesture.mode === 'pinch') {
      const pair = imagePinchPair()
      if (!pair) return
      const scale = Math.min(IMAGE_PREVIEW_MAX_SCALE, Math.max(1, gesture.startScale * (pair.distance / gesture.startDistance)))
      const ratio = scale / gesture.startScale
      const centerX = window.innerWidth / 2
      const centerY = window.innerHeight / 2
      imageZoom.scale = scale
      imageZoom.x = pair.midX - centerX - (gesture.startMidX - centerX - gesture.startX) * ratio
      imageZoom.y = pair.midY - centerY - (gesture.startMidY - centerY - gesture.startY) * ratio
      clampImageZoom()
      applyImageZoomTransform()
      if (event.cancelable) event.preventDefault()
      return
    }
    if (gesture.mode === 'pan') {
      if (event.pointerId !== gesture.pointerId) return
      imageZoom.x = gesture.originX + (event.clientX - gesture.startX)
      imageZoom.y = gesture.originY + (event.clientY - gesture.startY)
      clampImageZoom()
      applyImageZoomTransform()
      if (event.cancelable) event.preventDefault()
      return
    }
    if (gesture.mode !== 'dismiss' || event.pointerId !== gesture.pointerId) return
    const now = performance.now()
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (!gesture.active) {
      if (Math.hypot(dx, dy) < 5) return
      gesture.active = true
      imagePreview.classList.add('dragging')
    }
    const dt = now - gesture.lastTime
    if (dt > 0) {
      gesture.velocityX = Math.max(-3, Math.min(3, (event.clientX - gesture.lastX) / dt))
      gesture.velocityY = Math.max(-3, Math.min(3, (event.clientY - gesture.lastY) / dt))
    }
    gesture.lastX = event.clientX
    gesture.lastY = event.clientY
    gesture.lastTime = now
    applyImagePreviewDrag(dx, dy)
    if (event.cancelable) event.preventDefault()
  }
  function finishImagePreviewPointer(event, cancelled = false) {
    const pointerId = event && event.pointerId !== undefined ? event.pointerId : null
    if (pointerId !== null) {
      imagePointers.delete(pointerId)
      try { imagePreview.releasePointerCapture(pointerId) } catch {}
    }
    const gesture = imageGesture
    if (!gesture) return
    if (gesture.mode === 'pinch') {
      imageDrag.suppressClickUntil = performance.now() + 350
      if (imagePointers.size >= 2) { startImagePinch(); return }
      if (imageZoom.scale < 1.03) {
        imageZoom.scale = 1
        imageZoom.x = 0
        imageZoom.y = 0
      } else {
        clampImageZoom()
      }
      applyImageZoomTransform()
      imagePreview.classList.remove('dragging')
      if (imagePointers.size === 1) {
        const [remainingId, remaining] = [...imagePointers.entries()][0]
        imageGesture = { mode: 'pan', pointerId: remainingId, startX: remaining.x, startY: remaining.y, originX: imageZoom.x, originY: imageZoom.y }
      } else {
        imageGesture = null
      }
      return
    }
    if (gesture.mode === 'pan') {
      if (pointerId !== null && pointerId !== gesture.pointerId) return
      imageDrag.suppressClickUntil = performance.now() + 350
      if (imagePointers.size >= 1) {
        const [remainingId, remaining] = [...imagePointers.entries()][0]
        imageGesture = { mode: 'pan', pointerId: remainingId, startX: remaining.x, startY: remaining.y, originX: imageZoom.x, originY: imageZoom.y }
      } else {
        imageGesture = null
      }
      if (imageZoom.scale <= 1.01) {
        imageZoom.scale = 1
        imageZoom.x = 0
        imageZoom.y = 0
        applyImageZoomTransform()
      }
      return
    }
    if (gesture.mode !== 'dismiss') return
    if (pointerId !== null && pointerId !== gesture.pointerId) return
    const wasActive = gesture.active
    const dx = gesture.dx
    const dy = gesture.dy
    const idle = performance.now() - gesture.lastTime
    const vx = idle > 80 ? 0 : gesture.velocityX
    const vy = idle > 80 ? 0 : gesture.velocityY
    imageGesture = null
    imagePreview.classList.remove('dragging')
    if (!wasActive) return
    // A captured drag can still synthesize a click on the overlay; never let it dismiss.
    imageDrag.suppressClickUntil = performance.now() + 350
    const distance = Math.hypot(dx, dy)
    const speed = Math.hypot(vx, vy)
    if (!cancelled && (distance >= 96 || (distance >= 24 && speed >= 0.45))) {
      closeImagePreviewFromDrag(dx, dy, vx, vy)
      return
    }
    // Let the CSS transition spring the image and backdrop back into place.
    imagePreviewImg.style.transform = ''
    imagePreviewImg.style.opacity = ''
    imagePreview.style.backgroundColor = ''
  }
  imagePreview.addEventListener('pointerdown', onImagePreviewPointerDown)
  imagePreview.addEventListener('pointermove', onImagePreviewPointerMove)
  imagePreview.addEventListener('pointerup', (event) => finishImagePreviewPointer(event, false))
  imagePreview.addEventListener('pointercancel', (event) => finishImagePreviewPointer(event, true))

  // ── custom text selection: long-press a word, drag handles, copy / quote ──
  const TEXT_SELECTOR = [
    '.md p', '.md li', '.md h1', '.md h2', '.md h3', '.md h4', '.md h5', '.md h6',
    '.md blockquote', '.md pre', '.md .code', '.md',
    '.bubble', '.process-thinking-text', '.reasoning-body', '.tool-body pre', '.receipt-pre', '.msg-text',
  ].join(', ')
  const TEXT_LONG_PRESS_MS = 420
  const TEXT_LONG_PRESS_SLOP_PX = 10
  function cancelTextPress() {
    if (textPressTimer) { clearTimeout(textPressTimer); textPressTimer = 0 }
    textPress = null
  }
  function textSelectableBlock(target) {
    if (!(target instanceof Element)) return null
    if (!stream.contains(target)) return null
    if (target.closest('button, a, summary, input, textarea, select, [contenteditable="true"]')) return null
    const block = target.closest(TEXT_SELECTOR)
    if (!block || !stream.contains(block)) return null
    if (block.closest('[hidden]')) return null
    return block
  }
  function caretAtPoint(x, y) {
    let node = null
    let offset = 0
    try {
      if (typeof document.caretPositionFromPoint === 'function') {
        const position = document.caretPositionFromPoint(x, y)
        if (position) { node = position.offsetNode; offset = position.offset }
      }
    } catch {}
    if (!node && typeof document.caretRangeFromPoint === 'function') {
      try {
        const range = document.caretRangeFromPoint(x, y)
        if (range) { node = range.startContainer; offset = range.startOffset }
      } catch {}
    }
    return node ? { node, offset } : null
  }
  function textCaretInBlock(block, x, y) {
    const caret = caretAtPoint(x, y)
    if (!caret || !caret.node) return null
    const { node } = caret
    if (!(node === block || block.contains(node))) return null
    if (node.nodeType === 3) {
      const length = node.nodeValue ? node.nodeValue.length : 0
      return { node, offset: Math.max(0, Math.min(length, caret.offset)) }
    }
    // Element container: fall back to the first/last text node inside the block.
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    let first = null
    let last = null
    while (walker.nextNode()) {
      const value = walker.currentNode.nodeValue
      if (value && value.length > 0) {
        if (!first) first = walker.currentNode
        last = walker.currentNode
      }
    }
    if (!first) return null
    const pickEnd = caret.offset > 0
    return { node: pickEnd ? last : first, offset: pickEnd ? last.nodeValue.length : 0 }
  }
  function wordRangeAtCaret(node, offset) {
    const text = node.nodeValue || ''
    if (!text) return null
    let caretOffset = Math.max(0, Math.min(text.length, offset))
    if (caretOffset === text.length && caretOffset > 0) caretOffset -= 1
    let start = caretOffset
    let end = caretOffset + 1
    let segmenter = null
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        segmenter = new Intl.Segmenter(undefined, { granularity: 'word' })
      }
    } catch {}
    if (segmenter) {
      let containing = null
      let before = null
      let after = null
      for (const part of segmenter.segment(text)) {
        if (!part.segment) continue
        const partEnd = part.index + part.segment.length
        if (caretOffset >= part.index && caretOffset < partEnd) containing = part
        if (partEnd <= caretOffset && part.isWordLike) before = part
        if (part.index > caretOffset && part.isWordLike && !after) after = part
      }
      const chosen = containing && containing.isWordLike ? containing : (before || after || containing)
      if (chosen) { start = chosen.index; end = start + chosen.segment.length }
    } else {
      const isWordChar = (ch) => /[0-9A-Za-z_\u00C0-\u024F]/.test(ch)
      const ch = text[caretOffset]
      if (ch && isWordChar(ch)) {
        start = caretOffset
        end = caretOffset + 1
        while (start > 0 && isWordChar(text[start - 1])) start -= 1
        while (end < text.length && isWordChar(text[end])) end += 1
      }
    }
    if (end <= start || end > text.length || start < 0) return null
    const range = document.createRange()
    range.setStart(node, start)
    range.setEnd(node, end)
    return range
  }
  function rangeClientRects(range) {
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
    if (rects.length > 0) return rects
    const rect = range.getBoundingClientRect()
    return rect && (rect.width > 0 || rect.height > 0) ? [rect] : []
  }
  function positionTextSelectBar() {
    if (!textSelection || !textSelection.rects.length || textSelectBar.hidden) return
    const rects = textSelection.rects
    const left = Math.min(...rects.map((rect) => rect.left))
    const right = Math.max(...rects.map((rect) => rect.right))
    const top = Math.min(...rects.map((rect) => rect.top))
    const bottom = Math.max(...rects.map((rect) => rect.bottom))
    const viewportW = window.innerWidth
    const viewportH = window.innerHeight
    const barW = textSelectBar.offsetWidth || 132
    const barH = textSelectBar.offsetHeight || 42
    const barLeft = Math.min(viewportW - barW - 8, Math.max(8, (left + right) / 2 - barW / 2))
    let barTop = top - barH - 10
    if (barTop < 8) barTop = Math.min(viewportH - barH - 8, bottom + 22)
    textSelectBar.style.left = `${Math.round(barLeft)}px`
    textSelectBar.style.top = `${Math.round(barTop)}px`
  }
  function updateTextSelectionMarks() {
    if (!textSelection) return
    const rects = rangeClientRects(textSelection.range)
    if (rects.length === 0) { clearTextSelection(); return }
    textSelection.rects = rects
    const marks = textSelection.marks
    marks.replaceChildren()
    for (const rect of rects) {
      const mark = document.createElement('div')
      mark.className = 'text-select-mark'
      mark.style.left = `${rect.left}px`
      mark.style.top = `${rect.top}px`
      mark.style.width = `${rect.width}px`
      mark.style.height = `${rect.height}px`
      marks.append(mark)
    }
    const first = rects[0]
    const last = rects[rects.length - 1]
    textSelection.handles.start.style.left = `${first.left}px`
    textSelection.handles.start.style.top = `${first.bottom}px`
    textSelection.handles.end.style.left = `${last.right}px`
    textSelection.handles.end.style.top = `${last.bottom}px`
    positionTextSelectBar()
  }
  function clearTextSelection() {
    textSelection = null
    if (textSelectLayer) textSelectLayer.replaceChildren()
    if (textSelectBar) textSelectBar.hidden = true
  }
  function createTextHandle(which) {
    const handle = document.createElement('button')
    handle.type = 'button'
    handle.className = `text-select-handle ${which}`
    handle.dataset.textHandle = which
    handle.setAttribute('aria-label', which === 'start' ? '调整选区起点' : '调整选区终点')
    handle.addEventListener('pointerdown', (event) => beginTextHandleDrag(event, which))
    handle.addEventListener('pointermove', (event) => moveTextHandleDrag(event))
    handle.addEventListener('pointerup', (event) => finishTextHandleDrag(event))
    handle.addEventListener('pointercancel', (event) => finishTextHandleDrag(event))
    return handle
  }
  function selectTextRange(block, range) {
    clearTextSelection()
    if (!block || !range || range.collapsed) return
    const marks = el('div', 'text-select-marks')
    const startHandle = createTextHandle('start')
    const endHandle = createTextHandle('end')
    textSelection = { block, range, rects: [], marks, handles: { start: startHandle, end: endHandle }, drag: null }
    textSelectLayer.append(marks, startHandle, endHandle)
    textSelectBar.hidden = false
    const quote = textSelectBar.querySelector('[data-text-action="quote"]')
    if (quote) quote.hidden = !isOperator()
    updateTextSelectionMarks()
    textSelectSuppressUntil = performance.now() + 400
  }
  function beginTextHandleDrag(event, which) {
    if (!textSelection) return
    event.preventDefault()
    event.stopPropagation()
    const range = textSelection.range
    const anchor = which === 'start'
      ? { node: range.endContainer, offset: range.endOffset }
      : { node: range.startContainer, offset: range.startOffset }
    textSelection.drag = { which, pointerId: event.pointerId, anchor }
    const handle = textSelection.handles[which]
    try { handle.setPointerCapture(event.pointerId) } catch {}
    textSelectSuppressUntil = performance.now() + 400
  }
  function moveTextHandleDrag(event) {
    if (!textSelection || !textSelection.drag) return
    const drag = textSelection.drag
    if (event.pointerId !== drag.pointerId) return
    const caret = textCaretInBlock(textSelection.block, event.clientX, event.clientY)
    if (!caret) return
    const anchorRange = document.createRange()
    anchorRange.setStart(drag.anchor.node, drag.anchor.offset)
    anchorRange.collapse(true)
    const caretRange = document.createRange()
    caretRange.setStart(caret.node, caret.offset)
    caretRange.collapse(true)
    const relative = caretRange.compareBoundaryPoints(Range.START_TO_START, anchorRange)
    if (drag.which === 'start' && relative >= 0) return
    if (drag.which === 'end' && relative <= 0) return
    const next = document.createRange()
    if (drag.which === 'start') {
      next.setStart(caret.node, caret.offset)
      next.setEnd(drag.anchor.node, drag.anchor.offset)
    } else {
      next.setStart(drag.anchor.node, drag.anchor.offset)
      next.setEnd(caret.node, caret.offset)
    }
    if (next.collapsed) return
    textSelection.range = next
    updateTextSelectionMarks()
    if (event.cancelable) event.preventDefault()
  }
  function finishTextHandleDrag(event) {
    if (!textSelection || !textSelection.drag) return
    const drag = textSelection.drag
    if (event && event.pointerId !== undefined && event.pointerId !== drag.pointerId) return
    const handle = textSelection.handles[drag.which]
    try { handle.releasePointerCapture(drag.pointerId) } catch {}
    textSelection.drag = null
    textSelectSuppressUntil = performance.now() + 350
    updateTextSelectionMarks()
  }
  async function writeClipboardText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch {}
    try {
      const helper = document.createElement('textarea')
      helper.value = text
      helper.setAttribute('readonly', '')
      helper.style.position = 'fixed'
      helper.style.top = '-1000px'
      helper.style.opacity = '0'
      helper.style.pointerEvents = 'none'
      document.body.append(helper)
      helper.select()
      helper.setSelectionRange(0, text.length)
      const ok = document.execCommand('copy')
      helper.remove()
      return ok
    } catch {
      return false
    }
  }
  async function copySelectedText() {
    if (!textSelection) return
    const text = textSelection.range.toString()
    if (!text) { clearTextSelection(); return }
    const copied = await writeClipboardText(text)
    hint(copied ? '已复制' : '复制失败')
    clearTextSelection()
  }
  function quoteSelectedText() {
    if (!textSelection) return
    if (!isOperator()) { hint('只读账户，无法引用文本'); clearTextSelection(); return }
    if (!state.currentId) { hint('请先选择或新建会话'); clearTextSelection(); return }
    const text = textSelection.range.toString().replace(/\s+$/u, '')
    if (!text) { clearTextSelection(); return }
    const quoted = text.split('\n').map((line) => (line.trim() === '' ? '>' : `> ${line}`)).join('\n') + '\n\n'
    const current = input.value
    const focused = document.activeElement === input
    const start = focused && typeof input.selectionStart === 'number' ? input.selectionStart : current.length
    const end = focused && typeof input.selectionEnd === 'number' ? input.selectionEnd : start
    const before = current.slice(0, start)
    const after = current.slice(end)
    const prefix = before !== '' && !before.endsWith('\n') ? '\n' : ''
    input.value = before + prefix + quoted + after
    const caret = (before + prefix + quoted).length
    input.focus({ preventScroll: true })
    input.setSelectionRange(caret, caret)
    autosize()
    syncControls()
    hint('已引用到输入框')
    clearTextSelection()
  }
  stream.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    cancelTextPress()
    const block = textSelectableBlock(event.target)
    if (!block) return
    const press = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, block }
    textPress = press
    textPressTimer = setTimeout(() => {
      textPressTimer = 0
      if (textPress !== press) return
      textPress = null
      const caret = textCaretInBlock(block, press.startX, press.startY)
      const word = caret ? wordRangeAtCaret(caret.node, caret.offset) : null
      if (word) selectTextRange(block, word)
    }, TEXT_LONG_PRESS_MS)
  })
  stream.addEventListener('pointermove', (event) => {
    if (!textPress || event.pointerId !== textPress.pointerId) return
    if (Math.hypot(event.clientX - textPress.startX, event.clientY - textPress.startY) > TEXT_LONG_PRESS_SLOP_PX) cancelTextPress()
  })
  stream.addEventListener('pointerup', cancelTextPress)
  stream.addEventListener('pointercancel', cancelTextPress)
  textSelectBar.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-text-action]')
    if (!button) return
    if (button.dataset.textAction === 'copy') void copySelectedText()
    else if (button.dataset.textAction === 'quote') quoteSelectedText()
  })
  document.addEventListener('pointerdown', (event) => {
    if (!textSelection) return
    if (performance.now() < textSelectSuppressUntil) return
    const target = event.target
    if (target instanceof Element && (target.closest('.text-select-bar')
      || target.closest('.text-select-handle') || textSelection.block.contains(target))) return
    clearTextSelection()
  }, true)
  document.addEventListener('contextmenu', (event) => {
    const target = event.target
    if (target instanceof Element && target.closest('input, textarea, [contenteditable="true"]')) return
    event.preventDefault()
  })
  document.addEventListener('selectstart', (event) => {
    const target = event.target
    if (target instanceof Element && target.closest('input, textarea, [contenteditable="true"]')) return
    event.preventDefault()
  })

  function makeImageButton(url, attachment, className, showCaption) {
    if (!url) return null
    const button = el('button', className)
    button.type = 'button'
    button.title = attachment.name || '图片'
    button.setAttribute('aria-label', `预览图片 ${attachment.name || ''}`.trim())
    const img = document.createElement('img')
    img.src = url
    img.alt = attachment.name || '图片'
    img.loading = 'lazy'
    img.decoding = 'async'
    img.addEventListener('error', () => button.classList.add('broken'))
    button.append(img)
    if (showCaption) button.append(el('span', 'sent-image-caption', attachment.name || '图片'))
    button.addEventListener('click', () => openImagePreview(url, attachment.name))
    return button
  }

  function makeImageThumb(attachment, className, showCaption) {
    return makeImageButton(imageAttachmentUrl(attachment.attachment), attachment, className, showCaption)
  }

  function makeFileImageThumb(attachment, className, showCaption) {
    if (!isImageFileName(attachment.name)) return null
    return makeImageButton(fileAttachmentUrl(attachment.attachment), attachment, className, showCaption)
  }

  function filePreviewNotice(message) {
    return el('div', 'file-preview-notice', message)
  }

  function initialFilePreviewProgress(kind) {
    return {
      label: kind === 'office' ? '正在转换 Office 文档…'
        : (kind === 'pdf' ? '正在渲染 PDF…'
          : (kind === 'archive' ? '正在读取压缩包…' : (kind === 'video' ? '正在加载视频…' : '正在读取文件…'))),
      loaded: 0, total: null,
      indeterminate: kind === 'office' || kind === 'pdf' || kind === 'archive' || kind === 'video',
    }
  }

  function applyFilePreviewProgress(node, progress) {
    if (!node) return
    const loaded = Number.isFinite(progress?.loaded) ? Math.max(0, progress.loaded) : 0
    const total = Number.isFinite(progress?.total) && progress.total > 0 ? progress.total : null
    const indeterminate = progress?.indeterminate === true || total === null
    const percent = indeterminate ? null : Math.max(0, Math.min(100, Math.floor((loaded / total) * 100)))
    node.classList.toggle('indeterminate', indeterminate)
    const label = node.querySelector('.file-preview-loading-label')
    if (label) label.textContent = typeof progress?.label === 'string' && progress.label !== '' ? progress.label : '正在读取文件…'
    const percentNode = node.querySelector('.file-preview-loading-percent')
    if (percentNode) {
      percentNode.hidden = percent === null
      percentNode.textContent = percent === null ? '' : `${percent}%`
    }
    const track = node.querySelector('.file-preview-progress')
    if (track) {
      if (percent === null) {
        track.removeAttribute('aria-valuenow')
        track.setAttribute('aria-valuetext', '正在加载')
      } else {
        track.setAttribute('aria-valuenow', String(percent))
        track.removeAttribute('aria-valuetext')
      }
    }
    const fill = node.querySelector('.file-preview-progress-fill')
    if (fill) fill.style.width = percent === null ? '' : `${percent}%`
  }

  function filePreviewLoading(progress) {
    const node = el('div', 'file-preview-loading')
    node.setAttribute('role', 'status')
    node.setAttribute('aria-live', 'polite')
    const head = el('div', 'file-preview-loading-head')
    const spinner = el('span', 'file-preview-loading-spinner')
    spinner.setAttribute('aria-hidden', 'true')
    head.append(spinner, el('span', 'file-preview-loading-label'), el('span', 'file-preview-loading-percent'))
    const track = el('div', 'file-preview-progress')
    track.setAttribute('role', 'progressbar')
    track.setAttribute('aria-label', '文件加载进度')
    track.setAttribute('aria-valuemin', '0')
    track.setAttribute('aria-valuemax', '100')
    const fill = el('span', 'file-preview-progress-fill')
    track.append(fill)
    node.append(head, track)
    applyFilePreviewProgress(node, progress)
    return node
  }

  function updateFilePreviewProgress(preview, patch) {
    if (!preview) return
    preview.progress = { ...(preview.progress ?? initialFilePreviewProgress(preview.kind)), ...patch }
    if (filePreviewState !== preview) return
    const node = filePreviewBody.querySelector('.file-preview-loading:not(.file-preview-frame-loading)')
    if (node) applyFilePreviewProgress(node, preview.progress)
  }

  async function readFilePreviewResponse(response, preview, options = {}) {
    const label = typeof options.label === 'string' && options.label !== '' ? options.label : '正在读取文件…'
    const headerTotal = Number(response.headers.get('content-length'))
    let total = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : null
    if (total === null && Number.isFinite(options.fallbackTotal) && options.fallbackTotal > 0) total = options.fallbackTotal
    let loaded = 0
    updateFilePreviewProgress(preview, { label, loaded: 0, total, indeterminate: total === null })
    const reader = response.body && typeof response.body.getReader === 'function' ? response.body.getReader() : null
    const chunks = []
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value || value.byteLength === 0) continue
        chunks.push(value)
        loaded += value.byteLength
        updateFilePreviewProgress(preview, { label, loaded, total, indeterminate: total === null })
      }
    } else {
      const buffer = await response.arrayBuffer()
      loaded = buffer.byteLength
      chunks.push(new Uint8Array(buffer))
      updateFilePreviewProgress(preview, { label, loaded, total, indeterminate: total === null })
    }
    if (total !== null && loaded < total) throw new Error('文件读取不完整')
    updateFilePreviewProgress(preview, { label, loaded, total, indeterminate: total === null })
    if (options.asBlob) {
      return new Blob(chunks, { type: response.headers.get('content-type') ?? '' })
    }
    const bytes = new Uint8Array(loaded)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    return bytes
  }

  function filePreviewFrame(src, title, options = {}) {
    const wrap = el('div', 'file-preview-frame-wrap')
    const frame = document.createElement('iframe')
    frame.className = 'file-preview-frame'
    frame.title = title
    if (options.sandbox) frame.setAttribute('sandbox', '')
    const loading = filePreviewLoading({
      label: options.label ?? '正在加载预览…', loaded: 0, total: null, indeterminate: true,
    })
    loading.classList.add('file-preview-frame-loading')
    wrap.append(frame, loading)
    frame.addEventListener('load', () => { loading.remove() }, { once: true })
    frame.src = src
    return wrap
  }

  function filePreviewCode(text) {
    const pre = el('pre', 'file-preview-code')
    const code = document.createElement('code')
    code.textContent = text
    pre.append(code)
    return pre
  }

  function scrollFilePreviewToLine(preview) {
    if (!preview || !(preview.line > 0)) return
    requestAnimationFrame(() => {
      if (filePreviewState !== preview) return
      const pre = filePreviewBody.querySelector('.file-preview-code')
      if (!pre) return
      const bodyRect = filePreviewBody.getBoundingClientRect()
      const preRect = pre.getBoundingClientRect()
      const preTop = preRect.top - bodyRect.top + filePreviewBody.scrollTop
      const style = getComputedStyle(pre)
      const lineHeight = Number.parseFloat(style.lineHeight) || 18
      const paddingTop = Number.parseFloat(style.paddingTop) || 0
      const target = preTop + paddingTop + (preview.line - 1) * lineHeight - 48
      filePreviewBody.scrollTop = Math.max(0, target)
    })
  }

  function replaceFilePreviewCode(text, preview = null) {
    filePreviewBody.replaceChildren(filePreviewCode(text))
    if (preview) scrollFilePreviewToLine(preview)
  }

  function looksLikeText(bytes) {
    const sample = bytes.subarray(0, Math.min(bytes.length, 8192))
    if (sample.includes(0)) return false
    let control = 0
    for (const byte of sample) {
      if (byte < 9 || (byte > 13 && byte < 32)) control += 1
    }
    return control <= Math.max(2, Math.floor(sample.length * 0.05))
  }

  async function fetchFilePreviewBytes(preview) {
    if (preview.bytesPromise) return preview.bytesPromise
    preview.bytesPromise = (async () => {
      const controller = new AbortController()
      preview.abort = controller
      try {
        const response = await fetch(preview.url, { credentials: 'same-origin', signal: controller.signal })
        if (response.status === 401) {
          onAuthLost()
          throw new Error('unauthorized')
        }
        if (!response.ok) throw new Error('文件读取失败')
        const label = preview.kind === 'html' || (preview.kind === 'markdown' && preview.mode === 'source')
          ? '正在读取源码…' : '正在读取文件…'
        return await readFilePreviewResponse(response, preview, {
          label,
          fallbackTotal: Number.isFinite(preview.bytes) && preview.bytes > 0 ? preview.bytes : null,
        })
      } finally {
        if (preview.abort === controller) preview.abort = null
      }
    })()
    return preview.bytesPromise
  }

  async function loadFilePreviewText(preview) {
    if (preview.text !== null) return preview.text
    if (preview.bytes > MAX_TEXT_PREVIEW_BYTES) throw new Error('文件较大，无法在页面内展开')
    const bytes = await fetchFilePreviewBytes(preview)
    if (preview.sniffText) {
      if (!looksLikeText(bytes)) {
        preview.kind = 'binary'
        return null
      }
      preview.kind = 'text'
      preview.sniffText = false
    }
    preview.text = new TextDecoder('utf-8').decode(bytes)
    return preview.text
  }

  async function loadOfficePreview(preview) {
    const controller = new AbortController()
    preview.abort = controller
    try {
      const response = await fetch(preview.officeUrl, { credentials: 'same-origin', signal: controller.signal })
      if (!response.ok) {
        let message = `Office 预览失败 (${response.status})`
        const type = response.headers.get('content-type') ?? ''
        if (type.includes('application/json')) {
          try {
            const data = await response.json()
            if (typeof data?.error === 'string' && data.error !== '') message = data.error
          } catch {}
        }
        throw new Error(message)
      }
      const blob = await readFilePreviewResponse(response, preview, {
        label: '正在读取预览文件…',
        asBlob: true,
      })
      if (controller.signal.aborted || filePreviewState !== preview) return
      preview.blobUrl = URL.createObjectURL(blob)
      preview.error = null
      renderFilePreview()
    } catch (error) {
      if (controller.signal.aborted || filePreviewState !== preview) return
      preview.error = error?.message ?? 'Office 预览失败'
      renderFilePreview()
    } finally {
      if (preview.abort === controller) preview.abort = null
    }
  }

  function documentPagePlaceholder(message, error = false) {
    const node = el('div', 'document-page-placeholder' + (error ? ' error' : ''))
    if (!error) node.append(el('span', 'file-preview-loading-spinner'))
    node.append(el('span', '', message))
    return node
  }

  function updateDocumentPageFigure(preview, page) {
    const figure = preview.documentNode?.querySelector(`[data-document-page="${page}"]`)
    if (!figure) return
    const canvas = figure.querySelector('.document-page-canvas')
    if (!canvas) return
    const state = preview.documentPages.get(page)
    if (state?.status === 'done') {
      const img = document.createElement('img')
      img.className = 'document-page-image'
      img.src = state.url
      img.alt = `${preview.name} 第 ${page} 页`
      img.decoding = 'async'
      if (state.width > 0 && state.height > 0) {
        img.width = state.width
        img.height = state.height
        canvas.style.aspectRatio = `${state.width} / ${state.height}`
      }
      canvas.replaceChildren(img)
      return
    }
    if (state?.status === 'error') {
      const placeholder = documentPagePlaceholder(state.message, true)
      const retry = el('button', 'file-preview-btn', '重试')
      retry.type = 'button'
      retry.addEventListener('click', () => {
        preview.documentPages.delete(page)
        updateDocumentPageFigure(preview, page)
        queueDocumentPage(preview, page)
      })
      placeholder.append(retry)
      canvas.replaceChildren(placeholder)
      return
    }
    canvas.replaceChildren(documentPagePlaceholder('正在渲染页面…'))
  }

  async function fetchDocumentPage(preview, page) {
    const controller = preview.documentAbort ?? (preview.documentAbort = new AbortController())
    const separator = preview.documentUrl.includes('?') ? '&' : '?'
    const response = await fetch(`${preview.documentUrl}${separator}page=${page}`, {
      credentials: 'same-origin', signal: controller.signal,
    })
    if (response.status === 401) {
      onAuthLost()
      throw new Error('unauthorized')
    }
    if (!response.ok) {
      let message = `文档预览失败 (${response.status})`
      let code = ''
      if ((response.headers.get('content-type') ?? '').includes('application/json')) {
        try {
          const data = await response.json()
          if (typeof data?.error === 'string' && data.error !== '') message = data.error
          if (typeof data?.code === 'string') code = data.code
        } catch {}
      }
      const error = new Error(message)
      error.status = response.status
      error.code = code
      throw error
    }
    const blob = await response.blob()
    if (!blob || blob.size === 0) throw new Error('文档页面为空')
    const pageCount = Number(response.headers.get('x-document-page-count'))
    if (Number.isInteger(pageCount) && pageCount > 0) preview.pageCount = pageCount
    const width = Number(response.headers.get('x-document-width')) || 0
    const height = Number(response.headers.get('x-document-height')) || 0
    let label = ''
    const rawLabel = response.headers.get('x-document-label') ?? ''
    if (rawLabel !== '') {
      try { label = decodeURIComponent(rawLabel) } catch {}
    }
    const url = URL.createObjectURL(blob)
    preview.pageBlobs.push(url)
    const info = { status: 'done', url, width, height, label }
    preview.documentPages.set(page, info)
    return info
  }

  function queueDocumentPage(preview, page) {
    if (preview.documentPages.has(page) || preview.documentQueue.includes(page)) return
    preview.documentQueue.push(page)
    preview.documentQueue.sort((a, b) => a - b)
    void drainDocumentQueue(preview)
  }

  async function drainDocumentQueue(preview) {
    if (preview.documentLoading || filePreviewState !== preview) return
    const page = preview.documentQueue.shift()
    if (page === undefined) return
    preview.documentLoading = true
    updateDocumentPageFigure(preview, page)
    try {
      await fetchDocumentPage(preview, page)
      if (filePreviewState === preview) updateDocumentPageFigure(preview, page)
    } catch (error) {
      if (preview.documentAbort?.signal.aborted || filePreviewState !== preview) return
      preview.documentPages.set(page, { status: 'error', message: error?.message ?? '页面加载失败' })
      updateDocumentPageFigure(preview, page)
    } finally {
      preview.documentLoading = false
      if (filePreviewState === preview) void drainDocumentQueue(preview)
    }
  }

  function buildDocumentViewer(preview) {
    const total = Number.isInteger(preview.pageCount) && preview.pageCount > 0 ? preview.pageCount : 1
    const viewer = el('div', 'document-viewer')
    viewer.setAttribute('aria-label', `${preview.name} 文档预览`)
    for (let page = 1; page <= total; page += 1) {
      const figure = el('figure', 'document-page')
      figure.dataset.documentPage = String(page)
      const canvas = el('div', 'document-page-canvas')
      canvas.append(documentPagePlaceholder('正在渲染页面…'))
      const caption = el('figcaption', 'document-page-label', `第 ${page} / ${total} 页`)
      figure.append(canvas, caption)
      viewer.append(figure)
    }
    preview.documentNode = viewer
    filePreviewBody.replaceChildren(viewer)
    filePreviewBody.scrollTop = 0
    if (preview.documentPages.has(1)) updateDocumentPageFigure(preview, 1)
    if (typeof IntersectionObserver !== 'function') {
      for (let page = 1; page <= total; page += 1) {
        if (!preview.documentPages.has(page)) queueDocumentPage(preview, page)
      }
      return
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const page = Number(entry.target.dataset.documentPage)
        observer.unobserve(entry.target)
        if (Number.isInteger(page) && page > 0) queueDocumentPage(preview, page)
      }
    }, { root: filePreviewBody, rootMargin: '900px 0px' })
    preview.documentObserver = observer
    for (const figure of viewer.querySelectorAll('.document-page')) {
      const page = Number(figure.dataset.documentPage)
      if (page === 1 || preview.documentPages.has(page)) continue
      observer.observe(figure)
    }
  }

  async function startDocumentPreview(preview) {
    const controller = new AbortController()
    preview.documentAbort = controller
    try {
      await fetchDocumentPage(preview, 1)
      if (controller.signal.aborted || filePreviewState !== preview) return
      buildDocumentViewer(preview)
    } catch (error) {
      if (controller.signal.aborted || filePreviewState !== preview) return
      // A Host running the previous plugin generation has no document-page
      // route (generic not-found); keep its iframe preview working while the
      // new client is already being served from disk.
      const missingRoute = error?.status === 404 && error?.message === 'not found'
      if (error?.status === 501 || error?.code === 'unavailable' || missingRoute) {
        if (preview.kind === 'pdf') {
          filePreviewBody.replaceChildren(filePreviewFrame(preview.url, preview.name, { label: '正在加载 PDF…' }))
          return
        }
        if (preview.kind === 'office' && preview.officeUrl) {
          filePreviewBody.replaceChildren(filePreviewFrame(preview.officeUrl, preview.name, { label: '正在打开 Office 预览…' }))
          return
        }
      }
      filePreviewBody.replaceChildren(filePreviewNotice(error?.message ?? '文档预览失败'))
    }
  }

  function archiveEntryUrl(preview, index) {
    const base = preview.archiveUrl.replace(/\/archive\?/u, '/archive-entry?')
    const separator = base.includes('?') ? '&' : '?'
    return `${base}${separator}index=${index}`
  }

  function archiveDocumentUrl(preview, entry) {
    const base = preview.archiveUrl.replace(/\/archive\?/u, '/archive-page?')
    const separator = base.includes('?') ? '&' : '?'
    return `${base}${separator}index=${entry.index}`
  }

  function archiveBaseName(path) {
    const trimmed = String(path).replace(/\/+$/u, '')
    const at = trimmed.lastIndexOf('/')
    return at >= 0 ? trimmed.slice(at + 1) : trimmed
  }

  function archiveEntryPreviewable(entry) {
    if (entry.dir || entry.encrypted || entry.link || entry.unsupportedCompression) return false
    return ['text', 'markdown', 'html', 'image', 'video', 'pdf', 'office'].includes(filePreviewKind(entry.name || entry.path || ''))
  }

  function archiveEntryBadge(entry, kind) {
    if (entry.dir) return 'DIR'
    if (kind === 'image') return fileExtensionOf(entry.name || entry.path || '') === 'gif' ? 'GIF' : 'IMG'
    if (kind === 'video') return 'VIDEO'
    if (kind === 'pdf') return 'PDF'
    if (kind === 'markdown') return 'MD'
    if (kind === 'html') return 'HTML'
    if (kind === 'archive') return 'ZIP'
    if (kind === 'office' || kind === 'text') {
      return fileExtensionOf(entry.name || entry.path || '').toUpperCase().slice(0, 4)
        || (kind === 'office' ? 'DOC' : 'TXT')
    }
    return fileExtensionOf(entry.name || entry.path || '').toUpperCase().slice(0, 4) || 'FILE'
  }

  function archiveEntryTime(mtime) {
    if (!Number.isFinite(mtime) || mtime <= 0) return ''
    const date = new Date(mtime)
    if (Number.isNaN(date.getTime())) return ''
    return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
  }

  function renderArchiveError(preview, message) {
    const wrap = el('div', 'file-preview-notice archive-error')
    wrap.append(el('div', '', message))
    const retry = el('button', 'file-preview-btn', '重试')
    retry.type = 'button'
    retry.addEventListener('click', () => {
      preview.archiveState = { status: 'idle', listing: null, error: null }
      renderFilePreview()
    })
    wrap.append(retry)
    filePreviewBody.replaceChildren(wrap)
  }

  function loadArchiveListing(preview) {
    const controller = new AbortController()
    preview.archiveAbort = controller
    void (async () => {
      try {
        const response = await fetch(preview.archiveUrl, {
          credentials: 'same-origin', signal: controller.signal,
        })
        if (response.status === 401) {
          onAuthLost()
          throw new Error('unauthorized')
        }
        if (!response.ok) {
          let message = `压缩包预览失败 (${response.status})`
          if ((response.headers.get('content-type') ?? '').includes('application/json')) {
            try {
              const data = await response.json()
              if (typeof data?.error === 'string' && data.error !== '') message = data.error
            } catch {}
          }
          throw new Error(message)
        }
        const listing = await response.json()
        if (controller.signal.aborted || filePreviewState !== preview) return
        if (!listing || !Array.isArray(listing.entries)) throw new Error('压缩包内容无效')
        preview.archiveState = { status: 'done', listing, error: null }
        renderFilePreview()
        if (preview.archiveScrollTop > 0) {
          requestAnimationFrame(() => {
            if (filePreviewState === preview) filePreviewBody.scrollTop = preview.archiveScrollTop
          })
        }
      } catch (error) {
        if (controller.signal.aborted || filePreviewState !== preview) return
        preview.archiveState = { status: 'error', listing: null, error: error?.message ?? '压缩包读取失败' }
        renderFilePreview()
      } finally {
        if (preview.archiveAbort === controller) preview.archiveAbort = null
      }
    })()
  }

  function buildArchiveList(preview, listing) {
    const entries = listing.entries.filter((entry) => entry && typeof entry === 'object')
    const wrap = el('div', 'archive-view')
    const format = typeof listing.format === 'string' ? listing.format.toUpperCase() : '压缩包'
    const totalEntries = Number.isFinite(listing.totalEntries) ? listing.totalEntries : entries.length
    const totalSize = Number.isFinite(listing.totalSize) ? listing.totalSize : 0
    let summaryText = `${format} · ${totalEntries} 个条目 · 解压后 ${formatFileSize(totalSize)}`
    if (listing.truncated === true) summaryText += ` · 仅显示前 ${entries.length} 个`
    wrap.append(el('div', 'archive-summary', summaryText))

    const list = el('div', 'archive-list')
    for (const entry of entries) {
      const path = typeof entry.path === 'string' && entry.path !== ''
        ? entry.path
        : (typeof entry.name === 'string' && entry.name !== '' ? entry.name : '(未命名)')
      const kind = filePreviewKind(entry.name || path)
      const previewable = archiveEntryPreviewable(entry)
      const row = el('div', 'archive-entry' + (entry.dir ? ' dir' : '') + (previewable ? '' : ' readonly'))
      const badge = el('span', 'archive-entry-badge', archiveEntryBadge(entry, kind))
      const pathNode = el('div', 'archive-entry-path', path)
      pathNode.title = path
      const info = []
      if (!entry.dir) info.push(formatFileSize(Number(entry.size) || 0))
      if (entry.encrypted === true) info.push('已加密')
      if (entry.link === true) info.push('链接')
      if (entry.unsupportedCompression === true) info.push('不支持的压缩方式')
      const mtime = archiveEntryTime(entry.mtime)
      if (mtime !== '') info.push(mtime)
      const metaNode = el('div', 'archive-entry-meta', info.join(' · '))

      if (!entry.dir && previewable) {
        const open = el('button', 'archive-entry-main archive-entry-open')
        open.type = 'button'
        open.title = `预览 ${path}`
        open.setAttribute('aria-label', `预览 ${path}`)
        open.append(pathNode, metaNode)
        open.addEventListener('click', () => openArchiveEntry(preview, entry))
        row.append(badge, open)
      } else {
        const main = el('div', 'archive-entry-main')
        main.append(pathNode, metaNode)
        row.append(badge, main)
      }

      if (!entry.dir && entry.encrypted !== true && entry.link !== true && entry.unsupportedCompression !== true) {
        const download = document.createElement('a')
        download.className = 'archive-entry-download'
        download.href = archiveEntryUrl(preview, entry.index)
        download.setAttribute('download', entry.name || archiveBaseName(path) || 'file')
        download.title = '下载条目'
        download.setAttribute('aria-label', `下载 ${path}`)
        download.textContent = '下载'
        row.append(download)
      }
      list.append(row)
    }
    if (entries.length === 0) wrap.append(filePreviewNotice('压缩包为空'))
    wrap.append(list)
    filePreviewBody.replaceChildren(wrap)
    filePreviewBody.scrollTop = preview.archiveScrollTop || 0
  }

  function renderArchivePreview(preview) {
    const state = preview.archiveState ?? (preview.archiveState = { status: 'idle', listing: null, error: null })
    if (state.status === 'done') {
      buildArchiveList(preview, state.listing)
      return
    }
    if (state.status === 'error') {
      renderArchiveError(preview, state.error ?? '压缩包读取失败')
      return
    }
    if (state.status === 'loading') {
      filePreviewBody.replaceChildren(filePreviewLoading(preview.progress))
      return
    }
    state.status = 'loading'
    filePreviewBody.replaceChildren(filePreviewLoading(preview.progress))
    loadArchiveListing(preview)
  }

  function openArchiveEntry(preview, entry) {
    if (!preview || !entry || filePreviewState !== preview) return
    const kind = filePreviewKind(entry.name || entry.path || '')
    if (!['text', 'markdown', 'html', 'image', 'video', 'pdf', 'office'].includes(kind)) return
    preview.archiveScrollTop = filePreviewBody.scrollTop
    const child = createFilePreviewState({
      url: archiveEntryUrl(preview, entry.index),
      name: entry.path || entry.name || '压缩包条目',
      bytes: Number(entry.size) || 0,
      kind,
      documentUrl: kind === 'office' || kind === 'pdf' ? archiveDocumentUrl(preview, entry) : '',
      downloadName: entry.name || archiveBaseName(entry.path || ''),
      archiveEntry: entry,
      returnTo: preview,
    })
    filePreviewState = child
    updateFilePreviewChrome(child)
    filePreviewBody.replaceChildren(filePreviewLoading(child.progress))
    renderFilePreview()
  }

  function renderVideoPreview(preview) {
    const wrap = el('div', 'file-preview-video-wrap')
    const video = document.createElement('video')
    video.className = 'file-preview-video'
    video.controls = true
    video.playsInline = true
    video.setAttribute('playsinline', '')
    video.preload = 'metadata'
    video.setAttribute('aria-label', `${preview.name} 视频预览`)
    const loading = filePreviewLoading({
      label: '正在加载视频…', loaded: 0, total: null, indeterminate: true,
    })
    loading.classList.add('file-preview-frame-loading')
    const clearLoading = () => { loading.remove() }
    video.addEventListener('loadedmetadata', clearLoading, { once: true })
    video.addEventListener('loadeddata', clearLoading, { once: true })
    video.addEventListener('error', () => {
      if (filePreviewState !== preview) return
      wrap.replaceChildren(filePreviewNotice('浏览器无法播放此视频格式，可下载查看'))
    }, { once: true })
    video.src = preview.url
    wrap.append(video, loading)
    preview.mediaNode = video
    filePreviewBody.replaceChildren(wrap)
  }

  function renderFilePreview() {
    const preview = filePreviewState
    if (!preview) return
    if (preview.kind === 'office' || preview.kind === 'pdf') {
      filePreviewToggle.hidden = preview.returnTo === null
      if (preview.documentStarted) return
      preview.documentStarted = true
      if (preview.documentUrl === '') {
        if (preview.kind === 'pdf') {
          filePreviewBody.replaceChildren(filePreviewFrame(preview.url, preview.name, { label: '正在加载 PDF…' }))
          return
        }
        filePreviewBody.replaceChildren(filePreviewNotice('无法读取文档引用'))
        return
      }
      filePreviewBody.replaceChildren(filePreviewLoading(preview.progress))
      void startDocumentPreview(preview)
      return
    }
    if (preview.kind === 'archive') {
      filePreviewToggle.hidden = true
      renderArchivePreview(preview)
      return
    }
    if (preview.kind === 'video') {
      filePreviewToggle.hidden = preview.returnTo === null
      renderVideoPreview(preview)
      return
    }
    if (preview.kind === 'image') {
      filePreviewToggle.hidden = preview.returnTo === null
      const wrap = el('div', 'archive-entry-image-wrap')
      const img = document.createElement('img')
      img.className = 'archive-entry-image'
      img.src = preview.url
      img.alt = preview.name
      img.decoding = 'async'
      img.addEventListener('error', () => {
        if (filePreviewState === preview) wrap.replaceChildren(filePreviewNotice('图片预览失败，可下载查看'))
      }, { once: true })
      wrap.append(img)
      filePreviewBody.replaceChildren(wrap)
      return
    }
    if (preview.kind === 'html') {
      if (preview.returnTo === null) {
        filePreviewToggle.hidden = false
        filePreviewToggle.textContent = preview.mode === 'source' ? '预览' : '源码'
        filePreviewToggle.disabled = false
      }
      if (preview.mode === 'preview') {
        filePreviewBody.replaceChildren(filePreviewFrame(preview.url, preview.name, {
          sandbox: true, label: '正在加载网页预览…',
        }))
        return
      }
      if (preview.text !== null) {
        replaceFilePreviewCode(preview.text, preview)
        return
      }
      filePreviewBody.replaceChildren(filePreviewLoading(preview.progress))
      const requestId = preview.requestId
      void loadFilePreviewText(preview).then(() => {
        if (filePreviewState === preview && preview.requestId === requestId) renderFilePreview()
      }, (error) => {
        if (filePreviewState === preview && preview.requestId === requestId) {
          filePreviewBody.replaceChildren(filePreviewNotice(error?.message ?? '文件读取失败'))
        }
      })
      return
    }
    if (preview.kind === 'markdown') {
      if (preview.returnTo === null) {
        filePreviewToggle.hidden = false
        filePreviewToggle.textContent = preview.mode === 'source' ? '预览' : '源码'
        filePreviewToggle.disabled = false
      }
      if (preview.text === null) {
        if (preview.bytes > MAX_TEXT_PREVIEW_BYTES) {
          filePreviewBody.replaceChildren(filePreviewNotice(`文件较大（${formatFileSize(preview.bytes)}），请下载查看`))
          return
        }
        filePreviewBody.replaceChildren(filePreviewLoading(preview.progress))
        const requestId = preview.requestId
        void loadFilePreviewText(preview).then(() => {
          if (filePreviewState === preview && preview.requestId === requestId) renderFilePreview()
        }, (error) => {
          if (filePreviewState === preview && preview.requestId === requestId) {
            filePreviewBody.replaceChildren(filePreviewNotice(error?.message ?? '文件读取失败'))
          }
        })
        return
      }
      if (preview.mode === 'source') {
        replaceFilePreviewCode(preview.text, preview)
      } else {
        const markdown = el('div', 'md file-preview-markdown')
        markdown.innerHTML = mdToHtml(preview.text)
        filePreviewBody.replaceChildren(markdown)
      }
      return
    }
    if (preview.kind === 'text') {
      filePreviewToggle.hidden = preview.returnTo === null
      if (preview.text === null) {
        if (preview.bytes > MAX_TEXT_PREVIEW_BYTES) {
          filePreviewBody.replaceChildren(filePreviewNotice(`文件较大（${formatFileSize(preview.bytes)}），请下载查看`))
          return
        }
        filePreviewBody.replaceChildren(filePreviewLoading(preview.progress))
        const requestId = preview.requestId
        void loadFilePreviewText(preview).then(() => {
          if (filePreviewState === preview && preview.requestId === requestId) renderFilePreview()
        }, (error) => {
          if (filePreviewState === preview && preview.requestId === requestId) {
            filePreviewBody.replaceChildren(filePreviewNotice(error?.message ?? '文件读取失败'))
          }
        })
        return
      }
      if (fileExtensionOf(preview.name) === 'json') {
        try {
          replaceFilePreviewCode(JSON.stringify(JSON.parse(preview.text), null, 2))
          return
        } catch {}
      }
      replaceFilePreviewCode(preview.text, preview)
      return
    }
    filePreviewToggle.hidden = preview.returnTo === null
    filePreviewBody.replaceChildren(filePreviewNotice(`此格式暂不支持预览，可下载查看（${formatFileSize(preview.bytes)}）`))
  }

  function createFilePreviewState({
    url, name, bytes, kind, officeUrl = '', documentUrl = '', archiveUrl = '',
    attachment = null, line = 0, referencePath = '', downloadName = '', archiveEntry = null, returnTo = null,
  }) {
    filePreviewRequestId += 1
    const preview = {
      requestId: filePreviewRequestId, attachment, url, name, bytes, kind,
      mode: 'preview', text: null, bytesPromise: null, sniffText: false,
      officeUrl, documentUrl, archiveUrl, blobUrl: null, abort: null, error: null, line, referencePath, progress: null,
      documentStarted: false, documentNode: null, documentPages: new Map(), documentQueue: [],
      documentLoading: false, documentObserver: null, documentAbort: null, pageBlobs: [], pageCount: null,
      archiveState: null, archiveAbort: null, archiveScrollTop: 0, archiveNode: null,
      mediaNode: null,
      downloadName, archiveEntry, returnTo,
    }
    if (kind === 'binary' && bytes > 0 && bytes <= 1024 * 1024) {
      preview.kind = 'text'
      preview.sniffText = true
    }
    preview.progress = initialFilePreviewProgress(preview.kind)
    return preview
  }

  function updateFilePreviewChrome(preview) {
    filePreviewName.textContent = preview.line > 0 ? `${preview.name} · L${preview.line}` : preview.name
    let title = preview.name
    if (preview.returnTo) title = `${preview.returnTo.name} / ${preview.name}`
    else if (preview.referencePath) title = preview.line > 0 ? `${preview.referencePath}:${preview.line}` : preview.referencePath
    filePreviewName.title = title
    filePreviewDownload.href = preview.url
    filePreviewDownload.setAttribute('download', preview.downloadName || preview.name)
    if (preview.returnTo) {
      filePreviewToggle.hidden = false
      filePreviewToggle.disabled = false
      filePreviewToggle.textContent = '返回'
    } else {
      filePreviewToggle.hidden = true
      filePreviewToggle.disabled = false
      filePreviewToggle.textContent = '源码'
    }
  }

  function cleanupFilePreviewState(preview) {
    if (!preview) return
    if (preview.abort) preview.abort.abort()
    if (preview.documentAbort) preview.documentAbort.abort()
    if (preview.documentObserver) preview.documentObserver.disconnect()
    if (preview.archiveAbort) preview.archiveAbort.abort()
    if (preview.mediaNode) {
      try { preview.mediaNode.pause() } catch {}
      preview.mediaNode.removeAttribute('src')
      try { preview.mediaNode.load() } catch {}
      preview.mediaNode = null
    }
    if (preview.blobUrl) {
      URL.revokeObjectURL(preview.blobUrl)
      preview.blobUrl = null
    }
    if (Array.isArray(preview.pageBlobs)) {
      for (const pageUrl of preview.pageBlobs) URL.revokeObjectURL(pageUrl)
      preview.pageBlobs.length = 0
    }
  }

  function showFilePreview({ url, name, bytes, kind, officeUrl = '', documentUrl = '', archiveUrl = '', attachment = null, line = 0, referencePath = '' }) {
    if (!url) {
      hint('无法读取文件引用')
      return
    }
    clearTextSelection()
    if (kind === 'image') {
      openImagePreview(url, name)
      return
    }
    if (kind === 'office' && officeUrl === '' && documentUrl === '') {
      hint('无法读取 Office 文件引用')
      return
    }
    if (kind === 'archive' && archiveUrl === '') {
      hint('无法读取压缩包引用')
      return
    }
    if (!filePreview.hidden) closeFilePreview()
    closeImagePreview({ immediate: true })
    const preview = createFilePreviewState({
      url, name, bytes, kind, officeUrl, documentUrl, archiveUrl, attachment, line, referencePath,
    })
    filePreviewState = preview
    updateFilePreviewChrome(preview)
    filePreview.hidden = false
    filePreviewBody.replaceChildren(filePreviewLoading(preview.progress))
    syncPreviewScrollLock()
    filePreview.focus({ preventScroll: true })
    renderFilePreview()
  }

  function goBackFilePreview() {
    const current = filePreviewState
    if (!current?.returnTo) return
    const parent = current.returnTo
    cleanupFilePreviewState(current)
    filePreviewState = parent
    updateFilePreviewChrome(parent)
    renderFilePreview()
  }

  function openFilePreview(attachment) {
    if (!attachment) return
    const url = fileAttachmentUrl(attachment.attachment)
    const name = attachment.name || '文件'
    const kind = filePreviewKind(name)
    showFilePreview({
      url, name, bytes: Number(attachment.bytes) || 0, kind, attachment,
      officeUrl: kind === 'office' ? officeAttachmentUrl(attachment.attachment) : '',
      documentUrl: kind === 'office' || kind === 'pdf' ? documentAttachmentUrl(attachment.attachment) : '',
      archiveUrl: kind === 'archive' ? archiveAttachmentUrl(attachment.attachment) : '',
    })
  }

  async function openFileReference(rawPath, rawLine = 0) {
    const sessionId = state.currentId
    const refPath = typeof rawPath === 'string' ? rawPath.trim() : ''
    if (!sessionId || refPath === '') {
      hint('无法读取文件引用')
      return
    }
    let meta
    try {
      meta = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/reference?path=${encodeURIComponent(refPath)}`)
    } catch (error) {
      if (!error.auth) hint(error?.message ?? '无法读取文件引用')
      return
    }
    if (state.currentId !== sessionId) return
    if (!meta || typeof meta.name !== 'string' || meta.name === '' || !Number.isFinite(Number(meta.bytes))) {
      hint('无法读取文件引用')
      return
    }
    const name = meta.name
    const kind = filePreviewKind(name)
    const query = `path=${encodeURIComponent(refPath)}`
    const base = `/m/api/sessions/${encodeURIComponent(sessionId)}`
    const line = Number.isFinite(Number(rawLine)) && Number(rawLine) > 0 ? Math.floor(Number(rawLine)) : 0
    showFilePreview({
      url: `${base}/reference-file?${query}`,
      name,
      bytes: Number(meta.bytes) || 0,
      kind,
      officeUrl: kind === 'office' ? `${base}/reference-office?${query}` : '',
      documentUrl: kind === 'office' || kind === 'pdf' ? `${base}/reference-document-page?${query}` : '',
      archiveUrl: kind === 'archive' ? `${base}/archive?${query}` : '',
      line,
      referencePath: typeof meta.path === 'string' && meta.path !== '' ? meta.path : refPath,
    })
  }

  function closeFilePreview() {
    if (filePreview.hidden) return
    let closing = filePreviewState
    while (closing) {
      const parent = closing.returnTo
      cleanupFilePreviewState(closing)
      closing = parent
    }
    filePreview.hidden = true
    filePreviewBody.replaceChildren()
    filePreviewState = null
    filePreviewRequestId += 1
    syncPreviewScrollLock()
  }

  function diffNotice(text) {
    return el('div', 'file-preview-notice diff-notice', text)
  }

  function openChangesDiff({ sessionId, seq, files, index = 0 }) {
    if (!sessionId || !Number.isSafeInteger(seq) || !Array.isArray(files) || files.length === 0) return
    const safeIndex = Math.max(0, Math.min(files.length - 1, Number.isInteger(index) ? index : 0))
    if (!files[safeIndex]) return
    if (diffModalState?.abort) diffModalState.abort.abort()
    if (!filePreview.hidden) closeFilePreview()
    if (!imagePreview.hidden) closeImagePreview({ immediate: true })
    diffModalRequestId += 1
    diffModalState = {
      sessionId, seq, files, index: safeIndex, requestId: diffModalRequestId, abort: null, diff: null,
    }
    diffModal.hidden = false
    renderDiffModalHeader(diffModalState)
    diffModalBody.replaceChildren(diffNotice('正在读取改动…'))
    syncPreviewScrollLock()
    diffModal.focus({ preventScroll: true })
    void loadChangesDiff(diffModalState)
  }

  function renderDiffModalHeader(state) {
    const file = state.files[state.index]
    const display = changesResolvedPath(state.sessionId, file) || '文件改动'
    diffModalTitle.textContent = display
    diffModalTitle.title = display
    let meta = ''
    if (state.files.length > 1) meta += `${state.index + 1}/${state.files.length} · `
    const baseName = changesBaseName(file?.path || file?.display)
    if (baseName !== '') meta += `${baseName} · `
    if (file?.binary === true) meta += '二进制'
    else if (file?.oversized === true) meta += '过大'
    else meta += `+${changesCount(file?.added)} -${changesCount(file?.deleted)}`
    diffModalMeta.textContent = meta
    diffModalPrev.hidden = state.files.length <= 1
    diffModalNext.hidden = state.files.length <= 1
    diffModalPrev.disabled = state.index <= 0
    diffModalNext.disabled = state.index >= state.files.length - 1
  }

  async function loadChangesDiff(state) {
    const requestId = state.requestId
    const controller = new AbortController()
    state.abort = controller
    diffModalBody.replaceChildren(diffNotice('正在读取改动…'))
    try {
      const diff = await api(`/m/api/sessions/${encodeURIComponent(state.sessionId)}/changes-diff`
        + `?seq=${encodeURIComponent(state.seq)}&index=${encodeURIComponent(state.index)}`, { signal: controller.signal })
      if (diffModalState !== state || state.requestId !== requestId) return
      state.diff = diff
      renderChangesDiff(state)
    } catch (error) {
      if (controller.signal.aborted || diffModalState !== state || state.requestId !== requestId) return
      diffModalBody.replaceChildren(diffNotice(error?.status === 404 ? '这轮改动的内容已不可用' : (error?.message ?? '无法读取改动')))
    } finally {
      if (state.abort === controller) state.abort = null
    }
  }

  function renderChangesDiff(state) {
    const diff = state.diff
    diffModalBody.scrollTop = 0
    if (!diff || typeof diff.kind !== 'string') {
      diffModalBody.replaceChildren(diffNotice('无法读取改动'))
      return
    }
    if (diff.kind === 'binary') {
      diffModalBody.replaceChildren(diffNotice('二进制文件，无法显示改动'))
      return
    }
    if (diff.kind === 'oversized') {
      diffModalBody.replaceChildren(diffNotice('文件过大，无法显示改动'))
      return
    }
    if (diff.kind !== 'text' || !Array.isArray(diff.hunks)) {
      diffModalBody.replaceChildren(diffNotice('无法读取改动'))
      return
    }
    const view = el('div', 'diff-view')
    const hunks = diff.hunks.filter((hunk) => hunk && typeof hunk === 'object' && Array.isArray(hunk.lines))
    if (diff.before === false) view.append(el('div', 'diff-note', '本轮新建的文件'))
    else if (diff.after === false) view.append(el('div', 'diff-note', '本轮删除的文件'))
    else if (hunks.length === 0) view.append(el('div', 'diff-note', '两侧内容相同'))
    if (diff.coarse === true) view.append(el('div', 'diff-note', '逐行对比超时，按整个文件替换显示'))
    const MAX_LINES = 5000
    let budget = MAX_LINES
    let truncated = false
    for (const hunk of hunks) {
      if (budget <= 0) {
        truncated = true
        break
      }
      const oldStart = Number.isSafeInteger(hunk.oldStart) ? hunk.oldStart : 0
      const oldLines = Number.isSafeInteger(hunk.oldLines) ? hunk.oldLines : 0
      const newStart = Number.isSafeInteger(hunk.newStart) ? hunk.newStart : 0
      const newLines = Number.isSafeInteger(hunk.newLines) ? hunk.newLines : 0
      const section = el('section', 'diff-hunk')
      section.append(el('div', 'diff-hunk-header', `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`))
      let oldNo = oldStart
      let newNo = newStart
      for (const rawLine of hunk.lines) {
        if (budget <= 0) {
          truncated = true
          break
        }
        const line = typeof rawLine === 'string' ? rawLine : ''
        const sign = line[0] === '+' || line[0] === '-' ? line[0] : ' '
        const text = line.length > 0 ? line.slice(1) : ''
        const row = el('div', `diff-line ${sign === '+' ? 'add' : sign === '-' ? 'del' : 'ctx'}`)
        if (sign === '+') {
          row.append(el('span', 'diff-no', ''), el('span', 'diff-no', String(newNo)),
            el('span', 'diff-sign', '+'), el('span', 'diff-text', text))
          newNo += 1
        } else if (sign === '-') {
          row.append(el('span', 'diff-no', String(oldNo)), el('span', 'diff-no', ''),
            el('span', 'diff-sign', '-'), el('span', 'diff-text', text))
          oldNo += 1
        } else {
          row.append(el('span', 'diff-no', String(oldNo)), el('span', 'diff-no', String(newNo)),
            el('span', 'diff-sign', ' '), el('span', 'diff-text', text))
          oldNo += 1
          newNo += 1
        }
        section.append(row)
        budget -= 1
      }
      view.append(section)
    }
    if (truncated) view.append(el('div', 'diff-note', `只显示前 ${MAX_LINES} 行`))
    diffModalBody.replaceChildren(view)
  }

  function stepChangesDiff(delta) {
    const current = diffModalState
    if (!current) return
    const nextIndex = current.index + delta
    if (nextIndex < 0 || nextIndex >= current.files.length) return
    if (current.abort) current.abort.abort()
    diffModalRequestId += 1
    diffModalState = {
      ...current, index: nextIndex, requestId: diffModalRequestId, abort: null, diff: null,
    }
    renderDiffModalHeader(diffModalState)
    diffModalBody.replaceChildren(diffNotice('正在读取改动…'))
    diffModalBody.scrollTop = 0
    void loadChangesDiff(diffModalState)
  }

  function closeChangesDiffModal() {
    if (diffModal.hidden) return
    if (diffModalState?.abort) diffModalState.abort.abort()
    diffModal.hidden = true
    diffModalBody.replaceChildren()
    diffModalState = null
    diffModalRequestId += 1
    syncPreviewScrollLock()
  }

  function splitAssistant(content) {
    let text = ''
    let reasoning = ''
    for (const block of Array.isArray(content) ? content : []) {
      if (block?.type === 'text' && typeof block.text === 'string') text += block.text
      else if (block?.type === 'reasoning' && typeof block.text === 'string') reasoning += block.text
    }
    return { text, reasoning }
  }

  // DSH derives a conversation's terminal failure row from the durable
  // `turn/end` reason. Mirror that derivation here so the Remote conversation
  // shows the same failure message and code as the desktop client.
  function turnFailureNotice(reason) {
    if (!reason || typeof reason !== 'object') return null
    if (reason.kind === 'error') {
      const error = reason.error && typeof reason.error === 'object' ? reason.error : {}
      const code = typeof error.code === 'string' ? error.code : undefined
      const message = typeof error.message === 'string' ? error.message : ''
      if (code === 'ACCOUNT_SIGNED_OUT') return { title: '任务已停止', message: '任务已因退出 DeepSeek 登录而停止。', code }
      if (code === 'INTERRUPTED') return { title: '任务已停止', message: 'DSH 进程在本轮完成前退出（例如被强制结束、崩溃或关闭超时），重新启动后本轮已中止。未完成的工具调用结果未知。', code }
      if (code === 'ACCOUNT_SIGN_IN_REQUIRED') return { title: '本轮运行失败', message: '请先登录 DeepSeek，并确认请求地址支持账号认证。', code }
      if (code === 'QUOTA' || code === 'ACCOUNT_QUOTA') return { title: '本轮运行失败', message: '当前请求的额度已用尽', code }
      if (code === 'AUTH') return { title: '本轮运行失败', message: 'API 密钥无效', code }
      return { title: '本轮运行失败', message, ...(code === undefined ? {} : { code }) }
    }
    if (reason.kind === 'aborted') {
      if (reason.reason?.kind === 'hook' && reason.reason.reason === 'deepseek-account/signed-out') {
        return { title: '任务已停止', message: '任务已因退出 DeepSeek 登录而停止。', code: 'ACCOUNT_SIGNED_OUT' }
      }
      return null
    }
    if (reason.kind === 'interrupted') {
      return { title: '任务已停止', message: 'DSH 进程在本轮完成前退出（例如被强制结束、崩溃或关闭超时），重新启动后本轮已中止。未完成的工具调用结果未知。', code: 'INTERRUPTED' }
    }
    return null
  }

  function applyFrame(frame) {
    if (!frame || typeof frame !== 'object') return
    if (frame.type === 'snapshot') {
      const wasLoading = state.sessionLoading === true
      const wasRunning = state.running === true
      state.items = []
      state.lastSeq = -1
      state.running = false
      state.live = null
      state.historyOldestSeq = null
      state.historyHasOlder = false
      state.historyLoading = false
      state.historyLoadId += 1
      state.sessionLoading = false
      state.loadingLatestReply = false
      state.loadingTail = false
      state.loadingStage = ''
      state.loadingPercent = null
      if (state.currentId && state.pendingReplies.delete(state.currentId)) {
        savePendingReplies()
        renderSessions()
      }
      state.projections = frame.projections?.values ?? null
      let oldestSeq = null
      for (const record of frame.records ?? []) {
        if (record?.event) {
          applyEvent(record.event, true)
          if (typeof record.event.seq === 'number') {
            oldestSeq = oldestSeq === null ? record.event.seq : Math.min(oldestSeq, record.event.seq)
          }
        }
      }
      state.historyOldestSeq = oldestSeq
      state.historyHasOlder = frame.hasMore === true && oldestSeq !== null && oldestSeq > 0
      if (typeof frame.cursor === 'number' && frame.cursor > state.lastSeq) state.lastSeq = frame.cursor
      const title = frame.projections?.values?.title
      const currentSession = state.sessions.find((session) => session.id === state.currentId)
      if (typeof title === 'string' && title !== '' && currentSession?.blank !== true) {
        state.currentTitle = title
        setSessionTitle(title)
      }
      const active = frame.assistantStream?.activeAttempt
      if (active) {
        const live = { attemptId: active.attemptId, text: '', reasoning: '' }
        for (const chunk of active.stream ?? []) accumulateChunk(live, chunk)
        state.live = live
        state.running = true
      }
      if (currentSession?.running === true) state.running = true
      // A reconnect snapshot must not yank a reader who scrolled up back to
      // the bottom; only the initial load or an active follow keeps the tail.
      const stickBottom = wasLoading || state.following
      renderStream(stickBottom, !stickBottom)
      setRunning(state.running)
      if (wasRunning && !state.running && !state.following) {
        state.replyReminder = true
        syncTurnbar()
      }
      renderWaterfall()
      renderStats()
      renderInbox()
      if (!modelSheet.hidden) renderModelSheet()
      syncLoadingIndicator()
      syncControls()
      return
    }
    if (frame.type === 'event') {
      const event = frame.event
      applyEvent(event, false)
      renderStream()
      setRunning(state.running)
      if (event?.type === 'turn/end' && !state.following) {
        state.replyReminder = true
        syncTurnbar()
      }
      if (event?.type === 'turn/start' || event?.type === 'turn/end'
        || event?.type === 'assistant/message' || event?.type === 'tool/result'
        || event?.type === 'step/end') {
        scheduleStatsRefresh(event.type === 'turn/end' ? 350 : 900)
      }
      if (event?.type === 'turn/end') {
        const sessionId = state.currentId
        setTimeout(() => {
          if (state.currentId === sessionId) refreshProjections()
        }, 1800)
      }
      return
    }
    if (frame.type === 'assistant-stream') {
      onAssistantFrame(frame.frame)
    }
  }

  function applyEvent(event, replay, target = state) {
    if (!event || typeof event.type !== 'string') return
    if (typeof event.seq === 'number') {
      if (!replay && event.seq <= target.lastSeq) return
      if (event.seq > target.lastSeq) target.lastSeq = event.seq
    }
    const op = event.surfaceOp
    if (op && typeof op === 'object' && op.op === 'replace' && typeof op.startSeq === 'number' && typeof op.endSeq === 'number') {
      target.items = target.items.filter((item) => !(typeof item.seq === 'number' && item.seq >= op.startSeq && item.seq <= op.endSeq))
    }
    const data = event.data ?? {}
    switch (event.type) {
      case 'agent/inbox/spliced': {
        if (replay || target !== state) break
        const key = data?.target === 'next-step' ? 'next-step' : data?.target === 'next-turn' ? 'next-turn' : null
        if (key === null) break
        const inbox = state.projections?.inbox
        const current = inbox && typeof inbox === 'object' ? inbox : { 'next-turn': [], 'next-step': [] }
        const list = [...(Array.isArray(current[key]) ? current[key] : [])]
        const rawStart = Number(data.start)
        const start = Math.max(0, Math.min(list.length, Number.isFinite(rawStart) ? rawStart : list.length))
        const rawRemoved = Number(data.removedCount)
        const removed = Math.max(0, Number.isFinite(rawRemoved) ? rawRemoved : 0)
        const inserted = Array.isArray(data.inserted) ? data.inserted : []
        list.splice(start, removed, ...inserted)
        state.projections = { ...(state.projections ?? {}), inbox: { ...current, [key]: list } }
        renderInbox()
        break
      }
      case 'session/title': {
        if (typeof data.title === 'string' && data.title !== '') {
          target.currentTitle = data.title
          if (target === state) setSessionTitle(data.title)
        }
        break
      }
      case 'turn/start':
        target.running = true
        break
      case 'turn/end': {
        target.running = false
        target.live = null
        const failure = turnFailureNotice(data?.reason)
        if (failure) {
          target.items.push({
            kind: 'error', seq: event.seq, time: event.time,
            title: failure.title, message: failure.message,
            ...(failure.code === undefined ? {} : { code: failure.code }),
            rev: nextItemRev(),
          })
        }
        break
      }
      case 'user/message': {
        if (data.source?.kind !== 'user') break
        const { text, attachments } = splitUserContent(data.content)
        if (!text && attachments.length === 0) break
        target.items.push({ kind: 'user', seq: event.seq, time: event.time, text, attachments, rev: nextItemRev() })
        break
      }
      case 'assistant/message': {
        const { text, reasoning } = splitAssistant(data.message?.content)
        if (!text && !reasoning) break
        target.items.push({ kind: 'assistant', seq: event.seq, time: event.time, text, reasoning, rev: nextItemRev() })
        target.live = null
        break
      }
      case 'assistant/attempt':
        target.live = null
        break
      case 'tool/call': {
        target.items.push({
          kind: 'tool', seq: event.seq, time: event.time,
          callId: data.callId ?? '', name: data.name ?? 'tool', args: data.arguments ?? '',
          output: '', isError: false, done: false, rev: nextItemRev(),
        })
        break
      }
      case 'tool/result': {
        const callId = data.message?.toolCallId ?? data.callId
        const output = contentText(data.message?.content)
        const isError = data.message?.isError === true
        const tool = [...target.items].reverse().find((item) => item.kind === 'tool' && item.callId === callId)
        if (tool) {
          tool.output = output
          tool.isError = isError
          tool.done = true
          tool.rev = nextItemRev()
        } else if (callId) {
          target.items.push({
            kind: 'tool', seq: event.seq, time: event.time, callId, name: 'tool',
            args: '', output, isError, done: true, rev: nextItemRev(),
          })
        }
        break
      }
      case 'workspace/changes': {
        if (!Number.isSafeInteger(data.turn) || data.turn < 1) break
        target.items.push({
          kind: 'changes', seq: event.seq, time: event.time, turn: data.turn, rev: nextItemRev(),
        })
        break
      }
      default:
        break
    }
  }

  function itemsFromRecords(records) {
    const target = { items: [], running: false, live: null, lastSeq: -1, currentTitle: '' }
    for (const record of records) {
      if (record?.event) applyEvent(record.event, true, target)
    }
    return target.items
  }

  function accumulateChunk(live, chunk) {
    if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') live.text += chunk.text
    else if (chunk?.type === 'reasoning-delta' && typeof chunk.text === 'string') live.reasoning += chunk.text
  }
  function onAssistantFrame(frame) {
    if (!frame || typeof frame.type !== 'string') return
    if (frame.type === 'start') {
      state.live = { attemptId: frame.attemptId, text: '', reasoning: '' }
      state.running = true
      renderStream()
      setRunning(true)
      return
    }
    if (frame.type === 'chunk') {
      if (!state.live || state.live.attemptId !== frame.attemptId) return
      accumulateChunk(state.live, frame.chunk)
      updateLive()
      return
    }
    if (frame.type === 'end') {
      if (state.live?.attemptId === frame.attemptId) {
        state.live = null
        renderStream()
      }
    }
  }
  // One reusable live block keeps the streaming caret and the reasoning
  // disclosure stable: updates only change text, never rebuild this DOM.
  let liveView = null
  function ensureLiveView() {
    if (liveView) return liveView
    const body = el('div', 'msg-body live-content')
    body.id = 'liveBlock'
    const details = el('details', 'reasoning')
    details.open = false
    const summary = el('summary', '', '思考中')
    const reason = el('div', 'reasoning-body')
    reason.id = 'liveReasoning'
    const collapse = el('div', 'collapse-row')
    const view = { body, details, reason, text: null, caret: null, latestReasoning: '', pinnedClosed: true }
    const syncReasoning = () => {
      if (view.reason.textContent !== view.latestReasoning) view.reason.textContent = view.latestReasoning
    }
    summary.addEventListener('click', (event) => {
      // Own the disclosure state while a turn streams. Content updates must
      // not reopen a disclosure the user just collapsed (mobile browsers can
      // otherwise re-open it while the streaming body changes size).
      event.preventDefault()
      const open = !view.details.open
      view.pinnedClosed = !open
      view.details.open = open
      if (open) syncReasoning()
    })
    collapse.append(collapseButton(details, '收起', () => { view.pinnedClosed = true }))
    details.append(summary, reason, collapse)
    const text = el('div', 'msg-text')
    text.id = 'liveText'
    const caret = el('span', 'caret')
    caret.setAttribute('aria-hidden', 'true')
    text.append(caret)
    body.append(details, text)
    view.text = text
    view.caret = caret
    liveView = view
    return liveView
  }
  function updateLiveView(live) {
    const view = ensureLiveView()
    const reasoning = typeof live?.reasoning === 'string' ? live.reasoning : ''
    const value = typeof live?.text === 'string' ? live.text : ''
    view.latestReasoning = reasoning
    if (view.pinnedClosed) {
      // Keep the hidden body untouched while streaming; materialize the full
      // text when the user opens it again. Also repair an unexpected reopen.
      if (view.details.open) view.details.open = false
    } else if (view.reason.textContent !== reasoning) {
      view.reason.textContent = reasoning
    }
    let node = view.text.firstChild
    if (!node || node.nodeType !== Node.TEXT_NODE) {
      node = document.createTextNode('')
      view.text.insertBefore(node, view.caret)
    }
    if (node.nodeValue !== value) node.nodeValue = value
    return view.body
  }
  function updateLive() {
    if (!state.running && !state.live) return
    updateLiveView(state.live)
    maybeScroll()
  }

  // ── scroll handling ────────────────────────────────────────────────
  const JUMP_LATEST_PX = 24
  const TOUCH_RELEASE_GUARD_MS = 120
  function distanceFromBottom() {
    return chat.scrollHeight - chat.scrollTop - chat.clientHeight
  }
  function updateJumpLatest() {
    const show = distanceFromBottom() > JUMP_LATEST_PX
    if (jumpLatestWrap && jumpLatestWrap.hidden === show) jumpLatestWrap.hidden = !show
  }
  function canAutoFollow() {
    if (state.touchActive) return false
    if (state.touchReleaseAt > 0 && performance.now() - state.touchReleaseAt < TOUCH_RELEASE_GUARD_MS) return false
    return state.following
  }
  function scrollToBottom() {
    chat.scrollTop = chat.scrollHeight
    state.lastScrollTop = chat.scrollTop
    state.following = true
    if (state.replyReminder) {
      state.replyReminder = false
      syncTurnbar()
    }
    updateJumpLatest()
  }
  function maybeScroll(force = false) {
    if (force) { scrollToBottom(); return }
    if (canAutoFollow()) scrollToBottom()
    else updateJumpLatest()
  }
  chat.addEventListener('scroll', () => {
    if (textSelection) clearTextSelection()
    const top = chat.scrollTop
    const gap = distanceFromBottom()
    const scrolledUp = top < state.lastScrollTop - 1
    // At the true bottom we resume following; any upward movement from the
    // user (touch, wheel, scrollbar) immediately releases the follow lock,
    // even when the gap is still below the visible jump-button threshold.
    if (gap <= 2) state.following = true
    else if (scrolledUp) state.following = false
    if (gap <= 2 && state.replyReminder) {
      state.replyReminder = false
      syncTurnbar()
    }
    state.lastScrollTop = top
    updateJumpLatest()
  }, { passive: true })
  chat.addEventListener('wheel', (event) => {
    if (event.deltaY < 0) state.following = false
  }, { passive: true })
  chat.addEventListener('touchstart', () => {
    state.touchActive = true
  }, { passive: true })
  const endChatTouch = () => {
    state.touchActive = false
    state.touchReleaseAt = performance.now()
  }
  chat.addEventListener('touchend', endChatTouch, { passive: true })
  chat.addEventListener('touchcancel', endChatTouch, { passive: true })
  if (jumpLatestBtn) {
    jumpLatestBtn.addEventListener('click', () => { scrollToBottom() })
  }

  // The composer dock floats over the conversation; reserve its measured height
  // at the end of the stream so the newest content can scroll clear of it.
  function syncDockInset() {
    if (!bottomDock) return
    const height = Math.ceil(bottomDock.getBoundingClientRect().height)
    if (height > 0) document.documentElement.style.setProperty('--dock-inset', `${height}px`)
  }
  if (bottomDock) {
    syncDockInset()
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => {
        syncDockInset()
        maybeScroll()
      }).observe(bottomDock)
    }
  }

  // The glass app bar floats over the conversation; reserve its measured height
  // at the top of the stream so the first message starts below it.
  function syncHeaderInset() {
    if (!appbar) return
    const height = Math.ceil(appbar.getBoundingClientRect().height)
    if (height > 0) document.documentElement.style.setProperty('--header-inset', `${height}px`)
  }
  if (appbar) {
    syncHeaderInset()
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => {
        syncHeaderInset()
        maybeScroll()
      }).observe(appbar)
    }
  }

  // ── rendering ──────────────────────────────────────────────────────

  function avatarImage() {
    const image = document.createElement('img')
    image.dataset.avatarImage = ''
    image.classList.toggle('is-animated', state.avatarAnimated)
    image.src = avatarUrl()
    image.alt = ''
    image.draggable = false
    image.decoding = 'async'
    return image
  }

  const AVATAR_EMOJI_LIFETIME_MS = 2000
  const AVATAR_EMOJI_SPEED_MIN = 0.7
  const AVATAR_EMOJI_SPEED_MAX = 1.4
  const AVATAR_EMOJI_STEPS = 10
  const AVATAR_EMOJIS = ['✨', '🎉', '⭐', '💫', '🌈', '💖', '😆', '😻', '🌟', '🎈', '🍀', '⚡', '🪄', '🫧', '🐾', '💛']
  const AVATAR_LONG_PRESS_MS = 1000
  const AVATAR_LONG_PRESS_RAMP_MS = 3200
  const AVATAR_LONG_PRESS_EMIT_SLOW_MS = 230
  const AVATAR_LONG_PRESS_EMIT_FAST_MS = 80
  const AVATAR_LONG_PRESS_SHAKE_SPEED_MAX = 2.4
  const AVATAR_LONG_PRESS_BOOST_MIN = 0.9
  const AVATAR_LONG_PRESS_BOOST_MAX = 2.3
  const AVATAR_LONG_PRESS_SLOP_PX = 12
  const avatarShakeState = new WeakMap()
  function vibrateForAvatar() {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
    try { navigator.vibrate([20, 35, 20]) } catch {}
  }
  function throwAvatarEmoji(target, rect, options = {}) {
    const longPress = Number.isFinite(options.heat)
    const heat = longPress ? Math.max(0, Math.min(1, options.heat)) : 0
    const boost = Number.isFinite(options.boost) ? Math.max(0.5, options.boost) : 1
    const arc = Number.isFinite(options.arc) ? Math.max(0, Math.min(1, options.arc)) : 1
    const emoji = document.createElement('span')
    emoji.className = 'avatar-emoji'
    emoji.textContent = AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)]
    emoji.setAttribute('aria-hidden', 'true')
    const baseX = rect.left + rect.width / 2
    const baseY = rect.top + rect.height * 0.36
    const startX = (Math.random() * 2 - 1) * Math.max(4, rect.width * 0.18)
    const startY = (Math.random() * 2 - 1) * Math.max(3, rect.height * 0.1)
    const originX = baseX + startX
    const originY = baseY + startY
    // Click throws stay inside the original upper cone. Long holds widen the
    // cone and add force, so the stream becomes a random upward barrage.
    const spread = 120 + (longPress ? heat * 40 : 0)
    const angle = (-90 - spread / 2 + Math.random() * spread) * Math.PI / 180
    // Random launch speed scales both the horizontal range and the arc height.
    const speed = (AVATAR_EMOJI_SPEED_MIN + Math.random() * (AVATAR_EMOJI_SPEED_MAX - AVATAR_EMOJI_SPEED_MIN)) * boost
    const distance = (88 + Math.random() * 64) * speed
    const targetX = Math.max(18, Math.min(window.innerWidth - 18, originX + Math.cos(angle) * distance * 1.3))
    const dx = targetX - originX
    const liftScale = longPress ? 1 + heat * 0.25 : 1
    const liftCeiling = longPress ? Math.max(26, originY - 16) : Math.max(26, originY - 22)
    const lift = Math.min((58 + Math.random() * 58) * speed * liftScale, liftCeiling)
    const rotation = (Math.random() * 2 - 1) * 240
    const scale = 0.84 + Math.random() * 0.46 + (longPress ? heat * 0.16 : 0)
    const size = 20 + Math.round(Math.random() * 10 + (longPress ? heat * 3 : 0))
    emoji.style.left = `${baseX.toFixed(1)}px`
    emoji.style.top = `${baseY.toFixed(1)}px`
    emoji.style.fontSize = `${size}px`
    document.body.append(emoji)
    let removed = false
    const remove = () => {
      if (removed) return
      removed = true
      emoji.remove()
    }
    if (typeof emoji.animate === 'function') {
      const frames = []
      for (let i = 0; i <= AVATAR_EMOJI_STEPS; i += 1) {
        const t = i / AVATAR_EMOJI_STEPS
        const x = startX + dx * t
        // Click arcs are true parabolas. During a long hold the gravity term
        // fades out and the path becomes an upward/outward ray that never falls.
        const parabola = -4 * lift * t * (1 - t)
        const rising = -lift * t * (1.1 + heat * 0.16)
        const y = startY + arc * parabola + (1 - arc) * rising
        const grow = Math.min(1, t / 0.18)
        const itemScale = 0.35 + (scale - 0.35) * grow - 0.15 * scale * Math.max(0, (t - 0.5) / 0.5)
        const opacity = t === 0 ? 0 : t < 0.08 ? t / 0.08 : t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1
        frames.push({
          offset: t,
          transform: `translate(-50%, -50%) translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${itemScale.toFixed(3)}) rotate(${(rotation * t).toFixed(1)}deg)`,
          opacity: Number(opacity.toFixed(3)),
        })
      }
      const animation = emoji.animate(frames, {
        duration: AVATAR_EMOJI_LIFETIME_MS,
        easing: 'linear',
        fill: 'forwards',
      })
      animation.onfinish = remove
    }
    setTimeout(remove, AVATAR_EMOJI_LIFETIME_MS + 20)
  }
  function avatarShakeKeyframes(width, ratio) {
    const distance = Math.max(2, width * ratio)
    const offset = (factor) => `${(distance * factor).toFixed(2)}px`
    return [
      { transform: 'translateX(0) rotate(0deg)' },
      { transform: `translateX(-${offset(1)}) rotate(-4deg)`, offset: 0.12 },
      { transform: `translateX(${offset(1)}) rotate(4deg)`, offset: 0.24 },
      { transform: `translateX(-${offset(0.8)}) rotate(-3deg)`, offset: 0.36 },
      { transform: `translateX(${offset(0.8)}) rotate(3deg)`, offset: 0.48 },
      { transform: `translateX(-${offset(0.55)}) rotate(-2deg)`, offset: 0.6 },
      { transform: `translateX(${offset(0.55)}) rotate(2deg)`, offset: 0.72 },
      { transform: `translateX(-${offset(0.25)}) rotate(-1deg)`, offset: 0.84 },
      { transform: 'translateX(0) rotate(0deg)' },
    ]
  }
  function avatarLongPressKeyframes(width, ratio) {
    const distance = Math.max(3, width * ratio)
    const offset = `${distance.toFixed(2)}px`
    return [
      { transform: 'translateX(0)' },
      { transform: `translateX(-${offset})`, offset: 0.18 },
      { transform: `translateX(${offset})`, offset: 0.5 },
      { transform: `translateX(-${offset})`, offset: 0.82 },
      { transform: 'translateX(0)' },
    ]
  }
  function cancelAvatarShake(target) {
    const previous = avatarShakeState.get(target)
    if (!previous) return
    if (previous.timer) { clearTimeout(previous.timer); previous.timer = 0 }
    if (previous.emitTimer) { clearTimeout(previous.emitTimer); previous.emitTimer = 0 }
    try { previous.animation?.cancel() } catch {}
    target.classList.remove('is-shaking')
    avatarShakeState.delete(target)
  }
  function stopAvatarLongPress(target) {
    const current = avatarShakeState.get(target)
    if (!current?.longPress) return
    cancelAvatarShake(target)
  }
  function shakeAvatar(target) {
    if (!target) return
    cancelAvatarShake(target)
    vibrateForAvatar()
    const welcome = target.classList.contains('empty-mark')
    const duration = welcome ? 580 : 520
    const rect = target.getBoundingClientRect()
    const width = rect.width || target.offsetWidth || (welcome ? 112 : 24)
    let animation = null
    if (typeof target.animate === 'function') {
      animation = target.animate(avatarShakeKeyframes(width, welcome ? 0.08 : 0.14), {
        duration, easing: 'cubic-bezier(.36, .07, .19, .97)',
      })
    }
    target.classList.add('is-shaking')
    const state = { animation, timer: 0, emitTimer: 0, longPress: false }
    const finish = () => {
      if (state.timer) { clearTimeout(state.timer); state.timer = 0 }
      target.classList.remove('is-shaking')
      if (avatarShakeState.get(target) === state) avatarShakeState.delete(target)
    }
    if (animation) animation.onfinish = finish
    state.timer = setTimeout(finish, duration + 40)
    avatarShakeState.set(target, state)
    throwAvatarEmoji(target, rect)
  }
  function startAvatarLongPress(target) {
    if (!target) return
    cancelAvatarShake(target)
    vibrateForAvatar()
    const welcome = target.classList.contains('empty-mark')
    const duration = welcome ? 560 : 460
    const rect = target.getBoundingClientRect()
    const width = rect.width || target.offsetWidth || (welcome ? 112 : 24)
    let animation = null
    if (typeof target.animate === 'function') {
      animation = target.animate(avatarLongPressKeyframes(width, welcome ? 0.14 : 0.28), {
        duration, easing: 'linear', iterations: Infinity,
      })
    }
    target.classList.add('is-shaking')
    const startedAt = performance.now()
    const state = { animation, timer: 0, emitTimer: 0, longPress: true }
    const emit = () => {
      if (!target.isConnected) {
        stopAvatarLongPress(target)
        return
      }
      const heat = Math.min(1, Math.max(0, (performance.now() - startedAt) / AVATAR_LONG_PRESS_RAMP_MS))
      if (animation) animation.playbackRate = 1 + (AVATAR_LONG_PRESS_SHAKE_SPEED_MAX - 1) * heat
      const boost = AVATAR_LONG_PRESS_BOOST_MIN
        + (AVATAR_LONG_PRESS_BOOST_MAX - AVATAR_LONG_PRESS_BOOST_MIN) * heat
      throwAvatarEmoji(target, target.getBoundingClientRect(), {
        heat, boost, arc: Math.max(0, 1 - heat),
      })
      const delay = Math.round(AVATAR_LONG_PRESS_EMIT_SLOW_MS
        - (AVATAR_LONG_PRESS_EMIT_SLOW_MS - AVATAR_LONG_PRESS_EMIT_FAST_MS) * heat)
      state.emitTimer = setTimeout(emit, delay)
    }
    avatarShakeState.set(target, state)
    emit()
  }
  function bindAvatarInteraction(target) {
    let press = null
    let suppressClick = false
    let suppressClickTimer = 0
    const suppressNextClick = () => {
      suppressClick = true
      if (suppressClickTimer) clearTimeout(suppressClickTimer)
      suppressClickTimer = setTimeout(() => {
        suppressClick = false
        suppressClickTimer = 0
      }, 650)
    }
    const endPress = (pointerId, clickFollows) => {
      if (!press || press.pointerId !== pointerId) return
      const wasLongPress = press.active
      if (press.timer) { clearTimeout(press.timer); press.timer = 0 }
      press = null
      if (!wasLongPress) return
      if (clickFollows) suppressNextClick()
      stopAvatarLongPress(target)
    }
    target.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      if (press) return
      const current = {
        pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, timer: 0, active: false,
      }
      press = current
      current.timer = setTimeout(() => {
        if (press !== current) return
        current.timer = 0
        if (!target.isConnected) { press = null; return }
        current.active = true
        try { target.setPointerCapture(current.pointerId) } catch {}
        startAvatarLongPress(target)
      }, AVATAR_LONG_PRESS_MS)
    })
    target.addEventListener('pointermove', (event) => {
      if (!press || press.pointerId !== event.pointerId || press.active) return
      if (Math.hypot(event.clientX - press.startX, event.clientY - press.startY) > AVATAR_LONG_PRESS_SLOP_PX) {
        if (press.timer) clearTimeout(press.timer)
        press = null
      }
    })
    target.addEventListener('pointerleave', (event) => {
      if (!press || press.active || event.pointerType !== 'mouse') return
      if (press.timer) clearTimeout(press.timer)
      press = null
    })
    target.addEventListener('pointerup', (event) => endPress(event.pointerId, true))
    target.addEventListener('pointercancel', (event) => endPress(event.pointerId, false))
    target.addEventListener('lostpointercapture', (event) => endPress(event.pointerId, false))
    target.addEventListener('click', (event) => {
      if (suppressClick) {
        suppressClick = false
        if (suppressClickTimer) { clearTimeout(suppressClickTimer); suppressClickTimer = 0 }
        event.preventDefault()
        event.stopPropagation()
        return
      }
      shakeAvatar(target)
    })
    target.addEventListener('contextmenu', (event) => event.preventDefault())
  }
  function avatarButton() {
    const avatar = el('button', 'avatar')
    avatar.type = 'button'
    avatar.title = '点我摇一摇'
    avatar.setAttribute('aria-label', '摇一摇头像')
    bindAvatarInteraction(avatar)
    avatar.append(avatarImage())
    return avatar
  }
  function emptyState(title, detail) {
    const wrap = el('div', 'empty')
    const mark = el('button', 'empty-mark')
    mark.type = 'button'
    mark.title = '点我摇一摇'
    mark.setAttribute('aria-label', '摇一摇头像')
    mark.classList.toggle('is-animated', state.avatarAnimated)
    bindAvatarInteraction(mark)
    mark.append(avatarImage())
    wrap.append(mark)
    wrap.append(el('h2', '', title))
    if (detail) wrap.append(el('p', '', detail))
    return wrap
  }
  function loadingStageText() {
    if (state.loadingStage === 'retrying') return '连接中断，正在重试…'
    if (state.loadingStage === 'reading') return state.loadingLatestReply ? '正在读取最新回复…' : '正在读取会话…'
    return '正在连接会话…'
  }
  function loadingPercentValue() {
    return typeof state.loadingPercent === 'number' && Number.isFinite(state.loadingPercent)
      ? Math.max(0, Math.min(100, Math.round(state.loadingPercent)))
      : null
  }
  function updateLoadingLabels() {
    const stageText = loadingStageText()
    for (const node of document.querySelectorAll('[data-load-stage]')) {
      if (node.textContent !== stageText) node.textContent = stageText
    }
    const percent = loadingPercentValue()
    for (const node of document.querySelectorAll('[data-load-percent]')) {
      node.hidden = percent === null
      if (percent !== null) {
        const percentText = `${percent}%`
        if (node.textContent !== percentText) node.textContent = percentText
      }
    }
    for (const node of document.querySelectorAll('.reply-loading')) {
      node.classList.toggle('has-progress', percent !== null)
      if (percent !== null) node.style.setProperty('--load-percent', String(percent))
    }
    if (!loadProgress.hidden) {
      loadProgress.classList.toggle('determinate', percent !== null)
      if (percent !== null) loadProgress.style.setProperty('--load-progress', `${percent}%`)
      else loadProgress.style.removeProperty('--load-progress')
    }
  }
  function setLoadingStage(stage) {
    if (state.loadingStage === stage) return
    state.loadingStage = stage
    updateLoadingLabels()
  }
  function setLoadingPercent(percent) {
    const normalized = typeof percent === 'number' && Number.isFinite(percent)
      ? Math.max(0, Math.min(100, Math.round(percent)))
      : null
    if (state.loadingPercent === normalized) {
      updateLoadingLabels()
      return
    }
    state.loadingPercent = normalized
    updateLoadingLabels()
  }
  function syncLoadingProgressUI() {
    const active = state.sessionLoading === true || state.loadingTail === true
      || state.creatingSession === true || state.historyLoading === true
    if (!active) {
      loadProgress.classList.remove('determinate')
      loadProgress.style.removeProperty('--load-progress')
      return
    }
    updateLoadingLabels()
  }
  function loadingPercentNode(className) {
    const percent = loadingPercentValue()
    const node = el('span', className, percent === null ? '' : `${percent}%`)
    node.dataset.loadPercent = ''
    if (percent === null) node.hidden = true
    return node
  }
  function loadingState() {
    const wrap = el('div', 'empty loading-state')
    const spinner = el('span', 'spinner')
    spinner.setAttribute('aria-hidden', 'true')
    const latest = state.loadingLatestReply === true
    const detail = latest
      ? (state.running ? '正在同步最新进度，请稍候' : `${state.assistantName} 已完成回答，正在同步最新内容`)
      : '正在接收历史记录，请稍候'
    const stage = el('p', 'loading-stage')
    const stageNode = el('span', '', loadingStageText())
    stageNode.dataset.loadStage = ''
    const percentNode = loadingPercentNode('loading-percent')
    stage.append(stageNode, percentNode)
    wrap.append(
      spinner,
      el('h2', '', latest ? '正在加载最新回复' : '正在加载对话…'),
      el('p', '', detail),
      stage,
    )
    return wrap
  }
  function replyLoadingState() {
    const wrap = el('div', 'reply-loading')
    wrap.setAttribute('role', 'status')
    wrap.setAttribute('aria-live', 'polite')
    const percent = loadingPercentValue()
    wrap.classList.toggle('has-progress', percent !== null)
    if (percent !== null) wrap.style.setProperty('--load-percent', String(percent))
    const spinner = el('span', 'spinner sm')
    spinner.setAttribute('aria-hidden', 'true')
    const labelNode = el('span', 'reply-loading-text', loadingStageText())
    labelNode.dataset.loadStage = ''
    const percentNode = loadingPercentNode('reply-loading-percent')
    wrap.append(spinner, labelNode, percentNode)
    return wrap
  }
  function syncLoadingIndicator() {
    const initial = state.sessionLoading === true
    const refreshing = state.loadingTail === true
    const older = state.historyLoading === true
    const creating = state.creatingSession === true
    const active = initial || refreshing || older || creating
    loadProgress.hidden = !active
    if (!active) {
      loadProgress.removeAttribute('aria-valuetext')
      syncLoadingProgressUI()
      return
    }
    const loadingLabel = state.loadingLatestReply ? '正在加载最新回复' : '正在加载对话'
    loadProgress.setAttribute('aria-valuetext', creating
      ? '正在新建对话'
      : initial || refreshing
        ? loadingLabel
        : '正在加载更早记录')
    syncLoadingProgressUI()
  }

  function billedInputTokens(usage) {
    return (Number(usage?.uncachedInputTokens) || 0)
      + (Number(usage?.cacheReadTokens) || 0)
      + (Number(usage?.cacheWriteTokens) || 0)
  }
  function formatCompactTokens(value) {
    const n = Number(value) || 0
    if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '')}B`
    if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, '')}M`
    if (n >= 1e3) return `${(n / 1e3).toFixed(0)}k`
    return String(Math.round(n))
  }
  function formatExactTokens(value) {
    return (Number(value) || 0).toLocaleString('zh-CN')
  }
  function formatTokenSpeed(tps) {
    if (!Number.isFinite(tps) || tps <= 0) return null
    return `${tps >= 100 ? Math.round(tps) : tps.toFixed(1).replace(/\.0$/, '')} tok/s`
  }
  function formatCacheHit(usage) {
    const billed = billedInputTokens(usage)
    if (!billed) return null
    const percent = (Number(usage?.cacheReadTokens) || 0) / billed * 100
    if (percent >= 100) return '100%'
    if (percent >= 99.995) return `${percent.toFixed(2)}%`
    return `${percent.toFixed(1).replace(/\.0$/, '')}%`
  }
  function formatContextPercent(pressure) {
    const window = Number(pressure?.contextWindow) || 0
    if (!window) return null
    const tokens = Number(pressure?.pressureTokens ?? pressure?.projectedTokens) || 0
    return Math.min(100, Math.max(0, tokens / window * 100))
  }
  function formatDuration(ms) {
    const total = Number(ms) || 0
    if (total < 1000) return `${Math.round(total)} ms`
    const seconds = total / 1000
    if (seconds < 60) return `${Math.round(seconds * 10) / 10} s`
    const whole = Math.round(seconds)
    if (whole < 3600) return `${Math.floor(whole / 60)}m ${whole % 60}s`
    return `${Math.floor(whole / 3600)}h ${Math.floor((whole % 3600) / 60)}m`
  }
  function statsSpeed(stats) {
    return stats && Number(stats.decodeMs) > 0
      ? (Number(stats.decodeTokens) || 0) / (Number(stats.decodeMs) / 1000)
      : null
  }
  function statsModelLabel(values) {
    const selection = values?.modelSelection
    const model = selection?.next ?? selection?.lastUsed
    if (!model || typeof model.model !== 'string' || model.model === '') return null
    return `${model.model}${model.reasoningEffort ? ` · ${model.reasoningEffort}` : ''}`
  }
  function statsPermissionLabel(values) {
    const raw = values?.permissions?.currentValue
    if (typeof raw !== 'string' || raw === '') return null
    if (raw === 'danger-full-access') return 'Full access'
    if (raw === 'workspace-write') return 'Workspace write'
    if (raw === 'read-only') return 'Read only'
    return raw
  }

  function appendStatsSection(title, rows) {
    if (!rows.length) return
    const section = el('div', 'stats-section')
    section.append(el('div', 'stats-section-title', title))
    for (const [label, value, className] of rows) if (value !== null && value !== undefined && value !== '') {
      const row = el('div', 'stat-row' + (className ? ` ${className}` : ''))
      row.append(el('span', '', label), el('strong', '', value))
      section.append(row)
    }
    statsDetails.append(section)
  }

  function renderStatsDetails() {
    const values = state.projections ?? {}
    const stats = values.sessionStats
    const usage = values.tokenUsage
    const pressure = values.contextPressure
    statsDetails.replaceChildren()
    const runtimeRows = []
    if (stats || values.modelSelection || values.permissions) {
      runtimeRows.push(['状态', state.running ? '运行中' : '空闲', state.running ? 'running' : ''])
      if (stats) {
        runtimeRows.push(['轮次', `${formatExactTokens(stats.turns)} 轮`])
        runtimeRows.push(['步骤', `${formatExactTokens(stats.steps)} 步`])
        const speed = formatTokenSpeed(statsSpeed(stats))
        if (speed) runtimeRows.push(['输出速度', speed])
        if (Number.isFinite(stats.llmMs) && stats.llmMs > 0) runtimeRows.push(['LLM 用时', formatDuration(stats.llmMs)])
        if (Number.isFinite(stats.toolMs) && stats.toolMs > 0) runtimeRows.push(['工具用时', formatDuration(stats.toolMs)])
        if (Number(stats.ttftSteps) > 0 && Number(stats.ttftMs) > 0) {
          runtimeRows.push(['首 token 延迟', formatDuration(Number(stats.ttftMs) / Number(stats.ttftSteps))])
        }
      }
      const context = formatContextPercent(pressure)
      if (context !== null) {
        const window = Number(pressure?.contextWindow) || 0
        const tokens = Number(pressure?.pressureTokens ?? pressure?.projectedTokens) || 0
        runtimeRows.push(['上下文占用', `${Math.round(context)}% · ${formatCompactTokens(tokens)} / ${formatCompactTokens(window)}`])
      }
      const model = statsModelLabel(values)
      if (model) runtimeRows.push(['模型', model])
      const permission = statsPermissionLabel(values)
      if (permission) runtimeRows.push(['权限', permission])
    }
    appendStatsSection('运行', runtimeRows)

    const tokenRows = []
    if (usage) {
      const billed = billedInputTokens(usage)
      const total = billed + (Number(usage.outputTokens) || 0)
      tokenRows.push(['总 token', formatExactTokens(total)])
      tokenRows.push(['未缓存输入', formatExactTokens(usage.uncachedInputTokens)])
      tokenRows.push(['缓存读取', formatExactTokens(usage.cacheReadTokens)])
      if (Number(usage.cacheWriteTokens) > 0) tokenRows.push(['缓存写入', formatExactTokens(usage.cacheWriteTokens)])
      tokenRows.push(['输出', formatExactTokens(usage.outputTokens)])
      const cacheHit = formatCacheHit(usage)
      if (cacheHit) tokenRows.push(['缓存命中', cacheHit])
    }
    appendStatsSection('Token 使用', tokenRows)
    if (!statsDetails.childElementCount) {
      statsDetails.append(el('p', 'hint', '当前会话还没有运行数据。'))
    }
  }

  function currentGoalInfo() {
    const projection = state.projections?.goal
    if (!projection || typeof projection !== 'object') return { goal: null, phase: null, active: false }
    const goal = projection.goal && typeof projection.goal === 'object'
      ? projection.goal
      : (typeof projection.phase === 'string' ? projection : null)
    const phase = typeof goal?.phase === 'string' ? goal.phase : null
    return { goal, phase, active: phase === 'active' }
  }

  function renderGoalBar() {
    const info = currentGoalInfo()
    const activeGoal = info.phase !== null && info.phase !== 'complete' ? info.goal : null
    const showArmed = state.goalArmed && activeGoal === null
    const key = `${state.currentId ?? ''}|${showArmed ? 1 : 0}|${info.phase ?? ''}|${activeGoal?.objective ?? ''}`
    if (key === goalTrayRenderKey) return
    goalTrayRenderKey = key
    const wasShown = !goalTray.hidden
    if (!showArmed && activeGoal === null) {
      goalTray.hidden = true
      goalTray.replaceChildren()
      return
    }
    const text = showArmed ? '下一条消息将作为持久目标发送' : activeGoal.objective
    const phase = showArmed ? '待发送' : ({ active: '进行中', paused: '已暂停', blocked: '已阻塞' }[info.phase] ?? info.phase)
    const tag = el('span', 'goal-tray-tag', 'Goal')
    const body = el('div', 'goal-tray-text', text)
    body.title = text
    goalTray.replaceChildren(tag, body, el('span', 'goal-tray-phase', phase))
    goalTray.hidden = false
    if (wasShown) {
      playMotion(goalTray, [
        { opacity: .55, transform: 'translateY(3px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 220 })
    }
  }

  function syncModeButtons() {
    const loaded = state.projections !== null
    const plan = state.projections?.plan
    const planOn = Boolean(plan && (plan.pending ? !plan.active : plan.active))
    const goal = currentGoalInfo()
    if (state.goalArmed && goal.phase !== null && goal.phase !== 'complete') state.goalArmed = false
    const goalOn = state.goalArmed || goal.active
    const planSupported = !loaded || Object.hasOwn(state.projections ?? {}, 'plan')
    const goalSupported = !loaded || Object.hasOwn(state.projections ?? {}, 'goal')
    const ready = isOperator() && Boolean(state.currentId) && !state.sessionLoading && !state.loadingTail && !state.sending
      && state.modeBusy === null && !state.creatingSession
    planModeBtn.disabled = !ready || !planSupported
    goalModeBtn.disabled = !ready || !goalSupported
    planModeBtn.setAttribute('aria-checked', String(planOn))
    goalModeBtn.setAttribute('aria-checked', String(goalOn))
    planModeBtn.classList.toggle('busy', state.modeBusy === 'plan')
    goalModeBtn.classList.toggle('busy', state.modeBusy === 'goal')
    const planDesc = !planSupported
      ? '当前环境不可用'
      : state.modeBusy === 'plan'
        ? '处理中…'
        : (planOn ? '已开启 · 点击关闭' : '未开启 · 点击开启')
    let goalDesc = '未开启 · 下一条消息作为目标'
    if (!goalSupported) goalDesc = '当前环境不可用'
    else if (state.modeBusy === 'goal') goalDesc = '处理中…'
    else if (state.goalArmed) goalDesc = '已武装 · 下一条消息将作为目标（点击取消）'
    else if (goal.phase === 'active') goalDesc = '进行中 · 点击暂停'
    else if (goal.phase === 'paused') goalDesc = '已暂停 · 点击恢复'
    else if (goal.phase === 'blocked') goalDesc = '已阻塞 · 点击尝试恢复'
    else if (goal.phase === 'complete') goalDesc = '已完成 · 点击创建新目标'
    planModeBtn.title = `Plan 模式：${planDesc}`
    goalModeBtn.title = `Goal 模式：${goalDesc}`
    planModeBtn.setAttribute('aria-label', `Plan 模式：${planDesc}`)
    goalModeBtn.setAttribute('aria-label', `Goal 模式：${goalDesc}`)
    if (planModeDesc) planModeDesc.textContent = planDesc
    if (goalModeDesc) goalModeDesc.textContent = goalDesc
  }

  function renderStats() {
    const values = state.projections
    const stats = values?.sessionStats
    const usage = values?.tokenUsage
    const pressure = values?.contextPressure
    const has = Boolean(stats || usage || pressure)
    usageMeter.hidden = !has
    const activityParts = []
    const speedText = formatTokenSpeed(statsSpeed(stats))
    if (stats && (Number(stats.turns) > 0 || Number(stats.steps) > 0)) {
      activityParts.push(`${formatExactTokens(stats.turns)} 轮 ${formatExactTokens(stats.steps)} 步`)
    }
    if (speedText) activityParts.push(speedText)
    const usageParts = []
    if (usage) {
      const total = billedInputTokens(usage) + (Number(usage.outputTokens) || 0)
      usageParts.push(`${formatCompactTokens(total)} tok`)
      const cacheHit = formatCacheHit(usage)
      if (cacheHit) usageParts.push(`缓存 ${cacheHit}`)
    }
    const context = formatContextPercent(pressure)
    const contextText = context === null ? '' : `上下文 ${Math.round(context)}%`
    const percent = context === null ? 0 : Math.round(context)
    const circumference = 2 * Math.PI * 15
    if (usageMeterArc) {
      usageMeterArc.style.strokeDasharray = `${circumference}`
      usageMeterArc.style.strokeDashoffset = `${circumference * (1 - Math.min(100, Math.max(0, percent)) / 100)}`
    }
    if (usageMeterValue) usageMeterValue.textContent = context === null ? '—' : `${percent}%`
    usageMeter.classList.toggle('high', percent >= 80 && percent < 95)
    usageMeter.classList.toggle('critical', percent >= 95)
    if (!has) {
      lastMeterPercent = null
    } else {
      const meterChanged = lastMeterPercent !== null && lastMeterPercent !== percent
      lastMeterPercent = percent
      if (meterChanged) {
        playMotion(usageMeter, [
          { transform: 'scale(1)' },
          { transform: 'scale(1.12)' },
          { transform: 'scale(1)' },
        ], { duration: 280, easing: MOTION_SPRING })
      }
    }
    const label = [activityParts.join(' · '), usageParts.join(' · '), contextText].filter(Boolean).join(' · ')
    usageMeter.setAttribute('aria-label', `${label || 'Token 使用情况'}，点击查看详情`)
    usageMeter.title = label
    renderModelChip()
    renderStatsDetails()
    syncModeButtons()
    renderGoalBar()
  }

  function pendingInboxEntries() {
    const inbox = state.projections?.inbox
    if (!inbox || typeof inbox !== 'object') return []
    const entries = []
    if (Array.isArray(inbox['next-step'])) {
      for (const message of inbox['next-step']) entries.push({ target: 'next-step', message })
    }
    if (Array.isArray(inbox['next-turn'])) {
      for (const message of inbox['next-turn']) entries.push({ target: 'next-turn', message })
    }
    return entries
  }

  async function runInboxAction(itemId, action) {
    if (!state.currentId || !isOperator() || state.inboxBusyId) return false
    const sessionId = state.currentId
    state.inboxBusyId = itemId
    renderInbox()
    try {
      await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/queue`, {
        method: 'POST',
        body: JSON.stringify({ itemId, action }),
      })
      if (state.currentId === sessionId) {
        hint(action.kind === 'edit' ? '消息已修改' : action.kind === 'remove' ? '消息已撤回' : '已转为 steer')
        await refreshProjections()
      }
      return true
    } catch (error) {
      if (!error.auth) hint(error.message)
      return false
    } finally {
      if (state.currentId === sessionId) {
        state.inboxBusyId = null
        renderInbox()
      }
    }
  }

  function beginInboxEdit(entry, text) {
    if (!isOperator() || !entry.message?.id) return
    state.inboxEditing = { id: entry.message.id, target: entry.target, text }
    renderInbox()
    const editor = inboxTray.querySelector('.inbox-edit-input')
    if (editor) {
      editor.focus()
      editor.setSelectionRange(editor.value.length, editor.value.length)
    }
  }

  async function saveInboxEdit() {
    const editing = state.inboxEditing
    if (!editing) return
    if (editing.text.trim() === '') {
      hint('消息内容不能为空')
      return
    }
    const saved = await runInboxAction(editing.id, { kind: 'edit', text: editing.text })
    if (saved && state.inboxEditing === editing) {
      state.inboxEditing = null
      renderInbox()
    }
  }

  function renderInbox() {
    const entries = pendingInboxEntries()
    if (state.inboxEditing && !entries.some((entry) => entry.message?.id === state.inboxEditing.id && entry.target === state.inboxEditing.target)) {
      state.inboxEditing = null
    }
    if (state.inboxBusyId && !entries.some((entry) => entry.message?.id === state.inboxBusyId)) {
      state.inboxBusyId = null
    }
    if (entries.length === 0) {
      inboxTray.hidden = true
      inboxTray.replaceChildren()
      animatedInboxKeys.clear()
      return
    }
    inboxTray.hidden = false
    const operator = isOperator()
    const anyBusy = state.inboxBusyId !== null
    const visibleInboxKeys = new Set(entries.map((entry, index) => `${entry.target}:${entry.message?.id ?? `index-${index}`}`))
    for (const key of animatedInboxKeys) if (!visibleInboxKeys.has(key)) animatedInboxKeys.delete(key)
    const nodes = entries.map((entry, index) => {
      const { target, message } = entry
      const messageId = typeof message?.id === 'string' ? message.id : ''
      const editing = state.inboxEditing?.id === messageId && state.inboxEditing?.target === target
      const busy = state.inboxBusyId === messageId
      const inboxKey = `${target}:${messageId || `index-${index}`}`
      const entering = !animatedInboxKeys.has(inboxKey)
      if (entering) animatedInboxKeys.add(inboxKey)
      const item = el('div', 'inbox-item' + (busy ? ' busy' : '') + (entering ? ' inbox-enter' : ''))
      item.append(el('span', 'inbox-tag' + (target === 'next-step' ? ' steer' : ''), target === 'next-step' ? 'steer' : '排队'))
      const body = el('div', 'inbox-body')
      const { text, attachments } = splitUserContent(message?.content)
      if (editing) {
        const editor = document.createElement('textarea')
        editor.className = 'inbox-edit-input'
        editor.rows = 2
        editor.value = state.inboxEditing.text
        editor.setAttribute('aria-label', '修改排队消息')
        editor.addEventListener('input', () => {
          if (state.inboxEditing?.id === messageId && state.inboxEditing?.target === target) state.inboxEditing.text = editor.value
        })
        body.append(editor)
      } else {
        if (text) body.append(el('div', 'inbox-text', text))
        if (attachments.length > 0) {
          const row = el('div', 'inbox-attachments')
          for (const attachment of attachments) {
            if (attachment.kind === 'image') {
              const image = makeImageThumb(attachment, 'inbox-image', false)
              if (image) {
                row.append(image)
                continue
              }
            } else if (attachment.kind === 'file') {
              const image = makeFileImageThumb(attachment, 'inbox-image', false)
              if (image) {
                row.append(image)
                continue
              }
            }
            const kindLabel = attachmentKindLabel(attachment)
            const clickable = attachment.kind === 'file' && attachment.attachment
            const chip = clickable ? el('button', 'inbox-attachment inbox-file') : el('span', 'inbox-attachment')
            if (clickable) {
              chip.type = 'button'
              chip.title = `预览 ${attachment.name}`
              chip.setAttribute('aria-label', `预览文件 ${attachment.name}`)
              chip.addEventListener('click', () => openFilePreview(attachment))
            }
            chip.textContent = `${kindLabel} · ${attachment.name}`
            row.append(chip)
          }
          body.append(row)
        }
        if (!text && attachments.length === 0) body.append(el('div', 'inbox-text', '（空消息）'))
      }
      if (operator && messageId) {
        const actions = el('div', 'inbox-actions')
        if (editing) {
          const save = el('button', 'inbox-action primary')
          save.type = 'button'
          save.dataset.action = 'save'
          save.disabled = anyBusy
          save.title = '保存修改'
          save.setAttribute('aria-label', '保存修改')
          save.innerHTML = INBOX_ICONS.save
          save.addEventListener('click', () => { void saveInboxEdit() })
          const cancel = el('button', 'inbox-action')
          cancel.type = 'button'
          cancel.dataset.action = 'cancel'
          cancel.disabled = anyBusy
          cancel.title = '取消修改'
          cancel.setAttribute('aria-label', '取消修改')
          cancel.innerHTML = INBOX_ICONS.cancel
          cancel.addEventListener('click', () => {
            state.inboxEditing = null
            renderInbox()
          })
          actions.append(save, cancel)
        } else {
          const editable = attachments.length === 0 && text !== ''
          const edit = el('button', 'inbox-action')
          edit.type = 'button'
          edit.dataset.action = 'edit'
          edit.disabled = anyBusy || !editable
          edit.title = attachments.length > 0 ? '包含附件的消息不能修改' : (text === '' ? '空消息不能修改' : '修改消息')
          edit.setAttribute('aria-label', edit.title)
          edit.innerHTML = INBOX_ICONS.edit
          edit.addEventListener('click', () => beginInboxEdit(entry, text))
          const remove = el('button', 'inbox-action danger')
          remove.type = 'button'
          remove.dataset.action = 'remove'
          remove.disabled = anyBusy
          remove.title = '撤回这条排队消息'
          remove.setAttribute('aria-label', '撤回排队消息')
          remove.innerHTML = INBOX_ICONS.remove
          remove.addEventListener('click', () => { void runInboxAction(messageId, { kind: 'remove' }) })
          actions.append(edit, remove)
          if (target === 'next-turn') {
            const steer = el('button', 'inbox-action steer')
            steer.type = 'button'
            steer.dataset.action = 'steer'
            steer.disabled = anyBusy || !state.running
            steer.title = state.running ? '立即转为 steer' : '当前没有运行中的回复，无法 steer'
            steer.setAttribute('aria-label', state.running ? '转为 steer' : '当前无法 steer')
            steer.innerHTML = INBOX_ICONS.steer
            steer.addEventListener('click', () => { void runInboxAction(messageId, { kind: 'steer' }) })
            actions.append(steer)
          }
        }
        body.append(actions)
      }
      item.append(body)
      return item
    })
    inboxTray.replaceChildren(...nodes)
  }

  async function refreshProjections() {
    const sessionId = state.currentId
    if (!sessionId) return
    try {
      const data = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/stats`)
      if (state.currentId !== sessionId) return
      if (data?.values && typeof data.values === 'object') {
        state.projections = { ...(state.projections ?? {}), ...data.values }
        renderStats()
        renderInbox()
      }
    } catch (error) {
      if (!error.auth) console.warn('stats refresh failed', error)
    }
  }
  function scheduleStatsRefresh(delay = 800) {
    clearTimeout(state.statsTimer)
    state.statsTimer = setTimeout(() => {
      state.statsTimer = 0
      refreshProjections()
    }, delay)
  }

  function divider(label) {
    const div = el('div', 'day-divider')
    div.append(el('span', '', label))
    return div
  }

  function processLabel(reasoningCount, toolCount) {
    if (reasoningCount && toolCount) return `思考链与调用回执 · ${reasoningCount} 次思考 · ${toolCount} 次工具调用`
    if (reasoningCount) return `思考链 · ${reasoningCount} 次思考`
    if (toolCount) return `调用回执 · ${toolCount} 次工具调用`
    return '过程内容'
  }

  function collapseButton(details, label = '收起', onCollapse = null) {
    const button = el('button', 'collapse-btn', label)
    button.type = 'button'
    button.setAttribute('aria-label', label)
    button.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      details.open = false
      if (typeof onCollapse === 'function') onCollapse()
      const summary = details.querySelector('summary')
      if (summary) summary.scrollIntoView({ block: 'nearest' })
    })
    return button
  }

  function toolArgsDetailText(rawArgs) {
    if (rawArgs === undefined || rawArgs === null || rawArgs === '') return ''
    if (typeof rawArgs === 'string') {
      const text = rawArgs.trim()
      if (text === '') return ''
      try { return JSON.stringify(JSON.parse(text), null, 2) } catch { return rawArgs }
    }
    if (typeof rawArgs === 'object') {
      try { return JSON.stringify(rawArgs, null, 2) } catch { return String(rawArgs) }
    }
    return String(rawArgs)
  }
  function clampReceiptText(text, limit = 6000) {
    const value = String(text ?? '')
    return value.length > limit ? `${value.slice(0, limit)}\n…` : value
  }
  function renderToolReceipt(item) {
    const details = el('details', 'process-receipt')
    details.open = false
    const summary = el('summary', 'receipt-row')
    const stateClass = !item.done ? ' running' : item.isError ? ' error' : ''
    const dot = el('span', 'receipt-dot' + stateClass)
    dot.setAttribute('aria-hidden', 'true')
    summary.append(dot, el('span', 'receipt-name', item.name || 'tool'))
    const summaryText = summarizeArgs(item.name, item.args)
    if (summaryText) summary.append(el('span', 'receipt-summary', summaryText))
    summary.append(el('span', 'receipt-state' + stateClass, !item.done ? '运行中' : item.isError ? '失败' : '完成'))
    details.append(summary)

    const body = el('div', 'receipt-body')
    const argsText = toolArgsDetailText(item.args)
    if (argsText) {
      const argsBlock = el('div', 'receipt-detail')
      argsBlock.append(el('div', 'receipt-detail-label', '参数'))
      const argsPre = el('pre', 'receipt-pre')
      argsPre.textContent = clampReceiptText(argsText)
      argsBlock.append(argsPre)
      body.append(argsBlock)
    }
    const outBlock = el('div', 'receipt-detail')
    outBlock.append(el('div', 'receipt-detail-label', item.isError ? '错误输出' : '输出'))
    const outPre = el('pre', 'receipt-pre' + (item.isError ? ' tool-err' : ''))
    const output = String(item.output ?? '')
    outPre.textContent = output
      ? clampReceiptText(output)
      : (item.done ? '（无输出）' : '运行中…')
    outBlock.append(outPre)
    body.append(outBlock)
    details.append(body)
    return details
  }

  const CHANGES_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m10 13-2 2 2 2M14 13l2 2-2 2"/></svg>'
  const CHANGES_CHEVRON_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
  const CHANGES_CHEVRON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>'

  function changesBaseName(value) {
    const parts = String(value ?? '').split(/[\\/]/).filter(Boolean)
    return parts.length ? parts[parts.length - 1] : String(value ?? '')
  }
  function changesResolvedPath(sessionId, file) {
    const rawPath = typeof file?.path === 'string' ? file.path : ''
    if (/^(?:[A-Za-z]:[\\/]|[\\/])/u.test(rawPath)) return rawPath
    const cwd = state.sessions.find((session) => session.id === sessionId)?.cwd
    if (rawPath !== '' && typeof cwd === 'string' && cwd !== '') {
      const separator = cwd.includes('\\') && !cwd.includes('/') ? '\\' : '/'
      const prefix = cwd.replace(/[\\/]+$/u, '')
      const rest = rawPath.replace(/^[\\/]+/u, '').replace(/[\\/]/gu, separator)
      return `${prefix}${separator}${rest}`
    }
    return file?.display || rawPath
  }
  function changesCount(value) {
    const number = Number(value)
    return Number.isFinite(number) ? Math.max(0, Math.trunc(number)).toLocaleString('en-US') : '0'
  }
  function appendChangesCounts(parent, file, fallback = null) {
    if (file?.binary === true) {
      parent.append(el('span', 'changes-badge', '二进制'))
      return
    }
    if (file?.oversized === true) {
      parent.append(el('span', 'changes-badge', '过大'))
      return
    }
    const added = Number.isFinite(Number(file?.added)) ? file.added : fallback?.added
    const deleted = Number.isFinite(Number(file?.deleted)) ? file.deleted : fallback?.deleted
    parent.append(
      el('span', 'changes-added', `+${changesCount(added)}`),
      el('span', 'changes-deleted', `-${changesCount(deleted)}`),
    )
  }
  function refreshChangesItems(sessionId, seq) {
    if (state.currentId !== sessionId) return
    let changed = false
    for (const item of state.items) {
      if (item.kind === 'changes' && item.seq === seq) {
        item.rev = nextItemRev()
        changed = true
      }
    }
    if (changed) renderStream()
  }
  function ensureChangesSummary(sessionId, seq) {
    const key = `${sessionId}:${seq}`
    const cached = changesSummaryCache.get(key)
    if (cached) return cached
    const entry = { status: 'loading', data: null }
    changesSummaryCache.set(key, entry)
    const RETRY_DELAYS = [120, 240, 480, 800, 1200, 1600, 2000]
    const load = (attempt) => {
      api(`/m/api/sessions/${encodeURIComponent(sessionId)}/changes-summary?seq=${encodeURIComponent(seq)}`).then((data) => {
        if (!data || !Array.isArray(data.files) || data.files.length === 0) {
          entry.status = 'missing'
          refreshChangesItems(sessionId, seq)
          return
        }
        entry.status = 'ready'
        entry.data = data
        refreshChangesItems(sessionId, seq)
      }, (error) => {
        // The Host appends workspace/changes before it finishes recording the
        // summary, so a 404 right after the event can resolve a moment later.
        if (error?.status === 404 && attempt < RETRY_DELAYS.length) {
          setTimeout(() => {
            if (changesSummaryCache.get(key) === entry) load(attempt + 1)
          }, RETRY_DELAYS[attempt])
          return
        }
        entry.status = error?.status === 404 || error?.status === 501 ? 'missing' : 'error'
        refreshChangesItems(sessionId, seq)
      })
    }
    load(0)
    return entry
  }
  function populateChangesCard(card, sessionId, seq, summary) {
    const files = summary.files.filter((file) => file && typeof file.path === 'string' && typeof file.display === 'string')
    const total = Number.isSafeInteger(summary.total) ? Math.max(0, summary.total) : files.length
    const singleFile = total === 1 ? files[0] : undefined
    card.replaceChildren()
    if (singleFile) card.dataset.single = 'true'
    else delete card.dataset.single
    const header = el('button', 'changes-head')
    header.type = 'button'
    header.setAttribute('aria-label', singleFile
      ? `查看 ${singleFile.display || singleFile.path} 的改动`
      : '查看本轮改动')
    const tile = el('span', 'changes-tile')
    tile.innerHTML = CHANGES_ICON_SVG
    const headText = el('span', 'changes-head-text')
    headText.append(el('span', 'changes-title', singleFile
      ? `已编辑 ${changesBaseName(singleFile.path || singleFile.display)}`
      : `已编辑 ${changesCount(total)} 个文件`))
    const headCounts = el('span', 'changes-counts')
    appendChangesCounts(headCounts, singleFile, summary)
    headText.append(headCounts)
    header.append(tile, headText)
    header.addEventListener('click', () => {
      openChangesDiff({ sessionId, seq, files, index: 0 })
    })
    card.append(header)
    if (singleFile) return

    const key = `${sessionId}:${seq}`
    const foldable = files.length > 4
    const listWrap = el('div', 'changes-list-wrap')
    let toggle = null
    const renderRows = () => {
      const expanded = expandedChangesCards.has(key)
      const rows = foldable && !expanded ? files.slice(0, 4) : files
      const list = el('ul', 'changes-list')
      rows.forEach((file, fileIndex) => {
        const item = el('li')
        const row = el('button', 'changes-row')
        row.type = 'button'
        row.setAttribute('aria-label', `查看 ${file.display || file.path} 的改动`)
        row.append(el('span', 'changes-path', file.display || file.path))
        const counts = el('span', 'changes-row-counts')
        appendChangesCounts(counts, file)
        row.append(counts)
        row.addEventListener('click', () => {
          openChangesDiff({ sessionId, seq, files, index: fileIndex })
        })
        item.append(row)
        list.append(item)
      })
      listWrap.replaceChildren(list)
      if (toggle) {
        toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false')
        toggle.innerHTML = `<span>${expanded ? '收起' : `全部 ${files.length} 个文件`}</span>`
          + (expanded ? CHANGES_CHEVRON_UP : CHANGES_CHEVRON_DOWN)
      }
    }
    card.append(listWrap)
    if (foldable) {
      toggle = el('button', 'changes-toggle')
      toggle.type = 'button'
      toggle.addEventListener('click', () => {
        if (expandedChangesCards.has(key)) expandedChangesCards.delete(key)
        else expandedChangesCards.add(key)
        renderRows()
      })
      card.append(toggle)
    }
    renderRows()
  }
  function renderChangesCard(sessionId, item) {
    if (!sessionId || !Number.isSafeInteger(item?.seq)) return null
    const entry = ensureChangesSummary(sessionId, item.seq)
    if (entry.status !== 'ready' || !entry.data) return null
    const summary = entry.data
    if (!Array.isArray(summary.files) || summary.files.length === 0) return null
    const card = el('div', 'changes-card')
    card.dataset.changesCard = ''
    populateChangesCard(card, sessionId, item.seq, summary)
    if (card.childElementCount === 0) return null
    return card
  }

  function renderAssistantGroup(group, options = {}) {
    const items = group?.items ?? []
    const live = options.live ?? null
    const running = options.running === true
    const hasLive = Boolean(live && (live.text || live.reasoning))
    const showLive = running || hasLive
    if (!items.length && !running && !hasLive) return null
    const assistants = items.filter((item) => item.kind === 'assistant')
    const finalAssistant = [...assistants].reverse().find((item) => typeof item.text === 'string' && item.text.trim() !== '')
    const reasoningTexts = []
    const intermediateTexts = []
    const tools = []
    let changesItem = null
    for (const item of items) {
      if (item.kind === 'assistant') {
        if (item.reasoning && item.reasoning.trim() !== '') reasoningTexts.push(item.reasoning)
        if (item !== finalAssistant && item.text && item.text.trim() !== '') intermediateTexts.push(item.text)
      } else if (item.kind === 'tool') {
        tools.push(item)
      } else if (item.kind === 'changes') {
        changesItem = item
      }
    }
    const hasProcess = reasoningTexts.length > 0 || intermediateTexts.length > 0 || tools.length > 0
    if (!hasProcess && !finalAssistant && !running && !hasLive && !changesItem) return null
    const wrap = el('div', 'msg assistant turn-group')
    const showHeader = Boolean(finalAssistant || running || hasLive)
    if (showHeader) {
      const who = el('div', 'who')
      const avatar = avatarButton()
      who.append(avatar, el('span', 'who-name', state.assistantName))
      if (running) who.append(el('span', 'who-time', '生成中'))
      else if (finalAssistant?.time) who.append(el('span', 'who-time', clockTime(finalAssistant.time)))
      wrap.append(who)
    }
    if (finalAssistant) {
      const answer = el('div', 'turn-answer')
      const body = el('div', 'msg-body')
      const md = el('div', 'md')
      md.innerHTML = mdToHtml(finalAssistant.text)
      body.append(md)
      answer.append(body)
      wrap.append(answer)
    }
    if (showLive) wrap.append(updateLiveView(live))
    const changesCard = changesItem ? renderChangesCard(state.currentId, changesItem) : null
    if (changesCard) wrap.append(changesCard)
    if (hasProcess) {
      const details = el('details', 'turn-process')
      const summary = el('summary')
      summary.append(el('span', 'process-summary-text', processLabel(reasoningTexts.length, tools.length)))
      details.append(summary)
      const body = el('div', 'turn-process-body')
      const collapseTop = el('div', 'collapse-row top')
      collapseTop.append(collapseButton(details))
      body.append(collapseTop)
      if (reasoningTexts.length) {
        const section = el('section', 'process-section')
        section.append(el('div', 'process-section-title', '思考链'))
        const think = el('div', 'process-thinking')
        for (const reasoning of reasoningTexts) think.append(el('div', 'process-thinking-text', reasoning))
        section.append(think)
        body.append(section)
      }
      if (intermediateTexts.length) {
        const section = el('section', 'process-section')
        section.append(el('div', 'process-section-title', '过程回复'))
        for (const intermediate of intermediateTexts) {
          const md = el('div', 'md process-intermediate')
          md.innerHTML = mdToHtml(intermediate)
          section.append(md)
        }
        body.append(section)
      }
      if (tools.length) {
        const section = el('section', 'process-section')
        section.append(el('div', 'process-section-title', '调用回执'))
        const list = el('div', 'process-receipts')
        for (const tool of tools) list.append(renderToolReceipt(tool))
        section.append(list)
        body.append(section)
      }
      const collapseBottom = el('div', 'collapse-row')
      collapseBottom.append(collapseButton(details))
      body.append(collapseBottom)
      details.append(body)
      wrap.append(details)
    }
    return wrap
  }

  function mergeHistoryItems(older, current) {
    if (!older.length) return current
    const olderKeys = new Set(older.map((item) => `${item.kind}:${item.seq}`))
    const merged = older.concat(current.filter((item) => !olderKeys.has(`${item.kind}:${item.seq}`)))
    merged.sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0))
    return merged
  }

  let streamCache = new Map()
  function resetStreamRenderCache() {
    streamCache = new Map()
    seenStreamKeys.clear()
    stream.replaceChildren()
  }

  /* Reuse previously rendered top-level nodes keyed by their unit key so that
     unchanged messages, images and the live block are never rebuilt or reloaded. */
  function collectOpenDetails(root) {
    const states = []
    if (!root) return states
    for (const node of root.querySelectorAll('details')) {
      if (liveView && liveView.body.contains(node)) continue
      states.push(node.open === true)
    }
    return states
  }
  function applyOpenDetails(root, states) {
    if (!root || states.length === 0) return
    const nodes = [...root.querySelectorAll('details')].filter((node) => !(liveView && liveView.body.contains(node)))
    if (nodes.length !== states.length) return
    for (let i = 0; i < nodes.length; i++) {
      if (states[i]) nodes[i].open = true
    }
  }

  function reconcileStream(units) {
    const nextCache = new Map()
    const keep = new Set()
    let ref = stream.firstChild
    let entering = 0
    for (const unit of units) {
      let entry = streamCache.get(unit.key)
      let node
      if (!entry || entry.rev !== unit.rev) {
        const openStates = entry ? collectOpenDetails(entry.node) : null
        const oldNode = entry?.node ?? null
        node = unit.build()
        if (!node) {
          if (oldNode) {
            if (oldNode === ref) ref = ref.nextSibling
            oldNode.remove()
          }
          continue
        }
        if (openStates) applyOpenDetails(node, openStates)
        entry = { rev: unit.rev, node }
        node.dataset.streamKey = unit.key
        if (!seenStreamKeys.has(unit.key)) {
          seenStreamKeys.add(unit.key)
          node.classList.add('stream-enter')
          node.style.setProperty('--enter-i', String(Math.min(entering, 6)))
          entering += 1
          const clearEnter = (event) => {
            if (event.target !== node || event.animationName !== 'stream-enter') return
            node.removeEventListener('animationend', clearEnter)
            node.classList.remove('stream-enter')
            node.style.removeProperty('--enter-i')
          }
          node.addEventListener('animationend', clearEnter)
        }
        // Drop the superseded node before placing the replacement. Otherwise the
        // stale node remains the insertion reference and following nodes that are
        // already in the right DOM position get moved/re-inserted, replaying their
        // entrance animation on every streaming update.
        if (oldNode) {
          if (oldNode === ref) ref = ref.nextSibling
          oldNode.remove()
        }
      } else {
        node = entry.node
      }
      nextCache.set(unit.key, entry)
      keep.add(node)
      if (node === ref) ref = ref.nextSibling
      else stream.insertBefore(node, ref)
    }
    while (ref) {
      const next = ref.nextSibling
      if (!keep.has(ref)) stream.removeChild(ref)
      ref = next
    }
    streamCache = nextCache
  }

  function renderTurnError(item) {
    const wrap = el('div', 'turn-error-row')
    wrap.setAttribute('role', 'status')
    wrap.dataset.turnError = ''
    wrap.append(el('span', 'turn-error-dot'))
    const copy = el('div', 'turn-error-copy')
    copy.append(el('span', 'turn-error-title', item.title || '本轮运行失败'))
    if (item.message) copy.append(el('span', 'turn-error-message', item.message))
    wrap.append(copy)
    if (item.code) wrap.append(el('code', 'turn-error-code', item.code))
    return wrap
  }

  function renderStream(forceScroll = false, preserveScroll = false) {
    const previousHeight = chat.scrollHeight
    const previousTop = chat.scrollTop
    const stick = !preserveScroll && (forceScroll || canAutoFollow())
    if (!state.currentId) {
      resetStreamRenderCache()
      stream.append(emptyState('DshLink', '从左上角选择一个会话，或新建会话开始。'))
      updateJumpLatest()
      return
    }
    if (state.sessionLoading) {
      resetStreamRenderCache()
      stream.append(loadingState())
      updateJumpLatest()
      return
    }
    if (state.items.length === 0 && !state.live && !state.running) {
      resetStreamRenderCache()
      stream.append(emptyState('开始对话', '在下方输入消息，回复会从这台 DSH 实时同步过来。'))
      if (stick) scrollToBottom()
      else updateJumpLatest()
      return
    }

    const units = []
    let lastDay = ''
    let dayCount = 0
    let group = null
    const ensureDay = (item) => {
      const day = dayLabel(item.time)
      if (day && day !== lastDay) {
        lastDay = day
        const index = dayCount
        dayCount += 1
        units.push({
          key: `day:${index}:${day}`,
          rev: `day:${day}`,
          build: () => divider(day),
        })
      }
    }
    const flushGroup = (isLast = false) => {
      if (!group) return
      const items = group.items
      const first = items[0]
      const key = first ? `group:${first.kind}:${first.seq}` : 'group:pending'
      const rev = `${items.map((item) => item.rev ?? item.seq ?? '').join('.')}`
        + `|run${state.running ? 1 : 0}|live${state.live ? 1 : 0}|last${isLast ? 1 : 0}|tail${state.loadingTail ? 1 : 0}`
      const snapshot = { items: items.slice() }
      units.push({
        key,
        rev,
        build: () => renderAssistantGroup(snapshot, isLast ? {
          live: state.loadingTail ? null : state.live,
          running: state.loadingTail ? false : state.running,
        } : {}),
      })
      group = null
    }
    for (const item of state.items) {
      if (item.kind === 'user') {
        flushGroup(false)
        ensureDay(item)
        units.push({
          key: `user:${item.seq}`,
          rev: `user:${item.rev ?? item.seq ?? ''}`,
          build: () => renderItem(item),
        })
        group = { items: [] }
      } else if (item.kind === 'error') {
        flushGroup(false)
        ensureDay(item)
        units.push({
          key: `error:${item.seq}`,
          rev: `error:${item.rev ?? item.seq ?? ''}`,
          build: () => renderTurnError(item),
        })
        group = null
      } else {
        if (!group) {
          ensureDay(item)
          group = { items: [] }
        }
        group.items.push(item)
      }
    }
    if (group) {
      flushGroup(true)
    } else if ((state.running || state.live) && !state.loadingTail) {
      group = { items: [] }
      flushGroup(true)
    }
    if (state.loadingTail) {
      units.push({
        key: 'loading:reply',
        rev: `loading:${state.loadingLatestReply ? 1 : 0}:${state.running ? 1 : 0}`,
        build: () => replyLoadingState(),
      })
    }

    reconcileStream(units)
    if ((state.running || state.live) && !state.loadingTail) updateLiveView(state.live)

    if (preserveScroll) {
      chat.scrollTop = Math.max(0, previousTop + (chat.scrollHeight - previousHeight))
      state.lastScrollTop = chat.scrollTop
      state.following = distanceFromBottom() <= 2
      updateJumpLatest()
    } else if (stick) {
      scrollToBottom()
    } else {
      updateJumpLatest()
    }
  }

  function renderItem(item) {
    if (item.kind === 'user') {
      const wrap = el('div', 'msg user')
      if (Array.isArray(item.attachments) && item.attachments.length > 0) {
        const images = el('div', 'msg-images')
        const files = el('div', 'msg-attachments')
        for (const attachment of item.attachments) {
          if (attachment.kind === 'image') {
            const image = makeImageThumb(attachment, 'sent-image', true)
            if (image) {
              images.append(image)
              continue
            }
          } else if (attachment.kind === 'file') {
            const image = makeFileImageThumb(attachment, 'sent-image', true)
            if (image) {
              images.append(image)
              continue
            }
          }
          const kindLabel = attachmentKindLabel(attachment)
          const clickable = attachment.kind === 'file' && attachment.attachment
          const chip = clickable ? el('button', 'sent-attachment sent-file') : el('span', 'sent-attachment')
          if (clickable) {
            chip.type = 'button'
            chip.title = `预览 ${attachment.name}`
            chip.setAttribute('aria-label', `预览文件 ${attachment.name}`)
            chip.addEventListener('click', () => openFilePreview(attachment))
          }
          chip.append(el('span', 'sent-attachment-kind', kindLabel))
          chip.append(el('span', 'sent-attachment-name', attachment.name))
          files.append(chip)
        }
        if (images.childElementCount > 0) wrap.append(images)
        if (files.childElementCount > 0) wrap.append(files)
      }
      if (item.text) wrap.append(el('div', 'bubble', item.text))
      if (item.time) wrap.append(el('div', 'msg-time', clockTime(item.time)))
      return wrap
    }
    if (item.kind === 'assistant') {
      const wrap = el('div', 'msg assistant')
      const who = el('div', 'who')
      const avatar = avatarButton()
      who.append(avatar, el('span', 'who-name', state.assistantName))
      if (item.time) who.append(el('span', 'who-time', clockTime(item.time)))
      const body = el('div', 'msg-body')
      if (item.reasoning) {
        const details = el('details', 'reasoning')
        const collapse = el('div', 'collapse-row')
        collapse.append(collapseButton(details))
        details.append(el('summary', '', '已思考'), el('div', 'reasoning-body', item.reasoning), collapse)
        body.append(details)
      }
      if (item.text) {
        const md = el('div', 'md')
        md.innerHTML = mdToHtml(item.text)
        body.append(md)
      }
      wrap.append(who, body)
      return wrap
    }
    if (item.kind === 'tool') {
      const details = el('details', 'tool')
      details.open = false
      const summary = el('summary')
      const ico = el('span', 'tool-ico', '>_')
      const name = el('span', 'tool-name', item.name)
      const sum = el('span', 'tool-sum', summarizeArgs(item.name, item.args))
      const stat = el('span', 'tool-stat')
      if (!item.done) {
        const spin = el('span', 'spinner sm')
        spin.setAttribute('aria-hidden', 'true')
        stat.append(spin)
      } else if (item.isError) stat.append(el('span', 'tool-err', '失败'))
      else stat.append(el('span', 'tool-ok', '完成'))
      summary.append(ico, name, sum, stat)
      const body = el('div', 'tool-body')
      const argsText = toolArgsDetailText(item.args)
      if (argsText) {
        body.append(el('div', 'receipt-detail-label', '参数'))
        const argsPre = el('pre', 'receipt-pre')
        argsPre.textContent = clampReceiptText(argsText)
        body.append(argsPre)
      }
      body.append(el('div', 'receipt-detail-label', item.isError ? '错误输出' : '输出'))
      const pre = el('pre')
      const output = item.output.length > 6000 ? item.output.slice(0, 6000) + '\n…' : item.output
      pre.textContent = output || (item.done ? '（无输出）' : '运行中…')
      if (item.isError) pre.classList.add('tool-err')
      body.append(pre)
      const collapse = el('div', 'collapse-row')
      collapse.append(collapseButton(details))
      body.append(collapse)
      details.append(summary, body)
      return details
    }
    return null
  }

  async function loadOlderHistory() {
    if (!state.currentId || state.historyLoading || !state.historyHasOlder) return
    const beforeSeq = state.historyOldestSeq
    if (!Number.isSafeInteger(beforeSeq) || beforeSeq <= 0) return
    const sessionId = state.currentId
    const loadId = state.historyLoadId + 1
    state.historyLoadId = loadId
    state.historyLoading = true
    syncLoadingIndicator()
    try {
      const page = await api(`/m/api/sessions/${encodeURIComponent(sessionId)}/history?beforeSeq=${beforeSeq}`)
      if (state.currentId !== sessionId || state.historyLoadId !== loadId) return
      const records = Array.isArray(page?.records) ? page.records : []
      let pageOldest = null
      for (const record of records) {
        const seq = record?.event?.seq
        if (typeof seq === 'number') pageOldest = pageOldest === null ? seq : Math.min(pageOldest, seq)
      }
      const olderItems = itemsFromRecords(records)
      if (olderItems.length) state.items = mergeHistoryItems(olderItems, state.items)
      if (pageOldest !== null) {
        state.historyOldestSeq = state.historyOldestSeq === null ? pageOldest : Math.min(state.historyOldestSeq, pageOldest)
      }
      state.historyHasOlder = page?.hasMore === true
        && records.length > 0
        && state.historyOldestSeq !== null
        && state.historyOldestSeq > 0
      renderStream(false, true)
    } catch (error) {
      if (!error.auth) hint(error.message)
    } finally {
      if (state.historyLoadId === loadId) {
        state.historyLoading = false
        syncLoadingIndicator()
      }
    }
  }

  function summarizeArgs(name, rawArgs) {
    if (!rawArgs) return ''
    let args = rawArgs
    if (typeof rawArgs === 'string') {
      try { args = JSON.parse(rawArgs) } catch { return String(rawArgs).slice(0, 120) }
    }
    if (args === null || typeof args !== 'object') return String(args).slice(0, 120)
    const preferred = ['command', 'cmd', 'file_path', 'path', 'filePath', 'query', 'pattern', 'url', 'prompt', 'description']
    for (const key of preferred) {
      if (typeof args[key] === 'string' && args[key].trim() !== '') return args[key].trim().slice(0, 120)
    }
    try { return JSON.stringify(args).slice(0, 120) } catch { return '' }
  }

  // ── minimal, escaped Markdown ──────────────────────────────────────
  function decodeBasicHtmlEntities(value) {
    return String(value).replace(/&(amp|lt|gt|quot|#39);/g, (match, name) => (
      { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[name] ?? match
    ))
  }
  function parseFileReferenceTarget(rawHref) {
    let value = String(rawHref ?? '').trim()
    if (value === '' || value.startsWith('#')) return null
    if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value) && !/^file:/i.test(value) && !/^[A-Za-z]:[\\/]/.test(value)) return null
    let line = 0
    let filePath = ''
    if (/^file:/i.test(value)) {
      let url
      try { url = new URL(value) } catch { return null }
      try { filePath = decodeURIComponent(url.pathname) } catch { filePath = url.pathname }
      if (/^\/[A-Za-z]:\//.test(filePath)) filePath = filePath.slice(1)
      if (url.hostname && url.hostname !== 'localhost') filePath = `//${url.hostname}${filePath}`
      const hash = /^L?(\d+)(?:[-–]L?(\d+))?/i.exec(url.hash.replace(/^#/, ''))
      if (hash) line = Number(hash[1]) || 0
    } else {
      value = value.replace(/\\([ ()])/g, '$1')
      const hashAt = value.indexOf('#')
      if (hashAt >= 0) {
        const hash = /^L?(\d+)(?:[-–]L?(\d+))?(?:C\d+)?/i.exec(value.slice(hashAt + 1))
        if (hash) line = Number(hash[1]) || 0
        value = value.slice(0, hashAt)
      }
      if (/^[A-Za-z]:[\\/]/.test(value)) {
        const colon = /^([A-Za-z]:[\\/].*?):(\d+)(?::\d+)?$/.exec(value)
        if (colon) { filePath = colon[1]; line = Number(colon[2]) || 0 }
      } else {
        const colon = /^(.*?):(\d+)(?::\d+)?$/.exec(value)
        if (colon && !/^[A-Za-z]$/.test(colon[1])) { filePath = colon[1]; line = Number(colon[2]) || 0 }
      }
      if (filePath === '') {
        try { filePath = decodeURIComponent(value) } catch { filePath = value }
      }
    }
    filePath = filePath.trim()
    if (filePath === '' || filePath.includes('\0')) return null
    return { path: filePath, line: Number.isFinite(line) && line > 0 ? Math.floor(line) : 0 }
  }
  function inlineMarkdown(raw) {
    const codeSpans = []
    let text = String(raw).replace(/`([^`]+)`/g, (match, code) => {
      codeSpans.push(code)
      return `\uE000CODE${codeSpans.length - 1}\uE001`
    })
    text = escapeHtml(text)
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    text = text.replace(/\[([^\]]+)\]\((?:&lt;([^<\n]+?)&gt;|([^\s)]+))\)/g, (match, label, angleHref, plainHref) => {
      const href = decodeBasicHtmlEntities(angleHref ?? plainHref ?? '').trim()
      if (href === '') return match
      if (/^https?:\/\//i.test(href)) {
        return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
      }
      const fileRef = parseFileReferenceTarget(href)
      if (!fileRef) return match
      const attrs = [
        'href="#"',
        'class="file-ref-link"',
        `data-file-ref="${escapeHtml(fileRef.path)}"`,
        fileRef.line > 0 ? `data-file-line="${fileRef.line}"` : '',
        `title="${escapeHtml(fileRef.line > 0 ? `${fileRef.path}:${fileRef.line}` : fileRef.path)}"`,
      ].filter(Boolean).join(' ')
      return `<a ${attrs}>${label}</a>`
    })
    text = text.replace(/\uE000CODE(\d+)\uE001/g, (match, index) => {
      const code = codeSpans[Number(index)]
      return code === undefined ? match : `<code>${escapeHtml(code)}</code>`
    })
    return text
  }
  function renderProse(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n')
    const out = []
    let paragraph = []
    let listType = ''
    const flushParagraph = () => {
      if (paragraph.length) { out.push(`<p>${paragraph.join('<br>')}</p>`); paragraph = [] }
    }
    const closeList = () => {
      if (listType) { out.push(`</${listType}>`); listType = '' }
    }
    for (const rawLine of lines) {
      const line = rawLine.replace(/\s+$/, '')
      if (line.trim() === '') { flushParagraph(); closeList(); continue }
      const heading = line.match(/^(#{1,4})\s+(.*)$/)
      if (heading) {
        flushParagraph(); closeList()
        const level = Math.min(heading[1].length + 2, 6)
        out.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`)
        continue
      }
      const ul = line.match(/^\s*[-*]\s+(.*)$/)
      const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
      if (ul || ol) {
        flushParagraph()
        const type = ul ? 'ul' : 'ol'
        if (listType !== type) { closeList(); out.push(`<${type}>`); listType = type }
        out.push(`<li>${inlineMarkdown((ul || ol)[1])}</li>`)
        continue
      }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushParagraph(); closeList(); out.push('<hr>'); continue }
      closeList()
      paragraph.push(inlineMarkdown(line))
    }
    flushParagraph()
    closeList()
    return out.join('')
  }
  function mdToHtml(source) {
    const parts = String(source).replace(/\r\n?/g, '\n').split(/```/)
    let html = ''
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) {
        html += renderProse(parts[i])
      } else {
        const segment = parts[i]
        const newline = segment.indexOf('\n')
        const lang = newline >= 0 ? segment.slice(0, newline).trim() : ''
        const code = newline >= 0 ? segment.slice(newline + 1) : segment
        html += '<div class="code"><div class="code-head"><span>' + escapeHtml(lang || 'text') + '</span>' +
          '<button type="button" class="copy">复制</button></div><pre><code>' + escapeHtml(code.replace(/\n$/, '')) + '</code></pre></div>'
      }
    }
    return html || '<p></p>'
  }

  // ── running status / controls ──────────────────────────────────────
  function syncTurnbar() {
    const showRunning = state.running === true && isOperator()
    const showDone = state.running !== true && state.replyReminder === true
    turnbar.hidden = !(showRunning || showDone)
    turnbar.classList.toggle('done', showDone)
    const label = showRunning ? '回复生成中' : (showDone ? '新回复已生成' : '')
    if (label) turnbar.setAttribute('aria-label', label)
    else turnbar.removeAttribute('aria-label')
  }
  function setRunning(running) {
    state.running = running
    if (running) state.replyReminder = false
    syncTurnbar()
    statusChip.classList.toggle('running', running)
    const nextStatusText = running ? '运行中' : '空闲'
    if (statusText.textContent !== nextStatusText) {
      statusText.textContent = nextStatusText
      playMotion(statusText, [
        { opacity: 0, transform: 'translateY(2px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 190 })
    }
    syncControls()
    renderInbox()
  }
  function closeComposerMenu() {
    composerMenu.hidden = true
    composerAttachBtn.setAttribute('aria-expanded', 'false')
    modeMenu.hidden = true
    slashBtn.setAttribute('aria-expanded', 'false')
  }
  function formatFileSize(bytes) {
    const value = Number(bytes) || 0
    if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`
    if (value >= 1024) return `${Math.round(value / 1024)} KB`
    return `${value} B`
  }
  const FILE_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>'
  const IMAGE_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.4"/><path d="M21 16l-5-4-6 5"/></svg>'
  function ensureAttachmentChip(entry) {
    if (entry._chip) return entry._chip
    const isImage = entry.kind === 'image'
    const chip = el('div', 'attachment-chip' + (isImage ? ' attachment-image' : ''))
    let stateNode
    if (isImage && entry.url) {
      // Image slots stay compact: thumbnail only, no filename / size text.
      const thumb = el('button', 'attachment-thumb-btn')
      thumb.type = 'button'
      thumb.title = entry.name
      thumb.setAttribute('aria-label', `查看图片 ${entry.name}`)
      const image = document.createElement('img')
      image.className = 'attachment-thumb'
      image.src = entry.url
      image.alt = ''
      thumb.append(image)
      thumb.addEventListener('click', () => openImagePreview(entry.url, entry.name))
      chip.append(thumb)
      stateNode = el('span', 'attachment-state')
      stateNode.hidden = true
      chip.append(stateNode)
    } else {
      const file = el('span', 'attachment-file')
      file.innerHTML = isImage ? IMAGE_ICON_SVG : FILE_ICON_SVG
      chip.append(file)
      const meta = el('div', 'attachment-meta')
      const name = el('span', 'attachment-name', entry.name)
      name.title = entry.name
      stateNode = el('span', 'attachment-state')
      meta.append(name, stateNode)
      chip.append(meta)
    }
    const remove = el('button', 'attachment-remove', '×')
    remove.type = 'button'
    remove.setAttribute('aria-label', `移除 ${entry.name}`)
    remove.addEventListener('click', () => removeAttachment(entry))
    chip.append(remove)
    entry._chip = chip
    entry._stateNode = stateNode
    return chip
  }
  function syncAttachmentChip(entry) {
    const chip = ensureAttachmentChip(entry)
    chip.classList.toggle('uploading', entry.status === 'uploading')
    chip.classList.toggle('error', entry.status === 'error')
    if (entry.status === 'uploading') {
      const progress = Math.max(0, Math.min(100, Number(entry.progress) || 0))
      chip.style.setProperty('--upload-progress', `${progress}%`)
    } else {
      chip.style.removeProperty('--upload-progress')
    }
    const stateNode = entry._stateNode
    const sizeText = entry.size ? formatFileSize(entry.size) : ''
    let stateText
    if (entry.status === 'uploading') {
      if (entry.kind === 'image') stateText = `${Math.max(0, Math.min(100, Number(entry.progress) || 0))}%`
      else stateText = `上传中${entry.progress > 0 ? ` ${entry.progress}%` : ''}`
    } else if (entry.status === 'error') {
      stateText = entry.kind === 'image' ? '失败' : `上传失败${entry.error ? ` · ${entry.error}` : ''}`
    } else {
      // Images show no textual meta; files show their size next to the name.
      stateText = entry.kind === 'image' ? '' : sizeText
    }
    if (stateNode.textContent !== stateText) stateNode.textContent = stateText
    stateNode.title = entry.status === 'error' && entry.error ? entry.error : stateText
    if (entry.kind === 'image') stateNode.hidden = stateText === ''
    return chip
  }
  function renderAttachments() {
    if (state.attachments.length === 0) {
      attachmentTray.hidden = true
      attachmentTray.replaceChildren()
      return
    }
    attachmentTray.hidden = false
    const pendingMotions = []
    const nodes = state.attachments.map((entry) => {
      const firstRender = entry._motionShown !== true
      const statusChanged = !firstRender && entry._motionStatus !== undefined && entry._motionStatus !== entry.status
      const chip = syncAttachmentChip(entry)
      entry._motionShown = true
      entry._motionStatus = entry.status
      if (firstRender) {
        pendingMotions.push({
          node: chip,
          keyframes: [
            { opacity: 0, transform: 'translateY(4px) scale(.96)' },
            { opacity: 1, transform: 'translateY(0) scale(1)' },
          ],
          options: { duration: 200, easing: MOTION_SPRING },
        })
      } else if (statusChanged && entry.status === 'ready') {
        pendingMotions.push({
          node: chip,
          keyframes: [
            { transform: 'scale(1)' },
            { transform: 'scale(1.035)' },
            { transform: 'scale(1)' },
          ],
          options: { duration: 240, easing: MOTION_SPRING },
        })
        playMotion(entry._stateNode, [
          { opacity: .35, transform: 'translateY(2px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 200 })
      }
      return chip
    })
    // Keep existing chips mounted so upload pulses and progress transitions stay smooth.
    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index]
      const existing = attachmentTray.children[index]
      if (existing !== node) attachmentTray.insertBefore(node, existing ?? null)
    }
    while (attachmentTray.children.length > nodes.length) attachmentTray.lastElementChild.remove()
    for (const motion of pendingMotions) playMotion(motion.node, motion.keyframes, motion.options)
  }
  function clearAttachments() {
    for (const entry of state.attachments) {
      if (entry.xhr) entry.xhr.abort()
      if (entry.url) URL.revokeObjectURL(entry.url)
    }
    state.attachments = []
    renderAttachments()
    syncControls()
  }
  function removeAttachment(entry) {
    if (entry.xhr) entry.xhr.abort()
    if (entry.url) URL.revokeObjectURL(entry.url)
    state.attachments = state.attachments.filter((item) => item !== entry)
    renderAttachments()
    syncControls()
  }
  function uploadAttachment(file, kind) {
    if (!state.currentId) {
      hint('请先选择或新建会话')
      return
    }
    const sessionId = state.currentId
    const entry = {
      name: file.name || (kind === 'image' ? '图片' : '文件'),
      kind,
      size: file.size,
      status: 'uploading',
      progress: 0,
      uploaded: 0,
      receiptId: null,
      upload: null,
      error: '',
      url: kind === 'image' ? URL.createObjectURL(file) : null,
      xhr: null,
    }
    state.attachments.push(entry)
    renderAttachments()
    syncControls()
    if (kind === 'image' && !file.type) {
      entry.status = 'error'
      entry.error = '无法识别图片类型'
      renderAttachments()
      syncControls()
      return
    }
    const params = new URLSearchParams()
    if (file.name) params.set('name', file.name)
    if (kind === 'image') params.set('mediaType', file.type)
    const xhr = new XMLHttpRequest()
    entry.xhr = xhr
    xhr.open('POST', `/m/api/sessions/${encodeURIComponent(sessionId)}/upload?${params.toString()}`)
    xhr.withCredentials = true
    xhr.setRequestHeader('content-type', 'application/octet-stream')
    xhr.upload.onprogress = (event) => {
      if (!state.attachments.includes(entry)) return
      if (event.lengthComputable && event.total > 0) {
        entry.progress = Math.min(99, Math.round((event.loaded / event.total) * 100))
      }
      if (event.loaded > entry.uploaded) {
        noteTxBytes(event.loaded - entry.uploaded)
        entry.uploaded = event.loaded
      }
      if (!attachmentRenderRaf) {
        attachmentRenderRaf = requestAnimationFrame(() => {
          attachmentRenderRaf = 0
          if (state.attachments.includes(entry)) renderAttachments()
        })
      }
    }
    xhr.onload = () => {
      if (!state.attachments.includes(entry)) return
      noteRxBytes(xhr.responseText.length)
      let data = {}
      try { data = JSON.parse(xhr.responseText) } catch {}
      entry.xhr = null
      if (xhr.status >= 200 && xhr.status < 300 && typeof data.receiptId === 'string' && data.receiptId !== '') {
        entry.receiptId = data.receiptId
        entry.upload = data
        entry.status = 'ready'
        entry.progress = 100
      } else {
        entry.status = 'error'
        entry.error = data.error || `上传失败 (${xhr.status})`
      }
      renderAttachments()
      syncControls()
    }
    xhr.onerror = () => {
      if (!state.attachments.includes(entry)) return
      entry.xhr = null
      entry.status = 'error'
      entry.error = '网络错误'
      renderAttachments()
      syncControls()
    }
    xhr.onabort = () => {
      if (!state.attachments.includes(entry)) return
      entry.xhr = null
      entry.status = 'error'
      entry.error = '已取消'
      renderAttachments()
      syncControls()
    }
    xhr.send(file)
  }
  function handleAttachmentInput(kind, picker) {
    const files = [...(picker.files ?? [])]
    picker.value = ''
    if (files.length === 0) return
    for (const file of files) uploadAttachment(file, kind)
  }

  const SEND_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'
  const STOP_ICON_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'

  function primaryStopMode() {
    const empty = input.value.trim() === '' && state.attachments.length === 0
    return state.running === true && isOperator() && Boolean(state.currentId)
      && !state.sending && empty
  }

  function syncControls() {
    const operator = isOperator()
    const readyAttachments = state.attachments.filter((entry) => entry.status === 'ready')
    const uploading = state.attachments.some((entry) => entry.status === 'uploading')
    const hasText = input.value.trim() !== ''
    const stopMode = primaryStopMode()
    composerAttachBtn.disabled = !operator || !state.currentId
    slashBtn.disabled = !operator || !state.currentId
    sendBtn.disabled = stopMode
      ? (!operator || !state.currentId)
      : (!operator || !state.currentId || state.sending || uploading || state.modeBusy !== null
        || (state.goalArmed ? !hasText : (!hasText && readyAttachments.length === 0)))
    sendBtn.type = stopMode ? 'button' : 'submit'
    sendBtn.classList.toggle('stop', stopMode)
    const mode = stopMode ? 'stop' : 'send'
    if (sendBtn.dataset.mode !== mode) {
      sendBtn.dataset.mode = mode
      sendBtn.innerHTML = stopMode ? STOP_ICON_SVG : SEND_ICON_SVG
      sendBtn.setAttribute('aria-label', stopMode ? '停止' : '发送')
      sendBtn.title = stopMode ? '停止' : '发送'
    }
    input.disabled = !operator
    input.placeholder = operator ? (state.goalArmed ? '输入 Goal 目标…' : assistantPlaceholder()) : '只读账户，无法发送消息'
    newChatBtn.disabled = !operator || state.creatingSession
    newChatBtn.classList.toggle('busy', state.creatingSession)
    newChatBtn.setAttribute('aria-busy', String(state.creatingSession))
    newWorkspaceBtn.hidden = !operator || !state.workspacesAvailable
    newWorkspaceBtn.disabled = !operator || state.workspaceBusy
    newWorkspaceBtn.classList.toggle('busy', state.workspaceBusy)
    newWorkspaceBtn.setAttribute('aria-busy', String(state.workspaceBusy))
    syncModeButtons()
    renderGoalBar()
  }
  function autosize() {
    input.style.height = 'auto'
    input.style.height = Math.min(input.scrollHeight, 128) + 'px'
  }

  async function togglePlanMode() {
    if (state.modeBusy || !state.currentId || !isOperator()) return
    const plan = state.projections?.plan
    const planOn = Boolean(plan && (plan.pending ? !plan.active : plan.active))
    const active = !planOn
    state.modeBusy = 'plan'
    syncControls()
    try {
      await api(`/m/api/sessions/${encodeURIComponent(state.currentId)}/plan`, {
        method: 'POST',
        body: JSON.stringify({ active }),
      })
      hint(active ? 'Plan 模式已开启' : 'Plan 模式已关闭')
      await refreshProjections()
    } catch (error) {
      if (!error.auth) hint(error.message)
    } finally {
      state.modeBusy = null
      syncControls()
    }
  }

  async function toggleGoalMode() {
    if (state.modeBusy || !state.currentId || !isOperator()) return
    if (state.goalArmed) {
      state.goalArmed = false
      hint('已取消 Goal 模式')
      syncControls()
      return
    }
    const info = currentGoalInfo()
    if (info.phase === null || info.phase === 'complete') {
      state.goalArmed = true
      hint('下一条消息作为 Goal 目标')
      syncControls()
      return
    }
    state.modeBusy = 'goal'
    syncControls()
    try {
      const result = await api(`/m/api/sessions/${encodeURIComponent(state.currentId)}/goal`, {
        method: 'POST',
        body: JSON.stringify({ action: 'toggle' }),
      })
      hint(result?.action === 'pause' ? 'Goal 已暂停' : 'Goal 已恢复')
      await refreshProjections()
    } catch (error) {
      if (!error.auth) hint(error.message)
    } finally {
      state.modeBusy = null
      syncControls()
    }
  }

  goalModeBtn.addEventListener('click', () => { closeComposerMenu(); void toggleGoalMode() })
  planModeBtn.addEventListener('click', () => { closeComposerMenu(); void togglePlanMode() })

  composer.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (!state.currentId || state.sending || !isOperator()) return
    if (state.attachments.some((entry) => entry.status === 'uploading')) return
    const text = input.value.trim()
    const ready = state.attachments.filter((entry) => entry.status === 'ready' && entry.receiptId)
    if (state.goalArmed && !text) {
      hint('请输入 Goal 目标')
      return
    }
    if (!text && ready.length === 0) return
    const goalAttachments = []
    if (state.goalArmed) {
      for (const entry of ready) {
        if (entry.kind === 'image' && entry.upload?.image) {
          goalAttachments.push({ type: 'image', image: entry.upload.image })
        } else if (entry.kind === 'file' && entry.upload?.file) {
          goalAttachments.push({ type: 'file', file: entry.upload.file })
        } else {
          hint('附件引用丢失，请重新上传')
          return
        }
      }
    }
    const attachmentIds = ready.map((entry) => entry.receiptId)
    state.sending = true
    syncControls()
    try {
      if (state.goalArmed) {
        const result = await api(`/m/api/sessions/${encodeURIComponent(state.currentId)}/goal`, {
          method: 'POST',
          body: JSON.stringify({ action: 'create', objective: text, attachments: goalAttachments }),
        })
        state.goalArmed = false
        hint(result?.warning ? `Goal 已创建，但附件未加入：${result.warning}` : 'Goal 已创建')
        await refreshProjections()
      } else {
        await api(`/m/api/sessions/${encodeURIComponent(state.currentId)}/prompt`, {
          method: 'POST',
          body: JSON.stringify({ text, attachmentIds }),
        })
      }
      input.value = ''
      autosize()
      clearAttachments()
      scrollToBottom()
    } catch (error) {
      if (!error.auth) hint(error.message)
    } finally {
      state.sending = false
      syncControls()
    }
  })
  input.addEventListener('input', () => { autosize(); syncControls() })
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && window.matchMedia('(pointer: fine)').matches) {
      event.preventDefault()
      composer.requestSubmit()
    }
  })
  async function cancelCurrentSession() {
    if (!state.currentId || !isOperator()) return
    try {
      await api(`/m/api/sessions/${encodeURIComponent(state.currentId)}/cancel`, { method: 'POST', body: JSON.stringify({}) })
    } catch (error) {
      if (!error.auth) hint(error.message)
    }
  }
  sendBtn.addEventListener('click', (event) => {
    if (!primaryStopMode()) return
    event.preventDefault()
    void cancelCurrentSession()
  })

  // ── stream event delegation (copy buttons) ─────────────────────────
  stream.addEventListener('click', (event) => {
    const button = event.target.closest?.('.copy')
    if (!button) return
    void copyCode(button)
  })

  // ── waterfall cards (approval / questions) ─────────────────────────
  function pendingForCurrent() {
    return [...state.pending.values()].filter((entry) => entry.sessionId === state.currentId)
  }
  // Each approval/question card is its own scrollport once it outgrows its cap
  // (the soft keyboard lowers that cap); stacked cards share the stack's cap.
  // Keep the focused field inside the scrolling box, since the keyboard
  // shrinks it after the browser's own focus reveal runs.
  function revealWaterfallFocus() {
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || !waterfallBox.contains(active)) return
    const card = active.closest('.approval')
    const scroller = card !== null && card.scrollHeight > card.clientHeight + 1 ? card : waterfallBox
    if (scroller.scrollHeight <= scroller.clientHeight + 1) return
    const box = scroller.getBoundingClientRect()
    const field = active.getBoundingClientRect()
    const margin = 12
    if (field.top < box.top + margin) scroller.scrollTop -= box.top + margin - field.top
    else if (field.bottom > box.bottom - margin) scroller.scrollTop += field.bottom - (box.bottom - margin)
  }
  waterfallBox.addEventListener('focusin', () => { requestAnimationFrame(revealWaterfallFocus) })
  function renderWaterfall() {
    const entries = pendingForCurrent()
    waterfallBox.replaceChildren()
    if (entries.length === 0) { waterfallBox.hidden = true; return }
    waterfallBox.hidden = false
    const inner = el('div', 'waterfall-inner')
    for (const entry of entries) inner.append(renderWaterfallCard(entry))
    waterfallBox.append(inner)
  }
  function renderWaterfallCard(entry) {
    if (entry.event === 'approval/request') return renderApproval(entry)
    if (entry.event === 'user-questions/request') return renderQuestions(entry)
    const note = el('div', 'approval')
    note.append(el('div', 'approval-title', '需要处理'))
    return note
  }
  function renderApproval(entry) {
    const req = entry.request ?? {}
    const card = el('div', 'approval')
    const head = el('div', 'approval-head')
    head.append(el('span', 'approval-ico', '!'))
    const text = el('div')
    text.append(el('div', 'approval-title', '需要你的批准'))
    const tool = req.callId ? state.items.find((item) => item.kind === 'tool' && item.callId === req.callId) : undefined
    const toolLine = tool ? `${tool.name} ${summarizeArgs(tool.name, tool.args)}` : (req.toolName ?? '工具调用')
    const reason = req.displayReason?.zh ?? req.displayReason?.en ?? req.reason ?? ''
    const desc = el('div', 'approval-desc')
    desc.textContent = [toolLine, reason].filter(Boolean).join(' · ')
    text.append(desc)
    const canAnswer = isOperator()
    if (!canAnswer) text.append(el('div', 'approval-desc', '只读账户仅可查看'))
    head.append(text)
    card.append(head)
    const actions = el('div', 'approval-actions')
    const allow = el('button', 'btn primary', '允许一次')
    allow.type = 'button'
    const deny = el('button', 'btn ghost danger', '拒绝')
    deny.type = 'button'
    const next = el('button', 'btn ghost', '交给桌面')
    next.type = 'button'
    allow.disabled = !canAnswer
    deny.disabled = !canAnswer
    next.disabled = !canAnswer
    let busy = false
    const answer = async (payload) => {
      if (busy || !canAnswer) return
      busy = true
      for (const button of [allow, deny, next]) button.disabled = true
      await answerWaterfall(entry.id, payload)
    }
    allow.addEventListener('click', () => answer({ action: 'allow' }))
    deny.addEventListener('click', () => answer({ action: 'deny' }))
    next.addEventListener('click', () => answer({ action: 'next' }))
    actions.append(deny, next, allow)
    card.append(actions)
    return card
  }
  function renderQuestions(entry) {
    const questions = Array.isArray(entry.request?.questions) ? entry.request.questions : []
    const card = el('div', 'approval')
    const head = el('div', 'approval-head')
    head.append(el('span', 'approval-ico', '?'))
    const text = el('div')
    text.append(el('div', 'approval-title', '需要你回答'), el('div', 'approval-desc', 'Agent 正在等待你的选择。'))
    head.append(text)
    card.append(head)
    const groups = []
    questions.forEach((question, index) => {
      const block = el('div', 'question')
      block.append(el('div', 'question-title', question.question || `问题 ${index + 1}`))
      if (question.detail) block.append(el('div', 'approval-desc', question.detail))
      const options = Array.isArray(question.options) ? question.options : []
      const inputs = []
      if (options.length) {
        const list = el('div', 'question-options')
        options.forEach((option, optionIndex) => {
          const label = el('label', 'question-option')
          const choice = document.createElement('input')
          choice.type = question.multiSelect ? 'checkbox' : 'radio'
          choice.name = `q_${index}_${entry.id}`
          choice.value = option.label
          choice.dataset.option = option.label
          choice.disabled = !isOperator()
          label.append(choice, el('span', '', option.label + (option.description ? ` — ${option.description}` : '')))
          list.append(label)
          inputs.push(choice)
        })
        block.append(list)
      }
      const custom = document.createElement('input')
      custom.className = 'question-custom'
      custom.placeholder = options.length ? '其他（可选）' : '输入回答'
      custom.disabled = !isOperator()
      block.append(custom)
      groups.push({ question, inputs, custom })
      card.append(block)
    })
    const actions = el('div', 'approval-actions')
    const submit = el('button', 'btn primary', '提交回答')
    submit.type = 'button'
    submit.disabled = !isOperator()
    let busy = false
    submit.addEventListener('click', async () => {
      if (busy || !isOperator()) return
      busy = true
      submit.disabled = true
      const answers = groups.map(({ question, inputs, custom }) => {
        const selected = inputs.filter((choice) => choice.checked).map((choice) => choice.value)
        const text = custom.value.trim()
        return { id: question.id, selected, ...(text ? { custom: text } : {}) }
      })
      await answerWaterfall(entry.id, { answer: { answers } })
      busy = false
      submit.disabled = false
    })
    actions.append(submit)
    card.append(actions)
    return card
  }
  async function answerWaterfall(id, payload) {
    try {
      await api(`/m/api/waterfalls/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify(payload) })
      state.pending.delete(id)
      renderWaterfall()
      renderSessions()
    } catch (error) {
      if (!error.auth) hint(error.message)
    }
  }

  // ── drawer / settings ──────────────────────────────────────────────
  function openDrawer() {
    if (textSelection) clearTextSelection()
    drawer.classList.add('open')
    scrim.classList.add('open')
    menuBtn.setAttribute('aria-expanded', 'true')
    void loadWorkspaces()
    const rows = [...sessionList.children]
    rows.forEach((row, index) => {
      row.classList.remove('session-enter')
      row.style.removeProperty('--enter-i')
      playMotion(row, [
        { opacity: 0, transform: 'translateX(-10px)' },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 250, delay: Math.min(index, 10) * 24 + 30, easing: MOTION_EASE })
    })
  }
  function closeDrawer() {
    drawer.classList.remove('open')
    scrim.classList.remove('open')
    menuBtn.setAttribute('aria-expanded', 'false')
    state.workspaceMenuId = null
    state.sessionMenuId = null
  }

  // Drawer edge gesture: pull right from the left edge of the chat page to peel
  // the panel in after the finger; pull left on an open drawer to dismiss it.
  const DRAWER_SWIPE_EDGE_PX = 28
  const DRAWER_SWIPE_START_PX = 8
  const DRAWER_SWIPE_OPEN_AT = 0.38
  const DRAWER_SWIPE_VELOCITY = 0.32
  const DRAWER_SWIPE_INSET_PX = 10
  const drawerSwipe = {
    tracking: false, dragging: false, mode: '',
    startX: 0, startY: 0, startTime: 0,
    lastX: 0, lastTime: 0, velocity: 0,
    progress: 0, width: 0, travel: 0,
  }
  function drawerGestureAllowed(target) {
    if (app.hidden) return false
    if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return false
    if (!settingsSheet.hidden || !statsPopover.hidden || !imagePreview.hidden || !filePreview.hidden) return false
    if (!composerMenu.hidden || !modeMenu.hidden) return false
    return true
  }
  function removeDrawerMoveListener() {
    app.removeEventListener('touchmove', onDrawerTouchMove)
  }
  function applyDrawerDrag(progress) {
    const width = drawerSwipe.width || drawer.offsetWidth || 320
    const closedOffset = -(width + DRAWER_SWIPE_INSET_PX)
    const x = closedOffset * (1 - progress)
    drawer.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`
    scrim.style.opacity = String(progress)
    drawerSwipe.progress = progress
  }
  function startDrawerTracking(touch, mode) {
    drawerSwipe.tracking = true
    drawerSwipe.dragging = false
    drawerSwipe.mode = mode
    drawerSwipe.startX = touch.clientX
    drawerSwipe.startY = touch.clientY
    drawerSwipe.startTime = performance.now()
    drawerSwipe.lastX = touch.clientX
    drawerSwipe.lastTime = drawerSwipe.startTime
    drawerSwipe.velocity = 0
    drawerSwipe.progress = mode === 'close' ? 1 : 0
    // Only listen non-passively for the brief candidate gesture window so
    // ordinary conversation scrolling stays on the compositor fast path.
    app.addEventListener('touchmove', onDrawerTouchMove, { passive: false })
  }
  function onDrawerTouchStart(event) {
    if (event.touches.length !== 1) {
      removeDrawerMoveListener()
      drawerSwipe.tracking = false
      return
    }
    if (drawerSwipe.dragging) return
    const touch = event.touches[0]
    if (drawer.classList.contains('open')) {
      if (!drawer.contains(event.target) || !drawerGestureAllowed(event.target)) return
      startDrawerTracking(touch, 'close')
      return
    }
    const rect = app.getBoundingClientRect()
    if (touch.clientX < rect.left || touch.clientX - rect.left > DRAWER_SWIPE_EDGE_PX) return
    if (!drawerGestureAllowed(event.target)) return
    startDrawerTracking(touch, 'open')
  }
  function onDrawerTouchMove(event) {
    if (!drawerSwipe.tracking && !drawerSwipe.dragging) {
      removeDrawerMoveListener()
      return
    }
    if (event.touches.length !== 1) {
      onDrawerTouchCancel()
      return
    }
    const touch = event.touches[0]
    const now = performance.now()
    const dx = touch.clientX - drawerSwipe.startX
    const dy = touch.clientY - drawerSwipe.startY
    const adx = Math.abs(dx)
    const ady = Math.abs(dy)
    if (!drawerSwipe.dragging) {
      if (ady > 10 && ady > adx * 1.15) {
        drawerSwipe.tracking = false
        removeDrawerMoveListener()
        return
      }
      const along = drawerSwipe.mode === 'open' ? dx : -dx
      if (along < 0 && adx > 10) {
        drawerSwipe.tracking = false
        removeDrawerMoveListener()
        return
      }
      if (along < DRAWER_SWIPE_START_PX || adx < ady * 1.15) return
      drawerSwipe.dragging = true
      drawerSwipe.tracking = false
      drawerSwipe.width = drawer.offsetWidth || Math.min(app.clientWidth * 0.86 - 10, 334)
      drawerSwipe.travel = drawerSwipe.width + DRAWER_SWIPE_INSET_PX
      drawerSwipe.lastX = drawerSwipe.startX
      drawerSwipe.lastTime = drawerSwipe.startTime
      drawerSwipe.velocity = 0
      drawer.classList.add('dragging')
      scrim.classList.add('dragging', 'open')
      app.classList.add('drawer-gesture')
    }
    if (event.cancelable) event.preventDefault()
    const dt = now - drawerSwipe.lastTime
    if (dt > 0) {
      const instant = Math.max(-3, Math.min(3, (touch.clientX - drawerSwipe.lastX) / dt))
      // Reverse direction immediately: carrying opening momentum into a
      // pull-back made the panel feel like it was fighting the finger.
      if (drawerSwipe.velocity === 0 || instant * drawerSwipe.velocity < 0) drawerSwipe.velocity = instant
      else drawerSwipe.velocity = drawerSwipe.velocity * 0.35 + instant * 0.65
    }
    drawerSwipe.lastX = touch.clientX
    drawerSwipe.lastTime = now
    const base = drawerSwipe.mode === 'close' ? 1 : 0
    const progress = Math.max(0, Math.min(1, base + dx / drawerSwipe.travel))
    applyDrawerDrag(progress)
  }
  function settleDrawerDrag(open, cancelled = false) {
    removeDrawerMoveListener()
    if (!drawerSwipe.dragging) {
      drawerSwipe.tracking = false
      return
    }
    const initialOpen = drawerSwipe.mode === 'close'
    const targetOpen = cancelled ? initialOpen : open
    drawerSwipe.dragging = false
    drawerSwipe.tracking = false
    drawerSwipe.mode = ''
    drawerSwipe.velocity = 0
    drawerSwipe.progress = 0
    app.classList.remove('drawer-gesture')
    drawer.classList.remove('dragging')
    scrim.classList.remove('dragging')
    // Flush the latest finger-driven transform, then hand back to the CSS transition.
    void drawer.offsetWidth
    drawer.style.transform = ''
    scrim.style.opacity = ''
    if (targetOpen) openDrawer()
    else closeDrawer()
  }
  function onDrawerTouchEnd(event) {
    removeDrawerMoveListener()
    if (!drawerSwipe.dragging) {
      drawerSwipe.tracking = false
      return
    }
    if (event.touches && event.touches.length > 0) {
      settleDrawerDrag(false, true)
      return
    }
    const progress = drawerSwipe.progress
    // A finger that rested before lifting is not a fling anymore.
    const velocity = performance.now() - drawerSwipe.lastTime > 80 ? 0 : drawerSwipe.velocity
    let open
    if (drawerSwipe.mode === 'open') {
      open = progress >= DRAWER_SWIPE_OPEN_AT || velocity > DRAWER_SWIPE_VELOCITY
    } else {
      open = !(progress <= 1 - DRAWER_SWIPE_OPEN_AT || velocity < -DRAWER_SWIPE_VELOCITY)
    }
    settleDrawerDrag(open)
  }
  function onDrawerTouchCancel() {
    removeDrawerMoveListener()
    if (!drawerSwipe.dragging) {
      drawerSwipe.tracking = false
      return
    }
    settleDrawerDrag(false, true)
  }
  app.addEventListener('touchstart', onDrawerTouchStart, { passive: true })
  app.addEventListener('touchend', onDrawerTouchEnd, { passive: true })
  app.addEventListener('touchcancel', onDrawerTouchCancel, { passive: true })

  menuBtn.addEventListener('click', openDrawer)
  closeDrawerBtn.addEventListener('click', closeDrawer)
  scrim.addEventListener('click', closeDrawer)

  sessionList.addEventListener('click', (event) => {
    const toggle = event.target.closest?.('[data-ws-toggle]')
    if (toggle) {
      const key = toggle.dataset.wsToggle
      if (state.collapsedWorkspaces.has(key)) state.collapsedWorkspaces.delete(key)
      else state.collapsedWorkspaces.add(key)
      state.workspaceMenuId = null
      state.sessionMenuId = null
      renderSessions()
      return
    }
    const menuToggle = event.target.closest?.('[data-ws-menu]')
    if (menuToggle) {
      const id = menuToggle.dataset.wsMenu
      state.workspaceMenuId = state.workspaceMenuId === id ? null : id
      state.sessionMenuId = null
      renderSessions()
      return
    }
    const sessionMenuToggle = event.target.closest?.('[data-session-menu]')
    if (sessionMenuToggle) {
      const id = sessionMenuToggle.dataset.sessionMenu
      state.sessionMenuId = state.sessionMenuId === id ? null : id
      state.workspaceMenuId = null
      renderSessions()
      return
    }
    const sessionRenameBtn = event.target.closest?.('[data-session-rename]')
    if (sessionRenameBtn) {
      state.sessionMenuId = null
      renameSession(sessionRenameBtn.dataset.sessionRename)
      return
    }
    const sessionArchiveBtn = event.target.closest?.('[data-session-archive]')
    if (sessionArchiveBtn) {
      state.sessionMenuId = null
      const id = sessionArchiveBtn.dataset.sessionArchive
      renderSessions()
      if (sessionArchiveBtn.dataset.sessionArchived === '1') unarchiveSessionById(id)
      else archiveSessionById(id)
      return
    }
    const wsNew = event.target.closest?.('[data-ws-new]')
    if (wsNew) {
      if (!isOperator()) { drawerHint('只读账户，无法新建对话'); return }
      state.workspaceMenuId = null
      state.sessionMenuId = null
      void createNewSession(wsNew.dataset.wsNew)
      return
    }
    const wsRename = event.target.closest?.('[data-ws-rename]')
    if (wsRename) {
      state.workspaceMenuId = null
      state.sessionMenuId = null
      renameWorkspace(wsRename.dataset.wsRename)
      return
    }
    const wsDelete = event.target.closest?.('[data-ws-delete]')
    if (wsDelete) {
      state.workspaceMenuId = null
      state.sessionMenuId = null
      deleteWorkspace(wsDelete.dataset.wsDelete)
      return
    }
    if (state.creatingSession) return
    const remove = event.target.closest?.('.session-delete')
    if (remove) {
      event.preventDefault()
      void deleteBlankSession(remove.dataset.deleteId)
      return
    }
    const item = event.target.closest?.('.session-item')
    if (!item) return
    selectSession(item.dataset.id)
  })
  sessionSearch.addEventListener('input', renderSessions)
  chat.addEventListener('scroll', () => {
    if (chat.scrollTop <= 1) loadOlderHistory()
  }, { passive: true })

  async function createNewSession(explicitWorkspaceId) {
    if (!isOperator() || state.creatingSession) return
    const current = state.sessions.find((session) => session.id === state.currentId)
    const targetWorkspaceId = typeof explicitWorkspaceId === 'string' && explicitWorkspaceId !== ''
      ? explicitWorkspaceId
      : (workspaceOfSession(current)?.workspaceId ?? '')
    const targetWorkspace = workspaceById(targetWorkspaceId)
    const inTarget = (session) => !targetWorkspaceId || sessionInWorkspace(session, targetWorkspaceId)
    if (current?.blank && inTarget(current)) {
      closeDrawer()
      input.focus()
      hint('当前已是新对话')
      return
    }
    const reusable = state.sessions.find((session) => session.blank === true && inTarget(session))
    if (reusable) {
      closeDrawer()
      selectSession(reusable.id)
      return
    }
    state.creatingSession = true
    syncControls()
    syncLoadingIndicator()
    renderSessions()
    try {
      const value = await api('/m/api/sessions', {
        method: 'POST',
        body: JSON.stringify(targetWorkspaceId ? { workspaceId: targetWorkspaceId } : {}),
      })
      const cwd = targetWorkspace?.path ?? current?.cwd
      if (!state.sessions.some((session) => session.id === value.sessionId)) {
        state.sessions.unshift({
          id: value.sessionId,
          title: '新对话',
          cwd,
          running: false,
          blank: true,
          updatedAt: Date.now(),
          agentAvailable: true,
        })
      }
      state.creatingSession = false
      syncControls()
      syncLoadingIndicator()
      renderSessions()
      selectSession(value.sessionId)
      void loadSessions().catch(() => {})
      void loadWorkspaces()
    } catch (error) {
      if (!error.auth) drawerHint(error.message)
    } finally {
      if (state.creatingSession) {
        state.creatingSession = false
        syncControls()
        syncLoadingIndicator()
        renderSessions()
      }
    }
  }
  newChatBtn.addEventListener('click', () => { void createNewSession() })
  newWorkspaceBtn.addEventListener('click', () => { createWorkspaceFromSidebar() })

  async function deleteBlankSession(sessionId) {
    const session = state.sessions.find((candidate) => candidate.id === sessionId)
    if (!session || session.blank !== true) {
      hint('只能删除空白对话')
      return
    }
    if (state.deletingSessionId !== null) return
    if (!window.confirm('删除这个空白对话？')) return
    state.deletingSessionId = sessionId
    renderSessions()
    try {
      await api(`/m/api/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' })
      state.sessions = state.sessions.filter((candidate) => candidate.id !== sessionId)
      if (state.pendingReplies.delete(sessionId)) savePendingReplies()
      if (state.currentId === sessionId) {
        const next = state.sessions.find((candidate) => candidate.blank === true) ?? state.sessions[0]
        if (next) {
          selectSession(next.id)
        } else {
          closeSessionStream()
          state.currentId = null
          state.currentTitle = ''
          state.items = []
          state.lastSeq = -1
          state.running = false
          state.live = null
          state.projections = null
          state.sessionLoading = false
          state.loadingTail = false
          state.loadingStage = ''
          state.loadingPercent = null
          state.historyOldestSeq = null
          state.historyHasOlder = false
          state.historyLoading = false
          state.historyLoadId += 1
          closeComposerMenu()
          clearAttachments()
          renderStats()
          renderInbox()
          renderWaterfall()
          setRunning(false)
          syncLoadingIndicator()
          setSessionTitle('DshLink')
          resetStreamRenderCache()
          renderStream()
          renderSessions()
        }
      } else {
        renderSessions()
      }
      void loadSessions().catch(() => {})
    } catch (error) {
      if (!error.auth) hint(error.message)
    } finally {
      state.deletingSessionId = null
      renderSessions()
    }
  }
  composerAttachBtn.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    const opening = composerMenu.hidden
    closeComposerMenu()
    composerMenu.hidden = !opening
    composerAttachBtn.setAttribute('aria-expanded', String(opening))
  })
  slashBtn.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    const opening = modeMenu.hidden
    closeComposerMenu()
    modeMenu.hidden = !opening
    slashBtn.setAttribute('aria-expanded', String(opening))
    if (opening) syncModeButtons()
  })
  addImageBtn.addEventListener('click', () => {
    closeComposerMenu()
    imageInput.click()
  })
  addFileBtn.addEventListener('click', () => {
    closeComposerMenu()
    fileInput.click()
  })
  imageInput.addEventListener('change', () => handleAttachmentInput('image', imageInput))
  fileInput.addEventListener('change', () => handleAttachmentInput('file', fileInput))
  // Keep the editor focused (and the soft keyboard open) when a control in the
  // conversation dock other than Send is tapped. Send deliberately keeps the
  // native blur so the keyboard collapses only on submit.
  function dockHasActiveEditor() {
    const active = document.activeElement
    return Boolean(active && bottomDock.contains(active)
      && (active === input || active.tagName === 'TEXTAREA' || active.tagName === 'INPUT'))
  }
  function isDockNonSendButton(target) {
    const button = target?.closest?.('button')
    return Boolean(button && button.id !== 'sendBtn' && bottomDock.contains(button))
  }
  bottomDock.addEventListener('mousedown', (event) => {
    if (event.button !== 0 || event.defaultPrevented) return
    if (!dockHasActiveEditor() || !isDockNonSendButton(event.target)) return
    event.preventDefault()
  }, true)
  document.addEventListener('pointerdown', (event) => {
    const inAttach = composerMenu.contains(event.target) || composerAttachBtn.contains(event.target)
    const inMode = modeMenu.contains(event.target) || slashBtn.contains(event.target)
    if (!composerMenu.hidden && !inAttach) {
      composerMenu.hidden = true
      composerAttachBtn.setAttribute('aria-expanded', 'false')
    }
    if (!modeMenu.hidden && !inMode) {
      modeMenu.hidden = true
      slashBtn.setAttribute('aria-expanded', 'false')
    }
    if (!statsPopover.hidden && !statsPopover.contains(event.target) && !usageMeter.contains(event.target)) {
      closeStats()
    }
  })

  function syncSheetScrim() {
    sheetScrim.classList.toggle('open', !settingsSheet.hidden || !modelSheet.hidden)
  }
  function openSettings() {
    closeDrawer()
    closeStats()
    closeModelSheet()
    settingsSheet.hidden = false
    syncSheetScrim()
  }
  function closeSettings() {
    settingsSheet.hidden = true
    syncSheetScrim()
  }
  function openStats() {
    if (usageMeter.hidden) return
    closeComposerMenu()
    closeDrawer()
    settingsSheet.hidden = true
    syncSheetScrim()
    statsPopover.hidden = false
    usageMeter.setAttribute('aria-expanded', 'true')
    renderStatsDetails()
    Array.from(statsDetails.children).forEach((section, index) => {
      playMotion(section, [
        { opacity: 0, transform: 'translateY(4px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 220, delay: index * 40 })
    })
    refreshProjections()
  }
  function closeStats() {
    statsPopover.hidden = true
    usageMeter.setAttribute('aria-expanded', 'false')
  }
  $('#settingsBtn').addEventListener('click', openSettings)
  statusChip.addEventListener('click', openSettings)
  $('#sheetClose').addEventListener('click', closeSettings)
  usageMeter.addEventListener('click', (event) => {
    event.stopPropagation()
    if (statsPopover.hidden) openStats()
    else closeStats()
  })
  statsClose.addEventListener('click', closeStats)
  modelChip.addEventListener('click', () => {
    if (modelSheet.hidden) openModelSheet()
    else closeModelSheet()
  })
  modelSheetClose.addEventListener('click', closeModelSheet)
  sheetScrim.addEventListener('click', () => {
    closeSettings()
    closeModelSheet()
  })
  imagePreviewClose.addEventListener('click', () => { closeImagePreview() })
  imagePreview.addEventListener('click', (event) => {
    if (imageDrag.suppressClickUntil && performance.now() < imageDrag.suppressClickUntil) return
    if (event.target === imagePreview) closeImagePreview()
  })
  imagePreviewImg.addEventListener('load', () => {
    if (imagePreview.hidden) return
    imagePreviewImg.hidden = false
    imagePreviewLoading.hidden = true
    imagePreviewStatus.hidden = true
  })
  imagePreviewImg.addEventListener('error', () => {
    if (imagePreview.hidden) return
    imagePreviewLoading.hidden = true
    imagePreviewImg.hidden = true
    imagePreviewStatus.hidden = false
  })
  diffModalClose.addEventListener('click', closeChangesDiffModal)
  diffModalPrev.addEventListener('click', () => stepChangesDiff(-1))
  diffModalNext.addEventListener('click', () => stepChangesDiff(1))
  filePreviewClose.addEventListener('click', closeFilePreview)
  filePreviewToggle.addEventListener('click', () => {
    const preview = filePreviewState
    if (!preview) return
    if (preview.returnTo) {
      goBackFilePreview()
      return
    }
    if (preview.kind !== 'html' && preview.kind !== 'markdown') return
    preview.mode = preview.mode === 'source' ? 'preview' : 'source'
    renderFilePreview()
  })
  filePreviewBody.addEventListener('click', (event) => {
    const button = event.target.closest?.('.copy')
    if (!button) return
    void copyCode(button)
  })
  document.addEventListener('click', (event) => {
    const link = event.target?.closest?.('a.file-ref-link')
    if (!link) return
    event.preventDefault()
    void openFileReference(link.getAttribute('data-file-ref') ?? '', Number(link.getAttribute('data-file-line') ?? 0))
  })
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (!diffModal.hidden) closeChangesDiffModal()
    else if (!filePreview.hidden) closeFilePreview()
    else if (!imagePreview.hidden) closeImagePreview()
    else if (!composerMenu.hidden || !modeMenu.hidden) closeComposerMenu()
    else if (!statsPopover.hidden) closeStats()
    else if (!modelSheet.hidden) closeModelSheet()
    else if (!settingsSheet.hidden) closeSettings()
    else closeDrawer()
  })

  $('#reconnectBtn').addEventListener('click', () => {
    closeSessionStream()
    openGlobalEvents()
    void loadWorkspaces()
    void loadModelCatalog()
    loadSessions().then(() => {
      if (state.currentId) selectSession(state.currentId)
      else if (state.sessions.length) selectSession(state.sessions[0].id)
    })
  })

  $('#logoutBtn').addEventListener('click', async () => {
    try { await api('/m/api/auth/logout', { method: 'POST', auth: false }) } catch {}
    closeSettings()
    closeStats()
    closeModelSheet()
    closeDrawer()
    showLogin()
  })

  // ── browser overscroll guard ───────────────────────────────────────
  // CSS locks the root scroll view while the app is open, but iOS Safari/PWA
  // still rubber-bands the web view when a gesture has no scroll container to
  // consume it (an empty conversation is the common case). Attach a
  // non-passive touchmove guard for one gesture only when nothing scrollable
  // is under the finger; real conversation scrolling therefore stays on the
  // compositor fast path, and text fields keep their native caret gestures.
  const OVERSCROLL_TOUCH_SLOP_PX = 6
  const overscroll = { tracking: false, locked: false, startX: 0, startY: 0 }
  function touchAllowsNativeScroll(target) {
    if (!(target instanceof Element)) return false
    if (target.closest('input, textarea, select, [contenteditable]')) return true
    let node = target
    while (node && node !== document.body && node !== document.documentElement) {
      const style = getComputedStyle(node)
      if (style.touchAction === 'none') return true
      const overflowY = style.overflowY
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) return true
      node = node.parentElement
    }
    return false
  }
  function endOverscrollGuard() {
    if (!overscroll.tracking) return
    document.removeEventListener('touchmove', onOverscrollTouchMove)
    overscroll.tracking = false
    overscroll.locked = false
  }
  function onOverscrollTouchMove(event) {
    if (!overscroll.tracking) return
    if (event.touches.length !== 1) { endOverscrollGuard(); return }
    const touch = event.touches[0]
    const dx = touch.clientX - overscroll.startX
    const dy = touch.clientY - overscroll.startY
    if (!overscroll.locked) {
      if (Math.abs(dy) < OVERSCROLL_TOUCH_SLOP_PX || Math.abs(dy) <= Math.abs(dx)) return
      overscroll.locked = true
    }
    // A horizontal drag cannot drive the vertical root scroll view.
    if (Math.abs(dx) > Math.abs(dy) * 1.25) return
    if (event.cancelable) event.preventDefault()
  }
  document.addEventListener('touchstart', (event) => {
    endOverscrollGuard()
    if (app.hidden || event.touches.length !== 1) return
    if (touchAllowsNativeScroll(event.target)) return
    const touch = event.touches[0]
    overscroll.tracking = true
    overscroll.locked = false
    overscroll.startX = touch.clientX
    overscroll.startY = touch.clientY
    document.addEventListener('touchmove', onOverscrollTouchMove, { passive: false })
  }, { passive: true })
  document.addEventListener('touchend', endOverscrollGuard, { passive: true })
  document.addEventListener('touchcancel', endOverscrollGuard, { passive: true })

  // ── iOS keyboard frame ─────────────────────────────────────────────
  // Safari keeps the layout viewport (and 100dvh) at full height when the
  // keyboard opens. Track the smaller visual viewport instead, and undo the
  // browser's reveal-pan so the composer stays directly above the keyboard.
  const KEYBOARD_MIN_INSET_PX = 150
  let viewportFrame = 0
  let appliedAppHeight = null
  let baseViewportHeight = 0

  function clearAppHeight() {
    if (appliedAppHeight === null && !document.documentElement.dataset.keyboard) return
    document.documentElement.style.removeProperty('--app-height')
    delete document.documentElement.dataset.keyboard
    appliedAppHeight = null
  }

  function editableFocused() {
    const active = document.activeElement
    return Boolean(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA'))
  }

  function syncAppViewport() {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const atZoom1 = Math.abs(vv.scale - 1) < 0.01
    const focused = editableFocused()
    const height = Math.round(vv.height)
    // In standalone PWAs iOS shrinks innerHeight together with the keyboard,
    // so innerHeight - vv.height is ~0. Remember the tallest viewport seen
    // without an editable focused and compare against it instead.
    if (atZoom1 && !focused && height > baseViewportHeight) baseViewportHeight = height
    const keyboardInset = Math.max(window.innerHeight - vv.height, focused ? baseViewportHeight - vv.height : 0)
    const keyboardOpen = atZoom1 && !app.hidden && keyboardInset > KEYBOARD_MIN_INSET_PX
    const shortOccluder = atZoom1 && !app.hidden && keyboardInset >= 1 && keyboardInset <= KEYBOARD_MIN_INSET_PX

    if (keyboardOpen) {
      const nextHeight = `${Math.round(vv.height)}px`
      if (nextHeight !== appliedAppHeight) {
        root.style.setProperty('--app-height', nextHeight)
        root.dataset.keyboard = 'open'
        appliedAppHeight = nextHeight
      }
    } else {
      clearAppHeight()
    }

    // Only undo a keyboard reveal-pan. Snapping on every scroll event turned
    // an accidental root rubber-band into a visible fight/jitter during the
    // pull instead of letting the overscroll guard prevent it in the first place.
    if (!app.hidden && atZoom1 && !shortOccluder && (focused || keyboardOpen)
      && (window.scrollY !== 0 || vv.offsetTop !== 0)) {
      window.scrollTo(0, 0)
    }
  }

  function scheduleAppViewport() {
    if (viewportFrame) return
    viewportFrame = requestAnimationFrame(() => {
      viewportFrame = 0
      syncAppViewport()
      // A keyboard resize changes the waterfall's height cap after the focus
      // event; re-check the focused field against the new box once it settles.
      requestAnimationFrame(revealWaterfallFocus)
    })
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleAppViewport)
    window.visualViewport.addEventListener('scroll', scheduleAppViewport)
  }
  window.addEventListener('resize', scheduleAppViewport)
  window.addEventListener('scroll', scheduleAppViewport, { passive: true })
  window.addEventListener('orientationchange', () => {
    baseViewportHeight = 0
    scheduleAppViewport()
  })
  input.addEventListener('focus', scheduleAppViewport)
  input.addEventListener('blur', scheduleAppViewport)
  syncAppViewport()

  // ── return from background ─────────────────────────────────────────
  // Mobile browsers freeze or silently drop EventSource while the page is in
  // the background. Re-open the streams on return and keep the reply-fetch
  // loader on screen until the fresh snapshot arrives.
  const RESUME_RECONNECT_MS = 1200
  let pageHiddenAt = document.hidden ? Date.now() : 0
  let lastResumeAt = 0
  function resumeActiveSession() {
    if (app.hidden) return
    pageHiddenAt = 0
    const now = performance.now()
    if (now - lastResumeAt < 600) return
    lastResumeAt = now
    const sessionId = state.currentId
    if (sessionId) {
      closeSessionStream()
      showSessionReload(sessionId, { latest: true })
      openSessionStream(sessionId)
    }
    openGlobalEvents()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pageHiddenAt = Date.now()
      return
    }
    const away = pageHiddenAt ? Date.now() - pageHiddenAt : 0
    pageHiddenAt = 0
    if (away >= RESUME_RECONNECT_MS) resumeActiveSession()
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) resumeActiveSession()
  })

  // ── boot ───────────────────────────────────────────────────────────
  startNetRateMeter()
  setInterval(() => {
    if (document.hidden) return
    if (state.currentId && state.running) refreshProjections()
  }, 3000)
  autosize()
  setConnection(false)
  boot()
})()
