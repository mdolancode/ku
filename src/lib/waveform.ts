function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rough club-track energy curve: intro, build, drop, breakdown, drop, outro. */
function envelope(position: number): number {
  if (position < 0.08) return 0.28;
  if (position < 0.25) return 0.45 + ((position - 0.08) / 0.17) * 0.3;
  if (position < 0.5) return 0.95;
  if (position < 0.62) return 0.36;
  if (position < 0.88) return 0.95;
  return 0.4 - ((position - 0.88) / 0.12) * 0.25;
}

/**
 * Deterministic placeholder peaks (0..1) so every sample track gets a stable,
 * realistic-looking waveform. Real peaks replace this once audio is decoded.
 */
export function generatePeaks(seed: string, count: number): number[] {
  const random = mulberry32(hashString(seed));
  const peaks: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const position = i / count;
    const kick = 0.72 + 0.28 * Math.abs(Math.sin(i * 0.9));
    const jitter = 0.82 + random() * 0.18;
    peaks.push(Math.min(1, envelope(position) * kick * jitter));
  }
  return peaks;
}
