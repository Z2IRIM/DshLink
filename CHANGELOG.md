# Changelog

All notable changes to DshLink are documented in this file.

## [1.0.2] — 2026-12-22

### Added

- Mobile archive previews for ZIP (store/deflate), TAR, TAR.GZ/TGZ and single-file GZ. `archive`, `archive-entry` and `archive-page` endpoints list entries from attachments or workspace references, extract one entry in memory on demand, and render nested Office/PDF entries through `officeKit`. The client shows entry metadata and opens text/Markdown/HTML/image/PDF/Office entries with a Return button plus per-entry and whole-archive downloads; unsupported or encrypted entries stay download-only with a clear notice.

## [1.0.1] — 2026-12-22

### Added

- Mobile document previews for Word (`doc`/`docx`), Excel (`xls`/`xlsx`), PowerPoint (`ppt`/`pptx`) and PDF. The Host `officeKit` renders one page at a time to PNG through `document-page` / `reference-document-page`, and the remote client lazily loads pages as they scroll into view. Excel workbooks convert to PDF before rasterizing; page counts and dimensions arrive as response headers. Hosts without image rendering fall back to the existing iframe preview.
- Honeypot "block IP" countermeasure now takes a trigger count: `honeypotBlock.maxAttempts` (default 5) failed logins within `honeypotBlock.windowHours` (default 1) before the IP is blocked for `durationSeconds`. The settings card exposes both fields; configurations saved before this change fall back to the defaults.
- Honeypot "counter prompt" now has an explicit `honeypotPromptWindowHours` window (default 24 hours) next to `honeypotPromptAttempts`, plus a post-send behavior `honeypotPromptAfter` (`none` / `rateLimit` / `block`, default `none`). When rate-limit or block is selected, the prompt settings card shows the same settings as that module and applies the restriction once the prompt has been sent.
- The remote client has a desktop layout: at 1000px and wider the session list stays pinned as a left sidebar, the app bar, thread and composer fill the remaining width with an 860px content cap, the drawer scrim, close button and hamburger button are hidden, and sheets center over the main column. Mobile and tablet widths keep the centered single-column drawer layout.

## [1.0.0] — 2026-12-22

First public release. DshLink is released under the MIT License by Z2IRIM and DeepSeek.

### Added

- **Mobile web client** for DeepSeek Harness: sessions, workspaces, live replies, message edits and withdrawals, goal/plan controls, file and Office previews, and a touch-friendly composer.
- **TLS edge for LAN access** with independent DshLink users and admin / operator / read-only roles.
- **Approval and question forwarding**: tool approvals and open questions are synchronized to connected remote clients, with allow-once, deny and hand-back-to-desktop actions.
- **Public access mode** built around Cloudflare Tunnel supervision, origin TLS verification, and guided DNS / Tunnel / certificate / WAF setup.
- **Dual-mode device authorization** with five-minute windows and single-use codes: mTLS client certificates for Safari and desktop browsers, WebCrypto device keys for iOS Chrome.
- **Optional honeypot entry** with quarantined payloads, field-summary logs, and configurable prompt, rate-limit, IP-block or observe-only countermeasures.
- **Settings card** in the DSH plugin page for access, certificates, devices, remote users, appearance and an About tab with the project introduction and logo.
- **Workspace isolation** option (gateway with per-user runtimes) documented in `docs/ISOLATION.md`.
- **Bilingual project landing page** (English and Chinese) served from `docs/` with GitHub Pages.

### Security

- Session cookies are HttpOnly and SameSite=Strict on the real entry; HTTPS adds Secure.
- Honeypot payloads are isolated from the model; the read-only tool returns only bounded summaries.
- Device authorization windows are limited to one device and one code per five-minute window.

### Documentation

- Chinese README, Cloudflare / Tunnel / WAF guide, workspace isolation guide, and a bilingual static landing page in `docs/`.

[1.0.2]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.2
[1.0.1]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.1
[1.0.0]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.0
