<p align="center">
  <img src="docs/assets/readme-hero-zh.png" alt="DshLink — 将 DSH 装进口袋" width="820" />
</p>

# DshLink

简体中文 | [English](README.en.md)

[![Release](https://img.shields.io/badge/release-v1.0.5-5b8cff.svg)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-dshlink.site-9b7cff.svg)](https://dshlink.site/)

> 把 DeepSeek Harness 装进口袋。
>
> DshLink 把桌面端的会话、文件、审批和运行状态带到手机、平板与浏览器，连接全程加密。

**官网**：<https://dshlink.site/> · **配置指引**：[docs/GUIDE.md](docs/GUIDE.md) · **更新日志**：[CHANGELOG.md](CHANGELOG.md)

## 亮点

- **完整移动端**：会话、实时回复、审批与提问、Goal / Plan、模型切换、改动差异，与 DSH Desktop 保持同步。
- **文件预览**：文本、Markdown、HTML、图片与 GIF（带加载进度）、视频、PDF、Office 和压缩包；附件、工作区引用和压缩包内条目都能打开。
- **安全访问**：TLS 传输、独立用户与角色、5 分钟设备授权（mTLS 或 WebCrypto），以及可配置的蜜罐入口。
- **两种网络模式**：局域网直接访问；公网通过 Cloudflare Tunnel 出站连接，无需公网 IP 或端口转发。
- **一站式管理**：一张设置卡片管理访问、证书、设备、用户和外观，支持二维码配对和一键更新。
- **多用户与隔离**：模型范围、每日 Token 限额、工作区权限，以及可选的 gateway + 每用户 runtime 隔离。

## 界面预览

| 对话 | 文件预览 | 改动差异 | 设备授权 |
| :---: | :---: | :---: | :---: |
| <img src="docs/assets/remote/chat.webp" width="180" alt="对话" /> | <img src="docs/assets/remote/file-preview.webp" width="180" alt="文件预览" /> | <img src="docs/assets/remote/changes-diff.webp" width="180" alt="改动差异" /> | <img src="docs/assets/remote/device-auth.webp" width="180" alt="设备授权" /> |

更多截图见 [远程端预览](preview/remote/README.md) 或 [官网](https://dshlink.site/)。

## 快速开始

DshLink 是标准的 DeepSeek Harness Profile 插件，纯 JavaScript，无需构建。包名：`dshlink`。

1. **添加插件** — 在 DSH Desktop 打开 **插件 → 添加插件**，选择本目录。CLI 或容器 Profile 可以直接安装：
   ```bash
   dsh plugin --profile web add github:Z2IRIM/DshLink
   ```
2. **配置访问** — 从左侧栏打开 **DshLink**。先使用局域网模式；需要外网时再开启公网访问，卡片会给出域名、证书与 Cloudflare Tunnel 的配置步骤。
3. **配对设备** — 创建远程用户，开启一次 5 分钟设备授权，扫描二维码后在 TLS 入口登录。只读账户可以同步查看，但不能修改任何内容。

首次启动会创建 `admin` 账户，初始密码保存在 `$DSH_HOME/lan-remote/bootstrap.txt`。登录后请修改密码并删除该文件。

<p align="center">
  <img src="docs/preview-settings.png" alt="DshLink 远程访问设置卡片" width="760" />
</p>

## 访问与安全

| 模式 | 说明 |
| --- | --- |
| **局域网** | 私有 IPv4 + TLS + 用户登录；不依赖域名、DNS 或 Cloudflare。 |
| **公网** | Cloudflare Tunnel 仅发起出站连接；默认关闭，开启后按内置指引配置。 |
| **设备授权** | 每个 5 分钟窗口只登记一台设备，授权码一次性使用；支持客户端证书（mTLS）或浏览器生成的 WebCrypto 密钥。 |
| **蜜罐入口** | 未授权访问只看到普通登录页；可配置反制提示词、限流 IP、屏蔽 IP 或无。原始载荷与模型隔离。 |

需要“用户只能访问被分配的工作区”时，可启用实验性的 [工作区隔离](docs/ISOLATION.md)（gateway + 每用户 runtime）。

## 文档

- [配置与部署指引](docs/GUIDE.md) — Cloudflare 域名、Tunnel、mTLS、WAF、Header Transform、证书与排障
- [工作区隔离](docs/ISOLATION.md) — gateway / runtime 部署、权限与验收项
- [更新日志](CHANGELOG.md)
- [远程端截图](preview/remote/README.md)
- [官网](https://dshlink.site/)

## 开发与测试

```bash
npm test
```

浏览器 UI 检查需要先启动开发桩，再运行检查脚本：

```bash
node test/dev-server.mjs
node test/ui-check.mjs
node test/icon-check.mjs
```

测试使用临时数据和自签 TLS fixture，不依赖本机证书。

## 已知边界

- 远程用户发送的 prompt 在 DSH 会话日志中仍记为 owner 来源；按用户区分依赖 `audit.log`。
- 移动端不提供文件 / 终端面板；工作区管理只登记主机上已有的目录。
- 审批只支持“允许一次 / 拒绝 / 交给桌面”，没有持久化白名单。
- 自动签发证书目前面向 Windows PowerShell；其他系统可使用 PEM 证书。
- 插件不内置 `cloudflared`，需要自行安装并在配置中指定可执行文件。
- 蜜罐原始载荷保存在本机隔离文件中，属于敏感数据，只应在受信任的本机查看。

## 作者与许可

Z2IRIM 与 DeepSeek · [MIT](LICENSE) © 2026
