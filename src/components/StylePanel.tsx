import { CaseUpper, FaceSlightlySmiling, RotateCcw } from 'lucide-react';
import { HIGHLIGHT_COLORS, STYLES, type CaptionTweaks } from '../lib/captions';
import { ProBadge as Pro, Switch } from './ui';

type Props = {
  isPro: boolean;
  styleId: string;
  captionsOn: boolean;
  captionY: number;
  emoji: boolean;
  tweaks: CaptionTweaks;
  onStyle(id: string): void;
  onCaptionsOn(v: boolean): void;
  onCaptionY(v: number): void;
  onEmoji(v: boolean): void;
  onTweaks(t: CaptionTweaks): void;
  onResetPosition(): void;
  /** Opens the Pro dialog; `feature` names what was locked. */
  onUpgrade(feature: string): void;
};

export default function StylePanel(p: Props) {
  const current = STYLES.find((s) => s.id === p.styleId)!;
  const upper = p.tweaks.upper ?? current.upper;

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="label">Captions</span>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          Burn into video
          <Switch on={p.captionsOn} onClick={() => p.onCaptionsOn(!p.captionsOn)} />
        </label>
      </div>

      <div className={`grid grid-cols-2 gap-1.5 transition ${p.captionsOn ? '' : 'pointer-events-none opacity-40'}`}>
        {STYLES.map((s) => {
          const locked = s.pro && !p.isPro;
          const selected = p.styleId === s.id;
          return (
            <button
              key={s.id}
              onClick={() => (locked ? p.onUpgrade('caption-style') : p.onStyle(s.id))}
              aria-pressed={selected}
              className={`relative flex h-11 items-center justify-center truncate rounded-lg border px-2 text-sm transition ${
                selected ? 'border-hot bg-slate-900 ring-2 ring-hot/40' : 'border-slate-900 bg-slate-800 hover:bg-slate-700'
              }`}
              style={{
                fontFamily: s.font,
                fontWeight: s.weight,
                color: s.id === 'bubble' ? '#ff3d6e' : s.mode === 'line' ? '#fff' : s.active,
                textShadow: s.glow ? `0 0 10px ${s.active}` : undefined,
              }}
            >
              {s.upper ? s.name.toUpperCase() : s.name}
              {locked && (
                <span className="absolute right-1 top-0.5 font-sans">
                  <Pro />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className={`mt-4 space-y-3 transition ${p.captionsOn ? '' : 'pointer-events-none opacity-40'}`}>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-muted">
            Size · {Math.round(p.tweaks.scale * 100)}%
            <input type="range" className="w-full" min={0.5} max={2.5} step={0.05} value={p.tweaks.scale} onChange={(e) => p.onTweaks({ ...p.tweaks, scale: +e.target.value })} />
          </label>
          <label className="text-xs text-muted">
            Position
            <input type="range" className="w-full" min={0.05} max={0.95} step={0.01} value={p.captionY} onChange={(e) => p.onCaptionY(+e.target.value)} />
          </label>
        </div>

        <div>
          <div className="mb-1.5 flex items-center gap-2 text-xs text-muted">
            Highlight colour {!p.isPro && <Pro />}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => p.onTweaks({ ...p.tweaks, color: null })}
              className={`h-7 rounded-full border px-2.5 text-[11px] ${p.tweaks.color === null ? 'border-hot text-hot' : 'border-line text-muted'}`}
            >
              Auto
            </button>
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c}
                aria-label={`Highlight ${c}`}
                onClick={() => (p.isPro ? p.onTweaks({ ...p.tweaks, color: c }) : p.onUpgrade('highlight-colour'))}
                className={`h-7 w-7 rounded-full border-2 ring-1 ring-line transition hover:scale-110 ${p.tweaks.color === c ? 'border-fg' : 'border-transparent'}`}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => p.onTweaks({ ...p.tweaks, upper: !upper })}
            role="switch"
            aria-checked={upper}
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${upper ? 'border-hot bg-hot/[0.08] text-hot' : 'border-line bg-white text-muted hover:text-fg'}`}
          >
            <CaseUpper className="h-4 w-4" aria-hidden />
            All caps
          </button>
          <button
            onClick={() => (p.isPro ? p.onEmoji(!p.emoji) : p.onUpgrade('auto-emoji'))}
            role="switch"
            aria-checked={p.emoji}
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${p.emoji ? 'border-hot bg-hot/[0.08] text-hot' : 'border-line bg-white text-muted hover:text-fg'}`}
          >
            <FaceSlightlySmiling className="h-4 w-4" aria-hidden />
            Auto-emoji {!p.isPro && <Pro />}
          </button>
          <button
            onClick={p.onResetPosition}
            className="ml-auto flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-muted transition-colors hover:text-fg"
            title="Put the captions back in the centre, at the default height"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Reset position
          </button>
        </div>
      </div>
    </div>
  );
}
