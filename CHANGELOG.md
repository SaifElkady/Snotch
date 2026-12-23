# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-23

Tauri 2 rewrite of the app, plus UI, updater, and stability fixes.

### Added

- Quran radio card in the Pray tab with mosque artwork, a live badge, an equalizer, and Retry, plus a matching radio card in the Home media area (artwork, name, live bar, stop) while it plays.
- Draggable seek bar for external media (`media_seek` → WinRT `TryChangePlaybackPositionAsync`) with a hold that prevents polling from snapping the handle back.
- Native screen recorder (Windows Graphics Capture + Media Foundation MP4/H.264) with a Tools-tab status line and elapsed timer.
- In-app GitHub Releases updater with check, download progress, install, and restart states.
- Quran radio in the Pray tab, with pinned CSP origin, buffering/playing/error states, and automatic reconnect.
- OLED pixel shift and idle hiding, both configurable in Settings.
- Real screenshots and a short demo GIF in `docs/` linked from the README.
- Formatting checks (`cargo fmt --check` and Prettier) in CI and the release workflow.
- Authenticode signing inside the Tauri build through `bundle.windows.signCommand` and `scripts/sign-windows.mjs` (no-op without certificate secrets), so the installer is final before the updater `.sig` is generated.

### Changed

- Rebuilt the Windows app on Tauri 2 and Rust. Electron, the preload bridge, and the PowerShell helpers are gone; native Win32/WinRT code handles media, system stats, clipboard filtering, input, and window management.
- Updates are now a two-step flow: `update_install` downloads and verifies the payload and stages it, then **Restart now** (`restart_app`) re-verifies, installs, and restarts. The Settings card shows explicit **Download update** and **Restart now** actions.
- The recorder checks Graphics Capture support and capability availability before starting, falls back to default cursor/border/interval settings on older Windows builds, surfaces a capture-thread failure as an Error state, and can start again after Stopped or Error.
- Recording is finalized through a shared `shutdown` path on Settings quit, tray quit, window close, and `RunEvent` exit events.
- Release/sign workflow docs now match the in-build signing order; README and CONTRIBUTING describe the current files, scripts, NSIS-only output, and display picker.
- Added a Font Awesome subset, capped sparkline histories, gated media animation, and paused sysinfo collection outside the Monitor tab.
- Hardened the renderer: storage failures no longer break rendering, invalid prayer methods fall back, stale reminder keys are pruned, media bar cache keys cannot collide, and the `.auto` theme no longer leaks into controls.
- New NSIS-only installer target with updater artifacts.

### Fixed

- Quran radio ignores duplicate `error`/`stalled`/play failures for the same retry, shows the top-bar indicator only while actually playing, and stops on both `pagehide` and `beforeunload`.
- Radio retry attempts reset on a fresh user play or when playback resumes.
- The media progress bar no longer lags or appears stuck: the width transition was removed from the live bar, the position is clamped to the track duration, and small backwards jitter from the OS session is smoothed out.

### Removed

- Electron runtime and build tooling, `preload.js`, `main.js`, and the PowerShell helper scripts.

## [1.0.0] - 2026-12-22

### Added

- Initial public release of Snotch for Windows 10/11.
- Hover-to-open notch island with smooth expand/collapse animation and fixed-center native window.
- Home panel with Windows media session controls, current time/date, and next prayer.
- Tasks panel with time-blocked groups, repeat rules, priority, snooze, inline editing, notes, and a Done card.
- Pomodoro timer with focus, short break, and long break phases, plus a stopwatch.
- Offline prayer-time calculation with city and calculation-method pickers, English/Arabic prayer names, reminders, and optional location lookup.
- Local clipboard history with search, pinning, pause, clear, and sensitive-content filtering.
- Shortcut tiles for screenshot, screen recording, keep awake, lock PC, calculator, and Task Manager.
- System panel with CPU/memory sparklines, network throughput, storage, battery, and top processes.
- Themes: Black, White, Glass, Auto, and Glass Auto.
- Idle modes: Auto, Notch, and Line.
- Water reminder with selectable intervals.
- English and Arabic interface with RTL support.
- Portable executable and NSIS installer packaging, CI, release workflow, and third-party license notices.
