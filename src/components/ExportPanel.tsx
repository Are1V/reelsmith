import { Crosshair, Download, Layers, Minus, Play, Plus, Share2, X } from 'lucide-react';
import { formatTime } from '../lib/subtitles';
import type { Clip } from '../lib/types';
import { ProBadge as Pro } from './ui';

type Props = {
  isPro: boolean;
  clip: Clip | null;
  duration: number;
  /** Length after jump cuts. */
  outDuration: number;
  audioOnly: boolean;
  /** The last exported file, offered to the system share sheet on phones. */
  shareable: File | null;
  time: number;
  hd: boolean;
  canExport: boolean;
  exportBlocked: string | null;
  exporting: { pct: number; label: string } | null;
  hasWords: boolean;
  suggestionCount: number;
  onClip(c: Clip | null): void;
  onPreview(): void;
  onHd(v: boolean): void;
  onExport(): void;
  onBatch(): void;
  onCancel(): void;
  onSubtitles(kind: 'srt' | 'vtt' | 'txt'): void;
  onShare(): void;
  /** Opens the Pro dialog; `feature` names what was locked. */
  onUpgrade(feature: string): void;
};

function Nudge({ label, onMinus, onPlus, onHere, value }: { label: string; value: number; onMinus(): void; onPlus(): void; onHere(): void }) {
  return (
    <div className="flex items-center gap-1">
      <span className="w-10 text-xs text-muted">{label}</span>
      <button className="btn-ghost h-8 w-8 !p-0" onClick={onMinus} aria-label={`${label} earlier`}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-16 text-center font-mono text-xs tabular-nums">
        {formatTime(value)}.{Math.floor((value % 1) * 10)}
      </span>
      <button className="btn-ghost h-8 w-8 !p-0" onClick={onPlus} aria-label={`${label} later`}>
        <Plus className="h-3.5 w-3.5" />
      </button>
      <button className="btn-ghost ml-1 h-8 !px-2 text-xs" onClick={onHere} title={`Set the ${label.toLowerCase()} at the playhead`}>
        <Crosshair className="h-3.5 w-3.5" aria-hidden />
        Here
      </button>
    </div>
  );
}

export default function ExportPanel(p: Props) {
  const c = p.clip;
  const len = c ? c.end - c.start : p.duration;
  const cut = len - p.outDuration > 0.05;
  const clamp = (x: number) => Math.min(p.duration, Math.max(0, x));
  const set = (start: number, end: number) => {
    start = clamp(start);
    end = clamp(end);
    if (end - start >= 0.5) p.onClip({ start, end });
  };

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <span className="label">Export</span>
        <span className="hidden text-[11px] text-muted lg:inline">
          <kbd className="rounded bg-line px-1">I</kbd> / <kbd className="rounded bg-line px-1">O</kbd> set in and out
        </span>
      </div>

      <div className="mt-2 rounded-xl bg-panel-2 p-3">
        {c ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold">
                Clip · <span className="font-mono">{len.toFixed(1)}s</span>
                {cut && <span className="font-mono text-emerald-700"> → {p.outDuration.toFixed(1)}s after cuts</span>}
                {p.outDuration > 90 && <span className="ml-2 text-[10px] text-amber-700">long for Shorts (≤60s)</span>}
              </span>
              <div className="flex gap-1">
                <button className="btn-quiet h-7 !px-2 text-xs" onClick={p.onPreview}>
                  <Play className="h-3.5 w-3.5" aria-hidden />
                  Preview
                </button>
                <button className="btn-quiet h-7 !px-2 text-xs" onClick={() => p.onClip(null)} aria-label="Clear the clip">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Nudge label="Start" value={c.start} onMinus={() => set(c.start - 0.2, c.end)} onPlus={() => set(c.start + 0.2, c.end)} onHere={() => set(p.time, c.end)} />
              <Nudge label="End" value={c.end} onMinus={() => set(c.start, c.end - 0.2)} onPlus={() => set(c.start, c.end + 0.2)} onHere={() => set(c.start, p.time)} />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">
            Exporting the <b className="text-fg">whole {p.audioOnly ? 'file as an audiogram' : 'video'}</b>
            {cut && <span className="text-emerald-700"> ({p.outDuration.toFixed(1)}s after cuts)</span>}. To make a clip, select words in the transcript, pick a Hook Radar moment, or set a start and end while playing.
          </p>
        )}
      </div>

      <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4" checked={p.hd && p.isPro} onChange={(e) => (p.isPro ? p.onHd(e.target.checked) : p.onUpgrade('1080p'))} />
        1080p {!p.isPro && <Pro />}
        <span className="text-xs text-muted">Free exports are 720p, never watermarked</span>
      </label>

      {p.exporting ? (
        <div className="mt-3 rounded-xl border border-hot/40 bg-hot/5 p-3">
          <div className="flex items-center justify-between text-sm">
            <span>{p.exporting.label}</span>
            <span className="font-mono">{Math.round(p.exporting.pct * 100)}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel-2">
            <div className="h-full bg-hot transition-[width] duration-200" style={{ width: `${p.exporting.pct * 100}%` }} />
          </div>
          <button className="btn-quiet mt-2 h-7 !px-2 text-xs" onClick={p.onCancel}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <button className="btn-primary btn-lg w-full" disabled={!p.canExport} onClick={p.onExport}>
            <Download className="h-4 w-4" aria-hidden />
            Export {p.audioOnly ? 'audiogram' : c ? 'clip' : 'video'}
            <span className="font-mono text-sm font-normal opacity-70">{p.outDuration.toFixed(1)}s</span>
          </button>
          {p.shareable && (
            <button className="btn-ghost btn-lg w-full" onClick={p.onShare}>
              <Share2 className="h-4 w-4" aria-hidden />
              Save or share the clip
            </button>
          )}
          {p.suggestionCount > 1 && (
            <button className="btn-ghost w-full" disabled={!p.canExport} onClick={() => (p.isPro ? p.onBatch() : p.onUpgrade('batch-export'))}>
              <Layers className="h-4 w-4" aria-hidden />
              Export all {p.suggestionCount} Hook Radar clips {!p.isPro && <Pro />}
            </button>
          )}
          {p.exportBlocked && <p className="text-xs text-warm">{p.exportBlocked}</p>}
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <span className="text-xs font-medium text-muted">Subtitle files</span>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {(['srt', 'vtt', 'txt'] as const).map((k) => (
            <button key={k} className="btn-ghost !px-2" disabled={!p.hasWords} onClick={() => p.onSubtitles(k)}>
              .{k.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
