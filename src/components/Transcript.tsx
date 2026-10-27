import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatTime } from '../lib/subtitles';
import type { Clip, Word } from '../lib/types';

type Props = {
  words: Word[];
  activeIdx: number;
  playing: boolean;
  clip: Clip | null;
  onSeek(t: number): void;
  onSelect(clip: Clip): void;
  onEdit(i: number, text: string): void;
};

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
  query: string;
  editing: number;
  onDown(i: number): void;
  onEnter(i: number): void;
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
          className="mx-0.5 w-28 rounded bg-panel-2 px-1 text-white outline outline-hot"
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
    items.push(
      <span
        key={i}
        data-i={i}
        onPointerDown={() => p.onDown(i)}
        onPointerEnter={() => p.onEnter(i)}
        onDoubleClick={() => p.onDouble(i)}
        className={`cursor-pointer rounded px-[2px] py-[1px] transition-colors ${
          i === p.active ? 'bg-warm text-black' : inSel ? 'bg-hot/25 text-white' : hit ? 'bg-yellow-400/30' : 'hover:bg-panel-2'
        }`}
      >
        {w.text}
      </span>,
      ' ',
    );
  }
  return (
    <p className="mb-4 leading-8" dir="auto">
      <span className="mr-2 select-none font-mono text-[11px] text-muted">{formatTime(p.words[p.para.from].start)}</span>
      {items}
    </p>
  );
});

export default function Transcript({ words, activeIdx, playing, clip, onSeek, onSelect, onEdit }: Props) {
  const paras = useMemo(() => paragraphs(words), [words]);
  const box = useRef<HTMLDivElement>(null);
  const dragFrom = useRef<number | null>(null);
  const [dragTo, setDragTo] = useState<number | null>(null);
  const [editing, setEditing] = useState(-1);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  // Selection shown: live drag, otherwise the current clip.
  let selFrom = -1;
  let selTo = -1;
  if (dragFrom.current !== null && dragTo !== null) {
    selFrom = Math.min(dragFrom.current, dragTo);
    selTo = Math.max(dragFrom.current, dragTo);
  } else if (clip) {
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
      if (to === from) onSeek(words[from].start);
      else {
        const a = Math.min(from, to);
        const b = Math.max(from, to);
        onSelect({ start: Math.max(0, words[a].start - 0.15), end: words[b].end + 0.3 });
      }
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [dragTo, words, onSeek, onSelect]);

  // Follow the playhead while playing.
  useEffect(() => {
    if (!playing || activeIdx < 0) return;
    box.current?.querySelector(`[data-i="${activeIdx}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeIdx, playing]);

  // Stable handlers so memoised paragraphs only re-render when their own words change state.
  const editRef = useRef(onEdit);
  editRef.current = onEdit;
  const onDown = useCallback((i: number) => {
    dragFrom.current = i;
    setDragTo(i);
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
      <div className="flex items-center gap-2 border-b border-line p-3">
        <span className="label">Transcript</span>
        <span className="hidden text-xs text-muted md:inline">Click a word to seek · drag across words to make a clip · double-click to fix</span>
        <div className="ml-auto flex items-center gap-1">
          <input
            className="select w-32"
            placeholder="Search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && jump()}
          />
          {q && <span className="text-xs text-muted">{matches}</span>}
        </div>
      </div>
      <div ref={box} className="max-h-[50vh] min-h-[200px] flex-1 select-none overflow-y-auto p-4 text-[15px] lg:max-h-[60vh]">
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
              query={q}
              editing={has(editing) ? editing : -1}
              onDown={onDown}
              onEnter={onEnter}
              onDouble={setEditing}
              onCommit={onCommit}
            />
          );
        })}
      </div>
    </div>
  );
}
