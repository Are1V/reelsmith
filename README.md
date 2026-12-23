<div align="center">

<img src="public/icons/icon.svg" width="96" alt="Reelsmith logo" />

# Reelsmith

**Long video in. Viral clips out. 100% in your browser.**

Free AI subtitles, animated captions and vertical clips, with no uploads, no watermark and no limits.
Whisper runs on *your* GPU via WebGPU; video is cut and encoded locally with WebCodecs.

[**Open Reelsmith**](https://are1v.github.io/reelsmith/) · [Android app](https://github.com/Are1V/reelsmith/releases/latest/download/Reelsmith.apk) · [iPhone](#on-your-phone-and-computer) · [Features](#features) · [Security](#security) · [Selling Pro](#selling-pro)

<img src="docs/workspace.png" alt="Reelsmith editor: transcript, Hook Radar and live 9:16 preview" width="900" />

</div>

## Why

Clip tools like Opus Clip, VEED and Descript charge $15–30 a month, watermark the free tier, cap your minutes and
make you upload your footage to their servers. With WebGPU, none of that is necessary anymore: a modern laptop can run
speech recognition and video encoding itself. Reelsmith is what that looks like.

| | Typical paid clip tools | **Reelsmith** |
|---|---|---|
| Price | $15–30 / month | **Free** (optional Pro) |
| Where the AI runs | Their servers | **Your device** |
| Watermark on free plan | Yes | **Never** |
| Uploads your video | Yes | **Never**: nothing leaves your device |
| Length / minute limits | Yes | **None** |
| Right-to-left captions (Arabic, Persian, Urdu, Pashto, Hebrew) | Often broken | **Native** |
| Works offline after first load | No | **Yes** |
| Server cost to run | $$$ | **$0**, a static site |

## Features

- **Hook Radar**: an explainable "virality" heatmap over your video. Every sentence is scored on vocal energy,
  speaking pace and hook language (questions, numbers, curiosity words, direct address). It then assembles the
  best 15–60 s clips, weighting the opening line double, and tells you *why* each was picked. No LLM and
  no extra download, so it runs in milliseconds.
- **Edit by text**: drag across words in the transcript to define a clip. Click a word to seek; double-click to fix it.
  Fine-tune with ± nudges or the <kbd>I</kbd> / <kbd>O</kbd> keys (press <kbd>?</kbd> for all shortcuts). Full undo/redo
  (<kbd>Ctrl</kbd>+<kbd>Z</kbd>).
- **Jump cuts**: one switch removes long pauses, another removes "um"/"uh". In "Cut words" mode, click any word to cut it.
  The preview skips the cuts live, captions drop the removed words, and the export splices audio with short fades so
  cuts don't click.
- **Audiograms**: audio-only files (podcasts, voice notes) export as an animated video: gradient background,
  cover art, a waveform that reacts to the voice, and captions.
- **Headline & progress bar**: the bold title (auto-suggested from the clip's hook line) and the progress bar that
  keep viewers watching. Pro adds your logo, remembered across projects.
- **Import subtitles**: already have an `.srt`/`.vtt`? Load it instead of transcribing.
- **One-click reframe**: 9:16, 1:1, 4:5 or 16:9. Drag the crop window on the source to choose the framing.
- **8 animated caption styles**: karaoke, highlighter, one-word pop, neon, reveal, bubble… Drag the captions anywhere
  on the preview (they snap to the centre) and resize them from the corner handle or with a pinch, like in a video
  editor. Highlight colour and caps too. The preview and the export use the *same* canvas renderer, so what you see is
  exactly what you get.
- **Translate the captions** into any of 59 languages, on the device: Chrome's built-in translator when it covers the
  pair, otherwise Meta's [NLLB-200](https://huggingface.co/facebook/nllb-200-distilled-600M) model (a one-time ~900 MB
  download, then offline), which includes Dari, Pashto, Persian, Urdu, Arabic and Kurdish. Translated words follow the
  speaker's voice (and survive jump cuts), every sentence can be edited, and `.srt` / `.vtt` files export in the new
  language.
- **90+ languages + translation to English**, with correct right-to-left layout and Arabic-script shaping
  (bundled [Vazirmatn](https://github.com/rastikerdar/vazirmatn) font).
- **Exports**: MP4 (H.264 + AAC) with burned-in captions, plus `.srt`, `.vtt` and `.txt`. On phones, a share
  button sends the clip straight to TikTok, Instagram and other apps.
- **Batch export** every Hook Radar clip in one click (Pro), with cancel at any time.
- **Autosave**: transcripts and edits are saved in your browser (IndexedDB). Re-open the same video and you're
  back where you left off. Only text is stored, never the video.
- **Works offline** after the first run: a service worker caches the app, and Transcribe caches the model.
- **Post kit**: a ready-to-paste title, caption and hashtags for TikTok, Reels and Shorts, written from what was
  actually said in the clip. Hashtags are the clip's most distinctive words and phrases (TF-IDF against the rest of the
  video), so they work in any language, Persian and Arabic included. No LLM and nothing invented. Batch exports get a
  post-kit file for every clip.
- **Safe-zone guides**: overlays where TikTok, Reels and Shorts draw their buttons and text, with a one-click fix
  when your captions would end up underneath. Preview only, never exported.
- **A real app**: installs on Windows, Mac, Linux, ChromeOS, Android, iPhone and iPad. Once installed, video files
  get an "Open with Reelsmith" option on the desktop, and phones can share a video from the gallery straight into the
  editor.
- **Private**: no backend and no account. No analytics either, unless the site owner turns on a cookieless provider
  (see [Analytics](#analytics-optional)), and even then never file names or transcripts. See [Security](#security).

<p align="center"><img src="docs/caption-styles.png" alt="All caption styles in English, Persian and Arabic" width="900" /></p>

### Why there's no "paste a YouTube link"

YouTube's terms don't allow other apps to download its videos, Apple's App Store guideline 5.2.3 rejects apps that
download from YouTube, and Google Play removes them. It would also need a paid server that YouTube keeps blocking.
Reelsmith works with your own files instead: if the video is yours, download it from YouTube Studio
(Content → Options → Download) and open it. Pasting a YouTube link into Reelsmith shows these steps.

## How it works

```
 your video file
      │
      ├─► AudioContext ──► 16 kHz mono ──► energy envelope ──► silence-aware 30 s windows
      │                                                              │
      │                                Web Worker: Whisper (transformers.js, WebGPU → WASM fallback)
      │                                                              │ word-level timestamps, streamed live
      │                                                              ▼
      │                         transcript ──► caption lines ──► Hook Radar (energy · pace · hook words)
      │                                │
      │                     jump cuts: kept segments (pauses, fillers, hand-cut words removed)
      │                                │
      └─► Mediabunny (WebCodecs): decode each segment ─► crop ─► draw captions, headline, logo, progress
                                       (or an audiogram for audio files) ─► re-time ─► H.264/AAC MP4
```

| File | What it does |
|---|---|
| [`src/lib/transcribe.worker.ts`](src/lib/transcribe.worker.ts) | Whisper in a worker; WebGPU with WASM fallback; word timestamps, with a segment-interpolation fallback |
| [`src/lib/audio.ts`](src/lib/audio.ts) | Decoding, loudness envelope, windows that cut at silence so words aren't chopped, silent-window skipping (Whisper hallucinates on silence) |
| [`src/lib/hookRadar.ts`](src/lib/hookRadar.ts) | Sentence scoring, heatmap and clip suggestion |
| [`src/lib/captions.ts`](src/lib/captions.ts) | Canvas caption renderer (styles, karaoke, pop animation, RTL, emoji) |
| [`src/lib/cuts.ts`](src/lib/cuts.ts) | Jump cuts: which segments survive pause, filler and hand-cut removal, and timeline mapping |
| [`src/lib/scene.ts`](src/lib/scene.ts) | Audiogram, headline, progress bar and logo, shared by preview and export |
| [`src/lib/exporter.ts`](src/lib/exporter.ts) | Segment-by-segment decode → crop → overlay → encode via Mediabunny, with sample-accurate audio splicing; WASM AAC fallback |
| [`src/lib/history.ts`](src/lib/history.ts) | Undo/redo |
| [`src/lib/projects.ts`](src/lib/projects.ts) | Transcript autosave/restore in IndexedDB |
| [`src/lib/translate.ts`](src/lib/translate.ts) | Caption translation: sentences, engine choice, words timed to the voice |
| [`src/lib/translate.worker.ts`](src/lib/translate.worker.ts) | NLLB-200 in a worker (on the device) |
| [`src/lib/languages.ts`](src/lib/languages.ts) | The 59 translation languages and a guess of the spoken one |
| [`src/lib/postKit.ts`](src/lib/postKit.ts) | Post kit: hook, supporting line and TF-IDF hashtags (phrases, names, RTL) per platform |
| [`src/lib/safeZones.ts`](src/lib/safeZones.ts) | TikTok / Reels / Shorts UI zones, drawn over the preview |
| [`public/sw.js`](public/sw.js) | Offline service worker and the share target (production builds only) |
| [`src/lib/inbox.ts`](src/lib/inbox.ts) | Files arriving from the OS: "Share → Reelsmith" and "Open with Reelsmith" |
| [`src/lib/install.ts`](src/lib/install.ts) | The Install button (and Add to Home Screen steps on iOS) |
| [`android/`](android/) | The Android app (Trusted Web Activity), built and signed by CI |
| [`vite.config.ts`](vite.config.ts) | Build settings, the Content-Security-Policy and launch-screen tags |
| [`src/config.ts`](src/config.ts) | Site settings and the Pro plans |
| [`src/lib/pro.ts`](src/lib/pro.ts) | Optional Pro license check via Lemon Squeezy's public License API |
| [`src/lib/analytics.ts`](src/lib/analytics.ts) | Optional cookieless usage counts (Plausible or Umami) |

**Models** (downloaded once from Hugging Face, then cached by the browser):
`onnx-community/whisper-{tiny,base,small}_timestamped`, about 40 / 80 / 250 MB.

## Speed on phones and computers without a strong GPU

- **With a GPU** (WebGPU: Chrome/Edge on most computers, Android 12+ phones, iPhone and iPad on iOS 26) the AI runs
  on the graphics chip.
- **Without one** it runs on the processor, using **several cores**. GitHub Pages can't send the cross-origin
  isolation headers that multi-core WebAssembly needs, so the service worker adds them (`public/sw.js`); on a first
  visit the page reloads once, before anything is started.
- **Audio is decoded as a stream** (Mediabunny) instead of loading the whole file, so long videos fit in a phone's
  memory.
- Phones start on the **Fast** model (40 MB). Translation's NLLB model (900 MB) is best on a computer.

Measured on one fast processor core per thread, 66 s of speech, model already downloaded:

| | Before (one core) | Now (multi-core) |
|---|---|---|
| Fast model | 6.1 s | 3.5 s |
| Balanced model | 10.5 s | 5.0 s |

| Decoding a 2 h 45 min, 1.9 GB recording | Peak memory |
|---|---|
| Before (whole file at once) | about 10 GB |
| Now (streamed) | about 1.1 GB |

Budget phone cores are roughly 6–10× slower than a desktop core, so expect around 20–40 s per minute of speech with
the Fast model when the phone has no usable GPU (about twice that before multi-core). Mid-range phones take about
10 seconds per minute. Export uses the phone's hardware video encoder and is fast everywhere.

## Browser support

| Browser | Transcription | Export |
|---|---|---|
| Chrome / Edge (desktop) | ⚡ GPU (WebGPU) | ✅ |
| Safari 26+ | ⚡ GPU (WebGPU) | ✅ |
| Firefox | CPU (WASM), slower | ✅ |
| Phones | Works on recent devices, slowly | ✅ |

Practical file-size limit is whatever your browser can hold in memory (usually ~2 GB).

## On your phone and computer

| Device | How to install | What you get |
|---|---|---|
| **Android** | [Download Reelsmith.apk](https://github.com/Are1V/reelsmith/releases/latest/download/Reelsmith.apk) and open it (or **Install app** in Chrome) | A real app with its own icon and splash screen; **Share → Reelsmith** from the gallery or camera; **Open with → Reelsmith** for video files |
| **iPhone, iPad** | Safari: **Share → Add to Home Screen** | Full-screen app with its own icon and launch screen; exported clips save straight to Photos through the share sheet |
| **Windows, Mac, Linux, ChromeOS** | Chrome or Edge: **Install app** in the header, or the install icon in the address bar | Its own window; **Open with → Reelsmith** for video and audio files |

On phones the editor works like a native app: one part at a time (**Edit**, **Style**, **Export**) from a bottom tab
bar, touch selection in the transcript (tap the first word of a clip, then the last), and the lighter speech model by
default.

### The Android app

[`android/`](android/) is a [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity)
generated with Google's [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap): a small native app that runs the
site full screen in Chrome, so it gets the same GPU speech recognition, video export and offline mode as the website,
and every website update reaches the app instantly. The domain is verified through
`https://are1v.github.io/.well-known/assetlinks.json` (served from the
[`Are1V.github.io`](https://github.com/Are1V/Are1V.github.io) repository), which is what hides the browser bar.

**Releasing:** push a tag such as `v1.1.0`. [`.github/workflows/android.yml`](.github/workflows/android.yml) builds,
signs and verifies the app, then attaches `Reelsmith.apk` (direct install) and `Reelsmith.aab` (Google Play) to a GitHub
Release. The website's download button always points to the latest one.

**Signing key:** the upload key lives outside the repository, in `~/reelsmith-android-signing/` on the machine that
created it, and in these encrypted repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and
`ANDROID_KEY_PASSWORD`. The repository variables `ANDROID_KEY_ALIAS` and `ANDROID_CERT_SHA256` hold its alias and
fingerprint, and every build is checked against the fingerprint. **Back the key up somewhere safe**: Android only installs updates signed with the
same key.

**Google Play:** create a developer account (a one-time $25), make an app with the package name
`io.github.are1v.reelsmith`, upload `Reelsmith.aab`, and turn on Play App Signing. Play then re-signs the app with its
own key, so add that key's SHA-256 fingerprint (Play Console → App integrity) to `assetlinks.json` next to the current
one. Set the repository variable `VITE_PLAY_STORE_URL` to the listing, and the site shows "Get it on Google Play".

### iPhone in the App Store

Apple only lets apps reach iPhones through the App Store, which needs an Apple Developer membership ($99 a year) and a
Mac with Xcode. Until then, Add to Home Screen gives a full-screen app with an icon and launch screen, no store needed.
When you're ready, [PWABuilder](https://www.pwabuilder.com/) generates the Xcode project from the live site.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

## Tests

```bash
npm test                          # unit tests (Vitest): cuts, subtitles, Hook Radar, geometry, audio, undo…
npm run test:e2e                  # browser tests (Playwright + Google Chrome) against the production build
E2E_WHISPER=1 npm run test:e2e    # also transcribe real speech with Whisper (downloads ~40 MB)
E2E_TRANSLATE=1 npm run test:e2e  # also translate with the NLLB-200 model (downloads ~900 MB)
```

The browser tests generate their own media (voiced bursts with known pauses and an "um"), then check the
**exported files themselves**: frame size, duration, audio/video sync, and that no pause longer than 0.6 s survives
jump cuts. They also cover audiograms, undo/redo, autosave restore, the legal pages, the Pro dialog, the post kit
(including copying to the clipboard), safe-zone warnings, the manifest and installability, the share target, "Open with"
and the iPhone install steps. CI runs everything before each deploy.

Brand and store images are generated, not drawn by hand:

```bash
npm run brand          # logo → favicon.svg/.ico, app icons (incl. maskable + Apple), og.png social card
npm run store-assets   # real screenshots of the app for the install dialog, and docs/workspace.png
```

## Deploy for free (GitHub Pages)

1. Push this repo to GitHub.
2. **Settings → Pages → Source: GitHub Actions.**
3. Push to `main`; [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs the tests, builds and publishes it.
   The site's address (for link previews) and the app's GitHub link are set automatically.
4. Optional: add a `VITE_CONTACT_EMAIL` repository variable. It's shown on the Privacy / Terms / Refunds page,
   which otherwise points people to GitHub issues.
5. Optional: a custom domain (Settings → Pages) looks more trustworthy, and helps search ranking and store listings.

The build is fully static, with relative paths, so it also works on Netlify or any static host. (Cloudflare Pages caps
files at 25 MB, and the ONNX Runtime WASM file is ~27 MB.)

## Security

Reelsmith has no server and no accounts, so the main risks are the code that runs in your browser and the supply chain
that builds it. In short (details in [SECURITY.md](SECURITY.md)):

- A strict **Content-Security-Policy**: only the site's own scripts (and WebAssembly) run, and the page can only talk to
  Hugging Face (to download the speech model) and Lemon Squeezy (license checks). The browser tests fail on any violation.
- **No third-party code at runtime**: the speech engine (ONNX Runtime) is bundled and served by the site, not a CDN.
- **Supply chain**: GitHub Actions pinned to commit SHAs, `npm audit` gating every deploy, Dependabot updates, and
  Gradle wrapper validation for the Android build.
- **Android signing** keys only ever exist in encrypted CI secrets and your backup, and each build is checked against the
  published fingerprint.

Report vulnerabilities privately through [GitHub security advisories](https://github.com/Are1V/reelsmith/security/advisories/new).

## Selling Pro

Everything that matters is free, including jump cuts, audiograms, headlines and the post kit. Pro unlocks 5 extra
caption styles, custom highlight colours, 1080p export, all Hook Radar suggestions, batch export (with a post kit per
clip), your logo and auto-emoji. Three plans: **Monthly ($9)**, **Yearly ($49, the default)** and **Lifetime ($79)**.
Until a checkout link is set, the site shows Pro as "coming soon", so it's safe to deploy first and sell later.

1. Create a store on [Lemon Squeezy](https://www.lemonsqueezy.com/). It's the merchant of record, so it handles VAT and
   sales tax worldwide. Check that it pays out to your country.
2. Create one product, **Reelsmith Pro**, with **license keys** turned on (an activation limit of 3–5 is fair), and three
   variants: monthly subscription, yearly subscription, and a single payment for Lifetime.
3. In GitHub **Settings → Secrets and variables → Actions → Variables**, add:

   | Variable | Value |
   |---|---|
   | `VITE_CHECKOUT_MONTHLY`, `VITE_CHECKOUT_YEARLY`, `VITE_CHECKOUT_LIFETIME` | Each variant's checkout link (Share → Copy link). Plans without a link are hidden. |
   | `VITE_LS_STORE_ID` | Your store ID: keys from other stores are rejected |
   | `VITE_LS_PRODUCT_IDS` | Optional: your Pro product ID(s), comma-separated, so keys for anything else you sell don't unlock Pro |
   | `VITE_PRICE_MONTHLY`, `VITE_PRICE_YEARLY`, `VITE_PRICE_LIFETIME` | Optional: prices as shown on the site, if not $9 / $49 / $79. The yearly "Save x%" badge is worked out from them. |

4. Re-run the deploy workflow (Actions → Deploy to GitHub Pages → Run workflow). Locally, copy `.env.example` to
   `.env`. In `npm run dev` there's also a "Dev mode: unlock Pro" button.
5. Buyers get their license key by email and paste it into the Pro dialog. Subscriptions that end stop validating, and
   the app turns Pro off at its next weekly check.
6. Payment providers require a privacy policy, terms and a refund policy. They're built in at `#privacy`, `#terms`
   and `#refunds` (see [`src/components/Legal.tsx`](src/components/Legal.tsx)). Read them and adjust to your situation.

Link straight to the Pro dialog from posts and emails with `https://<your-site>/#pro`, or to the plans with `#pricing`.
A link like `https://<your-site>/#license=<key>` activates a key in one tap, which is handy on phones; the key is
removed from the address bar straight away.

### Demo key (for testing and app-store reviewers)

A demo key unlocks every Pro feature without a purchase, on any device: type it in the Pro dialog under
**Have a license or demo key?**, or open the `#license=` link. The site only stores the key's SHA-256, so the key
itself stays private even though the code is public. It's checked on the device, never sent anywhere.

```bash
KEY="RS-DEMO-$(openssl rand -hex 10 | tr a-f A-F)"   # keep this somewhere safe
printf %s "$KEY" | sha256sum | cut -d' ' -f1 | gh variable set VITE_DEMO_KEY_SHA256 -R <owner>/<repo>
gh workflow run deploy.yml -R <owner>/<repo>          # rebuild the site with it
```

To switch a key off, set a new one or delete the variable and redeploy: every device using the old key drops back to
free on its next visit. Give the key to Google Play or App Store reviewers in the "app access" section of your listing.

> Honest note: this is open source, so the license check can be bypassed by anyone who edits the code.
> That's by design. Pro is priced so that supporting the project is easier than patching it.

## Analytics (optional)

To see where people drop off (opened a file → transcribed → exported → opened Pro → clicked checkout), set **one** of:

- `VITE_PLAUSIBLE_DOMAIN`: your site's domain in [Plausible](https://plausible.io/) (optional `VITE_PLAUSIBLE_SRC` for a self-hosted script), or
- `VITE_UMAMI_WEBSITE_ID`: your [Umami](https://umami.is/) website ID (optional `VITE_UMAMI_SRC`).

Both are cookieless. Reelsmith sends only anonymous events such as `File opened`, `Transcribe finished`, `Export`,
`Pro opened` (with which locked feature was clicked), `Checkout clicked`, `Post kit copied` and `App installed`, never
file names, transcripts or anything typed. The privacy page updates itself to say so. With neither set, nothing is sent.

## Roadmap

- [x] Silence & filler-word removal with jump cuts
- [x] Audiograms for audio-only files
- [x] Headline, progress bar and logo overlay
- [x] Undo/redo for transcript edits
- [x] Import existing subtitles
- [x] Post kit: titles, captions and hashtags per platform
- [x] Safe-zone guides for TikTok, Reels and Shorts
- [x] Installable app: "Open with" on desktop, "Share to" on Android
- [x] Monthly, yearly and lifetime Pro plans
- [x] Android app (signed APK, Play-ready bundle) and an iPhone home-screen app
- [ ] Google Play and App Store listings
- [ ] Face-tracking auto-reframe (MediaPipe)
- [ ] Multilingual subtitle translation (beyond → English)
- [ ] Optional in-browser LLM (WebLLM) to title clips and write hooks
- [ ] Custom caption fonts
- [ ] Hook Radar lexicons for more languages

## Contributing

PRs welcome, especially new caption styles (add an entry to `STYLES` in `src/lib/captions.ts`), Hook Radar word
lists for your language, and browser-compatibility fixes.

## Credits

[Whisper](https://github.com/openai/whisper) · [Transformers.js](https://github.com/huggingface/transformers.js) ·
[Mediabunny](https://mediabunny.dev) · [Anton](https://fonts.google.com/specimen/Anton), [Inter](https://rsms.me/inter/),
[Vazirmatn](https://github.com/rastikerdar/vazirmatn) (SIL OFL)

MIT License
