import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  ConversionCanceledError,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';
import { registerAacEncoder } from '@mediabunny/aac-encoder';
import { drawCaptions, ensureFonts, type DrawOptions } from './captions';
import { cropRect, outputSize } from './geometry';
import type { Aspect, Clip, Line } from './types';

export type ExportJob = {
  file: File;
  clip: Clip;
  aspect: Aspect;
  cropX: number;
  hd: boolean;
  lines: Line[];
  captions: DrawOptions | null;
  onProgress(p: number): void;
  signal?: AbortSignal;
};

let aacReady: Promise<void> | null = null;

/** Linux Chrome and Firefox can't encode AAC natively; fall back to a small WASM encoder. */
function ensureAac() {
  aacReady ??= canEncodeAudio('aac').then((ok) => {
    if (!ok) registerAacEncoder();
  });
  return aacReady;
}

export async function exportClip(job: ExportJob): Promise<{ blob: Blob; ext: string; warning?: string }> {
  await Promise.all([ensureFonts(), ensureAac()]);
  const input = new Input({ source: new BlobSource(job.file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error('This file has no video track.');

  const { width: W, height: H } = outputSize(job.aspect, job.hd);
  const crop = cropRect(track.displayWidth, track.displayHeight, job.aspect, job.cropX);

  const useMp4 = await canEncodeVideo('avc', { width: W, height: H });
  const output = new Output({
    format: useMp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  });

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d')!;

  const conversion = await Conversion.init({
    input,
    output,
    trim: { start: job.clip.start, end: job.clip.end },
    video: {
      crop,
      width: W,
      height: H,
      fit: 'fill',
      codec: useMp4 ? 'avc' : 'vp9',
      quality: QUALITY_HIGH,
      forceTranscode: true,
      processedWidth: W,
      processedHeight: H,
      process: (sample) => {
        sample.draw(ctx, 0, 0, W, H);
        // Sample timestamps are relative to the trim start.
        if (job.captions) drawCaptions(ctx, W, H, job.lines, job.clip.start + sample.timestamp, job.captions);
        return canvas;
      },
    },
    audio: { codec: useMp4 ? 'aac' : 'opus' },
  });

  if (!conversion.isValid) {
    throw new Error(
      'Your browser cannot encode this video: ' + conversion.discardedTracks.map((d) => `${d.track.type} (${d.reason})`).join(', '),
    );
  }
  const lostAudio = conversion.discardedTracks.some((d) => d.track.type === 'audio' && d.reason !== 'discarded_by_user');
  conversion.onProgress = (p) => job.onProgress(p);
  job.signal?.addEventListener('abort', () => void conversion.cancel());
  if (job.signal?.aborted) await conversion.cancel();
  await conversion.execute();

  const buffer = (output.target as BufferTarget).buffer!;
  return {
    blob: new Blob([buffer], { type: useMp4 ? 'video/mp4' : 'video/webm' }),
    ext: useMp4 ? 'mp4' : 'webm',
    warning: lostAudio ? 'Your browser could not encode the audio, so this clip is silent. Try Chrome or Edge.' : undefined,
  };
}

export const isCanceled = (e: unknown) => e instanceof ConversionCanceledError;
