import { formatTime } from '../lib/subtitles';
import type { Clip } from '../lib/types';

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

const Pro = () => <span className="rounded bg-warm/15 px-1 text-[9px] font-bold text-warm">PRO</span>;

function Nudge({ label, onMinus, onPlus, onHere, value }: { label: string; value: number; onMinus(): void; onPlus(): void; onHere(): void }) {
  return (
    <div className="flex items-center gap-1">
      <span className="w-9 text-[11px] text-muted">{label}</span>
      <button className="h-7 w-7 rounded-md bg-line text-xs hover:bg-muted/30" onClick={onMinus} aria-label={`${label} earlier`}>
        −
      </button>
      <span className="w-14 text-center font-mono text-xs">{formatTime(value)}.{Math.floor((value % 1) * 10)}</span>
      <button className="h-7 w-7 rounded-md bg-line text-xs hover:bg-muted/30" onClick={onPlus} aria-label={`${label} later`}>
        +
      </button>
      <button className="ml-1 h-7 rounded-md bg-line px-2 text-[10px] text-muted hover:bg-muted/30" onClick={onHere} title={`Set ${label.toLowerCase()} at playhead`}>
        ⌖ here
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
        <span className="text-[10px] text-muted">
          <kbd className="rounded bg-line px-1">I</kbd> / <kbd className="rounded bg-line px-1">O</kbd> set in / out
        </span>
      </div>

      <div className="mt-2 rounded-xl bg-panel-2 p-3">
        {c ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold">
                Clip · <span className="font-mono">{len.toFixed(1)}s</span>
                {cut && <span className="font-mono text-green-300"> → {p.outDuration.toFixed(1)}s ✂</span>}
                {p.outDuration > 90 && <span className="ml-2 text-[10px] text-warm">long for Shorts (≤60s)</span>}
              </span>
              <div className="flex gap-2">
                <button className="text-xs text-white underline-offset-2 hover:underline" onClick={p.onPreview}>
                  ▶ preview
                </button>
                <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => p.onClip(null)}>
                  clear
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
            Exporting the <b className="text-white">whole {p.audioOnly ? 'file as an audiogram' : 'video'}</b>
            {cut && <span className="text-green-300"> ({p.outDuration.toFixed(1)}s after cuts)</span>}. To make a clip, drag across transcript words, pick a Hook Radar moment, or press <kbd className="rounded bg-line px-1">I</kbd> and <kbd className="rounded bg-line px-1">O</kbd> while playing.
          </p>
        )}
      </div>

      <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={p.hd && p.isPro} onChange={(e) => (p.isPro ? p.onHd(e.target.checked) : p.onUpgrade('1080p'))} />
        1080p {!p.isPro && <Pro />}
        <span className="text-xs text-muted">· free: 720p, never a watermark</span>
      </label>

      {p.exporting ? (
        <div className="mt-3 rounded-xl border border-hot/40 bg-hot/5 p-3">
          <div className="flex items-center justify-between text-sm">
            <span>{p.exporting.label}</span>
            <span className="font-mono">{Math.round(p.exporting.pct * 100)}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel-2">
            <div className="grad-bg h-full transition-[width] duration-200" style={{ width: `${p.exporting.pct * 100}%` }} />
          </div>
          <button className="mt-2 text-xs text-muted underline" onClick={p.onCancel}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <button className="btn-primary h-11 w-full text-base" disabled={!p.canExport} onClick={p.onExport}>
            ⬇ Export {p.audioOnly ? 'audiogram' : c ? 'clip' : 'video'}
            <span className="ml-1 font-mono text-sm opacity-70">· {p.outDuration.toFixed(1)}s</span>
          </button>
          {p.shareable && (
            <button className="btn-ghost w-full" onClick={p.onShare}>
              📤 Share to TikTok, Instagram…
            </button>
          )}
          {p.suggestionCount > 1 && (
            <button className="btn-ghost w-full" disabled={!p.canExport} onClick={() => (p.isPro ? p.onBatch() : p.onUpgrade('batch-export'))}>
              ⚡ Export all {p.suggestionCount} Hook Radar clips {!p.isPro && <Pro />}
            </button>
          )}
          {p.exportBlocked && <p className="text-xs text-warm">{p.exportBlocked}</p>}
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <span className="label">Subtitle files</span>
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
