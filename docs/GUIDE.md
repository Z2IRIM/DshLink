# DshLink 配置与部署指引

本文从零说明如何把 DshLink 通过 Cloudflare Tunnel 暴露到公网，并配置分域名的蜜罐入口、设备授权入口和真实登录入口。示例域名使用 `example.com`，运行时请替换为自己的域名和内网 IP。

插件安装后，DSH 设置卡片右上角的 **配置指引 ↗** 也会打开同一份教程（`/m/guide`）。

## 1. 总体架构

```text
手机/浏览器
   │  Safari/桌面：客户端证书；iOS Chrome：WebCrypto 设备密钥
   ▼
Cloudflare（DNS、TLS、mTLS、WAF、Header Transform）
   ▼ Tunnel
cloudflared（本机主动出站连接）
   ▼
DshLink 插件（本地 TLS :8788、设备白名单、授权窗口、蜜罐）
   ▼
DSH Host
```

| 主机 | 用途 | 设备认证 |
|---|---|---|
| `dsh.example.com` | 公开蜜罐入口；蜜罐开启时显示普通登录页并记录未授权尝试，关闭时返回 403 | 不需要，永远不通过 |
| `auth.example.com` | 5 分钟设备授权页 | 不需要；仅授权窗口有效 |
| `login.example.com` | 真实登录入口 | mTLS 客户端证书或 WebCrypto 设备密钥 |

只做局域网访问时可以跳过 Cloudflare 部分，不需要 `deviceAccess`。

## 2. 安装插件

1. 获取插件源码目录。
2. 在 DSH Desktop 中选择 **Plugins → Add plugin**，添加这个目录（包含 `package.json` 和 `cordis.patch.yml`）。
3. 打开插件详情页并确认插件已启用。
4. 详情页下方显示 **远程访问设置**；左侧导航栏会出现 **DshLink** 页。

包名为 `dshlink`。首次启动且没有用户时，插件创建 `admin` 用户，并把初始密码写入 `$DSH_HOME/lan-remote/bootstrap.txt`。首次登录后请修改密码并删除该文件。

## 3. 设置卡片

设置卡片采用标签页；顶部状态条始终显示真实入口、TLS、设备授权、在线会话、审批桥和 Tunnel 状态。

| 标签 | 内容 |
|---|---|
| 访问入口 | 「局域网访问」卡片（在最前：局域网访问开关、局域网入口、允许访问的来源 IP / 网段、监听端口、防火墙检测与配置）+「公网访问」卡片（公网访问开关、真实入口地址、公网登录域名、保存和“保存并生成证书”、当前证书，开启公网访问时嵌入公网配置引导）+ 蜜罐卡片（蜜罐开关、反制方式及设置：反制提示词 / 限流 IP / 屏蔽访问 IP / 无、未授权访问事件摘要，原文隔离保存在独立载荷文件）；Cloudflare Tunnel 状态与控制 |
| 证书 | 当前源站证书；编辑（名称、SAN 列表、有效期）并原地重签 |
| 设备授权 | 5 分钟授权窗口、二维码和授权码、设备列表和撤销 |
| 远程用户 | 添加、停用、删除用户，切换角色，重置密码 |
| 外观 | 预设/自定义头像及对话页头像大小 |

卡片可修改公网访问开关、`publicUrl`、`allowCidrs`、蜜罐反制方式与提示词/限流/屏蔽设置、用户、头像和 Tunnel 自动启动开关。已启用 `deviceAccess` 时，还可在“公网访问”卡片的“公网登录域名”中填写真实登录页域名（`appHost`）、设备授权页域名（`authHost`）和蜜罐登录页域名（`honeypotHost`），并在下方蜜罐卡片中开启或关闭蜜罐。`allowCidrs`（允许访问的来源 IP / 网段）在局域网访问卡片中以列表呈现：每条记录单独一行，可单独删除，也可在输入框中逐条添加；`allowCidrs` 和公网登录域名保存后立即生效，无需重载。原来的“额外 Host / 域名 / IP”列表已从设置卡片移除（`extraHosts` / `domains` 仍可在 `lan-remote.json` 中配置并兼容读取）。局域网访问卡片可修改 `lanAccess` 开关、`allowCidrs`、监听端口 `port`（应用后立即重新绑定监听；如启用了 Cloudflare Tunnel，请同步修改 cloudflared 配置中的 service 端口），并提供防火墙检测与一键添加/移除 `DshLink LAN <端口>` 放行规则（Windows/Linux，可能需要管理员权限）。其余字段（`host`、`tls`、`extraHosts`、`deviceAccess` 的 Zone ID / Token 路径、`cloudflareTunnel` 进程配置）在 `lan-remote.json` 中修改，保存后重新加载插件或重启 DSH。

