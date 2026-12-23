# Changelog

All notable changes to DshLink are documented in this file.

## [1.0.5] — 2026-12-23

### Added

- Remote GIF and video previews. GIFs animate in image/file attachments, workspace references and archive entries, with a `GIF` badge in the full-screen viewer. Large GIFs now show a loading progress bar with percentage (indeterminate when the size is unknown) and a decode stage before playback, stream through `fetch` into an in-memory Blob, and abort/revoke the Blob when the viewer closes or switches images. Browser-playable video files (MP4/M4V, WebM, MOV, OGV/OGG, 3GP) open in an HTML5 video preview with native controls in the same three places; unsupported codecs show a download fallback. The `file`, `reference-file` and `archive-entry` endpoints now support single-range HTTP `Range` requests (`206`/`416`) for on-demand streaming and seeking.

## [1.0.4] — 2026-12-22

### Added

- Remote conversations now show terminal turn failures as error rows, matching DSH Desktop's `turn-error` notice derived from `turn/end`: failed turns display `本轮运行失败` with the failure message and code (with desktop-matching text for `AUTH`, quota, sign-in-required, signed-out and interrupted cases), while sign-out and interrupted turns display `任务已停止`. Tool failures keep their existing `失败 / 错误输出` presentation; completed, max-tokens and user-cancelled turns add no row.
- The Host relays live `api-session/error` failures (which have no turn position) to connected Remote pages as a `session-error` SSE event; an open conversation shows the message briefly in the composer status line.
- Remote page icons (favicon, Apple touch icon and PWA manifest icon) now follow the configured avatar live. They are served by `/m/icon` (with `/favicon.ico` and `/apple-touch-icon.png` aliases), and GIF avatars are reduced server-side to a still PNG of their first frame while `/m/avatar` keeps serving the animation.
- Custom animated GIF avatars remain animated, but uploads are now center-cropped to a 1:1 square on import. All frames, delays, loop count, transparency, disposal methods and palettes are preserved; already-square GIFs are stored unchanged, and the derived page icon uses the cropped first frame.

### Fixed

- Fixed a DSH host crash when SSE responses ended while their keep-alive ping was still scheduled: `res.write()` after `res.end()` reports `ERR_STREAM_WRITE_AFTER_END` as an asynchronous `error` event on the (compression-wrapped) response rather than a throw, so the `try/catch` around the write did not catch it and the unhandled error killed the whole host process. Ping timers now stop on `finish`/`close`/`error`, writes are skipped once a response is no longer writable, every `/m` response carries an `error` listener, and teardown stops every SSE ping timer and closes all SSE responses (including per-session follow streams) before they can be written to again. Added `test/sse-teardown.mjs`.

## [1.0.3] — 2026-12-22

### Added

- One-click plugin updates on the About tab. Opening the tab automatically checks the DshLink GitHub repository (Releases, tags and the default branch `package.json`) for the newest stable version, shows the current/latest version and release notes, and offers **检查更新** plus **一键更新到 vX.Y.Z**. The Host downloads the matching archive, verifies its package identity/version and bundle files, then atomically replaces only the package's managed runtime files with in-memory rollback on failure. User data, configuration and certificates under `$DSH_HOME` are untouched; restart DSH after the update. New owner/admin endpoints: `GET /m/admin/api/update/check` and `POST /m/admin/api/update/apply`. Set `DSHLINK_GITHUB_TOKEN` to raise GitHub API rate limits for update checks.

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

[1.0.5]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.5
[1.0.4]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.4
[1.0.3]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.3
[1.0.2]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.2
[1.0.1]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.1
[1.0.0]: https://github.com/Z2IRIM/DshLink/releases/tag/v1.0.0
