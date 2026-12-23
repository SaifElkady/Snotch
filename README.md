# Snotch

<img src="src/assets/icon.png" width="96" height="96" alt="Snotch icon" align="right" />

A hover-to-open notch for Windows that keeps media, tasks, timers, prayer times, clipboard history, shortcuts, and system stats one pointer move away. Built with Tauri 2, Rust, and vanilla HTML/CSS/JS.

[Latest release](https://github.com/SaifElkady/Snotch/releases/latest) · [Report an issue](https://github.com/SaifElkady/Snotch/issues) · [Contributing](CONTRIBUTING.md)

![Snotch demo](docs/demo.gif)

## Features

- **Home panel** - now playing controls with a draggable seek bar, current time and date, and the next prayer.
- **Tasks** - time-blocked tasks grouped into Happening now, Overdue, Up next, and Anytime; repeating tasks, priorities, snooze, inline edit, and a separate Done card.
- **Notes** - a small notes card beside the task list.
- **Timer** - Pomodoro phases (focus, short break, long break) plus a stopwatch.
- **Prayer times** - offline calculation with selectable city and calculation method, optional 10-minute reminders, and a chime option. Prayer names are shown in both English and Arabic.
- **Quran radio** - audio-only Quran recitation with a prominent Pray-tab card and a matching Home media card while it plays, Buffering/Playing/Error states, three bounded reconnect attempts plus Retry, and a top-bar indicator while playing.
- **Clipboard history** - local clipboard list with search, pin, pause, clear, and automatic skipping of sensitive-looking content.
- **Shortcuts** - screenshot, native screen recording (saved to `Videos\Snotch`, with Recording/Stopped/Error states and automatic stop on window close or app exit; video-only), keep awake, lock PC, calculator, and Task Manager.
- **System** - CPU and memory sparklines, network throughput, storage, battery, and top processes.
- **Themes** - Black, White, Glass, Auto, and Glass Auto. Auto themes use a color-extracted song gradient; static themes stay solid.
- **Idle modes** - Auto (thin line while an app is focused, notch on the desktop), Notch, and Line.
- **OLED care** - optional pixel shift and idle hiding, both configurable in Settings.
- **Expanded notch** - smoothly expands on hover and collapses on pointer leave; the notch stays centered and click-through outside its hit area.
- **Water reminder** - optional recurring reminder with selectable intervals.
- **Languages** - English and Arabic with right-to-left layout support.

## Screenshots

| Home                         | Tasks                          |
| ---------------------------- | ------------------------------ |
| ![Home panel](docs/home.png) | ![Tasks panel](docs/tasks.png) |

| System                           | Settings                             |
| -------------------------------- | ------------------------------------ |
| ![System panel](docs/system.png) | ![Settings panel](docs/settings.png) |

## Requirements

- Windows 10 or Windows 11
- Node.js 18.18 or newer and npm (for running from source and building the frontend)
- Rust 1.95 or newer with the MSVC target and the Tauri 2 prerequisites
- WebView2 runtime (bundled with Windows 11; installable on Windows 10)

The app itself needs no Python, no database, and no cloud account.

## Installation

Download the latest installer from the [Releases page](https://github.com/SaifElkady/Snotch/releases/latest) and run `Snotch_<version>_x64-setup.exe`. It installs per user (no admin prompt by default) and can create Desktop and Start Menu shortcuts. Release builds are Authenticode-signed when the signing secrets are configured; otherwise Windows SmartScreen may ask you to confirm with **More info → Run anyway**.

Updates are on demand: open **Settings → Updates**, press **Check for updates**, then **Download update**, and once the update is verified press **Restart now** to install it. See [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md) and [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) for signing and release details.

## Install and run from source

```powershell
git clone https://github.com/SaifElkady/Snotch.git
cd Snotch
npm install
npm run tauri:dev
```

For deterministic installs use `npm ci` when `package-lock.json` is present.

Snotch creates a tray icon and starts near the top center of the primary display by default; pick another monitor in **Settings → Appearance → Display**. It stays out of the taskbar and task-switcher.

## Build

```powershell
npm run tauri:build
```

This compiles the Rust backend and produces a single NSIS installer under `src-tauri/target/release/bundle/nsis/` (`Snotch_<version>_x64-setup.exe`), plus the updater signature (`*.exe.sig` with the current Tauri CLI). The release workflow builds the same installer, generates `latest.json`, and attaches both to GitHub Releases.

Other useful scripts:

```powershell
npm run lint
npm run format:check
npm run test:renderer
npm run check:source
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

Builds are unsigned unless you configure `WINDOWS_CERT_PFX_BASE64`/`WINDOWS_CERT_PFX_PASSWORD`; Authenticode signing runs inside the Tauri build via `scripts/sign-windows.mjs` before the updater `.sig` is written. See [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md) and Troubleshooting for SmartScreen behavior.

## Keyboard and mouse usage

- **Hover** the notch or line at the top of the screen to expand it. Move the pointer away to collapse it.
- **Escape** closes the panel, closes an open picker, or cancels an inline edit.
- **Enter** submits task, note, and edit forms.
- **Arrow Up / Arrow Down** move through the city and calculation-method pickers when one is open.
- **Media controls** on the Home panel control the active Windows media session (previous, play/pause, next).
- **Clipboard**: click an item to copy it again, use its star to pin or unpin, and use the search field to filter.
- **Tasks**: click the check to complete, the pencil to edit, the flag to cycle priority, the repeat button to cycle repeat mode, and the clock to snooze a due task.
- **Settings pickers** open an in-island menu; selecting an option applies it immediately.

## Languages

Snotch ships with English (default) and Arabic. Switch language in **Settings → Appearance → Language**. Arabic switches the interface to right-to-left layout; task, note, and clipboard text keeps automatic direction detection per item.

## Configuration

Everything is configured from the in-island **Settings** tab:

- **Appearance** - language, theme (Black, White, Glass, Auto, Glass Auto), and idle mode (Auto, Notch, Line).
- **Prayer** - city or "Use my location", calculation method, 10-minute reminders, and chimes for prayer and timer alerts.
- **Reminders & system** - water reminder on/off and interval, launch at startup, and quit.
- Water intervals are 30, 45, 60, or 90 minutes; the Pomodoro focus, short-break, and long-break durations are adjustable from the Timer tab.

Settings are stored locally in the app data folder (`%APPDATA%\com.saif.snotch`), with most interface state in localStorage and the language in `state.json`. There is no separate configuration file to edit.

The prayer-time calculation runs entirely offline once a city or coordinates are chosen. "Use my location" is optional and requests an approximate location from an IP lookup service; see Privacy.

## Privacy

Snotch is local-first.

- Everything runs on your device. Media metadata comes from Windows System Media Transport Controls, system stats are read locally by the Rust backend, and tasks, notes, timers, and settings are stored on your computer only.
- Network calls happen only when you trigger them: the optional **Use my location** lookup in Settings (approximate coordinates from `ipwho.is`, falling back to `ipapi.co`), the manual **Check for updates** flow (GitHub Releases, downloading only after you confirm), and the **Quran radio** stream (mp3quran.net) while you are playing it. Nothing is sent to any server of mine or the author's.
- **Clipboard history is local and sensitive.** Clipboard text is read locally and kept in local storage in the app's user data folder. Contents that look sensitive are skipped automatically, including clipboard entries marked excluded by password managers or the OS, entries copied from known password managers, private key blocks, Luhn-valid card numbers, and high-entropy secret-like strings. You can pause monitoring or clear history at any time from the Clipboard tab. Clipboard history is not uploaded anywhere.
- There is no telemetry, analytics, crash reporting, advertising, or account system. Updates are manual: the app contacts GitHub only when you press **Check for updates** in Settings (and downloads only if you confirm).
- The renderer is sandboxed by a strict Content Security Policy and only loads local files, local fonts, and local Font Awesome assets.

Because clipboard history can contain personal text, treat `%APPDATA%\com.saif.snotch` as private data. Quit Snotch and delete that folder to reset settings and clear locally stored history.

## FAQ

**Does Snotch work without an internet connection?**
Yes. Media controls, tasks, timers, prayer calculation with a saved city, clipboard history, shortcuts, and system stats are offline. Only "Use my location", update checks, and the Quran radio stream need the network, and each runs only when you ask for it.

**Why is Snotch hidden when I open a full-screen app or game?**
The island hides itself while a full-screen app is active so it does not cover games, videos, or presentations. It returns when you leave full-screen.

**Why does the line sometimes replace the notch on the desktop?**
In **Auto** idle mode, Snotch shows a thin line while a normal app window is in the foreground and a compact notch when you are on the desktop. Choose **Notch** in Settings if you want the notch all the time.

**Why does the song gradient not appear?**
Auto and Glass Auto themes show the gradient only when Windows provides album artwork for the current media session. Static Black, White, and Glass themes never show a song gradient.

**Where are my tasks and settings stored?**
In `%APPDATA%\com.saif.snotch` on Windows. Nothing is synced between computers.

**How do I reset everything?**
Quit Snotch from Settings or the tray icon, then delete `%APPDATA%\com.saif.snotch`.

## Troubleshooting

### Rust or WebView2 toolchain errors

`npm run tauri:dev` needs a working Rust toolchain and the MSVC build tools. Install Rust from [rustup.rs](https://rustup.rs) and the "Desktop development with C++" workload from Visual Studio Build Tools. If the window is blank, make sure the WebView2 runtime is installed (it ships with Windows 11).

### Antivirus or SmartScreen warning

Release builds are Authenticode-signed when the maintainer's signing secrets are configured; without a certificate, Windows SmartScreen or some antivirus tools may warn when you first run the `.exe`. Even a new certificate can take time to build SmartScreen reputation. Use **More info → Run anyway** only if you downloaded the file from the official Releases page and trust it. If you prefer to avoid prebuilt binaries, run from source with `npm install` and `npm run tauri:dev`, or build locally with `npm run tauri:build`. Do not disable your antivirus globally. False positives are reported to Microsoft and final installers are scanned on VirusTotal as part of the release checklist.

### Media artwork is missing

Windows only exposes album artwork through System Media Transport Controls for some apps and tracks. If the cover is missing:

- Make sure the media app is actively playing a track that has embedded or cached artwork.
- Try restarting playback or switching tracks; some apps populate artwork a few seconds after playback starts.
- Keep in mind that Auto themes fall back to their solid background when no artwork is available. Playback controls and track info still work.

### The notch does not open or media keys do nothing

- Check whether another running Snotch instance holds the single-instance lock; the tray icon menu can quit it cleanly.

### The app looks blurry or is in the wrong place

By default Snotch positions itself at the top center of the primary display; choose another monitor in **Settings → Appearance → Display**. Use Windows display scaling settings that match your monitor, restart Snotch after changing display scaling, or report the display configuration in a bug report.

## About

Built by [Saif Elkady](https://saifelkady.pages.dev). The source code lives at [github.com/SaifElkady/Snotch](https://github.com/SaifElkady/Snotch).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security issues, use [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

MIT © 2026 Saif Elkady. See [LICENSE](LICENSE). Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
