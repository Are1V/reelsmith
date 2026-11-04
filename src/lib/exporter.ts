/**
 * Renders a clip to MP4 (or WebM) entirely in the browser.
 *
 * The clip is a list of kept segments (more than one when jump cuts are on). Video frames
 * from each segment are cropped, overlaid and re-timed onto one continuous timeline; the
 * audio is sliced to the same segments with tiny fades so the cuts don't click. For audio-
 * only files the frames are generated instead: an animated audiogram.
 */
import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  VideoSampleSink,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type InputAudioTrack,
} from 'mediabunny';
import { registerAacEncoder } from '@mediabunny/aac-encoder';
import { ensureFonts } from './captions';
import { outputDuration, type Segment } from './cuts';
import { cropRect, outputSize } from './geometry';
import { drawAudiogram, drawOverlays, type Scene } from './scene';
import type { Aspect } from './types';

export type ExportJob = {
  file: File;
  segments: Segment[];
  aspect: Aspect;
  cropX: number;
  hd: boolean;
  scene: Scene;
  onProgress(p: number): void;
  signal?: AbortSignal;
};

class Canceled extends Error {
  name = 'Canceled';
}

export const isCanceled = (e: unknown) => e instanceof Canceled;

let aacReady: Promise<void> | null = null;

/** Linux Chrome and Firefox can't encode AAC natively; fall back to a small WASM encoder. */
function ensureAac() {
  aacReady ??= canEncodeAudio('aac').then((ok) => {
    if (!ok) registerAacEncoder();
  });
  return aacReady;
}

const AUDIOGRAM_FPS = 30;
const FADE = 0.008;

/** Pick an encodable audio format, resampling to 48 kHz stereo if the source's isn't supported. */
async function audioTarget(track: InputAudioTrack, codec: 'aac' | 'opus') {
  const native = { numberOfChannels: Math.min(2, track.numberOfChannels), sampleRate: track.sampleRate };
  if (await canEncodeAudio(codec, native)) return native;
  const fallback = { numberOfChannels: Math.min(2, track.numberOfChannels), sampleRate: 48000 };
  return (await canEncodeAudio(codec, fallback)) ? fallback : null;
}

