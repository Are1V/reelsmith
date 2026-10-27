import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ENERGY_HOP, decodeAudio, energyEnvelope } from '../lib/audio';
import { STYLES } from '../lib/captions';
import { heatmap, scoreSentences, suggestClips } from '../lib/hookRadar';
import { buildLines, download, formatTime, toSRT, toTXT, toVTT } from '../lib/subtitles';
import { transcribe } from '../lib/transcriber';
import type { Aspect, Clip, ModelSize, TranscribeOptions, Word } from '../lib/types';
import HookRadar from './HookRadar';
import PhonePreview from './PhonePreview';
import SourcePlayer from './SourcePlayer';
import Transcript from './Transcript';

const LANGUAGES: [string, string][] = [
  ['', 'Auto-detect'], ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'],
  ['it', 'Italian'], ['nl', 'Dutch'], ['ru', 'Russian'], ['uk', 'Ukrainian'], ['tr', 'Turkish'], ['ar', 'Arabic'],
  ['fa', 'Persian (Farsi/Dari)'], ['ps', 'Pashto'], ['ur', 'Urdu'], ['hi', 'Hindi'], ['bn', 'Bengali'], ['he', 'Hebrew'],
  ['zh', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['id', 'Indonesian'], ['ms', 'Malay'], ['vi', 'Vietnamese'],
  ['th', 'Thai'], ['pl', 'Polish'], ['sv', 'Swedish'], ['sw', 'Swahili'],
];

const MODELS: [ModelSize, string][] = [
  ['tiny', 'Fast (≈40 MB)'],
  ['base', 'Balanced (≈80 MB)'],
  ['small', 'Accurate (≈250 MB)'],
];

type Phase = 'decoding' | 'ready' | 'transcribing' | 'done' | 'error';

type Props = { file: File; isPro: boolean; onUpgrade(): void; onClose(): void };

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
  const [words, setWords] = useState<Word[]>([]);
  const cancelRef = useRef<() => void>(() => {});

  const [clip, setClip] = useState<Clip | null>(null);
  const [aspect, setAspect] = useState<Aspect>('9:16');
  const [cropX, setCropX] = useState(0.5);
  const [styleId, setStyleId] = useState('karaoke');
  const [captionsOn, setCaptionsOn] = useState(true);
  const [captionY, setCaptionY] = useState(0.72);
  const [emoji, setEmoji] = useState(false);
  const [hd, setHd] = useState(false);
  const [exporting, setExporting] = useState<number | null>(null);
  const [exportMsg, setExportMsg] = useState('');

  // 1. Decode audio as soon as the file arrives.
  useEffect(() => {
    let alive = true;
    decodeAudio(file)
      .then((a) => {
        if (!alive) return;
        audio.current = a;
        setEnv(energyEnvelope(a));
        setDuration((d) => d || a.length / 16000);
        setPhase('ready');
      })
      .catch(() => {
        if (!alive) return;
        setError("Couldn't read the audio in this file. Try an MP4 or WebM, or convert it first.");
        setPhase('error');
      });
    return () => {
      alive = false;
      cancelRef.current();
    };
  }, [file]);

  // 2. Playhead clock (rAF, so the karaoke highlight is smooth); loops the selected clip.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        if (clip && !v.paused && v.currentTime >= clip.end && v.currentTime < clip.end + 0.5) v.currentTime = clip.start;
        // ~20 fps is plenty for the UI; the preview canvas runs its own 60 fps loop.
        setTime((prev) => (Math.abs(prev - v.currentTime) >= 0.05 || v.paused ? v.currentTime : prev));
        setPlaying(!v.paused);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [clip]);

  const seek = useCallback((t: number) => {
    if (videoRef.current) videoRef.current.currentTime = t;
  }, []);
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  }, []);

  // Space bar = play/pause (unless typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

  const start = () => {
    if (!audio.current || !env) return;
    setWords([]);
    setClip(null);
    setPhase('transcribing');
    setLoadPct(0);
    setProg({ done: 0, total: 0 });
    const job = transcribe(audio.current, env, opts, {
      onDevice: setDevice,
      onLoading: setLoadPct,
      onWords: (w, done, total) => {
        setWords((prev) => prev.concat(w));
        setProg({ done, total });
      },
    });
    cancelRef.current = job.cancel;
    job.promise
      .then(() => setPhase('done'))
      .catch((e: Error) => {
        setError(
          /network|fetch/i.test(e.message)
            ? "Couldn't download the AI model. Check your connection and press Transcribe again (finished downloads are cached)."
            : e.message,
        );
        setPhase('error');
      });
  };

  const stop = () => {
    cancelRef.current();
    setPhase(words.length ? 'done' : 'ready');
  };

  const style = STYLES.find((s) => s.id === styleId)!;
  const lines = useMemo(() => buildLines(words, style.maxChars), [words, style.maxChars]);
  const subtitleLines = useMemo(() => buildLines(words, 42, 5), [words]);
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

  const editWord = useCallback((i: number, text: string) => {
    setWords((ws) => ws.map((w, j) => (j === i ? { ...w, text } : w)));
  }, []);

  const pickClip = useCallback(
    (c: Clip) => {
      setClip(c);
      seek(c.start);
    },
    [seek],
  );

  const doExport = async () => {
    const c = clip ?? { start: 0, end: duration };
    setExporting(0);
    setExportMsg('');
    try {
      // Loaded on demand: the encoder isn't needed until the first export.
      const { exportClip } = await import('../lib/exporter');
      const out = await exportClip({
        file,
        clip: c,
        aspect,
        cropX,
        hd: hd && isPro,
        lines,
        captions: captionsOn ? { style, y: captionY, emoji: emoji && isPro } : null,
        onProgress: setExporting,
      });
      const base = file.name.replace(/\.[^.]+$/, '');
      download(`${base}_${formatTime(c.start).replace(':', 'm')}s_${aspect.replace(':', 'x')}.${out.ext}`, out.blob, out.blob.type);
      setExportMsg(out.warning ?? '✓ Exported! Check your downloads.');
    } catch (e) {
      setExportMsg('Export failed: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setExporting(null);
    }
  };

  const base = file.name.replace(/\.[^.]+$/, '');
  const hasVideo = !!dims && dims.w > 0;
  const transcribing = phase === 'transcribing';
  const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

  return (
    <main className="mx-auto grid w-full max-w-[1500px] flex-1 gap-4 p-4 lg:grid-cols-[1fr_380px]">
      <section className="flex min-w-0 flex-col gap-4">
        {/* Transcription bar */}
        <div className="card flex flex-wrap items-center gap-3 p-3">
          <button className="btn-ghost !px-2.5" onClick={onClose} title="Close">
            ←
          </button>
          <span className="max-w-[220px] truncate text-sm font-medium" title={file.name}>
            {file.name}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select className="select" value={opts.model} disabled={transcribing} onChange={(e) => setOpts({ ...opts, model: e.target.value as ModelSize })}>
              {MODELS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select className="select" value={opts.language} disabled={transcribing} onChange={(e) => setOpts({ ...opts, language: e.target.value })}>
              {LANGUAGES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-sm text-muted">
              <input type="checkbox" checked={opts.translate} disabled={transcribing} onChange={(e) => setOpts({ ...opts, translate: e.target.checked })} />
              Translate → English
            </label>
            {transcribing ? (
              <button className="btn-ghost" onClick={stop}>
                Stop
              </button>
            ) : (
              <button className="btn-primary" disabled={phase === 'decoding'} onClick={start}>
                {phase === 'decoding' ? 'Reading audio…' : words.length ? 'Re-transcribe' : '✨ Transcribe'}
              </button>
            )}
          </div>
          {transcribing && (
            <div className="w-full">
              <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
                <div className="grad-bg h-full transition-all" style={{ width: `${prog.total ? pct : loadPct}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {prog.total
                  ? `Transcribing… ${pct}% · words appear live below`
                  : `Loading AI model${device ? ` on ${device === 'webgpu' ? 'your GPU (WebGPU) ⚡' : 'CPU (WASM): slower, try Chrome for GPU'}` : ''}… ${Math.round(loadPct)}% · downloaded once, then cached`}
              </p>
            </div>
          )}
          {phase === 'error' && <p className="w-full text-sm text-hot">{error}</p>}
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
        )}

        {words.length > 0 ? (
          <Transcript words={words} activeIdx={activeIdx} playing={playing} clip={clip} onSeek={seek} onSelect={pickClip} onEdit={editWord} />
        ) : (
          phase !== 'transcribing' && (
            <div className="card p-8 text-center text-muted">
              Press <b className="text-white">✨ Transcribe</b> to generate subtitles. The AI runs on your device; your video is never uploaded.
            </div>
          )
        )}
      </section>

      {/* Right rail: preview + export */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] lg:overflow-y-auto">
        <div className="card p-4">
          <PhonePreview videoRef={videoRef} dims={dims} aspect={aspect} cropX={cropX} lines={lines} captions={captionsOn ? { style, y: captionY, emoji: emoji && isPro } : null} />

          <div className="mt-4 grid grid-cols-4 gap-1.5">
            {(['9:16', '1:1', '4:5', '16:9'] as Aspect[]).map((a) => (
              <button
                key={a}
                onClick={() => {
                  setAspect(a);
                  if (a === '16:9') setCaptionY(0.85);
                  else if (captionY === 0.85) setCaptionY(0.72);
                }}
                className={`rounded-lg border py-1.5 text-xs font-semibold ${aspect === a ? 'border-hot bg-hot/15' : 'border-line bg-panel-2'}`}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        <div className="card p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="label">Caption style</span>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={captionsOn} onChange={(e) => setCaptionsOn(e.target.checked)} /> Burn in
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STYLES.map((s) => {
              const locked = s.pro && !isPro;
              return (
                <button
                  key={s.id}
                  onClick={() => (locked ? onUpgrade() : setStyleId(s.id))}
                  className={`relative truncate rounded-lg border px-2 py-2 text-sm ${styleId === s.id ? 'border-hot bg-hot/15' : 'border-line bg-panel-2'}`}
                  style={{ fontFamily: s.font, fontWeight: s.weight, color: s.id === 'bubble' ? '#ff3d6e' : s.active }}
                >
                  {s.upper ? s.name.toUpperCase() : s.name}
                  {locked && <span className="absolute right-1 top-0.5 font-sans text-[10px] font-bold text-warm">PRO</span>}
                </button>
              );
            })}
          </div>
          <label className="mt-3 block text-xs text-muted">
            Position
            <input type="range" className="w-full" min={0.15} max={0.9} step={0.01} value={captionY} onChange={(e) => setCaptionY(+e.target.value)} />
          </label>
          <label className="mt-1 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={emoji && isPro} onChange={(e) => (isPro ? setEmoji(e.target.checked) : onUpgrade())} />
            Auto-emoji 🔥 {!isPro && <span className="text-[10px] font-bold text-warm">PRO</span>}
          </label>
        </div>

        <div className="card p-4">
          <span className="label">Export clip</span>
          <div className="mt-2 rounded-lg bg-panel-2 p-2.5 text-sm">
            {clip ? (
              <div className="flex items-center justify-between">
                <span className="font-mono">
                  {formatTime(clip.start)} → {formatTime(clip.end)} ({Math.round(clip.end - clip.start)}s)
                </span>
                <button className="text-xs text-muted underline" onClick={() => setClip(null)}>
                  clear
                </button>
              </div>
            ) : (
              <span className="text-muted">Whole video. Drag across transcript words or pick a Hook Radar clip.</span>
            )}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={hd && isPro} onChange={(e) => (isPro ? setHd(e.target.checked) : onUpgrade())} />
            1080p {!isPro && <span className="text-[10px] font-bold text-warm">PRO</span>}
            <span className="text-xs text-muted">(free: 720p, no watermark)</span>
          </label>
          <button className="btn-primary mt-3 w-full" disabled={!hasVideo || exporting !== null || !duration} onClick={doExport}>
            {exporting !== null ? `Rendering… ${Math.round(exporting * 100)}%` : '⬇ Export MP4'}
          </button>
          {exporting !== null && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-2">
              <div className="grad-bg h-full" style={{ width: `${exporting * 100}%` }} />
            </div>
          )}
          {exportMsg && <p className="mt-2 text-xs text-muted">{exportMsg}</p>}

          <div className="mt-4 border-t border-line pt-3">
            <span className="label">Subtitle files</span>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              <button className="btn-ghost" disabled={!words.length} onClick={() => download(`${base}.srt`, toSRT(subtitleLines))}>
                .SRT
              </button>
              <button className="btn-ghost" disabled={!words.length} onClick={() => download(`${base}.vtt`, toVTT(subtitleLines), 'text/vtt')}>
                .VTT
              </button>
              <button className="btn-ghost" disabled={!words.length} onClick={() => download(`${base}.txt`, toTXT(words))}>
                .TXT
              </button>
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
