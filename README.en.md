<p align="center">
  <img src="docs/assets/readme-hero-en.png" alt="DshLink — Put DSH in your pocket" width="820" />
</p>

# DshLink

English | [简体中文](README.md)

[![Release](https://img.shields.io/badge/release-v1.0.5-5b8cff.svg)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-dshlink.site-9b7cff.svg)](https://dshlink.site/en)

> Put DeepSeek Harness in your pocket.
>
> DshLink brings sessions, files, approvals and live status from DSH Desktop to your phone, tablet or browser over an encrypted connection.

**Website**: <https://dshlink.site/en> · **Setup guide**: [docs/GUIDE.md](docs/GUIDE.md) · **Changelog**: [CHANGELOG.md](CHANGELOG.md)

## Highlights

- **Complete mobile client**: sessions, live replies, approvals and questions, Goal / Plan, model selection and change diffs stay in sync with DSH Desktop.
- **File previews**: text, Markdown, HTML, images and GIFs (with loading progress), video, PDF, Office files and archives — from attachments, workspace links or inside archives.
- **Secure access**: TLS transport, independent users and roles, five-minute device authorization with mTLS or WebCrypto, and an optional honeypot entry.
- **Two network modes**: direct LAN access, or public access through an outbound Cloudflare Tunnel — no public IP or port forwarding required.
- **One settings card**: manage access, certificates, devices, users and appearance in one place, with QR pairing and one-click updates.
- **Multi-user and isolation**: model scopes, daily token limits, workspace permissions, and optional gateway + per-user runtime isolation.

## Preview

| Chat | File preview | Change diff | Device authorization |
| :---: | :---: | :---: | :---: |
| <img src="docs/assets/remote/chat.webp" width="180" alt="Chat" /> | <img src="docs/assets/remote/file-preview.webp" width="180" alt="File preview" /> | <img src="docs/assets/remote/changes-diff.webp" width="180" alt="Change diff" /> | <img src="docs/assets/remote/device-auth.webp" width="180" alt="Device authorization" /> |

More screenshots: [remote client preview](preview/remote/README.md) or [the website](https://dshlink.site/en).

## Quick start

DshLink is a standard DeepSeek Harness profile plugin, written in plain JavaScript with no build step. Package name: `dshlink`.

1. **Add the plugin** — in DSH Desktop, open **Plugins → Add plugin** and select this directory. For a CLI or container profile:
   ```bash
   dsh plugin --profile web add github:Z2IRIM/DshLink
   ```
2. **Configure access** — open **DshLink** from the sidebar. Start with LAN mode; enable public access when you need it, and the settings card will walk through domains, certificates and Cloudflare Tunnel.
3. **Pair your phone** — create a remote user, start a five-minute device authorization, scan the QR code and sign in at the TLS entry. Read-only accounts can follow along without changing anything.

On first start, DshLink creates an `admin` account and writes its initial password to `$DSH_HOME/lan-remote/bootstrap.txt`. Change the password and remove the file after signing in.

<p align="center">
  <img src="docs/preview-settings.png" alt="DshLink remote access settings card" width="760" />
</p>

## Access and security

| Mode | Details |
| --- | --- |
| **LAN** | Private IPv4 + TLS + user login; no domain, DNS or Cloudflare account required. |
| **Public** | Outbound-only Cloudflare Tunnel; disabled by default and configured through the built-in guide. |
| **Device authorization** | One device per five-minute window, single-use code; client certificates (mTLS) or browser-generated WebCrypto keys. |
| **Honeypot** | Unauthorized visitors only see a normal login page; choose a counter prompt, IP rate limiting, IP blocking or none. Raw payloads stay isolated from the model. |

For per-user workspace boundaries, enable the experimental [workspace isolation](docs/ISOLATION.md) mode (gateway + per-user runtime).

## Documentation

- [Setup and deployment guide](docs/GUIDE.md) — Cloudflare DNS, Tunnel, mTLS, WAF, header transforms, certificates and troubleshooting
- [Workspace isolation](docs/ISOLATION.md) — gateway / runtime deployment, permissions and acceptance checks
- [Changelog](CHANGELOG.md)
- [Remote client previews](preview/remote/README.md)
- [Website](https://dshlink.site/en)

## Development and testing

```bash
npm test
```

Browser UI checks require the dev harness in one terminal and the check script in another:

```bash
node test/dev-server.mjs
node test/ui-check.mjs
node test/icon-check.mjs
```

Tests use temporary data and self-signed TLS fixtures without touching machine certificates.

## Known boundaries

- Remote-user prompts are still recorded with the owner source in DSH session logs; per-user attribution relies on `audit.log`.
- The mobile client does not include file or terminal panels; workspace management registers existing host directories only.
- Approvals support allow-once, deny and hand-back, with no persistent allow rule.
- Automatic certificate issuance currently targets Windows PowerShell; other platforms can use PEM certificates.
- `cloudflared` is not bundled; install it separately and point the configuration at the executable.
- Raw honeypot payloads live in a local quarantined file and are sensitive — view them only on a trusted machine.

## Authors and license

Z2IRIM and DeepSeek · [MIT](LICENSE) © 2026
