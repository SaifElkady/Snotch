# Snotch Electron → Tauri 2 Migration Plan

Date: 2026-12-22
Owner: Saif Elkady
Scope: Execute phases 1–11 from the migration brief while preserving the Electron app until parity is verified and removal is explicitly approved.

## Constraints and Decisions

- Keep identifier `com.saif.snotch`, product name `Snotch`, first Tauri release version `2.0.0`.
- Work on local phase branches (`phase/NN-*`), small commits, merge locally to `main` after each phase passes checks. Never push, tag, or publish.
- Keep a single shared renderer in `src/`; Electron stays runnable through `src/js/bridge.js` fallback until removal is approved.
- No PowerShell, `Add-Type`, or `keybd_event` in Tauri code. Native Windows APIs only.
- Preserve localStorage keys. Additive keys: `display`, `pixelShift`, `idleHide`, `idleAfter`, `radioStation`.
- Location lookup is button-only (privacy match with README).
- Recording: native Rust `Windows.Graphics.Capture` via `windows-capture` (Media Foundation MP4, system audio loopback when available), saved under `Videos\Snotch`.
- Quran radio: verified MP3Quran radio streams on `https://backup.qurango.net`, configured in `src/js/radio-config.js`; CSP `media-src` limited to that origin.
- Signing: prepare SignPath Foundation pipeline/docs plus trusted-certificate alternative; unsigned builds remain functional. SmartScreen reputation caveat documented.

## Task 1: Phase 1 ? — Tauri foundation and native bridge

Files:

- Move `index.html`, `styles.css`, `js/`, `fonts/`, `assets/` to `src/`; vendor Font Awesome CSS + woff2 under `src/vendor/fontawesome/`.
- Add `src/js/bridge.js`: detects Tauri (`window.__TAURI__`), wraps typed `invoke()` + `event.listen`; Electron fallback proxies `window.api`.
- Update `main.js`, `preload.js`, `package.json` to serve `src/` so Electron remains runnable.
- Scaffold `src-tauri/` (`Cargo.toml`, `build.rs`, `tauri.conf.json`, `capabilities/default.json`, icons, `src/main.rs`, `src/lib.rs`).
- Rust modules:
  - `window.rs`: positioning/envelope on selected monitor, displays list, monitor change polling, click-through, cursor polling (hover + activity), DPI-aware coordinates.
  - `media.rs`: GSMTC session polling, album art, foreground/desktop/fullscreen detection, timing matching `media.ps1`.
  - `input.rs`: `SendInput` media/volume keys; master volume via Core Audio COM; keep-awake via `SetThreadExecutionState`.
  - `stats.rs`: `sysinfo` CPU/RAM/network/processes + disk + battery (explicit `null` when absent); only active while `stats_sub(true)`.
  - `clipboard.rs`: plugin text read/write + native sensitive-format checks, password-manager foreground filter, Luhn/private-key/entropy filters.
  - `location.rs`: async HTTP lookup (ipwho.is → ipapi.co).
  - `tools.rs`: screenshot URI, lock, calc, taskmgr, URL open, notification.
  - `tray.rs`: localized tray menu + autostart toggle.
  - Commands equivalent to all 24 bridge methods + `reposition`/monitor picking events; single instance plugin.
- Official plugins: clipboard-manager, autostart, updater, notification (+ single-instance for parity).

Tests:

- `npm run lint`, `npm run format:check`.
- `cargo check`, `cargo test` (native unit tests for clipboard filter, Luhn, coordinate math).
- Manual smoke run of Tauri dev/release app.

## Task 2: Phase 2 ? — Renderer defect fixes

- Guard `S()` with try/catch.
- `ptoday()` fallback `METHODS[PR.method] ?? METHODS.egypt` (and method name/validation).
- Prune `notified` keys for previous days in `tick()`.
- Collision-free `bar()` key (`JSON.stringify`).
- Backend emits `battery: null` explicitly; UI returns no battery for `null` (keep legacy fallback only for `undefined`).
- Scope `.auto` theme selector vs `.frow .auto` control class.
- Verify/balance `@keyframes spin`.
- Add JS unit checks for these fixes (Node script).

## Task 3: Phase 3 ? — Native screen recorder

- Evaluate options in `docs/TAURI_MIGRATION.md` (WebView getDisplayMedia vs Windows.Graphics.Capture vs FFmpeg; choose windows-capture).
- `recorder.rs`: monitor capture, cursor, MP4/H.264, system loopback audio fallback to video-only, `Videos\Snotch\Snotch-YYYYMMDD-HHMMSS.mp4`, state events (`recording` with elapsed ms, `stopped`, `error`).
- Stop on app exit/window close; frontend collapses island and waits for animation (≥450 ms) before start.
- Tools UI: Recording/Stopped/Error states + elapsed timer + stop action.

