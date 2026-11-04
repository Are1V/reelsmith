<div align="center">

<img src="public/favicon.svg" width="72" alt="" />

# Reelsmith

**Long video in. Viral clips out. 100% in your browser.**

Free AI subtitles, animated captions and vertical clips, with no uploads, no watermark and no limits.
Whisper runs on *your* GPU via WebGPU; video is cut and encoded locally with WebCodecs.

[**▶ Try it**](https://YOUR-USERNAME.github.io/reelsmith/) · [Features](#features) · [How it works](#how-it-works) · [Run locally](#run-locally) · [Roadmap](#roadmap)

<img src="docs/workspace.png" alt="Reelsmith editor: transcript, Hook Radar and live 9:16 preview" width="900" />

</div>

## Why

Clip tools like Opus Clip, VEED and Descript charge $15–30 a month, watermark the free tier, cap your minutes and
make you upload your footage to their servers. With WebGPU, none of that is necessary anymore: a modern laptop can run
speech recognition and video encoding itself. Reelsmith is what that looks like.

| | Typical paid clip tools | **Reelsmith** |
|---|---|---|
| Price | $15–30 / month | **Free** (optional Pro $5) |
| Watermark on free plan | Yes | **Never** |
| Uploads your video | Yes | **Never**: nothing leaves your device |
| Length / minute limits | Yes | **None** |
| Right-to-left captions (Arabic, Persian, Urdu, Pashto, Hebrew) | Often broken | **Native** |
| Works offline after first load | No | **Yes** |
| Server cost to run | $$$ | **$0**, a static site |

## Features

- **🎯 Hook Radar**: an explainable "virality" heatmap over your video. Every sentence is scored on vocal energy,
  speaking pace and hook language (questions, numbers, curiosity words, direct address). It then assembles the
  best 15–60 s clips, weighting the opening line double, and tells you *why* each was picked. No LLM and
  no extra download, so it runs in milliseconds.
- **🖱️ Edit by text**: drag across words in the transcript to define a clip. Click a word to seek; double-click to fix it.
  Fine-tune with ± nudges or the <kbd>I</kbd> / <kbd>O</kbd> keys (press <kbd>?</kbd> for all shortcuts). Full undo/redo
  (<kbd>Ctrl</kbd>+<kbd>Z</kbd>).
- **✂️ Jump cuts**: one switch removes long pauses, another removes "um"/"uh". In ✂ mode, click any word to cut it.
  The preview skips the cuts live, captions drop the removed words, and the export splices audio with short fades so
  cuts don't click.
- **🎙️ Audiograms**: audio-only files (podcasts, voice notes) export as an animated video: gradient background,
  cover art, a waveform that reacts to the voice, and captions.
- **▤ Headline & progress bar**: the bold title (auto-suggested from the clip's hook line) and the progress bar that
  keep viewers watching. Pro adds your logo, remembered across projects.
- **📄 Import subtitles**: already have an `.srt`/`.vtt`? Load it instead of transcribing.
- **📱 One-click reframe**: 9:16, 1:1, 4:5 or 16:9. Drag the crop window on the source to choose the framing.
- **🔤 8 animated caption styles**: karaoke, highlighter, one-word pop, neon, reveal, bubble… with adjustable size,
  position, highlight colour and caps. The preview and the export use the *same* canvas renderer, so what you see is
  exactly what you get.
- **🌍 90+ languages + translation to English**, with correct right-to-left layout and Arabic-script shaping
  (bundled [Vazirmatn](https://github.com/rastikerdar/vazirmatn) font).
- **⬇ Exports**: MP4 (H.264 + AAC) with burned-in captions, plus `.srt`, `.vtt` and `.txt`. On phones, a share
  button sends the clip straight to TikTok, Instagram and other apps.
- **⚡ Batch export** every Hook Radar clip in one click (Pro), with cancel at any time.
- **💾 Autosave**: transcripts and edits are saved in your browser (IndexedDB). Re-open the same video and you're
  back where you left off. Only text is stored, never the video.
- **📴 Works offline** after the first run: a service worker caches the app, and Transcribe caches the model.
- **🔒 Private**: no backend, no analytics, no account.

<p align="center"><img src="docs/caption-styles.png" alt="All caption styles in English, Persian and Arabic" width="900" /></p>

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
| [`public/sw.js`](public/sw.js) | Offline service worker (production builds only) |
| [`src/lib/pro.ts`](src/lib/pro.ts) | Optional Pro license check via Lemon Squeezy's public License API |

**Models** (downloaded once from Hugging Face, then cached by the browser):
`onnx-community/whisper-{tiny,base,small}_timestamped`, about 40 / 80 / 250 MB.

## Browser support

| Browser | Transcription | Export |
|---|---|---|
| Chrome / Edge (desktop) | ⚡ GPU (WebGPU) | ✅ |
| Safari 26+ | ⚡ GPU (WebGPU) | ✅ |
| Firefox | CPU (WASM), slower | ✅ |
| Phones | Works on recent devices, slowly | ✅ |

Practical file-size limit is whatever your browser can hold in memory (usually ~2 GB).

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
```

The browser tests generate their own media (voiced bursts with known pauses and an "um"), then check the
**exported files themselves**: frame size, duration, audio/video sync, and that no pause longer than 0.6 s survives
jump cuts. They also cover audiograms, undo/redo, autosave restore and the legal pages. CI runs everything before each
deploy.

## Deploy for free (GitHub Pages)

1. Push this repo to GitHub.
2. **Settings → Pages → Source: GitHub Actions.**
3. Push to `main`; [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs the tests, builds and publishes it.
4. Replace `YOUR-USERNAME` in this README. (The app's GitHub link is set automatically from the repository.)
5. Optional: add a `VITE_CONTACT_EMAIL` repository variable. It's shown on the Privacy / Terms / Refunds page,
   which otherwise points people to GitHub issues.

The build is fully static, with relative paths, so it also works on Netlify or any static host. (Cloudflare Pages caps
files at 25 MB, and the ONNX Runtime WASM file is ~27 MB.)

## The Pro plan (optional)

Everything that matters is free, including jump cuts, audiograms and headlines. Pro ($5) unlocks 5 extra caption
styles, custom highlight colours, 1080p export, all Hook Radar suggestions, batch export, your logo and auto-emoji.
It's there to fund development. To enable it:

1. Create a product with **license keys** enabled on [Lemon Squeezy](https://www.lemonsqueezy.com/). It acts as
   merchant of record and handles global sales tax. Check that it pays out to your country.
2. In GitHub **Settings → Secrets and variables → Actions → Variables**, add:
   - `VITE_PRO_CHECKOUT_URL`: your checkout link
   - `VITE_LS_STORE_ID`: your store ID (keys from other stores are rejected)
3. Redeploy. Locally, copy `.env.example` to `.env`. In `npm run dev` there's also a "Dev mode: unlock Pro" button.
4. Payment providers require a privacy policy, terms and a refund policy. They're built in at `#privacy`, `#terms`
   and `#refunds` (see [`src/components/Legal.tsx`](src/components/Legal.tsx)). Read them and adjust to your situation.

> Honest note: this is open source, so the license check can be bypassed by anyone who edits the code.
> That's by design. Pro is priced so that supporting the project is easier than patching it.

## Roadmap

- [x] Silence & filler-word removal with jump cuts
- [x] Audiograms for audio-only files
- [x] Headline, progress bar and logo overlay
- [x] Undo/redo for transcript edits
- [x] Import existing subtitles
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
