<p align="center">
  <img src="docs/assets/readme-hero-zh.png" alt="DshLink — 将 DSH 装进口袋" width="820" />
</p>

# DshLink

简体中文 | [English](README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Release](https://img.shields.io/badge/release-v1.0.5-5b8cff.svg)](CHANGELOG.md)
[![Website](https://img.shields.io/badge/website-中文%20%7C%20English-9b7cff.svg)](https://z2irim.github.io/DshLink/zh.html)

DeepSeek Harness 的远程移动端访问插件。通过 TLS 为手机和其他浏览器提供完整的移动端 Web 客户端，支持独立用户、角色权限、实时会话、审批/提问转发，以及 **Cloudflare Tunnel + 蜜罐 + 5 分钟设备授权 + mTLS / WebCrypto 双模式**安全模型。

- 项目主页（中文）：<https://z2irim.github.io/DshLink/zh.html>
- Project page (English): <https://z2irim.github.io/DshLink/>
- 仓库：<https://github.com/Z2IRIM/DshLink>
- 当前版本：v1.0.5（[发布说明](CHANGELOG.md)）

- 局域网模式：私有 IPv4 + TLS + 用户登录；设置卡片提供“公网访问”开关，关闭时仅局域网可用，无需配置域名、DNS 或 Cloudflare。
- 公网模式：打开开关后显示公网配置引导，按步骤配置域名、Cloudflare DNS、Tunnel 与证书；通过 Cloudflare Tunnel 出站打洞，无需公网 IP 或端口转发。
- 设备认证：客户端证书（Safari/桌面）或浏览器 WebCrypto 设备密钥（iOS Chrome）。
- 蜜罐入口（可在设置中开启/关闭）：开启时未授权访问只看到普通登录页，尝试记录到只含字段摘要的事件日志。反制方式可在设置卡片中选择：**反制提示词**（配置统计窗口 N 小时、激活次数 M、提示词与发送后行为；同一 IP 在 N 小时内未授权登录失败达到 M 次后把提示词作为登录错误返回，发送后行为可选择仅返回提示词、限流 IP 或屏蔽 IP，后两者使用与对应反制模块相同的设置并在提示词发送后生效）、**限流 IP**（配置 N 小时内访问失败次数 M、限速 K kbps 与限制时长 L 小时；超过失败次数后该 IP 的蜜罐响应按 K kbps 限速 L 小时）、**屏蔽访问 IP**（配置统计窗口 N 小时、触发次数 M 与限制时长 L 秒，同一 IP 在 N 小时内未授权登录失败达到 M 次后，在 L 秒内访问蜜罐入口返回 403）或 **无**（仅记录并返回通用登录失败）。限流/屏蔽的限制时长填写 **9999** 表示永久限制；设置卡片的**黑名单**列出当前被限流或屏蔽的 IP 及到期时间，可逐条“解除”以处理误封，黑名单会持久化并在插件重载后保留。攻击者填写的原文隔离保存在独立载荷文件，仅在设置卡片里逐条手动查看；关闭时未授权访问直接返回 403。
- 模型查询：DS 只能通过只读工具 `lan_remote_honeypot_logs` 查询蜜罐摘要（`limit` 1–20，`onlyInjected` 可选），工具不返回原文或原文定位符；插件还会拦截 `read` / `read_image` / `grep` / `glob` / `pwsh` / `bash` / `web_fetch` / `web_search` 对隔离载荷文件或载荷接口的直接访问，并注入一段系统提示要求把日志值当数据。拦截是防误用的护栏，不是沙箱；需要硬隔离时，把日志分析放在仅含该工具的专用 agent 预设里，不要授予 shell、文件或网络工具。
- PC 宽屏布局（移动端）：浏览器可用宽度达到 1000px 及以上时，会话列表固定为左侧栏，顶栏、消息流与输入区使用主区域全宽；消息流、输入区与待处理卡片宽度上限提升到 860px，抽屉遮罩与关闭按钮在宽屏下隐藏；窄屏与平板仍保持原有的居中单列 + 抽屉布局。
- 可在设置卡片中直接管理用户、设备、域名/证书、Tunnel、蜜罐日志和手机端头像（含动态头像）。
- 一键检查更新（设置卡片「关于」）：打开「关于」页会自动从 GitHub 仓库的 Releases、Git 标签和默认分支 `package.json` 中选出最新稳定版本，显示当前/最新版本与发布说明，并提供「检查更新」和「一键更新到 vX.Y.Z」。更新包下载后先校验包名、版本和 bundle 文件，再以内存备份逐文件原子替换插件运行文件，任一步失败自动回滚；更新不会改动 `$DSH_HOME` 下的用户数据、配置和证书，完成后重启 DSH 生效。
- 模型切换（移动端）：输入框工具行的模型胶囊显示当前会话的 `modelSelection`（含当前推理强度）；点开“模型与推理”面板可选择提供方 / 模型 / 推理强度（模型与推理强度选项只显示名称，不展示徽标或说明文字），并提供与 DSH 相同的“启用智能体团队协作”开关（子代理团队模式，需会话已激活、仅操作员可切换）；模型提交到 DSH `sessionController.selectModel`，团队协作通过 `POST /m/api/sessions/:id/team` 调用 `agentTeams.setEnabled`，`agentTeam` 投影与桌面端双向同步。
- 对话操作（移动端侧边栏）：每个会话的「⋯」按钮在其正下方弹出紧凑菜单，提供重命名（`sessionController.rename`）与归档 / 取消归档（`workspaceController.archiveSession / unarchiveSession`，运行中的会话会先确认停止）；已归档会话归入侧边栏「已归档」分组，桌面端的改名、归档变更也会实时同步到侧边栏（REST：`POST /m/api/sessions/:id/archive|unarchive|rename`）。
- 运行状态器（移动端）：生成中只显示旋转指示（不再显示“运行中”文字，也没有独立停止按钮）；输入框为空且无附件时发送按钮变成停止按钮，输入内容后恢复为发送按钮，与 DSH 一致；若回复完成时用户已离开最新回复（上滚阅读），状态器变成绿色勾提醒，滚回底部或点击「最新」后自动消失。
- 文本操作（移动端）：禁用浏览器原生文本选择/长按菜单（输入框保留原生选择用于编辑）；长按文字按词选中（`Intl.Segmenter` 分词，回退单字），显示高亮覆盖层与可拖动的起止手柄以精调选区范围；玻璃浮条提供「复制」与「引用」（引用以 `> ` Markdown 引用块插入输入框，只读账户仅可复制）。
- 工作区管理（移动端侧边栏）：会话列表按 DSH 工作区分组（可折叠/展开），每组提供“＋ 在此工作区新建对话”和“⋯ 重命名 / 删除”菜单；侧边栏顶部搜索行内是紧凑的“新建对话”和“新建工作区”图标按钮（新建工作区按主机目录绝对路径登记）。全部走 DSH `workspaceController`，变更经工作区/会话投影控制流实时同步到两端；只读账户只能查看。
- 文件引用（移动端）：助手回复及预览中的 Markdown 文件引用（相对路径、工作区内绝对路径、`file://`、`<带空格路径>`、`%20` 编码、`#L12` / `#L12-L20` 或 `:12` 行号）会渲染为可点击超链接；点击后打开与附件一致的预览弹层（文本/代码、Markdown、HTML、图片/GIF、视频、PDF、Office，含行号定位与下载）。引用解析通过 `GET /m/api/sessions/:id/reference`、`reference-file`、`reference-office` 完成，仅允许当前会话工作区内的真实文件，超出工作区、目录、缺失或过大的引用会被拒绝。
- 文档预览（移动端）：Word（doc/docx）、Excel（xls/xlsx）、PowerPoint（ppt/pptx）和 PDF 由 Host `officeKit` 按页渲染为 PNG，通过 `GET /m/api/sessions/:id/document-page`（附件）与 `reference-document-page`（工作区引用）逐页懒加载，不依赖移动浏览器内嵌 PDF 查看器；Excel 先转换为 PDF 再逐页栅格化，页数、页面尺寸和表格工作表名称随响应头返回。预览层显示页码、加载占位与失败重试，滚动到可视区域附近才渲染后续页；点击右上角仍可下载原文件。若 Host 未提供图像渲染能力，PDF/Office 会回退到原有 iframe 预览。文本/源码与 Office 转换结果在加载时显示百分比进度条；响应大小未知或 Office 转换阶段显示不定进度条；不显示容易出错的已读取/总大小数值。HTML/PDF iframe 在打开前显示不定进度遮罩，读取完成后自动消失。关闭预览会中止正在进行的读取并释放已生成的页面图片。
- 压缩包预览（移动端）：附件和工作区引用中的 ZIP（store/deflate）、TAR、TAR.GZ/TGZ 与单文件 GZ 通过 `GET /m/api/sessions/:id/archive`、`archive-entry`、`archive-page` 解析和按需解压（统一接受附件参数或 `path` 工作区引用）。列表显示格式、条目数、解压后大小、每个条目的路径/大小/时间以及目录、加密和不支持的压缩方式标记；点击文本、Markdown、HTML、图片/GIF、视频、PDF、Office 条目可在同一弹层内继续预览（PDF/Office 同样按页渲染），顶部「返回」回到压缩包列表，也可单独下载条目或原压缩包。所有解压仅在内存中完成，不把压缩包内路径写入磁盘；限制源文件 50 MB、最多列出 2000 个条目、单条目 50 MB，拒绝路径穿越、加密条目和异常压缩包。7Z/RAR/TAR.BZ2/TAR.XZ/TAR.ZST 会显示暂不支持并保留下载入口。
- GIF 与视频预览（移动端）：GIF 在图片附件、文件附件、工作区引用与压缩包条目中直接播放动画，全屏查看时显示 `GIF` 标记；打开大尺寸 GIF 时会先读取完整文件并显示加载进度、百分比与解码阶段，完成后从内存 Blob 播放，关闭或切换时中止读取并释放内存；MP4/M4V、WebM、MOV、OGV/OGG、3GP 等浏览器可播放的视频在附件、工作区引用和压缩包条目中打开 HTML5 视频预览，支持播放、暂停、拖动进度、全屏与下载，浏览器无法解码的编码会提示改用下载。附件、工作区引用与压缩包条目的媒体响应均支持 HTTP `Range`（`206 Partial Content` / `416 Range Not Satisfiable`），以便移动浏览器按需加载和拖动进度。
- 改动差异（移动端）：每个结束的轮次按 DSH `workspace/changes` 事件展示「已编辑 N 个文件」汇总卡（总计与逐文件 +新增/-删除，默认显示 4 个文件并可展开全部，单文件直接显示「已编辑 文件名」）；点击卡片或文件行打开全屏 unified diff，显示 hunk 头、旧/新行号与增删配色，支持新建/删除/未变化/二进制/过大/粗粒度差异提示、5000 行渲染上限与上一个/下一个文件切换。汇总和差异通过 `GET /m/api/sessions/:id/changes-summary`、`changes-diff` 代理 Host 的 `workspaceChanges` 服务，与 DSH 桌面端使用同一份改动数据。
- 权限请求与审批同步（移动端）：只要任意 Remote 页面在线就保持 Gateway `$events` 审批桥，转发 `approval/request`（工具越权/沙箱升级）与 `user-questions/request`；桥接重连时会撤销旧卡片，再由 Host 重发仍处于挂起状态的请求，避免漏掉或残留审批。请求会广播给所有已登录 Remote 用户并显示在“等待审批/批准”卡片中，只读账户只可查看、按钮禁用，操作员可选择允许一次/拒绝/交给桌面；侧边栏会话条目会显示「待审批」或「待回答」标记。
- 对话报错同步（移动端）：轮次以失败结束时，远程端会像 DSH 桌面端一样在对话中显示错误行（由 `turn/end` 的 `reason` 派生）：一般失败显示「本轮运行失败」以及错误消息和错误码，`AUTH`、配额、未登录等错误码使用与桌面端一致的中文说明；登录退出或进程中断显示「任务已停止」及对应说明。工具执行失败继续显示「失败 / 错误输出」。Host 还会把没有轮次位置的实时失败（`api-session/error`）经 `/m/api/events` 的 `session-error` 事件广播给正在查看该会话的 Remote 页面，在输入框状态行短暂提示。完成、达到输出上限与用户主动取消的轮次不产生错误行。

## 预览

![设置卡片 - 访问入口](docs/preview-settings.png)

![设置卡片 - 设备授权](docs/preview-devices.png)

![配置指引 - 顶部](docs/preview-guide.png)

![配置指引 - Cloudflare Tunnel 章节](docs/preview-guide-tunnel.png)

远程端（手机浏览器）各页面示例图见 [preview/remote/README.md](preview/remote/README.md)，全部使用演示数据，由项目自带页面直接生成。

## 安装

包名：`dshlink`（发布到 npm 后可直接按包名安装）。

1. 获取源码目录，或从 npm / DSH 插件管理器安装 `dshlink`。
2. 在 DSH Desktop 中选择 **Plugins → Add plugin**，选择本地源码目录（包含 `package.json`、`cordis.patch.yml`）。
3. 打开 **DshLink** 的详情页，确认已启用。
4. 在详情页下方的 **远程访问设置** 开始配置；左侧 **DshLink** 也可进入同一面板。

为兼容已有安装，内部数据目录、配置文件、环境变量和本地根 CA 主题仍沿用 `lan-remote` / `DSH LAN Remote` 名称。

首次启动且没有用户时会创建 `admin` 用户，初始密码写入 `$DSH_HOME/lan-remote/bootstrap.txt`。首次登录后请修改密码并删除该文件。

## 配置与部署

完整教程（含 Cloudflare 域名、Tunnel 打洞、mTLS、WAF、Header Transform、源站证书、排障）见：

- [docs/GUIDE.md](docs/GUIDE.md)
- 插件运行后设置卡片右上角的 **配置指引 ↗**（`/m/guide`）

最简公网结构：

| 主机（示例） | 用途 |
|---|---|
| `dsh.example.com` | 蜜罐入口（无需证书） |
| `auth.example.com` | 设备授权页（无需证书） |
| `login.example.com` | 真实登录入口（mTLS 或设备密钥） |

核心配置路径为 `$DSH_HOME/lan-remote.json`。Cloudflare 部分的关键约束：

- 仅真实入口启用 mTLS host，蜜罐和授权主机不启用。
- 真实入口的 WAF 只拦截“已出示但验证失败”的证书，**必须允许无证书请求**，否则设备密钥模式无法到达插件。
- Remove/Set `Client-Cert` 两条 Transform Rule 必须按顺序配置。
- Tunnel 回源使用 `https://host:port`、`originServerName` 和 `caPool`，不要跳过源站证书验证。
- `deviceAccess` 的 Zone ID、Token 文件路径和 `cloudflareTunnel` 等字段需编辑配置文件后重载插件；已启用 `deviceAccess` 时，真实登录页 / 设备授权页 / 蜜罐登录页域名及蜜罐开关可在设置卡片中修改。

## 设备授权

- **客户端证书（mTLS）**：Safari、桌面浏览器等；授权页下载 `.p12`，安装后由 Cloudflare 验证。服务器只存证书元数据，不存私钥。
- **设备密钥（WebCrypto）**：iOS Chrome 等不能使用系统证书库的浏览器；浏览器生成 ECDSA P-256 密钥，私钥以不可导出 `CryptoKey` 保存在真实入口域名的 IndexedDB，登录时进行一次性挑战签名。
- 登录页在浏览器保存了设备密钥时显示“授权方式”，可切换设备密钥 / 客户端证书。
- 每次授权窗口只登记一台设备，授权码一次性使用；清除站点数据、换浏览器或换设备需要重新授权。

## 工作区隔离（可选）

默认的 `shared` 模式仍是单 DSH Host。要让“用户只能操作被分配的工作区”，需要改用 **gateway + 每用户 runtime** 部署：gateway 负责登录、分配和反向代理，每个用户的 DSH 运行在独立容器/账户中，只挂载分配给自己的目录。配置、管理 API、容器示例和验收项见 [docs/ISOLATION.md](docs/ISOLATION.md)。

- 网关配置 `isolation.mode: "gateway"`，runtime 配置 `isolation.mode: "runtime"`。也可以在设置卡片“远程用户”页底部“工作区隔离”面板中切换 `shared` / `gateway`，保存后需要重启 DSH 生效。
- “工作区隔离”板块标记为实验性功能；需先打开“允许修改实验性设置”开关才能修改隔离模式、工作区、沙箱、分配和 runtime 设置，关闭时只读查看。
- 工作区分配变更后必须重建 runtime，并用 `PUT /m/admin/api/isolation/runtimes/:userId` 重新注册；在此之前 gateway 返回 409。
- 账号支持“全局（管理员）”、操作员、只读三种角色；创建和编辑账号时可多选工作区、在分配时新建工作区，并为每个工作区单独设置可读写/只读权限，同时设置每日 Token 限额（单位 100M tokens）和模型权限。设置页“远程用户”中可直接管理。
- 工作区支持沙箱设置（启用、整个工作区只读、网络策略 `disabled`/`model-only`/`unrestricted`）。`GET /m/admin/api/isolation/runtime-spec/:userId` 为部署器输出每个工作区的容器路径、`ro`/`rw` 挂载和网络策略。
- 每日 Token 限额按自然日统计会话用量，在每轮提示开始前检查；模型权限过滤模型目录并阻止越权切换模型。它们依赖隔离模式下发策略头；严格防篡改需要把模型凭证放到 runtime 外的预算代理。
- 仅用 DSH 的 `workspace-write` 沙箱不能阻止 agent 读取其他工作区或访问网络，容器挂载和网络隔离才是边界。

## 设置卡片

- 顶部状态条：真实入口、TLS、设备授权、在线会话、审批桥、Tunnel 状态。
- **访问入口**：依次为「局域网访问」卡片、「公网访问」卡片和蜜罐卡片（原“蜜罐”标签已移除）。
  - **局域网访问**：局域网访问开关（`lanAccess`；关闭后局域网设备请求返回 403，公网入口不受影响）；局域网入口地址与复制；允许访问的来源 IP / 网段（`allowCidrs`）列表；监听端口设置（`port`，应用后立即重新绑定监听，若启用 Tunnel 需同步更新 cloudflared 的 service 端口）；防火墙检测与配置（检测监听状态、系统防火墙与入站规则，一键添加/移除 `DshLink LAN <端口>` 放行规则，Windows/Linux 可能需要管理员权限）。
  - **公网访问**：公网访问开关（关闭时停止插件托管的 cloudflared，保留公网配置）；已合并原访问入口与证书设置：编辑 `publicUrl`、公网登录域名（真实登录页 / 设备授权页 / 蜜罐登录页域名，需已启用 `deviceAccess`，自动加入 Host 白名单并写入证书 SAN；原「额外 Host / 域名 / IP」列表已从卡片移除，仍可通过配置文件 `extraHosts` 设置）、保存/保存并生成证书/恢复已保存，以及当前证书查看与编辑；开启公网访问后，公网配置引导（步骤与指引链接）嵌入在此卡片内。
  - **蜜罐卡片**（位于“公网访问”卡片下方，开启公网访问后显示）：蜜罐开关、反制方式（反制提示词 / 限流 IP / 屏蔽访问 IP / 无）及各自的设置（统计窗口、激活次数、反制提示词与发送后行为（仅提示词 / 限流 IP / 屏蔽 IP 及对应设置）；统计窗口、访问失败次数、kbps 速率限制与限制时长；屏蔽统计窗口、访问失败次数与限制时长）、黑名单（当前受限 IP 列表，可手动解除）、未授权访问事件摘要（原文隔离保存在独立载荷文件，按需单条查看）。
- **公网配置引导**（嵌在“公网访问”卡片内，开启公网访问后显示）：按步骤检查域名与外部访问地址、Cloudflare DNS 与 Tunnel、覆盖公网主机的源站证书、可选的设备授权与 WAF/mTLS，并提供对应章节的指引链接和 Cloudflare 控制台入口。标题行的 **让 DS 指导配置** 按钮通过 DSH 客户端 `uiWorkspace.startSession(undefined, { prompt, whenDraftExists: 'append' })` 在当前工作区打开（或复用空白）对话并自动填入一份 13 步向导提示词（不会自动发送，进入对话后按 Enter 发送）。提示词要求 DS 第一条动作就调用 `todo_write` 建立待办清单，然后一次只推进一步，覆盖域名购买、Cloudflare 托管与 DNS、Tunnel、源站证书、WAF/mTLS、Header Transform、API Token 与设备授权，并附上点击按钮时读取的当前配置状态；`uiWorkspace` 不可用时按钮会把提示词复制到剪贴板。
- **证书**：只保留一张当前源站证书。编辑窗口可修改名称、以列表逐条添加/删除 SAN 域名/IP、设置有效期；修改 SAN 或有效期会重新签发并立即替换到 HTTPS 监听。SAN 展示同样使用逐条列表，不再用逗号拼接；“访问入口”的“保存并生成证书”会重新签发同一张证书，不会新增条目。
- **设备授权**：启动 5 分钟授权窗口，展示二维码和授权码，查看/撤销设备。
- **蜜罐**：可自行开启或关闭蜜罐；开启时未授权访问看到诱饵登录页并记录事件摘要，关闭时直接返回 403。反制方式四选一：反制提示词（默认，统计窗口默认 24 小时、激活次数默认 10，提示词为空时仅普通失败；发送后行为默认“无（仅返回提示词）”，可选限流 IP 或屏蔽 IP，选中后按对应模块的完整设置（统计窗口、访问失败次数、kbps / 限制时长与限制时长）在提示词发送后生效，未发送提示词前不会限流或屏蔽）、限流 IP（默认每 1 小时内未授权登录失败超过 5 次后，将该 IP 的蜜罐响应流量限制为 64 kbps，持续 1 小时；限速期间仍继续记录尝试）、屏蔽访问 IP（默认每 1 小时内未授权登录失败达到 5 次后，将该 IP 屏蔽 3600 秒，期间该 IP 访问蜜罐入口及登录接口直接返回 HTTP 403；未达到触发次数前仍按普通失败处理）、无（只记录并返回通用登录失败）。限流/屏蔽的“限制时长”填写 9999 时为永久限制；黑名单持久化在 `$DSH_HOME/lan-remote/honeypot-blacklist.json`，插件重载后保留，可在设置卡片中手动解除。设置保存在 `deviceAccess` 的 `honeypotCountermeasure`、`honeypotPrompt`、`honeypotPromptAttempts`、`honeypotPromptWindowHours`、`honeypotPromptAfter`（`none` / `rateLimit` / `block`）、`honeypotRateLimit`、`honeypotBlock`（`maxAttempts`、`windowHours`、`durationSeconds`）字段；保存后立即生效并重置失败计数，已生效的限流/屏蔽记录会保留。事件日志不保存用户名、密码、UA 等原文；原文写入 `$DSH_HOME/lan-remote/honeypot-payloads.jsonl`（base64 编码），只有点击“查看原始载荷”才通过单条接口取回。
- **远程用户**：添加、停用、删除用户和角色管理。角色支持“全局（管理员）”、操作员、只读；创建/编辑账号时可多选工作区、在分配时新建工作区，并设置每日 Token 限额（单位 100M）和模型权限。设置页还可查看今日用量；管理员角色可用远程登录 cookie 访问管理接口。
- **外观**：可设置 DS 回复显示名称（配置字段 `assistantName`，默认 `DeepSeek`，最多 24 个字符，支持 Emoji；保存后实时同步到远程端对话页的助手回复名称、加载提示和输入框提示，输入框按 Enter 保存、Esc 取消未保存修改），并提供头像预设 A–J（A–G 为静态图片，H–J 为动态 GIF，默认使用 H）、自定义静态图片/GIF 上传和对话页头像大小。动态头像在头像选取区带「动态」角标；切换到动态头像后，远程端欢迎页的大号软件 LOGO、登录页和对话页助手头像都会播放 GIF 动画，已打开的远程端页面通过 `ui` 事件实时同步头像与尺寸，无需刷新。自定义 GIF 上传保留动画（不超过 2 MB），导入时会居中裁剪为 1:1 方形；静态图片仍居中裁剪为 256×256。点击欢迎页 LOGO 或对话页助手头像会左右摇动，并在支持 Vibration API 的手机浏览器上触发短震动；每次点击还会从该头像向上方随机角度抛出一个随机 Emoji，初速度在 0.7–1.4 倍范围内随机（同时影响射程与抛物线高度），沿抛物线运动，2 秒后消失。长按头像约 1 秒后会进入与普通点击不同的持续左右横移震动，松手即停止且不会额外触发普通点击；长按开始后约每 0.23 秒发射一个 Emoji，并随着按住时间加长逐步提高头像横移震动速度、发射力度与频率，同时减弱抛物线，最终变为向上随机方向发射且不坠落；长按触发前移动超过 12px 或开始滚动会取消长按。

## 开发与测试

```bash
npm test
```

测试使用临时数据和自签 TLS fixture，不依赖本机证书；`test/avatar.mjs` 覆盖动态 GIF 预设、自定义 GIF 上传与静态/动态头像切换。浏览器 UI 检查需要先启动开发桩，再运行检查脚本：

```bash
node test/dev-server.mjs
node test/ui-check.mjs
node test/icon-check.mjs
```

## 已知边界

- 远程用户发出的 prompt 在 DSH 会话日志中仍记为 owner 来源；按用户区分依赖 `audit.log`。
- 审批只支持一次授权；“交给桌面”会把请求交回官方 Web 客户端。
- 移动端暂不支持附件上传、文件/终端面板。
- 移动端工作区管理只登记主机上已存在的文件夹（需填写绝对路径），不能选择或创建目录；工作区的归档/置顶/排序仍由桌面端管理。模型目录、工作区列表读取失败时会回退为提示信息。
- 普通 iOS Chrome 不能使用系统安装的 PKCS#12；请使用设备密钥或 Safari。
- 自动证书生成流程目前面向 Windows PowerShell；其他系统可使用 PEM 证书配置。
- 源站证书只保留一张：证书文件在 `$DSH_HOME/lan-remote/certificates/<id>.pfx|cer`，元数据在 `certificates.json`，并同步到 `tls.pfxFile` 与其同目录的 `server.cer`。升级时如果登记了多张旧证书，只保留当前使用的一张，其余文件与用户证书存储中的叶子证书会被清理。
- 局域网访问开关保存在 `lan-remote.json` 的 `lanAccess`（默认 `true`）；`false` 时边缘监听仍接受公网设备域名入口，但所有局域网 Host 请求直接返回 403，设置卡片经 DSH 自身 Web 服务访问因此不受影响。监听端口 `port` 可在设置卡片中修改并立即重新绑定，已启用 Cloudflare Tunnel 时需同步修改 cloudflared 配置中的 service 端口。
- 公网访问开关保存在 `lan-remote.json` 的 `publicAccess`。旧配置没有该字段时，按是否配置了 `publicUrl`、启用的 `deviceAccess` 或托管的 `cloudflareTunnel` 自动推断；关闭开关不会清空域名和 Cloudflare 配置，但会停止插件托管的 cloudflared 并拒绝通过设置 API 启动 Tunnel。由外部脚本手动运行的 cloudflared 不受插件控制，需要自行停止。
- 插件**不内置 cloudflared 安装包**。需要自行安装 cloudflared，并让 `cloudflareTunnel.binary`（默认 `$DSH_HOME/lan-remote/bin/cloudflared(.exe)`）指向实际可执行文件；“让 DS 指导配置”的提示词包含安装与校验步骤。
- 蜜罐事件日志只存字段长度、SHA-256 和特征标记，可用于识别重复尝试但不能还原原文；原文隔离在 `honeypot-payloads.jsonl`（base64 编码，仍等同于敏感数据），两者都只应在本机受信任环境查看。旧版 `honeypot.log`（含 `.1` 轮转文件）在首次加载时自动迁移并把原文转入隔离文件；历史 `audit.log` 中的旧用户名不会自动清除。

## 作者

Z2IRIM 与 DeepSeek

## 许可证

[MIT](LICENSE) © 2026 Z2IRIM and DeepSeek
