import type { TrackFields } from "../types";

/**
 * What the Beatport drawer diffs against. Mock data only: no network access yet.
 * Limited to fields Kū can actually write to files.
 */
export type BeatportMatch = Pick<TrackFields, "genre" | "label" | "bpm" | "key">;

const GENRES = ["Organic House", "Deep House", "Melodic House & Techno", "Tech House", "Afro House"];
const LABELS = ["Meridian Sound", "Hollow Tide Records", "Northern Lanterns", "Parallel Grid", "Kiln & Kora"];
const KEYS = ["8A", "5A", "9A", "6A", "4A", "11B", "3B"];

function hash(input: string): number {
  let value = 5381;
  for (let i = 0; i < input.length; i += 1) {
    value = (value * 33) ^ input.charCodeAt(i);
  }
  return value >>> 0;
}

function pick<T>(items: readonly T[], seed: number, salt: number): T {
  return items[(seed + salt * 7919) % items.length] as T;
}

/** Deterministic fake match for a search query; stands in for the real Beatport lookup. */
export function mockBeatportMatch(query: string): BeatportMatch {
  const seed = hash(query.trim().toLowerCase());
  return {
    genre: pick(GENRES, seed, 1),
    label: pick(LABELS, seed, 2),
    bpm: String(118 + (seed % 11)),
    key: pick(KEYS, seed, 4),
  };
}