只使用局域网时把 **公网访问** 开关关闭即可：设置卡片会隐藏 Cloudflare Tunnel、设备授权和蜜罐等公网相关内容，并停止插件托管的 cloudflared；公网地址与 Cloudflare 配置会保留，可在“公网访问”卡片继续编辑。**局域网访问** 开关关闭后局域网设备请求返回 403，仍在运行的公网入口不受影响。开启开关后会显示 **公网配置引导**，按步骤完成域名、DNS、Tunnel 与证书配置；此时可在“公网登录域名”中填写真实登录页、设备授权页、蜜罐登录页的域名（要求已启用 `deviceAccess`），真实登录页域名必须与 `publicUrl` 的主机一致。旧配置没有 `publicAccess` 字段时，插件会根据是否已配置 `publicUrl`、启用的 `deviceAccess` 或托管的 `cloudflareTunnel` 自动推断。公网配置引导标题行的 **让 DS 指导配置** 按钮会在当前工作区新建（或复用空白）对话，并自动填入一份要求先建立 `todo_write` 待办清单再逐步推进的向导提示词（不会自动发送，需要按 Enter 发送）；提示词随附点击时读取的当前配置状态，涵盖域名购买、Cloudflare 托管与 DNS、Tunnel、源站证书、WAF/mTLS、Header Transform、API Token 与设备授权。

## 4. 本地配置与源站证书

默认数据目录是 `$DSH_HOME/lan-remote/`；Windows 通常为 `C:\Users\<你>\.dsh\lan-remote\`。

为兼容已有安装，数据目录、配置文件、环境变量和本地根 CA 主题仍沿用 `lan-remote` / `DSH LAN Remote` 名称。

### 4.1 配置文件

```json
{
  "host": "192.168.1.50",
  "port": 8788,
  "allowCidrs": ["127.0.0.1/32", "192.168.1.0/24"],
  "tls": {
    "pfxFile": "C:/Users/you/.dsh/lan-remote/tls.pfx",
    "passphrase": "换成你自己的强密码"
  },
  "publicUrl": "https://login.example.com/",
  "extraHosts": [
    "dsh.example.com",
    "auth.example.com",
    "login.example.com",
    "192.168.1.50"
  ],
  "deviceAccess": {
    "enabled": true,
    "appHost": "login.example.com",
    "authHost": "auth.example.com",
    "honeypotHost": "dsh.example.com",
    "honeypotEnabled": true,
    "zoneId": "你的 Cloudflare Zone ID",
    "apiTokenFile": "C:/Users/you/.dsh/lan-remote/cf_api_token.txt",
    "certValidityDays": 3650,
    "honeypotCountermeasure": "prompt",
    "honeypotPrompt": "",
    "honeypotPromptAttempts": 10,
    "honeypotPromptWindowHours": 24,
    "honeypotPromptAfter": "none",
    "honeypotRateLimit": { "maxAttempts": 5, "windowHours": 1, "durationHours": 1, "kbps": 64 },
    "honeypotBlock": { "maxAttempts": 5, "windowHours": 1, "durationSeconds": 3600 }
  },
  "cloudflareTunnel": {
    "managed": true,
    "autoStart": true,
    "autoRestart": true,
    "binary": "C:/Users/you/.dsh/lan-remote/bin/cloudflared.exe",
    "configFile": "C:/Users/you/.cloudflared/config.yml",
    "tunnelName": "dsh-remote",
    "logFile": "C:/Users/you/.dsh/lan-remote/cloudflared/tunnel-service.log"
  }
}
```

- `host` 必须是私网 IPv4 字面量。
- `allowCidrs` 可按实际来源收紧：只用本机 Tunnel 回源时为 `127.0.0.1/32`，需要局域网直连时加入 LAN 网段。
- 额外 Host / 域名 / IP（写在配置文件 `extraHosts`，旧字段 `domains` 仍兼容；设置卡片不再提供该列表）会进入 Host 白名单和源站证书 SAN；公网部署时三个入口主机由 `deviceAccess` 自动加入，`host` 由插件自动加入。
- `publicUrl` 必须是真实入口，不能填写蜜罐主机；启用 `deviceAccess` 时其主机名必须与 `deviceAccess.appHost`（真实登录页域名）一致，否则插件会拒绝该配置，避免绕过设备白名单。
- `deviceAccess` 的三个主机必须互不相同，并与 Cloudflare DNS / mTLS 配置一致。
- `cloudflareTunnel` 是可选段；不启用插件托管时需自行运行 cloudflared。

### 4.2 创建本地根 CA（Windows）

```powershell
$dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE '.dsh' }
$dataDir = Join-Path $dshHome 'lan-remote'
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

