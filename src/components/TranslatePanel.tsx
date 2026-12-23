import { ArrowRight, Languages, Trash } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGES, guessLanguage, languageByCode } from '../lib/languages';
import { formatTime } from '../lib/subtitles';
import { NLLB_DOWNLOAD_MB, engineFor, nllbCached, sourceCues, translateCues, type Engine, type Translation } from '../lib/translate';
import type { Word } from '../lib/types';
import { Switch } from './ui';

type Props = {
  /** The transcript after cuts: what gets translated. */
  heard: Word[];
  /** The language chosen for transcription ('' = auto-detected). */
  spokenLanguage: string;
  translation: Translation | null;
  show: boolean;
  /** A new translation (or null to remove it). */
  onTranslation(t: Translation | null): void;
  /** The current translation, edited by hand. */
  onEdit(t: Translation): void;
  onShow(v: boolean): void;
};

type Work = { phase: 'download' | 'translate'; done: number; total: number } | null;

/** Translate the captions into another language, on the device. */
export default function TranslatePanel({ heard, spokenLanguage, translation, show, onTranslation, onEdit, onShow }: Props) {
  const cues = useMemo(() => sourceCues(heard), [heard]);
  const guessed = useMemo(() => {
    if (languageByCode(spokenLanguage)) return spokenLanguage;
    return guessLanguage(cues.slice(0, 40).map((c) => c.source).join(' '));
  }, [spokenLanguage, cues]);

  const [from, setFrom] = useState(translation?.from ?? guessed);
  const [to, setTo] = useState(translation?.to ?? (guessed === 'en' ? 'es' : 'en'));
  const [engine, setEngine] = useState<Engine | null>(null);
  const [cached, setCached] = useState(false);
  const [work, setWork] = useState<Work>(null);
  const [error, setError] = useState('');
  const cancel = useRef<() => void>(() => {});

  // Follow the transcript's language until the user picks one.
  const picked = useRef(!!translation);
  useEffect(() => {
    if (!picked.current) setFrom(guessed);
  }, [guessed]);

  useEffect(() => {
    let alive = true;
    setEngine(null);
    void engineFor(from, to).then((e) => alive && setEngine(e));
    void nllbCached().then((c) => alive && setCached(c));
    return () => {
      alive = false;
    };
  }, [from, to]);

  useEffect(() => () => cancel.current(), []);

  const stale = !!translation && translation.cues.map((c) => c.source).join('\n') !== cues.map((c) => c.source).join('\n');

  const start = () => {
    if (!engine) return;
    setError('');
    setWork({ phase: engine === 'nllb' && !cached ? 'download' : 'translate', done: 0, total: 1 });
    const job = translateCues(cues, from, to, engine, { onProgress: (phase, done, total) => setWork({ phase, done, total }) });
    cancel.current = job.cancel;
    job.promise
      .then((t) => {
        onTranslation(t);
        setCached(true);
      })
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : String(e);
        if (!/cancelled/i.test(message)) setError(`Couldn't translate: ${message}`);
      })
      .finally(() => {
        setWork(null);
        cancel.current = () => {};
      });
  };

  const pct = work ? Math.round((work.done / Math.max(1, work.total)) * 100) : 0;
  const target = languageByCode(translation?.to ?? to);

  return (
    <div className="card p-4" data-testid="translate">
      <div className="flex items-center justify-between gap-2">
        <span className="label flex items-center gap-2">
          <Languages className="h-4 w-4 text-muted" aria-hidden />
          Caption language
        </span>
        {translation && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
            Show {languageByCode(translation.to)?.name ?? translation.to}
            <Switch on={show} onClick={() => onShow(!show)} />
          </label>
        )}
      </div>
      <p className="hint mt-1">Translate the captions into any of {LANGUAGES.length} languages, on this device.</p>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <select
          className="select w-full"
          aria-label="Translate from"
          value={from}
          disabled={!!work}
          onChange={(e) => {
            picked.current = true;
            setFrom(e.target.value);
          }}
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
        <ArrowRight className="h-4 w-4 text-subtle" aria-hidden />
        <select className="select w-full" aria-label="Translate to" value={to} disabled={!!work} onChange={(e) => setTo(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </div>

      {engine && !work && from !== to && (
        <p className="hint mt-2">
          {engine === 'browser'
            ? "Uses your browser's built-in translator, on this device."
            : cached
              ? "Uses Reelsmith's translation model, already on this device."
              : `The first translation downloads Reelsmith's translation model (about ${NLLB_DOWNLOAD_MB} MB) once. After that it works offline. A computer on Wi-Fi is best.`}
        </p>
      )}

      {work ? (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Translation progress">
            <div className="h-full bg-hot transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <p className="hint">
              {work.phase === 'download' ? `Downloading the translation model: ${pct}%` : `Translating: ${work.done} of ${work.total} sentences`}
            </p>
            <button className="btn-quiet h-7 !px-2 text-xs" onClick={() => cancel.current()}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button className={`${translation ? 'btn-ghost' : 'btn-primary'} mt-3 w-full`} disabled={!engine || from === to || !cues.length} onClick={start}>
          <Languages className="h-4 w-4" aria-hidden />
          {from === to ? 'Choose another language' : translation ? 'Translate again' : engine === 'nllb' && !cached ? 'Download model and translate' : 'Translate captions'}
        </button>
      )}

      {error && (
        <p className="mt-2 text-xs text-hot" role="alert">
          {error}
        </p>
      )}
      {stale && !work && <p className="mt-2 text-xs text-amber-700">The transcript changed after it was translated. Translate again to update the captions.</p>}

      {translation && (
        <details className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-xs font-medium text-muted hover:text-fg">
            Edit the {target?.name ?? ''} captions ({translation.cues.length} sentences)
          </summary>
          <ol className="mt-2 max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {translation.cues.map((cue, i) => (
              <li key={`${cue.start}-${i}`} className="flex items-start gap-2">
                <span className="mt-2 w-9 shrink-0 font-mono text-[10px] text-subtle">{formatTime(cue.start)}</span>
                <input
                  className="select min-w-0 flex-1"
                  dir="auto"
                  aria-label={`Translation of sentence ${i + 1}`}
                  title={cue.source}
                  value={cue.text}
                  onChange={(e) => onEdit({ ...translation, cues: translation.cues.map((c, j) => (j === i ? { ...c, text: e.target.value } : c)) })}
                />
              </li>
            ))}
          </ol>
          <button className="btn-quiet mt-2 h-8 !px-2 text-xs" onClick={() => onTranslation(null)}>
            <Trash className="h-3.5 w-3.5" aria-hidden />
            Remove the translation
          </button>
        </details>
      )}
    </div>
  );
}
