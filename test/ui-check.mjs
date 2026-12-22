// Headless-Edge CDP check for the mobile UI: scroll follow/jump button,
// live caret stability and disclosure preservation. Requires test/dev-server.mjs running.
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const BASE = process.env.DEV_BASE || 'https://127.0.0.1:8799'
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const DEBUG_PORT = Number(process.env.CDP_PORT || 9334)
let failures = 0
function say(...parts) { console.log(parts.join(' ')) }
function check(label, ok, extra = '') {
  if (!ok) failures += 1
  say(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const passwordFile = new URL('../.dev-home/lan-remote/bootstrap.txt', import.meta.url)
const bootstrap = await fsp.readFile(passwordFile, 'utf8')
const password = /password:\s*(.+)/.exec(bootstrap)[1].trim()

const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-edge-'))
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--ignore-certificate-errors', '--disable-extensions',
  `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' })

async function waitJson(url, timeout = 15000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    try { const res = await fetch(url); if (res.ok) return await res.json() } catch {}
    await sleep(150)
  }
  throw new Error('timeout waiting for ' + url)
}
let target
try {
  await waitJson(`http://127.0.0.1:${DEBUG_PORT}/json/version`)
  target = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?${encodeURIComponent(BASE + '/m/')}`, { method: 'PUT' })).json()
} catch (error) {
  say('EDGE SETUP FAILED', error.message)
  edge.kill()
  await fsp.rm(profile, { recursive: true, force: true })
  process.exit(1)
}

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject) })
let callId = 0
const pending = new Map()
const consoleLines = []
ws.addEventListener('message', (event) => {
  let msg
  try { msg = JSON.parse(event.data) } catch { return }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ')
    if (text) consoleLines.push(`[console.${msg.params.type}] ${text}`)
  } else if (msg.method === 'Runtime.exceptionThrown') {
    consoleLines.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`)
  } else if (msg.method === 'Log.entryAdded') {
    consoleLines.push(`[log] ${msg.params.entry?.text}`)
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) reject(new Error(JSON.stringify(msg.error)))
    else resolve(msg.result)
  }
})
function send(method, params = {}) {
  const id = ++callId
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (res.exceptionDetails) {
    throw new Error('eval failed: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text))
  }
  return res.result.value
}
async function waitFor(expression, timeout = 10000, label = expression) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    try { if (await evaluate(expression)) return true } catch {}
    await sleep(60)
  }
  throw new Error('timeout: ' + label)
}
const submitPrompt = (text) => evaluate(`(() => {
  const i = document.getElementById('input');
  i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('composer').requestSubmit(); return true;
})()`)

