export const SAMPLE_RATE = 16000;
/** Energy envelope resolution: one value per 100 ms. */
export const ENERGY_HOP = 0.1;

/** Decode the audio track of any browser-playable video/audio file to 16 kHz mono. */
export async function decodeAudio(file: File): Promise<Float32Array> {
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