export async function exportClip(job: ExportJob): Promise<{ blob: Blob; ext: string; warning?: string }> {
  await Promise.all([ensureFonts(), ensureAac()]);
  const segs = job.segments.filter(([a, b]) => b - a > 0.01);
  const total = outputDuration(segs);
  if (!total) throw new Error('Nothing left to export: every word in this clip is cut.');

  const input = new Input({ source: new BlobSource(job.file), formats: ALL_FORMATS });
  const videoTrack = await input.getPrimaryVideoTrack();
  const audioTrack = await input.getPrimaryAudioTrack();
  if (videoTrack && !(await videoTrack.canDecode()))
    throw new Error("Your browser can't decode this video's codec. Convert it to MP4 (H.264) and try again.");
  if (!videoTrack && !job.scene.audiogram) throw new Error('This file has no video track.');

  const { width: W, height: H } = outputSize(job.aspect, job.hd);
  const useMp4 = await canEncodeVideo('avc', { width: W, height: H });
  const output = new Output({
    format: useMp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  });

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d')!;
  const video = new CanvasSource(canvas, { codec: useMp4 ? 'avc' : 'vp9', quality: QUALITY_HIGH });
  output.addVideoTrack(video);

  let audio: AudioBufferSource | null = null;
  let warning: string | undefined;
  if (audioTrack && (await audioTrack.canDecode())) {
    const codec = useMp4 ? 'aac' : 'opus';
    const target = await audioTarget(audioTrack, codec);
    if (target) {
      audio = new AudioBufferSource({ codec, quality: QUALITY_HIGH, transform: target });
      output.addAudioTrack(audio);
    }
  }
  if (audioTrack && !audio) warning = 'Your browser could not encode the audio, so this clip is silent. Try Chrome or Edge.';

  let stopped = false;
  const check = () => {
    if (job.signal?.aborted) throw new Canceled('Export cancelled');
    if (stopped) throw new Canceled('Stopped');
  };

  const frame = async (t: number, outT: number, dur: number) => {
    drawOverlays(ctx, W, H, job.scene, t, (outT + dur) / total);
    await video.add(outT, dur);
    job.onProgress(Math.min(0.99, (outT + dur) / total));
  };

  const renderVideo = async () => {
    const sink = videoTrack ? new VideoSampleSink(videoTrack) : null;
    const crop = videoTrack ? cropRect(videoTrack.displayWidth, videoTrack.displayHeight, job.aspect, job.cropX) : null;
    let offset = 0;
    for (const [a, b] of segs) {
      if (sink && crop) {
        for await (const sample of sink.samples(a, b)) {
          try {
            check();
            // The first frame can start before the segment; it is shown from the segment start.
            const ts = Math.max(sample.timestamp, a);
            const end = Math.min(sample.timestamp + (sample.duration || 1 / 30), b);
            if (end - ts < 1e-4) continue;
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, W, H);
            sample.draw(ctx, crop.left, crop.top, crop.width, crop.height, 0, 0, W, H);
            await frame(ts, offset + ts - a, end - ts);
          } finally {
            sample.close();
          }
        }
      } else {
        for (let k = 0; a + k / AUDIOGRAM_FPS < b - 1e-4; k++) {
          check();
          const ts = a + k / AUDIOGRAM_FPS;
          drawAudiogram(ctx, W, H, job.scene.audiogram!, ts);
          await frame(ts, offset + ts - a, Math.min(1 / AUDIOGRAM_FPS, b - ts));
        }
      }
      offset += b - a;
    }
  };

  const renderAudio = async () => {
    if (!audio || !audioTrack) return;
    const sink = new AudioBufferSink(audioTrack);
    const src = audio;
    // One chunk is held back so the end of each segment can be faded out before it's encoded.
    let held = null as AudioBuffer | null;
    const push = async (buf: AudioBuffer) => {
      if (held) await src.add(held);
      held = buf;
    };
    const fade = (buf: AudioBuffer, atStart: boolean) => {
      const n = Math.min(buf.length, Math.round(buf.sampleRate * FADE));
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < n; i++) d[atStart ? i : buf.length - 1 - i] *= i / n;
      }
    };

    for (const [a, b] of segs) {
      let written = 0;
      let rate = 0;
      let want = 0;
      for await (const { buffer, timestamp } of sink.buffers(a, b)) {
        check();
        if (!rate) {
          rate = buffer.sampleRate;
          want = Math.round((b - a) * rate);
        }
        let from = Math.max(0, Math.round((a - timestamp) * rate));
        let to = Math.min(buffer.length, Math.round((b - timestamp) * rate));
        // Keep audio in sync with video: fill gaps in the source with silence, skip overlaps.
        const at = Math.round((timestamp - a) * rate) + from;
        if (at > written + 1) {
          await push(new AudioBuffer({ length: at - written, numberOfChannels: buffer.numberOfChannels, sampleRate: rate }));
          written = at;
        } else if (at < written) from += written - at;
        to = Math.min(to, from + (want - written));
        if (to <= from) continue;
        const chunk = new AudioBuffer({ length: to - from, numberOfChannels: buffer.numberOfChannels, sampleRate: rate });
        for (let c = 0; c < buffer.numberOfChannels; c++) chunk.copyToChannel(buffer.getChannelData(c).subarray(from, to), c);
        if (written === 0) fade(chunk, true);
        await push(chunk);
        written += to - from;
      }
      if (held) fade(held, false);
      if (rate && written < want) {
        await push(new AudioBuffer({ length: want - written, numberOfChannels: audioTrack.numberOfChannels, sampleRate: rate }));
      }
    }
    if (held) await src.add(held);
  };

  try {
    await output.start();
    await Promise.all(
      [renderVideo(), renderAudio()].map((p) =>
        p.catch((e) => {
          stopped = true;
          throw e;
        }),
      ),
    );
    video.close();
    audio?.close();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => undefined);
    throw e;
  }

  job.onProgress(1);
  const buffer = (output.target as BufferTarget).buffer!;
  return {
    blob: new Blob([buffer], { type: useMp4 ? 'video/mp4' : 'video/webm' }),
    ext: useMp4 ? 'mp4' : 'webm',
    warning,
  };
}
