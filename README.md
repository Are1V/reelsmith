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
- **✂️ Edit by text**: drag across words in the transcript to define a clip. Click a word to seek; double-click to fix it.
  Fine-tune with ± nudges or the <kbd>I</kbd> / <kbd>O</kbd> keys (press <kbd>?</kbd> for all shortcuts).
- **📱 One-click reframe**: 9:16, 1:1, 4:5 or 16:9. Drag the crop window on the source to choose the framing.
- **🔤 8 animated caption styles**: karaoke, highlighter, one-word pop, neon, reveal, bubble… with adjustable size,
  position, highlight colour and caps. The preview and the export use the *same* canvas renderer, so what you see is
  exactly what you get.
- **🌍 90+ languages + translation to English**, with correct right-to-left layout and Arabic-script shaping
  (bundled [Vazirmatn](https://github.com/rastikerdar/vazirmatn) font).
- **⬇ Exports**: MP4 (H.264 + AAC) with burned-in captions, plus `.srt`, `.vtt` and `.txt`.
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
      │                                                              │
      └─► Mediabunny (WebCodecs): trim ─► crop ─► resize ─► draw captions per frame ─► H.264/AAC MP4
```

| File | What it does |
|---|---|
| [`src/lib/transcribe.worker.ts`](src/lib/transcribe.worker.ts) | Whisper in a worker; WebGPU with WASM fallback; word timestamps, with a segment-interpolation fallback |
| [`src/lib/audio.ts`](src/lib/audio.ts) | Decoding, loudness envelope, windows that cut at silence so words aren't chopped, silent-window skipping (Whisper hallucinates on silence) |
| [`src/lib/hookRadar.ts`](src/lib/hookRadar.ts) | Sentence scoring, heatmap and clip suggestion |
| [`src/lib/captions.ts`](src/lib/captions.ts) | Canvas caption renderer (styles, karaoke, pop animation, RTL, emoji) |
| [`src/lib/exporter.ts`](src/lib/exporter.ts) | Trim/crop/resize/burn-in/encode via Mediabunny; WASM AAC fallback for browsers without native AAC encoding |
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

## Deploy for free (GitHub Pages)

1. Push this repo to GitHub.
2. **Settings → Pages → Source: GitHub Actions.**
3. Push to `main`; [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and publishes it.
4. Replace `YOUR-USERNAME` in this README and `REPO_URL` in [`src/App.tsx`](src/App.tsx).

The build is fully static, with relative paths, so it also works on Netlify or any static host. (Cloudflare Pages caps
files at 25 MB, and the ONNX Runtime WASM file is ~27 MB.)

## The Pro plan (optional)

Everything that matters is free. Pro ($5) unlocks 5 extra caption styles, custom highlight colours, 1080p export,
all Hook Radar suggestions, batch export and auto-emoji. It's there to fund development. To enable it:

1. Create a product with **license keys** enabled on [Lemon Squeezy](https://www.lemonsqueezy.com/). It acts as
   merchant of record and handles global sales tax. Check that it pays out to your country.
2. In GitHub **Settings → Secrets and variables → Actions → Variables**, add:
   - `VITE_PRO_CHECKOUT_URL`: your checkout link
   - `VITE_LS_STORE_ID`: your store ID (keys from other stores are rejected)
3. Redeploy. Locally, copy `.env.example` to `.env`. In `npm run dev` there's also a "Dev mode: unlock Pro" button.

> Honest note: this is open source, so the license check can be bypassed by anyone who edits the code.
> That's by design. Pro is priced so that supporting the project is easier than patching it.

## Roadmap

- [ ] Silence & filler-word removal ("um", "uh") with jump cuts
- [ ] Face-tracking auto-reframe (MediaPipe)
- [ ] Multilingual subtitle translation (beyond → English)
- [ ] Optional in-browser LLM (WebLLM) to title clips and write hooks
- [ ] Brand kit: custom fonts and logo overlay
- [ ] Undo/redo for transcript edits
- [ ] Hook Radar lexicons for more languages

## Contributing

PRs welcome, especially new caption styles (add an entry to `STYLES` in `src/lib/captions.ts`), Hook Radar word
lists for your language, and browser-compatibility fixes.

## Credits

[Whisper](https://github.com/openai/whisper) · [Transformers.js](https://github.com/huggingface/transformers.js) ·
[Mediabunny](https://mediabunny.dev) · [Anton](https://fonts.google.com/specimen/Anton), [Inter](https://rsms.me/inter/),
[Vazirmatn](https://github.com/rastikerdar/vazirmatn) (SIL OFL)

MIT License
