/**
 * Autosaves transcripts in IndexedDB, keyed by the file's name, size and modified time.
 * Re-opening the same video restores its transcript instantly. Only text is stored, never the video.
 */
import type { CutOptions } from './cuts';
import type { TitleOptions } from './scene';
import type { Translation } from './translate';
import type { TranscribeOptions, Word } from './types';

export type SavedProject = {
  key: string;
  name: string;
  savedAt: number;
  duration: number;
  words: Word[];
  opts: TranscribeOptions;
  cutOpts?: CutOptions;
  title?: TitleOptions;
  /** Translated captions, and whether they are shown instead of the transcript. */
  translation?: Translation;
  showTranslation?: boolean;
};

const DB = 'reelsmith';
const STORE = 'projects';

export const projectKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Storage can be unavailable (private mode, blocked site data): every call degrades to a no-op.
export const loadProject = (key: string) => tx<SavedProject | undefined>('readonly', (s) => s.get(key)).catch(() => undefined);

export const saveProject = (p: SavedProject) => tx('readwrite', (s) => s.put(p)).catch(() => undefined);

export const deleteProject = (key: string) => tx('readwrite', (s) => s.delete(key)).catch(() => undefined);

export async function recentProjects(limit = 6): Promise<SavedProject[]> {
  const all = await tx<SavedProject[]>('readonly', (s) => s.getAll()).catch(() => [] as SavedProject[]);
  return all.sort((a, b) => b.savedAt - a.savedAt).slice(0, limit);
}
