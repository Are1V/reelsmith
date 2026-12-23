import { Scissors } from 'lucide-react';
import type { CutOptions } from '../lib/cuts';
import { Switch } from './ui';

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
  [0.35, 'Tight (0.35 s)'],
  [0.6, 'Natural (0.6 s)'],
  [1, 'Gentle (1 s)'],
];

/** Jump-cut controls: remove long pauses and filler words in one click. */
export default function CleanupPanel({ opts, before, after, fillers, handCuts, onChange, onRestoreAll }: Props) {
  const saved = Math.max(0, before - after);
  const active = opts.silence !== null || opts.fillers || handCuts > 0;

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className="label flex items-center gap-2">
          <Scissors className="h-4 w-4 text-muted" aria-hidden />
          Clean up
        </span>
        <label className="flex items-center gap-2 text-sm">
          <Switch on={opts.silence !== null} label="Remove pauses" onClick={() => onChange({ ...opts, silence: opts.silence === null ? 0.6 : null })} />
          Remove pauses
          {opts.silence !== null && (
            <select className="select !min-h-8 !py-0 sm:!text-xs" value={opts.silence} onChange={(e) => onChange({ ...opts, silence: +e.target.value })} aria-label="Pause length">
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
            <span className="rounded-md bg-emerald-500/10 px-2 py-1 font-medium text-emerald-300" data-testid="saved">
              −{saved.toFixed(1)} s · {Math.round((saved / Math.max(0.1, before)) * 100)}% tighter
            </span>
          ) : (
            <span className="text-muted">Tip: “Cut words” in the transcript removes any word you choose</span>
          )}
        </div>
      </div>
    </div>
  );
}
