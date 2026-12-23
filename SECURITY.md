# Security policy

## Reporting a vulnerability

Please report security problems privately through
[GitHub's private vulnerability reporting](https://github.com/Are1V/reelsmith/security/advisories/new),
not in a public issue. You'll get an answer within a week, and a fix or a plan soon after.

## How Reelsmith is built to be safe

Reelsmith is a static website plus an Android wrapper around it. There is no Reelsmith server and no
account system, so there is no user database to breach.

- **Your media stays on your device.** Video and audio are decoded, transcribed and rendered in the
  browser. Nothing is uploaded. Transcripts and edits are kept in the browser's IndexedDB.
- **Content Security Policy.** Every page ships a strict CSP (see `vite.config.ts`): scripts only from
  the site itself (plus WebAssembly), network access only to Hugging Face (to download the speech model)
  and Lemon Squeezy (to check license keys), no plugins, no frames, no form posts to other sites.
- **No third-party code at runtime.** The speech engine (ONNX Runtime) is bundled and served from the
  site rather than a CDN. Optional analytics, when the site owner turns it on, is the only exception and
  is added to the CSP explicitly.
- **Supply chain.** GitHub Actions are pinned to full commit SHAs, `npm audit` gates every deploy,
  Dependabot proposes updates weekly, and the Android build checks the Gradle wrapper's integrity.
- **Android app signing.** The release key never enters the repository: CI decodes it from encrypted
  secrets, and each build is checked against the certificate fingerprint the website's
  `assetlinks.json` trusts.

## Known limits

- **Pro is unlocked on trust.** The code is open source, so the license check in the browser can be
  bypassed by someone who edits it. This is a deliberate trade-off (see the README).
- **Headers.** GitHub Pages can't send custom headers, so the CSP is a `<meta>` tag, which can't set
  `frame-ancestors`. The app has no logged-in actions worth clickjacking, but if you host it yourself,
  also send `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and
  `Strict-Transport-Security`.