$root = New-SelfSignedCertificate `
  -Subject 'CN=DSH LAN Remote Root CA' `
  -CertStoreLocation 'Cert:\CurrentUser\My' `
  -KeyExportPolicy Exportable `
  -KeyAlgorithm RSA -KeyLength 4096 -HashAlgorithm SHA256 `
  -KeyUsage CertSign,CrlSign,DigitalSignature `
  -NotAfter (Get-Date).AddYears(10) `
  -FriendlyName 'DSH LAN Remote Root CA'

$pem = "-----BEGIN CERTIFICATE-----`n" +
       [Convert]::ToBase64String($root.RawData, 'InsertLineBreaks') + "`n-----END CERTIFICATE-----`n"
Set-Content -LiteralPath (Join-Path $dataDir 'tls-root-ca.pem') -Value $pem -Encoding ascii
```

### 4.3 生成初始源站证书

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\issue-cert.ps1 `
  -ConfigPath "$env:USERPROFILE\.dsh\lan-remote.json"
```

脚本读取 `host`、`publicUrl`、`extraHosts`、`domains`，用根 CA 签发叶子证书并生成 `tls.pfx` / `server.cer`。完成后重启 DSH 或重新加载插件。

自动生成依赖 Windows PowerShell 与当前用户证书存储中的根 CA。macOS / Linux 可以用 OpenSSL 生成根 CA 和源站证书，配置改用 `tls: { certFile, keyFile }`；此时设置卡片的证书生成按钮不可用。

<details>
<summary>macOS / Linux OpenSSL 示例</summary>

```bash
mkdir -p ~/.dsh/lan-remote && cd ~/.dsh/lan-remote
openssl req -x509 -newkey rsa:4096 -nodes -days 3650 \
  -keyout root-ca.key -out root-ca.crt -subj "/CN=DshLink Local CA"
openssl req -newkey rsa:2048 -nodes -keyout origin.key -out origin.csr \
  -subj "/CN=DshLink Origin"
cat > origin.ext <<'EOF'
subjectAltName=DNS:dsh.example.com,DNS:auth.example.com,DNS:login.example.com,IP:192.168.1.50
extendedKeyUsage=serverAuth
EOF
openssl x509 -req -in origin.csr -CA root-ca.crt -CAkey root-ca.key -CAcreateserial \
  -out origin.crt -days 825 -sha256 -extfile origin.ext