Tests:

- Rust unit test for filename/path generation.
- Cargo tests; optional short real recording smoke test; manual UI check.

## Task 4: Phase 4 ? — Performance and packaging

- `mediaFrame()` only runs when home tab, Playing, notch open.
- Histories capped at 24 points; `shrink()` 112 px; `artGradient` 16 px.
- Subset Font Awesome CSS + woff2 to used icons; delete unused vendored faces.
- Single NSIS target; updater artifacts enabled later in Phase 5.
- Measure idle RAM/CPU Electron vs Tauri and installer size; record before/after table.

Tests:

- Source checks for limits; icon-class coverage test; build installer; measurements.

## Task 5: Phase 5 ? — GitHub Releases updater

- Generate updater keypair with `tauri signer generate`; commit only public key/config; store private key outside repo.
- Register `tauri-plugin-updater`, endpoint `https://github.com/SaifElkady/Snotch/releases/latest/download/latest.json`.
- Commands `update_check`, `update_install` (emits progress), `restart_app`; Settings UI states: Up to date / Available / Downloading (%) / Ready to restart / Error + Retry.
- Update/release docs for secrets.

Tests:

- Unit test state serialization; UI states via static mock; `cargo check`.

## Task 6: Phase 6 ? — Quran radio

- Verify candidate stream URLs (`backup.qurango.net` from MP3Quran catalog).
- Add `src/js/radio-config.js` and `src/js/radio.js`; `<audio preload="none">` in pray tab; statuses Buffering/Playing/Error/Stopped; 3 reconnect attempts then Retry; top-bar icon while playing; independent from external media `M`; stop on window close/quit.
- Extend CSP `media-src` only to verified stream origin; document candidates and license/source.
- Persist selected station (`radioStation`).

Tests:

- Node test for reconnect state machine; source check that CSP has no blanket `https:`; manual playback check.

## Task 7: Phase 7 ? — OLED pixel shift + idle shrink

- Pixel shift: random 1–3 px offset every 30–60 s using `transform: translate3d(x, y, 0)`, clamped to screen bounds; center island via layout not transform.
- Idle timers: configurable delay (default 120 s; options 60/90/120/300), toggle in Settings; dim to dot after no data/pointer/touch activity; instant restore on notification/pointer movement via native activity event + DOM events.
- New keys `pixelShift`, `idleHide`, `idleAfter`; settings UI EN/AR.

Tests:

- Unit test offset generator/clamping bounds; manual dim/restore test.

## Task 8: Phase 8 ? — Code signing pipeline

- Add `docs/CODE_SIGNING.md` with SignPath Foundation application answers/steps and trusted certificate alternative, SmartScreen reputation honesty.
- Add optional SignPath workflow job/instructions (conditional on secrets), update release docs/checklist for VirusTotal scan and Microsoft false-positive submission.
- Add source check script verifying no PowerShell/Add-Type/keybd_event in Tauri code.

Tests:

- `npm run check:source`; YAML validity; docs review.

## Task 9: Phase 9 ? — Portfolio-ready repository

- Update README (Tauri stack, screenshots/GIF, Release link, About Saif Elkady + https://saifelkafy.pages.dev), CHANGELOG, CONTRIBUTING, issue/PR templates, THIRD_PARTY_NOTICES.
- Add screenshots/GIF under `docs/` and link from README.
- Settings About section (app version, author link, repo link).
- GitHub Actions: CI (windows-latest, lint/format/check, Tauri build); release workflow on `v*.*.*` with updater artifacts + latest.json.
- `.gitignore` includes `node_modules/`, `target/`, `dist/`.
- Version bump to 2.0.0 across manifests.

Tests:

- `npm run lint`, `npm run format:check`, `npm run check:source`, `cargo test`, `cargo build`/installer build, workflow review.

## Task 10: Phase 10 ? — Auto open on startup

- Wire Settings toggle + tray menu to `tauri-plugin-autostart`; verify `startup_get`/`startup_set` persistence. Document that this fulfills both the Phase 1 autostart requirement and Phase 10.

Tests:

- Manual toggle check; command unit coverage where feasible.

## Task 11: Phase 11 ? — Update on GitHub

- Confirm GitHub Releases `latest.json` updater end-to-end config matches release workflow, version 2.0.0, and Settings update flow from Phase 5. Document required repo secrets and release procedure.

Tests:

- Config review + release workflow dry validation.

## Reporting

- Maintain `docs/PARITY_CHECKLIST.md` and `docs/TAURI_MIGRATION.md` per phase with changed files, manual test steps, and open items.
- Final summary lists local branches/commits, verification evidence, measurements, and items needing user action (GitHub secrets, signing application, deletion approval for Electron).
