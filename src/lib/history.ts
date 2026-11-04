import { useCallback, useState } from 'react';

/** Undo/redo stack. Plain data so it can be tested without React. */
export type History<T> = { past: T[]; present: T; future: T[] };

const LIMIT = 100;

export const fresh = <T,>(present: T): History<T> => ({ past: [], present, future: [] });

export function record<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h;
  return { past: [...h.past.slice(-(LIMIT - 1)), h.present], present: next, future: [] };
}

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

/**
 * State with undo/redo. `edit` records a step; `replace` changes the value without one
 * (e.g. words streaming in from the transcriber); `reset` clears the history.
 */
export function useHistory<T>(initial: T) {
  const [h, setH] = useState(() => fresh(initial));
  return {
    value: h.present,
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
    edit: useCallback((fn: (prev: T) => T) => setH((s) => record(s, fn(s.present))), []),
    replace: useCallback((fn: (prev: T) => T) => setH((s) => ({ ...s, present: fn(s.present) })), []),
    reset: useCallback((v: T) => setH(fresh(v)), []),
    undo: useCallback(() => setH(undo), []),
    redo: useCallback(() => setH(redo), []),
  };
}
