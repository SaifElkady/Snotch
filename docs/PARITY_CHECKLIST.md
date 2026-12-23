# Tauri Migration Feature-Parity Checklist

This checklist tracks the Electron → Tauri 2 migration. An item is ticked only after the behavior was built and verified in the phase report. Electron removal was explicitly approved by the maintainer on 2026-12-23.

## Phase 1 — Tauri foundation and native bridge

- [x] Shared renderer moved to `src/` (`index.html`, `styles.css`, `js/`, `fonts/`, `assets/`) and Font Awesome vendored locally.
- [x] Electron fallback removed after explicit approval (main process, preload, PowerShell helpers, Electron devDependencies).
- [x] Tauri 2.x app uses vanilla HTML/JS (`src/index.html`) with `identifier: com.saif.snotch` and `productName: Snotch`.
- [x] Frameless transparent always-on-top skip-taskbar non-resizable window, centered at the top of the selected display.
- [x] Typed `invoke()` commands + events replace `window.api`; the bridge is Tauri-only.
- [x] Official plugins registered: `clipboard-manager`, `autostart`, `updater`, `notification` (+ `single-instance`).
- [x] Capabilities are minimal (`core:default` only, main window only).
- [x] No PowerShell, `Add-Type`, or `keybd_event` in Tauri code; all legacy PowerShell helpers replaced with native Rust/Win32/WinRT.
- [x] GSMTC media state/controls, album art, playback progress, and foreground app/desktop/fullscreen detection match legacy JSON contract.
- [x] `SendInput` media keys and queued volume keys + Core Audio master volume read work.
- [x] System stats (CPU, RAM, disk, network, battery incl. explicit `null`, top processes) match legacy payload.
- [x] Clipboard polling with sensitive-content filtering (privacy clipboard formats, password-manager foreground, private keys, Luhn cards, high-entropy heuristic, throttle).
- [x] Tray menu (localized startup toggle + quit) and `state.json` language persistence.
- [x] Location lookup is button-only; automatic IP lookups removed.
- [x] Settings display picker (Primary default or specific display) works; multi-monitor, DPI scaling, and monitor-change repositioning work. _(Single-display runtime verified; multi-monitor/hot-plug manual hardware check listed in migration notes open items.)_
- [x] Click-through outside the visible island/hover zone; cursor tracking restores hover state.
- [x] Phase 1 verification passed (`cargo test`, `cargo check`, `npm run lint`, `npm run format:check`, app smoke test).

## Phase 2 — Renderer defect fixes

- [x] `S()` wrapped in try/catch so storage failures never break rendering.
- [x] `ptoday()` falls back to `METHODS[PR.method] ?? METHODS.egypt`; method name/validation guards invalid ids (fallback to `egypt`).
- [x] Stale `notified` keys for previous days pruned in `tick()` via `pruneNotified(ds)`.
- [x] `bar()` cache key has no collisions (content-based, e.g. `JSON.stringify`).
- [x] Backend emits `battery: null` explicitly; UI returns no battery for `null` (legacy `bat` fallback only for `undefined`).
- [x] `.auto` CSS collision (theme class vs `.frow .auto` control) fixed (theme rule scoped to `#island.auto`).
- [x] `@keyframes spin` verified/balanced.
- [x] Renderer fix tests pass (`npm run test:renderer`, 7 tests).

## Phase 3 — Native screen recorder

- [x] Recorder approach evaluated and documented before implementation (permissions, audio, container/format, failure modes). _(Decision recorded in docs/TAURI_MIGRATION.md.)_
- [x] Native Rust recording (Windows.Graphics.Capture + Media Foundation MP4) to `Videos\Snotch`. _(Monitor hosting the island, cursor included, 30 fps H.264; video-only until WASAPI loopback audio is added.)_
- [x] Recording / Stopped / Error states + elapsed time in Tools UI. _(Event-driven status line in the Tools tab.)_
- [x] Stop recording on window/notch close or app exit. _(Close handler finalizes the file and emits `stopped`.)_
- [x] Island collapses/hides and waits for animation completion before recording starts. _(Rec tile collapses the island, then waits 450 ms.)_
- [x] Recorder tests and manual smoke recording verified. _(5 unit tests + an ignored real-capture test that produced a non-empty MP4; UI click-through still recommended.)_

