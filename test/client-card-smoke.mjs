// Smoke test: load client.js with a tiny React stub and render the settings card.
// Verifies the tabbed layout, avatar controls and tunnel panel without a browser.
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = await fsp.readFile(path.join(root, 'client.js'), 'utf8')
const packageVersion = JSON.parse(await fsp.readFile(path.join(root, 'package.json'), 'utf8')).version
if (!source.includes("activeTab")) throw new Error('settings card tabs missing')

let captured = null
const hooks = []
let hookIndex = 0
let tunnelHookIndex = -1
function resetHooks() { hookIndex = 0 }
const React = {
  createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
  useState(initial) {
    const i = hookIndex++
    if (initial === null) tunnelHookIndex = i
    if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial
    return [hooks[i], (value) => { hooks[i] = typeof value === 'function' ? value(hooks[i]) : value }]
  },
  useEffect() {},
  useRef(value) { return { current: value } },
  useCallback(fn) { return fn },
}
const modules = { react: React }
globalThis.window = {
  __ModuleLoader__: {
    load(spec) {
      spec.factory((id) => {
        if (id in modules) return modules[id]
        throw new Error('unexpected require ' + id)
      })
      captured = spec
    },
  },
  location: { origin: 'https://example.test' },
}
await import(pathToFileURL(path.join(root, 'client.js')).href + '?t=' + Date.now())
if (!captured) throw new Error('client.js did not register')

let component = null
const startedSessions = []
const ctx = {
  slots: {
    inject(key, callback) { callback() },
    register(options, fn) {
      if (options.name === 'plugins.bundle.config') component = fn
      return () => {}
    },
  },
  get(name) {
    if (name !== 'uiWorkspace') return undefined
    return {
      startSession(workspaceId, options) {
        startedSessions.push({ workspaceId, options })
      },
    }
  },
}
captured.factory((id) => modules[id] ?? React).apply(ctx)
if (!component) throw new Error('settings card not registered')

function nodeText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (Array.isArray(node)) return node.map(nodeText).join('')
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  return nodeText(node.children ?? []) + (node.props?.children !== undefined ? nodeText(node.props.children) : '')
}
function collect(node) {
  const texts = []
  const buttons = []
  const inputs = []
  const anchors = []
  const selects = []
  const images = []
  function visit(value) {
    if (value === null || value === undefined || typeof value === 'boolean') return
    if (Array.isArray(value)) { value.forEach(visit); return }
    if (typeof value === 'string' || typeof value === 'number') { texts.push(String(value)); return }
    if (value.type === 'button') buttons.push(value)
    if (value.type === 'input') inputs.push(value)
    if (value.type === 'select') selects.push(value)
    if (value.type === 'a') anchors.push(value)
    if (value.type === 'img') images.push(value)
    for (const child of value.children ?? []) visit(child)
    if (value.props?.children !== undefined) visit(value.props.children)
  }
  visit(node)
  return { texts, buttons, inputs, anchors, selects, images }
}

let failed = 0
function check(label, ok) {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
}

resetHooks()
const initial = component()
const first = collect(initial)
const tabs = first.buttons.filter((b) => b.props?.role === 'tab')
check('card renders', Boolean(initial))
check('six settings tabs including About', tabs.length === 6)
check('guide link present', first.anchors.some((a) => String(a.props?.href ?? '').includes('/m/guide')))
const guideChatButton = first.buttons.find((b) => nodeText(b).includes('让 DS 指导配置'))
check('guide chat button present', Boolean(guideChatButton))
if (guideChatButton) {
  guideChatButton.props.onClick()
  const started = startedSessions[0]
  const prompt = String(started?.options?.prompt ?? '')
  check('guide chat opens a conversation in the current workspace', started?.workspaceId === undefined)
  check('guide chat appends the prompt as a draft', started?.options?.whenDraftExists === 'append')
  check('guide prompt establishes a todo list first', prompt.startsWith('你是 DshLink') && prompt.includes('todo_write')
    && prompt.includes('in_progress') && prompt.includes('13 项'))
  check('guide prompt covers domain, Cloudflare, tunnel, WAF and header rules',
    ['Cloudflare', 'config.yml', 'tls_client_auth.cert_presented', 'Client-Cert', 'cf.tls_client_auth.cert_rfc9440', 'noTLSVerify']
      .every((part) => prompt.includes(part)))
  check('guide prompt reflects the plugin state placeholder', prompt.includes('【当前已保存状态') && prompt.includes('（未填写）'))
  check('guide prompt states cloudflared is not bundled', prompt.includes('不内置 cloudflared'))
}

