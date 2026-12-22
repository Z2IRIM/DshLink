# Changelog

All notable changes to DshLink are documented in this file.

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

[1.0.0]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.0
