import { useRef } from 'react';
import { loadImage } from '../lib/brand';
import { PALETTES, type LogoOptions, type TitleOptions } from '../lib/scene';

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

const Pro = () => <span className="rounded bg-warm/15 px-1 text-[9px] font-bold text-warm">PRO</span>;

function Toggle({ on, onClick, children }: { on: boolean; onClick(): void; children: React.ReactNode }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${on ? 'border-hot bg-hot/15' : 'border-line bg-panel-2 text-muted'}`}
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
            ▤ Headline
          </Toggle>
          {p.titleOn && (
            <div className="ml-auto flex rounded-lg border border-line bg-panel-2 p-0.5 text-[11px]">
              {(['box', 'plain'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => p.onTitle({ ...p.title, style: s })}
                  className={`rounded-md px-2 py-0.5 ${p.title.style === s ? 'bg-line text-white' : 'text-muted'}`}
                >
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
                ✨ Use the hook line: <span className="text-white/80">“{p.suggestedTitle}”</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Toggle on={p.progressOn} onClick={() => p.onProgressOn(!p.progressOn)}>
          ▬ Progress bar
        </Toggle>
        {p.logo ? (
          <>
            <Toggle on onClick={() => p.onLogo(null)}>
              ✕ Remove logo
            </Toggle>
            <div className="flex rounded-lg border border-line bg-panel-2 p-0.5 text-[11px]" aria-label="Logo position">
              {(
                [
                  ['tl', '↖'],
                  ['tr', '↗'],
                  ['br', '↘'],
                ] as const
              ).map(([c, icon]) => (
                <button
                  key={c}
                  onClick={() => p.onLogo({ ...p.logo!, corner: c })}
                  className={`rounded-md px-2 py-0.5 ${p.logo!.corner === c ? 'bg-line text-white' : 'text-muted'}`}
                >
                  {icon}
                </button>
              ))}
            </div>
          </>
        ) : (
          <Toggle on={false} onClick={() => (p.isPro ? logoInput.current?.click() : p.onUpgrade('logo'))}>
            ◎ Add your logo {!p.isPro && <Pro />}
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
                <button className="btn-ghost h-7 !px-2 text-xs" onClick={() => p.onCover(null)}>
                  ✕ Cover
                </button>
              ) : (
                <button className="btn-ghost h-7 !px-2 text-xs" onClick={() => coverInput.current?.click()}>
                  🖼 Cover image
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
