import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { track } from '../lib/analytics';
import { ENERGY_HOP, decodeAudio, energyEnvelope } from '../lib/audio';
import { loadLogo, saveLogo } from '../lib/brand';
import { STYLES, customize, type CaptionTweaks } from '../lib/captions';
import { NO_CUTS, isFiller, keptSegments, keptWords, outputDuration, skipTarget, type CutOptions, type Segment } from '../lib/cuts';
import { useHistory } from '../lib/history';
import { heatmap, scoreSentences, suggestClips } from '../lib/hookRadar';
import { buildPostKit, kitToText } from '../lib/postKit';
import { loadProject, projectKey, saveProject } from '../lib/projects';
import { SAFE_ZONES, captionsCovered, safeCaptionY, type ZonePlatform } from '../lib/safeZones';
import type { LogoOptions, Scene, TitleOptions } from '../lib/scene';
import { buildLines, download, formatTime, parseSubtitles, toSRT, toTXT, toVTT } from '../lib/subtitles';
import { transcribe } from '../lib/transcriber';
import type { Aspect, Clip, ModelSize, TranscribeOptions, Word } from '../lib/types';
import CleanupPanel from './CleanupPanel';
import ExportPanel from './ExportPanel';
import HookRadar from './HookRadar';
import OverlayPanel from './OverlayPanel';
import PhonePreview from './PhonePreview';
import PostKitPanel from './PostKit';
import SourcePlayer from './SourcePlayer';
import StylePanel from './StylePanel';
import Transcript from './Transcript';

