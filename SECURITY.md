# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |
| < 1.0   | No        |

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability** (Security advisories). If private reporting is not yet enabled for the repository, contact the maintainer privately through GitHub instead.

Include:

- A description of the issue and its impact
- Steps to reproduce, or a proof of concept
- Affected version and Windows version
- Any suggested fix or mitigation

You can expect an initial acknowledgement, an assessment of the report, and credit in the release notes when a fix ships if you would like to be named.

## Scope

Snotch runs as a Windows desktop app built with Tauri 2, a Rust backend, and a local WebView2 renderer. Areas of interest include:

- Renderer isolation: Tauri capabilities, the `invoke()` bridge in `src/js/bridge.js`, and the Content Security Policy
- Clipboard handling and sensitive-content filtering in the Rust backend (`src-tauri/src/`)
- Native Rust commands (media, stats, volume, power helpers) and the data passed to them
- Local storage of tasks, notes, clipboard history, and settings
- The optional IP-based location lookup (`ipwho.is`, `ipapi.co`) and redirect handling
- Packaging and release artifacts

Out of scope: issues that require an attacker to already control the user's machine or modify local app files, and reports about third-party services' own infrastructure.

## Privacy reminder

Do not include real clipboard contents, API keys, personal paths, or other sensitive data in reports, screenshots, or logs. Redact clipboard entries and `state.json` contents before sharing.
