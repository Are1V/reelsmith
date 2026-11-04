import { useEffect, useRef, useState } from 'react';
import { deleteProject, recentProjects, type SavedProject } from '../lib/projects';
import { formatTime } from '../lib/subtitles';
import HeroDemo from './HeroDemo';

const STEPS = [
  ['1', 'Drop a video', 'Lecture, podcast, vlog, interview. Any length, any of 90+ languages.'],
  ['2', 'AI transcribes it on your device', 'Whisper runs on your GPU. Words appear live, with exact timing.'],
  ['3', 'Pick a moment, export', 'Hook Radar suggests the best clips. Choose a caption style and download the MP4.'],
];

const FEATURES = [
  ['🎯', 'Hook Radar', 'Scores every sentence for energy, pace and hook language, then suggests your most clip-worthy moments. Explainable, so you can see why each one was picked.'],
  ['🖱️', 'Edit by text', 'Drag across words to make a clip, strike out words to cut them, undo anything. Already have subtitles? Import your .srt.'],
  ['✂️', 'Jump cuts in one click', 'Remove long pauses and “um”s automatically. The audio, the captions and the preview all follow the cuts.'],
  ['📱', 'Vertical in one click', 'Reframe to 9:16, 1:1 or 4:5 for TikTok, Shorts and Reels, and drag to choose the framing.'],
  ['🔤', 'Animated captions', '8 styles with custom size, colour and caps. Burned in exactly as previewed.'],
  ['🌍', '90+ languages, RTL done right', 'Arabic, Persian, Urdu, Pashto and Hebrew captions render right-to-left with proper letter shaping.'],
  ['🎙️', 'Podcast audiograms', 'Audio only? Export an animated waveform video with your cover art and captions, ready for Reels and Shorts.'],
  ['▤', 'Headlines & progress bar', 'The bold title and progress bar that keep viewers watching to the end. Pro adds your logo to every clip.'],
  ['🔒', 'Private and offline', 'Nothing is uploaded. After the first visit, it even works without internet.'],
];

const COMPARE: [string, string, string][] = [
  ['Price', '$15–30 / month', 'Free (Pro $5)'],
  ['Watermark on free plan', 'Yes', 'Never'],
  ['Upload your video', 'Required', 'Never'],
  ['Minutes / length limits', 'Yes', 'None'],
  ['Right-to-left captions', 'Often broken', 'Native'],
  ['Works offline', 'No', 'Yes'],
  ['Open source', 'No', 'Yes, MIT'],
];

