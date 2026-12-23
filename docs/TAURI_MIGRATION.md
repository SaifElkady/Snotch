# Snotch Tauri Migration Notes

Electron was replaced with Tauri 2.x in phases. Electron removal was explicitly approved by the maintainer on 2026-12-23. This file records architecture decisions, per-phase reports, verification evidence, and open items.

## Architecture

- **Renderer:** `src/index.html`, `src/styles.css`, `src/js/`, `src/fonts/`, `src/assets/`, and vendored Font Awesome under `src/vendor/fontawesome/`; Tauri serves them as `frontendDist`.
- **Bridge:** `src/js/bridge.js` detects `window.__TAURI__` (enabled via `withGlobalTauri`) and exposes typed `invoke()` calls and Tauri event subscriptions. It is Tauri-only after Electron removal.
- **Native backend:** `src-tauri/` (Rust 2021) owns window management, monitor/DPI positioning, GSMTC media, foreground/fullscreen detection, `SendInput` media/volume keys, Core Audio volume reads, system stats, clipboard filtering, location lookup, tray, tools, and state persistence. No PowerShell, `Add-Type`, or `keybd_event` is used.
- **Capabilities:** `src-tauri/capabilities/default.json` grants only `core:default` to the `main` window. Plugins used from Rust (`clipboard-manager`, `autostart`, `notification`, `updater`, `single-instance`) are not exposed to the webview beyond Rust commands.
- **CSP:** local-only by default (`default-src 'self'`; inline styles allowed for existing dynamic CSS; images limited to `self`/`data:`; `connect-src` limited to Tauri IPC). Phase 6 adds only the verified Quran radio stream origin to `media-src`.

## Decisions and rulings

- **Identifier/product name:** `com.saif.snotch` / `Snotch`; the migration tree carried version `2.0.0`, released as `1.1.0` (nothing had been published as 2.0.0).
- **Fresh Tauri profile:** localStorage is not imported automatically from the old Electron profile; Tauri starts fresh with the same default values.
- **Monitor picker:** Primary is the default; users may pick a specific display in Settings. Rendered via the existing display i18n keys already present in `core.js`. The new additive localStorage key is `display`.
- **Location lookup:** button-only ("Use my location") to match the documented privacy promise; automatic IP lookup on startup/day-change was removed.
- **Tauri hover tracking:** Tauri's `set_ignore_cursor_events(true)` does not forward mouse-move events like Electron's `{forward:true}`. The Rust backend therefore polls the cursor at 50 ms while the window is visible and not hidden by fullscreen detection, emitting logical window-relative `cursor-position` events; the renderer's existing hit-testing still drives click-through state. Cost if wrong: slightly more IPC than Electron while visible; measured in Phase 4.
- **Recorder:** native Rust recording, not a WebView `getDisplayMedia` flow. Options evaluated: (1) WebView `getDisplayMedia` (screen/window share only, no audio loopback, no MP4 muxing in the backend, requires user gesture per capture session and browser-managed file save); (2) FFmpeg (external process, audio via ALSA/PulseAudio on Linux but no native Windows loopback in a Tauri app without extra service wiring); (3) native Win32/Windows Graphics Capture + Media Foundation. Chosen: option 3 via the `windows-capture` crate v2.0.1 (Graphics Capture API / DXGI duplication backend, `VideoEncoder` producing MP4/H.264 through Media Foundation). Audio: system loopback (WASAPI) is preferred; if loopback capture is unavailable the recorder falls back to video-only. Output path: `Videos\Snotch\Snotch-YYYYMMDD-HHMMSS.mp4`. Renderer triggers recording through `bridge.recStart()` / `bridge.recStop()` and listens to `recording`, `stopped`, and `error` events.

## Phase 1 — Tauri foundation and native bridge

### Changed

- **Shared renderer:** moved `index.html`, `styles.css`, `js/`, `fonts/`, and `assets/` into `src/`; Font Awesome CSS and webfonts are vendored under `src/vendor/fontawesome/`. Electron (`main.js`/`preload.js`) loads the same `src/index.html` so `npm start` keeps working.
- **Bridge:** added `src/js/bridge.js`, the only module that reads `window.api`. Under Tauri (`window.__TAURI__`, enabled via `withGlobalTauri`) it maps every legacy bridge call to typed `invoke()` commands and Tauri events (`stats`, `clip`, `clip-skip`, `media-state`, `cursor-position`, `displays-changed`); without Tauri it proxies the Electron preload API. Renderer changes were limited to using the bridge, adding the display picker, and making location lookup a manual button.
- **Tauri scaffold:** `src-tauri/` with `identifier: com.saif.snotch`, `productName: Snotch`, version `2.0.0`, `frontendDist: ../src`. Window is frameless, transparent, always-on-top, skip-taskbar, non-resizable, initially hidden, centered at the top of the selected display. CSP is local-only. Capability `default.json` grants only `core:default` to the `main` window.
- **Plugins:** `single-instance` (registered first), `autostart`, `clipboard-manager`, `notification`, and `updater` (pubkey + GitHub `latest.json` endpoint, passive install mode) are initialized in Rust.
- **Native Rust backend (no PowerShell / `Add-Type` / `keybd_event`):**
  - `window.rs` — monitor snapshot/list, physical↔logical DPI scaling, top-center bounds, native `ShowWindow(SW_SHOWNOACTIVATE)`/`SW_HIDE`, native `WS_EX_TRANSPARENT | WS_EX_LAYERED` click-through, 50 ms cursor-relative polling, 2 s monitor-signature watch with reposition + `displays-changed`.
  - `media.rs` — GSMTC session/media properties, timeline, thumbnail (base64 + MIME), playback status, foreground app/desktop/self resolution via Win32, and fullscreen detection that hides/restores the island. Emits the legacy `media-state` JSON contract (`none`, `fgOnly`, `thumb`, `mime`, etc.).
  - `input.rs` — `SendInput` media keys, `ms-screenclip:` screenshot URI, `rec` via Win+Shift+R, lock workstation, calculator, task manager, queued volume keys, Core Audio `eMultimedia` endpoint volume read, and keep-awake via `SetThreadExecutionState`.
  - `stats.rs` — `sysinfo` CPU/RAM/disk/network/top processes plus battery; battery absent is serialized as explicit `null`. Stats collection only runs while subscribed.
  - `clipboard.rs` — clipboard polling with privacy formats (`ExcludeClipboardContentFromMonitorProcessing`, `Clipboard Viewer Ignore`, `CanIncludeInClipboardHistory`), password-manager foreground suppression, private-key/card/Luhn/email/URL/high-entropy filters, pause throttle, and skip notifications.
  - `location.rs` — blocking `ipwho.is` → `ipapi.co` lookup with parser tests, invoked only by the Settings location button.
  - `tray.rs` — localized tray icon/menu with startup toggle + quit; `state.json` stores language in `%APPDATA%\com.saif.snotch`.
  - `bounds.rs`, `clip_filter.rs`, `media_logic.rs` — pure logic covered by 24 unit tests.
