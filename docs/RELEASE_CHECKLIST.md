# Release Checklist

Manual steps for a Snotch release. Nothing is pushed, tagged, or published without the maintainer's explicit approval.

## Before tagging

- [ ] All phase work merged to `main`; `docs/PARITY_CHECKLIST.md` reviewed.
- [ ] Version bumped consistently (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`).
- [ ] `CHANGELOG.md` updated under `Unreleased`.
- [ ] `npm run lint`, `npm run format:check`, `npm run test:renderer`, `npm run check:source` pass.
- [ ] `cargo fmt --manifest-path src-tauri/Cargo.toml --check` passes.
- [ ] `cargo test --manifest-path src-tauri/Cargo.toml --lib` passes (the ignored capture test may be run manually on a desktop).
- [ ] App smoke-tested from `npm run tauri:dev`: hover/click-through, tabs, media, prayer, clipboard, tools, recorder, radio, settings, tray quit.
- [ ] README screenshots/GIF in `docs/` still match the UI.

## Build

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.tauri\snotch.key" -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "<password>"
# Optional Authenticode certificate (see CODE_SIGNING.md):
# $env:WINDOWS_CERT_PFX_BASE64 = "<base64 PFX>"
# $env:WINDOWS_CERT_PFX_PASSWORD = "<password>"
npm run tauri:build
```

Outputs under `src-tauri/target/release/bundle/nsis/`:

- `Snotch_<version>_x64-setup.exe` – NSIS installer
- `Snotch_<version>_x64-setup.exe.sig` – updater signature (Tauri writes the signature next to the updater artifact; some Tauri versions emit `*.nsis.zip` + `*.nsis.zip.sig` instead)
- `Snotch_<version>_x64-setup.nsis.zip` – updater payload when produced by the CLI

With `WINDOWS_CERT_PFX_BASE64` set, Authenticode signing runs inside `npm run tauri:build` through `scripts/sign-windows.mjs` (Tauri `signCommand`), before the updater `.sig` file is written.

## Scan and report

- [ ] Upload the final installer to VirusTotal (<https://www.virustotal.com>) and record the result. Do not automate uploads with a stored API key.
- [ ] If Microsoft Defender flags it, submit a false-positive report at <https://www.microsoft.com/en-us/wdsi/filesubmission>.
- [ ] Optionally check with other scanners; a couple of engine heuristics on unsigned NSIS installers is common.

## Sign

See [CODE_SIGNING.md](CODE_SIGNING.md).

- [ ] Trusted certificate: set `WINDOWS_CERT_PFX_BASE64` / `WINDOWS_CERT_PFX_PASSWORD`; the release workflow passes them to the build and fails if `Get-AuthenticodeSignature` is not `Valid`.
- [ ] SignPath: after approval, add the SignPath signing step, then re-sign the updater artifact with `npx tauri signer sign` **before** generating `latest.json` (see CODE_SIGNING.md Option A).
- [ ] Never run `signtool` after Tauri generated `.sig` unless the updater signature is regenerated afterwards.
- [ ] Remember that SmartScreen reputation may still warn for a new certificate.

## Publish (requires approval)

- [ ] Create a tag `v<version>` and push it only after approval.
- [ ] The GitHub Actions release workflow (`.github/workflows/release.yml`) runs lint/format/Rust fmt checks and tests, builds Tauri bundles, verifies any configured Authenticode signature, uploads artifacts, generates `latest.json` (version, notes, UTC date, updater signature, download URL), and creates the GitHub release with `latest.json` attached.
- [ ] Confirm `latest.json` points at the exact updater artifact whose `.sig` it embeds and that the signature verifies against the committed public key.
- [ ] Verify the update flow once with an older installed build: **Settings → Check for updates → Download update → Restart now**. Installation happens only after **Restart now**.
