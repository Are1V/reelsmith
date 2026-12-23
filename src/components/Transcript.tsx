import { Redo2, Search, Undo2 } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isRemoved, type CutOptions } from '../lib/cuts';
import { formatTime } from '../lib/subtitles';
import type { Clip, Word } from '../lib/types';

type Props = {
  words: Word[];
  activeIdx: number;
  playing: boolean;
  clip: Clip | null;
  cutOpts: CutOptions;
  canUndo: boolean;
  canRedo: boolean;
  onSeek(t: number): void;
  onSelect(clip: Clip): void;
  onEdit(i: number, text: string): void;
  /** Toggle the hand-cut flag on words from..to (inclusive). */
  onCut(from: number, to: number): void;
  onUndo(): void;
  onRedo(): void;
};

type Mode = 'select' | 'cut';

type Para = { from: number; to: number };

/** Split into paragraphs on long pauses so huge transcripts re-render one paragraph at a time. */
function paragraphs(words: Word[]): Para[] {
  const out: Para[] = [];
  let from = 0;
  for (let i = 1; i <= words.length; i++) {
    const brk =
      i === words.length ||
      words[i].start - words[i - 1].end > 1.5 ||
      (i - from > 60 && /[.!?؟]$/.test(words[i - 1].text));
    if (brk) {
      out.push({ from, to: i });
      from = i;
    }
  }
  return out;
}

const Paragraph = memo(function Paragraph(p: {
  words: Word[];
  para: Para;
  active: number;
  selFrom: number;
  selTo: number;
  mode: Mode;
  cutOpts: CutOptions;
  query: string;
  editing: number;
  onDown(i: number, pointerType: string): void;
  onEnter(i: number): void;
  onTap(i: number): void;
  onDouble(i: number): void;
  onCommit(i: number, text: string | null): void;
}) {
  const items = [];
  for (let i = p.para.from; i < p.para.to; i++) {
    const w = p.words[i];
    if (i === p.editing) {
      items.push(
        <input
          key={i}
          autoFocus
          defaultValue={w.text}
          className="mx-0.5 w-28 rounded bg-white px-1 text-fg outline outline-hot"
          onBlur={(e) => p.onCommit(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') p.onCommit(i, e.currentTarget.value);
            if (e.key === 'Escape') p.onCommit(i, null);
          }}
        />,
      );
      continue;
    }
    const inSel = i >= p.selFrom && i <= p.selTo;
    const hit = p.query && w.text.toLowerCase().includes(p.query);
    const gone = isRemoved(w, p.cutOpts);
    items.push(
      <span
        key={i}
        data-i={i}
        onPointerDown={(e) => p.onDown(i, e.pointerType)}
        onPointerEnter={() => p.onEnter(i)}
        onClick={() => p.onTap(i)}
        onDoubleClick={() => p.mode === 'select' && p.onDouble(i)}
        title={gone ? (w.cut ? 'Cut. Use “Cut words” mode to bring it back' : 'Filler word: removed') : undefined}
        className={`cursor-pointer rounded px-[2px] py-[1px] transition-colors ${
          i === p.active
            ? 'bg-amber-200 text-slate-900'
            : inSel
              ? p.mode === 'cut'
                ? 'bg-red-100 text-red-900'
                : 'bg-hot/15 text-fg'
              : hit
                ? 'bg-yellow-200'
                : 'hover:bg-panel-2'
        } ${gone ? 'text-subtle line-through decoration-red-500/80 decoration-2' : ''}`}
      >
        {w.text}
      </span>,
      ' ',
    );
  }
  return (
    <p className="mb-4 leading-8" dir="auto">
      <span className="mr-2 select-none font-mono text-[11px] tabular-nums text-subtle">{formatTime(p.words[p.para.from].start)}</span>
      {items}
    </p>
  );
});