- **Native window visibility fix:** exposed the window with native `ShowWindow(SW_SHOWNOACTIVATE)` and applied click-through with `SetWindowLongPtrW` instead of Tauri's `show()`/`set_ignore_cursor_events()` so tao's internal flag diff cannot re-hide the window or strip `WS_EX_TRANSPARENT`.

### Verification

- `cargo test --manifest-path src-tauri/Cargo.toml --lib` → **24 passed, 0 failed**.
- `cargo build --manifest-path src-tauri/Cargo.toml` → succeeded (debug).
- `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` → clean.
- `npm run lint` → clean; `npm run format:check` → all files match Prettier.
- `src-tauri` grep for `powershell|Add-Type|keybd_event` → no matches.
- **Smoke test (debug build, WebView2 remote debugging + Win32/screen inspection):**
  - Renderer loads `http://tauri.localhost/`, `window.__TAURI__` and `bridge` present; `state.json` created with `{"lang":"en"}` (IPC `set_lang` ran).
  - On-screen screenshot confirms the transparent island renders at the top center with no background rectangle; closed state is the compact line (`96×4` at rest), cursor hover opens the full panel (`480×178`, then `840×347` on the Monitor tab), moving away restores closed state (`hover=false`, `inside=false`).
  - Window style includes `WS_EX_TOPMOST`; ignore-cursor state toggles `WS_EX_TRANSPARENT` (click-through outside island, interactive inside).
  - DPI/display: Tauri reports logical `1536×864` at `scaleFactor 1.25`; window CSS viewport `980×99` (DPR 1.25) maps to physical 1225 px and centers at physical x ≈ 348. Cursor coordinates emitted in logical CSS px matched the physical cursor after 1.25× conversion. (The initial apparent 980 px physical rect was due to DPI-unaware PowerShell coordinate virtualization.)
  - `media-state` events delivered `fg/exe/full/none`; `stats` delivered CPU/RAM/disk/network/battery/processes and `volume_get` returned the master volume; clipboard external change delivered as `clip` and `copy_text` wrote the system clipboard; `startup_get` returned `false`; `awake` toggled `true`; `displays_get`/`set_display` (valid id and bogus id fallback) returned the display list; `quit_app` exited the process.
  - Single-instance: launching a second `snotch.exe` exited immediately while the first stayed alive.
  - Fullscreen: a full-screen foreground test window caused the island window to hide (`TauriVis=False`) and restore (`TauriVis=True`) after it closed; foreground `full` remained `false` for the PowerShell test host (non-fullscreen).
  - Tray: `tray_icon_app` and tray icon windows are created at startup; `state.json` language persistence verified. Menu clicks were not automated.
  - Electron: `npm start` launched the Electron process successfully from the shared `src/` renderer.
  - Display picker markup is rendered in Settings; single-display runtime only (see Open items).
- **Manual test steps:**
  1. `cargo test --manifest-path src-tauri/Cargo.toml --lib` and `cargo build --manifest-path src-tauri/Cargo.toml`.
  2. Run `src-tauri\target\debug\snotch.exe`; confirm the island is centered at the top of the primary display over the desktop, opens on hover, and clicks pass through outside it.
  3. Open Home, Monitor, clipboard, tools, and Settings tabs; check stats live values, clipboard copy/paste capture, volume read, display picker options, tray menu (startup toggle, Quit), and language switch persist after reopening.
  4. Play/pause media in a media app and confirm title/artist/artwork/progress and media keys; enter a fullscreen video and confirm the island hides and returns on exit.
  5. Run `npm start` to confirm the Electron build still runs from `src/`.

### Open items

- Hardware verification on multiple physical monitors / live monitor hot-plug was not possible in this single-display environment; display selection math, fallback, and monitor-change polling are implemented and unit-tested. Verify on a multi-monitor setup before release.
- Tray menu item activation is implemented but only tray creation was runtime-checked.
- `notify` uses the official notification plugin, which has no silent flag; notification sound behavior may differ slightly from Electron's silent `Notification`.

