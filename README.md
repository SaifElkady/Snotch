# Snotch

<img src="assets/icon.png" width="96" height="96" alt="Snotch icon" align="right" />

A hover-to-open notch for Windows that keeps media, tasks, timers, prayer times, clipboard history, shortcuts, and system stats one pointer move away.

## Features

- **Home panel** - now playing controls, current time and date, and the next prayer.
- **Tasks** - time-blocked tasks grouped into Happening now, Overdue, Up next, and Anytime; repeating tasks, priorities, snooze, inline edit, and a separate Done card.
- **Notes** - a small notes card beside the task list.
- **Timer** - Pomodoro phases (focus, short break, long break) plus a stopwatch.
- **Prayer times** - offline calculation with selectable city and calculation method, optional 10-minute reminders, and a chime option. Prayer names are shown in both English and Arabic.
- **Clipboard history** - local clipboard list with search, pin, pause, clear, and automatic skipping of sensitive-looking content.
- **Shortcuts** - screenshot, screen recording, keep awake, lock PC, calculator, and Task Manager.
- **System** - CPU and memory sparklines, network throughput, storage, battery, and top processes.
- **Themes** - Black, White, Glass, Auto, and Glass Auto. Auto themes use a color-extracted song gradient; static themes stay solid.
- **Idle modes** - Auto (thin line while an app is focused, notch on the desktop), Notch, and Line.
- **Expanded notch** - smoothly expands on hover and collapses on pointer leave; the notch stays centered and click-through outside its hit area.
- **Water reminder** - optional recurring reminder with selectable intervals.
- **Languages** - English and Arabic with right-to-left layout support.

## Screenshots

Screenshots and a short GIF are planned under [`docs/`](docs/README.md). Add captures there and link them here once available.

## Requirements

- Windows 10 or Windows 11
- Node.js 18.18 or newer and npm (for running from source and building)
- Windows PowerShell 5.1 (included with Windows 10/11)

The app itself needs no Python, no database, and no cloud account.

## Installation

### 1. Portable executable (no installation)

Download and run `Snotch-1.0.0-portable.exe` directly:

