# Release Checklist

Manual steps for a Snotch release. Nothing is pushed, tagged, or published without the maintainer's explicit approval.

## Before tagging

- [ ] All phase work merged to `main`; `docs/PARITY_CHECKLIST.md` reviewed.
- [ ] Version bumped consistently (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`).
- [ ] `CHANGELOG.md` updated under `Unreleased`.
- [ ] `npm run lint`, `npm run format:check`, `npm run test:renderer`, `npm run check:source` pass.
- [ ] `cargo test --manifest-path src-tauri/Cargo.toml --lib` passes (the ignored capture test may be run manually on a desktop).
- [ ] App smoke-tested from `npm run tauri:dev`: hover/click-through, tabs, media, prayer, clipboard, tools, recorder, radio, settings, tray quit.

## Build

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.tauri\snotch.key" -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "<password>"
npm run tauri:build
```

Outputs under `src-tauri/target/release/bundle/nsis/`:

- `Snotch_<version>_x64-setup.exe` – NSIS installer
- `Snotch_<version>_x64-setup.nsis.zip` – updater payload
- `Snotch_<version>_x64-setup.nsis.zip.sig` – updater signature

## Scan and report

- [ ] Upload the installer to VirusTotal (<https://www.virustotal.com>) and record the result. Do not automate uploads with a stored API key.
- [ ] If Microsoft Defender flags it, submit a false-positive report at <https://www.microsoft.com/en-us/wdsi/filesubmission>.
- [ ] Optionally check with other scanners; a couple of engine heuristics on unsigned NSIS installers is common.

## Sign (optional)

See [CODE_SIGNING.md](CODE_SIGNING.md).

- [ ] Sign with SignPath or an Authenticode certificate.
- [ ] Verify `Get-AuthenticodeSignature` reports `Valid` for the final installer.
- [ ] Remember that SmartScreen reputation may still warn for a new certificate.

## Publish (requires approval)

- [ ] Create a tag `v<version>` and push it only after approval.
- [ ] Confirm the GitHub Actions release workflow produced the installer, updater zip, and `.sig`.
- [ ] Generate/attach `latest.json` with the updater signature, download URL, version, and notes (see Phase 11 docs).
- [ ] Verify the update flow once with an older installed build.
