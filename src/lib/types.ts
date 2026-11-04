export type Word = {
  text: string;
  start: number;
  end: number;
  /** Deleted by hand in the transcript: skipped in the preview, the captions and the export. */
  cut?: boolean;
};

/** A caption line: a few words shown on screen together. */
export type Line = { words: Word[]; start: number; end: number; text: string };

export type Aspect = '9:16' | '1:1' | '4:5' | '16:9';

export type Clip = { start: number; end: number };

export type ModelSize = 'tiny' | 'base' | 'small';

export type TranscribeOptions = {
  model: ModelSize;
  /** Whisper language code, or '' to auto-detect. */
  language: string;
  /** Translate speech into English subtitles. */
  translate: boolean;
};