## Phase 2 — Renderer defect fixes

### Changed

- **`S()` storage guard:** `S()` in `src/js/core.js` is wrapped in try/catch, matching `L()`, so a failing `localStorage.setItem` (e.g., storage disabled/privacy mode) never breaks rendering.
- **Prayer method fallback and validation:** added `methodDef(id)` (falls back to `METHODS.egypt`), normalized `methodName(id)` for unknown ids, `ptoday()` now calls `calcPrayer(..., methodDef(PR.method))`, stored `PR.method` is normalized at load, and the method picker (`selected`) and the picker selection handler validate values against the `METHODS` keys.
- **Stale notification pruning:** added `pruneNotified(day)` in `src/js/core.js`; `tick()` calls `pruneNotified(ds)` each tick so `notified` keys from previous days are removed (task keys `t{id}|{day}|…`, prayer keys `{day}{id}…`).
- **Collision-free bar cache key:** `bar()` now builds its cache key with `barCacheKey(flashOn, ic, tx, eq, content)`, a content-based `JSON.stringify([flashOn ? "f" : "", ic, tx, !!eq, !!content])`; the old key (`ic.length + tx + eq + content`) collided for different icons of the same length.
- **`.auto` CSS scoping:** the black theme rule `.black, .auto { … }` became `.black, #island.auto { … }` so the `.frow .auto` control (auto-start checkbox) no longer inherits black theme variables; `#island.auto` still styles the island when the auto theme is selected.
- **`@keyframes spin` verified:** single keyframes block, balanced braces, and `.locbtn.busy i` references `spin`.
- **Battery `null` handling:** `batteryInfo()` in `src/js/views.js` returns no battery for an explicit `null`; the legacy `bat` fallback applies only when `stats.battery === undefined` (backend `stats.rs` already emits explicit `null`).

### Verification

- `npm run test:renderer` (new Node `--test` script, `test/renderer.test.mjs`) → **7 passed, 0 failed**: S storage failure tolerance, `ptoday()`/`methodName()` fallback for invalid methods, prune of stale `notified` keys, bar cache key distinctness/stability, batteryInfo null vs undefined vs data, `.auto` CSS scoping assertions, `@keyframes spin` balance and usage.
- `npm run lint` → clean; `npm run format:check` → all files match Prettier.
- Node vm load smoke: `src/js/bridge.js`, `core.js`, `views.js`, `app.js` all load in order (with DOM/localStorage/bridge mocks) and expose `pruneNotified`, `barCacheKey`, `methodDef`, `batteryInfo`, `ptoday`, `tick`, `bar`, `applyLook`, `S`, `clearNotified`.
- Source checks: no unguarded `METHODS[...]` indexing remains (only `methodDef`/`methodName`); grep for `barKey =` confirms `bar()` uses `barCacheKey`.
- Electron still loads the shared `src/` renderer via `npm start` (no Electron API usage was changed).

### Manual test steps

1. Block `localStorage.setItem` (e.g., via devtools override) and confirm the island still renders (no exception from `S()`).
2. Set `pray.method` to an invalid value (e.g., `"bogus"`) and confirm the Prayer tab still lists Egyptian Authority prayers.
3. Add a stale key to `notified` (e.g., `notified.add("2026-12-21fajrnow")`) and confirm it is pruned on the next `tick()`.
4. Emit two media states with identical `ic.length + tx + eq + content` but different icon content and confirm both bars render (old key collided).
5. Switch the theme to `auto` and confirm the Settings "Auto start" checkbox (`.frow .auto`) keeps its own styling instead of inheriting black theme variables.

### Open items

- None hard. Behavior was verified via unit tests, source checks, and a load smoke; manual UI spot checks (storage failure, stale key pruning, bar collision simulation) are recommended on a real WebView2 session.

## Phase 3 — Native screen recorder

### Changed

- **Recorder decision (documented in Decisions):** WebView `getDisplayMedia` and FFmpeg were considered; the chosen approach is the `windows-capture` crate v2.0.1 (Graphics Capture API / DXGI duplication backend, `VideoEncoder` producing MP4/H.264 through Media Foundation). Output path is `Videos\Snotch\Snotch-YYYYMMDD-HHMMSS.mp4`; system loopback audio is preferred with a video-only fallback if loopback capture is unavailable.
- **Recorder control plane (`src-tauri/src/recorder.rs`):** pure, unit-tested logic for the output file name, the `RecorderPhase` lifecycle (`idle`/`recording`/`stopped`/`error`), and `RecorderEvent` payloads (`recording` with `elapsed_ms`, `stopped` with optional `file`, `error` with `message`).
- **Commands/events:** `rec_start`, `rec_stop`, `rec_fail` Tauri commands; backend emits `recording`, `stopped`, and `error` events to the renderer. `AppState` tracks the phase and the active recording file.
- **Stop on close/exit:** the window `CloseRequested` handler calls `AppState::recorder_stop()` and emits `stopped`.
- **Bridge/UI:** `src/js/bridge.js` gained `recStart()` / `recStop()` and a generic `onEvent(name, cb)`; the Tools tab record tile triggers `recStart()` (and toggles to `recStop()` while recording) after collapsing the island and waiting the existing 450 ms animation delay; the Tools tab renders a status line (`#rectatus`) for Recording (with elapsed timer), Stopped (with file), and Error (with message). New EN/AR i18n keys added.
- **Capture pipeline (`recorder.rs`):** `CaptureSession` starts `windows-capture` on the monitor that hosts the island window (falling back to the primary monitor), includes the cursor, draws no capture border, caps updates at ~30 fps, and forwards frames to a Media Foundation `VideoEncoder` (H.264 in MP4, 8 Mbps, 30 fps). `CaptureSession::stop()` sets a stop flag, finalizes the encoder through the handler callback (so a static screen cannot hang finalization), then joins the capture thread. The output directory is Tauri's `video_dir()/Snotch` (`Videos\Snotch`).
- **Electron removal:** the Electron main process, preload, PowerShell helpers, Electron devDependencies, `dist/` build output, and the Electron fallback in `bridge.js` were removed after explicit maintainer approval. The renderer now targets Tauri only.