```

cloudflared 的 `caPool` 指向 `root-ca.crt`。
</details>

### 4.4 在设置卡片中管理证书

设置卡片的 **证书** 标签页只展示一张当前源站证书；升级后首次启动会自动把当前 `server.cer` 登记为当前证书（如果旧版本登记了多张证书，只保留当前使用的一张并清理其余文件）。

- **编辑**：在编辑窗口中修改名称、以列表逐条增删 SAN 域名 / IP、设置有效期（1–3650 天）。只改名称不会重签；修改 SAN 或有效期会重新签发同一张证书，并立即替换到 `tls.pfxFile` / `server.cer`、重载 HTTPS 监听。
- **从访问入口重新生成**：在“公网访问”卡片点击“保存并生成证书”会用 `host`、`publicUrl`（开启公网访问时）、配置文件中的 `extraHosts` / `domains` 以及 `deviceAccess` 的三个主机（开启公网访问时）重新签发同一张证书，保留名称与有效期。
- 证书只保留一张，不再提供新建、切换或删除多张证书的操作。

证书文件保存在 `$DSH_HOME/lan-remote/certificates/<id>.pfx|.cer`，名称与有效期等元数据保存在 `$DSH_HOME/lan-remote/certificates.json`。当前证书仍会同步到配置的 `tls.pfxFile`，因此 cloudflared 的 `caPool` 与现有配置不需要修改。

## 5. Cloudflare 网站配置

### 5.1 接入域名

1. Cloudflare Dashboard → **Add a site** → 输入域名 → 选择 Free 计划。
2. 在注册商处把 Nameserver 改为 Cloudflare 提供的两个地址，等待状态变为 Active。
3. 在域名 Overview 页面复制 **Zone ID**，填入 `deviceAccess.zoneId`。
4. 三个主机的 Tunnel DNS 记录将在第 6 节通过 `cloudflared tunnel route dns` 创建。

### 5.2 SSL/TLS

- **SSL/TLS → Overview**：选择 **Full (strict)**，不要使用 Flexible。
- **SSL/TLS → Edge Certificates**：确认 Universal SSL；打开 **Always Use HTTPS**；最低 TLS 版本建议 1.2 或更高。
- 插件边缘也会对三个公网主机返回 HTTP 308 和 HSTS，但 Cloudflare 层同时开启更稳妥。

### 5.3 API Token

插件用 Token 自动签发/吊销 mTLS 客户端证书，不需要 WAF/Transform 权限。

1. My Profile → **API Tokens → Create Token → Create Custom Token**。
2. 权限只选 **Zone → SSL and Certificates → Edit**。
3. Zone Resources 选择当前域名。
4. 保存 Token 到 `apiTokenFile`（示例路径）并限制文件权限：

```powershell
Set-Content -LiteralPath "$env:USERPROFILE\.dsh\lan-remote\cf_api_token.txt" `
  -Value '仅用于客户端证书的 API Token' -NoNewline -Encoding ascii
```

### 5.4 为真实入口启用 mTLS

1. SSL/TLS → **Client Certificates**。
2. 在 **Hosts** 卡片点击 **Edit**，只添加真实入口的子域名，例如 `login`。
3. 不要添加 `dsh`、`auth`。
4. 不要创建“没有客户端证书就 Block”的 mTLS 规则。无证书请求必须能到达插件，WebCrypto 设备密钥登录才可用。

插件通过 API Token 创建设备证书；不需要手工上传设备证书。Cloudflare 验证证书后，插件再读取转发来的叶证书指纹并与本地白名单比对。

