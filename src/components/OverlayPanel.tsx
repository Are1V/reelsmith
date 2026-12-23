import { ArrowDownRight, ArrowUpLeft, ArrowUpRight, Image, ImagePlus, PanelBottom, Type, X } from 'lucide-react';
import { useRef } from 'react';
import { loadImage } from '../lib/brand';
import { PALETTES, type LogoOptions, type TitleOptions } from '../lib/scene';
import { ProBadge as Pro } from './ui';

type Props = {
  isPro: boolean;
  title: TitleOptions;
  titleOn: boolean;
  suggestedTitle: string | null;
  progressOn: boolean;
  logo: LogoOptions | null;
  /** Audiogram settings, only for audio-only files. */
  audiogram: { palette: number; cover: ImageBitmap | null } | null;
  onTitle(t: TitleOptions): void;
  onTitleOn(v: boolean): void;
  onProgressOn(v: boolean): void;
  onLogo(l: LogoOptions | null): void;
  onPalette(i: number): void;
  onCover(c: ImageBitmap | null): void;
  /** Opens the Pro dialog; `feature` names what was locked. */
  onUpgrade(feature: string): void;
  onError(msg: string): void;
};

function Toggle({ on, onClick, children }: { on: boolean; onClick(): void; children: React.ReactNode }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${on ? 'border-hot bg-hot/[0.08] text-white' : 'border-line bg-panel-2 text-muted hover:text-white'}`}
    >
      {children}
    </button>
  );
}

/** Headline, progress bar, logo, and the audiogram look for audio files. */
export default function OverlayPanel(p: Props) {
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const pick = async (files: FileList | null, max: number, done: (img: ImageBitmap) => void) => {
    const f = files?.[0];
    if (!f) return;
    try {
      done(await loadImage(f, max));
    } catch {
      p.onError("Couldn't read that image. Try a PNG or JPG.");
    }
  };

  return (
    <div className="card p-4">
      <span className="label">Title & branding</span>

      <div className="mt-3 space-y-2">
        <div className="flex items-center gap-2">
          <Toggle on={p.titleOn} onClick={() => p.onTitleOn(!p.titleOn)}>
            <Type className="h-4 w-4" aria-hidden />
            Headline
          </Toggle>
          {p.titleOn && (
            <div className="segmented ml-auto" role="radiogroup" aria-label="Headline style">
              {(['box', 'plain'] as const).map((s) => (
                <button key={s} role="radio" aria-checked={p.title.style === s} onClick={() => p.onTitle({ ...p.title, style: s })} className="seg">
                  {s === 'box' ? 'White box' : 'Outline'}
                </button>
              ))}
            </div>
          )}
        </div>
        {p.titleOn && (
          <div className="rise space-y-1.5">
            <textarea
              className="select h-16 w-full resize-none !py-1.5 leading-snug"
              maxLength={90}
              placeholder="e.g. He didn't expect THIS 😳"
              value={p.title.text}
              onChange={(e) => p.onTitle({ ...p.title, text: e.target.value })}
              aria-label="Headline text"
              dir="auto"
            />
            {p.suggestedTitle && p.suggestedTitle !== p.title.text && (
              <button className="text-left text-[11px] text-muted hover:text-white" onClick={() => p.onTitle({ ...p.title, text: p.suggestedTitle! })}>
                Use the hook line: <span className="text-zinc-200">“{p.suggestedTitle}”</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Toggle on={p.progressOn} onClick={() => p.onProgressOn(!p.progressOn)}>
          <PanelBottom className="h-4 w-4" aria-hidden />
          Progress bar
        </Toggle>
        {p.logo ? (
          <>
            <Toggle on onClick={() => p.onLogo(null)}>
              <X className="h-4 w-4" aria-hidden />
              Remove logo
            </Toggle>
            <div className="segmented" role="radiogroup" aria-label="Logo position">
              {(
                [
                  ['tl', ArrowUpLeft, 'Top left'],
                  ['tr', ArrowUpRight, 'Top right'],
                  ['br', ArrowDownRight, 'Bottom right'],
                ] as const
              ).map(([c, Icon, name]) => (
                <button key={c} role="radio" aria-checked={p.logo!.corner === c} aria-label={name} onClick={() => p.onLogo({ ...p.logo!, corner: c })} className="seg">
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                </button>
              ))}
            </div>
          </>
        ) : (
          <Toggle on={false} onClick={() => (p.isPro ? logoInput.current?.click() : p.onUpgrade('logo'))}>
            <ImagePlus className="h-4 w-4" aria-hidden />
            Add your logo {!p.isPro && <Pro />}
          </Toggle>
        )}
        <input
          ref={logoInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void pick(e.target.files, 512, (image) => p.onLogo({ image, corner: 'tr' }));
            e.target.value = '';
          }}
        />
      </div>

      {p.audiogram && (
        <div className="mt-4 border-t border-line pt-3">
          <span className="label">Audiogram look</span>
          <div className="mt-2 flex items-center gap-1.5">
            {PALETTES.map((pal, i) => (
              <button
                key={pal.name}
                title={pal.name}
                aria-label={`${pal.name} background`}
                onClick={() => p.onPalette(i)}
                className={`h-7 w-7 rounded-full border-2 transition hover:scale-110 ${p.audiogram!.palette === i ? 'border-white' : 'border-transparent'}`}
                style={{ background: `linear-gradient(135deg, ${pal.colors[0]}, ${pal.colors[1]})` }}
              />
            ))}
            <div className="ml-auto">
              {p.audiogram.cover ? (
                <button className="btn-ghost h-8 !px-2.5 text-xs" onClick={() => p.onCover(null)}>
                  <X className="h-3.5 w-3.5" aria-hidden />
                  Remove cover
                </button>
              ) : (
                <button className="btn-ghost h-8 !px-2.5 text-xs" onClick={() => coverInput.current?.click()}>
                  <Image className="h-3.5 w-3.5" aria-hidden />
                  Cover image
                </button>
              )}
            </div>
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                void pick(e.target.files, 1024, p.onCover);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
