# Contributing to Snotch

Thanks for taking the time to improve Snotch. This project is a Windows Electron app with small PowerShell helpers, so most development and testing happens on Windows 10 or 11.

## Before you start

- Search existing issues and pull requests to avoid duplicates.
- For larger changes, open a feature request or draft issue first so the approach can be discussed.
- For security reports, do **not** open a public issue. Follow [SECURITY.md](SECURITY.md).

## Development setup

Requirements:

- Windows 10 or 11
- Node.js 18.18 or newer and npm
- Windows PowerShell 5.1

```powershell
npm ci
npm start
```

`npm start` launches Electron with the app in this repository. The app creates a tray icon; use the tray menu to quit it while testing.

## Project layout

- `main.js` - Electron main process, tray, IPC, windows, PowerShell helpers, location lookup, clipboard filtering.
- `preload.js` - narrow `window.api` bridge exposed to the renderer.
- `index.html`, `styles.css` - renderer shell and styles.
- `js/core.js`, `js/views.js`, `js/app.js` - renderer scripts loaded in that order: state and helpers, view templates/drawing, interactions and boot.
- `media.ps1`, `stats.ps1`, `audio.ps1`, `keys.ps1` - local Windows helpers.
- `fonts/`, `assets/` - bundled fonts and app icons; licenses are in `fonts/` and `THIRD_PARTY_NOTICES.md`.
- `docs/` - screenshots and GIF placeholders for the README.

The renderer has no bundler: `index.html` loads `styles.css`, Font Awesome from `node_modules`, and the three JavaScript files directly. Keep it that way unless a change is discussed first.

## Making changes

1. Create a branch from `main`.
2. Keep changes focused and avoid unrelated formatting churn.
3. Do not change user-facing behavior unless the change is part of the agreed scope.
4. Run the checks before committing:

```powershell
npm run lint
npm run format
```

`npm run format` rewrites files with Prettier. Review the diff after running it.

5. If your change affects packaging, run `npm run build` and check that both the portable executable and NSIS installer are produced in `dist/`.
6. If your change affects the UI or Windows helpers, test the app manually: hover open and collapse, switch tabs, change theme and idle mode, switch English/Arabic, and quit from the tray.

## Commit messages

Use short, imperative messages with a conventional prefix where it fits:

- `feat: ...` for user-visible additions
- `fix: ...` for bug fixes
- `docs: ...` for documentation
- `chore: ...` for repository maintenance
- `build: ...` for packaging and tooling
- `ci: ...` for workflows

Keep commits small and reviewable. Do not commit `node_modules/`, `dist/`, logs, `.env` files, local state dumps, or personal paths.

## Pull requests

- Describe what changed and why.
- Link related issues.
- List the checks you ran.
- Include screenshots or a short capture for visual changes.
- Update `CHANGELOG.md` under `Unreleased` when the change is notable.
- Keep PRs focused; split refactors from behavior changes when practical.

By contributing, you agree that your contributions are licensed under the MIT License (see [LICENSE](LICENSE)).
