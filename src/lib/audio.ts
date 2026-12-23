export const SAMPLE_RATE = 16000;
/** Energy envelope resolution: one value per 100 ms. */
export const ENERGY_HOP = 0.1;

/**
 * Decode the audio track of any browser-playable video/audio file to 16 kHz mono.
 *
 * Streams through the file, so phones can handle long videos: only the 16 kHz result is kept,
 * instead of the whole file plus a full-rate decode (5-6x less memory). Falls back to the
 * browser's one-shot decoder where streaming isn't supported.
 */
export async function decodeAudio(file: File): Promise<Float32Array> {
  try {
    const streamed = await decodeStreaming(file);
    if (streamed?.length) return streamed;
  } catch {
    // Unsupported container or codec: the one-shot decoder below gets a go.
  }
  return decodeWhole(file);
}

/** Resampled with the browser's own high-quality resampler, ~30 s at a time. */
const BLOCK_SECONDS = 30;
/**
 * Timestamps closer than this to where the audio already is count as continuous: containers
 * that store milliseconds (WebM, MKV) are always slightly off, and patching each packet by a
 * few samples would click. Bigger gaps are silence, bigger overlaps are skipped.
 */
const TOLERANCE = 0.02;

async function decodeStreaming(file: File): Promise<Float32Array | null> {
  // Loaded on demand: the main bundle stays small.
  const { ALL_FORMATS, AudioBufferSink, BlobSource, Input } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;

    const duration = await track.computeDuration();
    let out = new Float32Array(Math.ceil(((Number.isFinite(duration) ? duration : 60) + 1) * SAMPLE_RATE));
    let written = 0; // output samples so far (16 kHz)
    let rate = 0; // current source sample rate
    let srcTime = 0; // seconds of source audio placed so far
    let srcDone = 0; // source samples placed since the rate last changed
    let outBase = 0; // output position where that rate began
    let block: Float32Array[] = [];
    let blockLength = 0;

    /** Make room for `n` more output samples. New space is zeros. */
    const reserve = (n: number) => {
      if (written + n <= out.length) return;
      const bigger = new Float32Array(Math.ceil((written + n) * 1.25));
      bigger.set(out.subarray(0, written));
      out = bigger;
    };
    /** Output position for the source placed so far, from the running total so rounding never drifts. */
    const target = () => outBase + Math.round((srcDone * SAMPLE_RATE) / rate);
    const flush = async () => {
      if (!blockLength) return;
      const src = new Float32Array(blockLength);
      let at = 0;
      for (const c of block) {
        src.set(c, at);
        at += c.length;
      }
      block = [];
      blockLength = 0;
      srcDone += src.length;
      const length = target() - written;
      if (length <= 0) return;
      const data = rate === SAMPLE_RATE ? src : await resample(src, rate, length);
      reserve(data.length);
      out.set(data, written);
      written += data.length;
    };
    const setRate = async (r: number) => {
      if (r === rate) return;
      await flush();
      rate = r;
      srcDone = 0;
      outBase = written;
    };

    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
      const r = buffer.sampleRate;
      await setRate(r);
      let mono = new Float32Array(buffer.length);
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const ch = buffer.getChannelData(c);
        for (let i = 0; i < mono.length; i++) mono[i] += ch[i];
      }
      if (buffer.numberOfChannels > 1) for (let i = 0; i < mono.length; i++) mono[i] /= buffer.numberOfChannels;

      // Keep the audio in sync with the video: silence where it starts late or skips, nothing doubled.
      const drift = timestamp - srcTime;
      if (drift > TOLERANCE) {
        await flush();
        const gap = Math.round(drift * r);
        srcDone += gap;
        srcTime += gap / r;
        const end = target();
        reserve(end - written);
        written = end; // the reserved space is already zeros
      } else if (drift < -TOLERANCE) {
        mono = mono.subarray(Math.min(mono.length, Math.round(-drift * r)));
      }
      if (!mono.length) continue;
      block.push(mono);
      blockLength += mono.length;
      srcTime += mono.length / r;
      if (blockLength >= r * BLOCK_SECONDS) await flush();
    }
    await flush();
    // Hand back the exact length; only copy when the spare space is worth freeing.
    return out.length - written < SAMPLE_RATE * 5 ? out.subarray(0, written) : out.slice(0, written);
  } finally {
    input.dispose();
  }
}

async function resample(src: Float32Array, rate: number, length: number): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, length, SAMPLE_RATE);
  const buffer = ctx.createBuffer(1, src.length, rate);
  buffer.getChannelData(0).set(src);
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(ctx.destination);
  node.start();
  return (await ctx.startRendering()).getChannelData(0);
}

/** The browser's one-shot decoder: needs the whole file and a full decode in memory. */
async function decodeWhole(file: File): Promise<Float32Array> {
  const buffer = await file.arrayBuffer();
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  try {
    const decoded = await ctx.decodeAudioData(buffer);
    if (decoded.numberOfChannels === 1) return decoded.getChannelData(0).slice();
    const out = new Float32Array(decoded.length);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const ch = decoded.getChannelData(c);
      for (let i = 0; i < ch.length; i++) out[i] += ch[i];
    }
    for (let i = 0; i < out.length; i++) out[i] /= decoded.numberOfChannels;
    return out;
  } finally {
    void ctx.close();
  }
}

/** RMS loudness per ENERGY_HOP window, normalised to 0..1 (95th percentile = 1). */
export function energyEnvelope(audio: Float32Array): Float32Array {
  const hop = Math.round(SAMPLE_RATE * ENERGY_HOP);
  const n = Math.ceil(audio.length / hop);
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    const end = Math.min(audio.length, (i + 1) * hop);
    for (let j = i * hop; j < end; j++) sum += audio[j] * audio[j];
    env[i] = Math.sqrt(sum / Math.max(1, end - i * hop));
  }
  const sorted = Array.from(env).sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 1;
  for (let i = 0; i < n; i++) env[i] = Math.min(1, env[i] / p95);
  return env;
}

/**
 * Split audio into windows of at most ~30 s (Whisper's context), cutting at the
 * quietest moment near each boundary so words are never chopped in half.
 */
export function silenceAwareWindows(env: Float32Array, duration: number): [number, number][] {
  const windows: [number, number][] = [];
  let start = 0;
  while (duration - start > 29.5) {
    const lo = Math.floor((start + 20) / ENERGY_HOP);
    const hi = Math.floor((start + 29.5) / ENERGY_HOP);
    let best = hi;
    for (let i = lo; i <= hi; i++) if (env[i] < env[best]) best = i;
    const cut = best * ENERGY_HOP;
    windows.push([start, cut]);
    start = cut;
  }
  windows.push([start, duration]);
  return windows;
}

/** Mean energy over a time range — used to skip silent windows (Whisper hallucinates on silence). */
export function meanEnergy(env: Float32Array, start: number, end: number): number {
  const a = Math.floor(start / ENERGY_HOP);
  const b = Math.max(a + 1, Math.ceil(end / ENERGY_HOP));
  let s = 0;
  for (let i = a; i < b && i < env.length; i++) s += env[i];
  return s / (b - a);
}