const certTab = tabs.find((b) => b.props?.role === 'tab' && nodeText(b).includes('证书'))
check('certificate tab present', Boolean(certTab))
if (certTab) {
  certTab.props.onClick()
  resetHooks()
  const certTree = component()
  const certData = collect(certTree)
  const certText = certData.texts.join(' | ')
  check('certificate manager panel present', certText.includes('证书管理'))
  check('single certificate empty state present', certText.includes('还没有可用的源站证书'))
  check('edit certificate action present', certData.buttons.some((b) => nodeText(b) === '编辑证书'))
  check('multi-certificate actions removed', !certData.buttons.some((b) => ['新建证书', '删除', '设为当前'].includes(nodeText(b))))
}

const honeypotTab = tabs.find((b) => nodeText(b).includes('蜜罐'))
check('honeypot tab removed', !honeypotTab)

const appearanceTab = tabs.find((b) => nodeText(b).includes('外观'))
check('appearance tab present', Boolean(appearanceTab))
if (appearanceTab) {
  appearanceTab.props.onClick()
  resetHooks()
  const avatarTree = component()
  const avatarData = collect(avatarTree)
  const allText = avatarData.texts.join(' | ')
  const sizeButtons = avatarData.buttons.filter((b) => /px$/.test(nodeText(b)))
  const uploadButton = avatarData.buttons.find((b) => String(b.props?.title ?? '').includes('自定义头像'))
  const fileInput = avatarData.inputs.find((i) => i.props?.type === 'file')
  check('avatar upload button present', Boolean(uploadButton))
  check('hidden file input present', Boolean(fileInput) && fileInput.props.accept.includes('image/png')
    && fileInput.props.accept.includes('image/gif'))
  check('avatar size label present', allText.includes('对话页头像大小'))
  check('four size buttons (24/32/40/48)', sizeButtons.length === 4)
  check('custom avatar label present', allText.includes('上传自定义') || allText.includes('自定义头像'))
  const nameInput = avatarData.inputs.find((i) => i.props?.['aria-label'] === 'DS 回复显示名称')
  check('assistant display name input present with default', Boolean(nameInput) && nameInput.props.value === 'DeepSeek')
  check('assistant name save and reset buttons present', avatarData.buttons.some((b) => nodeText(b).includes('保存名称'))
    && avatarData.buttons.some((b) => nodeText(b).includes('恢复默认')))
  check('appearance panel labels the name setting', allText.includes('DS 回复显示名称') && allText.includes('远程端外观'))
  const dynamicButtons = avatarData.buttons.filter((b) => String(b.props?.['aria-label'] ?? '').includes('（动态）'))
  check('three animated avatar presets (H/I/J)', dynamicButtons.length === 3)
  const dynamicTags = dynamicButtons.map((b) => (b.children ?? []).find((child) => nodeText(child) === '动态'))
  check('dynamic tag rendered on every animated avatar button', dynamicTags.every(Boolean))
  check('dynamic tag anchored at bottom-right of avatar button', dynamicTags.every((tag) => tag?.props?.style?.position === 'absolute'
    && tag.props.style.right === 4 && tag.props.style.bottom === 4))
  check('hint mentions GIF animation', allText.includes('GIF'))

  const accessTab = avatarData.buttons.find((b) => b.props?.role === 'tab' && nodeText(b).includes('访问入口'))
  if (accessTab) accessTab.props.onClick()
  if (tunnelHookIndex < 0) {
    check('tunnel state hook found', false)
  } else {
    hooks[tunnelHookIndex] = {
      configured: true, managed: true, autoStart: true, autoRestart: true,
      running: true, owned: true, adopted: false, pid: 4321,
      startedAt: Date.now() - 90000, uptimeMs: 90000, connectionCount: 2, connections: [],
      restarts: 1, lastExit: { at: Date.now() - 120000, code: 1, signal: null, uptimeMs: 30000, expected: false },
      lastError: null, nextRestartAt: null, problem: null,
      binary: 'C:/x/cloudflared.exe', configFile: 'C:/x/config.yml', tunnelName: 'dsh-remote', logFile: 'C:/x/tunnel.log',
    }
    resetHooks()
    const tunnelTree = component()
    const tunnelData = collect(tunnelTree)
    const text = tunnelData.texts.join(' | ')
    check('tunnel section present', text.includes('Cloudflare Tunnel'))
    check('tunnel running status shown', text.includes('运行中'))
    check('tunnel pid and connection count shown', text.includes('PID 4321') && text.includes('连接 2'))
    check('tunnel start/stop/restart buttons', ['启动', '停止', '重启'].every((label) => tunnelData.buttons.some((b) => nodeText(b).includes(label))))
    check('tunnel auto toggles present', text.includes('随 DSH 自动启动') && text.includes('异常退出后自动重启'))
    const switchButton = tunnelData.buttons.find((b) => b.props?.role === 'switch')
    check('public access switch present', Boolean(switchButton) && text.includes('公网访问：开'))
    check('LAN access switch present', tunnelData.buttons.some((b) => b.props?.role === 'switch'
      && String(b.props?.['aria-label'] ?? '').includes('局域网')) && text.includes('局域网访问：开'))
    check('LAN port setting present', tunnelData.inputs.some((i) => i.props?.['aria-label'] === '局域网监听端口'))
    check('firewall detection button present', tunnelData.buttons.some((b) => nodeText(b).includes('检测防火墙')))
    check('LAN save button present', tunnelData.buttons.some((b) => nodeText(b).includes('保存局域网设置')))
    check('public access card is merged with access settings', text.includes('公网访问') && text.includes('外部访问地址')
      && !text.includes('访问方式') && !text.includes('访问入口与证书'))
    check('LAN URL row present', text.includes('局域网入口'))
    check('public configuration guide present', text.includes('公网配置引导') && text.includes('Cloudflare 控制台'))
    check('allowCidrs list section present', text.includes('允许访问的来源 IP / 网段'))
    check('extra host list removed from the public card', !text.includes('额外 Host / 域名 / IP'))
    check('legacy separate domains field removed', !text.includes('绑定域名 / IP（可选）'))
    check('honeypot card is shown on the access tab', text.includes('蜜罐与未授权访问'))
    check('honeypot switch present', tunnelData.buttons.some((b) => b.props?.role === 'switch'
      && String(b.props?.['aria-label'] ?? '').includes('蜜罐')))
    check('honeypot explains the deviceAccess requirement', text.includes('蜜罐依赖 deviceAccess'))
    check('honeypot card follows the public access card', text.indexOf('蜜罐与未授权访问') > text.indexOf('公网访问：开'))
    check('honeypot blacklist section is shown', text.includes('黑名单') && text.includes('当前没有被限流或屏蔽的 IP。'))
    const countermeasureSelect = tunnelData.selects.find((sel) => sel.props?.['aria-label'] === '蜜罐反制方式')
    const countermeasureText = nodeText(countermeasureSelect)
    check('honeypot countermeasure selector offers all four modes',
      Boolean(countermeasureSelect)
        && ['反制提示词', '限流 IP', '屏蔽访问 IP', '无（仅记录）'].every((label) => countermeasureText.includes(label)))
    check('prompt mode shows window, activation count and prompt fields',
      text.includes('激活次数') && text.includes('反制提示词')
        && tunnelData.inputs.some((input) => input.props?.['aria-label'] === '反制提示词激活次数')
        && tunnelData.inputs.some((input) => input.props?.['aria-label'] === '反制提示词统计窗口小时数')
        && tunnelData.buttons.some((button) => nodeText(button).includes('保存反制设置')))
    const renderWithCountermeasure = (value) => {
      resetHooks()
      const before = collect(component())
      const select = before.selects.find((sel) => sel.props?.['aria-label'] === '蜜罐反制方式')
      if (select) select.props.onChange({ target: { value } })
      resetHooks()
      return collect(component())
    }
    const promptAfterData = renderWithCountermeasure('prompt')
    const afterSelect = promptAfterData.selects.find((sel) => sel.props?.['aria-label'] === '反制提示词发送后行为')
    check('prompt mode offers none, rate-limit IP and block IP after send',
      Boolean(afterSelect)
        && ['无（仅返回提示词）', '限流 IP', '屏蔽 IP'].every((label) => nodeText(afterSelect).includes(label)))
    if (afterSelect) afterSelect.props.onChange({ target: { value: 'rateLimit' } })
    resetHooks()
    const promptRateData = collect(component())
    check('prompt after-send rate limit shows the same rate-limit settings',
      ['限流统计窗口小时数', '限流窗口内访问失败次数上限', '限流速率限制kbps', '限流限制时长小时数'].every((label) =>
        promptRateData.inputs.some((input) => input.props?.['aria-label'] === label)))
    const afterSelect2 = promptRateData.selects.find((sel) => sel.props?.['aria-label'] === '反制提示词发送后行为')
    if (afterSelect2) afterSelect2.props.onChange({ target: { value: 'block' } })
    resetHooks()
    const promptBlockData = collect(component())
    check('prompt after-send block shows the same block settings',
      ['屏蔽统计窗口小时数', '屏蔽窗口内访问失败次数', '屏蔽限制时长秒数'].every((label) =>
        promptBlockData.inputs.some((input) => input.props?.['aria-label'] === label)))
    const afterSelect3 = promptBlockData.selects.find((sel) => sel.props?.['aria-label'] === '反制提示词发送后行为')
    if (afterSelect3) afterSelect3.props.onChange({ target: { value: 'none' } })
    const rateData = renderWithCountermeasure('rateLimit')
    const rateText = rateData.texts.join(' | ')
    check('rate-limit mode shows hours, failure limit, kbps and duration settings',
      rateText.includes('限流速率') && rateText.includes('速率限制（kbps）') && rateText.includes('限制时长（小时）')
        && rateText.includes('9999 表示永久限制')
        && ['限流统计窗口小时数', '限流窗口内访问失败次数上限', '限流速率限制kbps', '限流限制时长小时数'].every((label) =>
          rateData.inputs.some((input) => input.props?.['aria-label'] === label)))
    const blockData = renderWithCountermeasure('block')
    const blockText = blockData.texts.join(' | ')
    check('block mode shows the window, failure count and duration settings',
      ['屏蔽统计窗口小时数', '屏蔽窗口内访问失败次数', '屏蔽限制时长秒数'].every((label) =>
        blockData.inputs.some((input) => input.props?.['aria-label'] === label))
        && blockData.inputs.find((input) => input.props?.['aria-label'] === '屏蔽统计窗口小时数')?.props?.value === '1'
        && blockData.inputs.find((input) => input.props?.['aria-label'] === '屏蔽窗口内访问失败次数')?.props?.value === '5'
        && blockData.inputs.find((input) => input.props?.['aria-label'] === '屏蔽限制时长秒数')?.props?.value === '3600'
        && blockText.includes('统计窗口（N 小时）内未授权登录失败达到访问失败次数（M 次）后开始屏蔽')
        && blockText.includes('HTTP 403') && blockText.includes('9999 表示永久限制'))
    const noneData = renderWithCountermeasure('none')
    const noneText = noneData.texts.join(' | ')
    check('none mode explains that nothing is enforced',
      noneText.includes('只记录尝试并返回通用登录失败') && !noneText.includes('激活次数'))
    renderWithCountermeasure('prompt')
    const treeJson = JSON.stringify(tunnelTree)
    check('guide links to DNS and Tunnel sections', treeJson.includes('#website') && treeJson.includes('#tunnel'))

    // The public login domain fields live in the public access card and stack vertically.
    hooks[0] = { deviceAccess: { enabled: true, honeypotHost: 'honeypot.example.com' } }
    const accessTabForDomains = tabs.find((tab) => nodeText(tab).includes('访问入口'))
    if (accessTabForDomains) accessTabForDomains.props.onClick()
    resetHooks()
    const domainsTree = component()
    const domainsData = collect(domainsTree)
    const findNode = (node, predicate) => {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) {
        for (const child of node) { const hit = findNode(child, predicate); if (hit) return hit }
        return null
      }
      if (predicate(node)) return node
      for (const child of node.children ?? []) { const hit = findNode(child, predicate); if (hit) return hit }
      if (node.props?.children !== undefined) { const hit = findNode(node.props.children, predicate); if (hit) return hit }
      return null
    }
    const lanCardNode = findNode(tunnelTree, (node) => node.type === 'div' && node.props?.style?.display === 'grid'
      && node.props.style.gap === 12 && node.props.style.borderRadius === 16
      && nodeText(node).includes('局域网访问：开'))
    check('LAN access card is rendered first', Boolean(lanCardNode)
      && !nodeText(lanCardNode).includes('公网访问：开'))
    const publicCardNode = findNode(tunnelTree, (node) => node.type === 'div' && node.props?.style?.display === 'grid'
      && node.props.style.gap === 12 && node.props.style.borderRadius === 16
      && nodeText(node).includes('公网访问：开'))
    check('public access card contains the public configuration guide', Boolean(publicCardNode)
      && nodeText(publicCardNode).includes('公网配置引导'))
    const publicCardWithDomains = findNode(domainsTree, (node) => node.type === 'div' && node.props?.style?.display === 'grid'
      && node.props.style.gap === 12 && node.props.style.borderRadius === 16
      && nodeText(node).includes('公网访问：开'))
    check('public login domain fields live in the public access card', Boolean(publicCardWithDomains)
      && nodeText(publicCardWithDomains).includes('公网登录域名'))
    const honeypotCardWithDomains = findNode(domainsTree, (node) => node.type === 'div' && node.props?.style?.display === 'grid'
      && node.props.style.gap === 12 && node.props.style.borderRadius === 16
      && nodeText(node).includes('蜜罐与未授权访问'))
    check('honeypot card no longer repeats the domain fields', Boolean(honeypotCardWithDomains)
      && !nodeText(honeypotCardWithDomains).includes('公网登录域名'))
    const domainGrid = findNode(domainsTree, (node) => {
      if (node.type !== 'div' || !node.props?.style) return false
      const labels = (node.children ?? []).filter((child) => child && child.type === 'label')
      if (labels.length !== 3) return false
      const labelTexts = labels.map((label) => nodeText(label))
      return labelTexts.some((text) => text.includes('真实登录页域名'))
        && labelTexts.some((text) => text.includes('设备授权页域名'))
        && labelTexts.some((text) => text.includes('蜜罐登录页域名'))
    })
    const domainInputs = domainsData.inputs.filter((input) => ['login.example.com', 'auth.example.com', 'honeypot.example.com'].includes(input.props?.placeholder))
    check('public login domain fields render', domainInputs.length === 3)
    check('public login domain fields stack vertically', Boolean(domainGrid) && !domainGrid.props.style.gridTemplateColumns
      && domainGrid.props.style.display === 'grid')
    const saveRow = findNode(domainsTree, (node) => node.type === 'div' && node.props?.style?.display === 'flex'
      && !node.props.style.flexDirection
      && (node.children ?? []).some((child) => child && child.type === 'button' && nodeText(child).includes('保存并生成证书'))
      && (node.children ?? []).some((child) => child && child.type === 'button' && nodeText(child).includes('保存设置')))
    check('save actions are laid out horizontally', Boolean(saveRow))
    const helpTips = []
    const collectTips = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(collectTips); return }
      if (typeof node.type === 'function' && node.props && typeof node.props.text === 'string'
        && String(node.props.label ?? '').includes('说明')) {
        helpTips.push(node.props)
      }
      for (const child of node.children ?? []) collectTips(child)
      if (node.props?.children !== undefined) collectTips(node.props.children)
    }
    collectTips(domainsTree)
    const tipLabels = helpTips.map((tip) => tip.label)
    check('each domain title has a "?" help tooltip', tipLabels.includes('真实登录页域名说明')
      && tipLabels.includes('设备授权页域名说明') && tipLabels.includes('蜜罐登录页域名说明')
      && helpTips.length === 3 && helpTips.every((tip) => tip.text.length > 10))
    const honeypotSettingsLink = domainsData.buttons.find((button) => nodeText(button).includes('蜜罐登录页设置'))
    check('honeypot title jumps to the honeypot settings card', Boolean(honeypotSettingsLink)
      && typeof honeypotSettingsLink.props?.onClick === 'function'
      && !domainsData.anchors.some((anchor) => nodeText(anchor).includes('打开蜜罐登录页')))
    const honeypotCardAnchor = findNode(domainsTree, (node) => node.props?.['data-dshlink-honeypot-settings'] !== undefined)
    check('honeypot settings card is marked as the scroll target', Boolean(honeypotCardAnchor)
      && nodeText(honeypotCardAnchor).includes('蜜罐与未授权访问'))
  }
}