[Download Snotch 1.0.0 portable .exe](https://github.com/SaifElkady/Snotch/releases/download/v1.0.0/Snotch-1.0.0-portable.exe)

The portable build unpacks to a temporary folder and starts right away. It keeps its settings in `%APPDATA%\snotch`. Because builds are not code-signed, Windows SmartScreen may ask you to confirm with **More info → Run anyway**.

### 2. PowerShell installation

Download the NSIS installer and run it from PowerShell:

```powershell
Invoke-WebRequest -Uri "https://github.com/SaifElkady/Snotch/releases/download/v1.0.0/Snotch-1.0.0-setup.exe" -OutFile "$env:TEMP\Snotch-1.0.0-setup.exe"
Start-Process "$env:TEMP\Snotch-1.0.0-setup.exe" -Wait
```

The installer walks through a normal per-user installation and can create Desktop and Start Menu shortcuts. The same SmartScreen note applies to unsigned builds.

You can find both files and future versions on the [Releases page](https://github.com/SaifElkady/Snotch/releases/latest).

## Install and run from source

```powershell
git clone https://github.com/SaifElkady/Snotch.git
cd Snotch
npm install
npm start
```

For deterministic installs use `npm ci` when `package-lock.json` is present.

Snotch creates a tray icon and starts near the top center of the primary display. It stays out of the taskbar and task-switcher.

## Build

```powershell
npm run build
```

This produces two Windows artifacts in `dist/` using electron-builder:

- `Snotch-1.0.0-portable.exe` - portable executable
- `Snotch-1.0.0-setup.exe` - NSIS installer

Other useful scripts:

```powershell
npm run lint
npm run format
```

Builds are unsigned unless you configure a code-signing certificate. See Troubleshooting for SmartScreen behavior.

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

Settings are stored locally in the Electron user data folder (`%APPDATA%\snotch`), with most interface state in localStorage and the language in `state.json`. There is no separate configuration file to edit.

The prayer-time calculation runs entirely offline once a city or coordinates are chosen. "Use my location" is optional and requests an approximate location from an IP lookup service; see Privacy.

## Privacy

Snotch is local-first.

- Everything runs on your device. Media metadata comes from Windows System Media Transport Controls, system stats come from PowerShell running locally, and tasks, notes, timers, and settings are stored on your computer only.
- The **only network call** the app can make is the optional **Use my location** lookup in Settings. It requests approximate coordinates from `ipwho.is` and falls back to `ipapi.co` if the first request fails. Nothing is sent to any server of mine or the author's. If you do not use that button, Snotch makes no network requests of its own.
- **Clipboard history is local and sensitive.** Clipboard text is read locally and kept in local storage in the app's user data folder. Contents that look sensitive are skipped automatically, including clipboard entries marked excluded by password managers or the OS, entries copied from known password managers, private key blocks, Luhn-valid card numbers, and high-entropy secret-like strings. You can pause monitoring or clear history at any time from the Clipboard tab. Clipboard history is not uploaded anywhere.
- There is no telemetry, analytics, crash reporting, advertising, account system, or auto-updater.
- The renderer is sandboxed by a strict Content Security Policy and only loads local files, local fonts, and local Font Awesome assets.

Because clipboard history can contain personal text, treat `%APPDATA%\snotch` as private data. Quit Snotch and delete that folder to reset settings and clear locally stored history.

## FAQ

**Does Snotch work without an internet connection?**
Yes. Media controls, tasks, timers, prayer calculation with a saved city, clipboard history, shortcuts, and system stats are offline. Only "Use my location" needs the network.

**Why is Snotch hidden when I open a full-screen app or game?**
The island hides itself while a full-screen app is active so it does not cover games, videos, or presentations. It returns when you leave full-screen.

**Why does the line sometimes replace the notch on the desktop?**
In **Auto** idle mode, Snotch shows a thin line while a normal app window is in the foreground and a compact notch when you are on the desktop. Choose **Notch** in Settings if you want the notch all the time.

**Why does the song gradient not appear?**
Auto and Glass Auto themes show the gradient only when Windows provides album artwork for the current media session. Static Black, White, and Glass themes never show a song gradient.

**Where are my tasks and settings stored?**
In `%APPDATA%\snotch` on Windows. Nothing is synced between computers.

**How do I reset everything?**
Quit Snotch from Settings or the tray icon, then delete `%APPDATA%\snotch`.

## Troubleshooting

### Electron binary download is blocked

`npm install` downloads the Electron binary and may fail behind a proxy, firewall, or restricted network. Try a mirror or proxy:

```powershell
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
npm install
```

You can also configure `electron_mirror` in `.npmrc` or set `HTTP_PROXY` / `HTTPS_PROXY` for your environment, then remove `node_modules` and run `npm install` again. See the Electron installation documentation for other mirrors.

### Antivirus or SmartScreen warning

Release builds are not code-signed unless the maintainer adds a certificate, so Windows SmartScreen or some antivirus tools may warn when you first run the `.exe`. Use **More info → Run anyway** only if you downloaded the file from the official Releases page and trust it. If you prefer to avoid prebuilt binaries, run from source with `npm install` and `npm start`, or build locally with `npm run build`. Do not disable your antivirus globally.

Some security tools also flag the bundled PowerShell helpers because they call Windows APIs for media keys, volume, and process stats. Those scripts run locally with `-ExecutionPolicy Bypass` only for the lifetime of the app.

### Media artwork is missing

Windows only exposes album artwork through System Media Transport Controls for some apps and tracks. If the cover is missing:

- Make sure the media app is actively playing a track that has embedded or cached artwork.
- Try restarting playback or switching tracks; some apps populate artwork a few seconds after playback starts.
- Keep in mind that Auto themes fall back to their solid background when no artwork is available. Playback controls and track info still work.

### The notch does not open or media keys do nothing

- Make sure Windows PowerShell 5.1 is available (`powershell.exe` on `PATH`). It is included with Windows 10 and 11.
- Check whether another running Snotch instance holds the single-instance lock; the tray icon menu can quit it cleanly.
- Antivirus or endpoint policy may block the PowerShell helper scripts; allow the app's own scripts or run from source and check the terminal for errors.

### The app looks blurry or is in the wrong place

Snotch positions itself on the primary display. Use Windows display scaling settings that match your monitor, restart Snotch after changing display scaling, or report the display configuration in a bug report.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security issues, use [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

MIT © 2026 Saif Elkady. See [LICENSE](LICENSE). Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