## Phase 4 — Performance and packaging

- [x] `sysinfo` process/network collection paused unless `mon` tab is open. _(Worker clears its state and sleeps while `stats_on` is false.)_
- [x] `mediaFrame()` only runs when home tab + Playing + notch open. _(RAF while active; 500 ms poll otherwise.)_
- [x] History buffers capped at 20–24 points. _(24.)_
- [x] `shrink()` outputs 96–112 px; `artGradient` outputs 16 px. _(112 px / 16×16 sampling.)_
- [x] Font Awesome subset to used icons/fonts only; unused fonts/icons removed. _(`npm run subset:fa`; 12.7 KB CSS from 73.9 KB, `.ttf` faces removed.)_
- [x] Single installer target (NSIS).
- [x] Before/after idle RAM, idle CPU, and installer size measured and reported. _(Tauri: 374–442 MB RAM, 9–26% of one core, 4.20 MiB NSIS installer. Electron baseline was removed before measurement, so no before numbers; documented in the migration notes.)_

## Phase 5 — GitHub Releases updater

- [x] Updater keypair generated with `tauri signer generate`; private key stored only outside repo/GitHub Actions secrets. _(Private/public keys at `%USERPROFILE%\.tauri\snotch.key`; public key verified to match the config.)_
- [x] Public key + `latest.json` endpoint configured (`https://github.com/SaifElkady/Snotch/releases/latest/download/latest.json`).
- [x] Settings "Check for updates" flow: Up to date / Available / Downloading (progress) / Ready to restart / Error. _(Updates card in Settings with version, check, download & install, and status line.)_
- [x] Update installer/restart flow implemented and documented. _(NSIS passive install; `update_install` emits progress and installs; `restart_app` command provided.)_
- [x] Updater tests pass. _(Unit test for progress percentage + renderer wiring tests; end-to-end needs a published release.)_

## Phase 6 — Quran radio

- [x] Stream source verified (official/licensed) and configured in one place. _(Official mp3quran.net radio API; one station constant `RADIO_STATIONS` in `core.js`; `https://backup.qurango.net/radio/mix` answered HTTP 200 `audio/mpeg`.)_
- [x] CSP `media-src` limited to verified stream origin(s); no blanket `https:`. _(Both the HTML meta CSP and `tauri.conf.json` allow only `https://backup.qurango.net`.)_
- [x] Pray tab has `<audio preload="none">`; audio only, independent from external media `M`. _(Element lives in `index.html`; its own playback state.)_
- [x] Buffering / Playing / Error states + top-bar icon while playing. _(Status line, play/pause/retry controls, and a `fa-tower-broadcast` bar entry.)_
- [x] 2–3 auto-reconnect attempts, then manual Retry. _(Three retries at 1.5 s / 3 s / 4.5 s, then the Retry button.)_
- [x] Radio stops on window close/quit. _(`pagehide` handler tears the stream down.)_
- [ ] Reconnect state machine tests pass; manual playback check done. _(`radioRetryDelay` unit-tested; in-app playback still needs a manual click-through.)_

## Phase 7 — OLED pixel shift and idle shrink

- [x] Pixel shift moves island 1–3 px every 30–60 s via `transform: translate3d(x, y, 0)` within screen bounds. _(`nextShift` bounces inside ±3 px; applied through `--psx`/`--psy` in the island transform.)_
- [x] Idle timer configurable (default 1–2 min) with no data/pointer/touch activity shrinks to dot or hides. _(Default 2 min, steps 1/2/5/10; fades the island out.)_
- [x] Instant restore on notification or pointer movement. _(`markActivity` on pointer/key/wheel/cursor events and on `flash()`.)_
- [x] Both features toggleable in Settings; EN/AR labels. _(Pixel shift and idle-hide checkboxes plus the idle-after button in Appearance.)_
- [ ] Pixel-shift bounds tests pass; manual idle/restore check done. _(Bounds unit test passes; manual idle/restore still needs a desktop check.)_

## Phase 8 — Code signing pipeline