try {
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  // A shorter viewport makes the snapshot content scrollable.
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 560, deviceScaleFactor: 2, mobile: true })
  await send('Page.navigate', { url: BASE + '/m/' })
  await waitFor(`document.getElementById('loginView') && !document.getElementById('loginView').hidden`, 15000, 'login view')
  await evaluate(`(() => {
    const u = document.getElementById('loginUser'); const p = document.getElementById('loginPass');
    u.value = 'admin'; u.dispatchEvent(new Event('input', { bubbles: true }));
    p.value = ${JSON.stringify(password)}; p.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('loginSubmit').click();
    return true;
  })()`)
  await waitFor(`!document.getElementById('app').hidden && document.querySelectorAll('#stream .msg').length > 0`, 15000, 'app + initial stream')
  await sleep(400)

  const initial = await evaluate(`(() => {
    const c = document.getElementById('chat');
    window.__firstUser = document.querySelector('#stream .msg.user');
    return { top: c.scrollTop, height: c.scrollHeight, client: c.clientHeight, jumpHidden: document.getElementById('jumpLatestWrap').hidden, users: document.querySelectorAll('#stream .msg.user').length };
  })()`)
  check('initial render loaded and scrollable', initial.users >= 1 && initial.height > initial.client, JSON.stringify(initial))

  // ── custom text selection: word-level + handles, native menus off ─────
  const textSelectFlow = await evaluate(`(async () => {
    const stream = document.getElementById('stream');
    const input = document.getElementById('input');
    const findBlock = () => {
      const bubble = [...stream.querySelectorAll('.bubble')].find((el) => el.innerText.trim().length > 0);
      if (bubble) return bubble;
      return [...stream.querySelectorAll('.md p')].find((el) => el.innerText.trim().length > 0) || null;
    };
    const block = findBlock();
    if (!block) return { ok: false };
    block.scrollIntoView({ block: 'center' });
    await new Promise((r) => setTimeout(r, 120));
    const blockText = block.innerText;
    const textWalker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let firstNode = null;
    let lastNode = null;
    while (textWalker.nextNode()) {
      const value = textWalker.currentNode.nodeValue || '';
      if (value.trim().length === 0) continue;
      if (!firstNode) firstNode = textWalker.currentNode;
      lastNode = textWalker.currentNode;
    }
    if (!firstNode) return { ok: false };
    const firstValue = firstNode.nodeValue;
    const firstChar = Math.max(0, firstValue.search(/[^\\s]/));
    const firstCharRange = document.createRange();
    firstCharRange.setStart(firstNode, firstChar);
    firstCharRange.setEnd(firstNode, Math.min(firstValue.length, firstChar + 1));
    const firstRect = firstCharRange.getBoundingClientRect();
    const pressPoint = { x: firstRect.left + Math.max(1, Math.min(4, firstRect.width / 2)), y: firstRect.top + firstRect.height / 2 };
    const lastValue = lastNode.nodeValue;
    const lastCharRange = document.createRange();
    lastCharRange.setStart(lastNode, Math.max(0, lastValue.length - 1));
    lastCharRange.setEnd(lastNode, lastValue.length);
    const lastRect = lastCharRange.getBoundingClientRect();
    const endTarget = { x: lastRect.right - 1, y: lastRect.top + lastRect.height / 2 };
    const bodyUserSelect = getComputedStyle(document.body).userSelect || getComputedStyle(document.body).webkitUserSelect;
    const inputUserSelect = getComputedStyle(input).userSelect || getComputedStyle(input).webkitUserSelect;
    const menuOnText = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    block.dispatchEvent(menuOnText);
    const menuOnInput = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    input.dispatchEvent(menuOnInput);
    const bar = document.getElementById('textSelectBar');
    const layer = document.getElementById('textSelectLayer');
    const makePointer = (type, x, y, id) => new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 51,
      clientX: x, clientY: y, button: 0,
    });
    const longPress = async () => {
      block.dispatchEvent(makePointer('pointerdown', pressPoint.x, pressPoint.y, 51));
      await new Promise((r) => setTimeout(r, 480));
      block.dispatchEvent(makePointer('pointerup', pressPoint.x, pressPoint.y, 51));
    };
    await longPress();
    const barVisible = !bar.hidden;
    const quoteBtn = bar.querySelector('[data-text-action="quote"]');
    const copyBtn = bar.querySelector('[data-text-action="copy"]');
    const quoteVisible = !!quoteBtn && !quoteBtn.hidden;
    const barRect = bar.getBoundingClientRect();
    const barPositioned = barVisible && barRect.width > 0 && barRect.top >= 0 && barRect.bottom <= window.innerHeight + 1
      && barRect.left >= 0 && barRect.right <= window.innerWidth + 1;
    const markCount = layer.querySelectorAll('.text-select-mark').length;
    const handleCount = layer.querySelectorAll('.text-select-handle').length;
    window.__copiedText = '';
    const clipboardStub = { writeText: (text) => { window.__copiedText = text; return Promise.resolve(); } };
    let clipboardStubbed = false;
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboardStub }); clipboardStubbed = true; } catch {}
    if (!clipboardStubbed) {
      try { Object.defineProperty(Object.getPrototypeOf(navigator), 'clipboard', { configurable: true, value: clipboardStub }); } catch {}
    }
    copyBtn.click();
    await new Promise((r) => setTimeout(r, 60));
    const wordText = window.__copiedText;
    const clearedAfterCopy = bar.hidden && layer.childElementCount === 0;
    // second long press, then drag the end handle to extend the selection
    await longPress();
    const endHandle = layer.querySelector('.text-select-handle.end');
    const handleRect = endHandle ? endHandle.getBoundingClientRect() : null;
    if (endHandle && handleRect) {
      const hx = handleRect.left + handleRect.width / 2;
      const hy = handleRect.top + handleRect.height / 2;
      endHandle.dispatchEvent(makePointer('pointerdown', hx, hy, 52));
      endHandle.dispatchEvent(makePointer('pointermove', endTarget.x, endTarget.y, 52));
      endHandle.dispatchEvent(makePointer('pointerup', endTarget.x, endTarget.y, 52));
      await new Promise((r) => setTimeout(r, 60));
    }
    window.__copiedText = '';
    copyBtn.click();
    await new Promise((r) => setTimeout(r, 60));
    const extendedText = window.__copiedText;
    const clearedAfterExtend = bar.hidden;
    // quote the word-level selection
    await longPress();
    const quoteBtn2 = bar.querySelector('[data-text-action="quote"]');
    quoteBtn2.click();
    await new Promise((r) => setTimeout(r, 80));
    const quoted = input.value;
    const inputFocused = document.activeElement === input;
    const chatEl = document.getElementById('chat');
    chatEl.scrollTop = chatEl.scrollHeight;
    chatEl.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 60));
    return {
      ok: true, bodyUserSelect, inputUserSelect,
      nativeMenuBlocked: menuOnText.defaultPrevented,
      nativeMenuAllowedOnInput: menuOnInput.defaultPrevented === false,
      barVisible, quoteVisible, barPositioned, markCount, handleCount,
      wordText,
      wordIsSubBlock: wordText.length > 0 && wordText.length < blockText.length && blockText.includes(wordText),
      clearedAfterCopy,
      extendedText,
      extendedGrew: extendedText.length > wordText.length && blockText.includes(extendedText) && extendedText.length <= blockText.length,
      clearedAfterExtend,
      quoted,
      quotePrefix: quoted.startsWith('> ') && quoted.includes(wordText.trim()),
      selectionClearedAfterQuote: bar.hidden && layer.childElementCount === 0,
      inputFocused,
    };
  })()`)
  check('native text selection and context menu are disabled outside inputs', textSelectFlow.ok
    && textSelectFlow.bodyUserSelect === 'none' && textSelectFlow.inputUserSelect === 'text'
    && textSelectFlow.nativeMenuBlocked === true && textSelectFlow.nativeMenuAllowedOnInput === true,
    JSON.stringify({ body: textSelectFlow.bodyUserSelect, input: textSelectFlow.inputUserSelect,
      blocked: textSelectFlow.nativeMenuBlocked, inputAllowed: textSelectFlow.nativeMenuAllowedOnInput }))
  check('long-press selects a word (not the whole paragraph) with drag handles', textSelectFlow.ok && textSelectFlow.barVisible
    && textSelectFlow.quoteVisible && textSelectFlow.barPositioned && textSelectFlow.markCount >= 1
    && textSelectFlow.handleCount === 2 && textSelectFlow.wordIsSubBlock,
    JSON.stringify({ bar: textSelectFlow.barVisible, quote: textSelectFlow.quoteVisible, positioned: textSelectFlow.barPositioned,
      marks: textSelectFlow.markCount, handles: textSelectFlow.handleCount, word: textSelectFlow.wordText }))
  check('custom copy copies the word selection and clears it', textSelectFlow.wordIsSubBlock && textSelectFlow.clearedAfterCopy,
    JSON.stringify({ copied: textSelectFlow.wordText, cleared: textSelectFlow.clearedAfterCopy }))
  check('dragging the selection handle extends the selected text', textSelectFlow.extendedGrew && textSelectFlow.clearedAfterExtend,
    JSON.stringify({ word: textSelectFlow.wordText, extended: textSelectFlow.extendedText, cleared: textSelectFlow.clearedAfterExtend }))
  check('custom quote inserts the selected fragment as a blockquote', textSelectFlow.quotePrefix
    && textSelectFlow.selectionClearedAfterQuote && textSelectFlow.inputFocused,
    JSON.stringify({ quoted: textSelectFlow.quoted, focused: textSelectFlow.inputFocused, cleared: textSelectFlow.selectionClearedAfterQuote }))
  await evaluate(`(() => {
    const i = document.getElementById('input');
    i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur();
    return true;
  })()`)

  // floating glass dock layout
  const layout = await evaluate(`(() => {
    const dock = document.getElementById('bottomDock');
    const composer = document.getElementById('composer');
    const wrap = composer.parentElement;
    const cs = getComputedStyle(composer);
    const ws = getComputedStyle(wrap);
    const appRect = document.getElementById('app').getBoundingClientRect();
    const chatRect = document.getElementById('chat').getBoundingClientRect();
    const dockRect = dock.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(document.getElementById('stream')).paddingBottom);
    const alphaOf = (color) => { const n = (color.match(/[\\d.]+/g) || []).map(Number); return n.length >= 4 ? n[3] : 1 };
    const r = composer.getBoundingClientRect();
    return {
      docked: [document.getElementById('waterfallBox').parentElement === dock,
        wrap.contains(document.getElementById('turnbar')), wrap.parentElement === dock],
      chatBottom: Math.round(chatRect.bottom), appBottom: Math.round(appRect.bottom),
      dockH: Math.round(dockRect.height), pad: Math.round(pad),
      backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '',
      bgAlpha: alphaOf(cs.backgroundColor), wrapBg: ws.backgroundColor,
      wrapPointer: ws.pointerEvents, composerPointer: cs.pointerEvents,
      composerBottom: Math.round(r.bottom), composerLeft: Math.round(r.left), composerRight: Math.round(r.right),
      appLeft: Math.round(appRect.left), appRight: Math.round(appRect.right),
    };
  })()`)
  check('waterfall, turnbar and composer share the floating dock', layout.docked.every(Boolean), JSON.stringify(layout.docked))
  check('chat extends behind the dock (content can show through glass)', Math.abs(layout.chatBottom - layout.appBottom) <= 1, JSON.stringify({ chatBottom: layout.chatBottom, appBottom: layout.appBottom }))
  check('stream reserves the measured dock height', layout.pad >= layout.dockH + 20, JSON.stringify({ pad: layout.pad, dockH: layout.dockH }))
  check('composer is glass (backdrop blur + translucent background)', /blur/.test(layout.backdrop) && layout.bgAlpha > 0 && layout.bgAlpha < 1, JSON.stringify({ backdrop: layout.backdrop, bgAlpha: layout.bgAlpha }))
  const inboxGlass = await evaluate(`(() => {
    const tray = document.getElementById('inboxTray');
    const item = document.createElement('div');
    item.className = 'inbox-item';
    item.innerHTML = '<span class="inbox-tag">排队</span><div class="inbox-body"><div class="inbox-text">排队测试</div></div>';
    tray.append(item);
    tray.hidden = false;
    const cs = getComputedStyle(item);
    const m = (cs.backgroundColor.match(/[0-9.]+/g) || []).map(Number);
    const alpha = m.length >= 4 ? m[3] : 1;
    const result = {
      bg: cs.backgroundColor, alpha,
      backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '',
      border: cs.borderTopColor, shadow: cs.boxShadow, radius: cs.borderRadius,
    };
    item.remove();
    tray.hidden = true;
    return result;
  })()`)
  check('queue items use the translucent glass material', inboxGlass.alpha > 0 && inboxGlass.alpha < 1
    && /blur/.test(inboxGlass.backdrop) && inboxGlass.shadow !== 'none', JSON.stringify(inboxGlass))
  const attachmentChips = await evaluate(`(async () => {
    const RealXHR = window.XMLHttpRequest;
    window.XMLHttpRequest = class {
      constructor() {
        this.upload = {}; this.status = 200;
        this.responseText = JSON.stringify({ receiptId: 'r-test', image: { receiptId: 'r-test' }, file: { receiptId: 'r-test' } });
      }
      open() {}
      setRequestHeader() {}
      send() { setTimeout(() => { if (this.onload) this.onload(); }, 0); }
      abort() {}
    };
    function select(inputId, file) {
      const input = document.getElementById(inputId);
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const canvas = document.createElement('canvas');
    canvas.width = 240; canvas.height = 600;
    const ctx2d = canvas.getContext('2d');
    ctx2d.fillStyle = '#4a8cff'; ctx2d.fillRect(0, 0, 240, 600);
    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    select('imageInput', new File([pngBlob], 'very-long-photo-name.png', { type: 'image/png' }));
    select('fileInput', new File([new Uint8Array(3072)], 'report-final.pdf', { type: 'application/pdf' }));
    await new Promise((r) => setTimeout(r, 50));
    const chips = [...document.querySelectorAll('#attachmentTray .attachment-chip')].map((chip) => {
      const name = chip.querySelector('.attachment-name');
      const state = chip.querySelector('.attachment-state');
      const fileIcon = chip.querySelector('.attachment-file');
      return {
        image: chip.classList.contains('attachment-image'),
        hasThumb: !!chip.querySelector('.attachment-thumb'),
        hasMeta: !!chip.querySelector('.attachment-meta'),
        nameText: name ? name.textContent : '',
        stateText: state ? state.textContent : '',
        stateVisible: !!state && !state.hidden,
        hasFileIcon: !!fileIcon && !!fileIcon.querySelector('svg'),
        fileLabel: fileIcon ? fileIcon.textContent.trim() : '',
        removeCount: chip.querySelectorAll('.attachment-remove').length,
        chipWidth: Math.round(chip.getBoundingClientRect().width),
        chipText: chip.textContent,
      };
    });
    const thumbBtn = document.querySelector('#attachmentTray .attachment-thumb-btn');
    const thumbClickable = !!thumbBtn;
    const thumbAria = thumbBtn ? thumbBtn.getAttribute('aria-label') : '';
    const chipSrc = document.querySelector('#attachmentTray .attachment-thumb')?.getAttribute('src') || '';
    thumbBtn?.click();
    const preview = document.getElementById('imagePreview');
    const previewImg = document.getElementById('imagePreviewImg');
    if (!previewImg.complete) {
      await new Promise((resolve) => {
        previewImg.addEventListener('load', resolve, { once: true });
        previewImg.addEventListener('error', resolve, { once: true });
      });
    }
    await new Promise((r) => setTimeout(r, 80));
    const viewer = {
      hidden: preview.hidden,
      src: previewImg.getAttribute('src') || '',
      alt: previewImg.alt,
      title: previewImg.title,
    };
    const pointer = (type, id, x, y) => new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 31,
      clientX: x, clientY: y, button: 0,
    });
    // two-finger pinch out -> zoom in
    previewImg.dispatchEvent(pointer('pointerdown', 31, 150, 400));
    previewImg.dispatchEvent(pointer('pointerdown', 32, 250, 400));
    previewImg.dispatchEvent(pointer('pointermove', 31, 100, 400));
    previewImg.dispatchEvent(pointer('pointermove', 32, 300, 400));
    const zoomedTransform = previewImg.style.transform;
    const scaleMatch = /scale\\(([0-9.]+)\\)/.exec(zoomedTransform);
    const scaleValue = scaleMatch ? Number(scaleMatch[1]) : 0;
    previewImg.dispatchEvent(pointer('pointerup', 31, 100, 400));
    previewImg.dispatchEvent(pointer('pointerup', 32, 300, 400));
    // one-finger drag while zoomed pans instead of dismissing
    previewImg.dispatchEvent(pointer('pointerdown', 33, 150, 400));
    previewImg.dispatchEvent(pointer('pointermove', 33, 150, 250));
    const pannedTransform = previewImg.style.transform;
    previewImg.dispatchEvent(pointer('pointerup', 33, 150, 250));
    const panStayedOpen = !preview.hidden && !preview.classList.contains('closing');
    // pinch in -> snaps back to fit
    previewImg.dispatchEvent(pointer('pointerdown', 34, 120, 400));
    previewImg.dispatchEvent(pointer('pointerdown', 35, 320, 400));
    previewImg.dispatchEvent(pointer('pointermove', 34, 200, 400));
    previewImg.dispatchEvent(pointer('pointermove', 35, 240, 400));
    const resetTransformAfterMove = previewImg.style.transform;
    previewImg.dispatchEvent(pointer('pointerup', 34, 200, 400));
    previewImg.dispatchEvent(pointer('pointerup', 35, 240, 400));
    const resetTransform = previewImg.style.transform;
    document.getElementById('imagePreviewClose').click();
    await new Promise((r) => setTimeout(r, 320));
    const viewerHiddenAfterClose = preview.hidden;
    document.querySelectorAll('#attachmentTray .attachment-remove').forEach((b) => b.click());
    window.XMLHttpRequest = RealXHR;
    return {
      chips, thumbClickable, thumbAria, viewer, viewerHiddenAfterClose,
      viewerMatchesChip: viewer.src !== '' && viewer.src === chipSrc,
      zoomedTransform, scaleValue, pannedTransform, panStayedOpen, resetTransformAfterMove, resetTransform,
      trayHiddenAfter: document.getElementById('attachmentTray').hidden,
    };
  })()`)
  const imageChip = attachmentChips.chips.find((c) => c.hasThumb);
  const fileChip = attachmentChips.chips.find((c) => c.hasFileIcon);
  check('image attachment chip shows only the thumbnail (no filename or size text)', !!imageChip && imageChip.image
    && !imageChip.hasMeta && imageChip.nameText === '' && imageChip.chipText.indexOf('very-long') < 0
    && !/[0-9]\s*(B|KB|MB)/.test(imageChip.chipText) && imageChip.chipWidth <= 60
    && imageChip.removeCount === 1, JSON.stringify(attachmentChips))
  check('file attachment chip shows a file icon, filename and size', !!fileChip && fileChip.hasFileIcon
    && fileChip.fileLabel === '' && fileChip.nameText === 'report-final.pdf' && fileChip.stateVisible
    && fileChip.stateText === '3 KB' && fileChip.removeCount === 1, JSON.stringify(attachmentChips))
  check('image attachment thumbnail opens the image viewer', attachmentChips.thumbClickable
    && attachmentChips.thumbAria === '查看图片 very-long-photo-name.png'
    && attachmentChips.viewer.hidden === false && attachmentChips.viewerMatchesChip
    && attachmentChips.viewer.alt === 'very-long-photo-name.png'
    && attachmentChips.viewerHiddenAfterClose === true,
    JSON.stringify({ thumbClickable: attachmentChips.thumbClickable, thumbAria: attachmentChips.thumbAria,
      viewer: attachmentChips.viewer, matches: attachmentChips.viewerMatchesChip, closed: attachmentChips.viewerHiddenAfterClose }))
  check('image preview supports two-finger pinch zoom and pan', attachmentChips.scaleValue > 1.5
    && attachmentChips.zoomedTransform.includes('scale(')
    && attachmentChips.pannedTransform !== attachmentChips.zoomedTransform
    && attachmentChips.panStayedOpen === true && attachmentChips.resetTransform === '',
    JSON.stringify({ scale: attachmentChips.scaleValue, zoomed: attachmentChips.zoomedTransform,
      panned: attachmentChips.pannedTransform, panStayedOpen: attachmentChips.panStayedOpen,
      resetAfterMove: attachmentChips.resetTransformAfterMove, reset: attachmentChips.resetTransform }))
  check('attachment chips are cleaned up after the check', attachmentChips.trayHiddenAfter === true)
  check('composer-wrap is transparent and pass-through', layout.wrapBg === 'rgba(0, 0, 0, 0)' && layout.wrapPointer === 'none' && layout.composerPointer === 'auto', JSON.stringify({ wrapBg: layout.wrapBg, wrapPointer: layout.wrapPointer, composerPointer: layout.composerPointer }))
  check('composer stays centered at the bottom', layout.composerBottom <= layout.appBottom && layout.composerBottom > layout.appBottom - 40
    && layout.composerLeft - layout.appLeft >= 8 && layout.appRight - layout.composerRight >= 8, JSON.stringify(layout))
  const bottomClear = await evaluate(`(() => {
    const stream = document.getElementById('stream');
    const msgs = stream.querySelectorAll('.msg');
    const last = msgs[msgs.length - 1];
    const dockTop = document.getElementById('bottomDock').getBoundingClientRect().top;
    return { lastBottom: last ? Math.round(last.getBoundingClientRect().bottom) : null, dockTop: Math.round(dockTop) };
  })()`)
  check('newest message scrolls clear above the dock', bottomClear.lastBottom !== null && bottomClear.lastBottom <= bottomClear.dockTop + 2, JSON.stringify(bottomClear))

  // floating glass app bar
  const headerLayout = await evaluate(`(() => {
    const bar = document.querySelector('.appbar');
    const cs = getComputedStyle(bar);
    const appRect = document.getElementById('app').getBoundingClientRect();
    const chatRect = document.getElementById('chat').getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const padTop = parseFloat(getComputedStyle(document.getElementById('stream')).paddingTop);
    const alphaOf = (color) => { const n = (color.match(/[\\d.]+/g) || []).map(Number); return n.length >= 4 ? n[3] : 1 };
    return {
      position: cs.position,
      backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '',
      bgAlpha: alphaOf(cs.backgroundColor),
      barHeight: Math.round(barRect.height),
      appTop: Math.round(appRect.top), chatTop: Math.round(chatRect.top),
      padTop: Math.round(padTop),
      inset: getComputedStyle(document.documentElement).getPropertyValue('--header-inset').trim(),
    };
  })()`)
  check('app bar floats at the top as glass', headerLayout.position === 'absolute' && /blur/.test(headerLayout.backdrop) && headerLayout.bgAlpha > 0 && headerLayout.bgAlpha < 1, JSON.stringify(headerLayout))
  check('chat extends behind the glass app bar', Math.abs(headerLayout.chatTop - headerLayout.appTop) <= 1, JSON.stringify({ chatTop: headerLayout.chatTop, appTop: headerLayout.appTop }))
  check('stream reserves the measured app bar height', headerLayout.padTop >= headerLayout.barHeight + 10, JSON.stringify({ padTop: headerLayout.padTop, barHeight: headerLayout.barHeight, inset: headerLayout.inset }))

  // "/" tool button replaces the old inline Goal / Plan toggles
  const tools = await evaluate(`(() => {
    const row = document.querySelector('.composer-row');
    const attach = document.getElementById('composerAttachBtn');
    const slash = document.getElementById('slashBtn');
    const menu = document.getElementById('modeMenu');
    const goal = document.getElementById('goalModeBtn');
    const plan = document.getElementById('planModeBtn');
    const a = attach.getBoundingClientRect(); const s = slash.getBoundingClientRect();
    return {
      slashAfterAttach: slash.previousElementSibling === attach && s.left >= a.right - 1,
      slashLabel: slash.textContent.trim(),
      inlineOldButtonsGone: !row.contains(goal) && !row.contains(plan),
      goalInMenu: menu.contains(goal) && goal.getAttribute('role') === 'menuitemcheckbox',
      planInMenu: menu.contains(plan) && plan.getAttribute('role') === 'menuitemcheckbox',
      menuHidden: menu.hidden,
      goalChecked: goal.getAttribute('aria-checked'),
      planChecked: plan.getAttribute('aria-checked'),
    };
  })()`)
  check('"/" button sits right of the add button', tools.slashAfterAttach && tools.slashLabel === '/', JSON.stringify(tools))
  check('old Goal/Plan buttons moved into the mode menu', tools.inlineOldButtonsGone && tools.goalInMenu && tools.planInMenu && tools.menuHidden, JSON.stringify(tools))

  const modeFlow = await evaluate(`(() => {
    const slash = document.getElementById('slashBtn');
    const menu = document.getElementById('modeMenu');
    const attach = document.getElementById('composerAttachBtn');
    const attachMenu = document.getElementById('composerMenu');
    attach.click();
    slash.click();
    const opened = { menuVisible: !menu.hidden, attachClosed: attachMenu.hidden, expanded: slash.getAttribute('aria-expanded') };
    document.getElementById('goalModeBtn').click();
    const armed = {
      menuClosedAfterPick: menu.hidden,
      trayVisible: !document.getElementById('goalTray').hidden,
      placeholder: document.getElementById('input').placeholder,
    };
    slash.click();
    const checked = document.getElementById('goalModeBtn').getAttribute('aria-checked');
    const desc = document.getElementById('goalModeDesc').textContent;
    document.getElementById('goalModeBtn').click();
    const unarmed = { trayHidden: document.getElementById('goalTray').hidden };
    return { opened, armed, checked, desc, unarmed };
  })()`)
  check('"/" menu opens and closes the attach menu', modeFlow.opened.menuVisible && modeFlow.opened.attachClosed && modeFlow.opened.expanded === 'true', JSON.stringify(modeFlow.opened))
  check('Goal menu option arms the goal mode and closes the menu', modeFlow.armed.menuClosedAfterPick && modeFlow.armed.trayVisible && modeFlow.armed.placeholder.includes('Goal'), JSON.stringify(modeFlow.armed))
  check('Goal menu option reflects armed state', modeFlow.checked === 'true' && modeFlow.desc.includes('武装'), modeFlow.desc)
  check('Goal menu option can be turned off again', modeFlow.unarmed.trayHidden === true)

  // token/context usage meter next to the send button
  const meterInfo = await evaluate(`(() => {
    const meter = document.getElementById('usageMeter');
    const send = document.getElementById('sendBtn');
    const m = meter.getBoundingClientRect(); const s = send.getBoundingClientRect();
    return {
      hidden: meter.hidden,
      leftOfSend: send.previousElementSibling === meter && m.right <= s.left + 1,
      value: document.getElementById('usageMeterValue').textContent,
      aria: meter.getAttribute('aria-label'),
      hasSvg: !!meter.querySelector('svg'),
      oldBarGone: !document.getElementById('usageBar'),
      popHidden: document.getElementById('statsPopover').hidden,
      width: Math.round(m.width), height: Math.round(m.height),
    };
  })()`)
  check('usage meter sits left of the send button (compact)', !meterInfo.hidden && meterInfo.leftOfSend && meterInfo.hasSvg && meterInfo.width <= 36 && meterInfo.height <= 36, JSON.stringify(meterInfo))
  check('usage meter shows the context percentage minimally', meterInfo.value === '38%' && meterInfo.aria.includes('上下文 38%') && meterInfo.aria.includes('tok'), JSON.stringify({ value: meterInfo.value, aria: meterInfo.aria }))
  check('old usage text bar is gone and details start hidden', meterInfo.oldBarGone && meterInfo.popHidden, JSON.stringify({ oldBarGone: meterInfo.oldBarGone, popHidden: meterInfo.popHidden }))

  const meterFlow = await evaluate(`(() => {
    const meter = document.getElementById('usageMeter');
    const pop = document.getElementById('statsPopover');
    const composer = document.getElementById('composer');
    meter.click();
    const p = pop.getBoundingClientRect(); const c = composer.getBoundingClientRect();
    const opened = { visible: !pop.hidden, expanded: meter.getAttribute('aria-expanded'), aboveComposer: p.bottom <= c.top + 1, position: getComputedStyle(pop).position, text: pop.textContent };
    document.getElementById('statsClose').click();
    const closedByButton = pop.hidden && meter.getAttribute('aria-expanded') === 'false';
    meter.click();
    meter.click();
    const closedByToggle = pop.hidden;
    meter.click();
    document.getElementById('chat').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const closedByOutside = pop.hidden;
    return { opened, closedByButton, closedByToggle, closedByOutside };
  })()`)
  check('meter opens a floating details panel above the composer', meterFlow.opened.visible && meterFlow.opened.expanded === 'true' && meterFlow.opened.aboveComposer && meterFlow.opened.position === 'absolute', JSON.stringify({ visible: meterFlow.opened.visible, aboveComposer: meterFlow.opened.aboveComposer, position: meterFlow.opened.position }))
  check('floating details show run and token sections', meterFlow.opened.text.includes('Token 使用') && meterFlow.opened.text.includes('上下文占用'), meterFlow.opened.text.slice(0, 80))
  check('details panel closes via close button, meter toggle and outside tap', meterFlow.closedByButton && meterFlow.closedByToggle && meterFlow.closedByOutside, JSON.stringify({ closedByButton: meterFlow.closedByButton, closedByToggle: meterFlow.closedByToggle, closedByOutside: meterFlow.closedByOutside }))

  // 1. scroll away from bottom -> jump button appears
  await evaluate(`(() => { const c = document.getElementById('chat'); c.scrollTop = 0; c.dispatchEvent(new Event('scroll')); return true })()`)
  await sleep(150)
  const afterScroll = await evaluate(`(() => ({ top: document.getElementById('chat').scrollTop, jumpHidden: document.getElementById('jumpLatestWrap').hidden }))()`)
  check('jump button shows after scrolling up', afterScroll.top < 5 && afterScroll.jumpHidden === false, JSON.stringify(afterScroll))
  const topClear = await evaluate(`(() => {
    const first = document.querySelector('#stream > *');
    const barBottom = document.querySelector('.appbar').getBoundingClientRect().bottom;
    return { firstTop: first ? Math.round(first.getBoundingClientRect().top) : null, barBottom: Math.round(barBottom) };
  })()`)
  check('first content scrolls clear below the glass app bar', topClear.firstTop !== null && topClear.firstTop >= topClear.barBottom - 1, JSON.stringify(topClear))

  // 2. jump back to the latest, then send at the bottom -> auto-follow
  await evaluate(`document.getElementById('jumpLatestBtn').click()`)
  await sleep(150)
  const jumped0 = await evaluate(`(() => { const c = document.getElementById('chat'); return { bottom: c.scrollHeight - c.clientHeight - c.scrollTop, jumpHidden: document.getElementById('jumpLatestWrap').hidden } })()`)
  check('jump button scrolls to bottom and hides', jumped0.bottom <= 2 && jumped0.jumpHidden === true, JSON.stringify(jumped0))

  // open the existing process disclosure before new events arrive
  const opened = await evaluate(`(() => { const d = document.querySelector('#stream .turn-process'); if (!d) return false; d.open = true; return d.open })()`)
  check('open thinking/tool disclosure', opened === true)
  const collapseFlow = await evaluate(`(() => {
    const d = document.querySelector('#stream .turn-process');
    const btns = d.querySelectorAll('.collapse-btn');
    const rows = [...d.querySelectorAll('.collapse-row')];
    const align = rows.map((row) => getComputedStyle(row).justifyContent);
    const style = btns.length ? getComputedStyle(btns[btns.length - 1]) : null;
    const btnRect = btns.length ? btns[btns.length - 1].getBoundingClientRect() : null;
    const rowRect = rows.length ? rows[rows.length - 1].getBoundingClientRect() : null;
    const flat = !!style && style.borderTopWidth === '0px' && style.borderLeftWidth === '0px'
      && (style.backgroundColor === 'rgba(0, 0, 0, 0)' || style.backgroundColor === 'transparent');
    const flushLeft = !!btnRect && !!rowRect && Math.abs(btnRect.left - rowRect.left) <= 1;
    const before = d.open && btns.length >= 2;
    btns[btns.length - 1].click();
    const closed = !d.open;
    d.open = true;
    return { before, closed, btnCount: btns.length, align, flat, flushLeft };
  })()`)
  check('expanded process has collapse buttons that close it', collapseFlow.before && collapseFlow.closed && collapseFlow.btnCount >= 2, JSON.stringify(collapseFlow))
  check('collapse buttons are left-aligned (not centered)', collapseFlow.align.length >= 2
    && collapseFlow.align.every((value) => value === 'flex-start' || value === 'flow-start'), JSON.stringify(collapseFlow.align))
  check('collapse buttons have no outline and sit flush left', collapseFlow.flat && collapseFlow.flushLeft,
    JSON.stringify({ flat: collapseFlow.flat, flushLeft: collapseFlow.flushLeft }))

  const receiptFlow = await evaluate(`(() => {
    const row = document.querySelector('#stream .turn-process .process-receipt');
    if (!row) return { missing: true };
    const summary = row.querySelector('summary');
    if (!summary) return { missing: true, noSummary: true };
    const closedInitially = !row.open;
    summary.click();
    const opened = row.open === true;
    const body = row.querySelector('.receipt-body');
    const labels = body ? [...body.querySelectorAll('.receipt-detail-label')].map((node) => node.textContent) : [];
    const text = body ? body.textContent : '';
    const hasArgs = labels.includes('参数');
    const hasOutput = labels.some((label) => label === '输出' || label === '错误输出');
    const hasClippedText = !!body && body.querySelectorAll('.receipt-pre').length >= 2;
    summary.click();
    const closedAfter = row.open === false;
    return { missing: false, closedInitially, opened, hasArgs, hasOutput, hasClippedText, closedAfter, text: text.slice(0, 300) };
  })()`)
  check('clicking a tool receipt expands a detail preview with args and output',
    !receiptFlow.missing && receiptFlow.closedInitially && receiptFlow.opened && receiptFlow.hasArgs
      && receiptFlow.hasOutput && receiptFlow.hasClippedText && receiptFlow.closedAfter
      && receiptFlow.text.includes('npm run build') && receiptFlow.text.includes('vite'),
    JSON.stringify(receiptFlow))

  const usersBefore = initial.users
  await submitPrompt('测试：回翻保护')
  await waitFor(`document.getElementById('liveBlock') && document.querySelector('#liveBlock .caret')`, 4000, 'live block')
  await waitFor(`document.querySelectorAll('#stream .msg.user').length >= ${usersBefore + 1}`, 4000, 'user message')

  // A tiny upward scroll (smaller than the old 24px stick threshold) must
  // release auto-follow immediately; otherwise chunks snap the view back.
  const smallScroll = await evaluate(`(() => {
    const c = document.getElementById('chat');
    const max = c.scrollHeight - c.clientHeight;
    if (max < 10) return { skipped: true };
    c.scrollTop = max - 5; c.dispatchEvent(new Event('scroll'));
    return { skipped: false, top: c.scrollTop };
  })()`)
  await sleep(140)
  const smallScrollAfter = await evaluate(`(() => {
    const c = document.getElementById('chat');
    return { top: c.scrollTop, gap: c.scrollHeight - c.scrollTop - c.clientHeight };
  })()`)
  check('a slight upward scroll releases auto-follow (no snap-back)', smallScroll.skipped
    || (Math.abs(smallScrollAfter.top - smallScroll.top) <= 1 && smallScrollAfter.gap >= 3), JSON.stringify({ smallScroll, smallScrollAfter }))

  // during streaming scroll up like a user would to read earlier content
  await evaluate(`(() => {
    const c = document.getElementById('chat');
    window.__caret = document.querySelector('#liveBlock .caret');
    window.__liveBlock = document.getElementById('liveBlock');
    c.scrollTop = 0; c.dispatchEvent(new Event('scroll')); return true;
  })()`)
  await sleep(120)
  const live1 = await evaluate(`(() => ({
    top: document.getElementById('chat').scrollTop,
    jumpHidden: document.getElementById('jumpLatestWrap').hidden,
    caretCount: document.querySelectorAll('#stream .caret').length,
    text: document.getElementById('liveText').textContent,
    reasoning: document.getElementById('liveReasoning').textContent,
  }))()`)
  await sleep(180)
  const live2 = await evaluate(`(() => ({
    sameCaret: document.querySelector('#liveBlock .caret') === window.__caret,
    sameBlock: document.getElementById('liveBlock') === window.__liveBlock,
    caretCount: document.querySelectorAll('#stream .caret').length,
    text: document.getElementById('liveText').textContent,
    reasoning: document.getElementById('liveReasoning').textContent,
    top: document.getElementById('chat').scrollTop,
    jumpHidden: document.getElementById('jumpLatestWrap').hidden,
    sameFirstUser: document.querySelector('#stream .msg.user') === window.__firstUser,
  }))()`)
  check('scroll stays up after user scrolls during streaming', live1.top < 5 && live2.top < 5, JSON.stringify({ live1, live2 }))
  check('jump button visible while scrolled up during streaming', live1.jumpHidden === false && live2.jumpHidden === false)
  const floatingBar = await evaluate(`(() => {
    const turnbar = document.getElementById('turnbar');
    const jump = document.getElementById('jumpLatestWrap');
    const t = turnbar.getBoundingClientRect(); const j = jump.getBoundingClientRect();
    const cs = getComputedStyle(turnbar);
    const overlap = !(j.right <= t.left || j.left >= t.right || j.bottom <= t.top || j.top >= t.bottom);
    return {
      turnbarVisible: !turnbar.hidden, jumpVisible: !jump.hidden,
      turnbar: { l: Math.round(t.left), r: Math.round(t.right), w: Math.round(t.width), h: Math.round(t.height) },
      jump: { l: Math.round(j.left), r: Math.round(j.right), w: Math.round(j.width) },
      radius: cs.borderRadius, overlap,
      hasLabel: !!document.getElementById('turnLabel'),
      text: turnbar.textContent,
      spinnerVisible: getComputedStyle(document.getElementById('turnSpinner')).display !== 'none',
      stopInBar: document.getElementById('turnbar').querySelector('.stop-btn') !== null,
      sendStops: document.getElementById('sendBtn').classList.contains('stop'),
      sendLabel: document.getElementById('sendBtn').getAttribute('aria-label'),
    };
  })()`)
  check('running/stop is a compact floating pill (no full-width strip)', floatingBar.turnbarVisible && floatingBar.radius === '999px' && floatingBar.turnbar.w < 260, JSON.stringify(floatingBar))
  check('running status pill shows only the spinner (no stop button, no 运行中 text)', floatingBar.hasLabel === false
    && !floatingBar.text.includes('运行中') && floatingBar.spinnerVisible && !floatingBar.stopInBar, JSON.stringify(floatingBar))
  check('empty input while running turns the send button into stop', floatingBar.sendStops && floatingBar.sendLabel === '停止', JSON.stringify({ sendStops: floatingBar.sendStops, sendLabel: floatingBar.sendLabel }))
  const primaryToggle = await evaluate(`(() => {
    const input = document.getElementById('input');
    const send = document.getElementById('sendBtn');
    const snapshot = () => ({
      stop: send.classList.contains('stop'), label: send.getAttribute('aria-label'), type: send.type,
      disabled: send.disabled, mode: send.dataset.mode ?? '', icon: !!send.querySelector('svg rect'),
    });
    const before = snapshot();
    input.value = '测试'; input.dispatchEvent(new Event('input', { bubbles: true }));
    const typed = snapshot();
    input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));
    const cleared = snapshot();
    return { before, typed, cleared };
  })()`)
  check('typing restores the send button and clearing returns to stop', primaryToggle.before.stop && primaryToggle.before.icon
    && !primaryToggle.typed.stop && primaryToggle.typed.label === '发送' && primaryToggle.typed.type === 'submit'
    && primaryToggle.cleared.stop && primaryToggle.cleared.label === '停止' && primaryToggle.cleared.type === 'button'
    && primaryToggle.cleared.icon, JSON.stringify(primaryToggle))
  check('jump-latest and running/stop pills do not overlap horizontally', floatingBar.jumpVisible && floatingBar.overlap === false, JSON.stringify(floatingBar))
  check('streaming caret is the same DOM node across chunks', live2.sameCaret === true && live2.sameBlock === true && live2.caretCount === 1 && live1.caretCount === 1)
  const caretStyle = await evaluate(`(() => { const c = getComputedStyle(document.querySelector('#liveBlock .caret')); return { name: c.animationName, duration: c.animationDuration, display: c.display } })()`)
  check('caret keeps blinking via CSS animation', caretStyle.name === 'caretblink' && caretStyle.display !== 'none', JSON.stringify(caretStyle))
  check('streaming text/reasoning updates in place', live2.text.length >= live1.text.length && live2.reasoning.length >= live1.reasoning.length)
  check('existing DOM nodes reused (no full refresh)', live2.sameFirstUser === true)
  const liveCollapse = await evaluate(`(() => {
    const d = document.querySelector('#liveBlock details.reasoning');
    if (!d) return null;
    d.open = true;
    const btn = d.querySelector('.collapse-btn');
    const had = !!btn;
    if (btn) btn.click();
    const closed = !d.open;
    const chat = document.getElementById('chat');
    chat.scrollTop = 0; chat.dispatchEvent(new Event('scroll'));
    return { had, closed, btnCount: d.querySelectorAll('.collapse-btn').length };
  })()`)
  check('live thinking disclosure has a working collapse button', liveCollapse && liveCollapse.had && liveCollapse.closed && liveCollapse.btnCount === 1, JSON.stringify(liveCollapse))
  const stacking = await evaluate(`(() => {
    const turnbar = document.getElementById('turnbar');
    const composer = document.getElementById('composer');
    const t = turnbar.getBoundingClientRect(); const c = composer.getBoundingClientRect();
    return { turnbarHidden: turnbar.hidden, turnbarBottom: Math.round(t.bottom), composerTop: Math.round(c.top) };
  })()`)
  check('running bar stacks above the composer without overlapping', stacking.turnbarHidden || stacking.turnbarBottom <= stacking.composerTop + 1, JSON.stringify(stacking))

  // wait for turn end
  await waitFor(`!document.getElementById('liveBlock')`, 6000, 'turn end')
  await sleep(200)
  const done = await evaluate(`(() => ({
    top: document.getElementById('chat').scrollTop,
    jumpHidden: document.getElementById('jumpLatestWrap').hidden,
    caretCount: document.querySelectorAll('#stream .caret').length,
    sameFirstUser: document.querySelector('#stream .msg.user') === window.__firstUser,
    firstProcessOpen: document.querySelectorAll('#stream .turn-process')[0]?.open === true,
  }))()`)
  check('scroll stays put after reply finishes', done.top < 5, JSON.stringify(done))
  check('jump button remains visible after reply', done.jumpHidden === false)
  check('no live caret left after reply', done.caretCount === 0)
  check('disclosure stays open after whole turn (no collapse on refresh)', done.firstProcessOpen === true)
  check('first user node still reused after whole turn', done.sameFirstUser === true)

  const doneReminder = await evaluate(`(() => {
    const turnbar = document.getElementById('turnbar');
    const doneIcon = document.getElementById('turnDoneIcon');
    const spinner = document.getElementById('turnSpinner');
    const send = document.getElementById('sendBtn');
    return {
      hidden: turnbar.hidden, doneClass: turnbar.classList.contains('done'),
      iconVisible: doneIcon ? getComputedStyle(doneIcon).display !== 'none' : false,
      spinnerVisible: spinner ? getComputedStyle(spinner).display !== 'none' : false,
      sendStops: send.classList.contains('stop'),
      iconColor: doneIcon ? getComputedStyle(doneIcon).color : '',
      green: (() => {
        if (!doneIcon) return false;
        const n = (getComputedStyle(doneIcon).color.match(/[0-9]+/g) || []).map(Number);
        return n.length >= 3 && n[1] > n[0] && n[1] > n[2];
      })(),
      text: turnbar.textContent,
      aria: turnbar.getAttribute('aria-label'),
    };
  })()`)
  check('completed reply shows a green check reminder when focus is away', !doneReminder.hidden && doneReminder.doneClass
    && doneReminder.iconVisible && doneReminder.green && !doneReminder.spinnerVisible && !doneReminder.sendStops
    && !doneReminder.text.includes('运行中') && doneReminder.text !== '', JSON.stringify(doneReminder))

  // 3. jump to latest again, then a new reply must auto-follow while at bottom
  await evaluate(`document.getElementById('jumpLatestBtn').click()`)
  await sleep(150)
  const afterJump = await evaluate(`(() => {
    const turnbar = document.getElementById('turnbar');
    return { hidden: turnbar.hidden, done: turnbar.classList.contains('done') };
  })()`)
  check('returning to the latest reply clears the reminder indicator', afterJump.hidden === true && afterJump.done === false, JSON.stringify(afterJump))
  await submitPrompt('测试：跟随到底部')
  await waitFor(`document.querySelectorAll('#stream .msg.user').length >= ${usersBefore + 2}`, 4000, 'second user message')
  await waitFor(`document.getElementById('liveBlock')`, 4000, 'second live block')
  await sleep(150)
  const follow = await evaluate(`(() => { const c = document.getElementById('chat'); return { bottom: c.scrollHeight - c.clientHeight - c.scrollTop, jumpHidden: document.getElementById('jumpLatestWrap').hidden, sameCaret: !!document.querySelector('#liveBlock .caret') } })()`)
  check('auto-follows when user stays at bottom', follow.bottom <= 2 && follow.jumpHidden === true && follow.sameCaret === true, JSON.stringify(follow))
  await waitFor(`!document.getElementById('liveBlock')`, 6000, 'second turn end')
  await sleep(220)
  const atBottomDone = await evaluate(`(() => {
    const turnbar = document.getElementById('turnbar');
    return { hidden: turnbar.hidden, done: turnbar.classList.contains('done') };
  })()`)
  check('no reminder shown when the reply finished while at the latest reply', atBottomDone.hidden === true && atBottomDone.done === false, JSON.stringify(atBottomDone))

  // 4. answer-completed signal -> unread badge -> opening shows "正在加载最新回复"
  await evaluate(`document.querySelector('.session-item[data-id="s2"]')?.click()`)
  await waitFor(`document.querySelector('#stream .empty h2')?.textContent === '开始对话'`, 6000, 's2 loaded')
  await sleep(200)
  const signalRes = await fetch('http://127.0.0.1:8798/reply?sessionId=s1')
  check('dev control emitted reply signal', signalRes.ok)
  await waitFor(`document.querySelector('.session-item[data-id="s1"] .s-meta')?.textContent.includes('新回复')`, 3000, 'unread badge')
  check('unread badge shown for signalled session', true)
  const loadingTitle = await evaluate(`(() => {
    const button = document.querySelector('.session-item[data-id="s1"]');
    button.click();
    return document.querySelector('.loading-state h2')?.textContent ?? '';
  })()`)
  check('opening signalled session shows latest-reply loading text', loadingTitle === '正在加载最新回复', loadingTitle)
  await waitFor(`!document.querySelector('.loading-state') && document.querySelectorAll('#stream .msg').length > 0`, 6000, 's1 snapshot loaded')
  const afterLatest = await evaluate(`(() => ({
    badge: !!document.querySelector('.session-item[data-id="s1"] .s-meta')?.textContent.includes('新回复'),
    stored: localStorage.getItem('dsh-pending-replies') || '',
    loading: !!document.querySelector('.loading-state'),
  }))()`)
  check('pending marker cleared after snapshot', afterLatest.badge === false && !afterLatest.stored.includes('"s1"') && afterLatest.loading === false, JSON.stringify(afterLatest))

  // 5. current session with live stream: the signal is ignored (stream delivers it)
  await sleep(250)
  await fetch('http://127.0.0.1:8798/reply?sessionId=s1')
  await sleep(300)
  const liveSignal = await evaluate(`(() => ({
    badge: !!document.querySelector('.session-item[data-id="s1"] .s-meta')?.textContent.includes('新回复'),
    stored: localStorage.getItem('dsh-pending-replies') || '',
  }))()`)
  check('signal for the open live stream is not queued', liveSignal.badge === false && !liveSignal.stored.includes('"s1"'), JSON.stringify(liveSignal))

  // ── standalone-PWA keyboard simulation ──────────────────────────────
  const keyboardSim = await evaluate(`(async () => {
    const real = window.visualViewport;
    const H = real.height;
    const ihDesc = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    const fake = Object.create(real);
    let fakeHeight = H;
    Object.defineProperty(fake, 'height', { configurable: true, get: () => fakeHeight });
    Object.defineProperty(fake, 'scale', { configurable: true, get: () => 1 });
    Object.defineProperty(fake, 'offsetTop', { configurable: true, get: () => 0 });
    let overridden = true;
    try {
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: fake });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: H });
    } catch { overridden = false }
    const input = document.getElementById('input');
    const wrap = document.querySelector('.composer-wrap');
    let open = null; let closed = null;
    if (overridden) {
      input.focus();
      fakeHeight = H - 300;
      // Standalone PWA: innerHeight shrinks together with the keyboard (diff ~0)
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: H - 300 });
      window.dispatchEvent(new Event('resize'));
      await new Promise((r) => setTimeout(r, 150));
      open = {
        kb: document.documentElement.dataset.keyboard || '',
        pad: getComputedStyle(wrap).paddingBottom,
        appHeight: document.documentElement.style.getPropertyValue('--app-height'),
      };
      fakeHeight = H;
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: H });
      input.blur();
      window.dispatchEvent(new Event('resize'));
      await new Promise((r) => setTimeout(r, 150));
      closed = {
        kb: document.documentElement.dataset.keyboard || '',
        pad: getComputedStyle(wrap).paddingBottom,
      };
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: real });
      if (ihDesc) Object.defineProperty(window, 'innerHeight', ihDesc);
      window.dispatchEvent(new Event('resize'));
    } else {
      // Fallback: verify the CSS rule only via the data attribute.
      document.documentElement.dataset.keyboard = 'open';
      const kbPad = getComputedStyle(wrap).paddingBottom;
      delete document.documentElement.dataset.keyboard;
      open = { kb: 'css-only', pad: kbPad, appHeight: '' };
      closed = { kb: '', pad: getComputedStyle(wrap).paddingBottom };
    }
    return { overridden, open, closed };
  })()`)
  if (keyboardSim.overridden) {
    check('standalone keyboard detection marks keyboard open', keyboardSim.open.kb === 'open' && /px$/.test(keyboardSim.open.appHeight), JSON.stringify(keyboardSim.open))
    check('keyboard-open composer sits 4px above the IME bar', keyboardSim.open.pad === '4px', JSON.stringify(keyboardSim.open))
    check('keyboard close restores the safe-area padding', keyboardSim.closed.kb === '' && keyboardSim.closed.pad !== '4px', JSON.stringify(keyboardSim.closed))
  } else {
    check('keyboard-open CSS shrinks composer gap to 4px (CSS-only fallback)', keyboardSim.open.pad === '4px', JSON.stringify(keyboardSim))
  }

  // ── model switching (synced with the DSH instance) ──────────────────
  const modelState = await evaluate(`(() => {
    const chip = document.getElementById('modelChip');
    const row = document.querySelector('.composer-row');
    return {
      visible: chip && !chip.hidden && row.contains(chip),
      label: document.getElementById('modelChipLabel').textContent,
      beforeMeter: chip.nextElementSibling?.id === 'usageMeter',
    };
  })()`)
  check('model chip shows the current DSH model in the composer row', modelState.visible && modelState.label === 'DeepSeek Chat', JSON.stringify(modelState))

  const modelSheetOpen = await evaluate(`(async () => {
    document.getElementById('modelChip').click();
    await new Promise((r) => setTimeout(r, 120));
    const sheet = document.getElementById('modelSheet');
    return {
      visible: !sheet.hidden,
      groups: [...sheet.querySelectorAll('.model-group-title')].map((n) => n.textContent),
      options: [...sheet.querySelectorAll('.model-option .model-option-name')].map((n) => n.textContent),
      current: sheet.querySelectorAll('.model-option.current').length,
    };
  })()`)
  check('model sheet lists provider groups and the current model', modelSheetOpen.visible
    && modelSheetOpen.groups.includes('DeepSeek') && modelSheetOpen.groups.includes('OpenAI')
    && modelSheetOpen.options.includes('DeepSeek Chat') && modelSheetOpen.options.includes('DeepSeek Reasoner')
    && modelSheetOpen.current === 1, JSON.stringify(modelSheetOpen))

  const modelEffortView = await evaluate(`(() => {
    const sheet = document.getElementById('modelSheet');
    const reasoner = [...sheet.querySelectorAll('.model-option')].find((b) => b.dataset.modelId === 'deepseek-reasoner');
    reasoner.click();
    return {
      head: sheet.querySelector('.model-pick-title')?.textContent,
      efforts: [...sheet.querySelectorAll('.model-option .model-option-name')].map((n) => n.textContent),
    };
  })()`)
  check('models with reasoning efforts open the effort chooser', modelEffortView.head === 'DeepSeek Reasoner'
    && modelEffortView.efforts.length === 3 && modelEffortView.efforts.some((text) => text.includes('默认')), JSON.stringify(modelEffortView))

  const modelPick = await evaluate(`(async () => {
    const sheet = document.getElementById('modelSheet');
    const high = [...sheet.querySelectorAll('.model-option')].find((b) => b.querySelector('.model-option-name')?.textContent === '高');
    high.click();
    await new Promise((r) => setTimeout(r, 400));
    return {
      sheetHidden: sheet.hidden,
      chipLabel: document.getElementById('modelChipLabel').textContent,
    };
  })()`)
  check('choosing a model and effort closes the sheet and updates the chip', modelPick.sheetHidden && modelPick.chipLabel === 'DeepSeek Reasoner', JSON.stringify(modelPick))

  const callsAfterModel = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const selectCall = [...callsAfterModel.calls].reverse().find((c) => c.kind === 'selectModel')
  check('model selection reaches DSH selectModel with the reasoning effort', selectCall?.request?.sessionId === 's1'
    && selectCall?.request?.provider === 'deepseek' && selectCall?.request?.model === 'deepseek-reasoner'
    && selectCall?.request?.reasoningEffort === 'high', JSON.stringify(selectCall))

  // A model change made by the DSH desktop must reach the remote UI live.
  await fetch('http://127.0.0.1:8798/dsh-model?provider=openai&model=gpt-x')
  let syncedChip = { label: '', title: '' }
  for (let i = 0; i < 15; i++) {
    await sleep(120)
    syncedChip = await evaluate(`(() => ({ label: document.getElementById('modelChipLabel').textContent, title: document.getElementById('modelChip').title }))()`)
    if (syncedChip.label === 'GPT-X') break
  }
  check('desktop model change propagates to the remote chip via the DSH control stream', syncedChip.label === 'GPT-X', JSON.stringify(syncedChip))

  const modelPickFlat = await evaluate(`(async () => {
    document.getElementById('modelChip').click();
    await new Promise((r) => setTimeout(r, 120));
    const sheet = document.getElementById('modelSheet');
    const option = [...sheet.querySelectorAll('.model-option')].find((b) => b.dataset.modelId === 'gpt-x');
    option.click();
    await new Promise((r) => setTimeout(r, 400));
    return { sheetHidden: sheet.hidden, chipLabel: document.getElementById('modelChipLabel').textContent };
  })()`)
  const callsAfterFlat = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const flatCall = [...callsAfterFlat.calls].reverse().find((c) => c.kind === 'selectModel')
  check('models without reasoning efforts switch directly', modelPickFlat.sheetHidden && modelPickFlat.chipLabel === 'GPT-X'
    && flatCall?.request?.provider === 'openai' && flatCall?.request?.model === 'gpt-x'
    && flatCall?.request?.reasoningEffort === undefined, JSON.stringify({ modelPickFlat, flatCall: flatCall?.request }))

  // ── sidebar workspace management (synced with the DSH instance) ─────
  const drawerTools = await evaluate(`(async () => {
    document.getElementById('menuBtn').click();
    await new Promise((r) => setTimeout(r, 300));
    const newChat = document.getElementById('newChatBtn');
    const newWs = document.getElementById('newWorkspaceBtn');
    const row = document.querySelector('.drawer-tools-row');
    const search = row.querySelector('.search');
    const c = newChat.getBoundingClientRect(); const w = newWs.getBoundingClientRect(); const s = search.getBoundingClientRect();
    return {
      drawerOpen: document.getElementById('drawer').classList.contains('open'),
      sameRow: row.contains(newChat) && row.contains(newWs) && row.contains(search),
      chatLabel: newChat.getAttribute('aria-label'),
      wsLabel: newWs.getAttribute('aria-label'),
      compact: c.width <= 46 && c.height <= 46 && w.width <= 46 && w.height <= 46,
      aligned: Math.abs(c.top - s.top) <= 2 && Math.abs(w.top - s.top) <= 2,
      wsVisible: !newWs.hidden,
      groups: [...document.querySelectorAll('#sessionList .ws-section .ws-name')].map((n) => n.textContent),
    };
  })()`)
  check('drawer has compact new-chat and new-workspace buttons in the search row', drawerTools.drawerOpen && drawerTools.sameRow
    && drawerTools.compact && drawerTools.aligned && drawerTools.chatLabel === '新建对话' && drawerTools.wsLabel === '新建工作区'
    && drawerTools.wsVisible, JSON.stringify(drawerTools))
  check('sidebar groups sessions under DSH workspaces', drawerTools.groups.includes('DshLink') && drawerTools.groups.includes('文档'), JSON.stringify(drawerTools.groups))

  const groupedSessions = await evaluate(`(() => [...document.querySelectorAll('#sessionList .ws-section')].map((section) => ({
    name: section.querySelector('.ws-name')?.textContent,
    sessions: [...section.querySelectorAll('.session-item')].map((b) => b.dataset.id),
  })))()`)
  check('workspace groups list their own sessions', groupedSessions.some((group) => group.name === 'DshLink' && group.sessions.includes('s1'))
    && groupedSessions.some((group) => group.name === '文档' && group.sessions.includes('s2')), JSON.stringify(groupedSessions))

  const wsCollapseFlow = await evaluate(`(() => {
    const find = (name) => [...document.querySelectorAll('#sessionList .ws-toggle')].find((b) => b.querySelector('.ws-name')?.textContent === name);
    find('DshLink').click();
    const collapsed = !!document.querySelector('#sessionList .ws-section.collapsed');
    const visible = [...document.querySelectorAll('#sessionList .session-item')].map((b) => b.dataset.id);
    find('DshLink').click();
    const expanded = [...document.querySelectorAll('#sessionList .session-item')].map((b) => b.dataset.id);
    return { collapsed, visible, expanded };
  })()`)
  check('workspace groups collapse and expand', wsCollapseFlow.collapsed && !wsCollapseFlow.visible.includes('s1')
    && wsCollapseFlow.expanded.includes('s1') && wsCollapseFlow.expanded.includes('s2'), JSON.stringify(wsCollapseFlow))

  const wsCreate = await evaluate(`(async () => {
    window.prompt = () => 'C:\\\\work\\\\remote-demo';
    document.getElementById('newWorkspaceBtn').click();
    await new Promise((r) => setTimeout(r, 700));
    return {
      groups: [...document.querySelectorAll('#sessionList .ws-section .ws-name')].map((n) => n.textContent),
      hint: document.getElementById('drawerHint').textContent,
    };
  })()`)
  const callsAfterWs = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const wsCreateCall = [...callsAfterWs.calls].reverse().find((c) => c.kind === 'workspaceCreate')
  check('new-workspace button creates a DSH workspace and lists it in the sidebar', wsCreate.groups.includes('remote-demo')
    && wsCreateCall?.path === 'C:\\work\\remote-demo', JSON.stringify({ wsCreate, wsCreateCall }))

  const wsRename = await evaluate(`(async () => {
    const find = (name) => [...document.querySelectorAll('#sessionList .ws-section')].find((s) => s.querySelector('.ws-name')?.textContent === name);
    find('remote-demo').querySelector('[data-ws-menu]').click();
    await new Promise((r) => setTimeout(r, 80));
    const menuSection = find('remote-demo');
    const menuEl = menuSection.querySelector('.ws-menu');
    const menuVisible = !!menuEl;
    const menuWidth = menuEl ? Math.round(menuEl.getBoundingClientRect().width) : 0;
    const menuFont = menuEl ? parseFloat(getComputedStyle(menuEl.querySelector('.ws-menu-item')).fontSize) : 0;
    const triggerRect = menuSection.querySelector('[data-ws-menu]').getBoundingClientRect();
    const menuRect = menuEl ? menuEl.getBoundingClientRect() : null;
    const anchoredUnderButton = Boolean(menuRect) && menuRect.top >= triggerRect.bottom - 1 && menuRect.top - triggerRect.bottom <= 12
      && Math.abs(menuRect.right - triggerRect.right) <= 2;
    const menuPosition = menuEl ? getComputedStyle(menuEl).position : '';
    window.prompt = () => '远程演示工作区';
    menuSection.querySelector('[data-ws-rename]').click();
    await new Promise((r) => setTimeout(r, 700));
    return { menuVisible, menuWidth, menuFont, anchoredUnderButton, menuPosition, groups: [...document.querySelectorAll('#sessionList .ws-section .ws-name')].map((n) => n.textContent) };
  })()`)
  check('workspace menu renames a workspace in the sidebar', wsRename.menuVisible && wsRename.groups.includes('远程演示工作区'), JSON.stringify(wsRename))
  check('expanded workspace menu is compact (narrow container, smaller text)', wsRename.menuWidth > 0 && wsRename.menuWidth <= 200 && wsRename.menuFont <= 11.5,
    JSON.stringify({ width: wsRename.menuWidth, font: wsRename.menuFont }))
  check('expanded workspace menu opens below the button, right-aligned to it', wsRename.anchoredUnderButton && wsRename.menuPosition === 'absolute',
    JSON.stringify({ anchoredUnderButton: wsRename.anchoredUnderButton, position: wsRename.menuPosition }))

  const wsDelete = await evaluate(`(async () => {
    const find = (name) => [...document.querySelectorAll('#sessionList .ws-section')].find((s) => s.querySelector('.ws-name')?.textContent === name);
    find('远程演示工作区').querySelector('[data-ws-menu]').click();
    await new Promise((r) => setTimeout(r, 80));
    window.confirm = () => true;
    find('远程演示工作区').querySelector('[data-ws-delete]').click();
    await new Promise((r) => setTimeout(r, 700));
    return { groups: [...document.querySelectorAll('#sessionList .ws-section .ws-name')].map((n) => n.textContent) };
  })()`)
  check('workspace menu deletes a workspace from the sidebar', !wsDelete.groups.includes('远程演示工作区'), JSON.stringify(wsDelete))

  // A workspace rename made by the DSH desktop must reach the remote UI live.
  await fetch('http://127.0.0.1:8798/dsh-workspace?id=w2&title=' + encodeURIComponent('文档（桌面改名）'))
  await sleep(450)
  const wsSynced = await evaluate(`(() => ({ groups: [...document.querySelectorAll('#sessionList .ws-section .ws-name')].map((n) => n.textContent) }))()`)
  check('desktop workspace rename propagates to the sidebar', wsSynced.groups.includes('文档（桌面改名）'), JSON.stringify(wsSynced))

  const wsNewChat = await evaluate(`(async () => {
    const button = document.querySelector('#sessionList [data-ws-new="w1"]');
    button.click();
    await new Promise((r) => setTimeout(r, 500));
    return { drawerOpen: document.getElementById('drawer').classList.contains('open') };
  })()`)
  const callsAfterWsNew = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const wsNewCall = [...callsAfterWsNew.calls].reverse().find((c) => c.kind === 'create')
  check('per-workspace + starts a new chat in that workspace', wsNewCall?.request?.workspaceId === 'w1' && !wsNewChat.drawerOpen,
    JSON.stringify({ wsNewChat, request: wsNewCall?.request }))

  const topNewChat = await evaluate(`(async () => {
    document.getElementById('menuBtn').click();
    await new Promise((r) => setTimeout(r, 250));
    document.getElementById('newChatBtn').click();
    await new Promise((r) => setTimeout(r, 500));
    return { drawerOpen: document.getElementById('drawer').classList.contains('open') };
  })()`)
  const callsAfterTop = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const topCall = [...callsAfterTop.calls].reverse().find((c) => c.kind === 'create')
  check('top new-chat button creates in the current session workspace', topCall?.request?.workspaceId === 'w1' && !topNewChat.drawerOpen,
    JSON.stringify({ topNewChat, request: topCall?.request }))

  // ── per-session more menu: rename & archive (synced with DSH) ────────
  const sessionMenu = await evaluate(`(async () => {
    document.getElementById('menuBtn').click();
    await new Promise((r) => setTimeout(r, 300));
    const row = [...document.querySelectorAll('#sessionList .session-row')].find((r) => r.querySelector('.session-item')?.dataset.id === 's1');
    const more = row?.querySelector('.session-more');
    more?.click();
    await new Promise((r) => setTimeout(r, 80));
    const openRow = [...document.querySelectorAll('#sessionList .session-row')].find((r) => r.querySelector('.session-item')?.dataset.id === 's1');
    const menu = openRow?.querySelector('.session-menu');
    const trigger = openRow?.querySelector('.session-more');
    const items = menu ? [...menu.querySelectorAll('.session-menu-item')].map((n) => n.textContent) : [];
    let anchored = false;
    if (menu && trigger) {
      const m = menu.getBoundingClientRect(); const t = trigger.getBoundingClientRect();
      anchored = m.top >= t.bottom - 1 && m.top - t.bottom <= 12 && Math.abs(m.right - t.right) <= 2;
    }
    return { hasMore: !!more, menuVisible: !!menu, items, anchored, position: menu ? getComputedStyle(menu).position : '' };
  })()`)
  check('session rows have a more button with rename and archive options', sessionMenu.hasMore && sessionMenu.menuVisible
    && sessionMenu.items.includes('重命名') && sessionMenu.items.includes('归档'), JSON.stringify(sessionMenu))
  check('session menu opens below its button', sessionMenu.anchored && sessionMenu.position === 'absolute',
    JSON.stringify({ anchored: sessionMenu.anchored, position: sessionMenu.position }))

  const sessionRename = await evaluate(`(async () => {
    window.prompt = () => '会话重命名测试';
    document.querySelector('#sessionList [data-session-rename="s1"]')?.click();
    await new Promise((r) => setTimeout(r, 600));
    return {
      title: [...document.querySelectorAll('#sessionList .session-item')].find((b) => b.dataset.id === 's1')?.querySelector('.s-title')?.textContent,
      headerTitle: document.getElementById('sessionTitle').textContent,
    };
  })()`)
  const callsAfterRename = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const renameCall = [...callsAfterRename.calls].reverse().find((c) => c.kind === 'rename')
  check('session menu renames the session and syncs the title with DSH', sessionRename.title === '会话重命名测试'
    && sessionRename.headerTitle === '会话重命名测试' && renameCall?.request?.sessionId === 's1'
    && renameCall?.request?.title === '会话重命名测试', JSON.stringify({ sessionRename, rename: renameCall?.request }))

  const sessionArchive = await evaluate(`(async () => {
    const findRow = () => [...document.querySelectorAll('#sessionList .session-row')].find((r) => r.querySelector('.session-item')?.dataset.id === 's1');
    findRow()?.querySelector('.session-more')?.click();
    await new Promise((r) => setTimeout(r, 80));
    const button = document.querySelector('#sessionList [data-session-archive="s1"]');
    const label = button?.textContent;
    button?.click();
    await new Promise((r) => setTimeout(r, 600));
    const sections = [...document.querySelectorAll('#sessionList .ws-section')].map((s) => ({
      name: s.querySelector('.ws-name')?.textContent,
      ids: [...s.querySelectorAll('.session-item')].map((b) => b.dataset.id),
    }));
    const archivedSection = sections.find((s) => s.name === '已归档');
    const dshLink = sections.find((s) => s.name === 'DshLink');
    return { label, archivedHasS1: !!archivedSection && archivedSection.ids.includes('s1'),
      dshLinkHasS1: !!dshLink && dshLink.ids.includes('s1') };
  })()`)
  const callsAfterArchive = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const archiveCall = [...callsAfterArchive.calls].reverse().find((c) => c.kind === 'archiveSession')
  check('session menu archives the session and syncs with DSH', sessionArchive.label === '归档'
    && sessionArchive.archivedHasS1 && !sessionArchive.dshLinkHasS1 && archiveCall?.sessionId === 's1',
    JSON.stringify({ sessionArchive, archiveCall }))

  const sessionUnarchive = await evaluate(`(async () => {
    const archivedSection = [...document.querySelectorAll('#sessionList .ws-section')].find((s) => s.querySelector('.ws-name')?.textContent === '已归档');
    const row = archivedSection ? [...archivedSection.querySelectorAll('.session-row')].find((r) => r.querySelector('.session-item')?.dataset.id === 's1') : null;
    row?.querySelector('.session-more')?.click();
    await new Promise((r) => setTimeout(r, 80));
    const button = document.querySelector('#sessionList [data-session-archive="s1"]');
    const label = button?.textContent;
    button?.click();
    await new Promise((r) => setTimeout(r, 600));
    const sections = [...document.querySelectorAll('#sessionList .ws-section')].map((s) => ({
      name: s.querySelector('.ws-name')?.textContent,
      ids: [...s.querySelectorAll('.session-item')].map((b) => b.dataset.id),
    }));
    const stillArchived = sections.some((s) => s.name === '已归档' && s.ids.includes('s1'));
    const dshLink = sections.find((s) => s.name === 'DshLink');
    return { label, stillArchived, dshLinkHasS1: !!dshLink && dshLink.ids.includes('s1') };
  })()`)
  const callsAfterUnarchive = await (await fetch('http://127.0.0.1:8798/calls')).json()
  const unarchiveCall = [...callsAfterUnarchive.calls].reverse().find((c) => c.kind === 'unarchiveSession')
  check('archived session can be restored from its menu', sessionUnarchive.label === '取消归档' && !sessionUnarchive.stillArchived
    && sessionUnarchive.dshLinkHasS1 && unarchiveCall?.sessionId === 's1', JSON.stringify({ sessionUnarchive, unarchiveCall }))

  // Changes made by the DSH desktop must reach the remote sidebar live.
  await fetch('http://127.0.0.1:8798/dsh-archive?sessionId=s2&archived=1')
  await sleep(450)
  const archivedSync = await evaluate(`(() => {
    const sections = [...document.querySelectorAll('#sessionList .ws-section')].map((s) => ({
      name: s.querySelector('.ws-name')?.textContent,
      ids: [...s.querySelectorAll('.session-item')].map((b) => b.dataset.id),
    }));
    const archived = sections.find((s) => s.name === '已归档');
    const docs = sections.find((s) => s.name === '文档（桌面改名）');
    return { archivedHasS2: !!archived && archived.ids.includes('s2'), docsHasS2: !!docs && docs.ids.includes('s2') };
  })()`)
  check('desktop archive propagates to the sidebar', archivedSync.archivedHasS2 && !archivedSync.docsHasS2, JSON.stringify(archivedSync))

  await fetch('http://127.0.0.1:8798/dsh-rename?sessionId=s1&title=' + encodeURIComponent('桌面改名会话'))
  await sleep(450)
  const renameSync = await evaluate(`(() => ({
    listTitle: [...document.querySelectorAll('#sessionList .session-item')].find((b) => b.dataset.id === 's1')?.querySelector('.s-title')?.textContent,
    headerTitle: document.getElementById('sessionTitle').textContent,
  }))()`)
  check('desktop session rename propagates to the sidebar and header', renameSync.listTitle === '桌面改名会话' && renameSync.headerTitle === '桌面改名会话', JSON.stringify(renameSync))
  await fetch('http://127.0.0.1:8798/dsh-archive?sessionId=s2&archived=0')

  // Read-only accounts may read models/workspaces but not mutate them.
  await fetch(BASE + '/m/admin/api/users', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: 'owner=ok' },
    body: JSON.stringify({ username: 'viewer-ui', password: 'viewerpass', role: 'viewer' }),
  })
  const viewerLogin = await fetch(BASE + '/m/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'viewer-ui', password: 'viewerpass' }),
  })
  const viewerCookie = (viewerLogin.headers.get('set-cookie') ?? '').split(';')[0]
  const viewerModels = await fetch(BASE + '/m/api/models', { headers: { cookie: viewerCookie } })
  const viewerSelect = await fetch(BASE + '/m/api/sessions/s1/model', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: viewerCookie },
    body: JSON.stringify({ provider: 'deepseek', model: 'deepseek-chat' }),
  })
  const viewerWorkspace = await fetch(BASE + '/m/api/workspaces', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: viewerCookie },
    body: JSON.stringify({ path: 'C:/work/denied' }),
  })
  check('read-only accounts can read the catalog but cannot switch models or manage workspaces',
    viewerModels.status === 200 && viewerSelect.status === 403 && viewerWorkspace.status === 403,
    JSON.stringify({ models: viewerModels.status, select: viewerSelect.status, workspace: viewerWorkspace.status }))
} catch (error) {
  failures += 1
  say('ERROR', error.stack || error.message)
  try {
    const dump = await evaluate(`(() => ({
      appHidden: document.getElementById('app')?.hidden,
      conn: document.getElementById('connText')?.textContent,
      streamChildren: document.getElementById('stream')?.children.length,
      users: document.querySelectorAll('#stream .msg.user').length,
      turnbarHidden: document.getElementById('turnbar')?.hidden,
      lastText: document.body.innerText.slice(-400),
    }))()`)
    say('DUMP', JSON.stringify(dump))
  } catch (dumpError) { say('DUMP FAILED', dumpError.message) }
} finally {
  if (consoleLines.length) say('--- page console ---\n' + consoleLines.slice(-30).join('\n'))
  try { ws.close() } catch {}
  try { edge.kill() } catch {}
  await sleep(300)
  await fsp.rm(profile, { recursive: true, force: true }).catch(() => {})
}
say(failures === 0 ? 'UI CHECK DONE: all passed' : `UI CHECK DONE: ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