const LANGUAGES: [string, string][] = [
  ['', 'Auto-detect language'], ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'],
  ['it', 'Italian'], ['nl', 'Dutch'], ['ru', 'Russian'], ['uk', 'Ukrainian'], ['tr', 'Turkish'], ['ar', 'Arabic'],
  ['fa', 'Persian (Farsi/Dari)'], ['ps', 'Pashto'], ['ur', 'Urdu'], ['hi', 'Hindi'], ['bn', 'Bengali'], ['he', 'Hebrew'],
  ['zh', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['id', 'Indonesian'], ['ms', 'Malay'], ['vi', 'Vietnamese'],
  ['th', 'Thai'], ['pl', 'Polish'], ['sv', 'Swedish'], ['sw', 'Swahili'],
];

const MODELS: [ModelSize, string][] = [
  ['tiny', '⚡ Fast · 40 MB'],
  ['base', '⚖️ Balanced · 80 MB'],
  ['small', '🎯 Accurate · 250 MB'],
];

const SHORTCUTS: [string, string][] = [
  ['Space / K', 'Play / pause'],
  ['J / L', 'Back / forward 5 s'],
  ['I / O', 'Set clip start / end at playhead'],
  ['Esc', 'Clear clip'],
  ['Ctrl/⌘ + Z', 'Undo transcript edit'],
  ['Ctrl/⌘ + Shift + Z', 'Redo'],
  ['Drag words', 'Select a clip (or cut, in ✂ mode)'],
  ['Double-click word', 'Fix a word'],
];

type Phase = 'decoding' | 'ready' | 'transcribing' | 'done' | 'error';
type Toast = { id: number; text: string; tone: 'ok' | 'warn' | 'err' };

type Props = { file: File; isPro: boolean; onUpgrade(feature: string): void; onClose(): void };

const canEncode = typeof window !== 'undefined' && 'VideoEncoder' in window;

export default function Workspace({ file, isPro, onUpgrade, onClose }: Props) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  const [phase, setPhase] = useState<Phase>('decoding');
  const [error, setError] = useState('');
  const audio = useRef<Float32Array | null>(null);
  const [env, setEnv] = useState<Float32Array | null>(null);
  const [opts, setOpts] = useState<TranscribeOptions>({ model: 'base', language: '', translate: false });
  const [device, setDevice] = useState<'webgpu' | 'wasm' | null>(null);
  const [loadPct, setLoadPct] = useState(0);
  const [prog, setProg] = useState({ done: 0, total: 0 });
  const history = useHistory<Word[]>([]);
  const words = history.value;
  const cancelRef = useRef<() => void>(() => {});

  const [clip, setClip] = useState<Clip | null>(null);
  const [aspect, setAspect] = useState<Aspect>('9:16');
  const [cropX, setCropX] = useState(0.5);
  const [styleId, setStyleId] = useState('karaoke');
  const [tweaks, setTweaks] = useState<CaptionTweaks>({ scale: 1, color: null, upper: null });
  const [captionsOn, setCaptionsOn] = useState(true);
  const [captionY, setCaptionY] = useState(0.72);
  const [emoji, setEmoji] = useState(false);
  const [hd, setHd] = useState(false);
  const [exporting, setExporting] = useState<{ pct: number; label: string } | null>(null);
  const [exported, setExported] = useState(0);
  const [shareable, setShareable] = useState<File | null>(null);
  const [cutOpts, setCutOpts] = useState<CutOptions>(NO_CUTS);
  const [title, setTitle] = useState<TitleOptions>({ text: '', style: 'box' });
  const [titleOn, setTitleOn] = useState(false);
  const [progressOn, setProgressOn] = useState(false);
  const [logo, setLogo] = useState<LogoOptions | null>(null);
  const [palette, setPalette] = useState(0);
  const [cover, setCover] = useState<ImageBitmap | null>(null);
  const subsInput = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [guides, setGuides] = useState<ZonePlatform | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  // 1. Decode audio, then restore a saved transcript for this exact file if there is one.
  useEffect(() => {
    let alive = true;
    decodeAudio(file)
      .then(async (a) => {
        if (!alive) return;
        audio.current = a;
        setEnv(energyEnvelope(a));
        setDuration((d) => d || a.length / 16000);
        const saved = await loadProject(projectKey(file));
        if (!alive) return;
        if (saved?.words.length) {
          history.reset(saved.words);
          setOpts(saved.opts);
          if (saved.cutOpts) setCutOpts(saved.cutOpts);
          if (saved.title) {
            setTitle(saved.title);
            setTitleOn(!!saved.title.text);
          }
          setPhase('done');
          toast('Welcome back! Your transcript and edits were restored.');
        } else setPhase('ready');
      })
      .catch(() => {
        if (!alive) return;
        setError("Couldn't read the audio in this file. Try an MP4 or WebM, or convert it first.");
        setPhase('error');
      });
    return () => {
      alive = false;
      cancelRef.current();
      abortRef.current?.abort();
    };
    // history.reset is stable; listing `history` itself would re-run this on every edit.
  }, [file, toast]);

  // The logo is a brand setting: it follows you across projects.
  useEffect(() => {
    void loadLogo().then((l) => l && setLogo(l));
  }, []);
  const changeLogo = (l: LogoOptions | null) => {
    setLogo(l);
    void saveLogo(l);
  };

  // 2. Autosave the transcript (text only) whenever it changes.
  useEffect(() => {
    if (phase !== 'done' || !words.length) return;
    const id = setTimeout(
      () => void saveProject({ key: projectKey(file), name: file.name, savedAt: Date.now(), duration, words, opts, cutOpts, title }),
      600,
    );
    return () => clearTimeout(id);
  }, [words, phase, file, duration, opts, cutOpts, title]);

  // 3. Playhead clock; skips cut-out parts and loops the selected clip.
  const segRef = useRef<Segment[]>([]);
  const clipRef = useRef(clip);
  clipRef.current = clip;
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      const segs = segRef.current;
      if (v) {
        if (!v.paused && segs.length) {
          const jump = skipTarget(segs, v.currentTime);
          const end = segs[segs.length - 1][1];
          if (jump !== null) v.currentTime = jump;
          else if (clipRef.current && v.currentTime >= end && v.currentTime < end + 0.5) v.currentTime = segs[0][0];
        }
        // ~20 fps is plenty for the UI; the preview canvas runs its own 60 fps loop.
        setTime((prev) => (Math.abs(prev - v.currentTime) >= 0.05 || v.paused ? v.currentTime : prev));
        setPlaying(!v.paused);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const seek = useCallback((t: number) => {
    if (videoRef.current) videoRef.current.currentTime = t;
  }, []);
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  }, []);

  // Keyboard shortcuts (ignored while typing).
  const { undo, redo } = history;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, select, textarea')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const v = videoRef.current;
      if (!v) return;
      const t = v.currentTime;
      const c = clipRef.current;
      const end = v.duration && Number.isFinite(v.duration) ? v.duration : t + 30;
      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'j':
          seek(Math.max(0, t - 5));
          break;
        case 'l':
          seek(t + 5);
          break;
        case 'i':
          setClip({ start: t, end: c && c.end > t + 0.5 ? c.end : Math.min(end, t + 30) });
          break;
        case 'o':
          if (t > (c?.start ?? 0) + 0.5) setClip({ start: c?.start ?? Math.max(0, t - 30), end: t });
          break;
        case 'escape':
          setClip(null);
          setShowKeys(false);
          break;
        case '?':
          setShowKeys((s) => !s);
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seek, undo, redo]);

  const start = () => {
    if (!audio.current || !env) return;
    history.reset([]);
    setClip(null);
    setError('');
    setPhase('transcribing');
    setLoadPct(0);
    setProg({ done: 0, total: 0 });
    track('Transcribe started', { model: opts.model, language: opts.language || 'auto', translate: opts.translate });
    let used = 'unknown';
    const job = transcribe(audio.current, env, opts, {
      onDevice: (d) => {
        used = d;
        setDevice(d);
      },
      onLoading: setLoadPct,
      onWords: (w, done, total) => {
        history.replace((prev) => prev.concat(w));
        setProg({ done, total });
      },
    });
    cancelRef.current = job.cancel;
    job.promise
      .then(() => {
        setPhase('done');
        track('Transcribe finished', { model: opts.model, device: used });
        toast('Transcript ready. Check Hook Radar for the best moments 🎯');
      })
      .catch((e: Error) => {
        track('Transcribe failed', { model: opts.model, device: used });
        setError(
          /network|fetch/i.test(e.message)
            ? "Couldn't download the AI model. Check your connection and press Transcribe again (finished downloads are cached)."
            : e.message,
        );
        setPhase('error');
      });
  };

  const importSubtitles = async (f: File | undefined) => {
    if (!f) return;
    const parsed = parseSubtitles(await f.text());
    if (!parsed.length) {
      toast("That file doesn't look like .srt or .vtt subtitles.", 'err');
      return;
    }
    cancelRef.current();
    history.reset(parsed);
    setClip(null);
    setError('');
    setPhase('done');
    track('Subtitles imported');
    toast(`Imported ${parsed.length} words from ${f.name}`);
  };

  const stop = () => {
    cancelRef.current();
    setPhase(words.length ? 'done' : 'ready');
  };

  const style = useMemo(() => customize(STYLES.find((s) => s.id === styleId)!, tweaks), [styleId, tweaks]);
  // Captions and subtitle files only contain the words that survive the cuts.
  const heard = useMemo(() => keptWords(words, cutOpts), [words, cutOpts]);
  const lines = useMemo(() => buildLines(heard, Math.max(8, Math.round(style.maxChars / tweaks.scale))), [heard, style.maxChars, tweaks.scale]);
  const subtitleLines = useMemo(() => buildLines(heard, 42, 5), [heard]);
  const captions = captionsOn ? { style, y: captionY, emoji: emoji && isPro } : null;

  const range = clip ?? { start: 0, end: duration };
  const segments = useMemo(
    () => (range.end > range.start ? keptSegments(words, range, cutOpts) : []),
    [words, range.start, range.end, cutOpts],
  );
  segRef.current = segments;
  const outDuration = outputDuration(segments);
  const inRange = (w: Word) => w.end > range.start && w.start < range.end;
  const fillerCount = words.filter((w) => inRange(w) && isFiller(w.text)).length;
  const handCuts = words.filter((w) => w.cut).length;

  const audioOnly = !!dims && dims.w === 0;
  const scene: Scene = {
    lines,
    captions,
    title: titleOn ? title : null,
    progress: progressOn ? (tweaks.color ?? '#ff5c7a') : null,
    logo: isPro ? logo : null,
    audiogram: audioOnly && audio.current ? { audio: audio.current, palette, cover } : null,
  };

  const activeIdx = useMemo(() => {
    let lo = 0;
    let hi = words.length - 1;
    let idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (words[mid].start <= time) {
        idx = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return idx >= 0 && time <= words[idx].end + 0.3 ? idx : -1;
  }, [words, time]);

  const radar = useMemo(() => {
    if (!env || phase !== 'done' || !words.length) return { heat: [] as number[], suggestions: [] };
    const sentences = scoreSentences(words, env);
    const dur = duration || env.length * ENERGY_HOP;
    return { heat: heatmap(sentences, dur), suggestions: suggestClips(sentences, 15, 60, 6) };
  }, [env, words, phase, duration]);

  const { edit } = history;
  const editWord = useCallback((i: number, text: string) => edit((ws) => ws.map((w, j) => (j === i ? { ...w, text } : w))), [edit]);

  // Toggle a range: if its first word is kept, cut them all; otherwise bring them all back.
  const cutWords = useCallback(
    (from: number, to: number) =>
      edit((ws) => {
        const cut = !ws[from].cut;
        return ws.map((w, j) => (j < from || j > to ? w : cut ? { ...w, cut: true } : { text: w.text, start: w.start, end: w.end }));
      }),
    [edit],
  );

  const pickClip = useCallback(
    (c: Clip) => {
      setClip(c);
      seek(c.start);
    },
    [seek],
  );

  const base = file.name.replace(/\.[^.]+$/, '');

  // Headline idea: the Hook Radar title for this clip, else the clip's opening sentence.
  const suggestedTitle = useMemo(() => {
    const hit = radar.suggestions.find((s) => (clip ? Math.abs(s.start - clip.start) < 0.5 : true));
    if (hit) return hit.title;
    const from = clip?.start ?? 0;
    const to = clip?.end ?? Infinity;
    const first = heard.filter((w) => w.start >= from - 0.2 && w.start < to && !isFiller(w.text)).slice(0, 14);
    const end = first.findIndex((w) => /[.!?؟]$/.test(w.text));
    const text = first.slice(0, end >= 0 ? end + 1 : first.length).map((w) => w.text).join(' ');
    return text || null;
  }, [clip, radar.suggestions, heard]);

  // Post kit for the selected clip (or the whole video), from the words that survive the cuts.
  const kit = useMemo(() => {
    if (phase !== 'done' || !heard.length) return null;
    const inClip = heard.filter((w) => w.end > range.start && w.start < range.end);
    return buildPostKit(inClip, heard, titleOn ? title.text : '');
  }, [phase, heard, range.start, range.end, titleOn, title.text]);

  const share = async () => {
    if (!shareable) return;
    try {
      await navigator.share({ files: [shareable], title: shareable.name });
      track('Clip shared');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast("Your browser couldn't share the file. It's in your downloads.", 'warn');
    }
  };

  const runExports = async (clips: Clip[]) => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const { exportClip, isCanceled } = await import('../lib/exporter');
    let done = 0;
    try {
      for (let i = 0; i < clips.length; i++) {
        const c = clips[i];
        const label = clips.length > 1 ? `Rendering clip ${i + 1} of ${clips.length}…` : 'Rendering…';
        setExporting({ pct: 0, label });
        const out = await exportClip({
          file,
          segments: keptSegments(words, c, cutOpts),
          aspect,
          cropX,
          hd: hd && isPro,
          scene,
          signal: ctrl.signal,
          onProgress: (pct) => setExporting({ pct, label }),
        });
        const name = `${base}_${formatTime(c.start).replace(':', 'm')}s_${aspect.replace(':', 'x')}.${out.ext}`;
        download(name, out.blob, out.blob.type);
        const f = new File([out.blob], name, { type: out.blob.type });
        setShareable(typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] }) ? f : null);
        if (out.warning) toast(out.warning, 'warn');
        done++;
      }
      track('Export', { clips: done, aspect, hd: hd && isPro, style: captionsOn ? styleId : 'none', batch: clips.length > 1 });
      // A batch also gets one text file with a ready-to-post caption for every clip.
      if (clips.length > 1) {
        const kits = clips.map((c, i) =>
          kitToText(buildPostKit(heard.filter((w) => w.end > c.start && w.start < c.end), heard), `Clip ${i + 1} · ${formatTime(c.start)}–${formatTime(c.end)}`),
        );
        download(`${base}_post-kits.txt`, kits.join('\n'));
      }
      toast(done > 1 ? `✓ ${done} clips exported. Check your downloads.` : '✓ Exported! Check your downloads.');
    } catch (e) {
      if (isCanceled(e)) toast(done ? `Stopped after ${done} clip(s).` : 'Export cancelled.', 'warn');
      else toast('Export failed: ' + (e instanceof Error ? e.message : String(e)), 'err');
    } finally {
      // Counted even when a batch stops part-way: those clips are in the downloads.
      if (done) setExported((n) => n + done);
      setExporting(null);
      abortRef.current = null;
    }
  };

  const transcribing = phase === 'transcribing';
  const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;
  const exportBlocked = !canEncode ? 'Exporting needs a browser with WebCodecs: Chrome, Edge or Safari 26+.' : null;

  const steps: { label: string; state: 'done' | 'active' | 'todo' }[] = [
    { label: 'Transcribe', state: words.length && !transcribing ? 'done' : 'active' },
    { label: 'Pick a moment', state: clip ? 'done' : words.length && !transcribing ? 'active' : 'todo' },
    { label: 'Style captions', state: words.length && !transcribing ? (clip ? 'active' : 'todo') : 'todo' },
    { label: 'Export', state: exported ? 'done' : clip ? 'active' : 'todo' },
  ];

  return (
    <main className="mx-auto w-full max-w-[1500px] flex-1 p-3 sm:p-4">
      {/* Step guide */}
      <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1">
        <button className="btn-ghost shrink-0 !px-2.5" onClick={onClose} title="Back to home">
          ←
        </button>
        <span className="mr-2 max-w-[200px] shrink-0 truncate text-sm font-medium" title={file.name}>
          {file.name}
        </span>
        {steps.map((s, i) => (
          <div key={s.label} className="flex shrink-0 items-center gap-2">
            {i > 0 && <span className={`h-px w-6 ${s.state === 'todo' ? 'bg-line' : 'bg-hot/60'}`} />}
            <span
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                s.state === 'done'
                  ? 'border-green-500/40 bg-green-500/10 text-green-300'
                  : s.state === 'active'
                    ? 'border-hot/60 bg-hot/10 text-white'
                    : 'border-line text-muted'
              }`}
            >
              <span>{s.state === 'done' ? '✓' : i + 1}</span>
              {s.label}
            </span>
          </div>
        ))}
        <button className="btn-ghost ml-auto shrink-0 !px-2.5 text-xs" onClick={() => setShowKeys((v) => !v)} title="Keyboard shortcuts (?)">
          ⌨ Shortcuts
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <section className="flex min-w-0 flex-col gap-4">
          {/* Transcription controls */}
          <div className="card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select className="select" value={opts.model} disabled={transcribing} onChange={(e) => setOpts({ ...opts, model: e.target.value as ModelSize })} aria-label="Model">
                {MODELS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <select className="select" value={opts.language} disabled={transcribing} onChange={(e) => setOpts({ ...opts, language: e.target.value })} aria-label="Language">
                {LANGUAGES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <label className="flex cursor-pointer items-center gap-1.5 text-sm text-muted">
                <input type="checkbox" checked={opts.translate} disabled={transcribing} onChange={(e) => setOpts({ ...opts, translate: e.target.checked })} />
                Translate to English
              </label>
              <div className="ml-auto flex items-center gap-2">
                {device && phase === 'done' && (
                  <span className="rounded-full bg-panel-2 px-2 py-1 text-[10px] text-muted">{device === 'webgpu' ? '⚡ ran on GPU' : '🐢 ran on CPU'}</span>
                )}
                {!transcribing && (
                  <button className="btn-ghost !px-2.5 text-xs" onClick={() => subsInput.current?.click()} title="Already have subtitles? Import them instead of transcribing.">
                    📄 Import .srt
                  </button>
                )}
                <input
                  ref={subsInput}
                  type="file"
                  accept=".srt,.vtt,text/vtt"
                  hidden
                  onChange={(e) => {
                    void importSubtitles(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                {transcribing ? (
                  <button className="btn-ghost" onClick={stop}>
                    ■ Stop
                  </button>
                ) : (
                  <button className={words.length ? 'btn-ghost' : 'btn-primary'} disabled={phase === 'decoding'} onClick={start}>
                    {phase === 'decoding' ? 'Reading audio…' : words.length ? '↻ Re-transcribe' : '✨ Transcribe'}
                  </button>
                )}
              </div>
            </div>
            {transcribing && (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
                  <div className="grad-bg h-full transition-all duration-300" style={{ width: `${prog.total ? pct : loadPct}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  {prog.total
                    ? `Transcribing… ${pct}% · words appear live below`
                    : `Loading AI model${device ? (device === 'webgpu' ? ' on your GPU ⚡' : ' on CPU (slower: Chrome or Edge can use your GPU)') : ''}… ${Math.round(loadPct)}% · downloaded once, then cached`}
                </p>
              </div>
            )}
            {phase === 'error' && <p className="mt-2 text-sm text-hot">{error}</p>}
          </div>

          <SourcePlayer
            url={url}
            videoRef={videoRef}
            dims={dims}
            duration={duration}
            time={time}
            playing={playing}
            aspect={aspect}
            cropX={cropX}
            env={env}
            onCropX={setCropX}
            onMeta={(w, h, d) => {
              setDims({ w, h });
              // MediaRecorder WebMs report Infinity until fully read; the decoded audio length is used instead.
              if (Number.isFinite(d)) setDuration(d);
            }}
            onTogglePlay={togglePlay}
            onSeek={seek}
          />

          {phase === 'done' && (
            <div className="rise">
              <HookRadar
                heat={radar.heat}
                suggestions={radar.suggestions}
                duration={duration}
                time={time}
                clip={clip}
                isPro={isPro}
                onSeek={seek}
                onPick={pickClip}
                onUpgrade={onUpgrade}
              />
            </div>
          )}

          {phase === 'done' && words.length > 0 && (
            <CleanupPanel
              opts={cutOpts}
              before={range.end - range.start}
              after={outDuration}
              fillers={fillerCount}
              handCuts={handCuts}
              onChange={setCutOpts}
              onRestoreAll={() => edit((ws) => ws.map((w) => (w.cut ? { text: w.text, start: w.start, end: w.end } : w)))}
            />
          )}

          {words.length > 0 ? (
            <Transcript
              words={words}
              activeIdx={activeIdx}
              playing={playing}
              clip={clip}
              cutOpts={cutOpts}
              canUndo={history.canUndo}
              canRedo={history.canRedo}
              onSeek={seek}
              onSelect={pickClip}
              onEdit={editWord}
              onCut={cutWords}
              onUndo={undo}
              onRedo={redo}
            />
          ) : transcribing ? (
            <div className="card space-y-3 p-5" aria-label="Loading transcript">
              {[92, 78, 85, 60].map((w, i) => (
                <div key={i} className="shimmer h-4 rounded" style={{ width: `${w}%` }} />
              ))}
            </div>
          ) : (
            <div className="card flex flex-col items-center gap-3 p-10 text-center">
              <div className="grad-bg flex h-12 w-12 items-center justify-center rounded-2xl text-xl text-black">✨</div>
              <p className="font-semibold">Ready when you are</p>
              <p className="max-w-md text-sm text-muted">
                Press <b className="text-white">Transcribe</b> to generate word-perfect subtitles. The AI runs on your device: your video is never uploaded.
              </p>
            </div>
          )}
        </section>

        {/* Right rail: preview, style, export */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className="card p-4">
            <PhonePreview videoRef={videoRef} dims={dims} aspect={aspect} cropX={cropX} scene={scene} segments={segments} guides={guides} />
            <div className="mt-4 grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Aspect ratio">
              {(['9:16', '1:1', '4:5', '16:9'] as Aspect[]).map((a) => (
                <button
                  key={a}
                  role="radio"
                  aria-checked={aspect === a}
                  onClick={() => {
                    setAspect(a);
                    if (a === '16:9') setCaptionY(0.85);
                    else if (captionY === 0.85) setCaptionY(0.72);
                  }}
                  className={`rounded-lg border py-1.5 text-xs font-semibold transition ${aspect === a ? 'border-hot bg-hot/15' : 'border-line bg-panel-2 hover:border-muted/50'}`}
                >
                  {a}
                </button>
              ))}
            </div>
            {aspect === '9:16' && (
              <div className="mt-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-muted" title="Where each app puts its buttons and text. Shown here only, never in the export.">
                    Safe zones
                  </span>
                  <div className="ml-auto flex rounded-lg border border-line bg-panel-2 p-0.5 text-[11px]" role="radiogroup" aria-label="Safe-zone guides">
                    {([null, 'tiktok', 'reels', 'shorts'] as const).map((g) => (
                      <button
                        key={g ?? 'off'}
                        role="radio"
                        aria-checked={guides === g}
                        onClick={() => setGuides(g)}
                        className={`rounded-md px-2 py-0.5 ${guides === g ? 'bg-line text-white' : 'text-muted hover:text-white'}`}
                      >
                        {g ? SAFE_ZONES[g].name : 'Off'}
                      </button>
                    ))}
                  </div>
                </div>
                {guides && captionsOn && captionsCovered(guides, captionY) && (
                  <p className="rise mt-2 flex items-center justify-between gap-2 rounded-lg border border-warm/50 bg-warm/10 px-2.5 py-1.5 text-[11px]" role="status">
                    <span>Captions sit under {SAFE_ZONES[guides].name}'s own text.</span>
                    <button className="shrink-0 font-semibold underline" onClick={() => setCaptionY(safeCaptionY(guides))}>
                      Move them up
                    </button>
                  </p>
                )}
              </div>
            )}
          </div>

          <StylePanel
            isPro={isPro}
            styleId={styleId}
            captionsOn={captionsOn}
            captionY={captionY}
            emoji={emoji && isPro}
            tweaks={tweaks}
            onStyle={setStyleId}
            onCaptionsOn={setCaptionsOn}
            onCaptionY={setCaptionY}
            onEmoji={setEmoji}
            onTweaks={setTweaks}
            onUpgrade={onUpgrade}
          />

          <OverlayPanel
            isPro={isPro}
            title={title}
            titleOn={titleOn}
            suggestedTitle={suggestedTitle}
            progressOn={progressOn}
            logo={logo}
            audiogram={audioOnly ? { palette, cover } : null}
            onTitle={setTitle}
            onTitleOn={(v) => {
              setTitleOn(v);
              if (v && !title.text && suggestedTitle) setTitle({ ...title, text: suggestedTitle });
            }}
            onProgressOn={setProgressOn}
            onLogo={changeLogo}
            onPalette={setPalette}
            onCover={setCover}
            onUpgrade={onUpgrade}
            onError={(m) => toast(m, 'err')}
          />

          <ExportPanel
            isPro={isPro}
            clip={clip}
            duration={duration}
            outDuration={outDuration}
            audioOnly={audioOnly}
            shareable={shareable}
            time={time}
            hd={hd}
            canExport={!exportBlocked && !!duration && !!dims && outDuration > 0}
            exportBlocked={exportBlocked}
            exporting={exporting}
            hasWords={words.length > 0}
            suggestionCount={radar.suggestions.length}
            onClip={setClip}
            onPreview={() => {
              if (!clip) return;
              seek(clip.start);
              void videoRef.current?.play();
            }}
            onHd={setHd}
            onExport={() => void runExports([clip ?? { start: 0, end: duration }])}
            onBatch={() => void runExports(radar.suggestions.map((s) => ({ start: s.start, end: s.end })))}
            onCancel={() => abortRef.current?.abort()}
            onSubtitles={(k) => {
              track('Subtitle file', { format: k });
              if (k === 'srt') download(`${base}.srt`, toSRT(subtitleLines));
              else if (k === 'vtt') download(`${base}.vtt`, toVTT(subtitleLines), 'text/vtt');
              else download(`${base}.txt`, toTXT(words));
            }}
            onShare={() => void share()}
            onUpgrade={onUpgrade}
          />

          {kit && <PostKitPanel kit={kit} scope={clip ? 'clip' : 'video'} onCopy={(platform, part) => track('Post kit copied', { platform, part })} />}
        </aside>
      </div>

      {showKeys && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowKeys(false)}>
          <div className="card rise w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-3 font-semibold">Keyboard shortcuts</h3>
            <dl className="space-y-2 text-sm">
              {SHORTCUTS.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt>
                    <kbd className="rounded-md border border-line bg-panel-2 px-1.5 py-0.5 font-mono text-xs">{k}</kbd>
                  </dt>
                  <dd className="text-muted">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rise rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur ${
              t.tone === 'ok' ? 'border-green-500/40 bg-panel/95' : t.tone === 'warn' ? 'border-warm/50 bg-panel/95' : 'border-hot/60 bg-panel/95'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </main>
  );
}