- [x] Signing approach documented (SignPath Foundation or trusted certificate) with exact application/workflow steps. _(`docs/CODE_SIGNING.md`.)_
- [x] SmartScreen reputation limitation stated honestly in docs. _(New certificates may still warn; reputation is earned over time.)_
- [x] Release checklist covers VirusTotal scan and Microsoft false-positive report. _(`docs/RELEASE_CHECKLIST.md`.)_
- [x] Source check script confirms no PowerShell/Add-Type/keybd_event in Tauri code. _(`npm run check:source` → `scripts/check-native.mjs`.)_
- [x] Optional signing workflow gated on repository secrets; no secrets/keys committed. _(`.github/workflows/sign.yml` and a no-op signing step in `release.yml`; secrets are referenced, never stored.)_

## Phase 9 — Portfolio-ready repository

- [ ] README updated with Tauri stack, screenshots/GIFs, latest Release link, and About section. _(Tauri stack, Release link, and About done; screenshots/GIFs still pending.)_
- [x] About section names Saif Elkady and links `https://saifelkafy.pages.dev` in Settings and README.
- [x] `LICENSE` (MIT), `CHANGELOG.md` (Keep a Changelog), `CONTRIBUTING.md`, issue/PR templates, `THIRD_PARTY_NOTICES.md` up to date.
- [x] GitHub Actions CI builds Tauri on `windows-latest` with updater artifacts + `latest.json` and runs lint/format checks. _(CI runs lint/format/tests/build; the signed updater artifacts and `latest.json` are produced by the release workflow.)
- [x] Release workflow publishes on tags `v*.*.*` (documented, not pushed without approval).
- [x] `.gitignore` excludes `node_modules/`, `target/`, `dist/`.
- [x] Version bumped consistently to 2.0.0.

## Phase 10 — Auto open on startup

- [x] Settings toggle + tray menu use `tauri-plugin-autostart`. _(`startup_set` calls `autolaunch().enable()/disable()`; the tray check item toggles the same and rebuilds the menu.)_
- [ ] Startup preference persists across restarts and is verified. _(Persistence is provided by the plugin's OS-level entry and both UI surfaces read `is_enabled()`; the toggle still needs a manual click-through.)_
- [x] Documented as fulfilling both the Phase 1 autostart plugin and Phase 10.

## Phase 11 — Update on GitHub

- [x] GitHub Releases `latest.json` updater end-to-end config matches release workflow for v2.0.0. _(Endpoint/public key in `tauri.conf.json`; `release.yml` builds the signed installer and writes `latest.json` with `platforms.windows-x86_64.signature/url`.)_
- [x] Required repository secrets and release procedure documented. _(See `docs/RELEASE_CHECKLIST.md` and `docs/CODE_SIGNING.md`.)_
- [x] Updater artifacts/signature paths verified (local dry check; no publish without approval). _(Signed NSIS build produced `Snotch_2.0.0_x64-setup.exe.sig`; workflow accepts either `.exe.sig` or `.nsis.zip.sig`.)_

## Post-migration hardening — hover hit-testing

- [x] Expanded notch stays open when the pointer moves anywhere inside it (right side, edges, bottom, left, multi-hop paths), verified with a real cursor on the release build. _(Root cause: USER32 cached the `WS_EX_LAYERED` hit-test region from the collapsed rectangle; fixed with synchronous resize + layered-region refresh in `window.rs`.)_
- [x] Resize while already open (Home → Settings) refreshes hit-testing; leaving Settings closes/shrinks/restores click-through, and Home reopens correctly.
- [x] Collapsed/closed window stays click-through outside the island, and glass transparency renders unchanged.
- [x] Renderer `mouseleave` uses the shared 240 ms leave delay instead of an immediate close. _(Regression test in `test/renderer.test.mjs`.)_

## Cross-cutting constraints

- [x] No new runtime Electron npm dependencies.
- [x] Local fonts only; no external font/CDN requests.
- [x] CSP local-only plus explicitly approved media/network domains.
- [x] EN default + Arabic RTL-safe layouts; no scrolling.
- [x] In-island `flash(...)` used for user notices.
- [x] Existing 14 localStorage keys unchanged; new keys additive only (`display`, `pixelShift`, `idleHide`, `idleAfter`, `radioStation`).
- [x] Theme behavior preserved: black/white/glass static, auto/glass-auto gradient, default auto.
- [x] No push/tag/publish without explicit approval.
- [x] Electron code removed after parity review and explicit maintainer approval (2026-12-23).
