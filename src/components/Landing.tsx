import {
  Captions,
  Check,
  ChevronDown,
  Clock,
  CloudOff,
  Download,
  ExternalLink,
  Languages,
  LayoutTemplate,
  Lock,
  Megaphone,
  Monitor,
  Plus,
  Radar,
  Scissors,
  Smartphone,
  TabletSmartphone,
  Upload,
  UserX,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FileSource } from '../App';
import { ANDROID_APK_URL, DEFAULT_PLAN, PLANS, PLAY_STORE_URL, REPO_URL, planById, type PlanId } from '../config';
import { track } from '../lib/analytics';
import { isMedia } from '../lib/inbox';
import { useInstall } from '../lib/install';
import { deleteProject, recentProjects, type SavedProject } from '../lib/projects';
import { formatTime } from '../lib/subtitles';
import HeroDemo from './HeroDemo';
import InstallButton, { IosInstallDialog } from './InstallButton';
import { PRO_FEATURES } from './ProModal';
import { GithubIcon, Logo } from './ui';

const STEPS: [string, string][] = [
  ['Open a video', 'Any length, 90+ languages.'],
  ['Get a transcript', 'Word by word, on your device.'],
  ['Export your clips', 'Pick a moment, style it, download.'],
];

const FEATURES: [LucideIcon, string, string][] = [
  [Radar, 'Hook Radar', 'Finds your strongest moments.'],
  [Scissors, 'Jump cuts in one click', 'Removes pauses and “um”s.'],
  [Captions, 'Animated captions', '8 styles. Drag and resize anywhere.'],
  [Languages, 'Transcribe and translate', '90+ languages in, 59 out, right-to-left too.'],
  [Megaphone, 'Post kit', 'Titles and hashtags for every platform.'],
  [LayoutTemplate, 'Safe-zone guides', 'Captions clear of TikTok, Reels and Shorts buttons.'],
];

const PRIVACY: [LucideIcon, string, string][] = [
  [CloudOff, 'Nothing is uploaded', 'Your files never reach a server.'],
  [UserX, 'No account', 'Nothing to sign up for, nothing to leak.'],
  [WifiOff, 'Works offline', 'After the first run.'],
];

const COMPARE: [string, string, string][] = [
  ['Where your video is processed', 'Their servers', 'Your device'],
  ['Watermark on the free plan', 'Usually', 'Never'],
  ['Length limits', 'Minutes per month', 'None'],
  ['Right-to-left captions', 'Often broken', 'Built in'],
  ['Works offline', 'No', 'Yes'],
  ['Price', '$15–30 per month', 'Free, Pro optional'],
];

const FREE = [
  'Unlimited transcription in 90+ languages',
  'Unlimited clips, never a watermark',
  'Jump cuts for pauses and filler words',
  'Caption translation into 59 languages',
  'Post kit and safe-zone guides',
  '3 caption styles, 720p export',
  'Hook Radar heatmap and top pick',
  'Audiograms, headline, progress bar',
  'SRT, VTT and TXT files',
];

