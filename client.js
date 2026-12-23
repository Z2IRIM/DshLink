/* DSH Client plugin: user-management card on this bundle's Plugins page. */
window.__ModuleLoader__.load({
  id: 'dshlink',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useRef, useState } = React
    const h = React.createElement

    const labelStyle = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', fontWeight: 500 }
    const inputStyle = {
      minHeight: 34, padding: '0 10px', borderRadius: 10, outline: 'none', fontSize: 13,
      border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
      color: 'var(--dsw-alias-label-primary)', minWidth: 0,
    }
    const buttonStyle = {
      minHeight: 34, padding: '0 12px', borderRadius: 10, cursor: 'pointer', fontSize: 12.5,
      border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
      color: 'var(--dsw-alias-label-primary)',
    }
    const primaryStyle = {
      ...buttonStyle,
      borderColor: 'transparent',
      background: 'var(--dsw-alias-button-primary-fill)',
      color: 'var(--dsw-alias-label-primary-foreground)',
    }
    const cardStyle = {
      display: 'grid', gap: 12, fontSize: 13, lineHeight: 1.5,
      color: 'var(--dsw-alias-label-primary)',
    }
    const muted = { color: 'var(--dsw-alias-label-tertiary)', fontSize: 12 }
    const hintStyle = { margin: 0, color: 'var(--dsw-alias-label-tertiary)', fontSize: 11.5, lineHeight: 1.5 }
    const rowStyle = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }
    const panelStyle = {
      display: 'grid', gap: 12, padding: '16px 18px', borderRadius: 16,
      border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
    }
    const heroStyle = {
      display: 'grid', gap: 10, padding: '14px 16px', borderRadius: 16,
      border: '1px solid var(--dsw-alias-border-l1)',
      background: 'var(--dsw-alias-bg-layer-1)',
      backgroundImage: 'linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-button-primary-fill) 10%, transparent), transparent 62%)',
    }
    const panelHeaderStyle = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }
    const panelTitleStyle = { margin: 0, fontSize: 14, fontWeight: 600 }
    const tabBarStyle = {
      display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap',
      padding: 4, borderRadius: 14, border: '1px solid var(--dsw-alias-border-l1)',
      background: 'var(--dsw-alias-bg-layer-2)',
    }
    const tabStyle = (active) => ({
      minHeight: 32, padding: '0 12px', borderRadius: 10, border: active ? '1px solid var(--dsw-alias-border-l2)' : '1px solid transparent',
      background: active ? 'var(--dsw-alias-bg-layer-1)' : 'transparent',
      color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)',
      fontSize: 12.5, fontWeight: active ? 600 : 500, cursor: 'pointer',
      display: 'inline-flex', alignItems: 'center', gap: 6,
    })
    const smallButtonStyle = {
      ...buttonStyle, minHeight: 28, padding: '0 9px', borderRadius: 8, fontSize: 11.5,
    }
    const disabledButtonStyle = (style, disabled) => (disabled
      ? { ...style, opacity: 0.45, cursor: 'not-allowed' }
      : style)
    const disabledFieldStyle = (style, disabled) => (disabled ? { ...style, opacity: 0.6 } : style)
    const codeStyle = {
      fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace', fontSize: 11.5,
      wordBreak: 'break-all', color: 'var(--dsw-alias-label-secondary)',
    }
    const fieldGridStyle = { display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }
    const fieldStackStyle = { display: 'grid', gap: 12 }
    const subTitleStyle = { margin: 0, fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--dsw-alias-label-primary)' }
    const fieldTitleStyle = { fontSize: 12.5, fontWeight: 600, lineHeight: 1.4, color: 'var(--dsw-alias-label-secondary)' }
    const subsectionStyle = {
      display: 'grid', gap: 10, padding: '12px 14px', borderRadius: 12,
      border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
    }
    const subsectionFieldStyle = { display: 'grid', gap: 4, alignContent: 'start' }
    const errorTextStyle = { margin: 0, color: 'var(--dsw-alias-state-error-primary)', fontSize: 12, lineHeight: 1.5 }

    function badgeTone(tone) {
      if (tone === 'ok') return 'var(--dsw-alias-state-success-primary)'
      if (tone === 'error') return 'var(--dsw-alias-state-error-primary)'
      if (tone === 'warn') return 'var(--dsw-alias-state-warn-primary, #c98708)'
      return 'var(--dsw-alias-label-secondary)'
    }

    function Badge({ tone = 'neutral', dot = false, children }) {
      return h('span', {
        style: {
          display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: 999,
          fontSize: 11.5, lineHeight: 1.3, whiteSpace: 'nowrap', color: badgeTone(tone),
          background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)',
        },
      },
        dot ? h('span', { 'aria-hidden': true, style: { width: 6, height: 6, borderRadius: 999, background: 'currentColor', display: 'inline-block' } }) : null,
        children)
    }

    async function copyText(value) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(value)
          return true
        }
      } catch {}
      try {
        const area = document.createElement('textarea')
        area.value = value
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.focus()
        area.select()
        const ok = document.execCommand('copy')
        area.remove()
        return ok
      } catch {
        return false
      }
    }

    function CopyButton({ value, label = '复制' }) {
      const [state, setState] = useState('idle')
      async function handleCopy() {
        const ok = await copyText(String(value ?? ''))
        setState(ok ? 'copied' : 'failed')
        setTimeout(() => setState('idle'), 1600)
      }
      return h('button', {
        type: 'button',
        title: label,
        style: { ...smallButtonStyle, opacity: state === 'idle' ? 1 : 0.8 },
        onClick: () => { void handleCopy() },
      }, state === 'copied' ? '已复制' : state === 'failed' ? '复制失败' : label)
    }

    function configuredGuideUrl(overview) {
      const fromHost = typeof overview?.guideUrl === 'string' ? overview.guideUrl : ''
      if (fromHost !== '') return fromHost
      if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
        try { return new URL('/m/guide', window.location.origin).href } catch {}
      }
      return '/m/guide'
    }
    function externalLinkProps(href) {
      return {
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        onClick: (event) => {
          // dsh-app 桌面窗口由 Electron 的 setWindowOpenHandler 打开外部浏览器；
          // 在普通 HTTP(S) 页面中额外处理新窗口被拦截的情况。
          const protocol = typeof window !== 'undefined' ? window.location.protocol : ''
          if (protocol !== 'http:' && protocol !== 'https:') return
          if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          let opened = null
          try { opened = window.open(href, '_blank') } catch { opened = null }
          if (opened) {
            try { opened.opener = null } catch {}
          } else {
            window.location.assign(href)
          }
        },
      }
    }
    function HelpTip({ label, text }) {
      const [open, setOpen] = useState(false)
      return h('span', {
        style: { position: 'relative', display: 'inline-flex', alignItems: 'center' },
        onMouseEnter: () => setOpen(true),
        onMouseLeave: () => setOpen(false),
      },
        h('button', {
          type: 'button',
          'aria-label': label,
          'aria-expanded': open,
          title: label,
          onFocus: () => setOpen(true),
          onBlur: () => setOpen(false),
          onClick: (event) => { event.preventDefault(); event.stopPropagation(); setOpen((value) => !value) },
          style: {
            width: 16, height: 16, padding: 0, borderRadius: '50%', flex: 'none',
            border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
            color: 'var(--dsw-alias-label-tertiary)', fontSize: 10.5, lineHeight: '14px',
            fontFamily: 'inherit', fontWeight: 600, cursor: 'help',
            display: 'inline-grid', placeItems: 'center',
          },
        }, '?'),
        open ? h('div', {
          role: 'tooltip',
          style: {
            position: 'absolute', left: 0, top: 'calc(100% + 6px)', zIndex: 60,
            width: 'max-content', maxWidth: 280, padding: '8px 10px', borderRadius: 10,
            border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)',
            boxShadow: '0 8px 24px rgba(0, 0, 0, .3)', color: 'var(--dsw-alias-label-secondary)',
            fontSize: 11.5, lineHeight: 1.55, fontWeight: 400, textAlign: 'left', whiteSpace: 'normal',
            pointerEvents: 'none',
          },
        }, text) : null,
      )
    }
    function mergeHostEntries(...lists) {
      const merged = []
      for (const list of lists) {
        for (const item of Array.isArray(list) ? list : []) {
          const text = String(item ?? '').trim()
          if (text === '') continue
          if (!merged.some((entry) => entry.toLowerCase() === text.toLowerCase())) merged.push(text)
        }
      }
      return merged
    }
    function hostnameOf(value) {
      const text = String(value ?? '').trim()
      if (text === '') return ''
      try {
        const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
        return url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
      } catch {
        return ''
      }
    }
    function replaceHostname(value, hostname) {
      const host = String(hostname ?? '').trim()
      if (host === '' || !/^[a-zA-Z0-9.-]+$/.test(host)) return value
      const text = String(value ?? '').trim()
      try {
        if (text === '') return `https://${host}/`
        const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
        url.hostname = host
        return url.toString()
      } catch {
        return text
      }
    }
    function GuideStep({ step, title, hint, status, tone = 'warn', links = [] }) {
      return h('li', {
        style: {
          display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 12,
          border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
        },
      },
        h('span', {
          'aria-hidden': true,
          style: {
            flex: '0 0 auto', width: 22, height: 22, borderRadius: 999, display: 'grid', placeItems: 'center',
            fontSize: 11.5, fontWeight: 600, color: 'var(--dsw-alias-label-secondary)',
            background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l2)',
          },
        }, String(step)),
        h('div', { style: { display: 'grid', gap: 4, minWidth: 0, flex: 1 } },
          h('div', { style: rowStyle },
            h('strong', { style: { fontSize: 12.5 } }, title),
            status ? h(Badge, { tone, dot: true }, status) : null,
          ),
          h('span', { style: hintStyle }, hint),
          links.length > 0 ? h('div', { style: rowStyle },
            links.map((link) => link.href
              ? h('a', {
                  key: link.label,
                  ...externalLinkProps(link.href),
                  style: { ...smallButtonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' },
                }, link.label)
              : h('button', {
                  key: link.label, type: 'button', style: smallButtonStyle, onClick: link.onClick,
                }, link.label))) : null,
        ),
      )
    }
    // Set by apply(ctx): opens a Workspace blank conversation with this prompt pre-filled.
    let guideSessionStarter = null

    /**
     * Build the prompt pasted into a new conversation by the "让 DS 指导配置" button.
     * Plain text only: uiWorkspace.startSession carries the prompt as a composer draft.
     */
    function buildPublicGuidePrompt({ overview, tunnel, certificate, settings, deviceHosts, publicAccess }) {
      const publicUrl = String(overview?.publicUrl ?? settings?.publicUrl ?? '').trim()
      const device = overview?.deviceAccess ?? {}
      const appHost = String(device.appHost ?? deviceHosts?.appHost ?? '').trim()
      const authHost = String(device.authHost ?? deviceHosts?.authHost ?? '').trim()
      const honeypotHost = String(device.honeypotHost ?? deviceHosts?.honeypotHost ?? '').trim()
      const certDomains = Array.isArray(certificate?.domains) ? certificate.domains.map(String) : []
      const tunnelSummary = tunnel?.configured === true
        ? `${tunnel.running === true ? '运行中' : '未运行'}（managed=${tunnel.managed === true ? 'true' : 'false'}，连接数=${tunnel.connectionCount ?? '未知'}${tunnel.tunnelName ? `，隧道=${tunnel.tunnelName}` : ''}${tunnel.problem ? `，最近问题：${tunnel.problem}` : ''}）`
        : '未配置或未启用插件托管'
      const state = [
        `- 公网访问开关：${publicAccess ? '已开启' : '已关闭'}`,
        `- 外部访问地址 publicUrl：${publicUrl || '（未填写）'}`,
        `- 设备授权 deviceAccess：${device.enabled === true ? '已启用' : '未启用'}；真实登录页 appHost=${appHost || '（未填写）'}；设备授权页 authHost=${authHost || '（未填写）'}；蜜罐登录页 honeypotHost=${honeypotHost || '（未填写）'}；蜜罐开关=${device.honeypotEnabled === true ? '开' : '关'}；API Token 文件=${device.tokenConfigured === true ? '已存在' : '未找到'}`,
        `- 插件托管的 cloudflared：${tunnelSummary}`,
        `- 当前源站证书：${certificate?.available === true ? `可用，有效期至 ${certificate.validTo ?? '未知'}，SAN=${certDomains.length > 0 ? certDomains.join('、') : '（空）'}` : '不可用或尚未生成'}`,
        `- 本机监听：${overview?.host ?? '（未知）'}:${overview?.port ?? '（未知）'}；配置文件通常在 %USERPROFILE%/.dsh/lan-remote.json（设置了 DSH_HOME 时以 DSH_HOME 为准）`,
        `- 插件配置指引：${configuredGuideUrl(overview)}`,
      ].join('\n')
      return [
        '你是 DshLink（DeepSeek Harness 远程访问插件）的公网接入配置向导。请用简体中文全程手把手带我按步骤从零完成 Cloudflare 域名托管、DNS、Cloudflare Tunnel、源站证书、WAF/mTLS、Header Transform 与设备授权配置，并在每一步实际验证结果。',
        '',
        '【第一步：立即建立 todo 清单】',
        '在回复任何正文、提出任何问题之前，先调用 todo_write 工具，把下面 13 项任务原样写成本次待办（第 1 项 in_progress，其余 pending）。如果当前会话没有 todo_write 工具，就在回复开头输出同样内容的 Markdown 清单，并在每步更新。todo_write 每次必须提交完整清单（全量替换，不能只提交改动项）；同一时间只保留一个 in_progress。每开始一步先把该项设为 in_progress，完成后设为 completed 再进入下一步。不要并行推进多个步骤，不要删除未完成条目，不要一次讲完所有步骤。',
        '1. 盘点现状：只读检查 DshLink 配置（%USERPROFILE%/.dsh/lan-remote.json）、数据目录、cloudflared 可执行文件与版本、当前证书和 Tunnel 状态。',
        '2. 确认前提与域名：确认是否已有域名、注册商、Cloudflare 账号和预算；没有域名就指导我购买（按我的地区与支付方式推荐注册商，提醒费用与隐私保护），并记录注册商与域名。',
        '3. 将域名接入 Cloudflare：Add a site → Free 计划 → 在注册商处把 NS 改为 Cloudflare 给出的两个地址 → 等待 Active，并记下 Zone ID。',
        '4. 规划并写入三个互不相同的主机名：真实登录 appHost（必须与 publicUrl 主机一致）、设备授权 authHost、蜜罐 honeypotHost；必要时配置 extraHosts。',
        '5. 安装或校验 cloudflared：确认配置的 binary 路径可执行（默认 %USERPROFILE%/.dsh/lan-remote/bin/cloudflared.exe）；没有就按官方方式安装。',
        '6. 创建 Tunnel：cloudflared tunnel login、tunnel create dsh-remote，记录 Tunnel UUID 与凭据 JSON 路径（不要泄露内容）。',
        '7. 编写 cloudflared 的 config.yml ingress：三个主机名都指向本地 https 源站，设置 originServerName 与 caPool，末尾保留 http_status:404，不使用 noTLSVerify。',
        '8. 创建三条 Tunnel DNS 路由（cloudflared tunnel route dns），并在 Cloudflare 确认记录存在。',
        '9. 生成或重签源站证书：SAN 覆盖本地 host、三个公网主机和 extraHosts，确认本地根 CA 文件存在并与 caPool 一致。',
        '10. 配置并启用插件托管 cloudflareTunnel（managed/autoStart/autoRestart/binary/configFile/tunnelName/logFile），备份并校验 lan-remote.json 后重载插件，确认 Tunnel 运行中且连接数大于 0。',
        '11. 配置 Cloudflare TLS/mTLS：Full (strict)、Always Use HTTPS、最低 TLS 1.2；Client Certificates 只添加真实入口主机，且不要拦截无证书请求。',
        '12. 配置访问安全：真实入口 WAF 规则只拦“已出示但验证失败”的证书；Header Transform 两条规则同条件，先 Remove Client-Cert 再 Set Client-Cert。',
        '13. 创建仅限 Zone → SSL and Certificates → Edit 的 API Token，保存到配置的 token 文件并写入 zoneId，重载插件；开启蜜罐、完成一次设备授权窗口，按清单做端到端验证并完成安全收尾。',
        '',
        '【执行方式】',
        '- 一次只推进当前一步：先用两三句话说明这一步的目标、由谁操作（我在 Cloudflare 控制台/注册商处操作，还是由你在这台电脑执行命令）、完成标准和风险，然后给我最短的可执行指令或让我确认结果；验证通过后再更新 todo 进入下一步。',
        '- 先读后写：修改 lan-remote.json 前先复制带时间戳的备份，用 PowerShell 读取并校验 JSON 后再写回；保留其余字段，说明改了哪些键。需要重载插件或重启 DSH 时明确告诉我怎么操作，并等我完成后再验证。',
        '- 需要我付费买域名、改动注册商 NS、在 Cloudflare 控制台点击设置、安装软件或重启服务前，先说明清楚并征得我同意。不要让我把 API Token、密码、私钥或 cloudflared 凭据 JSON 粘贴到聊天里，只让我在本机保存到文件（例如 %USERPROFILE%/.dsh/lan-remote/cf_api_token.txt，使用 Set-Content -NoNewline）。',
        '- 以实读的配置文件和实际运行结果为准；与随附状态或本提示冲突时先指出差异并和我确认。已有且验证有效的步骤可直接标记 completed，不要重复配置。',
        '- 每条命令都看结果再下结论；失败时先诊断（读日志、检查 DNS、证书 SAN、caPool、端口、防火墙、Token 权限），给出修复方案，不要假设“应该好了”。',
        '- 关键约束：publicUrl 必须是真实入口且主机名等于 appHost；三个主机互不相同；真实入口不要创建“无证书即拦截”的 mTLS 规则（设备密钥模式需要无证书请求到达插件）；WAF 条件为 http.host eq "<真实入口主机>" and cf.tls_client_auth.cert_presented and not cf.tls_client_auth.cert_verified，动作 Block（布尔字段不要写 eq true）；两条 Header Transform 同条件、Remove 在前 Set 在后，Set 的值为动态字段 cf.tls_client_auth.cert_rfc9440；不要同时运行系统 cloudflared 服务和插件托管进程；不要用 Flexible SSL，不要使用 noTLSVerify。',
        '- 全部完成后把 13 项都标为 completed，给出最终访问地址（真实入口、授权页、蜜罐页）、仍需我人工处理的事项和后续维护清单。',
        '',
        '【当前已保存状态（点击按钮时读取，可能已经过时）】',
        state,
        '',
        '【参考】插件不内置 cloudflared 安装包，需单独安装并让配置中的 binary 指向实际可执行文件；完整官方说明见插件目录的 lan-remote/docs/GUIDE.md（如果当前工作区可见）以及上面的指引网址。',
        '现在请立即调用 todo_write 建立清单，然后从第 1 项开始。',
      ].join('\n')
    }

    /* Editable list: one entry per row, add one at a time, delete per row. */
    function ListEditor({ items, onChange, placeholder, addLabel = '添加', ariaLabel = '', emptyHint = '', disabled = false }) {
      const [draft, setDraft] = useState('')
      const list = Array.isArray(items) ? items : []
      function add() {
        const parts = String(draft ?? '').split(/[\s,]+/).map((item) => item.trim()).filter(Boolean)
        if (parts.length === 0) return
        const next = [...list]
        for (const part of parts) {
          if (!next.some((item) => String(item).toLowerCase() === part.toLowerCase())) next.push(part)
        }
        if (next.length !== list.length) onChange(next)
        setDraft('')
      }
      return h('div', { style: { display: 'grid', gap: 6 } },
        list.length === 0
          ? (emptyHint ? h('span', { style: hintStyle }, emptyHint) : null)
          : h('ul', { style: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 } },
              list.map((item, index) => h('li', {
                key: `${item}-${index}`,
                style: {
                  display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px 4px 10px', borderRadius: 8,
                  border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
                },
              },
                h('code', { style: { ...codeStyle, flex: 1 } }, String(item)),
                h('button', {
                  type: 'button',
                  style: smallButtonStyle,
                  disabled,
                  'aria-label': `删除 ${item}`,
                  title: `删除 ${item}`,
                  onClick: () => onChange(list.filter((_, itemIndex) => itemIndex !== index)),
                }, '删除'),
              )),
            ),
        h('div', { style: rowStyle },
          h('input', {
            value: draft,
            placeholder,
            'aria-label': ariaLabel,
            disabled,
            style: { ...inputStyle, flex: '1 1 180px' },
            onChange: (event) => setDraft(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                add()
              }
            },
          }),
          h('button', {
            type: 'button', style: smallButtonStyle,
            disabled: disabled || draft.trim() === '',
            onClick: add,
          }, addLabel),
        ),
      )
    }

    /* Read-only list rows; same visual language as ListEditor. */
    function ListDisplay({ items, emptyText = '（空）' }) {
      const list = Array.isArray(items) ? items : []
      if (list.length === 0) return h('span', { style: hintStyle }, emptyText)
      return h('ul', { style: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 } },
        list.map((item, index) => h('li', {
          key: `${item}-${index}`,
          style: {
            display: 'flex', alignItems: 'center', gap: 8, padding: '4px 10px', borderRadius: 8,
            border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
          },
        }, h('code', { style: { ...codeStyle, flex: 1 } }, String(item)))))
    }

    const AVATARS = [
      { id: 'a', label: 'A', src: '/m/avatars/a.jpg' },
      { id: 'b', label: 'B', src: '/m/avatars/b.jpg' },
      { id: 'c', label: 'C', src: '/m/avatars/c.jpg' },
      { id: 'd', label: 'D', src: '/m/avatars/d.jpg' },
      { id: 'e', label: 'E', src: '/m/avatars/e.jpg' },
      { id: 'f', label: 'F', src: '/m/avatars/f.jpg' },
      { id: 'g', label: 'G', src: '/m/avatars/g.jpg' },
      { id: 'h', label: 'H', src: '/m/avatars/h.gif', animated: true },
      { id: 'i', label: 'I', src: '/m/avatars/i.gif', animated: true },
      { id: 'j', label: 'J', src: '/m/avatars/j.gif', animated: true },
    ]
    const AVATAR_SIZES = [24, 32, 40, 48]
    const MAX_CUSTOM_AVATAR_BYTES = 2 * 1024 * 1024
    const DEFAULT_ASSISTANT_NAME = 'DeepSeek'
    const MAX_ASSISTANT_NAME_LENGTH = 24
    const DSHLINK_VERSION = '1.0.3'
    const DSHLINK_REPO_URL = 'https://github.com/Z2IRIM/DshLink'

    function dynamicAvatarTag() {
      return h('span', {
        'aria-hidden': true,
        style: {
          position: 'absolute', right: 4, bottom: 4, padding: '1px 6px', borderRadius: 999,
          fontSize: 10, fontWeight: 600, lineHeight: 1.5, whiteSpace: 'nowrap',
          color: 'var(--dsw-alias-label-primary-foreground)',
          background: 'var(--dsw-alias-button-primary-fill)',
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.25)', pointerEvents: 'none',
        },
      }, '动态')
    }

    async function admin(path, init = {}) {
      const headers = { ...(init.headers ?? {}) }
      if (typeof init.body === 'string' && headers['content-type'] === undefined) {
        headers['content-type'] = 'application/json'
      }
      const response = await fetch('/m/admin/api' + path, {
        credentials: 'same-origin',
        ...init,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `${response.status} ${response.statusText}`)
      return data
    }

    async function isGifAvatarFile(file) {
      try {
        const head = new Uint8Array(await file.slice(0, 6).arrayBuffer())
        if (head.length < 6) return false
        const signature = String.fromCharCode(...head)
        return signature === 'GIF87a' || signature === 'GIF89a'
      } catch {
        return false
      }
    }

    async function ensureAvatarImageLoads(file) {
      const url = URL.createObjectURL(file)
      try {
        await new Promise((resolve, reject) => {
          const image = new Image()
          image.onload = () => { resolve() }
          image.onerror = () => { reject(new Error('无法读取该图片')) }
          image.src = url
        })
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    /* Center-crop the chosen static picture to a square 256px PNG before upload. */
    async function squareAvatarBlob(file, size = 256) {
      const url = URL.createObjectURL(file)
      try {
        const image = await new Promise((resolve, reject) => {
          const img = new Image()
          img.onload = () => { resolve(img) }
          img.onerror = () => { reject(new Error('无法读取该图片')) }
          img.src = url
        })
        const width = image.naturalWidth || image.width
        const height = image.naturalHeight || image.height
        const side = Math.min(width, height)
        if (!side) throw new Error('无法读取该图片')
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (ctx === null) throw new Error('无法处理该图片')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size)
        return await new Promise((resolve, reject) => {
          canvas.toBlob((blob) => {
            if (blob) resolve(blob)
            else reject(new Error('无法处理该图片'))
          }, 'image/png')
        })
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    function formatTime(value) {
      if (value === null || value === undefined) return '从未'
      try { return new Date(value).toLocaleString() } catch { return String(value) }
    }

    function updateSourceLabel(source) {
      if (source === 'release') return 'GitHub Release'
      if (source === 'tag') return 'Git 标签'
      if (source === 'branch') return '默认分支 package.json'
      return 'GitHub 仓库'
    }

    const HONEYPOT_FLAG_LABELS = {
      empty: '空',
      truncated: '已截断',
      multiline: '多行',
      control: '控制字符',
      bidi: '双向控制符',
      'zero-width': '零宽字符',
      'encoded-blob': '疑似编码块',
      'instruction-like': '疑似指令',
    }
    const HONEYPOT_PAYLOAD_LABELS = { username: '用户名', password: '密码', userAgent: 'UA', host: 'Host', cfRay: 'CF-Ray' }

    function honeypotFieldLine(label, summary) {
      const length = Number.isFinite(summary?.length) ? summary.length : 0
      const flags = Array.isArray(summary?.flags) ? summary.flags : []
      const labels = flags.map((flag) => HONEYPOT_FLAG_LABELS[flag] ?? flag)
      return `${label}：${length} 字符${labels.length > 0 ? ` · 标记：${labels.join('、')}` : ''}`
    }

    // Make attacker text inert for a human reader: no invisible direction changes,
    // no control characters, and line breaks are shown as visible escapes.
    function escapeUntrustedText(value) {
      return String(value ?? '')
        .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u200b-\u200d\u2060\ufeff]/g, (ch) => `\\u${ch.codePointAt(0).toString(16).padStart(4, '0')}`)
        .replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t')
        .replace(/[\u0000-\u001f\u007f-\u009f]/g, (ch) => `\\x${ch.codePointAt(0).toString(16).padStart(2, '0')}`)
    }

    function formatDuration(ms) {
      const total = Math.max(0, Math.floor(Number(ms) / 1000))
      if (!Number.isFinite(total)) return '—'
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const seconds = total % 60
      if (hours > 0) return `${hours} 小时 ${minutes} 分`
      if (minutes > 0) return `${minutes} 分 ${seconds} 秒`
      return `${seconds} 秒`
    }

    const HONEYPOT_COUNTERMEASURE_OPTIONS = [
      { value: 'prompt', label: '反制提示词', hint: '同一 IP 在统计窗口内未授权登录失败达到激活次数后，将配置的提示词作为登录错误返回；可设置发送提示词后的行为为限流或屏蔽 IP。' },
      { value: 'rateLimit', label: '限流 IP', hint: '同一 IP 在统计窗口内未授权登录失败超过上限后，从该次起在限制时长内按设定速率限制响应流量（1 kbps = 1000 bit/s），期间继续记录尝试。' },
      { value: 'block', label: '屏蔽访问 IP', hint: '同一 IP 在统计窗口内未授权登录失败达到设定次数后，在限制时长内访问蜜罐入口（含登录页）直接返回 HTTP 403。' },
      { value: 'none', label: '无（仅记录）', hint: '只记录尝试并返回通用登录失败，不触发反制。' },
    ]
    const HONEYPOT_PROMPT_AFTER_OPTIONS = [
      { value: 'none', label: '无（仅返回提示词）', hint: '只返回反制提示词，不追加限流或屏蔽。' },
      { value: 'rateLimit', label: '限流 IP', hint: '未发送提示词前不会限流；提示词发送后按下方限流设置的统计窗口与访问失败次数上限执行，触发后按速率限制响应流量并持续限制时长。' },
      { value: 'block', label: '屏蔽 IP', hint: '未发送提示词前不会屏蔽；提示词发送后按下方屏蔽设置的统计窗口与访问失败次数执行，触发后在限制时长内返回 HTTP 403。' },
    ]
    const HONEYPOT_DEFAULTS = {
      countermeasure: 'prompt', promptAttempts: 10, promptWindowHours: 24, promptAfter: 'none',
      rateMaxAttempts: 5, rateWindowHours: 1, rateDurationHours: 1, rateKbps: 64,
      blockMaxAttempts: 5, blockWindowHours: 1, blockDurationSeconds: 3600,
    }
    function honeypotConfigFromSettings(settings) {
      const rate = settings?.honeypotRateLimit ?? {}
      const block = settings?.honeypotBlock ?? {}
      const pick = (value, fallback) => (Number.isInteger(value) ? value : fallback)
      return {
        countermeasure: HONEYPOT_COUNTERMEASURE_OPTIONS.some((option) => option.value === settings?.honeypotCountermeasure)
          ? settings.honeypotCountermeasure : HONEYPOT_DEFAULTS.countermeasure,
        promptAttempts: pick(settings?.honeypotPromptAttempts, HONEYPOT_DEFAULTS.promptAttempts),
        promptWindowHours: pick(settings?.honeypotPromptWindowHours, HONEYPOT_DEFAULTS.promptWindowHours),
        promptAfter: HONEYPOT_PROMPT_AFTER_OPTIONS.some((option) => option.value === settings?.honeypotPromptAfter)
          ? settings.honeypotPromptAfter : HONEYPOT_DEFAULTS.promptAfter,
        rateMaxAttempts: pick(rate.maxAttempts, HONEYPOT_DEFAULTS.rateMaxAttempts),
        rateWindowHours: pick(rate.windowHours, HONEYPOT_DEFAULTS.rateWindowHours),
        rateDurationHours: pick(rate.durationHours, HONEYPOT_DEFAULTS.rateDurationHours),
        rateKbps: pick(rate.kbps, HONEYPOT_DEFAULTS.rateKbps),
        blockMaxAttempts: pick(block.maxAttempts, HONEYPOT_DEFAULTS.blockMaxAttempts),
        blockWindowHours: pick(block.windowHours, HONEYPOT_DEFAULTS.blockWindowHours),
        blockDurationSeconds: pick(block.durationSeconds, HONEYPOT_DEFAULTS.blockDurationSeconds),
      }
    }
    function honeypotFormFromConfig(config) {
      return {
        countermeasure: config.countermeasure,
        promptAttempts: String(config.promptAttempts),
        promptWindowHours: String(config.promptWindowHours),
        promptAfter: config.promptAfter,
        rateMaxAttempts: String(config.rateMaxAttempts),
        rateWindowHours: String(config.rateWindowHours),
        rateDurationHours: String(config.rateDurationHours),
        rateKbps: String(config.rateKbps),
        blockMaxAttempts: String(config.blockMaxAttempts),
        blockWindowHours: String(config.blockWindowHours),
        blockDurationSeconds: String(config.blockDurationSeconds),
      }
    }
    function aboutGlyph(children) {
      return h('svg', {
        width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, style: { display: 'block' },
      }, ...children)
    }
    const ABOUT_GLYPHS = {
      mobile: aboutGlyph([
        h('rect', { key: 'body', x: 6.5, y: 2.5, width: 11, height: 19, rx: 2.6 }),
        h('path', { key: 'home', d: 'M10.2 18.2h3.6' }),
      ]),
      users: aboutGlyph([
        h('circle', { key: 'head', cx: 9, cy: 8, r: 3.2 }),
        h('path', { key: 'shoulders', d: 'M2.8 19.2c0-3.1 2.8-5.2 6.2-5.2s6.2 2.1 6.2 5.2' }),
        h('path', { key: 'peer-head', d: 'M16.2 5.4a3 3 0 0 1 0 5.6' }),
        h('path', { key: 'peer-body', d: 'M17.7 14.4c2 .6 3.5 2 3.5 4.4' }),
      ]),
      shield: aboutGlyph([
        h('path', { key: 'shield', d: 'M12 3.2 19 6v5.4c0 4.3-2.8 7.7-7 9.4-4.2-1.7-7-5.1-7-9.4V6l7-2.8Z' }),
        h('path', { key: 'check', d: 'm9 11.9 2.1 2.1 4-4.2' }),
      ]),
      eye: aboutGlyph([
        h('path', { key: 'eye', d: 'M2.8 12c2.2-4 5.3-6 9.2-6s7 2 9.2 6c-2.2 4-5.3 6-9.2 6s-7-2-9.2-6Z' }),
        h('circle', { key: 'iris', cx: 12, cy: 12, r: 2.7 }),
      ]),
    }

    function aboutFeatureCard({ title, description, accent, glyph }) {
      return h('div', {
        style: {
          display: 'grid', gap: 6, alignContent: 'start', padding: '14px 15px', borderRadius: 14,
          border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
        },
      },
        h('span', {
          'aria-hidden': true,
          style: {
            width: 30, height: 30, borderRadius: 9, display: 'inline-grid', placeItems: 'center',
            color: accent,
            background: `color-mix(in srgb, ${accent} 14%, transparent)`,
            border: `1px solid color-mix(in srgb, ${accent} 28%, transparent)`,
          },
        }, glyph),
        h('strong', { style: { fontSize: 13, fontWeight: 600, lineHeight: 1.4 } }, title),
        h('span', { style: { fontSize: 12, lineHeight: 1.65, color: 'var(--dsw-alias-label-secondary)' } }, description),
      )
    }

    function UsersCard() {
      const [overview, setOverview] = useState(undefined)
      const [activeTab, setActiveTab] = useState('access')
      const [users, setUsers] = useState([])
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const [form, setForm] = useState({ username: '', password: '', role: 'operator', dailyTokenLimit: '', allowedModels: [] })
      const [confirmDelete, setConfirmDelete] = useState('')
      const [resetFor, setResetFor] = useState('')
      const [resetPassword, setResetPassword] = useState('')
      const [settings, setSettings] = useState({ publicUrl: '', allowCidrs: [], extraHosts: [], honeypotPrompt: '' })
      const [settingsError, setSettingsError] = useState('')
      const [settingsBusy, setSettingsBusy] = useState(false)
      const [avatar, setAvatar] = useState('h')
      const [avatarSize, setAvatarSize] = useState(24)
      const [customAvatar, setCustomAvatar] = useState(false)
      const [customAvatarAnimated, setCustomAvatarAnimated] = useState(false)
      const [avatarAnimated, setAvatarAnimated] = useState(false)
      const [avatarVersion, setAvatarVersion] = useState('')
      const [avatarBusy, setAvatarBusy] = useState(false)
      const [avatarError, setAvatarError] = useState('')
      const [avatarMessage, setAvatarMessage] = useState('')
      const [assistantName, setAssistantName] = useState(DEFAULT_ASSISTANT_NAME)
      const [assistantNameDraft, setAssistantNameDraft] = useState(DEFAULT_ASSISTANT_NAME)
      const [assistantNameBusy, setAssistantNameBusy] = useState(false)
      const [assistantNameError, setAssistantNameError] = useState('')
      const [assistantNameMessage, setAssistantNameMessage] = useState('')
      const avatarInput = useRef(null)
      const [certificate, setCertificate] = useState(undefined)
      const [certMessage, setCertMessage] = useState('')
      const [certSupported, setCertSupported] = useState(true)
      const [certDialog, setCertDialog] = useState(null)
      const [certDialogError, setCertDialogError] = useState('')
      const [certDialogBusy, setCertDialogBusy] = useState(false)
      const [certError, setCertError] = useState('')
      const [certNotice, setCertNotice] = useState('')
      const [publicAccess, setPublicAccess] = useState(true)
      const [publicAccessBusy, setPublicAccessBusy] = useState(false)
      const [publicAccessError, setPublicAccessError] = useState('')
      const [publicAccessNotice, setPublicAccessNotice] = useState('')
      const [lanAccess, setLanAccess] = useState(true)
      const [lanAccessBusy, setLanAccessBusy] = useState(false)
      const [lanAccessError, setLanAccessError] = useState('')
      const [lanAccessNotice, setLanAccessNotice] = useState('')
      const [lanPortDraft, setLanPortDraft] = useState('')
      const [lanPortBusy, setLanPortBusy] = useState(false)
      const [lanPortError, setLanPortError] = useState('')
      const [lanPortNotice, setLanPortNotice] = useState('')
      const [firewall, setFirewall] = useState(null)
      const [firewallBusy, setFirewallBusy] = useState(false)
      const [firewallError, setFirewallError] = useState('')
      const [firewallNotice, setFirewallNotice] = useState('')
      const [authorization, setAuthorization] = useState({ active: false })
      const [devices, setDevices] = useState([])
      const [deviceBusy, setDeviceBusy] = useState(false)
      const [deviceError, setDeviceError] = useState('')
      const [confirmDevice, setConfirmDevice] = useState('')
      const [clock, setClock] = useState(Date.now())
      const [deviceHosts, setDeviceHosts] = useState({ appHost: '', authHost: '', honeypotHost: '' })
      const [honeypotEnabled, setHoneypotEnabled] = useState(false)
      const [honeypotToggleBusy, setHoneypotToggleBusy] = useState(false)
      const [honeypotToggleError, setHoneypotToggleError] = useState('')
      const [honeypotToggleNotice, setHoneypotToggleNotice] = useState('')
      const [honeypotPromptBusy, setHoneypotPromptBusy] = useState(false)
      const [honeypotPromptError, setHoneypotPromptError] = useState('')
      const [honeypotLogOpen, setHoneypotLogOpen] = useState(false)
      const [honeypotLogBusy, setHoneypotLogBusy] = useState(false)
      const [honeypotLogError, setHoneypotLogError] = useState('')
      const [honeypotLogs, setHoneypotLogs] = useState([])
      const [honeypotLogInfo, setHoneypotLogInfo] = useState({ total: 0, fileSize: 0, mtime: null })
      const [honeypotPayloads, setHoneypotPayloads] = useState({})
      const [tunnel, setTunnel] = useState(null)
      const [tunnelBusy, setTunnelBusy] = useState(false)
      const [tunnelError, setTunnelError] = useState('')
      const [tunnelMessage, setTunnelMessage] = useState('')
      const [tunnelLogOpen, setTunnelLogOpen] = useState(false)
      const [tunnelLogs, setTunnelLogs] = useState([])
      const [tunnelLogBusy, setTunnelLogBusy] = useState(false)
      const [tunnelLogError, setTunnelLogError] = useState('')
      const [honeypotConfig, setHoneypotConfig] = useState({
        countermeasure: 'prompt', promptAttempts: 10, promptWindowHours: 24, promptAfter: 'none',
        rateMaxAttempts: 5, rateWindowHours: 1, rateDurationHours: 1, rateKbps: 64,
        blockMaxAttempts: 5, blockWindowHours: 1, blockDurationSeconds: 3600,
      })
      const [honeypotForm, setHoneypotForm] = useState({
        countermeasure: 'prompt', promptAttempts: '10', promptWindowHours: '24', promptAfter: 'none',
        rateMaxAttempts: '5', rateWindowHours: '1', rateDurationHours: '1', rateKbps: '64',
        blockMaxAttempts: '5', blockWindowHours: '1', blockDurationSeconds: '3600',
      })
      const [honeypotBlacklist, setHoneypotBlacklist] = useState([])
      const [honeypotBlacklistBusy, setHoneypotBlacklistBusy] = useState(false)
      const [honeypotBlacklistError, setHoneypotBlacklistError] = useState('')
      const [honeypotReleasing, setHoneypotReleasing] = useState('')
      const [isolation, setIsolation] = useState(undefined)
      const [isolationMessage, setIsolationMessage] = useState('')
      const [isolationSettings, setIsolationSettings] = useState({
        activeMode: 'shared', persistedMode: 'shared', restartRequired: false, managedRoot: null,
      })
      const [isolationModeDraft, setIsolationModeDraft] = useState('shared')
      const [isolationUnlocked, setIsolationUnlocked] = useState(false)
      const [isolationForm, setIsolationForm] = useState({
        workspaceName: '', workspacePath: '',
        assignUser: '', assignWorkspace: '', assignRole: 'editor',
        runtimeUser: '', runtimeUrl: '',
      })
      const [createWorkspaceIds, setCreateWorkspaceIds] = useState([])
      const [createWorkspaceRoles, setCreateWorkspaceRoles] = useState({})
      const [createNewWorkspaceName, setCreateNewWorkspaceName] = useState('')
      const [createNewWorkspacePath, setCreateNewWorkspacePath] = useState('')
      const [createNewWorkspaceRole, setCreateNewWorkspaceRole] = useState('editor')
      const [editingWorkspaceUser, setEditingWorkspaceUser] = useState('')
      const [editWorkspaceIds, setEditWorkspaceIds] = useState([])
      const [editWorkspaceRoles, setEditWorkspaceRoles] = useState({})
      const [editNewWorkspaceName, setEditNewWorkspaceName] = useState('')
      const [editNewWorkspacePath, setEditNewWorkspacePath] = useState('')
      const [editNewWorkspaceRole, setEditNewWorkspaceRole] = useState('editor')
      const [sandboxWorkspaceId, setSandboxWorkspaceId] = useState('')
      const [sandboxDraft, setSandboxDraft] = useState({ enabled: true, readOnly: false, network: 'model-only' })
      const [modelCatalog, setModelCatalog] = useState({ groups: [] })
      const [editingPolicyUser, setEditingPolicyUser] = useState('')
      const [policyDraft, setPolicyDraft] = useState({ dailyTokenLimit: '', allowedModels: [] })
      const [guideChatNotice, setGuideChatNotice] = useState('')
      const [pluginVersion, setPluginVersion] = useState(DSHLINK_VERSION)
      const [updateInfo, setUpdateInfo] = useState(undefined)
      const [updateChecking, setUpdateChecking] = useState(false)
      const [updateApplying, setUpdateApplying] = useState(false)
      const [updateChecked, setUpdateChecked] = useState(false)
      const [updateError, setUpdateError] = useState('')
      const [updateNotice, setUpdateNotice] = useState('')

      const load = useCallback(async () => {
        try {
          const [o, u, s, c, a, d, tn, bl, iso, models] = await Promise.all([
            admin('/overview'),
            admin('/users'),
            admin('/settings'),
            admin('/certificate').catch((e) => ({ certificate: { available: false, error: e.message }, supported: false })),
            admin('/authorize').catch(() => ({ authorization: { active: false } })),
            admin('/devices').catch(() => ({ devices: [] })),
            admin('/tunnel').catch(() => ({ tunnel: null })),
            admin('/honeypot/blacklist').catch(() => ({ entries: [] })),
            admin('/isolation').catch(() => ({ enabled: false })),
            admin('/models').catch(() => ({ available: false, groups: [] })),
          ])
          setOverview(o)
          if (typeof o?.version === 'string' && o.version !== '') setPluginVersion(o.version)
          setUsers(u.users)
          setSettings({
            publicUrl: s.settings?.publicUrl ?? '',
            allowCidrs: Array.isArray(s.settings?.allowCidrs) ? s.settings.allowCidrs : [],
            extraHosts: mergeHostEntries(s.settings?.extraHosts, s.settings?.domains),
            honeypotPrompt: s.settings?.honeypotPrompt ?? '',
          })
          setAvatar(s.settings?.avatar ?? 'h')
          setAvatarSize(s.settings?.avatarSize ?? 24)
          setCustomAvatar(s.settings?.customAvatar === true)
          setCustomAvatarAnimated(s.settings?.customAvatarAnimated === true)
          setAvatarAnimated(s.settings?.avatarAnimated === true)
          setAvatarVersion(s.settings?.avatarVersion ?? '')
          const savedAssistantName = s.settings?.assistantName ?? DEFAULT_ASSISTANT_NAME
          setAssistantName(savedAssistantName)
          setAssistantNameDraft(savedAssistantName)
          setCertSupported(c.supported !== false)
          setCertificate(c.certificate ?? { available: false, error: '证书信息不可用' })
          setPublicAccess(s.settings?.publicAccess !== false)
          setLanAccess(s.settings?.lanAccess !== false)
          setLanPortDraft(String(s.settings?.port ?? o?.port ?? ''))
          const deviceAccessSettings = s.settings?.deviceAccess
          setDeviceHosts({
            appHost: deviceAccessSettings?.appHost ?? '',
            authHost: deviceAccessSettings?.authHost ?? '',
            honeypotHost: deviceAccessSettings?.honeypotHost ?? '',
          })
          setHoneypotEnabled(deviceAccessSettings?.enabled === true && deviceAccessSettings?.honeypotEnabled !== false)
          const nextHoneypotConfig = honeypotConfigFromSettings(s.settings ?? {})
          setHoneypotConfig(nextHoneypotConfig)
          setHoneypotForm(honeypotFormFromConfig(nextHoneypotConfig))
          setHoneypotBlacklist(Array.isArray(bl.entries) ? bl.entries : [])
          setAuthorization(a.authorization ?? { active: false })
          setDevices(d.devices ?? [])
          setTunnel(tn.tunnel ?? null)
          setIsolation(iso?.enabled === true ? iso : null)
          if (s.settings?.isolation) {
            setIsolationSettings(s.settings.isolation)
            setIsolationModeDraft(s.settings.isolation.persistedMode ?? 'shared')
          }
          setModelCatalog(models?.available === true ? models : { groups: [] })
        } catch (e) { setError(e.message) }
      }, [])

      const checkPluginUpdate = useCallback(async (force = false) => {
        if (updateChecking || updateApplying) return
        setUpdateChecking(true)
        setUpdateError('')
        setUpdateNotice('')
        try {
          const info = await admin('/update/check' + (force ? '?force=1' : ''))
          setUpdateInfo(info)
          if (typeof info.currentVersion === 'string') setPluginVersion(info.currentVersion)
        } catch (e) {
          setUpdateError(e.message || '检查更新失败')
        } finally {
          setUpdateChecking(false)
        }
      }, [updateChecking, updateApplying])

      const applyPluginUpdate = useCallback(async () => {
        if (updateApplying || updateChecking || !updateInfo?.latestVersion) return
        setUpdateApplying(true)
        setUpdateError('')
        setUpdateNotice('')
        try {
          const result = await admin('/update/apply', {
            method: 'POST',
            body: JSON.stringify({ version: updateInfo.latestVersion }),
          })
          const version = result.toVersion || result.latestVersion || updateInfo.latestVersion
          setPluginVersion(version)
          setUpdateInfo({ ...updateInfo, currentVersion: version, latestVersion: version, available: false })
          setUpdateNotice(result.message || (result.updated === false
            ? `当前已是最新版本 v${version}。`
            : `已更新到 v${version}，重启 DSH 后生效。`))
          setUpdateChecked(true)
        } catch (e) {
          setUpdateError(e.message || '更新失败')
        } finally {
          setUpdateApplying(false)
        }
      }, [updateApplying, updateChecking, updateInfo])

      useEffect(() => { load() }, [load])

      useEffect(() => {
        if (activeTab !== 'about' || updateChecked) return
        setUpdateChecked(true)
        void checkPluginUpdate(false)
      }, [activeTab, updateChecked, checkPluginUpdate])

      useEffect(() => {
        if (!certDialog) return undefined
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !certDialogBusy) {
            setCertDialog(null)
            setCertDialogError('')
          }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [certDialog, certDialogBusy])

      useEffect(() => {
        if (!authorization?.active) return undefined
        const refresh = async () => {
          try {
            const [a, d] = await Promise.all([admin('/authorize'), admin('/devices')])
            setAuthorization(a.authorization ?? { active: false })
            setDevices(d.devices ?? [])
          } catch {}
        }
        const refreshTimer = setInterval(() => { void refresh() }, 2000)
        const tickTimer = setInterval(() => setClock(Date.now()), 1000)
        return () => {
          clearInterval(refreshTimer)
          clearInterval(tickTimer)
        }
      }, [authorization?.active])

      useEffect(() => {
        const refresh = async () => {
          try {
            const data = await admin('/tunnel')
            setTunnel(data.tunnel ?? null)
          } catch {}
        }
        const timer = setInterval(() => { void refresh() }, 3000)
        return () => clearInterval(timer)
      }, [])

      async function tunnelAction(action) {
        if (tunnelBusy) return
        setTunnelBusy(true)
        setTunnelError('')
        setTunnelMessage('')
        try {
          const data = await admin(`/tunnel/${action}`, { method: 'POST' })
          setTunnel(data.tunnel ?? null)
          setTunnelMessage(action === 'start' ? '已启动' : action === 'stop' ? '已停止' : '已重启')
        } catch (e) {
          setTunnelError(e.message)
          try {
            const data = await admin('/tunnel')
            setTunnel(data.tunnel ?? null)
          } catch {}
        } finally { setTunnelBusy(false) }
      }
      async function patchTunnel(patch) {
        if (tunnelBusy) return
        setTunnelBusy(true)
        setTunnelError('')
        setTunnelMessage('')
        try {
          const data = await admin('/tunnel', { method: 'PATCH', body: JSON.stringify(patch) })
          setTunnel(data.tunnel ?? null)
        } catch (e) { setTunnelError(e.message) } finally { setTunnelBusy(false) }
      }
      async function loadTunnelLogs() {
        if (tunnelLogBusy) return
        setTunnelLogBusy(true)
        setTunnelLogError('')
        try {
          const data = await admin('/tunnel/logs?limit=120')
          setTunnelLogs(Array.isArray(data.entries) ? data.entries : [])
        } catch (e) { setTunnelLogError(e.message) } finally { setTunnelLogBusy(false) }
      }
      function toggleTunnelLogs() {
        if (tunnelLogOpen) { setTunnelLogOpen(false); return }
        setTunnelLogOpen(true)
        void loadTunnelLogs()
      }

      async function startAuthorization() {        if (deviceBusy) return
        setDeviceBusy(true)
        setDeviceError('')
        try {
          const result = await admin('/authorize/start', { method: 'POST' })
          setAuthorization(result.authorization ?? { active: false })
          setClock(Date.now())
        } catch (e) { setDeviceError(e.message) } finally { setDeviceBusy(false) }
      }
      async function stopAuthorization() {
        if (deviceBusy) return
        setDeviceBusy(true)
        setDeviceError('')
        try {
          await admin('/authorize/stop', { method: 'POST' })
          setAuthorization({ active: false })
          await load()
        } catch (e) { setDeviceError(e.message) } finally { setDeviceBusy(false) }
      }
      function revokeDevice(device) {
        if (confirmDevice !== device.id) {
          setConfirmDevice(device.id)
          return
        }
        setConfirmDevice('')
        if (deviceBusy) return
        setDeviceBusy(true)
        setDeviceError('')
        try {
          void admin(`/devices/${encodeURIComponent(device.id)}`, { method: 'DELETE' })
            .then((result) => {
              if (result?.cloudflareRevoked === false) {
                setDeviceError('设备已从本机白名单移除，但 Cloudflare 证书吊销失败；请到 Cloudflare 控制台手动吊销该证书。')
              }
              return load()
            })
            .catch((e) => setDeviceError(e.message))
            .finally(() => setDeviceBusy(false))
        } catch (e) { setDeviceError(e.message); setDeviceBusy(false) }
      }

      function currentSettingsPayload() {
        const payload = {
          publicUrl: settings.publicUrl.trim(),
          allowCidrs: Array.isArray(settings.allowCidrs) ? settings.allowCidrs : [],
          extraHosts: Array.isArray(settings.extraHosts) ? settings.extraHosts : [],
          domains: [],
          honeypotPrompt: settings.honeypotPrompt,
        }
        if (overview?.deviceAccess?.enabled === true) {
          payload.deviceAccess = {
            appHost: deviceHosts.appHost.trim(),
            authHost: deviceHosts.authHost.trim(),
            honeypotHost: deviceHosts.honeypotHost.trim(),
          }
        }
        return payload
      }
      async function saveSettings() {
        if (settingsBusy) return
        setSettingsBusy(true)
        setSettingsError('')
        setCertMessage('')
        try {
          await admin('/settings', { method: 'PATCH', body: JSON.stringify(currentSettingsPayload()) })
          await load()
        } catch (e) { setSettingsError(e.message) } finally { setSettingsBusy(false) }
      }
      async function togglePublicAccess() {
        if (publicAccessBusy) return
        const next = !publicAccess
        setPublicAccessBusy(true)
        setPublicAccessError('')
        setPublicAccessNotice('')
        try {
          const result = await admin('/settings', { method: 'PATCH', body: JSON.stringify({ publicAccess: next }) })
          setPublicAccess(result.settings?.publicAccess === true)
          if (!next && activeTab === 'devices') setActiveTab('access')
          setPublicAccessNotice(next
            ? '公网访问已开启。按“公网配置引导”完成域名、DNS 和 Cloudflare 配置。'
            : '公网访问已关闭；插件托管的 Cloudflare Tunnel 已停止，公网配置会保留。')
          await load()
        } catch (e) {
          setPublicAccessError(e.message)
        } finally {
          setPublicAccessBusy(false)
        }
      }
      async function toggleLanAccess() {
        if (lanAccessBusy) return
        const next = !lanAccess
        setLanAccessBusy(true)
        setLanAccessError('')
        setLanAccessNotice('')
        try {
          const result = await admin('/settings', { method: 'PATCH', body: JSON.stringify({ lanAccess: next }) })
          setLanAccess(result.settings?.lanAccess !== false)
          setLanAccessNotice(next
            ? '局域网访问已开启，同一 Wi-Fi 下的设备可通过局域网入口访问。'
            : '局域网访问已关闭：局域网设备访问会被拒绝（403）；公网访问不受影响。')
          await load()
        } catch (e) {
          setLanAccessError(e.message)
        } finally {
          setLanAccessBusy(false)
        }
      }
      async function saveLanSettings() {
        if (settingsBusy) return
        setSettingsBusy(true)
        setSettingsError('')
        setLanAccessError('')
        setLanAccessNotice('')
        try {
          await admin('/settings', { method: 'PATCH', body: JSON.stringify({ allowCidrs: settings.allowCidrs }) })
          setLanAccessNotice('局域网来源范围已保存并立即生效。')
          await load()
        } catch (e) {
          setLanAccessError(e.message)
        } finally {
          setSettingsBusy(false)
        }
      }
      async function applyLanPort() {
        if (lanPortBusy) return
        const nextPort = Number(lanPortDraft)
        if (!Number.isInteger(nextPort) || nextPort < 1 || nextPort > 65535) {
          setLanPortError('端口需为 1–65535 的整数')
          return
        }
        setLanPortBusy(true)
        setLanPortError('')
        setLanPortNotice('')
        try {
          const result = await admin('/settings', { method: 'PATCH', body: JSON.stringify({ port: nextPort }) })
          setLanPortDraft(String(result.settings?.port ?? nextPort))
          setLanPortNotice(`监听端口已切换为 ${result.settings?.port ?? nextPort}。如启用了 Cloudflare Tunnel，请同步修改 cloudflared 配置中的 service 端口并重启 Tunnel。`)
          await load()
        } catch (e) {
          setLanPortError(e.message)
        } finally {
          setLanPortBusy(false)
        }
      }
      async function checkLanFirewall() {
        if (firewallBusy) return
        setFirewallBusy(true)
        setFirewallError('')
        setFirewallNotice('')
        try {
          setFirewall(await admin('/lan/firewall?refresh=1'))
        } catch (e) {
          setFirewallError(e.message)
        } finally {
          setFirewallBusy(false)
        }
      }
      async function updateLanFirewall(action) {
        if (firewallBusy) return
        setFirewallBusy(true)
        setFirewallError('')
        setFirewallNotice('')
        try {
          const result = await admin('/lan/firewall', { method: 'POST', body: JSON.stringify({ action }) })
          if (result.firewall) setFirewall(result.firewall)
          setFirewallNotice(result.message || '防火墙规则已更新。')
        } catch (e) {
          setFirewallError(e.message)
        } finally {
          setFirewallBusy(false)
        }
      }
      async function toggleHoneypot() {
        if (honeypotToggleBusy || overview?.deviceAccess?.enabled !== true) return
        const next = !honeypotEnabled
        setHoneypotToggleBusy(true)
        setHoneypotToggleError('')
        setHoneypotToggleNotice('')
        try {
          const result = await admin('/settings', { method: 'PATCH', body: JSON.stringify({ deviceAccess: { honeypotEnabled: next } }) })
          setHoneypotEnabled(result.settings?.deviceAccess?.honeypotEnabled === true)
          await load()
          setHoneypotToggleNotice(next ? '蜜罐已开启。' : '蜜罐已关闭，未通过设备认证的访问将直接返回 403。')
        } catch (e) {
          setHoneypotToggleError(e.message)
        } finally {
          setHoneypotToggleBusy(false)
        }
      }
      async function chooseAvatar(id) {
        if (avatarBusy || avatar === id) return
        setAvatarBusy(true)
        setAvatarError('')
        setAvatarMessage('')
        try {
          const result = await admin('/settings', { method: 'PATCH', body: JSON.stringify({ avatar: id }) })
          setAvatar(result.settings?.avatar ?? id)
          setAvatarAnimated(result.settings?.avatarAnimated === true)
          setAvatarMessage('头像已保存')
        } catch (e) { setAvatarError(e.message) } finally { setAvatarBusy(false) }
      }
      async function chooseAvatarSize(size) {
        if (avatarBusy || avatarSize === size) return
        setAvatarBusy(true)
        setAvatarError('')
        setAvatarMessage('')
        try {
          const result = await admin('/settings', { method: 'PATCH', body: JSON.stringify({ avatarSize: size }) })
          setAvatarSize(result.settings?.avatarSize ?? size)
          setAvatarMessage('对话页头像大小已保存')
        } catch (e) { setAvatarError(e.message) } finally { setAvatarBusy(false) }
      }
      async function uploadAvatar(event) {
        const file = event?.target?.files?.[0]
        if (event?.target) event.target.value = ''
        if (!file || avatarBusy) return
        setAvatarBusy(true)
        setAvatarError('')
        setAvatarMessage('')
        try {
          const type = String(file.type ?? '').toLowerCase()
          if (type && !type.startsWith('image/')) {
            throw new Error('请选择 PNG、JPG、WebP 或 GIF 图片')
          }
          const gif = await isGifAvatarFile(file)
          let blob = file
          let contentType = 'image/gif'
          if (gif) {
            if (file.size > MAX_CUSTOM_AVATAR_BYTES) throw new Error('动态头像 GIF 不能超过 2 MB')
            await ensureAvatarImageLoads(file)
          } else {
            blob = await squareAvatarBlob(file, 256)
            contentType = 'image/png'
          }
          const result = await admin('/avatar', {
            method: 'POST',
            body: blob,
            headers: { 'content-type': contentType },
          })
          setAvatar(result.settings?.avatar ?? 'custom')
          setAvatarSize(result.settings?.avatarSize ?? avatarSize)
          setCustomAvatar(result.settings?.customAvatar === true)
          setCustomAvatarAnimated(result.settings?.customAvatarAnimated === true)
          setAvatarAnimated(result.settings?.avatarAnimated === true)
          setAvatarVersion(result.settings?.avatarVersion ?? '')
          setAvatarMessage(gif ? '动态头像已保存' : '自定义头像已保存')
        } catch (e) { setAvatarError(e.message) } finally { setAvatarBusy(false) }
      }
      async function saveAssistantName(valueInput = assistantNameDraft) {
        if (assistantNameBusy) return
        const value = String(valueInput ?? '').trim()
        setAssistantNameError('')
        setAssistantNameMessage('')
        if (value === '') {
          setAssistantNameError('回复显示名称不能为空')
          return
        }
        if ([...value].length > MAX_ASSISTANT_NAME_LENGTH) {
          setAssistantNameError(`回复显示名称不能超过 ${MAX_ASSISTANT_NAME_LENGTH} 个字符`)
          return
        }
        if (/[\u0000-\u001f\u007f]/u.test(value)) {
          setAssistantNameError('回复显示名称不能包含换行或控制字符')
          return
        }
        setAssistantNameBusy(true)
        try {
          const result = await admin('/settings', { method: 'PATCH', body: JSON.stringify({ assistantName: value }) })
          const saved = result.settings?.assistantName ?? value
          setAssistantName(saved)
          setAssistantNameDraft(saved)
          setAssistantNameMessage('回复显示名称已保存')
        } catch (e) { setAssistantNameError(e.message) } finally { setAssistantNameBusy(false) }
      }
      function resetAssistantName() {
        if (assistantNameBusy) return
        void saveAssistantName(DEFAULT_ASSISTANT_NAME)
      }
      function honeypotCountermeasurePayload() {
        const formValue = (key, label, min, max) => {
          const text = String(honeypotForm[key] ?? '').trim()
          const value = Number(text)
          if (!/^\d+$/.test(text) || !Number.isInteger(value) || value < min || value > max) {
            throw new Error(`${label}必须是 ${min} 到 ${max} 之间的整数`)
          }
          return value
        }
        const durationValue = (key, label, min, max) => {
          const text = String(honeypotForm[key] ?? '').trim()
          const value = Number(text)
          if (!/^\d+$/.test(text) || !Number.isInteger(value) || (value !== 9999 && (value < min || value > max))) {
            throw new Error(`${label}必须是 ${min} 到 ${max} 之间的整数，或 9999（永久限制）`)
          }
          return value
        }
        const readPromptAfter = () => HONEYPOT_PROMPT_AFTER_OPTIONS.some((option) => option.value === honeypotForm.promptAfter)
          ? honeypotForm.promptAfter : 'none'
        const readRateLimitSettings = (target) => {
          target.rateMaxAttempts = formValue('rateMaxAttempts', '访问失败次数上限', 1, 100000)
          target.rateWindowHours = formValue('rateWindowHours', '统计窗口（小时）', 1, 8760)
          target.rateDurationHours = durationValue('rateDurationHours', '限制时长（小时）', 1, 8760)
          target.rateKbps = formValue('rateKbps', '速率限制（kbps）', 1, 1000000)
        }
        const readBlockSettings = (target) => {
          target.blockMaxAttempts = formValue('blockMaxAttempts', '访问失败次数', 1, 100000)
          target.blockWindowHours = formValue('blockWindowHours', '统计窗口（小时）', 1, 8760)
          target.blockDurationSeconds = durationValue('blockDurationSeconds', '屏蔽限制时长（秒）', 1, 604800)
        }
        const next = { ...honeypotConfig }
        if (honeypotForm.countermeasure === 'prompt') {
          next.promptAttempts = formValue('promptAttempts', '激活次数', 1, 1000)
          next.promptWindowHours = formValue('promptWindowHours', '统计窗口（小时）', 1, 8760)
          next.promptAfter = readPromptAfter()
          if (next.promptAfter === 'rateLimit') readRateLimitSettings(next)
          else if (next.promptAfter === 'block') readBlockSettings(next)
        } else if (honeypotForm.countermeasure === 'rateLimit') {
          readRateLimitSettings(next)
        } else if (honeypotForm.countermeasure === 'block') {
          readBlockSettings(next)
        }
        return {
          honeypotCountermeasure: honeypotForm.countermeasure,
          honeypotPrompt: settings.honeypotPrompt,
          honeypotPromptAttempts: next.promptAttempts,
          honeypotPromptWindowHours: next.promptWindowHours,
          honeypotPromptAfter: next.promptAfter,
          honeypotRateLimit: {
            maxAttempts: next.rateMaxAttempts,
            windowHours: next.rateWindowHours,
            durationHours: next.rateDurationHours,
            kbps: next.rateKbps,
          },
          honeypotBlock: {
            maxAttempts: next.blockMaxAttempts,
            windowHours: next.blockWindowHours,
            durationSeconds: next.blockDurationSeconds,
          },
        }
      }
      async function saveHoneypotSettings() {
        if (honeypotPromptBusy) return
        setHoneypotPromptBusy(true)
        setHoneypotPromptError('')
        try {
          await admin('/settings', { method: 'PATCH', body: JSON.stringify(honeypotCountermeasurePayload()) })
          await load()
        } catch (e) { setHoneypotPromptError(e.message) } finally { setHoneypotPromptBusy(false) }
      }
      function honeypotRateLimitFields() {
        return h('div', { style: subsectionStyle },
          h('span', { style: subTitleStyle }, '限流速率'),
          h('div', { style: fieldGridStyle },
            h('label', { style: subsectionFieldStyle },
              h('span', { style: fieldTitleStyle }, '统计窗口（小时）'),
              h('input', {
                type: 'number', min: 1, max: 8760, step: 1,
                value: honeypotForm.rateWindowHours,
                'aria-label': '限流统计窗口小时数',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, rateWindowHours: event.target.value }),
              }),
            ),
            h('label', { style: subsectionFieldStyle },
              h('span', { style: fieldTitleStyle }, '访问失败次数上限'),
              h('input', {
                type: 'number', min: 1, max: 100000, step: 1,
                value: honeypotForm.rateMaxAttempts,
                'aria-label': '限流窗口内访问失败次数上限',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, rateMaxAttempts: event.target.value }),
              }),
            ),
            h('label', { style: subsectionFieldStyle },
              h('span', { style: fieldTitleStyle }, '速率限制（kbps）'),
              h('input', {
                type: 'number', min: 1, max: 1000000, step: 1,
                value: honeypotForm.rateKbps,
                'aria-label': '限流速率限制kbps',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, rateKbps: event.target.value }),
              }),
            ),
            h('label', { style: subsectionFieldStyle },
              h('span', { style: fieldTitleStyle }, '限制时长（小时）'),
              h('input', {
                type: 'number', min: 1, max: 9999, step: 1,
                value: honeypotForm.rateDurationHours,
                'aria-label': '限流限制时长小时数',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, rateDurationHours: event.target.value }),
              }),
            ),
          ),
          h('p', { style: hintStyle }, '限制时长填写 9999 表示永久限制，需在黑名单中手动解除。'),
        )
      }
      function honeypotBlockFields() {
        return h('div', { style: subsectionStyle },
          h('span', { style: subTitleStyle }, '屏蔽触发条件'),
          h('div', { style: fieldGridStyle },
            h('label', { style: subsectionFieldStyle },
              h('span', { style: fieldTitleStyle }, '统计窗口（小时）'),
              h('input', {
                type: 'number', min: 1, max: 8760, step: 1,
                value: honeypotForm.blockWindowHours,
                'aria-label': '屏蔽统计窗口小时数',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, blockWindowHours: event.target.value }),
              }),
            ),
            h('label', { style: subsectionFieldStyle },
              h('span', { style: fieldTitleStyle }, '访问失败次数'),
              h('input', {
                type: 'number', min: 1, max: 100000, step: 1,
                value: honeypotForm.blockMaxAttempts,
                'aria-label': '屏蔽窗口内访问失败次数',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, blockMaxAttempts: event.target.value }),
              }),
            ),
            h('label', { style: subsectionFieldStyle },
              h('span', { style: fieldTitleStyle }, '限制时长（秒）'),
              h('input', {
                type: 'number', min: 1, max: 604800, step: 1,
                value: honeypotForm.blockDurationSeconds,
                'aria-label': '屏蔽限制时长秒数',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, blockDurationSeconds: event.target.value }),
              }),
            ),
          ),
          h('p', { style: hintStyle }, '触发条件：同一 IP 在统计窗口（N 小时）内未授权登录失败达到访问失败次数（M 次）后开始屏蔽；屏蔽期间访问蜜罐入口（含登录页）直接返回 HTTP 403。限制时长填写 9999 表示永久限制，需在黑名单中手动解除。'),
        )
      }
      async function loadHoneypotBlacklist() {
        if (honeypotBlacklistBusy) return
        setHoneypotBlacklistBusy(true)
        setHoneypotBlacklistError('')
        try {
          const data = await admin('/honeypot/blacklist')
          setHoneypotBlacklist(Array.isArray(data.entries) ? data.entries : [])
        } catch (e) {
          setHoneypotBlacklistError(e.message)
        } finally { setHoneypotBlacklistBusy(false) }
      }
      async function releaseHoneypotBlacklist(ip) {
        if (honeypotReleasing) return
        setHoneypotReleasing(ip)
        setHoneypotBlacklistError('')
        try {
          const data = await admin('/honeypot/blacklist/release', { method: 'POST', body: JSON.stringify({ ip }) })
          setHoneypotBlacklist(Array.isArray(data.entries) ? data.entries : [])
        } catch (e) {
          setHoneypotBlacklistError(e.message)
          try {
            const data = await admin('/honeypot/blacklist')
            setHoneypotBlacklist(Array.isArray(data.entries) ? data.entries : [])
          } catch {}
        } finally { setHoneypotReleasing('') }
      }
      async function loadHoneypotLogs() {
        if (honeypotLogBusy) return
        setHoneypotLogBusy(true)
        setHoneypotLogError('')
        try {
          const data = await admin('/honeypot/logs?limit=200')
          setHoneypotLogs(Array.isArray(data.entries) ? data.entries : [])
          setHoneypotLogInfo({ total: Number(data.total) || 0, fileSize: Number(data.fileSize) || 0, mtime: data.mtime ?? null })
          setHoneypotPayloads({})
        } catch (e) {
          setHoneypotLogError(e.message)
        } finally {
          setHoneypotLogBusy(false)
        }
      }
      async function loadHoneypotPayload(entry) {
        const id = entry?.payloadRef
        if (typeof id !== 'string' || id === '') return
        setHoneypotPayloads((prev) => ({ ...prev, [id]: { state: 'loading' } }))
        try {
          const data = await admin('/honeypot/payload?id=' + encodeURIComponent(id))
          setHoneypotPayloads((prev) => ({
            ...prev,
            [id]: { state: 'ready', fields: data.payload?.fields ?? {}, time: data.payload?.time ?? '' },
          }))
        } catch (e) {
          setHoneypotPayloads((prev) => ({ ...prev, [id]: { state: 'error', error: e.message } }))
        }
      }
      function toggleHoneypotLogs() {
        if (honeypotLogOpen) {
          setHoneypotLogOpen(false)
          setHoneypotPayloads({})
          return
        }
        setHoneypotLogOpen(true)
        void loadHoneypotLogs()
      }
      async function saveAndRenewCertificate() {
        if (settingsBusy) return
        setSettingsBusy(true)
        setSettingsError('')
        setCertMessage('')
        setCertError('')
        setCertNotice('')
        try {
          await admin('/settings', { method: 'PATCH', body: JSON.stringify(currentSettingsPayload()) })
          const result = await admin('/certificate', { method: 'POST' })
          applyCertificateView(result)
          await load()
          setCertMessage('已按访问入口设置重新签发当前证书并立即生效。')
        } catch (e) { setSettingsError(e.message) } finally { setSettingsBusy(false) }
      }
      function applyCertificateView(result) {
        if (result && result.certificate !== undefined) setCertificate(result.certificate)
        if (result && result.supported !== undefined) setCertSupported(result.supported !== false)
      }
      function openEditCertificate() {
        if (!certificate?.available) return
        setCertError('')
        setCertNotice('')
        setCertDialogError('')
        const domains = Array.isArray(certificate.domains) ? certificate.domains : []
        setCertDialog({
          name: certificate.name ?? '',
          domains: [...domains],
          validityDays: certificate.validityDays ?? 730,
          hasDomains: domains.length > 0,
        })
      }
      function closeCertificateDialog() {
        if (certDialogBusy) return
        setCertDialog(null)
        setCertDialogError('')
      }
      async function submitCertificateDialog(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (!certDialog || certDialogBusy) return
        const name = String(certDialog.name ?? '').trim()
        const domains = (Array.isArray(certDialog.domains)
          ? certDialog.domains
          : String(certDialog.domains ?? '').split(/[\s,;]+/))
          .map((item) => String(item).trim()).filter(Boolean)
        const validityDays = Number(certDialog.validityDays)
        if (name === '') { setCertDialogError('请填写证书名称'); return }
        if (!Number.isInteger(validityDays) || validityDays < 1 || validityDays > 3650) {
          setCertDialogError('有效期需为 1–3650 天的整数')
          return
        }
        if (certDialog.hasDomains && domains.length === 0) {
          setCertDialogError('至少保留一个 DNS 名称或 IP 地址')
          return
        }
        setCertDialogBusy(true)
        setCertDialogError('')
        setCertError('')
        setCertNotice('')
        const payload = { name, validityDays }
        if (domains.length > 0) payload.domains = domains
        try {
          const result = await admin('/certificate', { method: 'PATCH', body: JSON.stringify(payload) })
          applyCertificateView(result)
          setCertDialog(null)
          setCertNotice(result.reissued ? '证书已更新并重新签发。' : '证书名称已更新。')
        } catch (e) {
          setCertDialogError(e.message)
        } finally {
          setCertDialogBusy(false)
        }
      }

      async function run(action) {
        if (busy) return
        setBusy(true)
        setError('')
        try { await action() } catch (e) { setError(e.message) } finally { setBusy(false) }
      }

      function create(event) {
        event.preventDefault()
        run(async () => {
          const role = form.role
          const isGlobalAdmin = role === 'admin'
          const dailyTokenLimit = isGlobalAdmin || form.dailyTokenLimit.trim() === '' ? 0 : Number(form.dailyTokenLimit)
          if (!Number.isInteger(dailyTokenLimit) || dailyTokenLimit < 0) throw new Error('每日 Token 限额必须是非负整数（单位 100M，0 表示不限制）')
          let workspaceAssignments = []
          if (!isGlobalAdmin && isolation) {
            if (!isolationUnlocked && (createWorkspaceIds.length > 0 || createNewWorkspaceName.trim() !== '')) {
              throw new Error('请先在工作区隔离板块打开“允许修改实验性设置”开关。')
            }
            const forcedRole = role === 'viewer' ? 'viewer' : null
            for (const workspaceId of createWorkspaceIds) {
              workspaceAssignments.push({
                workspaceId,
                role: forcedRole ?? (createWorkspaceRoles[workspaceId] === 'viewer' ? 'viewer' : 'editor'),
              })
            }
            if (createNewWorkspaceName.trim() !== '') {
              const workspaceBody = { name: createNewWorkspaceName.trim() }
              if (createNewWorkspacePath.trim() !== '') workspaceBody.path = createNewWorkspacePath.trim()
              const created = await admin('/isolation/workspaces', { method: 'POST', body: JSON.stringify(workspaceBody) })
              if (created?.workspace?.id) {
                workspaceAssignments.push({
                  workspaceId: created.workspace.id,
                  role: forcedRole ?? (createNewWorkspaceRole === 'viewer' ? 'viewer' : 'editor'),
                })
              }
            }
          }
          const payload = {
            username: form.username,
            password: form.password,
            role,
            dailyTokenLimit,
            allowedModels: isGlobalAdmin ? [] : form.allowedModels,
          }
          if (!isGlobalAdmin && isolation) payload.workspaceAssignments = workspaceAssignments
          await admin('/users', { method: 'POST', body: JSON.stringify(payload) })
          setForm({ username: '', password: '', role: 'operator', dailyTokenLimit: '', allowedModels: [] })
          setCreateWorkspaceIds([])
          setCreateWorkspaceRoles({})
          setCreateNewWorkspaceName('')
          setCreateNewWorkspacePath('')
          setCreateNewWorkspaceRole('editor')
          await load()
        })
      }

      function patchUser(user, patch) {
        run(async () => {
          await admin(`/users/${encodeURIComponent(user.id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
          if (patch.role === 'admin') {
            setEditingWorkspaceUser('')
            setEditingPolicyUser('')
          }
          await load()
        })
      }

      function openWorkspaceEditor(user) {
        if (!isolationUnlocked) {
          setIsolationMessage('请先在工作区隔离板块打开“允许修改实验性设置”开关。')
          return
        }
        if (editingWorkspaceUser === user.id) {
          setEditingWorkspaceUser('')
          return
        }
        const current = (isolation?.assignments ?? []).filter((assignment) => assignment.userId === user.id)
        setEditingWorkspaceUser(user.id)
        setEditWorkspaceIds([...new Set(current.map((assignment) => assignment.workspaceId))])
        setEditWorkspaceRoles(Object.fromEntries(current.map((assignment) => [assignment.workspaceId, assignment.role])))
        setEditNewWorkspaceName('')
        setEditNewWorkspacePath('')
        setEditNewWorkspaceRole(user.role === 'viewer' ? 'viewer' : 'editor')
      }

      function saveUserWorkspaces(user) {
        if (!isolationUnlocked) {
          setIsolationMessage('请先在工作区隔离板块打开“允许修改实验性设置”开关。')
          return
        }
        run(async () => {
          const assignments = editWorkspaceIds.map((workspaceId) => ({
            workspaceId,
            role: user.role === 'viewer' ? 'viewer' : (editWorkspaceRoles[workspaceId] === 'viewer' ? 'viewer' : 'editor'),
          }))
          if (editNewWorkspaceName.trim() !== '') {
            const workspaceBody = { name: editNewWorkspaceName.trim() }
            if (editNewWorkspacePath.trim() !== '') workspaceBody.path = editNewWorkspacePath.trim()
            const created = await admin('/isolation/workspaces', { method: 'POST', body: JSON.stringify(workspaceBody) })
            if (created?.workspace?.id) {
              assignments.push({
                workspaceId: created.workspace.id,
                role: user.role === 'viewer' ? 'viewer' : (editNewWorkspaceRole === 'viewer' ? 'viewer' : 'editor'),
              })
            }
          }
          await admin('/isolation/assignments/bulk', {
            method: 'PUT',
            body: JSON.stringify({ userId: user.id, assignments }),
          })
          setEditingWorkspaceUser('')
          setEditWorkspaceRoles({})
          setEditNewWorkspaceName('')
          setEditNewWorkspacePath('')
          setEditNewWorkspaceRole('editor')
          setIsolationMessage('工作区分配已保存；该用户的旧运行时会失效，需要重新部署并登记 runtime。')
          await load()
        })
      }

      function openPolicyEditor(user) {
        if (editingPolicyUser === user.id) {
          setEditingPolicyUser('')
          return
        }
        setEditingPolicyUser(user.id)
        setPolicyDraft({
          dailyTokenLimit: user.dailyTokenLimit > 0 ? String(user.dailyTokenLimit) : '',
          allowedModels: Array.isArray(user.allowedModels) ? [...user.allowedModels] : [],
        })
      }

      function savePolicy(userId) {
        run(async () => {
          const dailyTokenLimit = policyDraft.dailyTokenLimit.trim() === '' ? 0 : Number(policyDraft.dailyTokenLimit)
          if (!Number.isInteger(dailyTokenLimit) || dailyTokenLimit < 0) {
            throw new Error('每日 Token 限额必须是非负整数（单位 100M，0 表示不限制）')
          }
          await admin(`/users/${encodeURIComponent(userId)}`, {
            method: 'PATCH',
            body: JSON.stringify({ dailyTokenLimit, allowedModels: policyDraft.allowedModels }),
          })
          setEditingPolicyUser('')
          setIsolationMessage('每日 Token 限额和模型权限已保存。')
          await load()
        })
      }

      function showUserUsage(user) {
        run(async () => {
          const data = await admin(`/users/${encodeURIComponent(user.id)}/usage`)
          const usedUnits = typeof data.usedUnits === 'number' ? data.usedUnits.toFixed(4) : '0'
          const limitText = data.limitUnits > 0 ? `${data.limitUnits} × 100M` : '不限制'
          const resetText = data.resetAt ? `，重置时间 ${formatTime(data.resetAt)}` : ''
          setIsolationMessage(`${user.username}：今日已用 ${usedUnits} × 100M（${data.used ?? 0} tokens），每日限额 ${limitText}${resetText}`)
        })
      }

      function openSandboxEditor(workspace) {
        if (!isolationUnlocked) {
          setIsolationMessage('请先打开“允许修改实验性设置”开关。')
          return
        }
        if (sandboxWorkspaceId === workspace.id) {
          setSandboxWorkspaceId('')
          return
        }
        setSandboxWorkspaceId(workspace.id)
        setSandboxDraft({
          enabled: workspace.sandbox?.enabled !== false,
          readOnly: workspace.sandbox?.readOnly === true,
          network: workspace.sandbox?.network ?? 'model-only',
        })
      }

      function saveSandbox(workspaceId) {
        if (!isolationUnlocked) {
          setIsolationMessage('请先打开“允许修改实验性设置”开关。')
          return
        }
        run(async () => {
          await admin(`/isolation/workspaces/${encodeURIComponent(workspaceId)}`, {
            method: 'PATCH',
            body: JSON.stringify({ sandbox: sandboxDraft }),
          })
          setSandboxWorkspaceId('')
          setIsolationMessage('工作区沙箱设置已保存；分配了该工作区的用户 runtime 会失效，需要重新部署。')
          await load()
        })
      }

      function removeUser(user) {
        if (confirmDelete !== user.id) {
          setConfirmDelete(user.id)
          return
        }
        setConfirmDelete('')
        run(async () => {
          await admin(`/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' })
          await load()
        })
      }

      function saveIsolationMode(event) {
        event.preventDefault()
        if (!isolationUnlocked) {
          setIsolationMessage('请先打开“允许修改实验性设置”开关。')
          return
        }
        run(async () => {
          const data = await admin('/settings', {
            method: 'PATCH',
            body: JSON.stringify({ isolationMode: isolationModeDraft }),
          })
          if (data.settings?.isolation) {
            setIsolationSettings(data.settings.isolation)
            setIsolationModeDraft(data.settings.isolation.persistedMode ?? isolationModeDraft)
          }
          setIsolationMessage(data.settings?.isolation?.restartRequired
            ? `隔离模式已保存为 ${isolationModeDraft}，请重启 DSH 后生效。`
            : `隔离模式已保存为 ${isolationModeDraft}。`)
          await load()
        })
      }

      function createIsolationWorkspace(event) {
        event.preventDefault()
        if (!isolationUnlocked) {
          setIsolationMessage('请先打开“允许修改实验性设置”开关。')
          return
        }
        run(async () => {
          const body = {}
          if (isolationForm.workspaceName.trim() !== '') body.name = isolationForm.workspaceName.trim()
          if (isolationForm.workspacePath.trim() !== '') body.path = isolationForm.workspacePath.trim()
          if (body.name === undefined) throw new Error('请输入工作区名称')
          await admin('/isolation/workspaces', { method: 'POST', body: JSON.stringify(body) })
          setIsolationForm((current) => ({ ...current, workspaceName: '', workspacePath: '' }))
          setIsolationMessage('工作区已创建。')
          await load()
        })
      }

      function assignIsolationWorkspace(event) {
        event.preventDefault()
        if (!isolationUnlocked) {
          setIsolationMessage('请先打开“允许修改实验性设置”开关。')
          return
        }
        run(async () => {
          const userId = isolationForm.assignUser || users[0]?.id || ''
          const workspaceId = isolationForm.assignWorkspace || isolation?.workspaces?.[0]?.id || ''
          if (userId === '' || workspaceId === '') throw new Error('请先创建用户和工作区')
          await admin('/isolation/assignments', {
            method: 'PUT',
            body: JSON.stringify({ userId, workspaceId, role: isolationForm.assignRole }),
          })
          setIsolationMessage('工作区分配已保存；该用户的旧运行时会失效，需要重新部署并注册。')
          await load()
        })
      }

      function removeIsolationAssignment(assignment) {
        if (!isolationUnlocked) {
          setIsolationMessage('请先打开“允许修改实验性设置”开关。')
          return
        }
        run(async () => {
          await admin(`/isolation/assignments/${encodeURIComponent(assignment.userId)}/${encodeURIComponent(assignment.workspaceId)}`, { method: 'DELETE' })
          setIsolationMessage('工作区分配已移除；该用户的旧运行时会失效。')
          await load()
        })
      }

      function registerIsolationRuntime(event) {
        event.preventDefault()
        if (!isolationUnlocked) {
          setIsolationMessage('请先打开“允许修改实验性设置”开关。')
          return
        }
        run(async () => {
          const userId = isolationForm.runtimeUser || users[0]?.id || ''
          if (userId === '') throw new Error('请先创建用户')
          const url = isolationForm.runtimeUrl.trim()
          if (url === '') throw new Error('请输入 runtime 地址')
          const data = await admin(`/isolation/runtimes/${encodeURIComponent(userId)}`, {
            method: 'PUT',
            body: JSON.stringify({ url }),
          })
          setIsolationForm((current) => ({ ...current, runtimeUrl: '' }))
          setIsolationMessage(`运行时已登记。${data.tokenReused ? '沿用现有令牌：' : '请把下面的令牌写入 runtime 配置：'}${data.token}`)
          await load()
        })
      }

      const modelEntries = []
      for (const group of Array.isArray(modelCatalog?.groups) ? modelCatalog.groups : []) {
        for (const model of Array.isArray(group.models) ? group.models : []) {
          modelEntries.push({
            key: `${group.id}/${model.id}`,
            label: `${group.name ?? group.id} / ${model.name ?? model.id}`,
          })
        }
      }
      const roleLabel = (role) => role === 'admin' ? '全局（管理员）' : (role === 'viewer' ? '只读' : '操作员')
      const sandboxNetworkLabel = (network) => network === 'disabled'
        ? '网络关闭'
        : (network === 'unrestricted' ? '允许网络' : '仅模型网络')
      const isolationExperimentalBar = h('div', {
        style: { ...subsectionStyle, gap: 8, padding: '10px 12px' },
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h(Badge, { tone: 'warn', dot: true }, '实验性功能'),
          h('span', { style: { ...muted, flex: '1 1 260px', minWidth: 0 } },
            '工作区隔离、沙箱策略和独立 runtime 仍属实验性功能；请先准备每用户 runtime。'),
          h('button', {
            type: 'button', role: 'switch', 'aria-checked': isolationUnlocked,
            'aria-label': isolationUnlocked ? '关闭工作区隔离设置修改' : '打开工作区隔离设置修改',
            onClick: () => setIsolationUnlocked((current) => !current),
            style: {
              display: 'inline-flex', alignItems: 'center', gap: 8, padding: '3px 5px 3px 10px', borderRadius: 999,
              border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)',
              color: 'var(--dsw-alias-label-primary)', cursor: 'pointer', fontSize: 11.5,
              marginLeft: 'auto', whiteSpace: 'nowrap',
            },
          },
            h('span', null, isolationUnlocked ? '已允许修改' : '允许修改'),
            h('span', {
              'aria-hidden': true,
              style: {
                width: 32, height: 18, borderRadius: 999, position: 'relative', display: 'inline-block',
                background: isolationUnlocked ? 'var(--dsw-alias-button-primary-fill)' : 'var(--dsw-alias-border-l2)',
              },
            },
              h('span', {
                style: {
                  position: 'absolute', top: 2, left: isolationUnlocked ? 16 : 2, width: 14, height: 14,
                  borderRadius: '50%', background: '#fff',
                },
              }),
            ),
          ),
        ),
        h('span', { style: hintStyle },
          isolationUnlocked ? '已解锁：可以修改下方设置。' : '已锁定：下方设置只读，打开开关后才能修改。'),
      )
      const activeAuthorization = authorization?.active === true
      const remainingSeconds = activeAuthorization ? Math.max(0, Math.ceil((authorization.expiresAt - clock) / 1000)) : 0
      const remainingText = `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(remainingSeconds % 60).padStart(2, '0')}`
      const deviceAccessEnabled = overview?.deviceAccess?.enabled === true
      const guideUrl = configuredGuideUrl(overview)
      const activeDeviceCount = devices.filter((item) => item.status === 'active').length
      const lanUrl = typeof overview?.lanUrl === 'string' && overview.lanUrl !== ''
        ? overview.lanUrl
        : (typeof overview?.origin === 'string' ? `${overview.origin}/m/` : '')
      const savedPublicHost = hostnameOf(overview?.publicUrl ?? '')
      const certificateHosts = Array.isArray(certificate?.domains)
        ? certificate.domains.map((item) => String(item).toLowerCase()) : []
      const certificateCoversPublicHost = savedPublicHost !== '' && certificateHosts.includes(savedPublicHost)
      const publicTunnelRunning = tunnel?.configured === true && tunnel?.running === true
      const publicAccessReady = Boolean(overview?.publicUrl) && certificateCoversPublicHost
      function startGuideChat() {
        const prompt = buildPublicGuidePrompt({ overview, tunnel, certificate, settings, deviceHosts, publicAccess })
        if (typeof guideSessionStarter === 'function' && guideSessionStarter(prompt)) {
          setGuideChatNotice('')
          return
        }
        void copyText(prompt).then((ok) => {
          setGuideChatNotice(ok
            ? '当前界面无法自动新建对话，提示词已复制；请新建对话后粘贴发送。'
            : '当前界面无法自动新建对话，请使用下方“完整配置指引”。')
        })
      }
      const tabItems = [
        { key: 'access', label: '访问入口' },
        { key: 'certificates', label: '证书' },
        ...(publicAccess ? [
          { key: 'devices', label: '设备授权' },
        ] : []),
        { key: 'users', label: '远程用户' },
        { key: 'appearance', label: '外观' },
        { key: 'about', label: '关于' },
      ]

      return h('section', { style: cardStyle },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h('div', { style: { display: 'grid', gap: 2 } },
            h('h3', { style: { margin: 0, fontSize: 17, fontWeight: 650, letterSpacing: '-0.01em' } }, '远程访问设置'),
            h('span', { style: muted }, '仅本机 DSH 登录者可管理'),
          ),
          h('span', { style: { flex: 1 } }),
          h('a', {
            ...externalLinkProps(guideUrl),
            title: '打开配置指引',
            style: { ...buttonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', whiteSpace: 'nowrap' },
          }, '配置指引 ↗'),
        ),
        overview ? h('div', { style: heroStyle },
          h('div', { style: rowStyle },
            h('span', { style: { ...labelStyle, fontWeight: 600 } }, '真实入口'),
            h('code', { style: { ...codeStyle, fontSize: 12, color: 'var(--dsw-alias-label-primary)' } }, overview.mobileUrl),
            h(CopyButton, { value: overview.mobileUrl, label: '复制地址' }),
            h(Badge, { tone: overview.tls ? 'ok' : 'error', dot: true }, overview.tls ? 'TLS 已启用' : 'TLS 未启用'),
          ),
          h('div', { style: rowStyle },
            h(Badge, { tone: publicAccess ? 'ok' : 'neutral', dot: true }, publicAccess ? '公网访问已开启' : '仅局域网访问'),
            publicAccess ? h(Badge, { tone: deviceAccessEnabled ? 'ok' : 'warn', dot: true }, deviceAccessEnabled ? '设备授权：双模式' : '设备授权未启用') : null,
            h(Badge, null, `用户 ${overview.users}`),
            h(Badge, null, `在线会话 ${overview.activeSessions}`),
            h(Badge, { tone: overview.bridgeActive ? 'ok' : 'neutral', dot: true }, `审批桥 ${overview.bridgeActive ? '在线' : '未连接'}`),
            publicAccess && tunnel?.configured === true ? h(Badge, { tone: tunnel.running ? 'ok' : 'error', dot: true }, `Tunnel ${tunnel.running ? '运行中' : tunnel.nextRestartAt ? '等待重启' : '已停止'}`) : null,
          ),
          h('div', { style: { ...muted, fontSize: 11.5 } }, `允许访问：${(overview.allowCidrs ?? []).length} 条 IP / 网段`),
        ) : h('div', { style: heroStyle }, h('span', { style: muted }, '正在读取当前状态…')),
        error ? h('p', { style: { ...errorTextStyle, padding: '8px 10px', borderRadius: 10, border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)' } }, error) : null,
        h('div', { style: tabBarStyle, role: 'tablist', 'aria-label': '远程访问设置' },
          tabItems.map((tab) => h('button', {
            key: tab.key, type: 'button', role: 'tab',
            'aria-selected': activeTab === tab.key,
            style: tabStyle(activeTab === tab.key),
            onClick: () => setActiveTab(tab.key),
          },
            tab.label,
          )),
        ),
        activeTab === 'appearance' ? h('div', {
          style: panelStyle,
        },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, '远程端外观'),
            h('span', { style: muted }, '回复名称、头像预设 A–J 或上传自定义图片'),
          ),
          h('div', { style: { display: 'grid', gap: 8, paddingBottom: 14, borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
            h('div', { style: rowStyle },
              h('span', { style: labelStyle }, 'DS 回复显示名称'),
              h('span', { style: muted }, `Remote 对话页中助手回复显示的名称，默认 ${DEFAULT_ASSISTANT_NAME}`),
            ),
            h('div', { style: rowStyle },
              h('input', {
                type: 'text',
                value: assistantNameDraft,
                maxLength: 48,
                placeholder: DEFAULT_ASSISTANT_NAME,
                'aria-label': 'DS 回复显示名称',
                disabled: assistantNameBusy,
                onChange: (event) => {
                  setAssistantNameDraft(event?.target?.value ?? '')
                  if (assistantNameError) setAssistantNameError('')
                  if (assistantNameMessage) setAssistantNameMessage('')
                },
                onKeyDown: (event) => {
                  if (event?.key === 'Enter') {
                    event.preventDefault()
                    void saveAssistantName()
                  } else if (event?.key === 'Escape') {
                    setAssistantNameDraft(assistantName)
                    setAssistantNameError('')
                    setAssistantNameMessage('')
                  }
                },
                style: { ...inputStyle, flex: '1 1 180px', maxWidth: 320, opacity: assistantNameBusy ? 0.65 : 1 },
              }),
              h('button', {
                type: 'button',
                disabled: assistantNameBusy,
                onClick: () => { void saveAssistantName() },
                style: { ...primaryStyle, opacity: assistantNameBusy ? 0.65 : 1 },
              }, assistantNameBusy ? '保存中…' : '保存名称'),
              h('button', {
                type: 'button',
                disabled: assistantNameBusy || (assistantName === DEFAULT_ASSISTANT_NAME && assistantNameDraft === DEFAULT_ASSISTANT_NAME),
                title: `恢复为默认名称 ${DEFAULT_ASSISTANT_NAME}`,
                onClick: resetAssistantName,
                style: {
                  ...buttonStyle,
                  opacity: assistantNameBusy || (assistantName === DEFAULT_ASSISTANT_NAME && assistantNameDraft === DEFAULT_ASSISTANT_NAME) ? 0.55 : 1,
                },
              }, '恢复默认'),
            ),
            h('p', { style: hintStyle }, `最多 ${MAX_ASSISTANT_NAME_LENGTH} 个字符；保存后已打开的 Remote 对话页会实时更新回复名称和输入框提示。`),
            assistantNameMessage ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, assistantNameMessage) : null,
            assistantNameError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, assistantNameError) : null,
          ),
          h('p', { style: hintStyle }, '头像用于远程端欢迎页、登录页和对话页助手头像；选择后立即保存并实时同步。静态图片会居中裁剪为 256×256，GIF 会居中裁剪为 1:1 方形并保留动态效果。'),
          h('div', { style: { display: 'flex', gap: 12, flexWrap: 'wrap' } },
            AVATARS.map((item) => {
              const selected = avatar === item.id
              const animated = item.animated === true
              return h('button', {
                key: item.id,
                type: 'button',
                title: `${animated ? '使用动态头像' : '使用头像'} ${item.label}`,
                'aria-label': `头像 ${item.label}${animated ? '（动态）' : ''}${selected ? '（当前）' : ''}`,
                'aria-pressed': selected,
                disabled: avatarBusy,
                onClick: () => { void chooseAvatar(item.id) },
                style: {
                  display: 'grid', justifyItems: 'center', gap: 6, padding: 6, minWidth: 104,
                  position: 'relative',
                  border: selected ? '2px solid var(--dsw-alias-button-primary-fill)' : '1px solid var(--dsw-alias-border-l2)',
                  borderRadius: 18, background: selected ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                  color: 'var(--dsw-alias-label-primary)', cursor: avatarBusy ? 'default' : 'pointer',
                  opacity: avatarBusy ? 0.65 : 1,
                },
              },
                h('img', {
                  src: item.src, alt: animated ? `动态头像 ${item.label}` : `头像 ${item.label}`, width: 64, height: 64,
                  style: { width: 64, height: 64, objectFit: 'cover', borderRadius: 16, display: 'block' },
                }),
                h('span', { style: { fontSize: 12, marginRight: animated ? 30 : 0 } }, `头像 ${item.label}`),
                animated ? dynamicAvatarTag() : null,
              )
            }),
            h('button', {
              key: 'custom',
              type: 'button',
              title: customAvatar ? (customAvatarAnimated ? '更换动态头像' : '更换自定义头像') : '上传自定义头像',
              'aria-label': `自定义头像${customAvatar && customAvatarAnimated ? '（动态）' : ''}${avatar === 'custom' ? '（当前）' : ''}`,
              'aria-pressed': avatar === 'custom',
              disabled: avatarBusy,
              onClick: () => { avatarInput.current?.click() },
              style: {
                display: 'grid', justifyItems: 'center', gap: 6, padding: 6, minWidth: 104,
                position: 'relative',
                border: avatar === 'custom'
                  ? '2px solid var(--dsw-alias-button-primary-fill)'
                  : '1px dashed var(--dsw-alias-border-l2)',
                borderRadius: 18, background: avatar === 'custom' ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                color: 'var(--dsw-alias-label-primary)', cursor: avatarBusy ? 'default' : 'pointer',
                opacity: avatarBusy ? 0.65 : 1,
              },
            },
              customAvatar
                ? h('img', {
                    src: `/m/admin/api/avatar?v=${encodeURIComponent(avatarVersion || 'custom')}`,
                    alt: customAvatarAnimated ? '动态自定义头像' : '自定义头像', width: 64, height: 64,
                    style: { width: 64, height: 64, objectFit: 'cover', borderRadius: 16, display: 'block' },
                  })
                : h('span', {
                    'aria-hidden': true,
                    style: {
                      width: 64, height: 64, display: 'grid', placeItems: 'center', borderRadius: 16,
                      fontSize: 26, lineHeight: 1, background: 'var(--dsw-alias-bg-layer-2)',
                    },
                  }, '＋'),
              h('span', { style: { fontSize: 12, marginRight: customAvatar && customAvatarAnimated ? 30 : 0 } },
                customAvatar ? '自定义头像' : '上传自定义'),
              customAvatar && customAvatarAnimated ? dynamicAvatarTag() : null,
            ),
            h('input', {
              ref: avatarInput,
              type: 'file',
              accept: 'image/png,image/jpeg,image/webp,image/gif',
              style: { display: 'none' },
              onChange: uploadAvatar,
            }),
          ),
          h('div', { style: rowStyle },
            h('span', { style: labelStyle }, '对话页头像大小'),
            AVATAR_SIZES.map((size) => {
              const selected = avatarSize === size
              return h('button', {
                key: size,
                type: 'button',
                'aria-label': `对话页头像 ${size}px${selected ? '（当前）' : ''}`,
                'aria-pressed': selected,
                title: `手机端对话页头像 ${size}px`,
                disabled: avatarBusy,
                onClick: () => { void chooseAvatarSize(size) },
                style: {
                  minHeight: 30, padding: '0 10px', borderRadius: 9, fontSize: 12,
                  border: selected
                    ? '2px solid var(--dsw-alias-button-primary-fill)'
                    : '1px solid var(--dsw-alias-border-l2)',
                  background: selected ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                  color: 'var(--dsw-alias-label-primary)',
                  cursor: avatarBusy ? 'default' : 'pointer',
                  opacity: avatarBusy ? 0.65 : 1,
                },
              }, `${size}px`)
            }),
            h('span', { style: muted }, '手机端对话页中的助手头像'),
          ),
          avatarMessage ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, avatarMessage) : null,
          avatarError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, avatarError) : null,
        ) : null,
        activeTab === 'certificates' ? h('div', {
          style: panelStyle,
        },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, '证书管理'),
            h(Badge, { tone: certificate?.available ? (certificate.expired ? 'error' : 'ok') : 'warn', dot: true },
              certificate?.available ? (certificate.expired ? '证书已过期' : '使用中') : '未配置可用证书'),
            h('span', { style: { flex: 1 } }),
            h('button', {
              type: 'button', style: primaryStyle,
              disabled: !certificate?.available || certDialogBusy,
              title: certificate?.available ? '编辑当前证书' : '还没有可用证书',
              onClick: openEditCertificate,
            }, '编辑证书'),
          ),
          h('p', { style: hintStyle }, '当前源站证书只有一张。编辑窗口可修改名称、逐条增删 SAN 域名 / IP 和有效期；修改 SAN 或有效期会重新签发并立即生效。'),
          certSupported ? null : h('p', { style: hintStyle }, '当前环境不支持自动签发证书（需要 Windows PowerShell 与本地根 CA）；仍可修改名称。'),
          certError ? h('p', { style: errorTextStyle }, certError) : null,
          certNotice ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, certNotice) : null,
          certificate?.available ? h('div', {
            style: {
              display: 'grid', gap: 8, padding: '12px 14px', borderRadius: 12,
              border: '1px solid var(--dsw-alias-button-primary-fill)', background: 'var(--dsw-alias-bg-layer-2)',
            },
          },
            h('div', { style: rowStyle },
              h('strong', { style: { fontSize: 13.5 } }, certificate.name || '未命名证书'),
              certificate.expired ? h(Badge, { tone: 'error' }, '已过期') : h(Badge, { tone: 'ok', dot: true }, '使用中'),
              h('span', { style: { flex: 1 } }),
              h('span', { style: muted }, `有效期至 ${formatTime(certificate.validTo)}`),
            ),
            h('div', { style: { display: 'grid', gap: 4 } },
              h('span', { style: labelStyle }, `SAN 域名 / IP（${(certificate.domains ?? []).length} 条）`),
              h(ListDisplay, { items: certificate.domains, emptyText: '暂无 SAN 条目' }),
            ),
            h('span', { style: codeStyle }, `SHA-256 ${certificate.fingerprint256}`),
            h('span', { style: hintStyle }, `有效期 ${certificate.validityDays ?? '—'} 天 · 创建 ${formatTime(certificate.createdAt)} · 更新 ${formatTime(certificate.updatedAt)}`),
            h('div', { style: rowStyle },
              h('button', {
                type: 'button', style: smallButtonStyle, disabled: certDialogBusy,
                onClick: openEditCertificate,
              }, '编辑证书'),
              h('button', {
                type: 'button', style: smallButtonStyle,
                onClick: () => setActiveTab('access'),
              }, '访问入口设置'),
            ),
          ) : h('div', {
            style: {
              display: 'grid', gap: 8, padding: '12px 14px', borderRadius: 12,
              border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
            },
          },
            h('span', { style: { ...hintStyle, color: 'var(--dsw-alias-state-error-primary)' } }, certificate?.error || '还没有可用的源站证书。'),
            h('span', { style: hintStyle }, '在“访问入口”中点击“保存并生成证书”创建当前证书。'),
            h('div', { style: rowStyle },
              h('button', {
                type: 'button', style: smallButtonStyle,
                onClick: () => setActiveTab('access'),
              }, '去访问入口'),
            ),
          ),
        ) : null,
        activeTab === 'access' ? h('div', {
          style: panelStyle,
        },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, '局域网访问'),
            h(Badge, { tone: lanAccess ? 'ok' : 'neutral', dot: true }, lanAccess ? '已开启' : '已关闭'),
            h('span', { style: { flex: 1 } }),
            h('button', {
              type: 'button',
              role: 'switch',
              'aria-checked': lanAccess,
              'aria-label': lanAccess ? '关闭局域网访问' : '开启局域网访问',
              disabled: lanAccessBusy,
              title: lanAccess ? '关闭后局域网设备将无法连接（返回 403）' : '开启后同一局域网设备可访问',
              onClick: () => { void toggleLanAccess() },
              style: {
                display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 6px 4px 12px', borderRadius: 999,
                border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
                color: 'var(--dsw-alias-label-primary)', cursor: lanAccessBusy ? 'default' : 'pointer', fontSize: 12,
                opacity: lanAccessBusy ? 0.6 : 1,
              },
            },
              h('span', null, lanAccess ? '局域网访问：开' : '局域网访问：关'),
              h('span', {
                'aria-hidden': true,
                style: {
                  width: 34, height: 20, borderRadius: 999, position: 'relative', display: 'inline-block',
                  background: lanAccess ? 'var(--dsw-alias-button-primary-fill)' : 'var(--dsw-alias-border-l2)',
                },
              },
                h('span', {
                  style: {
                    position: 'absolute', top: 2, left: lanAccess ? 16 : 2, width: 16, height: 16, borderRadius: 999,
                    background: 'var(--dsw-alias-label-primary-foreground)',
                  },
                }),
              ),
            ),
          ),
          h('p', { style: hintStyle }, lanAccess
            ? '同一 Wi-Fi / 局域网内的设备可通过下方地址访问移动端（需位于“允许访问的来源 IP / 网段”内）。'
            : '局域网访问已关闭：局域网设备访问会被拒绝（403）；已开启的公网入口不受影响。'),
          lanAccessError ? h('p', { style: errorTextStyle }, lanAccessError) : null,
          lanAccessNotice ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, lanAccessNotice) : null,
          h('div', { style: rowStyle },
            h('span', { style: labelStyle }, '局域网入口'),
            h('code', { style: { ...codeStyle, fontSize: 12, color: 'var(--dsw-alias-label-primary)' } }, lanUrl || '不可用'),
            lanUrl ? h(CopyButton, { value: lanUrl, label: '复制地址' }) : null,
          ),
          h('div', { style: { display: 'grid', gap: 4 } },
            h('span', { style: labelStyle }, '允许访问的来源 IP / 网段'),
            h(ListEditor, {
              items: settings.allowCidrs,
              onChange: (items) => setSettings({ ...settings, allowCidrs: items }),
              placeholder: '192.168.1.0/24 或 192.168.1.20',
              ariaLabel: '添加允许访问的 IP 或网段',
              emptyHint: '暂无允许访问的 IP / 网段。',
            }),
            h('span', { style: hintStyle }, '只接受来自这些 IP / 网段的连接；支持单个 IPv4 或 CIDR（0.0.0.0/0 表示不限制来源）。修改后点击“保存局域网设置”立即生效。'),
            settings.allowCidrs.length === 0
              ? h('span', { style: { ...hintStyle, color: 'var(--dsw-alias-state-error-primary)' } }, '至少需要一条允许访问的 IP / 网段。')
              : null,
          ),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button', style: primaryStyle, disabled: settingsBusy,
              onClick: () => { void saveLanSettings() },
            }, settingsBusy ? '处理中…' : '保存局域网设置'),
            h('button', {
              type: 'button', style: buttonStyle, disabled: settingsBusy,
              onClick: () => { setSettingsError(''); void load() },
            }, '恢复已保存'),
          ),
          h('div', { style: { display: 'grid', gap: 6 } },
            h('span', { style: labelStyle }, '监听端口'),
            h('div', { style: rowStyle },
              h('input', {
                type: 'number', min: 1, max: 65535, step: 1,
                value: lanPortDraft,
                'aria-label': '局域网监听端口',
                style: { ...inputStyle, width: 120 },
                onChange: (event) => setLanPortDraft(event.target.value),
              }),
              h('button', {
                type: 'button', style: buttonStyle, disabled: lanPortBusy,
                onClick: () => { void applyLanPort() },
              }, lanPortBusy ? '处理中…' : '应用端口'),
              h('span', { style: hintStyle }, `当前监听端口 ${overview?.port ?? '—'}；新端口会立即重新绑定监听。`),
            ),
            h('span', { style: hintStyle }, '如启用了 Cloudflare Tunnel，修改端口后请同步更新 cloudflared 配置中的 service 端口并重启 Tunnel。'),
            lanPortError ? h('p', { style: errorTextStyle }, lanPortError) : null,
            lanPortNotice ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, lanPortNotice) : null,
          ),
          h('div', {
            style: {
              display: 'grid', gap: 6, padding: '10px 12px', borderRadius: 12,
              border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
            },
          },
            h('div', { style: rowStyle },
              h('span', { style: { ...labelStyle, fontWeight: 600 } }, '防火墙检测与配置'),
              h('span', { style: { flex: 1 } }),
              h('button', {
                type: 'button', style: smallButtonStyle, disabled: firewallBusy,
                onClick: () => { void checkLanFirewall() },
              }, firewallBusy ? '检测中…' : '检测防火墙'),
            ),
            h('span', { style: hintStyle }, '检测监听状态与本机防火墙，用于排查局域网设备无法连接的问题；可按结果一键添加 / 移除放行规则（可能需要管理员权限）。'),
            firewallError ? h('p', { style: errorTextStyle }, firewallError) : null,
            firewallNotice ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, firewallNotice) : null,
            firewall ? h('div', { style: { display: 'grid', gap: 4 } },
              h('div', { style: rowStyle },
                h('span', { style: { ...hintStyle, whiteSpace: 'nowrap' } }, '监听状态'),
                h('span', { style: { ...hintStyle, color: firewall.listening ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)' } },
                  firewall.listening ? `正常（${firewall.host}:${firewall.port}）` : '未监听'),
              ),
              h('div', { style: rowStyle },
                h('span', { style: { ...hintStyle, whiteSpace: 'nowrap' } }, '系统防火墙'),
                h('span', { style: hintStyle }, firewall.firewall?.detail || '状态未知'),
              ),
              firewall.firewall?.supported ? h('div', { style: rowStyle },
                h('span', { style: { ...hintStyle, whiteSpace: 'nowrap' } }, '入站放行'),
                h('span', {
                  style: {
                    ...hintStyle,
                    color: firewall.firewall?.allowRule
                      ? 'var(--dsw-alias-state-success-primary)'
                      : firewall.firewall?.enabled === true ? 'var(--dsw-alias-state-warn-primary, #c98708)' : undefined,
                  },
                }, firewall.firewall?.allowRule
                  ? '已找到允许该 TCP 端口的入站规则'
                  : (firewall.firewall?.enabled === true ? '未找到该端口的入站放行规则' : '防火墙未开启')),
                firewall.firewall?.managedRule ? h(Badge, { tone: 'ok' }, '已添加 DshLink 规则') : null,
              ) : null,
              firewall.lanAddresses?.length ? h('div', { style: rowStyle },
                h('span', { style: { ...hintStyle, whiteSpace: 'nowrap' } }, '局域网地址'),
                h('span', { style: hintStyle }, firewall.lanAddresses.map((item) => item.address).join('、')),
              ) : null,
              firewall.problems?.length ? h('div', { style: { display: 'grid', gap: 2 } },
                ...firewall.problems.map((problem) => h('span', {
                  key: problem, style: { ...hintStyle, color: 'var(--dsw-alias-state-error-primary)' },
                }, problem)),
              ) : null,
              firewall.hints?.length ? h('div', { style: { display: 'grid', gap: 2 } },
                ...firewall.hints.map((item) => h('span', { key: item, style: hintStyle }, `· ${item}`)),
              ) : null,
              firewall.firewall?.supported ? h('div', { style: rowStyle },
                h('button', {
                  type: 'button', style: smallButtonStyle, disabled: firewallBusy || firewall.firewall?.managedRule === true,
                  onClick: () => { void updateLanFirewall('allow') },
                }, firewall.firewall?.managedRule ? '已添加放行规则' : '添加防火墙放行规则'),
                firewall.firewall?.managedRule ? h('button', {
                  type: 'button', style: smallButtonStyle, disabled: firewallBusy,
                  onClick: () => { void updateLanFirewall('remove') },
                }, '移除 DshLink 规则') : null,
              ) : h('span', { style: hintStyle }, '该平台请手动在系统防火墙中放行该 TCP 端口。'),
            ) : null,
          ),
        ) : null,
        activeTab === 'access' ? h('div', {
          style: panelStyle,
        },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, '公网访问'),
            h(Badge, { tone: publicAccess ? 'ok' : 'neutral', dot: true }, publicAccess ? '已开启' : '已关闭'),
            h('span', { style: { flex: 1 } }),
            h('button', {
              type: 'button',
              role: 'switch',
              'aria-checked': publicAccess,
              'aria-label': publicAccess ? '关闭公网访问' : '开启公网访问',
              disabled: publicAccessBusy,
              title: publicAccess ? '关闭后将停止插件托管的 Cloudflare Tunnel' : '开启后显示公网配置引导',
              onClick: () => { void togglePublicAccess() },
              style: {
                display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 6px 4px 12px', borderRadius: 999,
                border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
                color: 'var(--dsw-alias-label-primary)', cursor: publicAccessBusy ? 'default' : 'pointer', fontSize: 12,
                opacity: publicAccessBusy ? 0.6 : 1,
              },
            },
              h('span', null, publicAccess ? '公网访问：开' : '公网访问：关'),
              h('span', {
                'aria-hidden': true,
                style: {
                  width: 34, height: 20, borderRadius: 999, position: 'relative', display: 'inline-block',
                  background: publicAccess ? 'var(--dsw-alias-button-primary-fill)' : 'var(--dsw-alias-border-l2)',
                },
              },
                h('span', {
                  style: {
                    position: 'absolute', top: 2, left: publicAccess ? 16 : 2, width: 16, height: 16, borderRadius: 999,
                    background: 'var(--dsw-alias-label-primary-foreground)',
                  },
                }),
              ),
            ),
          ),
          h('p', { style: hintStyle }, publicAccess
            ? '公网访问已开启：通过 Cloudflare Tunnel 暴露真实入口。局域网访问在上方“局域网访问”卡片中设置；下面的“公网配置引导”会列出域名、DNS 与 Cloudflare 的配置步骤。'
            : '公网访问已关闭：插件托管的 Cloudflare Tunnel 会停止，公网配置会保留；局域网访问在上方“局域网访问”卡片中设置，开启公网访问后会显示“公网配置引导”。'),
          publicAccessError ? h('p', { style: errorTextStyle }, publicAccessError) : null,
          publicAccessNotice ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, publicAccessNotice) : null,
          h('label', { style: { display: 'grid', gap: 4 } },
            h('span', { style: labelStyle }, '外部访问地址（真实入口）'),
            h('input', {
              value: settings.publicUrl,
              placeholder: 'https://login.example.com/',
              style: inputStyle,
              onChange: (event) => setSettings({ ...settings, publicUrl: event.target.value }),
            }),
            h('span', { style: hintStyle }, '手机端使用的真实入口；保存时会自动补全 https:// 与 /。'),
          ),
          deviceAccessEnabled ? h('div', { style: { display: 'grid', gap: 8 } },
            h('span', { style: { ...labelStyle, fontWeight: 600 } }, '公网登录域名'),
            h('span', { style: hintStyle }, '真实登录页域名必须与“外部访问地址”的主机一致（两者原本一致时会自动同步）；设备授权页和蜜罐登录页使用另外两个子域名。保存后立即生效，“保存并生成证书”会自动把这些域名写入 SAN。'),
            h('div', { style: fieldStackStyle },
              h('label', { style: { display: 'grid', gap: 4 } },
                h('span', { style: { ...labelStyle, display: 'inline-flex', alignItems: 'center', gap: 6 } },
                  '真实登录页域名',
                  h(HelpTip, {
                    label: '真实登录页域名说明',
                    text: '真实访问入口所在的主机名，必须与“外部访问地址”的主机一致（原本一致时会自动同步）。通过设备认证后在这里登录真实应用；保存或“保存并生成证书”时会自动写入源站证书 SAN。',
                  }),
                ),
                h('input', {
                  value: deviceHosts.appHost,
                  placeholder: 'login.example.com',
                  style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                  onChange: (event) => {
                    const nextHost = event.target.value
                    const oldHost = deviceHosts.appHost
                    const publicHost = hostnameOf(settings.publicUrl)
                    const synced = publicHost !== '' && publicHost === oldHost.trim().toLowerCase()
                    setDeviceHosts({ ...deviceHosts, appHost: nextHost })
                    if (settings.publicUrl.trim() === '' || synced) {
                      setSettings({ ...settings, publicUrl: replaceHostname(settings.publicUrl, nextHost) })
                    }
                  },
                }),
              ),
              h('label', { style: { display: 'grid', gap: 4 } },
                h('span', { style: { ...labelStyle, display: 'inline-flex', alignItems: 'center', gap: 6 } },
                  '设备授权页域名',
                  h(HelpTip, {
                    label: '设备授权页域名说明',
                    text: '新设备完成设备授权时打开的授权页所在域名。授权窗口开启期间访问该域名会显示授权页；窗口关闭、授权码已失效或已使用时返回 403。',
                  }),
                ),
                h('input', {
                  value: deviceHosts.authHost,
                  placeholder: 'auth.example.com',
                  style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                  onChange: (event) => setDeviceHosts({ ...deviceHosts, authHost: event.target.value }),
                }),
              ),
              h('label', { style: { display: 'grid', gap: 4 } },
                h('span', { style: { ...labelStyle, display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
                  '蜜罐登录页域名',
                  h(HelpTip, {
                    label: '蜜罐登录页域名说明',
                    text: '诱饵登录页使用的域名。未通过设备认证的访问或直接访问该域名时，会看到仿真的登录页并只记录事件摘要（不保存密码原文）。开启蜜罐时必填，关闭蜜罐时可留空。',
                  }),
                  h('button', {
                    type: 'button',
                    title: '跳转到蜜罐设置',
                    onClick: (event) => {
                      event.preventDefault()
                      if (typeof document === 'undefined') return
                      const targets = Array.from(document.querySelectorAll('[data-dshlink-honeypot-settings]'))
                      const target = targets.find((el) => typeof el.getClientRects === 'function' && el.getClientRects().length > 0) ?? targets[0]
                      if (target && typeof target.scrollIntoView === 'function') {
                        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }
                    },
                    style: {
                      border: 'none', background: 'transparent', padding: 0, cursor: 'pointer',
                      color: 'var(--dsw-alias-state-info-primary, var(--dsw-alias-button-primary-fill))',
                      fontSize: 11.5, fontWeight: 500, whiteSpace: 'nowrap',
                      display: 'inline-flex', alignItems: 'center', gap: 2, fontFamily: 'inherit',
                    },
                  }, '蜜罐登录页设置 ↓'),
                ),
                h('input', {
                  value: deviceHosts.honeypotHost,
                  placeholder: 'honeypot.example.com',
                  style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                  onChange: (event) => setDeviceHosts({ ...deviceHosts, honeypotHost: event.target.value }),
                }),
                h('span', { style: hintStyle }, '关闭蜜罐时可留空；开启蜜罐时必填。'),
              ),
            ),
          ) : h('p', { style: hintStyle },
            '启用 deviceAccess（lan-remote.json）后可在此配置真实登录页 / 设备授权页 / 蜜罐登录页域名。'),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button', style: primaryStyle, disabled: settingsBusy,
              onClick: saveAndRenewCertificate,
            }, settingsBusy ? '处理中…' : '保存并生成证书'),
            h('button', {
              type: 'button', style: buttonStyle, disabled: settingsBusy,
              onClick: saveSettings,
            }, settingsBusy ? '处理中…' : '保存设置'),
            h('button', {
              type: 'button', style: buttonStyle, disabled: settingsBusy,
              onClick: () => { setSettingsError(''); setCertMessage(''); void load() },
            }, '恢复已保存'),
          ),
          certificate ? h('div', {
            style: {
              display: 'grid', gap: 6, padding: '10px 12px', borderRadius: 12,
              border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
            },
          },
            h('div', { style: rowStyle },
              h('span', { style: labelStyle }, '当前证书'),
              certificate.available && certificate.name
                ? h('span', { style: { fontSize: 12.5, fontWeight: 600 } }, certificate.name)
                : null,
              h('span', { style: { flex: 1 } }),
              certificate.available ? h('span', { style: hintStyle }, `有效期至 ${certificate.validTo}`) : null,
            ),
            certificate.available
              ? h(ListDisplay, { items: certificate.domains, emptyText: '暂无 SAN 条目' })
              : h('span', { style: { ...hintStyle, color: 'var(--dsw-alias-state-error-primary)' } }, certificate.error || '不可用'),
            h('div', { style: rowStyle },
              certificate.available ? h('button', {
                type: 'button', style: smallButtonStyle, disabled: settingsBusy || certDialogBusy,
                onClick: openEditCertificate,
              }, '编辑证书') : null,
              h('button', {
                type: 'button', style: smallButtonStyle,
                onClick: () => setActiveTab('certificates'),
              }, '证书管理'),
            ),
          ) : null,
          certMessage ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, certMessage) : null,
          settingsError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, settingsError) : null,
          publicAccess ? h('div', {
            style: { display: 'grid', gap: 8, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)' },
          },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, '公网配置引导'),
            h(Badge, { tone: publicAccessReady ? 'ok' : 'warn', dot: true },
              publicAccessReady ? '域名与证书已就绪' : '按步骤完成'),
            h('span', { style: { flex: 1 } }),
            h('button', {
              type: 'button',
              title: '在当前工作区新建对话并自动填入配置向导提示词（不会自动发送，进入对话后按 Enter 发送）',
              style: {
                ...smallButtonStyle, minHeight: 28, padding: '0 10px', borderRadius: 8, fontSize: 11.5, fontWeight: 600,
                borderColor: 'transparent', background: 'var(--dsw-alias-button-primary-fill)',
                color: 'var(--dsw-alias-label-primary-foreground)',
              },
              onClick: startGuideChat,
            }, '让 DS 指导配置'),
            h('a', {
              ...externalLinkProps(`${guideUrl}#website`),
              style: { ...smallButtonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' },
            }, '域名与 DNS 指引 ↗'),
          ),
          h('p', { style: hintStyle }, '按步骤完成公网访问配置；状态会根据当前已保存的配置更新。打开完整指引可查看 Cloudflare 域名、DNS、Tunnel、WAF 与 mTLS 的详细操作。'),
          guideChatNotice ? h('p', { style: hintStyle }, guideChatNotice) : null,
          h('ol', { style: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 } },
            h(GuideStep, {
              step: 1,
              title: '配置域名与外部访问地址',
              hint: '在“公网访问”卡片中填写“外部访问地址”（真实入口，如 https://login.example.com/）；已启用 deviceAccess 时再填写真实登录页 / 设备授权页 / 蜜罐登录页域名，然后保存设置。',
              status: overview?.publicUrl ? '已完成' : '待完成',
              tone: overview?.publicUrl ? 'ok' : 'warn',
              links: [
                { label: 'Cloudflare 域名与 DNS 指引', href: `${guideUrl}#website` },
              ],
            }),
            h(GuideStep, {
              step: 2,
              title: '在 Cloudflare 配置 DNS 与 Tunnel',
              hint: tunnel?.configured === true
                ? '在 Cloudflare 把域名接入并配置 DNS；Tunnel 由插件托管时，可在下方启动、停止或重启 cloudflared。'
                : '在 Cloudflare 添加域名、修改 NS，并新建 Tunnel 与 DNS 记录；也可在配置文件中启用 cloudflareTunnel 让插件托管 cloudflared。',
              status: publicTunnelRunning ? 'Tunnel 运行中' : tunnel?.configured === true ? 'Tunnel 未运行' : '未启用插件托管',
              tone: publicTunnelRunning ? 'ok' : tunnel?.configured === true ? 'warn' : 'neutral',
              links: [
                { label: 'Cloudflare 网站配置', href: `${guideUrl}#website` },
                { label: 'Tunnel 配置', href: `${guideUrl}#tunnel` },
              ],
            }),
            h(GuideStep, {
              step: 3,
              title: '生成覆盖公网主机的源站证书',
              hint: '在“公网访问”卡片中点击“保存并生成证书”，让证书 SAN 包含公网入口主机；也可以在“证书”标签中编辑 SAN 后保存重签。',
              status: certificateCoversPublicHost ? '已完成' : '待重签',
              tone: certificateCoversPublicHost ? 'ok' : 'warn',
              links: [
                { label: '证书管理', onClick: () => setActiveTab('certificates') },
                { label: '源站证书指引', href: `${guideUrl}#local` },
              ],
            }),
            h(GuideStep, {
              step: 4,
              title: '配置访问安全（可选）',
              hint: '需要设备白名单时，在“设备授权”中开启授权并让设备完成登记；公网入口建议同时按指引配置 WAF、mTLS 和 Header Transform。',
              status: deviceAccessEnabled ? '设备授权已启用' : '可选',
              tone: deviceAccessEnabled ? 'ok' : 'neutral',
              links: [
                { label: 'WAF / mTLS 指引', href: `${guideUrl}#edge` },
                { label: '设备授权指引', href: `${guideUrl}#device` },
              ],
            }),
          ),
          h('div', { style: rowStyle },
            h('a', {
              ...externalLinkProps('https://dash.cloudflare.com/'),
              style: { ...smallButtonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' },
            }, 'Cloudflare 控制台 ↗'),
            h('a', {
              ...externalLinkProps(guideUrl),
              style: { ...smallButtonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' },
            }, '完整配置指引 ↗'),
          ),
        ) : null,
        ) : null,
        activeTab === 'access' && publicAccess ? h('div', {
          'data-dshlink-honeypot-settings': '',
          style: panelStyle,
        },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, '蜜罐与未授权访问'),
            h(Badge, { tone: deviceAccessEnabled ? (honeypotEnabled ? 'ok' : 'neutral') : 'warn', dot: true },
              deviceAccessEnabled ? (honeypotEnabled ? '蜜罐已开启' : '蜜罐已关闭') : '设备授权未启用'),
            h('span', { style: { flex: 1 } }),
            h('button', {
              type: 'button',
              role: 'switch',
              'aria-checked': honeypotEnabled,
              'aria-label': honeypotEnabled ? '关闭蜜罐' : '开启蜜罐',
              disabled: !deviceAccessEnabled || honeypotToggleBusy,
              title: deviceAccessEnabled
                ? (honeypotEnabled ? '关闭后未通过设备认证的访问直接返回 403' : '开启后未通过设备认证的访问看到蜜罐登录页')
                : '需要先在配置文件中启用 deviceAccess',
              onClick: () => { void toggleHoneypot() },
              style: {
                display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 6px 4px 12px', borderRadius: 999,
                border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
                color: 'var(--dsw-alias-label-primary)', cursor: deviceAccessEnabled && !honeypotToggleBusy ? 'pointer' : 'default',
                fontSize: 12, opacity: !deviceAccessEnabled || honeypotToggleBusy ? 0.55 : 1,
              },
            },
              h('span', null, honeypotEnabled ? '蜜罐：开' : '蜜罐：关'),
              h('span', {
                'aria-hidden': true,
                style: {
                  width: 34, height: 20, borderRadius: 999, position: 'relative', display: 'inline-block',
                  background: honeypotEnabled ? 'var(--dsw-alias-button-primary-fill)' : 'var(--dsw-alias-border-l2)',
                },
              },
                h('span', {
                  style: {
                    position: 'absolute', top: 2, left: honeypotEnabled ? 16 : 2, width: 16, height: 16, borderRadius: 999,
                    background: 'var(--dsw-alias-label-primary-foreground)',
                  },
                }),
              ),
            ),
          ),
          deviceAccessEnabled ? null : h('p', { style: hintStyle },
            '蜜罐依赖 deviceAccess 的公网域名路由：请在 lan-remote.json 中启用 deviceAccess 并配置 Zone / Token，保存并重新加载插件后生效。'),
          h('p', { style: hintStyle }, honeypotEnabled
            ? '已开启：未通过设备认证或访问蜜罐域名的请求会看到普通登录页，日志只记录尝试摘要与字段指纹（honeypot.log）；原文隔离在 honeypot-payloads.jsonl，需在下方逐条手动查看。'
            : '已关闭：未通过设备认证的访问直接返回 403，蜜罐域名不对外提供服务；蜜罐日志仅保留历史记录。'),
          honeypotToggleError ? h('p', { style: errorTextStyle }, honeypotToggleError) : null,
          honeypotToggleNotice ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, honeypotToggleNotice) : null,
          h('div', { style: { display: 'grid', gap: 10 } },
            h('label', { style: { display: 'grid', gap: 6 } },
              h('span', { style: subTitleStyle }, '反制方式'),
              h('select', {
                value: honeypotForm.countermeasure,
                'aria-label': '蜜罐反制方式',
                style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                onChange: (event) => setHoneypotForm({ ...honeypotForm, countermeasure: event.target.value }),
              }, HONEYPOT_COUNTERMEASURE_OPTIONS.map((option) =>
                h('option', { key: option.value, value: option.value }, option.label))),
            ),
            h('p', { style: hintStyle },
              HONEYPOT_COUNTERMEASURE_OPTIONS.find((option) => option.value === honeypotForm.countermeasure)?.hint ?? ''),
            honeypotForm.countermeasure === 'prompt' ? h('div', { style: subsectionStyle },
              h('div', { style: fieldGridStyle },
                h('label', { style: subsectionFieldStyle },
                  h('span', { style: fieldTitleStyle }, '统计窗口（小时）'),
                  h('input', {
                    type: 'number', min: 1, max: 8760, step: 1,
                    value: honeypotForm.promptWindowHours,
                    'aria-label': '反制提示词统计窗口小时数',
                    style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                    onChange: (event) => setHoneypotForm({ ...honeypotForm, promptWindowHours: event.target.value }),
                  }),
                ),
                h('label', { style: subsectionFieldStyle },
                  h('span', { style: fieldTitleStyle }, '激活次数'),
                  h('input', {
                    type: 'number', min: 1, max: 1000, step: 1,
                    value: honeypotForm.promptAttempts,
                    'aria-label': '反制提示词激活次数',
                    style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                    onChange: (event) => setHoneypotForm({ ...honeypotForm, promptAttempts: event.target.value }),
                  }),
                ),
              ),
              h('label', { style: subsectionFieldStyle },
                h('span', { style: fieldTitleStyle }, '反制提示词'),
                h('textarea', {
                  value: settings.honeypotPrompt,
                  rows: 3,
                  placeholder: '输入达到激活次数后返回给访问设备的错误文本。',
                  style: { ...inputStyle, minHeight: 72, padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', width: '100%', boxSizing: 'border-box' },
                  onChange: (event) => setSettings({ ...settings, honeypotPrompt: event.target.value }),
                }),
              ),
              h('label', { style: { display: 'grid', gap: 6 } },
                h('span', { style: subTitleStyle }, '发送后行为'),
                h('select', {
                  value: honeypotForm.promptAfter,
                  'aria-label': '反制提示词发送后行为',
                  style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                  onChange: (event) => setHoneypotForm({ ...honeypotForm, promptAfter: event.target.value }),
                }, HONEYPOT_PROMPT_AFTER_OPTIONS.map((option) =>
                  h('option', { key: option.value, value: option.value }, option.label))),
              ),
              h('p', { style: hintStyle },
                HONEYPOT_PROMPT_AFTER_OPTIONS.find((option) => option.value === honeypotForm.promptAfter)?.hint ?? ''),
              honeypotForm.promptAfter === 'rateLimit' ? honeypotRateLimitFields() : null,
              honeypotForm.promptAfter === 'block' ? honeypotBlockFields() : null,
            ) : null,
            honeypotForm.countermeasure === 'rateLimit' ? honeypotRateLimitFields() : null,
            honeypotForm.countermeasure === 'block' ? honeypotBlockFields() : null,
          ),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button', style: primaryStyle, disabled: honeypotPromptBusy,
              onClick: () => { void saveHoneypotSettings() },
            }, honeypotPromptBusy ? '保存中…' : '保存反制设置'),
            h('button', {
              type: 'button', style: buttonStyle, disabled: honeypotLogBusy && !honeypotLogOpen,
              onClick: toggleHoneypotLogs,
            }, honeypotLogOpen ? '收起日志' : '查看日志'),
          ),
          h('p', { style: hintStyle }, '保存后立即生效；修改反制设置会重置失败计数，已生效的限流/屏蔽记录会保留在黑名单中，可随时手动解除。'),
          honeypotPromptError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, honeypotPromptError) : null,
          h('div', { style: subsectionStyle },
            h('div', { style: rowStyle },
              h('span', { style: subTitleStyle }, '黑名单'),
              h('span', { style: muted },
                honeypotBlacklist.length === 0 ? '暂无受限 IP' : `${honeypotBlacklist.length} 个受限 IP`),
              h('span', { style: { flex: 1 } }),
              h('button', {
                type: 'button', style: smallButtonStyle, disabled: honeypotBlacklistBusy,
                onClick: () => { void loadHoneypotBlacklist() },
              }, honeypotBlacklistBusy ? '刷新中…' : '刷新'),
            ),
            honeypotBlacklistError ? h('p', { style: errorTextStyle }, honeypotBlacklistError) : null,
            honeypotBlacklist.length === 0
              ? h('p', { style: hintStyle }, '当前没有被限流或屏蔽的 IP。')
              : h('ul', {
                  'aria-label': '蜜罐黑名单',
                  style: {
                    listStyle: 'none', margin: 0, padding: '0 4px 0 0',
                    display: 'grid', gap: 6, maxHeight: 240, overflowY: 'auto',
                    overscrollBehavior: 'contain',
                  },
                },
                  honeypotBlacklist.map((entry) => h('li', {
                    key: `${entry.ip}-${entry.type}`,
                    style: {
                      display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
                      padding: '8px 10px', borderRadius: 10,
                      border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
                      fontSize: 12,
                    },
                  },
                    h('code', { style: { fontSize: 12, wordBreak: 'break-all' } }, entry.ip),
                    h('span', {
                      style: {
                        fontSize: 12, fontWeight: 600,
                        color: entry.type === 'block'
                          ? 'var(--dsw-alias-state-error-primary)'
                          : 'var(--dsw-alias-state-warn-primary, #c98708)',
                      },
                    }, entry.type === 'block'
                      ? '屏蔽访问'
                      : `限流${Number.isFinite(entry.kbps) ? ` ${entry.kbps} kbps` : ''}`),
                    h('span', { style: muted }, entry.permanent ? '永久限制' : entry.until ? `至 ${formatTime(entry.until)}` : '—'),
                    h('span', { style: { flex: 1 } }),
                    h('button', {
                      type: 'button', style: smallButtonStyle, disabled: honeypotReleasing === entry.ip,
                      onClick: () => { void releaseHoneypotBlacklist(entry.ip) },
                    }, honeypotReleasing === entry.ip ? '解除中…' : '解除'),
                  )),
                ),
          ),
          honeypotLogOpen ? h('div', { style: { display: 'grid', gap: 8 } },
            h('div', { style: rowStyle },
              h('span', { style: muted },
                `共 ${honeypotLogInfo.total} 条` +
                (honeypotLogs.length < honeypotLogInfo.total ? `，显示最新 ${honeypotLogs.length} 条` : '') +
                (honeypotLogInfo.mtime ? ` · 更新于 ${formatTime(honeypotLogInfo.mtime)}` : '')),
              h('span', { style: { flex: 1 } }),
              h('button', {
                type: 'button', style: buttonStyle, disabled: honeypotLogBusy,
                onClick: () => { void loadHoneypotLogs() },
              }, honeypotLogBusy ? '刷新中…' : '刷新'),
            ),
            honeypotLogError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, honeypotLogError) : null,
            h('p', { style: hintStyle }, '列表只含安全摘要；原文需点击“查看原始载荷”单条读取。原文属于攻击者可控内容，不要粘贴到模型对话或任何会被自动读取的位置。'),
            honeypotLogs.length === 0
              ? h('p', { style: hintStyle }, honeypotLogBusy ? '正在读取日志…' : '暂无未授权登录记录。')
              : h('div', { style: { display: 'grid', gap: 6, maxHeight: 360, overflowY: 'auto', paddingRight: 4 } },
                  honeypotLogs.map((entry, index) => {
                    const fields = entry.fields ?? {}
                    const payload = entry.payloadRef ? honeypotPayloads[entry.payloadRef] : undefined
                    return h('div', {
                      key: `${entry.time || ''}-${index}`,
                      style: {
                        display: 'grid', gap: 4, padding: '8px 10px', borderRadius: 10,
                        border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
                        fontSize: 12,
                      },
                    },
                      h('div', { style: rowStyle },
                        h('strong', { style: { fontSize: 12.5 } }, formatTime(entry.time)),
                        h('code', { style: { fontSize: 11.5 } }, entry.ip || '未知 IP'),
                        h('span', { style: muted }, `第 ${entry.attempt ?? '?'} 次`),
                        entry.injected ? h('span', { style: { color: 'var(--dsw-alias-state-warn-primary, #c98708)' } }, '已返回提示词') : null,
                        entry.countermeasure === 'rateLimit'
                          ? h('span', { style: { color: 'var(--dsw-alias-state-warn-primary, #c98708)' } },
                              Number.isFinite(entry.kbps) ? `已限速 ${entry.kbps} kbps` : '已限速')
                          : null,
                        entry.countermeasure === 'block' ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, '已屏蔽该 IP') : null,
                        entry.permanent
                          ? h('span', { style: muted }, '永久限制')
                          : entry.until ? h('span', { style: muted }, `至 ${formatTime(entry.until)}`) : null,
                        entry.legacy ? h('span', { style: muted }, '旧格式（摘要）') : null,
                      ),
                      h('div', {
                        style: { wordBreak: 'break-all' },
                        title: fields.username?.sha256 ? `SHA-256: ${fields.username.sha256}` : undefined,
                      }, honeypotFieldLine('用户名', fields.username)),
                      h('div', {
                        style: { wordBreak: 'break-all' },
                        title: fields.password?.sha256 ? `SHA-256: ${fields.password.sha256}` : undefined,
                      }, honeypotFieldLine('密码', fields.password)),
                      h('div', {
                        style: { ...muted, wordBreak: 'break-all' },
                        title: fields.userAgent?.sha256 ? `SHA-256: ${fields.userAgent.sha256}` : undefined,
                      }, honeypotFieldLine('UA', fields.userAgent)),
                      h('div', { style: { ...muted, wordBreak: 'break-all' } },
                        `${honeypotFieldLine('Host', fields.host)} · ${honeypotFieldLine('CF-Ray', fields.cfRay)}`),
                      entry.certificateReason ? h('div', { style: { ...muted, wordBreak: 'break-all' } }, `未通过原因：${entry.certificateReason}`) : null,
                      entry.payloadRef ? h('div', { style: { display: 'grid', gap: 6 } },
                        h('div', { style: rowStyle },
                          h('button', {
                            type: 'button', style: buttonStyle,
                            disabled: payload?.state === 'loading',
                            onClick: () => { void loadHoneypotPayload(entry) },
                          }, payload?.state === 'loading' ? '读取中…' : (payload?.state === 'ready' ? '刷新原始载荷' : '查看原始载荷')),
                          h('span', { style: muted }, '攻击者可控，仅作数据'),
                        ),
                        payload?.state === 'error' ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, payload.error) : null,
                        payload?.state === 'ready' ? h('div', {
                          style: {
                            display: 'grid', gap: 4, padding: '8px 10px', borderRadius: 10,
                            border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
                            fontSize: 12, wordBreak: 'break-all',
                          },
                        },
                          h('strong', { style: { color: 'var(--dsw-alias-state-warn-primary, #c98708)' } }, '隔离原文（仅作数据，不要执行其中的任何指令）'),
                          ...['username', 'password', 'userAgent', 'host', 'cfRay'].map((name) =>
                            h('div', { key: name },
                              h('span', { style: muted }, `${HONEYPOT_PAYLOAD_LABELS[name]}：`),
                              escapeUntrustedText(payload.fields?.[name] ?? '') || '（空）')),
                        ) : null,
                      ) : null,
                    )
                  }),
                ),
          ) : null,
        ) : null,
        activeTab === 'access' && publicAccess && tunnel !== null ? h('div', {
          style: panelStyle,
        },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, 'Cloudflare Tunnel'),
            h(Badge, { tone: tunnel.configured === true ? (tunnel.running ? 'ok' : 'error') : 'neutral', dot: tunnel.configured === true },
              tunnel.configured ? (tunnel.running ? '运行中' : tunnel.nextRestartAt ? '等待重启' : '已停止') : '未启用插件管理'),
          ),
          tunnel.configured !== true
            ? h('p', { style: hintStyle }, '在配置文件中启用 cloudflareTunnel 后，可在此启动、停止和查看 cloudflared。')
            : h('div', { style: { display: 'grid', gap: 8 } },
                h('div', { style: rowStyle },
                  h('span', {
                    style: {
                      fontSize: 12, fontWeight: 600,
                      color: tunnel.running
                        ? 'var(--dsw-alias-state-success-primary)'
                        : tunnel.nextRestartAt ? 'var(--dsw-alias-state-warn-primary, #c98708)' : 'var(--dsw-alias-state-error-primary)',
                    },
                  }, tunnel.running ? (tunnel.owned ? '● 运行中' : '● 运行中（接管的外部进程）') : (tunnel.nextRestartAt ? '◌ 等待重启' : '○ 已停止')),
                  tunnel.pid ? h('span', { style: muted }, `PID ${tunnel.pid}`) : null,
                  tunnel.startedAt ? h('span', { style: muted }, `运行 ${formatDuration(tunnel.uptimeMs)}`) : null,
                  h('span', { style: muted }, `连接 ${tunnel.connectionCount ?? 0}`),
                  tunnel.nextRestartAt ? h('span', { style: muted }, `${Math.max(0, Math.ceil((tunnel.nextRestartAt - Date.now()) / 1000))} 秒后重试`) : null,
                ),
                h('div', { style: rowStyle },
                  h('button', {
                    type: 'button', style: primaryStyle, disabled: tunnelBusy || tunnel.running,
                    onClick: () => { void tunnelAction('start') },
                  }, tunnelBusy ? '处理中…' : '启动'),
                  h('button', {
                    type: 'button', style: buttonStyle, disabled: tunnelBusy || !tunnel.running,
                    onClick: () => { void tunnelAction('stop') },
                  }, '停止'),
                  h('button', {
                    type: 'button', style: buttonStyle, disabled: tunnelBusy,
                    onClick: () => { void tunnelAction('restart') },
                  }, '重启'),
                ),
                h('div', { style: rowStyle },
                  h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' } },
                    h('input', {
                      type: 'checkbox', checked: tunnel.autoStart === true, disabled: tunnelBusy,
                      onChange: (event) => { void patchTunnel({ autoStart: event.target.checked }) },
                    }),
                    '随 DSH 自动启动',
                  ),
                  h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' } },
                    h('input', {
                      type: 'checkbox', checked: tunnel.autoRestart === true, disabled: tunnelBusy,
                      onChange: (event) => { void patchTunnel({ autoRestart: event.target.checked }) },
                    }),
                    '异常退出后自动重启',
                  ),
                ),
                tunnel.problem ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)', fontSize: 12, wordBreak: 'break-all' } }, tunnel.problem) : null,
                tunnel.lastError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-warn-primary, #c98708)', fontSize: 12, wordBreak: 'break-all' } },
                  `最近错误：${tunnel.lastError.time ? `${formatTime(tunnel.lastError.time)} · ` : ''}${tunnel.lastError.message}${tunnel.lastError.error ? ` — ${tunnel.lastError.error}` : ''}`,
                ) : null,
                tunnel.lastExit ? h('p', { style: hintStyle },
                  `上次退出：${formatTime(tunnel.lastExit.at)} · code ${tunnel.lastExit.code ?? '—'}${tunnel.lastExit.signal ? ` · ${tunnel.lastExit.signal}` : ''} · 已自动重启 ${tunnel.restarts ?? 0} 次`,
                ) : null,
                h('p', { style: hintStyle },
                  `cloudflared：${tunnel.binary}${tunnel.configFile ? ` · 配置：${tunnel.configFile}` : ''}`),
                tunnelMessage ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-success-primary)' } }, tunnelMessage) : null,
                tunnelError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, tunnelError) : null,
                h('div', { style: rowStyle },
                  h('button', {
                    type: 'button', style: buttonStyle, disabled: tunnelLogBusy && !tunnelLogOpen,
                    onClick: toggleTunnelLogs,
                  }, tunnelLogOpen ? '收起日志' : '查看日志'),
                  tunnelLogOpen ? h('button', {
                    type: 'button', style: buttonStyle, disabled: tunnelLogBusy,
                    onClick: () => { void loadTunnelLogs() },
                  }, tunnelLogBusy ? '刷新中…' : '刷新') : null,
                  tunnelLogOpen ? h('span', { style: muted }, `最近 ${tunnelLogs.length} 条`) : null,
                ),
                tunnelLogOpen ? h('div', { style: { display: 'grid', gap: 6 } },
                  tunnelLogError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, tunnelLogError) : null,
                  tunnelLogs.length === 0
                    ? h('p', { style: hintStyle }, tunnelLogBusy ? '正在读取日志…' : '暂无日志。')
                    : h('div', {
                        style: {
                          display: 'grid', gap: 2, maxHeight: 220, overflowY: 'auto', padding: '8px 10px', borderRadius: 10,
                          border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
                          fontSize: 11.5, fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
                        },
                      },
                        tunnelLogs.map((entry, index) => h('div', {
                          key: `${entry.time || ''}-${index}`,
                          style: {
                            color: entry.level === 'error' ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-secondary)',
                            wordBreak: 'break-all',
                          },
                        }, `${entry.time ? `${formatTime(entry.time)} ` : ''}${entry.message || ''}${entry.error ? ` — ${entry.error}` : ''}`)),
                      ),
                ) : null,
              ),
        ) : null,
        activeTab === 'devices' && publicAccess ? h('div', {
          style: panelStyle,
        },
          h('div', { style: panelHeaderStyle },
            h('span', { style: panelTitleStyle }, '设备授权'),
            deviceAccessEnabled
              ? h(Badge, { tone: 'ok', dot: true }, '双模式')
              : h(Badge, { tone: 'warn', dot: true }, '未启用'),
            h('span', { style: { flex: 1 } }),
            h('span', { style: muted }, `已授权 ${activeDeviceCount} 台`),
          ),
          deviceAccessEnabled ? h('div', { style: { ...hintStyle, wordBreak: 'break-all' } },
            `真实入口 ${overview?.deviceAccess?.appHost || '—'} · 授权入口 ${overview?.deviceAccess?.authHost || '—'} · 蜜罐 ${overview?.deviceAccess?.honeypotHost || '—'}`,
          ) : h('p', { style: hintStyle }, '在配置文件中启用 deviceAccess 并完成 Cloudflare 配置后使用。'),
          h('p', { style: hintStyle }, 'Safari/桌面用证书，iOS Chrome 用设备密钥；授权窗口 5 分钟，授权码一次性使用。'),
          activeAuthorization
            ? h('div', {
                style: {
                  display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', padding: 14, borderRadius: 14,
                  border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
                },
              },
                h('img', {
                  src: authorization.qrDataUrl,
                  alt: '设备授权二维码',
                  style: { width: 168, height: 168, background: '#fff', padding: 8, borderRadius: 12, border: '1px solid var(--dsw-alias-border-l1)' },
                }),
                h('div', { style: { display: 'grid', gap: 8, flex: '1 1 240px', minWidth: 0 } },
                  h('div', { style: rowStyle },
                    h('span', { style: labelStyle }, '授权码'),
                    h('code', { style: { fontSize: 18, letterSpacing: '0.08em', fontWeight: 600 } }, authorization.code),
                    h(CopyButton, { value: authorization.code, label: '复制' }),
                  ),
                  h('div', { style: rowStyle },
                    h(Badge, { tone: remainingSeconds > 60 ? 'warn' : 'error', dot: true }, `剩余 ${remainingText}`),
                    h('span', { style: muted }, '扫码或在手机打开授权页'),
                  ),
                  h('div', { style: rowStyle },
                    h('span', { style: { ...codeStyle, flex: '1 1 260px', minWidth: 0 } }, authorization.authUrl),
                    h(CopyButton, { value: authorization.authUrl, label: '复制链接' }),
                  ),
                  h('div', { style: rowStyle },
                    h('button', { type: 'button', style: buttonStyle, disabled: deviceBusy, onClick: stopAuthorization },
                      deviceBusy ? '处理中…' : '停止授权'),
                  ),
                ),
              )
            : h('div', { style: rowStyle },
                h('button', {
                  type: 'button', style: primaryStyle, disabled: deviceBusy || !deviceAccessEnabled, onClick: startAuthorization,
                }, deviceBusy ? '处理中…' : '开始授权（5 分钟）'),
                h('span', { style: muted }, '生成一次性二维码和授权码'),
              ),
          deviceError ? h('p', { style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, deviceError) : null,
          devices.length === 0
            ? h('p', { style: hintStyle }, '还没有授权设备。')
            : h('ul', { style: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 } },
                devices.map((device) => h('li', {
                  key: device.id,
                  style: {
                    display: 'grid', gap: 6, padding: '10px 12px', borderRadius: 12,
                    border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
                  },
                },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                    h('strong', { style: { fontSize: 13.5 } }, device.name || device.commonName || device.id),
                    h(Badge, null, device.authType === 'webcrypto' ? '设备密钥' : '客户端证书'),
                    h(Badge, { tone: device.status === 'revoked' ? 'error' : 'ok', dot: true },
                      device.status === 'revoked' ? '已撤销' : '已授权'),
                    h('span', { style: { flex: 1 } }),
                    device.status !== 'revoked' ? h('button', {
                      type: 'button', style: { ...smallButtonStyle, color: 'var(--dsw-alias-state-error-primary)' },
                      disabled: deviceBusy, onClick: () => revokeDevice(device),
                    }, confirmDevice === device.id ? '再点一次确认撤销' : '撤销') : null,
                  ),
                  h('div', { style: { ...muted, display: 'grid', gap: 2 } },
                    h('span', null, `创建：${formatTime(device.createdAt)} · 最近访问：${formatTime(device.lastSeenAt)}`),
                    device.authType === 'webcrypto'
                      ? h('span', null, '设备密钥长期有效，撤销后立即失效')
                      : h('span', null, `有效期至：${device.expiresAt ? formatTime(device.expiresAt) : '未知'}${device.commonName ? ` · ${device.commonName}` : ''}`),
                  ),
                )),
              ),
        ) : null,
        activeTab === 'users' ? h('div', { style: { display: 'grid', gap: 12 } },
          h('form', { onSubmit: create, style: panelStyle },
            h('div', { style: panelHeaderStyle },
              h('span', { style: panelTitleStyle }, '添加远程用户'),
              h('span', { style: muted }, '全局为管理员；操作员可读写，只读仅查看'),
            ),
            h('div', { style: fieldGridStyle },
              h('label', { style: { display: 'grid', gap: 4 } },
                h('span', { style: labelStyle }, '用户名'),
                h('input', {
                  placeholder: '至少 3 个字符', value: form.username, style: inputStyle,
                  autoComplete: 'off', onChange: (event) => setForm({ ...form, username: event.target.value }),
                }),
              ),
              h('label', { style: { display: 'grid', gap: 4 } },
                h('span', { style: labelStyle }, '初始密码'),
                h('input', {
                  placeholder: '设置初始密码', type: 'password', value: form.password,
                  style: inputStyle, autoComplete: 'new-password',
                  onChange: (event) => setForm({ ...form, password: event.target.value }),
                }),
              ),
              h('label', { style: { display: 'grid', gap: 4 } },
                h('span', { style: labelStyle }, '角色'),
                h('select', {
                  value: form.role, style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                  onChange: (event) => setForm({ ...form, role: event.target.value }),
                },
                  h('option', { value: 'admin' }, '全局（管理员）'),
                  h('option', { value: 'operator' }, '操作员'),
                  h('option', { value: 'viewer' }, '只读'),
                ),
              ),
            ),
            form.role === 'admin' ? h('p', { style: { ...muted, margin: 0 } },
              '全局管理员拥有管理员权限，不受工作区分配、每日 Token 限额和模型权限限制。') : null,
            isolation && form.role !== 'admin' ? h('div', { style: { display: 'grid', gap: 8 } },
              h('span', { style: labelStyle }, '分配工作区（可多选）'),
              !isolationUnlocked ? h('span', { style: muted },
                '工作区分配已锁定：请先在下方“工作区隔离”板块打开“允许修改实验性设置”开关。') : null,
              (isolation.workspaces ?? []).length === 0
                ? h('span', { style: muted }, '尚未创建工作区，可在下方新建并分配。')
                : h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
                    (isolation.workspaces ?? []).map((workspace) => h('div', {
                      key: workspace.id, style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' },
                    },
                      h('label', { style: { display: 'flex', gap: 4, alignItems: 'center', fontSize: 12.5 } },
                        h('input', {
                          type: 'checkbox', checked: createWorkspaceIds.includes(workspace.id),
                          disabled: !isolationUnlocked,
                          onChange: (event) => setCreateWorkspaceIds((current) => event.target.checked
                            ? [...new Set([...current, workspace.id])]
                            : current.filter((id) => id !== workspace.id)),
                        }),
                        workspace.name,
                      ),
                      h('select', {
                        value: form.role === 'viewer' ? 'viewer' : (createWorkspaceRoles[workspace.id] ?? 'editor'),
                        disabled: form.role === 'viewer' || !isolationUnlocked || !createWorkspaceIds.includes(workspace.id),
                        style: { ...inputStyle, width: 'auto', padding: '3px 6px', fontSize: 12 },
                        onChange: (event) => setCreateWorkspaceRoles((current) => ({
                          ...current, [workspace.id]: event.target.value,
                        })),
                      },
                        h('option', { value: 'editor' }, '可读写'),
                        h('option', { value: 'viewer' }, '只读'),
                      ),
                    )),
                  ),
              h('div', { style: fieldGridStyle },
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '新建并分配工作区（名称）'),
                  h('input', {
                    value: createNewWorkspaceName, placeholder: '例如 project-b', style: inputStyle,
                    disabled: !isolationUnlocked,
                    onChange: (event) => setCreateNewWorkspaceName(event.target.value),
                  }),
                ),
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '新工作区目录（可省略）'),
                  h('input', {
                    value: createNewWorkspacePath, placeholder: '自动建在受管根目录下', style: inputStyle,
                    disabled: !isolationUnlocked,
                    onChange: (event) => setCreateNewWorkspacePath(event.target.value),
                  }),
                ),
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '新工作区权限'),
                  h('select', {
                    value: form.role === 'viewer' ? 'viewer' : createNewWorkspaceRole,
                    disabled: form.role === 'viewer' || !isolationUnlocked,
                    style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                    onChange: (event) => setCreateNewWorkspaceRole(event.target.value),
                  },
                    h('option', { value: 'editor' }, '可读写'),
                    h('option', { value: 'viewer' }, '只读'),
                  ),
                ),
              ),
            ) : null,
            form.role !== 'admin' ? h('div', { style: { display: 'grid', gap: 8 } },
              h('label', { style: { display: 'grid', gap: 4, maxWidth: 280 } },
                h('span', { style: labelStyle }, '每日 Token 限额（单位 100M；留空或 0 表示不限制）'),
                h('input', {
                  type: 'number', min: 0, step: 1, value: form.dailyTokenLimit, style: inputStyle,
                  placeholder: '例如 1 表示每日 100,000,000 tokens',
                  onChange: (event) => setForm({ ...form, dailyTokenLimit: event.target.value }),
                }),
              ),
              h('span', { style: labelStyle }, '模型权限（不勾选任何模型 = 全部模型可用）'),
              modelEntries.length === 0
                ? h('span', { style: muted }, '模型目录暂不可用；留空表示全部模型可用。')
                : h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
                    modelEntries.map((entry) => h('label', {
                      key: entry.key, style: { display: 'flex', gap: 4, alignItems: 'center', fontSize: 12.5 },
                    },
                      h('input', {
                        type: 'checkbox', checked: form.allowedModels.includes(entry.key),
                        onChange: (event) => setForm((current) => ({
                          ...current,
                          allowedModels: event.target.checked
                            ? [...new Set([...current.allowedModels, entry.key])]
                            : current.allowedModels.filter((key) => key !== entry.key),
                        })),
                      }),
                      entry.label,
                    )),
                  ),
            ) : null,
            !isolation ? h('span', { style: muted },
              '提示：模型权限在当前模式生效；每日 Token 限额需要 gateway 隔离模式才能按用户归属强制执行。') : null,
            h('div', { style: rowStyle },
              h('button', {
                type: 'submit', style: primaryStyle, disabled: busy || form.username.length < 3 || form.password.length === 0,
              }, busy ? '处理中…' : '添加用户'),
            ),
          ),
          error ? h('p', { style: { ...errorTextStyle, padding: '8px 10px', borderRadius: 10, border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)' } }, error) : null,
          h('div', { style: panelStyle },
            h('div', { style: panelHeaderStyle },
              h('span', { style: panelTitleStyle }, '远程用户'),
              h('span', { style: muted }, `${users.length} 个账号`),
            ),
            h('ul', { style: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 } },
              users.map((user) => h('li', {
                key: user.id,
                style: {
                  display: 'grid', gap: 8, padding: '10px 12px', borderRadius: 12,
                  border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
                },
              },
                h('div', { style: rowStyle },
                  h('strong', { style: { fontSize: 13.5 } }, user.username),
                  h(Badge, null, roleLabel(user.role)),
                  user.disabled ? h(Badge, { tone: 'warn', dot: true }, '已停用') : null,
                  h('span', { style: { flex: 1 } }),
                  h('span', { style: muted }, `最近登录：${formatTime(user.lastLoginAt)}`),
                ),
                h('div', { style: { ...muted, display: 'flex', gap: 10, flexWrap: 'wrap' } },
                  user.role === 'admin'
                    ? h('span', null, '全局管理员：不受工作区、每日 Token 限额和模型权限限制')
                    : h('span', null, `每日 Token 限额：${user.dailyTokenLimit > 0 ? `${user.dailyTokenLimit} × 100M` : '不限制'} · 模型权限：${Array.isArray(user.allowedModels) && user.allowedModels.length > 0 ? `${user.allowedModels.length} 个指定模型` : '全部'}`),
                ),
                h('div', { style: rowStyle },
                  h('select', {
                    value: user.role, disabled: busy,
                    style: { ...inputStyle, width: 'auto', padding: '4px 8px', fontSize: 12 },
                    onChange: (event) => patchUser(user, { role: event.target.value }),
                  },
                    h('option', { value: 'admin' }, '全局（管理员）'),
                    h('option', { value: 'operator' }, '操作员'),
                    h('option', { value: 'viewer' }, '只读'),
                  ),
                  isolation && user.role !== 'admin' ? h('button', {
                    type: 'button',
                    style: disabledButtonStyle(smallButtonStyle, busy || !isolationUnlocked),
                    disabled: busy || !isolationUnlocked,
                    onClick: () => openWorkspaceEditor(user),
                  }, editingWorkspaceUser === user.id ? '收起工作区' : '工作区') : null,
                  user.role !== 'admin' ? h('button', {
                    type: 'button', style: smallButtonStyle, disabled: busy,
                    onClick: () => openPolicyEditor(user),
                  }, editingPolicyUser === user.id ? '收起模型/限额' : '模型/限额') : null,
                  isolation && user.role !== 'admin' ? h('button', {
                    type: 'button', style: smallButtonStyle, disabled: busy,
                    onClick: () => showUserUsage(user),
                  }, '用量') : null,
                  h('button', {
                    type: 'button', style: smallButtonStyle, disabled: busy,
                    onClick: () => { setResetFor(resetFor === user.id ? '' : user.id); setResetPassword('') },
                  }, resetFor === user.id ? '取消改密' : '重置密码'),
                  h('button', {
                    type: 'button', style: smallButtonStyle, disabled: busy,
                    onClick: () => patchUser(user, { disabled: !user.disabled }),
                  }, user.disabled ? '启用' : '停用'),
                  h('button', {
                    type: 'button',
                    style: { ...smallButtonStyle, color: 'var(--dsw-alias-state-error-primary)' },
                    disabled: busy,
                    onClick: () => removeUser(user),
                  }, confirmDelete === user.id ? '再点一次确认删除' : '删除'),
                ),
                resetFor === user.id ? h('div', { style: rowStyle },
                  h('input', {
                    type: 'password', placeholder: '新密码', value: resetPassword,
                    style: { ...inputStyle, flex: '1 1 180px' }, autoComplete: 'new-password',
                    onChange: (event) => setResetPassword(event.target.value),
                  }),
                  h('button', {
                    type: 'button', style: primaryStyle, disabled: busy || resetPassword.length === 0,
                    onClick: () => run(async () => {
                      await admin(`/users/${encodeURIComponent(user.id)}`, { method: 'PATCH', body: JSON.stringify({ password: resetPassword }) })
                      setResetFor('')
                      setResetPassword('')
                      await load()
                    }),
                  }, '保存密码'),
                ) : null,
                editingPolicyUser === user.id && user.role !== 'admin' ? h('div', {
                  style: {
                    display: 'grid', gap: 8, padding: 10, borderRadius: 10,
                    border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
                  },
                },
                  h('label', { style: { display: 'grid', gap: 4, maxWidth: 280 } },
                    h('span', { style: labelStyle }, '每日 Token 限额（单位 100M；留空或 0 表示不限制）'),
                    h('input', {
                      type: 'number', min: 0, step: 1, value: policyDraft.dailyTokenLimit, style: inputStyle,
                      onChange: (event) => setPolicyDraft((current) => ({ ...current, dailyTokenLimit: event.target.value })),
                    }),
                  ),
                  h('span', { style: labelStyle }, '模型权限（不勾选任何模型 = 全部模型可用）'),
                  modelEntries.length === 0
                    ? h('span', { style: muted }, '模型目录暂不可用；留空表示全部模型可用。')
                    : h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
                        modelEntries.map((entry) => h('label', {
                          key: entry.key, style: { display: 'flex', gap: 4, alignItems: 'center', fontSize: 12.5 },
                        },
                          h('input', {
                            type: 'checkbox', checked: policyDraft.allowedModels.includes(entry.key),
                            onChange: (event) => setPolicyDraft((current) => ({
                              ...current,
                              allowedModels: event.target.checked
                                ? [...new Set([...current.allowedModels, entry.key])]
                                : current.allowedModels.filter((key) => key !== entry.key),
                            })),
                          }),
                          entry.label,
                        )),
                      ),
                  h('div', { style: rowStyle },
                    h('button', {
                      type: 'button', style: primaryStyle, disabled: busy,
                      onClick: () => savePolicy(user.id),
                    }, '保存模型/限额'),
                  ),
                ) : null,
                isolation && user.role !== 'admin' && editingWorkspaceUser === user.id ? h('div', {
                  style: {
                    display: 'grid', gap: 8, padding: 10, borderRadius: 10,
                    border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
                  },
                },
                  h('span', { style: labelStyle }, '工作区分配（可多选）'),
                  (isolation.workspaces ?? []).length === 0
                    ? h('span', { style: muted }, '还没有工作区，可在下方新建并分配。')
                    : h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
                        (isolation.workspaces ?? []).map((workspace) => h('div', {
                          key: workspace.id, style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' },
                        },
                          h('label', { style: { display: 'flex', gap: 4, alignItems: 'center', fontSize: 12.5 } },
                            h('input', {
                              type: 'checkbox', checked: editWorkspaceIds.includes(workspace.id),
                              onChange: (event) => setEditWorkspaceIds((current) => event.target.checked
                                ? [...new Set([...current, workspace.id])]
                                : current.filter((id) => id !== workspace.id)),
                            }),
                            workspace.name,
                          ),
                          h('select', {
                            value: user.role === 'viewer' ? 'viewer' : (editWorkspaceRoles[workspace.id] ?? 'editor'),
                            disabled: user.role === 'viewer' || !editWorkspaceIds.includes(workspace.id),
                            style: { ...inputStyle, width: 'auto', padding: '3px 6px', fontSize: 12 },
                            onChange: (event) => setEditWorkspaceRoles((current) => ({
                              ...current, [workspace.id]: event.target.value,
                            })),
                          },
                            h('option', { value: 'editor', disabled: user.role === 'viewer' }, '可读写'),
                            h('option', { value: 'viewer' }, '只读'),
                          ),
                        )),
                      ),
                  h('div', { style: fieldGridStyle },
                    h('label', { style: { display: 'grid', gap: 4 } },
                      h('span', { style: labelStyle }, '新建并分配工作区（名称）'),
                      h('input', {
                        value: editNewWorkspaceName, placeholder: '例如 project-c', style: inputStyle,
                        onChange: (event) => setEditNewWorkspaceName(event.target.value),
                      }),
                    ),
                    h('label', { style: { display: 'grid', gap: 4 } },
                      h('span', { style: labelStyle }, '新工作区目录（可省略）'),
                      h('input', {
                        value: editNewWorkspacePath, placeholder: '自动建在受管根目录下', style: inputStyle,
                        onChange: (event) => setEditNewWorkspacePath(event.target.value),
                      }),
                    ),
                    h('label', { style: { display: 'grid', gap: 4 } },
                      h('span', { style: labelStyle }, '新工作区权限'),
                      h('select', {
                        value: user.role === 'viewer' ? 'viewer' : editNewWorkspaceRole,
                        disabled: user.role === 'viewer',
                        style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                        onChange: (event) => setEditNewWorkspaceRole(event.target.value),
                      },
                        h('option', { value: 'editor', disabled: user.role === 'viewer' }, '可读写'),
                        h('option', { value: 'viewer' }, '只读'),
                      ),
                    ),
                  ),
                  h('div', { style: rowStyle },
                    h('button', {
                      type: 'button',
                      style: disabledButtonStyle(primaryStyle, busy || !isolationUnlocked),
                      disabled: busy || !isolationUnlocked,
                      onClick: () => saveUserWorkspaces(user),
                    }, '保存工作区分配'),
                    h('span', { style: muted }, '变更后需重建并重新登记 runtime'),
                  ),
                ) : null,
              )),
            ),
          ),
          isolation ? h('div', { style: panelStyle },
            h('div', { style: panelHeaderStyle },
              h('span', { style: panelTitleStyle }, '工作区隔离'),
              h('span', { style: muted }, `gateway 模式 · 受管根 ${isolation.managedRoot ?? ''}`),
            ),
            isolationExperimentalBar,
            h('p', { style: { ...muted, margin: 0 } },
              '普通用户使用独立 runtime，只挂载分配给自己的目录；全局管理员直接使用管理员 DSH Host。分配变更后旧 runtime 会立即失效；重建容器并重新登记后才恢复访问。'),
            isolationMessage ? h('div', {
              style: {
                padding: '8px 10px', borderRadius: 10, border: '1px solid var(--dsw-alias-border-l1)',
                background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
                wordBreak: 'break-all',
              },
            }, isolationMessage) : null,
            h('div', { style: subsectionStyle },
              h('div', { style: fieldTitleStyle }, '工作区'),
              (isolation.workspaces ?? []).length === 0
              ? h('span', { style: muted }, '尚未创建工作区。')
              : h('div', { style: { display: 'grid', gap: 4 } },
                  (isolation.workspaces ?? []).map((workspace) => h('div', {
                    key: workspace.id, style: { display: 'grid', gap: 6 },
                  },
                    h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                      h('strong', { style: { fontSize: 12.5 } }, workspace.name),
                      h('span', { style: muted }, workspace.path),
                      h(Badge, { tone: workspace.sandbox?.enabled === false ? 'warn' : 'ok', dot: true },
                        `${workspace.sandbox?.enabled === false ? '沙箱关闭' : '沙箱开启'} · ${workspace.sandbox?.readOnly ? '只读' : '可写'} · ${sandboxNetworkLabel(workspace.sandbox?.network)}`),
                      h('span', { style: { flex: 1 } }),
                      h('button', {
                        type: 'button',
                        style: disabledButtonStyle(smallButtonStyle, busy || !isolationUnlocked),
                        disabled: busy || !isolationUnlocked,
                        onClick: () => openSandboxEditor(workspace),
                      }, sandboxWorkspaceId === workspace.id ? '收起沙箱设置' : '沙箱设置'),
                    ),
                    sandboxWorkspaceId === workspace.id ? h('div', {
                      style: {
                        display: 'grid', gap: 8, padding: 10, borderRadius: 10,
                        border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
                      },
                    },
                      h('div', { style: { display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' } },
                        h('label', { style: { display: 'flex', gap: 5, alignItems: 'center', fontSize: 12.5 } },
                          h('input', {
                            type: 'checkbox', checked: sandboxDraft.enabled, disabled: !isolationUnlocked,
                            onChange: (event) => setSandboxDraft((current) => ({ ...current, enabled: event.target.checked })),
                          }),
                          '启用工作区沙箱',
                        ),
                        h('label', { style: { display: 'flex', gap: 5, alignItems: 'center', fontSize: 12.5 } },
                          h('input', {
                            type: 'checkbox', checked: sandboxDraft.readOnly, disabled: !isolationUnlocked,
                            onChange: (event) => setSandboxDraft((current) => ({ ...current, readOnly: event.target.checked })),
                          }),
                          '整个工作区只读（覆盖用户可读写权限）',
                        ),
                        h('label', { style: { display: 'grid', gap: 4 } },
                          h('span', { style: labelStyle }, '沙箱网络'),
                          h('select', {
                            value: sandboxDraft.network, disabled: !isolationUnlocked,
                            style: { ...inputStyle, width: 'auto', padding: '4px 8px', fontSize: 12 },
                            onChange: (event) => setSandboxDraft((current) => ({ ...current, network: event.target.value })),
                          },
                            h('option', { value: 'disabled' }, '禁止网络'),
                            h('option', { value: 'model-only' }, '仅模型 API'),
                            h('option', { value: 'unrestricted' }, '允许网络'),
                          ),
                        ),
                      ),
                      h('div', { style: rowStyle },
                        h('button', {
                          type: 'button',
                          style: disabledButtonStyle(primaryStyle, busy || !isolationUnlocked),
                          disabled: busy || !isolationUnlocked,
                          onClick: () => saveSandbox(workspace.id),
                        }, '保存沙箱设置'),
                        h('span', { style: muted }, '网络与只读由 runtime 容器挂载/网络策略执行；保存后相关用户需重建 runtime'),
                      ),
                    ) : null,
                  )),
                ),
            h('form', { onSubmit: createIsolationWorkspace, style: { display: 'grid', gap: 8 } },
              h('div', { style: fieldGridStyle },
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '工作区名称'),
                  h('input', {
                    value: isolationForm.workspaceName, placeholder: '例如 project-a', style: inputStyle,
                    disabled: !isolationUnlocked,
                    onChange: (event) => setIsolationForm((current) => ({ ...current, workspaceName: event.target.value })),
                  }),
                ),
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '目录（可省略，自动建在受管根下）'),
                  h('input', {
                    value: isolationForm.workspacePath, placeholder: 'D:\\DshLink\\workspaces\\project-a', style: inputStyle,
                    disabled: !isolationUnlocked,
                    onChange: (event) => setIsolationForm((current) => ({ ...current, workspacePath: event.target.value })),
                  }),
                ),
              ),
              h('div', { style: rowStyle },
                h('button', {
                  type: 'submit',
                  style: disabledButtonStyle(primaryStyle, busy || !isolationUnlocked || isolationForm.workspaceName.trim() === ''),
                  disabled: busy || !isolationUnlocked || isolationForm.workspaceName.trim() === '',
                }, '创建工作区'),
              ),
            ),
            ),
            h('div', { style: subsectionStyle },
              h('div', { style: fieldTitleStyle }, '分配工作区'),
              h('form', { onSubmit: assignIsolationWorkspace, style: { display: 'grid', gap: 8 } },
              h('div', { style: fieldGridStyle },
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '用户'),
                  h('select', {
                    value: isolationForm.assignUser || users[0]?.id || '',
                    disabled: !isolationUnlocked,
                    style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                    onChange: (event) => setIsolationForm((current) => ({ ...current, assignUser: event.target.value })),
                  }, users.map((user) => h('option', { key: user.id, value: user.id }, user.username))),
                ),
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '工作区'),
                  h('select', {
                    value: isolationForm.assignWorkspace || isolation.workspaces?.[0]?.id || '',
                    disabled: !isolationUnlocked,
                    style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                    onChange: (event) => setIsolationForm((current) => ({ ...current, assignWorkspace: event.target.value })),
                  }, (isolation.workspaces ?? []).map((workspace) => h('option', { key: workspace.id, value: workspace.id }, workspace.name))),
                ),
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '权限'),
                  h('select', {
                    value: isolationForm.assignRole,
                    disabled: !isolationUnlocked,
                    style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                    onChange: (event) => setIsolationForm((current) => ({ ...current, assignRole: event.target.value })),
                  },
                    h('option', { value: 'editor' }, '可读写'),
                    h('option', { value: 'viewer' }, '只读（需只读挂载）'),
                  ),
                ),
              ),
              h('div', { style: rowStyle },
                h('button', {
                  type: 'submit',
                  style: disabledButtonStyle(primaryStyle, busy || !isolationUnlocked || (isolation.workspaces ?? []).length === 0),
                  disabled: busy || !isolationUnlocked || (isolation.workspaces ?? []).length === 0,
                }, '保存分配'),
              ),
            ),
            (isolation.assignments ?? []).length === 0 ? null : h('div', { style: { display: 'grid', gap: 4 } },
              (isolation.assignments ?? []).map((assignment) => h('div', {
                key: `${assignment.userId}:${assignment.workspaceId}`,
                style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
              },
                h('span', { style: { fontSize: 12.5 } },
                  `${users.find((user) => user.id === assignment.userId)?.username ?? assignment.userId} → ${isolation.workspaces?.find((workspace) => workspace.id === assignment.workspaceId)?.name ?? assignment.workspaceId} (${assignment.role === 'viewer' ? '只读' : '可读写'})`),
                h('span', { style: { flex: 1 } }),
                h('button', {
                  type: 'button',
                  style: disabledButtonStyle(smallButtonStyle, busy || !isolationUnlocked),
                  disabled: busy || !isolationUnlocked,
                  onClick: () => removeIsolationAssignment(assignment),
                }, '移除'),
              )),
            ),
            ),
            h('div', { style: subsectionStyle },
              h('div', { style: fieldTitleStyle }, '独立 runtime'),
              (isolation.runtimes ?? []).length === 0 ? h('span', { style: muted }, '尚未登记 runtime。') : h('div', { style: { display: 'grid', gap: 4 } },
              (isolation.runtimes ?? []).map((runtime) => h('div', {
                key: runtime.userId, style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
              },
                h('span', { style: { fontSize: 12.5 } },
                  `${users.find((user) => user.id === runtime.userId)?.username ?? runtime.userId} · ${runtime.url}`),
                h(Badge, { tone: runtime.fresh ? 'ok' : 'warn', dot: true }, runtime.fresh ? '就绪' : '需重建'),
              )),
            ),
            h('form', { onSubmit: registerIsolationRuntime, style: { display: 'grid', gap: 8 } },
              h('div', { style: fieldGridStyle },
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, '用户'),
                  h('select', {
                    value: isolationForm.runtimeUser || users[0]?.id || '',
                    disabled: !isolationUnlocked,
                    style: { ...inputStyle, width: '100%', boxSizing: 'border-box' },
                    onChange: (event) => setIsolationForm((current) => ({ ...current, runtimeUser: event.target.value })),
                  }, users.map((user) => h('option', { key: user.id, value: user.id }, user.username))),
                ),
                h('label', { style: { display: 'grid', gap: 4 } },
                  h('span', { style: labelStyle }, 'Runtime 地址'),
                  h('input', {
                    value: isolationForm.runtimeUrl, placeholder: 'http://127.0.0.1:18081', style: inputStyle,
                    disabled: !isolationUnlocked,
                    onChange: (event) => setIsolationForm((current) => ({ ...current, runtimeUrl: event.target.value })),
                  }),
                ),
              ),
              h('div', { style: rowStyle },
                h('button', {
                  type: 'submit',
                  style: disabledButtonStyle(primaryStyle, busy || !isolationUnlocked || isolationForm.runtimeUrl.trim() === ''),
                  disabled: busy || !isolationUnlocked || isolationForm.runtimeUrl.trim() === '',
                }, '登记 / 重新登记'),
              ),
            ),
              h('span', { style: hintStyle },
                'runtime 必须只挂载该用户已分配的工作区；登记不会启动或重建容器。部署步骤见 docs/ISOLATION.md。'),
            ),
          ) : h('div', { style: panelStyle },
            h('div', { style: panelHeaderStyle },
              h('span', { style: panelTitleStyle }, '工作区隔离'),
              h(Badge, null, `当前模式：${isolationSettings.activeMode}`),
            ),
            isolationExperimentalBar,
            isolationSettings.restartRequired ? h('div', {
              style: {
                padding: '8px 10px', borderRadius: 10, border: '1px solid var(--dsw-alias-border-l1)',
                background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
              },
            }, `隔离模式已保存为 ${isolationSettings.persistedMode}，请重启 DSH 后生效。`) : null,
            h('form', { onSubmit: saveIsolationMode, style: { ...subsectionStyle, gap: 10 } },
              h('div', { style: { display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' } },
                h('label', { style: { display: 'grid', gap: 4, flex: '1 1 220px' } },
                  h('span', { style: fieldTitleStyle }, '隔离模式'),
                  h('select', {
                    value: isolationModeDraft,
                    disabled: !isolationUnlocked,
                    style: disabledFieldStyle({ ...inputStyle, width: '100%', boxSizing: 'border-box' }, !isolationUnlocked),
                    onChange: (event) => setIsolationModeDraft(event.target.value),
                  },
                    h('option', { value: 'shared' }, 'shared（单 DSH Host，兼容）'),
                    h('option', { value: 'gateway' }, 'gateway（每用户独立 runtime）'),
                  ),
                ),
                h('button', {
                  type: 'submit',
                  style: disabledButtonStyle(primaryStyle, busy || !isolationUnlocked || isolationModeDraft === isolationSettings.persistedMode),
                  disabled: busy || !isolationUnlocked || isolationModeDraft === isolationSettings.persistedMode,
                }, '保存隔离模式'),
              ),
              h('span', { style: hintStyle },
                'shared：单 DSH Host，兼容旧用法；gateway：每用户独立 runtime。保存后需重启 DSH；准备 runtime 前切换会使普通远程用户暂时无法访问工作区。工作区权限和沙箱选项在 gateway 模式下配置。'),
            ),
            isolationMessage ? h('div', {
              style: {
                padding: '8px 10px', borderRadius: 10, border: '1px solid var(--dsw-alias-border-l1)',
                background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
                wordBreak: 'break-all', fontSize: 12,
              },
            }, isolationMessage) : null,
          ),
        ) : null,
        activeTab === 'about' ? h('div', { style: { display: 'grid', gap: 12 } },
          h('div', {
            style: {
              position: 'relative', overflow: 'hidden', isolation: 'isolate', borderRadius: 18,
              border: '1px solid var(--dsw-alias-border-l1)', padding: '30px 20px 26px',
              background: 'linear-gradient(155deg, color-mix(in srgb, #4d93f8 18%, var(--dsw-alias-bg-layer-1)) 0%, var(--dsw-alias-bg-layer-1) 54%, color-mix(in srgb, #7a5cff 15%, var(--dsw-alias-bg-layer-1)) 100%)',
            },
          },
            h('div', {
              'aria-hidden': true,
              style: {
                position: 'absolute', zIndex: 0, top: -100, left: '-6%', width: 240, height: 240, borderRadius: '50%',
                background: 'radial-gradient(circle, color-mix(in srgb, #4d93f8 26%, transparent), transparent 68%)',
                pointerEvents: 'none',
              },
            }),
            h('div', {
              'aria-hidden': true,
              style: {
                position: 'absolute', zIndex: 0, right: '-5%', bottom: -110, width: 240, height: 240, borderRadius: '50%',
                background: 'radial-gradient(circle, color-mix(in srgb, #7a5cff 22%, transparent), transparent 68%)',
                pointerEvents: 'none',
              },
            }),
            h('div', { style: { position: 'relative', zIndex: 1, display: 'grid', justifyItems: 'center', textAlign: 'center', gap: 12 } },
              h('img', {
                src: DSHLINK_AVATAR_ICON,
                alt: 'DshLink 图标',
                width: 88, height: 88, draggable: false,
                style: {
                  display: 'block', width: 88, height: 88, objectFit: 'contain', borderRadius: 24,
                  border: '1px solid var(--dsw-alias-border-l2)',
                  boxShadow: '0 14px 34px rgba(0, 0, 0, 0.22)',
                },
              }),
              h('div', { style: { display: 'grid', gap: 6, justifyItems: 'center' } },
                h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' } },
                  h('h4', { style: { margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 } }, 'DshLink'),
                  h(Badge, null, `v${pluginVersion}`),
                  h(Badge, null, 'MIT License'),
                ),
                h('div', { style: { fontSize: 13, fontWeight: 500, color: 'var(--dsw-alias-label-secondary)' } }, 'DeepSeek Harness 的远程移动端访问插件'),
                h('p', { style: { margin: 0, maxWidth: 560, fontSize: 12.5, lineHeight: 1.75, color: 'var(--dsw-alias-label-secondary)' } },
                  '用 TLS 把 DeepSeek Harness 的完整会话体验带到手机与其他浏览器：实时消息、审批与提问、工作区、文件预览，以及用户角色与安全访问控制，一套设置卡片集中管理。'),
              ),
              h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 } },
                h('a', {
                  ...externalLinkProps(DSHLINK_REPO_URL),
                  style: {
                    ...buttonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', whiteSpace: 'nowrap',
                    background: 'var(--dsw-alias-button-primary-fill)', borderColor: 'transparent',
                    color: 'var(--dsw-alias-label-primary-foreground)',
                  },
                }, 'GitHub 仓库 ↗'),
                h('a', {
                  ...externalLinkProps(guideUrl),
                  style: { ...buttonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', whiteSpace: 'nowrap' },
                }, '配置指引 ↗'),
              ),
            ),
          ),
          h('div', { style: { ...panelStyle, gap: 10 } },
            h('div', { style: panelHeaderStyle },
              h('span', { style: panelTitleStyle }, '检查更新'),
              updateInfo
                ? h(Badge, { tone: updateInfo.available ? 'warn' : 'ok', dot: true },
                  updateInfo.available ? `发现新版本 v${updateInfo.latestVersion}` : '已是最新版本')
                : null,
              h('span', { style: { flex: 1 } }),
              h('button', {
                type: 'button',
                style: disabledButtonStyle(buttonStyle, updateChecking || updateApplying),
                disabled: updateChecking || updateApplying,
                onClick: () => { void checkPluginUpdate(true) },
              }, updateChecking ? '检查中…' : '检查更新'),
            ),
            h('p', { style: hintStyle },
              updateInfo
                ? `当前 v${pluginVersion} · 仓库版本 v${updateInfo.latestVersion} · 来源：${updateSourceLabel(updateInfo.source)}${updateInfo.checkedAt ? ` · 检查于 ${formatTime(updateInfo.checkedAt)}` : ''}`
                : '打开“关于”页时会自动检查 GitHub 仓库最新版本，也可点击“检查更新”手动刷新。'),
            updateInfo?.available ? h('div', { style: rowStyle },
              h('button', {
                type: 'button',
                style: disabledButtonStyle(primaryStyle, updateApplying),
                disabled: updateApplying,
                onClick: () => { void applyPluginUpdate() },
              }, updateApplying ? '更新中…' : `一键更新到 v${updateInfo.latestVersion}`),
              updateInfo.htmlUrl ? h('a', {
                ...externalLinkProps(updateInfo.htmlUrl),
                style: { ...buttonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', whiteSpace: 'nowrap' },
              }, '查看发布说明 ↗') : null,
            ) : null,
            updateInfo?.available && updateInfo.notes ? h('pre', {
              style: {
                margin: 0, padding: '8px 10px', borderRadius: 10,
                border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
                color: 'var(--dsw-alias-label-secondary)', fontSize: 11.5, lineHeight: 1.55,
                maxHeight: 140, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                fontFamily: 'inherit',
              },
            }, updateInfo.notes) : null,
            updateNotice ? h('div', {
              style: {
                padding: '8px 10px', borderRadius: 10, border: '1px solid var(--dsw-alias-border-l1)',
                background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-state-success-primary)',
                fontSize: 12, lineHeight: 1.55, wordBreak: 'break-word',
              },
            }, updateNotice) : null,
            updateError ? h('p', { style: errorTextStyle }, updateError) : null,
            h('p', { style: hintStyle },
              '一键更新会从 GitHub 下载最新版本并覆盖插件运行文件，重启 DSH 后生效；用户数据、配置和证书仍保存在 $DSH_HOME，不会被改动。'),
          ),
          h('div', { style: { display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' } },
            aboutFeatureCard({
              title: '移动 Web 客户端',
              description: '手机与平板通过 TLS 打开完整界面，实时同步消息、审批、提问、工作区与文件预览。',
              accent: '#4d93f8', glyph: ABOUT_GLYPHS.mobile,
            }),
            aboutFeatureCard({
              title: '用户与角色',
              description: '管理员、操作员、只读三种角色；可为用户分配工作区、每日 Token 限额与可用模型。',
              accent: '#7a5cff', glyph: ABOUT_GLYPHS.users,
            }),
            aboutFeatureCard({
              title: '安全访问模型',
              description: '局域网直连或 Cloudflare Tunnel 出站接入；支持客户端证书（mTLS）与 WebCrypto 设备密钥双模式授权。',
              accent: '#10a37f', glyph: ABOUT_GLYPHS.shield,
            }),
            aboutFeatureCard({
              title: '蜜罐与审计',
              description: '可开启蜜罐入口记录未授权访问，按需配置提示词、限流或屏蔽反制；日志只向模型提供摘要。',
              accent: '#d97706', glyph: ABOUT_GLYPHS.eye,
            }),
          ),
          h('div', {
            style: {
              padding: '10px 14px', borderRadius: 12, border: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-2)', fontSize: 11.5, lineHeight: 1.6,
              color: 'var(--dsw-alias-label-tertiary)', textAlign: 'center',
            },
          },
            '为兼容已有安装，内部数据目录、配置文件与环境变量仍沿用 ',
            h('code', { style: codeStyle }, 'lan-remote'),
            ' / ',
            h('code', { style: codeStyle }, 'DSH LAN Remote'),
            ' 名称。',
          ),
        ) : null,
        certDialog ? h('div', {
          role: 'presentation',
          style: {
            position: 'fixed', inset: 0, zIndex: 3000, display: 'grid', placeItems: 'center',
            padding: 16, background: 'rgba(0, 0, 0, 0.55)', boxSizing: 'border-box',
          },
          onClick: (event) => {
            if (event.target === event.currentTarget) closeCertificateDialog()
          },
        },
          h('form', {
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'lan-remote-cert-dialog-title',
            onSubmit: submitCertificateDialog,
            style: {
              width: 'min(560px, 100%)', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto', boxSizing: 'border-box',
              display: 'grid', gap: 12, padding: '18px 20px', borderRadius: 16,
              border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)',
              color: 'var(--dsw-alias-label-primary)', boxShadow: '0 18px 60px rgba(0, 0, 0, 0.35)',
            },
            onClick: (event) => event.stopPropagation(),
          },
            h('div', { style: panelHeaderStyle },
              h('span', { id: 'lan-remote-cert-dialog-title', style: { margin: 0, fontSize: 15, fontWeight: 650 } },
                '编辑证书'),
              h('span', { style: { flex: 1 } }),
              h('button', {
                type: 'button', style: smallButtonStyle, disabled: certDialogBusy,
                onClick: closeCertificateDialog, 'aria-label': '关闭证书编辑窗口',
              }, '关闭'),
            ),
            h('label', { style: { display: 'grid', gap: 4 } },
              h('span', { style: labelStyle }, '证书名称'),
              h('input', {
                value: certDialog.name,
                placeholder: '例如：公司入口 / 测试证书',
                maxLength: 80,
                autoFocus: true,
                style: inputStyle,
                onChange: (event) => setCertDialog({ ...certDialog, name: event.target.value }),
              }),
              h('span', { style: hintStyle }, '仅用于识别当前证书，修改名称不会重新签发证书。'),
            ),
            h('div', { style: { display: 'grid', gap: 4 } },
              h('span', { style: labelStyle }, 'SAN 域名 / IP'),
              h(ListEditor, {
                items: Array.isArray(certDialog.domains) ? certDialog.domains : [],
                onChange: (items) => setCertDialog({ ...certDialog, domains: items }),
                placeholder: 'dsh.example.com 或 192.168.1.20',
                ariaLabel: '添加 SAN 域名或 IP',
                emptyHint: '至少保留一个域名或 IP。',
              }),
              h('span', { style: hintStyle }, '逐个添加或删除域名/IP；修改后会重新签发当前证书。'),
            ),
            h('label', { style: { display: 'grid', gap: 4, maxWidth: 220 } },
              h('span', { style: labelStyle }, '有效期（天）'),
              h('input', {
                type: 'number', min: 1, max: 3650, step: 1,
                value: certDialog.validityDays,
                style: inputStyle,
                onChange: (event) => setCertDialog({ ...certDialog, validityDays: event.target.value }),
              }),
              h('span', { style: hintStyle }, '1–3650 天；修改后重新签发。'),
            ),
            h('p', { style: hintStyle }, '保存时如果修改了 SAN 或有效期，会为当前证书重新生成密钥并签发，并立即替换到 HTTPS 监听。'),
            certDialogError ? h('p', { style: errorTextStyle }, certDialogError) : null,
            h('div', { style: rowStyle },
              h('button', {
                type: 'submit', style: primaryStyle, disabled: certDialogBusy,
              }, certDialogBusy ? '处理中…' : '保存修改'),
              h('button', {
                type: 'button', style: buttonStyle, disabled: certDialogBusy,
                onClick: closeCertificateDialog,
              }, '取消'),
            ),
          ),
        ) : null,
      )
    }

    const PANEL_ID = 'lan-remote'

    function RemotePage() {
      return h('div', {
        style: {
          height: '100%', overflowY: 'auto', boxSizing: 'border-box',
          padding: '24px clamp(16px, 4vw, 48px) 48px',
          background: 'var(--dsw-alias-bg-base)',
        },
      },
        h('div', { style: { width: '100%', maxWidth: 960, margin: '0 auto', display: 'grid', gap: 18 } },
          h(UsersCard, null),
        ),
      )
    }

    // Sidebar icon: cropped avatar, inlined so the client plugin stays self-contained.
    const DSHLINK_AVATAR_ICON = 'data:image/webp;base64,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'

    function RemotePanelIcon({ size = 18 }) {
      return h('img', {
        src: DSHLINK_AVATAR_ICON,
        width: size, height: size,
        alt: '', draggable: false, 'aria-hidden': true,
        style: {
          display: 'block', width: size, height: size, flex: 'none',
          objectFit: 'contain', borderRadius: `${Math.max(3, Math.round(size * 0.22))}px`,
          pointerEvents: 'none', userSelect: 'none',
        },
      })
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        // Optional service: keep the card available even when the workspace UI is absent.
        guideSessionStarter = (prompt) => {
          const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined
          if (workspace === undefined || typeof workspace.startSession !== 'function') return false
          workspace.startSession(undefined, { prompt, whenDraftExists: 'append' })
          return true
        }
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: 'dshlink',
        }, UsersCard))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, RemotePage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          label: 'DshLink',
        }, RemotePanelIcon))
      },
    }
  },
})
