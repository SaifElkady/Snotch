# Code Signing

Snotch release builds are currently **unsigned**. Windows SmartScreen and some antivirus products may warn on first run. Signing is optional and requires either a free certificate from the SignPath Foundation (for open-source projects) or a commercial Authenticode certificate.

## Reality check: what signing does and does not fix

- Signing proves the installer was produced by the certificate holder and was not modified after signing.
- A **new** certificate starts with no SmartScreen reputation. Warnings can continue until Microsoft and end users have seen enough signed downloads, even with a valid signature. EV certificates historically helped more than OV, but this is not a guarantee.
- Signing does not replace scanning. Always upload the final installer to VirusTotal and report false positives to Microsoft.

## Option A: SignPath Foundation (free for open source)

SignPath offers free code signing to qualifying open-source projects. The certificate is held by SignPath, and the project submits a signing request from GitHub Actions.

1. Apply at <https://signpath.org/apply> (or via <https://signpath.io/> → Foundation).
2. Use these answers as a starting point:
   - **Project:** Snotch, an open-source Windows desktop app (Tauri 2 + Rust) that shows a notch-style island for media, prayer times, tasks, and system stats.
   - **Repository:** `https://github.com/SaifElkady/Snotch` (public, MIT licensed).
   - **License:** MIT.
   - **Build:** GitHub Actions on `windows-latest`; the release workflow builds with `npm run tauri:build` and produces an NSIS installer.
   - **What is signed:** the NSIS installer (`Snotch_<version>_x64-setup.exe`), produced from the tagged commit only.
   - **Maintainer:** Saif Elkady.
3. After approval, SignPath gives you an organization id, project slug, signing policy slug, and artifact configuration slug.
4. Store `SIGNPATH_API_TOKEN` as a repository secret and the ids/slugs as repository variables or secrets.
5. Add a signing step to the release workflow (upload the unsigned installer, request signing, download the signed result), or use SignPath's GitHub action. Keep the no-op fallback: when the token is absent, publish unsigned.
6. Never commit the token or any certificate material.

## Option B: Trusted Authenticode certificate

1. Buy a code-signing certificate (OV or EV) from a CA. The certificate must be exportable as PFX (or use a hardware/cloud signing service with `signtool`).
2. Base64-encode the PFX and store it as `WINDOWS_CERT_PFX_BASE64`; store its password as `WINDOWS_CERT_PFX_PASSWORD`.
3. The `.github/workflows/sign.yml` workflow (manual `workflow_dispatch`) builds the installer and signs it with `signtool` and a timestamp server. The release workflow has the same no-op signing step: without the secrets it publishes unsigned.
4. Verify locally or in the workflow with:
   ```powershell
   Get-AuthenticodeSignature .\Snotch_2.0.0_x64-setup.exe | Format-List
   ```
   Status should be `Valid` and the signer the certificate subject.
5. Remember the SmartScreen reputation caveat above.

## Secrets and variables summary

| Name                                 | Purpose                                          | Required             |
| ------------------------------------ | ------------------------------------------------ | -------------------- |
| `TAURI_SIGNING_PRIVATE_KEY`          | Signs updater artifacts (`latest.json` payloads) | For updater releases |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Password for the updater key                     | For updater releases |
| `WINDOWS_CERT_PFX_BASE64`            | Authenticode certificate (PFX)                   | Optional             |
| `WINDOWS_CERT_PFX_PASSWORD`          | PFX password                                     | Optional             |
| `SIGNPATH_API_TOKEN`                 | SignPath signing request token                   | Optional (Option A)  |

The updater private key lives outside the repository (currently `%USERPROFILE%\.tauri\snotch.key`); only the public key is committed in `src-tauri/tauri.conf.json`.
