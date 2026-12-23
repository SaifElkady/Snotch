# Contributing to Snotch

Thanks for taking the time to improve Snotch. This project is a Windows desktop app built with Tauri 2 and Rust, so most development and testing happens on Windows 10 or 11.

## Before you start

- Search existing issues and pull requests to avoid duplicates.
- For larger changes, open a feature request or draft issue first so the approach can be discussed.
- For security reports, do **not** open a public issue. Follow [SECURITY.md](SECURITY.md).

## Development setup

Requirements:

- Windows 10 or 11
- Node.js 18.18 or newer and npm
- Rust toolchain (stable) with the MSVC target
- WebView2 runtime (bundled with Windows 11, installable on Windows 10)

```powershell
npm ci
npm run tauri:dev
```

`npm run tauri:dev` builds the Rust backend and launches the app in a Tauri window. The app creates a tray icon; use the tray menu to quit it while testing.

## Project layout

- `src/index.html`, `src/styles.css` - renderer shell and styles.
- `src/js/bridge.js`, `src/js/core.js`, `src/js/views.js`, `src/js/app.js` - renderer scripts loaded in that order: typed Tauri bridge, state/helpers (including offline prayer calculation), view templates/drawing, interactions and boot.
- `src-tauri/` - Rust backend: window/tray setup, native commands (media, stats, clipboard, input/tools, location, recorder, updater) and configuration.
- `src/fonts/`, `src/assets/`, `src/vendor/fontawesome/` - bundled fonts, app icons, and the subsetted Font Awesome CSS/fonts; licenses are in `src/fonts/` and `THIRD_PARTY_NOTICES.md`.
- `docs/` - migration notes, parity checklist, signing/release docs, and screenshots/GIF for the README.

The renderer has no bundler: `src/index.html` loads the subsetted Font Awesome stylesheet from `src/vendor/fontawesome/`, `src/styles.css`, and the four JavaScript files directly. Keep it that way unless a change is discussed first. If you add an icon class, run `npm run subset:fa` to refresh the vendored subset (`test/renderer.test.mjs` fails if an icon is missing).

## Making changes

1. Create a branch from `main`.
2. Keep changes focused and avoid unrelated formatting churn.
3. Do not change user-facing behavior unless the change is part of the agreed scope.
4. Run the checks before committing:

```powershell
npm run lint
npm run format:check
npm run test:renderer
npm run check:source
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

`npm run format` rewrites files with Prettier. Review the diff after running it.

5. If your change affects packaging, run `npm run tauri:build` and check the installer produced under `src-tauri/target/release/bundle/`.
6. If your change affects the UI or native commands, test the app manually: hover open and collapse, switch tabs, change theme and idle mode, switch English/Arabic, and quit from the tray.

## Commit messages

Use short, imperative messages with a conventional prefix where it fits:

- `feat: ...` for user-visible additions
- `fix: ...` for bug fixes
- `docs: ...` for documentation
- `chore: ...` for repository maintenance
- `build: ...` for packaging and tooling
- `ci: ...` for workflows

Keep commits small and reviewable. Do not commit `node_modules/`, `target/`, logs, `.env` files, local state dumps, or personal paths.

## Pull requests

- Describe what changed and why.
- Link related issues.
- List the checks you ran.
- Include screenshots or a short capture for visual changes.
- Update `CHANGELOG.md` under `Unreleased` when the change is notable.
- Keep PRs focused; split refactors from behavior changes when practical.

By contributing, you agree that your contributions are licensed under the MIT License (see [LICENSE](LICENSE)).
