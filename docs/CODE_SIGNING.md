# Code Signing

Snotch release builds are **unsigned unless signing secrets are configured**. Windows SmartScreen and some antivirus products may warn on first run. Signing is optional and requires either a free certificate from the SignPath Foundation (for open-source projects) or a commercial Authenticode certificate.

## Reality check: what signing does and does not fix

- Signing proves the installer was produced by the certificate holder and was not modified after signing.
- A **new** certificate starts with no SmartScreen reputation. Warnings can continue until Microsoft and end users have seen enough signed downloads, even with a valid signature. EV certificates historically helped more than OV, but this is not a guarantee.
- Signing does not replace scanning. Always upload the final installer to VirusTotal and report false positives to Microsoft.
- Signing must happen **before** Tauri creates the updater `.sig` file. The `.sig` is a signature over the final installer bytes; signing the installer afterwards invalidates it and makes the in-app updater reject the download.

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
4. Store `SIGNPATH_API_TOKEN` as a repository secret and the organization/project/policy slugs as repository variables or secrets. Never commit the token or certificate material.
5. Add a signing job or workflow after the build step (upload the unsigned installer artifact, submit a SignPath signing request, download the signed installer). Example step shape, to be adjusted to the slugs SignPath provides:

   ```yaml
   - name: Submit SignPath signing request
     if: ${{ vars.SIGNPATH_PROJECT_SLUG != '' }}
     uses: signpath/github-action-submit-signing-request@v1
     with:
       api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
       organization-id: ${{ vars.SIGNPATH_ORGANIZATION_ID }}
       project-slug: ${{ vars.SIGNPATH_PROJECT_SLUG }}
       signing-policy-slug: ${{ vars.SIGNPATH_SIGNING_POLICY_SLUG }}
       github-artifact-id: ${{ steps.upload-unsigned.outputs.artifact-id }}
       wait-for-completion: true
       output-artifact-directory: signed

   - name: Replace installer with the signed copy and re-sign the updater payload
     shell: pwsh
     run: |
       $installer = Get-ChildItem src-tauri\target\release\bundle\nsis\*.exe | Select-Object -First 1
       Copy-Item (Get-ChildItem signed\*.exe | Select-Object -First 1) $installer.FullName -Force
       npx tauri signer sign --app-version $version $installer.FullName
   ```

   `npx tauri signer sign` rewrites `<installer>.exe.sig` over the signed bytes using `TAURI_SIGNING_PRIVATE_KEY`, so `latest.json` must be generated **after** this step. If the SignPath-signed artifact is a `.nsis.zip` updater payload instead, replace that archive and re-sign the archive the same way.

6. Keep the no-op fallback: when the SignPath secrets are absent, publish unsigned.

## Option B: Trusted Authenticode certificate (implemented)

1. Buy a code-signing certificate (OV or EV) from a CA. The certificate must be exportable as PFX (or use a hardware/cloud signing service with `signtool`).
2. Base64-encode the PFX and store it as `WINDOWS_CERT_PFX_BASE64`; store its password as `WINDOWS_CERT_PFX_PASSWORD`.
3. Tauri runs `scripts/sign-windows.mjs` through `bundle.windows.signCommand` **inside** `npm run tauri:build`. The script decodes the PFX to a temporary file, signs the binary with `signtool` (SHA-256, DigiCert timestamp), and deletes the temporary PFX. Without the secret it logs a no-op and exits successfully, so local and fork builds stay unsigned.
4. Because signing happens while Tauri bundles, the NSIS installer is already signed when Tauri writes the updater `.sig`. Do **not** add a post-build `signtool` step—it would change the installer after the `.sig` was generated.
5. The release and manual sign workflows both pass the PFX secrets to the build step and then check `Get-AuthenticodeSignature` (`Status` must be `Valid`). Without secrets, the check is a no-op and the unsigned installer is published.
6. Verify locally with:

   ```powershell
   Get-AuthenticodeSignature .\Snotch_2.0.0_x64-setup.exe | Format-List
   ```

7. Remember the SmartScreen reputation caveat above.

## Secrets and variables summary

| Name                                 | Purpose                                          | Required             |
| ------------------------------------ | ------------------------------------------------ | -------------------- |
| `TAURI_SIGNING_PRIVATE_KEY`          | Signs updater artifacts (`latest.json` payloads) | For updater releases |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Password for the updater key                     | For updater releases |
| `WINDOWS_CERT_PFX_BASE64`            | Authenticode certificate (PFX)                   | Optional             |
| `WINDOWS_CERT_PFX_PASSWORD`          | PFX password                                     | Optional             |
| `SIGNPATH_API_TOKEN`                 | SignPath signing request token                   | Optional (Option A)  |
| `SIGNPATH_ORGANIZATION_ID`           | SignPath organization id (variable)              | Optional (Option A)  |
| `SIGNPATH_PROJECT_SLUG`              | SignPath project slug (variable)                 | Optional (Option A)  |
| `SIGNPATH_SIGNING_POLICY_SLUG`       | SignPath signing policy slug (variable)          | Optional (Option A)  |

The updater private key lives outside the repository (currently `%USERPROFILE%\.tauri\snotch.key`); only the public key is committed in `src-tauri/tauri.conf.json`.
