import { useRef, useState } from 'react';

const FEATURES = [
  ['🎯', 'Hook Radar', 'Scores every sentence for energy, pace and hook language, then suggests your most clip-worthy moments. Explainable, so you can see why each one was picked.'],
  ['✂️', 'Edit by text', 'Select words in the transcript to cut a clip. No timeline scrubbing.'],
  ['📱', 'Vertical in one click', 'Reframe to 9:16, 1:1 or 4:5 for TikTok, Shorts and Reels, and drag to choose the framing.'],
  ['🔤', 'Animated captions', 'Word-by-word karaoke captions, burned into the video exactly as previewed.'],
  ['🌍', '90+ languages, RTL done right', 'Arabic, Persian, Urdu, Pashto and Hebrew captions render right-to-left with proper letter shaping.'],
  ['🔒', 'Private by design', 'Whisper AI runs on your own GPU through WebGPU. Your video never leaves your device.'],
];

const COMPARE: [string, string, string][] = [
  ['Price', '$15–30 / month', 'Free (Pro $5)'],
  ['Watermark on free plan', 'Yes', 'Never'],
  ['Upload your video', 'Required', 'Never'],
  ['Minutes / length limits', 'Yes', 'None'],
  ['Right-to-left captions', 'Often broken', 'Native'],
  ['Open source', 'No', 'Yes, MIT'],
];

const FAQ = [
  ['Is it really free?', 'Yes. Everything runs on your computer, so it costs us nothing to serve you. Pro ($5) adds extra styles, 1080p and all Hook Radar picks, and funds development.'],
  ['Which browsers work?', 'Chrome, Edge and other Chromium browsers work best, and Safari 26+ works too. Older browsers fall back to slower CPU mode.'],
  ['How long can my video be?', 'Anything your browser can hold in memory, usually up to about 2 GB. The first run downloads the AI model (40–250 MB) once; after that it is cached and works offline.'],
  ['Can I paste a YouTube link?', 'No, by design. Downloading YouTube videos breaks their Terms of Service. Upload your own video file instead.'],
];

export default function Landing({ onFile, onUpgrade }: { onFile(f: File): void; onUpgrade(): void }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f && (f.type.startsWith('video/') || f.type.startsWith('audio/') || /\.(mp4|mov|webm|mkv|m4a|mp3|wav)$/i.test(f.name))) onFile(f);
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-24">
      <section className="pt-14 pb-10 text-center sm:pt-20">
        <p className="label mb-4">Free · open source · no sign-up</p>
        <h1 className="font-display text-5xl leading-[1.05] tracking-wide sm:text-7xl">
          LONG VIDEO IN.
          <br />
          <span className="grad-text">VIRAL CLIPS OUT.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
          AI subtitles, animated captions and vertical clips, made entirely in your browser.
          No uploads, no watermark, no monthly bill.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            pick(e.dataTransfer.files);
          }}
          onClick={() => input.current?.click()}
          className={`mx-auto mt-10 flex max-w-2xl cursor-pointer flex-col items-center gap-3 rounded-3xl border-2 border-dashed p-12 transition ${
            drag ? 'border-hot bg-hot/10' : 'border-line bg-panel hover:border-hot/60'
          }`}
        >
          <div className="grad-bg flex h-14 w-14 items-center justify-center rounded-2xl text-2xl text-black">▶</div>
          <p className="text-lg font-semibold">Drop a video here, or click to choose</p>
          <p className="text-sm text-muted">MP4, MOV, WebM, MKV, or audio files · stays on your device</p>
          <input ref={input} type="file" accept="video/*,audio/*,.mkv" hidden onChange={(e) => pick(e.target.files)} />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(([icon, title, body]) => (
          <div key={title} className="card p-5">
            <div className="text-2xl">{icon}</div>
            <h3 className="mt-2 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-muted">{body}</p>
          </div>
        ))}
      </section>

      <section className="mt-16">
        <h2 className="text-center font-display text-3xl tracking-wide">WHY NOT JUST USE THE PAID ONES?</h2>
        <div className="card mx-auto mt-6 max-w-3xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-panel-2 text-left">
              <tr>
                <th className="p-3" />
                <th className="p-3 text-muted">Typical paid clip tools</th>
                <th className="p-3 grad-text">Reelsmith</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([k, a, b]) => (
                <tr key={k} className="border-t border-line">
                  <td className="p-3 font-medium">{k}</td>
                  <td className="p-3 text-muted">{a}</td>
                  <td className="p-3 font-semibold">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-16 grid gap-4 md:grid-cols-2" id="pricing">
        <div className="card p-6">
          <p className="label">Free forever</p>
          <p className="mt-2 font-display text-4xl">$0</p>
          <ul className="mt-4 space-y-2 text-sm">
            {['Unlimited transcription, 90+ languages', 'SRT / VTT / TXT export', 'Unlimited clips, no watermark', '3 caption styles, 720p export', 'Hook Radar heatmap + top clip pick'].map((x) => (
              <li key={x}>✓ {x}</li>
            ))}
          </ul>
        </div>
        <div className="card relative overflow-hidden border-hot/60 p-6">
          <div className="grad-bg absolute inset-x-0 top-0 h-1" />
          <p className="label">Pro</p>
          <p className="mt-2 font-display text-4xl">
            $5<span className="text-lg text-muted"> / month</span>
          </p>
          <ul className="mt-4 space-y-2 text-sm">
            {['Everything in Free', 'All 8 animated caption styles', '1080p export', 'All Hook Radar clip suggestions', 'Auto-emoji captions 🔥', 'Supports an independent open-source tool ❤️'].map((x) => (
              <li key={x}>✦ {x}</li>
            ))}
          </ul>
          <button className="btn-primary mt-6 w-full" onClick={onUpgrade}>
            Get Pro
          </button>
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-3xl space-y-3">
        {FAQ.map(([q, a]) => (
          <details key={q} className="card p-4">
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="mt-2 text-sm text-muted">{a}</p>
          </details>
        ))}
      </section>
    </main>
  );
}
