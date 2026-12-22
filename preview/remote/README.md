# 远程端（Remote）示例图

这组截图用于展示 DshLink 的远程端界面，**全部由项目自带的页面直接渲染**：

- `web/index.html`：登录页、对话页、会话抽屉及各类面板
- `web/auth.html`：设备授权页
- `web/guide.html`：配置与部署指引

所有主机名、账号、会话、工作区、路径、授权码和证书信息均为演示数据，不对应任何真实部署。

## 文件清单

移动端示例图为 `390×844 @2x`（780×1688 PNG）；配置指引为 `1400×1100`（桌面端）。

| 文件 | 页面 / 状态 | 尺寸 | 说明 |
|---|---|---|---|
| `01-login.png` | 登录页 | 780×1688 | 演示账号 `demo`，入口 `login.example.com` |
| `02-device-auth.png` | 设备授权页 | 780×1688 | 演示设备「演示手机」与演示授权码 |
| `03-device-auth-success.png` | 设备授权成功 | 780×1932 | 证书下载、安装密码与安装说明（完整长图） |
| `04-chat.png` | 对话页 | 780×1688 | 消息、思考链 / 调用回执、改动卡片、模型胶囊与上下文环 |
| `05-chat-image-preview.png` | 图片预览 | 780×1688 | 对话内图片附件与全屏图片预览 |
| `06-sessions.png` | 会话列表 | 780×1688 | 工作区分组、会话、已归档与新建入口 |
| `07-new-chat.png` | 新对话欢迎页 | 780×1688 | 空会话状态与输入框 |
| `08-approval.png` | 审批请求 | 780×1688 | 「需要你的批准」卡片与三个操作按钮 |
| `09-question.png` | 提问请求 | 780×1688 | 「需要你回答」卡片、选项与补充输入框 |
| `10-model-sheet.png` | 模型与推理 | 780×1688 | 推理强度、智能体团队开关、模型列表 |
| `11-context-stats.png` | Token 与上下文 | 780×1688 | 运行状态、上下文占用与 Token 使用详情 |
| `12-account-sheet.png` | 连接与账户 | 780×1688 | 连接状态、当前入口、账号与权限 |
| `13-mode-menu.png` | 模式菜单 | 780×1688 | Goal 模式与 Plan 模式入口 |
| `14-file-preview.png` | 文件预览 | 780×1688 | Markdown 文件引用预览，支持源码切换与下载 |
| `15-changes-diff.png` | 改动差异 | 780×1688 | 全屏 unified diff 与文件切换 |
| `16-goal-inbox.png` | Goal 与消息队列 | 780×1688 | 进行中的 Goal、排队消息与输入区 |
| `17-guide.png` | 配置指引（顶部） | 1400×1100 | 总体架构、三主机说明与目录 |
| `18-guide-tunnel.png` | 配置指引（Tunnel） | 1400×1100 | Cloudflare Tunnel 安装、创建与 ingress 配置 |

## 预览

<img src="04-chat.png" width="260" alt="远程端对话页" /> <img src="10-model-sheet.png" width="260" alt="模型与推理面板" /> <img src="11-context-stats.png" width="260" alt="Token 与上下文面板" />

<img src="06-sessions.png" width="260" alt="会话列表" /> <img src="08-approval.png" width="260" alt="审批请求卡片" /> <img src="15-changes-diff.png" width="260" alt="改动差异" />

## 生成方式

截图由 `test/remote-preview-capture.mjs` 使用无头 Edge / Chrome 打开上述真实页面生成；`test/remote-preview-fixture.mjs` 提供本地演示数据和 HTTPS 入口。

```bash
node test/remote-preview-capture.mjs
# 或
npm run preview:remote
```

要求：

- 本机 443 端口可用（截图中的地址使用 `https://login.example.com` 与 `https://auth.example.com`，通过浏览器 host resolver 指向 `127.0.0.1`）
- 已安装 Microsoft Edge；其他位置可通过 `EDGE_PATH` 指定 Chromium 内核浏览器
- 不需要真实的 DSH 实例、用户、证书或网络连接

## 脱敏约定

- 主机名：`login.example.com`、`auth.example.com`、`dsh.example.com`
- 账号：`demo` / `demo-pass`（仅写入本地 fixture）
- 路径：`/workspace/dshlink`、`/workspace/docs`
- 授权码：`DEMO-7K2M-9QX4`；证书密码：`demo-install-pass`
- 会话、工作区、目标、排队消息、模型列表与修改统计均为合成演示数据
- 项目图标来自仓库内的 `docs/assets/logo.webp`