const FAQ: [string, string][] = [
  ['Is it really free?', 'Yes. Transcription, editing and export run on your own device, so serving you costs almost nothing. Pro adds extra caption styles, 1080p, your logo, batch export and every Hook Radar pick, and it pays for development.'],
  ['Do you see my videos?', 'No. Your video is never uploaded. The AI model is downloaded to your browser once, and all the work happens on your device. Only text (your transcript and edits) is saved, and only in your browser.'],
  ['Is there an app for Android and iPhone?', 'Yes. On Android, download the app or install it from Chrome. On iPhone and iPad, open Reelsmith in Safari, tap Share, then Add to Home Screen. On a computer, press Install in Chrome or Edge.'],
  ['Which browsers work?', 'Chrome, Edge and other Chromium browsers work best, and Safari 26 or newer works too. Firefox works in a slower mode that uses the processor instead of the graphics card.'],
  ['How long can my video be?', 'As long as your device can hold in memory, usually up to about 2 GB. The first transcription downloads the AI model (40–250 MB) once; after that it is cached.'],
  ['I already have subtitles. Do I need to transcribe?', 'No. Choose “Import subtitles” in the editor to load an .srt or .vtt file, then style, cut and export as usual.'],
  ['Can I cancel Pro?', 'Anytime. Monthly and yearly plans are subscriptions you can cancel from the link in your receipt email. Lifetime is a single payment. Every plan comes with a 14-day money-back guarantee.'],
  ['Can I paste a YouTube link?', "Not to download it: YouTube's terms don't allow other apps to download its videos, and app stores remove apps that do. If the video is yours, download it in YouTube Studio (Content, then Options, then Download) and open the file in Reelsmith."],
];

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `${m || 1} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

function Section({ id, children, className = '', tint = false }: { id?: string; children: React.ReactNode; className?: string; tint?: boolean }) {
  return (
    <section id={id} className={`scroll-mt-16 border-t border-line ${tint ? 'bg-white' : ''}`}>
      <div className={`mx-auto max-w-6xl px-safe py-16 sm:py-20 ${className}`}>{children}</div>
    </section>
  );
}

type Props = { onFile(f: File, source: FileSource): void; onUpgrade(plan?: PlanId): void };

export default function Landing({ onFile, onUpgrade }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [recent, setRecent] = useState<SavedProject[]>([]);
  const [plan, setPlan] = useState<PlanId>(DEFAULT_PLAN);
  const [iosHelp, setIosHelp] = useState(false);
  const [youtube, setYoutube] = useState(false);
  const install = useInstall();
  const shown = planById(plan);

  useEffect(() => {
    void recentProjects().then(setRecent);
  }, []);

  // Someone pasting a YouTube link gets the way that works: their own file, from YouTube Studio.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (/(youtube\.com\/(watch|shorts|live)|youtu\.be\/)/i.test(e.clipboardData?.getData('text') ?? '')) {
        setYoutube(true);
        track('YouTube link pasted');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const pick = (files: FileList | null, source: FileSource) => {
    const f = files?.[0];
    if (f && isMedia(f)) onFile(f, source);
  };

  return (
    <main className="w-full overflow-x-clip">
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-safe pb-16 pt-10 sm:pb-20 sm:pt-16 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-hot/20 bg-hot/5 px-3 py-1 text-xs font-medium text-hot">
            <Lock className="h-3.5 w-3.5 text-hot" aria-hidden />
            Runs on your device. Nothing is uploaded.
          </p>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-balance sm:text-5xl lg:text-[3.5rem]">
            Turn long videos into short clips with captions
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">AI captions and vertical clips, made on your device. Free, no watermark.</p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              pick(e.dataTransfer.files, 'drop');
            }}
            onClick={() => input.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                input.current?.click();
              }
            }}
            role="button"
            tabIndex={0}
            aria-label="Choose a video or audio file"
            className={`mt-8 flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed p-4 transition-colors sm:p-5 ${
              drag ? 'border-hot bg-hot/[0.06]' : 'border-line-strong bg-white shadow-sm hover:border-hot/60'
            }`}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-hot text-white">
              <Upload className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{drag ? 'Drop to open' : 'Choose a video or drop it here'}</span>
              <span className="block text-sm text-muted">Video or audio · never uploaded</span>
            </span>
            <input ref={input} type="file" accept="video/*,audio/*,.mkv" hidden onChange={(e) => pick(e.target.files, 'picker')} />
          </div>

          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
            {['No sign-up', 'No watermark', 'Works offline', 'Open source'].map((x) => (
              <li key={x} className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-hot" aria-hidden />
                {x}
              </li>
            ))}
          </ul>

          {youtube ? (
            <div className="rise mt-5 rounded-xl border border-line bg-panel p-4 text-sm" role="status">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium">Starting from a YouTube video?</p>
                <button className="btn-quiet h-7 w-7 shrink-0 !p-0" onClick={() => setYoutube(false)} aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-muted">
                Reelsmith edits video files on your device. YouTube's terms don't allow other apps to download its videos, and app stores remove apps that
                do. If the video is yours, it takes a minute:
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
                <li>In YouTube Studio, open Content.</li>
                <li>Next to the video, choose Options, then Download.</li>
                <li>Open the downloaded file here.</li>
              </ol>
              <a className="mt-2 inline-flex items-center gap-1 text-hot hover:underline" href="https://support.google.com/youtube/answer/56100" target="_blank" rel="noreferrer">
                YouTube's guide to downloading your videos
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          ) : (
            <button className="mt-4 text-sm text-muted underline-offset-4 hover:text-fg hover:underline" onClick={() => setYoutube(true)}>
              Working from a YouTube link?
            </button>
          )}

          {recent.length > 0 && (
            <div className="mt-8">
              <p className="hint mb-2" title="Open the same file again to continue where you left off">Recent</p>
              <div className="flex flex-wrap gap-2">
                {recent.map((p) => (
                  <span key={p.key} className="flex items-center gap-2 rounded-lg border border-line bg-panel py-1.5 pl-3 pr-1.5 text-xs">
                    <Clock className="h-3.5 w-3.5 text-subtle" aria-hidden />
                    <span className="max-w-[180px] truncate font-medium">{p.name}</span>
                    <span className="text-muted">
                      {formatTime(p.duration)} · {ago(p.savedAt)}
                    </span>
                    <button
                      className="rounded p-1 text-subtle transition-colors hover:bg-panel-2 hover:text-fg"
                      aria-label={`Forget ${p.name}`}
                      onClick={() => {
                        void deleteProject(p.key);
                        setRecent((r) => r.filter((x) => x.key !== p.key));
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <HeroDemo />
      </section>

      <Section id="how">
        <h2 className="section-title">How it works</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line-strong text-sm font-semibold tabular-nums">{i + 1}</span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ol>
        <figure className="mt-14 overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_30px_80px_-30px_rgba(15,23,42,0.35)]">
          <img
            src="./screenshots/editor-wide.png"
            alt="The Reelsmith editor: transcript, Hook Radar and a live vertical preview with captions"
            width={1280}
            height={800}
            loading="lazy"
            decoding="async"
            className="block h-auto w-full"
          />
        </figure>
      </Section>

      <Section id="features" tint>
        <h2 className="section-title">Everything you need to post a clip</h2>
        <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([Icon, title, body]) => (
            <div key={title} className="bg-panel p-6">
              <Icon className="h-5 w-5 text-hot" aria-hidden />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section id="private" className="grid gap-12 lg:grid-cols-2">
        <div>
          <h2 className="section-title">Private by design</h2>
          <p className="mt-3 text-muted">Your videos never leave your device.</p>
          <ul className="mt-8 space-y-6">
            {PRIVACY.map(([Icon, title, body]) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-panel">
                  <Icon className="h-5 w-5 text-hot" aria-hidden />
                </span>
                <div>
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted">{body}</p>
                </div>
              </li>
            ))}
            <li className="flex gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-panel">
                <GithubIcon className="h-5 w-5 text-hot" />
              </span>
              <div>
                <h3 className="font-medium">Open source</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-muted">
                  <a className="text-fg underline underline-offset-2 hover:text-hot" href={REPO_URL} target="_blank" rel="noreferrer">
                    Read the code
                  </a>
                </p>
              </div>
            </li>
          </ul>
        </div>
        <div className="card self-start overflow-hidden">
          <table className="w-full text-[13px] sm:text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="p-3 sm:p-4">
                  <span className="sr-only">Feature</span>
                </th>
                <th scope="col" className="p-3 font-medium text-muted sm:p-4">
                  Typical clip tools
                </th>
                <th scope="col" className="p-3 font-semibold sm:p-4">
                  Reelsmith
                </th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([k, a, b]) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <th scope="row" className="p-3 text-left font-normal text-slate-700 sm:p-4">
                    {k}
                  </th>
                  <td className="p-3 text-muted sm:p-4">{a}</td>
                  <td className="p-3 font-medium sm:p-4">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="apps" tint>
        <h2 className="section-title">On your phone and your computer</h2>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <div className="card flex flex-col p-6">
            <Smartphone className="h-6 w-6 text-hot" aria-hidden />
            <h3 className="mt-4 font-semibold">Android</h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">Share videos straight from your gallery.</p>
            <a className="btn-primary mt-5 w-full" href={PLAY_STORE_URL || ANDROID_APK_URL} onClick={() => track('Android download', { store: PLAY_STORE_URL ? 'play' : 'apk' })}>
              <Download className="h-4 w-4" aria-hidden />
              {PLAY_STORE_URL ? 'Get it on Google Play' : 'Download for Android'}
            </a>
            {!PLAY_STORE_URL && <p className="hint mt-2 text-center">Allow installs from your browser if asked</p>}
          </div>
          <div className="card flex flex-col p-6">
            <TabletSmartphone className="h-6 w-6 text-hot" aria-hidden />
            <h3 className="mt-4 font-semibold">iPhone and iPad</h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">Add to Home Screen from Safari.</p>
            <button className="btn-ghost mt-5 w-full" onClick={() => setIosHelp(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              How to install on iPhone
            </button>
          </div>
          <div className="card flex flex-col p-6">
            <Monitor className="h-6 w-6 text-hot" aria-hidden />
            <h3 className="mt-4 font-semibold">Windows, Mac and Linux</h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">Install from Chrome or Edge.</p>
            {install.state === 'prompt' ? (
              <div className="mt-5">
                <InstallButton className="btn-ghost w-full" />
              </div>
            ) : (
              <p className="hint mt-5 rounded-lg border border-line bg-panel-2 p-3 text-center">
                {install.state === 'installed' ? 'Installed' : 'Use the install icon in the address bar'}
              </p>
            )}
          </div>
        </div>
      </Section>

      <Section id="pricing">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="section-title">Pricing</h2>
          <p className="mt-3 text-muted">Free has no limits. Pro adds more.</p>
        </div>
        <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-2">
          <div className="card flex flex-col p-6 sm:p-8">
            <h3 className="font-semibold">Free</h3>
            <p className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tracking-tight">$0</span>
              <span className="text-sm text-muted">forever</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {FREE.map((x) => (
                <li key={x} className="flex items-start gap-2.5 text-slate-700">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-subtle" aria-hidden />
                  {x}
                </li>
              ))}
            </ul>
            <button className="btn-ghost btn-lg mt-8 w-full" onClick={() => input.current?.click()}>
              Start for free
            </button>
          </div>
          <div className="card flex flex-col border-hot/60 p-6 ring-4 ring-hot/10 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold">Pro</h3>
              {PLANS.length > 1 && (
                <div className="segmented" role="radiogroup" aria-label="Billing">
                  {PLANS.map((p) => (
                    <button key={p.id} role="radio" aria-checked={p.id === shown.id} onClick={() => setPlan(p.id)} className="seg">
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-4xl font-semibold tracking-tight">{shown.price}</span>
              <span className="text-sm text-muted">{shown.period}</span>
              {shown.badge && <span className="rounded-full bg-hot/10 px-2 py-0.5 text-xs font-medium text-hot">{shown.badge}</span>}
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {['Everything in Free', ...PRO_FEATURES].map((x) => (
                <li key={x} className="flex items-start gap-2.5 text-slate-700">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-hot" aria-hidden />
                  {x}
                </li>
              ))}
            </ul>
            <button className="btn-primary btn-lg mt-8 w-full" onClick={() => onUpgrade(shown.id)}>
              Get Pro
            </button>
          </div>
        </div>
      </Section>

      <Section id="faq" className="max-w-3xl" tint>
        <h2 className="section-title text-center">Questions</h2>
        <div className="mt-10 divide-y divide-line rounded-2xl border border-line bg-panel">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </Section>

      <footer className="border-t border-line bg-white pb-safe">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-safe py-12 sm:flex-row sm:justify-between">
          <div className="max-w-xs">
            <div className="flex items-center gap-2">
              <Logo className="h-6 w-6" />
              <span className="font-semibold tracking-tight">Reelsmith</span>
            </div>
            <p className="mt-3 text-sm text-muted">Captioned clips from long videos, made on your own device.</p>
          </div>
          <nav className="grid grid-cols-2 gap-x-14 gap-y-8 text-sm sm:grid-cols-3" aria-label="Footer">
            {(
              [
                ['Product', [['#features', 'Features'], ['#apps', 'Apps'], ['#pricing', 'Pricing']]],
                ['Legal', [['#privacy', 'Privacy'], ['#terms', 'Terms'], ['#refunds', 'Refunds']]],
                ['Project', [[REPO_URL, 'GitHub'], [`${REPO_URL}/security/policy`, 'Security'], [`${REPO_URL}/issues`, 'Report a bug']]],
              ] as const
            ).map(([title, links]) => (
              <div key={title}>
                <p className="font-medium">{title}</p>
                <ul className="mt-3 space-y-2">
                  {links.map(([href, label]) => (
                    <li key={label}>
                      <a
                        className="text-muted transition-colors hover:text-fg"
                        href={href}
                        {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="border-t border-line">
          <p className="mx-auto max-w-6xl px-safe py-5 text-xs text-subtle">
            © {new Date().getFullYear()} Reelsmith · MIT licensed · Built on Whisper, Transformers.js and Mediabunny
          </p>
        </div>
      </footer>

      {iosHelp && <IosInstallDialog onClose={() => setIosHelp(false)} />}
    </main>
  );
}
