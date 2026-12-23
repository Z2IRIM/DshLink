<p align="center">
  <img src="docs/assets/readme-hero-en.png" alt="DshLink — Put DSH in your pocket" width="820" />
</p>

# DshLink

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Release](https://img.shields.io/badge/release-v1.0.4-5b8cff.svg)](CHANGELOG.md)
[![Website](https://img.shields.io/badge/website-English%20%7C%20中文-9b7cff.svg)](https://z2irim.github.io/DshLink/)

English | [简体中文](README.md)

DshLink is a remote mobile-access plugin for DeepSeek Harness. It serves the complete mobile web client over TLS to phones and other browsers, with independent users, role-based permissions, live sessions, approval/question forwarding, and a **Cloudflare Tunnel + honeypot + 5-minute device authorization + mTLS / WebCrypto** security model.

- Project page (English): <https://z2irim.github.io/DshLink/>
- Project page (Chinese): <https://z2irim.github.io/DshLink/zh.html>
- Repository: <https://github.com/Z2IRIM/DshLink>
- Current version: v1.0.4 ([changelog](CHANGELOG.md))

## Highlights

- **LAN mode**: private IPv4 + TLS + user login. With public access off, nothing needs a domain, DNS record or Cloudflare account.
- **Public mode**: turn on public access and follow the guided setup for domains, Cloudflare DNS, Tunnel and certificates. The Tunnel is outbound-only — no public IP or port forwarding.
- **Device authorization**: client certificates (mTLS) for Safari and desktop browsers, or browser-generated WebCrypto device keys for iOS Chrome. Each authorization window lasts five minutes and every code is single-use.
- **Honeypot entry**: when enabled, unauthorized visitors only see an ordinary login page and attempts are recorded as field-level summaries. Countermeasures can be a configured prompt (after M failed logins within N hours, with an optional post-send rate limit or IP block using the same settings as those modules), IP rate limiting, IP blocking (after M failed logins within an N-hour window), or none. The raw payloads stay quarantined; the read-only `lan_remote_honeypot_logs` tool returns summaries only.
- **Mobile client**: sessions, workspaces, live replies, approvals and questions, file and Office previews, changes and diffs, model and reasoning-effort selection, agent-team toggle, goal/plan controls, and a floating-glass composer.
- **Document preview**: Word, Excel, PowerPoint and PDF files are rendered page-by-page to PNG by the Host `officeKit` and lazy-loaded in the mobile preview, so they work on browsers without an inline PDF viewer. Excel converts to PDF first; page count and page dimensions travel in response headers.
- **Archive preview**: ZIP (store/deflate), TAR, TAR.GZ/TGZ and single-file GZ attachments and workspace references are listed through `GET /m/api/sessions/:id/archive`, `archive-entry` and `archive-page`. Entries show path, size, time and directory/encrypted/unsupported flags; text, Markdown, HTML, image, PDF, Office and video entries open inside the same preview with a Return button, and each entry or the whole archive can be downloaded. Extraction stays in memory (no archive paths are written to disk), with a 50 MB source/entry limit, 2000-entry listing cap, and rejection of encrypted entries and malformed archives. 7Z/RAR/TAR.BZ2/TAR.XZ/TAR.ZST show an unsupported notice while keeping the download action.
- **GIF and video preview**: GIFs animate directly in image/file attachments, workspace references and archive entries, with a `GIF` badge in the full-screen viewer. Large GIFs show a loading progress bar with percentage and a decode stage, then play from an in-memory Blob; closing or switching aborts the read and releases the Blob. Browser-playable videos (MP4/M4V, WebM, MOV, OGV/OGG, 3GP) open in an HTML5 video preview with play/pause, seeking, fullscreen and download across attachments, workspace references and archive entries; unsupported codecs fall back to a download notice. Media responses support HTTP `Range` (`206 Partial Content` / `416 Range Not Satisfiable`) so mobile browsers can stream and seek on demand.
- **Desktop layout**: at viewport widths of 1000px and above the remote client pins the session list as a left sidebar and uses the remaining width for the app bar, thread and composer (content max-width 860px); narrower screens keep the centered single-column drawer layout.
- **Conversation errors**: when a turn ends with a failure, the remote thread shows the same error row as DSH Desktop (derived from the `turn/end` reason): a failed turn shows "本轮运行失败" with its message and code, with desktop-matching Chinese explanations for `AUTH`, quota and sign-in-required codes; a sign-out or interrupted turn shows "任务已停止" with the corresponding explanation. Tool failures keep showing "失败 / 错误输出". The Host also relays turn-less live failures (`api-session/error`) to Remote pages viewing that session as a `session-error` event on `/m/api/events`, briefly shown in the composer status line. Completed, max-tokens and user-cancelled turns add no error row.
- **Settings card**: manage users, devices, domains/certificates, Tunnel, honeypot logs, remote appearance and the project About tab from the DshLink plugin panel.
- **One-click updates**: opening the About tab checks the DshLink GitHub repository (Releases, tags and the default branch `package.json`) for the newest stable version, shows the current/latest version and release notes, and offers **Check for updates** and **Update to vX.Y.Z**. The downloaded archive is verified and its managed runtime files replace the installed ones with atomic per-file writes and rollback on failure; user data, configuration and certificates under `$DSH_HOME` are untouched. Restart DSH after updating.
- **Workspace isolation (optional)**: a `gateway` mode with a separate runtime per user, documented in [docs/ISOLATION.md](docs/ISOLATION.md).

Remote-client sample screenshots (demo data only, rendered from the bundled pages): [preview/remote/README.md](preview/remote/README.md).

## Installation

Package name: `dshlink`.

1. Get the source directory (or install `dshlink` from the DSH plugin manager once a package registry is configured).
2. In DSH Desktop open **Plugins → Add plugin** and choose the local source directory containing `package.json` and `cordis.patch.yml`.
3. Open the DshLink details page and confirm the plugin is enabled.
4. Use **Remote access settings** below the details page, or open **DshLink** from the left sidebar.

For backwards compatibility, internal data directories, config files, environment variables and the local root CA subject still use the `lan-remote` / `DSH LAN Remote` names.

On first start, when no user exists, an `admin` account is created and its initial password is written to `$DSH_HOME/lan-remote/bootstrap.txt`. Change the password and remove the file after the first login.

## Configuration and deployment

The full guide (Cloudflare domain, Tunnel, mTLS, WAF, header transforms, origin certificates, troubleshooting) is in [docs/GUIDE.md](docs/GUIDE.md), also reachable from the **Setup guide ↗** button in the settings card (`/m/guide`).

Minimal public topology:

| Host (example) | Purpose |
|---|---|
| `dsh.example.com` | Honeypot entry (no certificate required) |
| `auth.example.com` | Device authorization page (no certificate required) |
| `login.example.com` | Real login entry (mTLS or device key) |

The core config file is `$DSH_HOME/lan-remote.json`. Key Cloudflare constraints:

- Enable mTLS only on the real entry host, not on the honeypot or authorization hosts.
- The real-entry WAF rule must allow requests without a certificate so WebCrypto device-key mode can reach the plugin.
- Configure both Remove/Set `Client-Cert` transform rules in order.
- Tunnel origin must use `https://host:port`, `originServerName` and `caPool` — never skip origin certificate verification.
- Fields such as `deviceAccess` Zone ID, token path and `cloudflareTunnel` live in the config file and are applied after a plugin reload. Host names and the honeypot switch can be edited in the settings card.

The plugin does **not** bundle `cloudflared`. Install it separately and point `cloudflareTunnel.binary` (default `$DSH_HOME/lan-remote/bin/cloudflared(.exe)`) at the executable. The built-in agent-guided setup prompt includes installation and verification steps.

## Device authorization

- **Client certificate (mTLS)**: Safari, desktop browsers. The authorization page downloads a `.p12`; the server stores certificate metadata only, never the private key.
- **Device key (WebCrypto)**: iOS Chrome and browsers without a system certificate store. The browser generates an ECDSA P-256 key and stores the non-exportable `CryptoKey` in IndexedDB on the real entry host; login uses a one-time challenge signature.
- A five-minute window registers one device; the code is single-use. Clearing site data or changing browser/device requires a new authorization.

## Testing

The test suite uses temporary data and self-signed TLS fixtures, without touching machine certificates. Browser UI checks require the dev harness:

```bash
node test/run.mjs
node test/dev-server.mjs   # in one terminal
node test/ui-check.mjs     # in another terminal
node test/icon-check.mjs
```

## Known boundaries

- Remote-user prompts are still recorded with the owner source in DSH session logs; per-user attribution relies on `audit.log`.
- Approval actions support allow-once, deny and hand-back; there is no persistent allow rule.
- Attachments are one-way in the mobile client; file/terminal panels are not part of the remote UI.
- Workspace management registers existing host directories only; moving/creating workspace folders still happens on the desktop.
- Automatic certificate issuance currently targets Windows PowerShell; configure PEM certificates on other platforms.
- Source certificates are kept as one active certificate at a time.
- Raw honeypot payloads are quarantined in `honeypot-payloads.jsonl` (base64) and should only be viewed on a trusted local machine.

## Authors

Z2IRIM and DeepSeek

## License

[MIT](LICENSE) © 2026 Z2IRIM and DeepSeek