参考：[Client certificates](https://developers.cloudflare.com/ssl/client-certificates/) · [Enable mTLS](https://developers.cloudflare.com/ssl/client-certificates/enable-mtls/)

## 6. Cloudflare Tunnel 打洞

“打洞”在这里是 Tunnel 出站连接：cloudflared 从本机主动连接 Cloudflare，Cloudflare 把请求送回本机。无需公网 IP 或路由器端口转发。

### 6.1 安装与创建隧道

```powershell
winget install --id Cloudflare.cloudflared
```

```bash
cloudflared tunnel login
cloudflared tunnel create dsh-remote
cloudflared tunnel route dns dsh-remote dsh.example.com
cloudflared tunnel route dns dsh-remote auth.example.com
cloudflared tunnel route dns dsh-remote login.example.com
```

`tunnel login` 会打开浏览器选择域名；`tunnel create` 在 `%USERPROFILE%\.cloudflared\` 下生成 `<Tunnel-UUID>.json` 凭据。不要提交该凭据文件。

### 6.2 cloudflared ingress

编辑 `C:\Users\<你>\.cloudflared\config.yml`：

```yaml
tunnel: <Tunnel-UUID>
credentials-file: C:/Users/you/.cloudflared/<Tunnel-UUID>.json

ingress:
  - hostname: dsh.example.com
    service: https://192.168.1.50:8788
    originRequest:
      originServerName: dsh.example.com
      caPool: C:/Users/you/.dsh/lan-remote/tls-root-ca.pem
  - hostname: auth.example.com
    service: https://192.168.1.50:8788
    originRequest:
      originServerName: dsh.example.com
      caPool: C:/Users/you/.dsh/lan-remote/tls-root-ca.pem
  - hostname: login.example.com
    service: https://192.168.1.50:8788
    originRequest:
      originServerName: dsh.example.com
      caPool: C:/Users/you/.dsh/lan-remote/tls-root-ca.pem
  - service: http_status:404
```

- `service` 使用 `https://`，不要写成 `http://`。
- `originServerName` 必须在源站证书 SAN 中。
- 不要使用 `noTLSVerify: true`。
- 保留最后的 `http_status:404`。

### 6.3 插件托管 cloudflared（推荐）

配置 `cloudflareTunnel` 后，插件会启动、监控、异常重启 cloudflared，并在设置卡片显示状态。可选字段：

- `binary`：cloudflared 可执行文件；可放默认路径 `$DSH_HOME/lan-remote/bin/cloudflared(.exe)`。
- `configFile`：上面的 `config.yml`。
- `tunnelName`：传给 `cloudflared tunnel run` 的隧道名或 UUID。
- `autoStart` / `autoRestart`：可在卡片即时切换。
- `managed`：设为 `false` 时插件不管理进程，需自行运行：

```bash
cloudflared tunnel run dsh-remote
```

不要同时启动系统 cloudflared 服务和插件托管的 cloudflared。cloudflared 需要能出站访问 Cloudflare 的 7844 端口（QUIC/UDP 失败可回退 HTTP/2），不需要入站端口。

## 7. WAF 与请求头转换

### 7.1 WAF：只拦已出示但无效的证书

Security → WAF → Custom rules → Create rule：

```text
http.host eq "login.example.com"
and cf.tls_client_auth.cert_presented
and not cf.tls_client_auth.cert_verified
```

Action：**Block**。布尔字段直接写，不要写 `eq true`。

**不要**加“没有证书就拦截”的条件，否则设备密钥模式会被挡在 Cloudflare。 

### 7.2 把叶证书转发给插件

Rules → Transform Rules → **Modify Request Header**。真实入口需要两条独立规则，先 Remove 后 Set：

1. When `http.host eq "login.example.com"` → **Remove** `Client-Cert`。
2. 同名条件 → **Set** `Client-Cert`，值选择动态字段 `cf.tls_client_auth.cert_rfc9440`。

同一条规则里同时 Remove 和 Set 同名 Header 会报错；规则顺序必须是 Remove 在前。

参考：[WAF custom rules](https://developers.cloudflare.com/waf/custom-rules/) · [Transform Rules](https://developers.cloudflare.com/rules/transform/)

## 8. 设备授权与登录

1. 设置卡片 → **设备授权** → **开始授权（5 分钟）**。
2. 设备打开授权页或扫码，输入设备名称和授权码，选择授权方式。
3. **客户端证书**：Safari/桌面浏览器下载并安装 `.p12`，由 Cloudflare 验证；适合能用系统证书的浏览器。
4. **设备密钥**：iOS Chrome 等浏览器生成 ECDSA P-256 密钥；私钥以不可导出 `CryptoKey` 保存在真实入口域名的 IndexedDB，登录时使用一次性挑战签名，不需要 Cloudflare 证书。
5. 授权成功后用用户名 + 密码登录。若浏览器同时有证书和设备密钥，登录页“授权方式”可以切换。
6. 每次授权窗口登记一台设备；授权码一次性使用。清除站点数据、换浏览器或换设备会丢失设备密钥，需要重新授权。

用户和权限在 **远程用户** 标签管理：操作员可发送/审批，只读仅查看。撤销设备在 **设备授权** 标签；mTLS 设备会同时尝试吊销 Cloudflare 证书，设备密钥设备立即失效。

蜜罐入口 `dsh.example.com` 默认走诱饵流程。可在“访问入口”页“公网访问”卡片下方的蜜罐卡片中自行开启或关闭蜜罐：关闭后，未通过设备认证的访问与蜜罐域名访问直接返回 403，不再显示诱饵登录页。真实登录页域名、设备授权页域名和蜜罐登录页域名可在“公网访问”卡片的“公网登录域名”中修改（需已启用 `deviceAccess`），保存后即时生效。后端未授权登录尝试有 0–3000ms 随机延迟。蜜罐卡片中的“反制方式”四选一（保存后立即生效并重置失败计数；已生效的限流/屏蔽记录会保留在黑名单中，插件重载后仍保留，可随时手动解除）：

- **反制提示词**（默认）：同一 IP 在统计窗口 N 小时（默认 24 小时）内未授权登录失败达到“激活次数” M 次（默认 10 次）后，把配置的提示词作为登录错误信息返回；未达到激活次数前继续普通失败，提示词为空时也不返回提示词。可设置“发送后行为”：默认“无（仅返回提示词）”，可选 **限流 IP** 或 **屏蔽 IP**，其设置与对应反制模块相同（限流：统计窗口、访问失败次数上限、kbps 与限制时长；屏蔽：统计窗口、访问失败次数与限制时长）。未发送提示词前不会限流或屏蔽；提示词发送后按所选模块的统计窗口与失败次数判定，条件满足时执行限流或屏蔽（限流按 kbps 限速并持续限制时长，屏蔽在限制时长内返回 HTTP 403，9999 表示永久限制）。发送后行为的失败计数与所选模块一致，统计从该 IP 的未授权登录失败开始。
- **限流 IP**：同一 IP 在“限流速率”的统计窗口 N 小时（默认 1 小时）内未授权登录失败超过 M 次（默认 5 次）后，从该次起在限制时长 L 小时（默认 1 小时）内，将该 IP 的蜜罐响应流量限制为 K kbps（默认 64 kbps，1 kbps = 1000 bit/s），仍返回普通登录失败；限速期间继续记录尝试。限制时长填写 **9999** 表示永久限速。
- **屏蔽访问 IP**：同一 IP 在统计窗口 N 小时（默认 1 小时）内未授权登录失败达到触发次数 M 次（默认 5 次）后，从达到该次数起在“限制时长”（默认 3600 秒）内访问蜜罐入口（包括登录页）和登录接口直接返回 HTTP 403 和 `Retry-After`；未达到触发次数前仍返回普通登录失败并继续计数，屏蔽期间不再记录新的尝试。触发后该 IP 的失败计数清零，屏蔽到期后重新计数。限制时长填写 **9999** 表示永久屏蔽。
- **无**：只记录尝试并返回通用登录失败，不返回提示词、不限流、不屏蔽。

**黑名单**：蜜罐卡片下方列出当前处于限流或屏蔽状态的 IP、类型（限流 kbps / 屏蔽访问）以及到期时间或“永久限制”，可点击“解除”立即移除该 IP 的限流/屏蔽记录并重置其失败计数，避免误封无法补救。黑名单持久化到 `$DSH_HOME/lan-remote/honeypot-blacklist.json`，插件重载后仍保留；到期记录自动失效并从列表中消失，永久记录需手动解除。
事件日志在 `$DSH_HOME/lan-remote/honeypot.log`，只保存字段长度、SHA-256 和特征标记，不保存用户名、密码、UA 等原文；原文隔离在 `$DSH_HOME/lan-remote/honeypot-payloads.jsonl`（base64 编码），只有点击“查看原始载荷”才通过单条接口取回。隔离文件仍属于敏感数据，仅在本机受信任环境查看；不要把原文粘贴给模型或交给会自动读取日志的工具。模型侧只应使用只读工具 `lan_remote_honeypot_logs` 查询摘要（`limit` 1–20，`onlyInjected` 可选），插件会拦截 `read` / `read_image` / `grep` / `glob` / `pwsh` / `bash` / `web_fetch` / `web_search` 对隔离载荷文件或载荷接口的直接访问；该拦截只是护栏，硬隔离应使用只含此工具的专用 agent 预设。

## 9. 验证清单

- Tunnel 状态显示运行中，连接数大于 0。
- `https://dsh.example.com/` 显示蜜罐登录页，不进入真实应用。
- 授权窗口关闭时 `https://auth.example.com/` 返回 403；开启后显示授权页。
- 未授权设备访问 `https://login.example.com/` 看到蜜罐登录页。
- 已授权的 mTLS 或设备密钥设备可以完成设备认证和密码登录。
- `http://dsh.example.com/` 返回 308 并跳转 HTTPS，HTTPS 响应包含 HSTS。
- Cloudflare mTLS Hosts 只有真实入口；WAF 未拦截无证书请求。
- 撤销设备后旧设备不能继续访问；初始 `admin` 密码已修改，`bootstrap.txt` 已删除。

## 10. 故障排查

| 现象 | 检查 |
|---|---|
| Cloudflare 1033 / 530 / 404 | cloudflared 未运行或 DNS 未创建；查看设置卡片 Tunnel 状态与日志，确认三条 `cloudflared tunnel route dns` |
| Cloudflare 526 / 502 | `caPool` 不是正确的根 CA、`originServerName` 不在证书 SAN、`service` 写成 HTTP 或端口错误 |
| 真实入口总是“用户名或密码错误” | 请求走了蜜罐；检查 mTLS Host、WAF 是否误拦无证书请求、Client-Cert Remove/Set 顺序、设备密钥是否仍存在 |
| iOS Chrome 不能使用证书 | 普通 iOS Chrome 通常不能用系统 PKCS#12；改用设备密钥或 Safari |
| 登录页没有“授权方式” | 当前浏览器没有设备密钥；先完成设备密钥授权，或清除旧站点数据后重新授权 |
| 授权页 403 | 授权窗口过期、已停止、授权码已使用或错误次数过多；重新“开始授权” |
| Cloudflare API 403 | Token 缺少 Zone → SSL and Certificates → Edit，或 zoneId 错误 |
| 设置页没有 Tunnel 控制 | `cloudflareTunnel` 未配置或 `managed` 不是 `true`；修改配置后重新加载插件 |
| 蜜罐达到激活次数仍未返回提示词 | 反制方式不是“反制提示词”、提示词为空、同一 IP 未在统计窗口内达到配置的激活次数、计数因修改反制设置或重载插件被清空 |
| 蜜罐页面/资源加载明显变慢 | 当前反制方式为“限流 IP”且该 IP 的访问失败次数超过统计窗口上限，处于限速时长内（或限制时长为 9999 的永久限速）；可在黑名单或蜜罐日志中确认 `countermeasure: rateLimit`、`until`、`permanent` 与 `kbps` |
| 蜜罐访问返回 403 | 蜜罐已关闭（deviceAccess/honeypotEnabled）或当前反制方式为“屏蔽访问 IP”且该 IP 已在统计窗口内达到触发次数并处于限制时长内（或为 9999 永久屏蔽）；可在黑名单中手动解除，日志中可确认 `countermeasure`、`until` 与 `permanent` |
| 设置页按钮/状态不刷新 | 强制刷新 DSH 页面或重启 DSH 窗口，确认 `/m/guide` 可在浏览器打开 |

## 11. 配置参考

完整示例见 `lan-remote.json` 字段表：

- `host` / `port`：边缘 TLS 监听；host 必须私网 IPv4，`port` 可在设置卡片“局域网访问”中修改并立即重新绑定监听。
- `lanAccess`：局域网访问开关（默认 `true`）；`false` 时局域网 Host 请求返回 403，公网设备域名入口不受影响。
- `allowCidrs`：边缘来源 IP / 网段列表；可在设置卡片中逐条增删，保存后实时生效（至少保留一条）。
- `tls`：`{pfxFile, passphrase}` 或 `{certFile, keyFile}`。
- `publicAccess`：公网访问开关；`false` 时仅局域网访问并停止插件托管的 cloudflared。未设置时按其他公网字段自动推断。
- `publicUrl`：真实手机入口。
- `extraHosts`：额外 Host / 域名 / IP 列表（可写 `host`、`host:port` 或 IP），用于 Host 白名单和证书 SAN；设置卡片不再提供该列表，直接在配置文件中修改；设置卡片保存时仍会把旧 `domains` 合并到这里。
- `domains`：旧版兼容字段，含义同样是 Host 白名单和证书 SAN；设置卡片不再单独显示，但配置文件里保留仍会被读取。
- `deviceAccess.*`：三个主机、Cloudflare Zone ID、Token 文件、证书有效期、蜜罐设置与 `honeypotEnabled`（默认 `true`）。蜜罐反制字段：`honeypotCountermeasure`（`prompt` / `rateLimit` / `block` / `none`，默认 `prompt`）、`honeypotPrompt`（最长 8000 字符）、`honeypotPromptAttempts`（1–1000，默认 10）、`honeypotPromptWindowHours`（1–8760，默认 24）、`honeypotPromptAfter`（`none` / `rateLimit` / `block`，默认 `none`，表示提示词发送后的行为）、`honeypotRateLimit`（`maxAttempts` 1–100000 默认 5、`windowHours` 1–8760 默认 1、`durationHours` 1–8760 默认 1 或 9999 表示永久限制、`kbps` 1–1000000 默认 64；旧版 `windowSeconds` / `durationSeconds` 仍会读取并换算为小时）、`honeypotBlock`（`maxAttempts` 1–100000 默认 5、`windowHours` 1–8760 默认 1、`durationSeconds` 1–604800 默认 3600 或 9999 表示永久限制；同一 IP 在 `windowHours` 小时内未授权登录失败达到 `maxAttempts` 次后屏蔽 `durationSeconds`）。黑名单运行时状态保存在 `$DSH_HOME/lan-remote/honeypot-blacklist.json`，由插件自动维护，可在设置卡片中查看并逐条解除。已启用 `deviceAccess` 时，`appHost`（真实登录页域名）、`authHost`（设备授权页域名）、`honeypotHost`（蜜罐登录页域名）、蜜罐开关和上述反制设置可在设置卡片中修改并实时生效；Zone ID、Token 文件与证书有效期仍编辑配置文件。
- `cloudflareTunnel.*`：插件托管的 cloudflared 进程。
- `avatar` / `avatarSize`：手机端头像预设和大小。

参考链接：

- [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
- [Create API token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/)
- [Enable mTLS](https://developers.cloudflare.com/ssl/client-certificates/enable-mtls/)
- [WAF custom rules](https://developers.cloudflare.com/waf/custom-rules/)
- [Transform Rules](https://developers.cloudflare.com/rules/transform/)

## 12. 安全清单

- 真实入口只接受白名单证书或通过设备密钥挑战签名的设备；不要用“隐藏主机名”替代设备认证。
- 服务器不保存客户端证书私钥，也不保存 WebCrypto 私钥。
- mTLS Hosts 只包含真实入口；真实入口 WAF 允许无证书请求到达插件。
- 不关闭 Tunnel 源站证书校验，不使用 `noTLSVerify`，不使用 Flexible SSL。
- Token、TLS 私钥、cloudflared 凭据 JSON、用户密码、蜜罐事件日志和隔离载荷文件都不要提交到 Git 或公开。
- 蜜罐隔离载荷文件包含明文凭据（虽然经过 base64 编码），限制访问权限。
- 定期撤销不用的设备、停用不用的用户、轮换 API Token 和证书。
- 蜜罐、授权、真实入口必须使用不同主机，`publicUrl` 不能填蜜罐。