export default function Transcript({ words, activeIdx, playing, clip, cutOpts, canUndo, canRedo, onSeek, onSelect, onEdit, onCut, onUndo, onRedo }: Props) {
  const paras = useMemo(() => paragraphs(words), [words]);
  const box = useRef<HTMLDivElement>(null);
  const dragFrom = useRef<number | null>(null);
  const [dragTo, setDragTo] = useState<number | null>(null);
  const [editing, setEditing] = useState(-1);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<Mode>('select');
  // Touch screens: the first tapped word of a clip, waiting for the last one.
  const [anchor, setAnchor] = useState<number | null>(null);
  const coarse = useMemo(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, []);
  const q = query.trim().toLowerCase();

  // Selection shown: live drag, a tapped first word, otherwise the current clip.
  let selFrom = -1;
  let selTo = -1;
  if (dragFrom.current !== null && dragTo !== null) {
    selFrom = Math.min(dragFrom.current, dragTo);
    selTo = Math.max(dragFrom.current, dragTo);
  } else if (anchor !== null && mode === 'select' && anchor < words.length) {
    selFrom = selTo = anchor;
  } else if (clip && mode === 'select') {
    selFrom = words.findIndex((w) => w.end > clip.start + 0.1);
    for (let i = words.length - 1; i >= 0; i--)
      if (words[i].start < clip.end - 0.1) {
        selTo = i;
        break;
      }
  }

  useEffect(() => {
    const up = () => {
      const from = dragFrom.current;
      if (from === null) return;
      const to = dragTo ?? from;
      dragFrom.current = null;
      setDragTo(null);
      if (mode === 'cut') onCut(Math.min(from, to), Math.max(from, to));
      else if (to === from) onSeek(words[from].start);
      else {
        const a = Math.min(from, to);
        const b = Math.max(from, to);
        onSelect({ start: Math.max(0, words[a].start - 0.15), end: words[b].end + 0.3 });
      }
    };
    // A cancelled pointer (the browser took over to scroll) ends the drag without changing anything.
    const cancel = () => {
      dragFrom.current = null;
      setDragTo(null);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [dragTo, words, mode, onSeek, onSelect, onCut]);

  // Follow the playhead while playing, inside the transcript box only. (scrollIntoView would also
  // scroll the page, pulling it away from the video the user is watching.) Following pauses for a
  // few seconds after the user scrolls or touches the transcript, so it never fights them.
  const touched = useRef(0);
  const holdFollow = useCallback(() => {
    touched.current = Date.now();
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!playing || activeIdx < 0 || !el || Date.now() - touched.current < 4000) return;
    const word = el.querySelector<HTMLElement>(`[data-i="${activeIdx}"]`);
    if (!word) return;
    const b = el.getBoundingClientRect();
    const w = word.getBoundingClientRect();
    if (w.top >= b.top + 24 && w.bottom <= b.bottom - 24) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Bring the word to about a third of the way down, so the next lines are visible too.
    el.scrollTo({ top: el.scrollTop + (w.top - b.top) - b.height / 3, behavior: reduced ? 'auto' : 'smooth' });
  }, [activeIdx, playing]);

  // Stable handlers so memoised paragraphs only re-render when their own words change state.
  const editRef = useRef(onEdit);
  editRef.current = onEdit;
  const touch = useRef(false);
  const latest = useRef({ mode, words, anchor, onSeek, onSelect, onCut });
  latest.current = { mode, words, anchor, onSeek, onSelect, onCut };

  const onDown = useCallback((i: number, pointerType: string) => {
    touch.current = pointerType === 'touch';
    // A finger scrolls the transcript, so touch works by taps (handled on click) instead of drags.
    if (touch.current) return;
    dragFrom.current = i;
    setDragTo(i);
  }, []);
  /** Touch: tap the first word of a clip, then the last. Tapping the first word again cancels. */
  const onTap = useCallback((i: number) => {
    if (!touch.current) return;
    const { mode, words, anchor, onSeek, onSelect, onCut } = latest.current;
    if (mode === 'cut') return onCut(i, i);
    if (anchor === null || anchor === i || anchor >= words.length) {
      setAnchor(anchor === i ? null : i);
      onSeek(words[i].start);
      return;
    }
    setAnchor(null);
    const a = Math.min(anchor, i);
    const b = Math.max(anchor, i);
    onSelect({ start: Math.max(0, words[a].start - 0.15), end: words[b].end + 0.3 });
  }, []);
  const onEnter = useCallback((i: number) => {
    if (dragFrom.current !== null) setDragTo(i);
  }, []);
  const onCommit = useCallback((i: number, text: string | null) => {
    if (text !== null && text.trim()) editRef.current(i, text.trim());
    setEditing(-1);
  }, []);

  const matches = q ? words.filter((w) => w.text.toLowerCase().includes(q)).length : 0;
  const jump = () => {
    const after = words.findIndex((w, i) => i > activeIdx && w.text.toLowerCase().includes(q));
    const idx = after >= 0 ? after : words.findIndex((w) => w.text.toLowerCase().includes(q));
    if (idx >= 0) onSeek(words[idx].start);
  };

  return (
    <div className="card flex min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <span className="label mr-1">Transcript</span>
        <div className="segmented" role="radiogroup" aria-label="Transcript mode">
          {(
            [
              ['select', 'Select clip'],
              ['cut', 'Cut words'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              onClick={() => {
                setMode(m);
                setAnchor(null);
              }}
              className={`seg ${m === 'cut' && mode === m ? '!bg-red-600 !text-white' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          <button className="btn-ghost h-8 w-8 !p-0" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
            <Undo2 className="h-4 w-4" />
          </button>
          <button className="btn-ghost h-8 w-8 !p-0" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
            <Redo2 className="h-4 w-4" />
          </button>
        </div>
        <div className="relative ml-auto flex items-center gap-1.5">
          <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-subtle" aria-hidden />
          <input
            className="select w-36 !pl-8"
            type="search"
            placeholder="Search"
            aria-label="Search the transcript"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && jump()}
          />
          {q && <span className="text-xs tabular-nums text-muted">{matches}</span>}
        </div>
      </div>
      <p className="border-b border-line px-4 py-2 text-xs text-muted" aria-live="polite">
        {mode === 'cut'
          ? coarse
            ? 'Tap words to cut them from the clip. Tap again to bring them back.'
            : 'Click or drag across words to cut them from the clip. Click again to bring them back.'
          : coarse
            ? anchor !== null
              ? 'Now tap the last word of your clip. Tap the first word again to cancel.'
              : 'Tap the first word of a clip, then the last. Double-tap a word to fix it.'
            : 'Click a word to jump there, drag across words to make a clip, double-click a word to fix it.'}
      </p>
      <div
        ref={box}
        className="max-h-[50vh] min-h-[200px] flex-1 select-none overflow-y-auto overscroll-contain p-4 text-[15px] lg:max-h-[60vh]"
        onWheel={holdFollow}
        onTouchMove={holdFollow}
        onPointerDown={holdFollow}
        onKeyDown={holdFollow}
      >
        {paras.map((para) => {
          const has = (i: number) => i >= para.from && i < para.to;
          const overlaps = selTo >= para.from && selFrom < para.to;
          return (
            <Paragraph
              key={para.from}
              words={words}
              para={para}
              active={has(activeIdx) ? activeIdx : -1}
              selFrom={overlaps ? selFrom : -1}
              selTo={overlaps ? selTo : -1}
              mode={mode}
              cutOpts={cutOpts}
              query={q}
              editing={has(editing) ? editing : -1}
              onDown={onDown}
              onEnter={onEnter}
              onTap={onTap}
              onDouble={setEditing}
              onCommit={onCommit}
            />
          );
        })}
      </div>
    </div>
  );
}
