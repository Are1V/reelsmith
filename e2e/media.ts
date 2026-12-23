/**
 * Synthetic test media: "speech" made of voiced bursts at known times, with long pauses and
 * a filler word, plus matching subtitles. No AI model or committed binaries needed.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

export const DURATION = 9;

/** [text, start, end] for every word: the SRT below and the audio bursts both follow it. */
export const WORDS: [string, number, number][] = [
  ['Hello', 0.5, 0.9],
  ['there.', 1.0, 1.4],
  // 1.6 s pause
  ['um', 3.0, 3.4],
  ['this', 3.5, 3.8],
  ['is', 3.9, 4.1],
  ['a', 4.2, 4.3],
  ['test.', 4.4, 4.9],
  // 2.1 s pause
  ['Goodbye', 7.0, 7.6],
  ['now.', 7.7, 8.2],
];

const stamp = (t: number) => `00:00:${t.toFixed(3).padStart(6, '0').replace('.', ',')}`;

/** One cue per word, so imported word timings match the audio exactly. */
export const SRT = WORDS.map(([w, a, b], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${w}\n`).join('\n');

export function wav(rate = 44100): Buffer {
  const n = Math.round(DURATION * rate);
  const pcm = new Int16Array(n);
  for (const [, a, b] of WORDS) {
    for (let i = Math.round(a * rate); i < Math.round(b * rate); i++) {
      const t = i / rate;
      const env = Math.min(1, (t - a) / 0.02, (b - t) / 0.02);
      const v = 0.5 * Math.sin(2 * Math.PI * 180 * t) + 0.3 * Math.sin(2 * Math.PI * 360 * t) + 0.15 * Math.sin(2 * Math.PI * 540 * t);
      pcm[i] = Math.round(env * v * 0.6 * 32767);
    }
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + n * 2, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(n * 2, 40);
  return Buffer.concat([header, Buffer.from(pcm.buffer)]);
}

const CACHE = path.join(import.meta.dirname, '.cache');

export function files() {
  fs.mkdirSync(CACHE, { recursive: true });
  const audio = path.join(CACHE, 'talk.wav');
  const srt = path.join(CACHE, 'talk.srt');
  if (!fs.existsSync(audio)) fs.writeFileSync(audio, wav());
  fs.writeFileSync(srt, SRT);
  return { audio, srt, video: path.join(CACHE, 'talk.webm') };
}

/** Record a 1280x720 WebM of the test audio over a moving picture, in real time (~9 s). Cached. */
export async function makeVideo(page: Page): Promise<string> {
  const { audio, video } = files();
  if (fs.existsSync(video)) return video;
  await page.goto('/');
  // The audio goes in as bytes, not over the network: the app's service worker may already control
  // the page, and requests it makes can't be intercepted by the test.
  const b64 = await page.evaluate(async (wav) => {
    const ac = new AudioContext();
    const buf = await ac.decodeAudioData(Uint8Array.from(atob(wav), (c) => c.charCodeAt(0)).buffer);
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const ctx = c.getContext('2d')!;
    const dest = ac.createMediaStreamDestination();
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(dest);
    const stream = new MediaStream([...c.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const t0 = performance.now();
    let raf = 0;
    const draw = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.fillStyle = `hsl(${(t * 30) % 360} 50% 30%)`;
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(640 + Math.sin(t) * 400, 360, 80, 0, 7);
      ctx.fill();
      raf = requestAnimationFrame(draw);
    };
    draw();
    rec.start(250);
    src.start();
    await new Promise((r) => (src.onended = r));
    await new Promise((r) => setTimeout(r, 300));
    rec.stop();
    cancelAnimationFrame(raf);
    await new Promise((r) => (rec.onstop = r));
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, fs.readFileSync(audio).toString('base64'));
  fs.writeFileSync(video, Buffer.from(b64, 'base64'));
  return video;
}

export type Probe = { width: number; height: number; duration: number; audioDuration: number; longestSilence: number };

/** Inspect an exported file in the browser: frame size, duration and the longest silent stretch of audio. */
export async function probe(page: Page, file: string): Promise<Probe> {
  const b64 = fs.readFileSync(file).toString('base64');
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
    const v = document.createElement('video');
    v.muted = true;
    v.src = url;
    await new Promise((r, j) => {
      v.onloadedmetadata = r;
      v.onerror = () => j(new Error('video failed to load'));
    });
    const ac = new AudioContext();
    let audioDuration = 0;
    let longestSilence = 0;
    try {
      const audio = await ac.decodeAudioData(bytes.buffer.slice(0));
      audioDuration = audio.duration;
      const d = audio.getChannelData(0);
      const hop = Math.round(audio.sampleRate * 0.02);
      let run = 0;
      for (let i = 0; i < d.length; i += hop) {
        let peak = 0;
        for (let j = i; j < Math.min(d.length, i + hop); j++) peak = Math.max(peak, Math.abs(d[j]));
        run = peak < 0.02 ? run + hop : 0;
        longestSilence = Math.max(longestSilence, run / audio.sampleRate);
      }
    } catch {
      // No audio track.
    }
    return { width: v.videoWidth, height: v.videoHeight, duration: v.duration, audioDuration, longestSilence };
  }, b64);
}
