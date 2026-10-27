import type { Line, Word } from './types';

/** Group words into caption lines. Short lines suit vertical video; long ones suit classic subtitles. */
export function buildLines(words: Word[], maxChars: number, maxDuration = 4): Line[] {
  const lines: Line[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    lines.push({
      words: cur,
      start: cur[0].start,
      end: cur[cur.length - 1].end,
      text: cur.map((w) => w.text).join(' '),
    });
    cur = [];
  };
  for (const w of words) {
    if (cur.length) {
      const prev = cur[cur.length - 1];
      const chars = cur.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
      const gap = w.start - prev.end;
      const sentenceEnd = /[.!?。؟！？]$/.test(prev.text);
      if (chars > maxChars || gap > 0.7 || w.end - cur[0].start > maxDuration || (sentenceEnd && chars > maxChars * 0.4)) {
        flush();
      }
    }
    cur.push(w);
  }
  flush();
  return lines;
}

const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, '0');

function stamp(t: number, sep: ',' | '.') {
  t = Math.max(0, t);
  const ms = Math.round((t % 1) * 1000);
  return `${pad(t / 3600)}:${pad((t % 3600) / 60)}:${pad(t % 60)}${sep}${pad(ms === 1000 ? 999 : ms, 3)}`;
}

export function toSRT(lines: Line[]): string {
  return lines.map((l, i) => `${i + 1}\n${stamp(l.start, ',')} --> ${stamp(l.end, ',')}\n${l.text}\n`).join('\n');
}

export function toVTT(lines: Line[]): string {
  return 'WEBVTT\n\n' + lines.map((l) => `${stamp(l.start, '.')} --> ${stamp(l.end, '.')}\n${l.text}\n`).join('\n');
}

export function toTXT(words: Word[]): string {
  return words
    .map((w) => w.text)
    .join(' ')
    .replace(/([.!?؟])\s+/g, '$1\n');
}

export function formatTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${pad(s)}`;
}

export function download(name: string, data: BlobPart, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