{
  const usersTab = tabs[3]
  check('users tab present', Boolean(usersTab))
  if (usersTab) {
    usersTab.props.onClick()
    resetHooks()
    const usersTree = component()
    const usersData = collect(usersTree)
    const usersText = usersData.texts.join(' | ')
    check('experimental isolation panel is visible in shared mode', usersText.includes('实验性功能')
      && usersText.includes('工作区隔离'))
    const isolationSwitch = usersData.buttons.find((button) => button.props?.role === 'switch'
      && String(button.props?.['aria-label'] ?? '').includes('工作区隔离'))
    check('experimental isolation switch is present', Boolean(isolationSwitch) && isolationSwitch.props?.['aria-checked'] === false)
    const saveModeButton = usersData.buttons.find((button) => nodeText(button).includes('保存隔离模式'))
    check('save isolation mode is disabled while locked', Boolean(saveModeButton) && saveModeButton.props?.disabled === true)
  }
}

{
  const aboutTab = tabs.find((tab) => nodeText(tab).includes('关于'))
  check('about tab present', Boolean(aboutTab))
  if (aboutTab) {
    const aboutIndex = tabs.indexOf(aboutTab)
    check('about tab is last', aboutIndex === tabs.length - 1)
    aboutTab.props.onClick()
    resetHooks()
    const aboutTree = component()
    const aboutData = collect(aboutTree)
    const aboutText = aboutData.texts.join(' | ')
    const findAboutNode = (node, predicate) => {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) {
        for (const child of node) {
          const hit = findAboutNode(child, predicate)
          if (hit) return hit
        }
        return null
      }
      if (predicate(node)) return node
      for (const child of node.children ?? []) {
        const hit = findAboutNode(child, predicate)
        if (hit) return hit
      }
      if (node.props?.children !== undefined) return findAboutNode(node.props.children, predicate)
      return null
    }
    const aboutHero = findAboutNode(aboutTree, (node) => node?.type === 'div'
      && node.props?.style?.borderRadius === 18 && node.props?.style?.padding === '30px 20px 26px')
    const aboutHeroContent = aboutHero?.children?.find((child) => child?.type === 'div' && child.props?.style?.zIndex === 1)
    const firstHeroChild = aboutHeroContent?.children?.[0]
    check('about panel shows the logo first in the hero', firstHeroChild?.type === 'img'
      && String(firstHeroChild.props?.src ?? '').startsWith('data:image/webp;base64,'))
    check('about panel shows project name and version', aboutText.includes('DshLink') && aboutText.includes(`v${packageVersion}`))
    check('about panel shows the project introduction',
      aboutText.includes('DeepSeek Harness 的远程移动端访问插件') && aboutText.includes('MIT License'))
    check('about panel lists the feature highlights',
      ['移动 Web 客户端', '用户与角色', '安全访问模型', '蜜罐与审计'].every((title) => aboutText.includes(title)))
    check('about panel links to the repository and guide',
      aboutData.anchors.some((anchor) => String(anchor.props?.href ?? '').includes('github.com/Z2IRIM/DshLink'))
        && aboutData.anchors.some((anchor) => String(anchor.props?.href ?? '').includes('/m/guide')))
    check('about panel includes update controls',
      aboutText.includes('检查更新') && aboutText.includes('自动检查 GitHub 仓库最新版本'))
  }
}

console.log(failed === 0 ? 'CARD SMOKE DONE: all passed' : `CARD SMOKE DONE: ${failed} failure(s)`)
process.exit(failed === 0 ? 0 : 1)