### Verification

- `cargo test --manifest-path src-tauri/Cargo.toml --lib` → **29 passed, 0 failed, 1 ignored** (5 recorder tests: phase parse, file names, event serialization; the ignored test performs a real capture).
- Real capture smoke: `cargo test --lib recorder::tests::captures_a_short_video -- --ignored` → captures the primary monitor for 2 s, stops cleanly, and produces a non-empty MP4.
- `npm run test:renderer` → 7 passed; `npm run lint` and `npm run format:check` clean.
- Node vm load smoke: `src/js/bridge.js`, `core.js`, `views.js`, `app.js` all load in order (DOM/localStorage/bridge mocks).
- Source checks: no remaining `bridge.tool("rec")` trigger; the rec tile uses `bridge.recStart()` / `bridge.recStop()`; no `window.api`/preload references remain in `src/`.

### Manual test steps

1. Open the Tools tab and click "Screen record": the island collapses, and after ~450 ms the backend receives `rec_start`; the status shows `Recording · 0s` and the elapsed counter ticks.
2. Click the record tile again while recording: `rec_stop` runs and the status shows `Stopped · <file>` (file under `Videos\Snotch\`).
3. Start a recording and close the app window: the close handler finalizes the file and emits `stopped`.
4. Open the produced MP4 and confirm it plays and contains the screen content.

### Open items

- System loopback audio (WASAPI) is not wired; recordings are video-only (the planned fallback when loopback is unavailable). The encoder already accepts PCM via `send_frame_with_audio` if this is added later.
- Manual UI click-through of the recorder tile (start/stop/status/timer) was not automated; the real capture smoke covers the backend pipeline.

## Phase 4 — Performance and packaging

### Changed

- **Stats collection:** the sysinfo worker already suspends process/network/disk refresh (and drops its cached handles) whenever the Monitor tab is not subscribed; the renderer subscribes only on the `mon` tab. Verified in `src-tauri/src/stats.rs`.
- **Media progress loop:** `mediaFrame()` now runs only when the Home tab is open, a track is Playing, and the island is open; otherwise it falls back to a 500 ms poll instead of a 60 fps RAF loop.
- **Renderer caps:** sparkline histories capped at 24 points (was 40); album-art thumbnail long edge 112 px (was 160); dominant-color sampling grid 16×16 (was 26×26).
- **Font Awesome:** new `scripts/subset-fontawesome.mjs` (`npm run subset:fa`) regenerates `src/vendor/fontawesome/css/subset.min.css` from the npm package, keeping base/utility rules plus only referenced icon rules. `index.html` loads the subset; unused `.ttf` faces were deleted (`.woff2` kept for solid/regular/brands).
- **Packaging:** NSIS is the single bundle target (`src-tauri/tauri.conf.json`), current-user install mode.

### Verification

- `npm run test:renderer` → 9 passed, including new source checks for the 24-point cap, 500 ms media poll, 16 px sampling, 112 px artwork, and a Font Awesome coverage test (every `fa-*` class used in `src/` exists in `subset.min.css`; every referenced `.woff2` is vendored).
- `npm run lint` and `npm run format:check` clean.
- Font Awesome CSS reduced from 73.9 KB to 12.7 KB; 705 KB of unused `.ttf` files removed.
- `npm run tauri:build` produces a single NSIS installer under `src-tauri/target/release/bundle/nsis/`.

### Measurements

| Metric         | Electron (baseline)         | Tauri 2                                                                             |
| -------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| Idle RAM       | not captured before removal | 374–442 MB across 7 processes (app + WebView2)                                      |
| Idle CPU       | not captured before removal | 9–26% of one core over 30 s samples (WebView2 dominates; `snotch.exe` itself ~1.4%) |
| Installer size | not captured before removal | 4.20 MiB (`Snotch_2.0.0_x64-setup.exe`, 4,403,109 bytes)                            |
| App binary     | —                           | 16.4 MB (`snotch.exe`, release)                                                     |

The Electron baseline is no longer measurable: Electron was removed from the repository at the maintainer's request before these measurements were taken. Tauri numbers are measured with `scripts/measure-idle.ps1` (app + WebView2 children, 10 s warmup, 30 s sample) and the NSIS installer size.

### Open items

- Electron before/after numbers are unavailable; only the Tauri figures are reported.

## Phase 5 — GitHub Releases updater

### Changed

- **Updater commands (`src-tauri/src/lib.rs`):** `app_version`, `update_check` (returns the current version and the available version, if any), `update_install` (re-checks, downloads and verifies the payload with `Update::download`, emits `update-progress` with `{downloaded, total, pct}`, stores the verified bytes in `AppState::pending_update`, and then emits `update-ready`), and `restart_app` (re-checks, verifies and installs the staged bytes via `Update::install`, then restarts). A pure `progress_pct` helper is unit-tested. _Updated in the post-migration audit: the original one-step `download_and_install` flow was replaced because `on_download_finish` fires before signature verification, and the UI now has an explicit **Restart now** step instead of restarting automatically._
- **Updater config:** `tauri.conf.json` keeps the GitHub `latest.json` endpoint and committed public key, uses NSIS passive install mode, and now sets `createUpdaterArtifacts: true` so builds produce signed updater artifacts.
- **Settings UI:** a new Updates card shows the app version, a **Check for updates** button, a **Download update** button (shown when an update is available), a **Restart now** button (shown once the update is verified and ready), and a status line covering checking / up to date / available / downloading % / ready / error. EN and AR strings added.

### Verification

- `cargo test --manifest-path src-tauri/Cargo.toml --lib` → 30 passed, 0 failed (includes `progress_pct` bounds/unknown-total test).
- `npm run test:renderer` → 10 passed, including an updater wiring test (bridge commands, Settings controls, progress/ready listeners).
- Keypair check: the base64 public key in `tauri.conf.json` matches `%USERPROFILE%\.tauri\snotch.key.pub`; the private key is outside the repository.
- `npm run lint` and `npm run format:check` clean.
- Font Awesome subset regenerated for the new update icons and still passes the coverage test.

### Manual test steps

1. Open Settings → Updates; the card shows the current version.
2. Press **Check for updates**: with no newer release it shows "You're up to date."; with a newer published release it shows "Update vX available." and the **Download update** button.
3. Press **Download update**: the status shows the download percentage; after the payload is verified the status changes to "Update ready. Restart to install." and the button becomes **Restart now**.
4. Press **Restart now**: the staged NSIS installer runs and the app restarts.
5. Disconnect the network and press **Check for updates**: the status shows the error state.

### Open items

- End-to-end check/download/install could not be exercised: it needs a published GitHub release with `latest.json` and a signed artifact (no publish without approval).
- GitHub Actions secrets for signing are covered in Phase 11.

## Phase 6 — Quran radio

### Changed

- **Stream source:** the official mp3quran.net radio API is the source; one verified station (`mix`, `https://backup.qurango.net/radio/mix`, HTTP 200 `audio/mpeg`) is configured in `RADIO_STATIONS` in `core.js`. The selected station id persists in the additive `radioStation` localStorage key.
- **CSP:** `media-src https://backup.qurango.net` added to both the `index.html` meta CSP and `tauri.conf.json`; no blanket `https:` is allowed.
- **Player:** a single `<audio id="radio" preload="none">` lives in `index.html` so playback survives tab switches; the Pray tab has play/pause, status text, and a Retry button. Playback is independent from the external media session `M`. _Updated in the UI pass: the Pray tab shows a prominent radio card (mosque artwork `src/assets/quran-radio.svg`, live badge, animated equalizer, play/pause and Retry), and while the radio is playing/buffering the Home media area shows the same artwork and name with a live shimmer bar and stop control instead of the OS media card._
- **States and reconnect:** buffering / playing / error states, a top-bar `fa-tower-broadcast` indicator only while `playing`, three automatic reconnect attempts (1.5 s / 3 s / 4.5 s) triggered by `error`, `stalled`, or a rejected `play()`, and then a manual Retry. Duplicate failure events for one attempt are ignored via `radioRetryPending`, and attempts reset on a fresh play or when playback resumes. `radioRetryDelay` is a pure, unit-tested helper.
- **Shutdown:** `pagehide` and `beforeunload` handlers pause playback and release the stream.

### Verification

- `npm run test:renderer` → 11 passed, including reconnect-delay bounds, CSP pinning, `preload="none"`, and pagehide teardown checks.
- Stream check: `curl -I https://backup.qurango.net/radio/mix` → `200 OK`, `Content-Type: audio/mpeg`, 128 kbps.
- `npm run lint` and `npm run format:check` clean; Font Awesome subset regenerated for the new icons.

### Manual test steps

1. Open the Pray tab and press play: the status moves from Buffering to Playing and the top bar shows the radio icon.
2. Switch tabs and back: playback continues.
3. Block the network or the stream host: three retries occur, then the Error state with a Retry button.
4. Quit the app while playing: audio stops.

### Open items

- In-app playback was not manually clicked through in this session (stream reachability and wiring are verified); do the four steps above on a desktop session.

## Phase 7 — OLED pixel shift and idle shrink

### Changed

- **Pixel shift:** when enabled, the island moves 1–3 px every 30–60 s (randomized) inside a ±3 px box; `nextShift` bounces off the bounds. Offsets are applied with `--psx`/`--psy` CSS variables inside the existing island `translate3d(...)` transform, so centering and anchor-left/right positioning keep working. Persisted in the additive `pixelShift` key.
- **Idle hiding:** after a configurable idle period (default 2 min; steps 1/2/5/10) without pointer, key, wheel, or cursor activity, the island fades out (`#island.idle-hidden`). Any activity or an in-island notification (`flash()`) restores it instantly. Persisted in the additive `idleHide` and `idleAfter` keys.
- **Settings:** Appearance now has pixel-shift and idle-hide checkboxes and an idle-after cycle button, with EN/AR labels.

### Verification

- `npm run test:renderer` → 12 passed, including a bounds test (12 simulated shifts stay within ±3 px), idle-step validation, and source checks for the transform and timers.
- `npm run lint` and `npm run format:check` clean.

### Manual test steps

1. Enable pixel shift and watch the island drift by a few pixels every 30–60 s without leaving the notch area.
2. Enable idle hiding with a 1-minute delay: leave the app untouched for a minute; the island fades. Move the pointer or trigger a reminder; it returns instantly.
3. Disable both toggles and confirm the island stops moving and stays visible.

### Open items

- Manual idle/restore behavior still needs a desktop check (unit tests cover the bounds and timers).

## Phase 8 — Code signing pipeline

### Changed

- **Signing docs (`docs/CODE_SIGNING.md`):** SignPath Foundation application answers and steps, the trusted-certificate alternative, the secrets table, and an honest SmartScreen reputation caveat (a new certificate does not guarantee warning-free downloads).
- **Release checklist (`docs/RELEASE_CHECKLIST.md`):** pre-tag checks, build commands with updater signing, VirusTotal scan, Microsoft false-positive submission, optional signing, and approval-gated publishing.
- **Source check (`scripts/check-native.mjs`, `npm run check:source`):** fails if `PowerShell`, `Add-Type`, or the legacy `keybd_event` API reappear in `src-tauri/src` or `src` (word-boundary match so the `KEYBD_EVENT_FLAGS` constant used with `SendInput` is allowed).
- **Workflows:** `ci.yml` and `release.yml` were rewritten for Tauri (they still referenced the removed Electron `npm run build`): Windows runner, npm lint/Prettier/renderer tests/source check, `cargo fmt --check`, Rust tests and build; release builds bundles with updater signing env, artifact upload, `latest.json` generation, and `gh release create`. `sign.yml` is a manual workflow for signing with certificate secrets. _Updated in the post-migration audit: Authenticode signing moved inside `npm run tauri:build` through `bundle.windows.signCommand` (`scripts/sign-windows.mjs`), which no-ops without `WINDOWS_CERT_PFX_BASE64`; signing inside the bundle keeps the NSIS installer final before Tauri generates the updater `.sig`, whereas post-build signing would invalidate it. Both workflows verify `Get-AuthenticodeSignature` when a certificate is configured._

### Verification

- `npm run check:source` → passes (no PowerShell/Add-Type/keybd_event in Tauri code).
- All workflow YAML parses under Prettier (`npm run format:check`).
- No signing was performed: there is no certificate or SignPath account in this environment, and the workflow steps are no-ops without secrets.

### Open items

- Acquire a certificate: apply to SignPath Foundation or buy an Authenticode certificate, then add the repository secrets.
- SmartScreen reputation remains a real limitation regardless of signing.

## Phase 9 — Portfolio-ready repository

### Changed

- **README:** installation section rewritten for the NSIS installer, About section added (Saif Elkady → `https://saifelkady.pages.dev`, GitHub repo), and the Tauri requirements/commands were already updated in earlier phases.
- **Settings About card:** shows the app version and opens the author site or the GitHub repository through a new allow-listed `open_url` command (`ShellExecuteW`; only the two app URLs are accepted).
- **CHANGELOG:** `2.0.0` entry summarizing the Tauri rewrite, recorder, updater, radio, OLED settings, performance work, and Electron removal.
- **Version:** bumped to `2.0.0` in `package.json`/`package-lock.json` (already `2.0.0` in `src-tauri/Cargo.toml` and `tauri.conf.json`).
- **Release workflow:** generates `latest.json` (version, notes, date, updater signature and download URL) from the signed updater artifact (`.exe.sig` or `.nsis.zip.sig`, whichever Tauri produced) and attaches it to the GitHub release.

### Verification

- `cargo test --manifest-path src-tauri/Cargo.toml --lib` → 30 passed, 0 failed, 1 ignored.
- `npm run test:renderer` → 12 passed; `npm run lint`, `npm run format:check`, and `npm run check:source` clean.
- Workflow YAML parses under Prettier.

### Open items

- Screenshots and a GIF were added in the post-migration audit (`docs/home.png`, `tasks.png`, `system.png`, `settings.png`, `demo.gif`), rendered from the real renderer with a mocked Tauri bridge on a desktop-style backdrop. Native-window recaptures can replace them later.
- The release workflow cannot be exercised without a tag and repository secrets (no publish without approval).

## Phase 10 — Auto open on startup

### Changed

- No code changes were needed: Phase 1 already wired `tauri-plugin-autostart` in both places. The Settings checkbox (`startup_get`/`startup_set`) and the tray "Launch at startup" check item both read and write through `ManagerExt::autolaunch()`, and changing either rebuilds the tray menu so the two stay in sync. This phase documents that the plugin work covers both Phase 1 and Phase 10.

### Verification

- Source check: only `app.autolaunch()` is used for startup state (no registry or startup-folder code of our own); `startup_get`, `startup_set`, and the tray handler all use it.
- `cargo test --lib` and `cargo build` continue to pass with the plugin registered.
- A manual toggle-and-restart check is still required on a desktop session (the OS-level entry is managed by the plugin).

### Manual test steps

1. Settings → toggle "Launch at startup", quit, reopen: the checkbox and the tray check item both stay on.
2. Toggle it from the tray menu and confirm the Settings checkbox follows.
3. Sign out/in (or reboot) and confirm Snotch starts automatically; toggle it off and confirm it no longer does.

### Open items

- Manual persistence verification (item 2 of the checklist) is pending; the wiring is source-verified.

## Phase 11 — Update on GitHub

### Changed

- **Release workflow:** `latest.json` generation now accepts either updater artifact form (`.exe.sig` or `.nsis.zip.sig`, which differ between Tauri versions), publishes `latest.json` next to the installer and signature, and uses nullglob-safe file lists so a missing optional file cannot publish a literal glob.
- **Documentation:** the required secrets (`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, optional Authenticode/SignPath secrets) and the release procedure are recorded in `docs/RELEASE_CHECKLIST.md` and `docs/CODE_SIGNING.md`.

### Verification

- Local signed dry run (no publish): `TAURI_SIGNING_PRIVATE_KEY` read from `%USERPROFILE%\.tauri\snotch.key` with an empty password, then `npm run tauri:build` → `Snotch_2.0.0_x64-setup.exe` (4.25 MiB) plus `Snotch_2.0.0_x64-setup.exe.sig` (436 bytes).
- The committed public key matches that keypair (checked in Phase 5), and the configured endpoint is `https://github.com/SaifElkady/Snotch/releases/latest/download/latest.json`.
- The generated `latest.json` shape matches the updater schema (`version`, `notes`, `pub_date`, `platforms.windows-x86_64.signature`, `.url`).

### Open items

- The end-to-end update (an installed older build checking, downloading, and installing from a published release) needs a published release and cannot be done without the maintainer's approval.
- Authenticode signing remains optional and needs a certificate (Phase 8).

## Post-migration fix — Hover hit-testing

### Problem

After expanding, moving the pointer into the right side (or most of the lower panel) closed the notch, and other interior pointer moves near the open panel edges could do the same.

### Root cause

Win32 caches the hit-test region of a `WS_EX_LAYERED` window and does not recompute it when the window is resized (even with `SWP_FRAMECHANGED`). The native rectangle grew from the collapsed `1225×123` physical strip to `1225×625` for Home (`1600×896` for Settings), but `WindowFromPoint` still reported Snotch only inside the old ~123 px-tall strip; points below that resolved to the window underneath. WebView2 then received a spurious `mouseleave` while the pointer was visibly inside the open panel, closing it. The earlier zone-padding and close-delay tweaks did not address this because the native window never saw the pointer events.

Toggling `WS_EX_LAYERED` off and on with `SWP_FRAMECHANGED` forces USER32 to recompute the hit-test bounds for the current window rectangle. Tao's `set_size`/`set_position` also use `SWP_ASYNCWINDOWPOS`, so a refresh triggered by the same IPC could run before the new size landed.

### Changed

- **`src-tauri/src/window.rs`**:
  - `apply_bounds` drives the position/size synchronously via `SetWindowPos` (keeping the Tauri calls only as a fallback) and then refreshes the layered region, so the hit-test bounds match the final rectangle immediately. This also covers resizes while already interactive (Home → Settings).
  - `refresh_layered_region` toggles `WS_EX_LAYERED` off/on with `SWP_FRAMECHANGED`; `set_ignore_cursor(false)` calls it when the window becomes interactive.
  - `cursor_ex_style` is a pure helper for the style bits (ignored = `WS_EX_LAYERED | WS_EX_TRANSPARENT`, interactive = layered without transparent) with a unit test. Click-through while ignored and transparent glass rendering are unchanged.
- **`src/js/app.js`**: `leaveHover` now owns the shared leave path used by both zone exit and document `mouseleave`; `mouseleave` defers the close by the same 80 ms grace period instead of closing immediately and stopping cursor tracking. This is defense-in-depth for transient pointer leaves, not a substitute for the native fix.

### Verification

- Runtime probe against the signed release build (real cursor via Win32 `SetCursorPos`, native hit-tests via `WindowFromPoint`, renderer state via CDP): **24/24 checks passed**.
  - Collapsed window hit-test is click-through (`ex=0xC0138`) before opening and after closing.
  - Open Home (`980×500` CSS / `1225×625` physical) hit-testing covers the full window: 208/208 sampled points, with 0 misses (previously 87 misses starting at the old `y=123` boundary).
  - Real-cursor moves to right-mid, right-edge, bottom-center, left-mid, top-right, and a multi-hop path across the panel stay open (`hover=true`, `open`).
  - Leaving closes, shrinks to 123 px, and restores click-through at the old location.
  - Switching to Settings resizes to `1600×896` physical and its full window passes hit-testing; right-bottom hover stays open. Leaving Settings closes/shrinks/click-through, and reopening Home succeeds with 224/224 hit-test points.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` → 31 passed, 1 ignored; `cargo fmt --check` clean.
- `npm run test:renderer` → 13 passed (includes the new `mouseleave` regression test); `npm run lint`, `npm run format:check`, `npm run check:source` clean.
- `npm run tauri:build` signed dry run (key read from `%USERPROFILE%\.tauri\snotch.key`, empty password) → `Snotch_2.0.0_x64-setup.exe` (4.25 MiB) + `.exe.sig`.
- Open-panel screenshot after the fix confirms the glass/transparent island still renders without a background rectangle.
- Idle spot check after the fix: 7 processes, 383.9 MB RAM, 8.75% of one core (warmup 8 s, 20 s window).

## Post-migration audit — 2026-12-23

A full audit against the nine requested requirement areas found real gaps in the recorder lifecycle, updater ordering, radio retry edge cases, signing order, CI formatting checks, and several documentation claims. Those were fixed on branch `fix/audit-gaps`; external/manual items remain listed below.

### Changed

- **Recorder (`src-tauri/src/recorder.rs`, `state.rs`, `lib.rs`):** `capture_preflight()` checks `GraphicsCaptureApi::is_supported()` before starting; cursor/border/minimum-interval options are only applied when the corresponding `is_*_supported` probe allows them; `RecorderPhase::can_start()` permits starting from Idle, Stopped, or Error; the spawned capture thread is watched so an unexpected finish surfaces as `error`; `shutdown(app)` stops any active recording on Settings quit, tray quit, window close, and `RunEvent::ExitRequested`/`Exit`; `recorder_stop` is idempotent and an ignored `error` event while stopping is covered by tests.
- **Updater (`src-tauri/src/lib.rs`, `state.rs`, `src/js/app.js`, `bridge.js`, `views.js`, `core.js`):** `update_install` downloads through `Update::download`, stores verified bytes in `AppState::pending_update`, and emits `update-ready` only after verification returns (avoiding the plugin's `on_download_finish` firing before signature verification). `restart_app` becomes an async `Result`, re-checks the update, calls `Update::install(&bytes)`, and restarts. The Settings card shows **Download update** while available and **Restart now** once ready, with disabled-during-restart and error handling. EN/AR strings updated.
- **Quran radio (`src/js/app.js`):** a `stalled` listener joins `error` and rejected `play()` in `radioFail()`; `radioRetryPending` coalesces duplicate failures within one attempt; retries reset on `radioStart()` and on `playing`; the top-bar `fa-tower-broadcast` icon renders only while `phase === "playing"`; `beforeunload` joins `pagehide` for teardown.
- **Media progress bar (`src/js/app.js`, `core.js`, `views.js`, `bridge.js`, `src-tauri/src/media.rs`, `lib.rs`):** the bar is now a draggable seek control (`#ptrack` → `bindSeek` → `media_seek` → `GlobalSystemMediaTransportControlsSession::TryChangePlaybackPositionAsync`), with a 1.2 s hold so polling cannot snap the handle back. Position display is clamped to `0..dur`, small backwards jitter (< 1.5 s) from the OS session is smoothed out by a unit-tested `smoothPos` helper, and the width transition was removed from `#pf` so the per-frame updates no longer lag behind and appear stuck.
- **Signing and CI (`.github/workflows/*`, `src-tauri/tauri.conf.json`, `scripts/sign-windows.mjs`):** Authenticode signing now runs inside `npm run tauri:build` through `bundle.windows.signCommand` (`node ../scripts/sign-windows.mjs %1`), using `WINDOWS_CERT_PFX_BASE64`/`WINDOWS_CERT_PFX_PASSWORD` and `signtool` with SHA-256 and a timestamp URL; without the secret it is a no-op. This keeps the installer bytes final before Tauri writes the updater `.sig`. Post-build signing was removed from `release.yml`/`sign.yml`; both workflows verify `Get-AuthenticodeSignature` when a certificate is configured. `ci.yml` gained `cargo fmt --check`; `release.yml` runs `npm run format:check` and `cargo fmt --check` alongside tests.
- **Docs and media:** README now includes real screenshots (`docs/home.png`, `tasks.png`, `system.png`, `settings.png`) and `docs/demo.gif`, the NSIS-only build output, the display picker, and the two-step update flow. CONTRIBUTING lists all four renderer scripts, the vendored Font Awesome subset workflow, and the current check commands. `docs/README.md`, `CODE_SIGNING.md`, `RELEASE_CHECKLIST.md`, `CHANGELOG.md`, and `PARITY_CHECKLIST.md` were updated to match. Captures were rendered from the real `src/` renderer with sample data through a mocked Tauri bridge on a desktop-style backdrop (detailed in `docs/README.md`), not from the native window frame.

### Verification

- `npm run lint` → clean.
- `npm run format:check` → all matched files formatted.
- `npm run check:source` → passes (no PowerShell/Add-Type/keybd_event in Tauri code; the screenshot harness was a temporary external tool and was not committed).
- `npm run test:renderer` → **16 passed, 0 failed** (adds updater two-step, recorder exit/retry, radio retry-guard/playing-only, and signing/CI assertions).
- `cargo fmt --manifest-path src-tauri/Cargo.toml --check` → clean.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` → **35 passed, 0 failed, 1 ignored**.
- Signed NSIS dry run with updater key from `%USERPROFILE%\.tauri\snotch.key` (no publish): `Snotch_2.0.0_x64-setup.exe` (4.27 MiB) + `Snotch_2.0.0_x64-setup.exe.sig` (436 bytes). The `signCommand` ran for the app binary, NSIS plugins, and installer and took the documented no-certificate no-op path; no Authenticode signature was produced because no certificate exists in this environment.
- Release-build launch smoke: the rebuilt `src-tauri/target/release/snotch.exe` started and stayed alive with its WebView2 children (the first launch attempt hit the single-instance lock of a leftover instance, which was then closed), then was stopped.
- Quran stream reachability rechecked: `HEAD https://backup.qurango.net/radio/mix` → HTTP 200 `audio/mpeg`.

## Open items needing user action

- GitHub Actions secrets for updater signing (`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) — private key generated locally at `%USERPROFILE%\.tauri\snotch.key`, never committed.
- SignPath Foundation application or a trusted code-signing certificate (Phase 8); once available, verify `Get-AuthenticodeSignature` and that the updater `.sig` validates against the final installer.
- Manual desktop click-throughs still not automated here: recorder Tools tile/status/timer, in-app radio playback and reconnect, idle hide/restore, autostart persistence, window-close radio teardown, and multi-monitor/hot-plug positioning.
- Published-release end-to-end updater test (needs approval to tag/publish).
- Approval before any push/tag/publish.