const FAQ = [
  ['Is it really free?', 'Yes. Everything runs on your computer, so it costs us nothing to serve you. Pro ($5) adds extra styles, 1080p, custom colours, batch export and all Hook Radar picks, and funds development.'],
  ['Which browsers work?', 'Chrome, Edge and other Chromium browsers work best, and Safari 26+ works too. Firefox works in slower CPU mode.'],
  ['How long can my video be?', 'Anything your browser can hold in memory, usually up to about 2 GB. The first run downloads the AI model (40–250 MB) once; after that it is cached.'],
  ['Is my transcript saved?', 'Yes, in your own browser. Open the same video again and your transcript and edits come right back. The video itself is never stored or uploaded.'],
  ['I already have subtitles. Do I need to transcribe?', 'No. Press “Import .srt” in the editor to load an .srt or .vtt file, then style, cut and export as usual.'],
  ['Can I paste a YouTube link?', 'No, by design. Downloading YouTube videos breaks their Terms of Service. Upload your own video file instead.'],
];

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `${m || 1} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

export default function Landing({ onFile, onUpgrade }: { onFile(f: File): void; onUpgrade(): void }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [recent, setRecent] = useState<SavedProject[]>([]);

  useEffect(() => {
    void recentProjects().then(setRecent);
  }, []);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f && (f.type.startsWith('video/') || f.type.startsWith('audio/') || /\.(mp4|mov|webm|mkv|m4a|mp3|wav)$/i.test(f.name))) onFile(f);
  };

  return (
    <main className="relative w-full overflow-x-clip pb-10">
      {/* ambient glow */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] overflow-hidden">
        <div className="glow-a absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-hot/20 blur-3xl" />
        <div className="glow-b absolute -right-40 top-20 h-[480px] w-[480px] rounded-full bg-warm/15 blur-3xl" />
      </div>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-12 pb-16 sm:pt-20 lg:grid-cols-[1.15fr_1fr]">
        <div className="text-center lg:text-left">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 px-3 py-1 text-xs text-muted">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" />
            Free · open source · no sign-up · works offline
          </p>
          <h1 className="font-display text-5xl leading-[1.02] tracking-wide sm:text-7xl">
            LONG VIDEO IN.
            <br />
            <span className="grad-text">VIRAL CLIPS OUT.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted lg:mx-0">
            AI subtitles, animated captions and vertical clips, made entirely in your browser. No uploads, no watermark, no monthly bill.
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
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
            role="button"
            tabIndex={0}
            className={`group mt-8 flex cursor-pointer items-center gap-4 rounded-3xl border-2 border-dashed p-6 text-left transition ${
              drag ? 'scale-[1.02] border-hot bg-hot/10' : 'border-line bg-panel/80 hover:border-hot/60'
            }`}
          >
            <div className="grad-bg flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl text-black transition group-hover:scale-110">
              ▶
            </div>
            <div>
              <p className="text-lg font-semibold">{drag ? 'Drop it!' : 'Drop a video, or click to choose'}</p>
              <p className="text-sm text-muted">MP4, MOV, WebM, MKV or audio · stays on your device</p>
            </div>
            <input ref={input} type="file" accept="video/*,audio/*,.mkv" hidden onChange={(e) => pick(e.target.files)} />
          </div>

          {recent.length > 0 && (
            <div className="mt-6 text-left">
              <p className="label mb-2">Recent: drop the same file to continue where you left off</p>
              <div className="flex flex-wrap gap-2">
                {recent.map((p) => (
                  <span key={p.key} className="group flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs">
                    <span className="max-w-[180px] truncate font-medium">{p.name}</span>
                    <span className="text-muted">
                      {formatTime(p.duration)} · {ago(p.savedAt)}
                    </span>
                    <button
                      className="text-muted opacity-0 transition hover:text-hot group-hover:opacity-100"
                      aria-label={`Forget ${p.name}`}
                      onClick={() => {
                        void deleteProject(p.key);
                        setRecent((r) => r.filter((x) => x.key !== p.key));
                      }}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <HeroDemo />
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <div className="grid gap-4 md:grid-cols-3">
          {STEPS.map(([n, title, body]) => (
            <div key={n} className="card relative overflow-hidden p-5">
              <span aria-hidden className="font-display absolute -bottom-6 right-3 text-8xl leading-none text-white/[0.05]">{n}</span>
              <span className="grad-bg inline-flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold text-black">{n}</span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-4">
        <h2 className="text-center font-display text-3xl tracking-wide sm:text-4xl">EVERYTHING A CLIP TOOL SHOULD DO</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([icon, title, body]) => (
            <div key={title} className="card p-5 transition hover:-translate-y-0.5 hover:border-hot/40">
              <div className="text-2xl">{icon}</div>
              <h3 className="mt-2 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-4">
        <h2 className="text-center font-display text-3xl tracking-wide sm:text-4xl">WHY NOT JUST USE THE PAID ONES?</h2>
        <div className="card mx-auto mt-8 max-w-3xl overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="bg-panel-2 text-left">
              <tr>
                <th className="p-3" />
                <th className="p-3 text-muted">Typical paid clip tools</th>
                <th className="p-3">
                  <span className="grad-text">Reelsmith</span>
                </th>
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

      <section className="mx-auto mt-20 grid max-w-4xl gap-4 px-4 md:grid-cols-2" id="pricing">
        <div className="card p-6">
          <p className="label">Free forever</p>
          <p className="mt-2 font-display text-5xl">$0</p>
          <ul className="mt-5 space-y-2 text-sm">
            {['Unlimited transcription, 90+ languages', 'SRT / VTT / TXT export', 'Unlimited clips, no watermark', 'Jump cuts: remove pauses & “um”s', 'Audiograms for podcasts', 'Headline + progress bar', '3 caption styles + size & caps', '720p export', 'Hook Radar heatmap + top clip pick', 'Autosaved projects, works offline'].map((x) => (
              <li key={x} className="flex gap-2">
                <span className="text-green-400">✓</span>
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="card relative overflow-hidden border-hot/60 p-6 shadow-[0_0_60px_-20px] shadow-hot/50">
          <div className="grad-bg absolute inset-x-0 top-0 h-1" />
          <span className="grad-bg absolute right-4 top-4 rounded-full px-2 py-0.5 text-[10px] font-bold text-black">POPULAR</span>
          <p className="label">Pro</p>
          <p className="mt-2 font-display text-5xl">
            $5<span className="text-lg text-muted"> / month</span>
          </p>
          <ul className="mt-5 space-y-2 text-sm">
            {['Everything in Free', 'All 8 animated caption styles', 'Custom highlight colours', '1080p export', 'All Hook Radar suggestions', 'Batch-export every suggested clip', 'Your logo on every clip', 'Auto-emoji captions 🔥'].map((x) => (
              <li key={x} className="flex gap-2">
                <span className="text-warm">✦</span>
                {x}
              </li>
            ))}
          </ul>
          <button className="btn-primary mt-6 w-full" onClick={onUpgrade}>
            Get Pro
          </button>
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-3xl space-y-3 px-4">
        <h2 className="mb-6 text-center font-display text-3xl tracking-wide">QUESTIONS</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} className="card group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
              {q}
              <span className="text-muted transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-muted">{a}</p>
          </details>
        ))}
      </section>

      <footer className="mx-auto mt-24 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-4 pt-6 text-xs text-muted">
        <span>Reelsmith · MIT licensed · made for creators everywhere</span>
        <nav className="flex gap-4">
          <a className="hover:text-white" href="#privacy">
            Privacy
          </a>
          <a className="hover:text-white" href="#terms">
            Terms
          </a>
          <a className="hover:text-white" href="#refunds">
            Refunds
          </a>
        </nav>
        <span>Powered by Whisper, Transformers.js and Mediabunny</span>
      </footer>
    </main>
  );
}
