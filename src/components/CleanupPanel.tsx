import type { CutOptions } from '../lib/cuts';

type Props = {
  opts: CutOptions;
  /** Length of the clip (or whole file) before and after cuts. */
  before: number;
  after: number;
  fillers: number;
  handCuts: number;
  onChange(o: CutOptions): void;
  onRestoreAll(): void;
};

const PAUSES: [number, string][] = [
  [0.35, 'Tight · 0.35 s'],
  [0.6, 'Natural · 0.6 s'],
  [1, 'Gentle · 1 s'],
];

function Switch({ on, onClick, label }: { on: boolean; onClick(): void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={onClick} className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'grad-bg' : 'bg-line'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  );
}

/** Jump-cut controls: remove long pauses and filler words in one click. */
export default function CleanupPanel({ opts, before, after, fillers, handCuts, onChange, onRestoreAll }: Props) {
  const saved = Math.max(0, before - after);
  const active = opts.silence !== null || opts.fillers || handCuts > 0;

  return (
    <div className="card p-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="label">✂ Clean up</span>
        <label className="flex items-center gap-2 text-sm">
          <Switch on={opts.silence !== null} label="Remove pauses" onClick={() => onChange({ ...opts, silence: opts.silence === null ? 0.6 : null })} />
          Remove pauses
          {opts.silence !== null && (
            <select className="select !h-7 !py-0 text-xs" value={opts.silence} onChange={(e) => onChange({ ...opts, silence: +e.target.value })} aria-label="Pause length">
              {PAUSES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch on={opts.fillers} label="Remove filler words" onClick={() => onChange({ ...opts, fillers: !opts.fillers })} />
          Remove “um”, “uh”
          <span className="text-xs text-muted">({fillers} found)</span>
        </label>
        <div className="ml-auto flex items-center gap-3 text-xs">
          {handCuts > 0 && (
            <button className="text-muted underline-offset-2 hover:text-white hover:underline" onClick={onRestoreAll}>
              restore {handCuts} cut word{handCuts > 1 ? 's' : ''}
            </button>
          )}
          {active && saved > 0.05 ? (
            <span className="rounded-full bg-green-500/15 px-2 py-1 font-medium text-green-300" data-testid="saved">
              −{saved.toFixed(1)} s · {Math.round((saved / Math.max(0.1, before)) * 100)}% tighter
            </span>
          ) : (
            <span className="text-muted">Tip: ✂ Cut words mode in the transcript removes any word</span>
          )}
        </div>
      </div>
    </div>
  );
}
