import type { BeatportCandidate } from "./engine";
import {
  MATCH_FIELDS,
  type MatchField,
  type StagedArtwork,
  type Track,
  type TrackFields,
} from "../types";

/** Below this score a top match is shown but nothing is pre-ticked for staging. */
export const CONFIDENT_SCORE = 70;

export type DiffField = MatchField | "artwork";

export interface DiffRow {
  field: DiffField;
  current: string;
  suggested: string;
  /** The file has nothing in this field (for artwork: no embedded cover). */
  blank: boolean;
  differs: boolean;
}

export function buildRows(track: Track, candidate: BeatportCandidate | null): DiffRow[] {
  const rows: DiffRow[] = MATCH_FIELDS.map((field) => {
    const suggested = candidate?.[field] ?? "";
    return {
      field,
      current: track[field],
      suggested,
      blank: track[field].trim() === "",
      // An empty Beatport value never counts as a change (it would blank the tag).
      differs: suggested !== "" && suggested !== track[field],
    };
  });
  const url = candidate?.artworkUrl ?? "";
  rows.push({
    field: "artwork",
    current: track.hasArtwork ? "Embedded cover" : "",
    suggested: url,
    blank: !track.hasArtwork,
    differs: url !== "" && url !== track.stagedArtwork?.url,
  });
  return rows;
}

export const rowKey = (trackId: string, field: DiffField) => `${trackId}|${field}`;

/**
 * Rows that will be staged. Blank-First Protection: a row starts ticked only when
 * the match is `confident` (high score, or picked by the user), the file's field is
 * blank, and Beatport's value differs. Populated fields start unticked. `flipped`
 * holds the rows the user toggled away from that default, so any single field can
 * be ticked to overwrite it (or unticked to skip it) for that track.
 */
export function chosenRows(
  trackId: string,
  rows: readonly DiffRow[],
  flipped: ReadonlySet<string>,
  confident: boolean,
): DiffRow[] {
  return rows.filter((r) => {
    if (!r.differs) return false;
    const startsOn = confident && r.blank;
    return startsOn !== flipped.has(rowKey(trackId, r.field));
  });
}

export interface TrackStaging {
  patch: Partial<TrackFields>;
  artwork?: StagedArtwork;
}

export function stagingFor(chosen: readonly DiffRow[]): TrackStaging {
  const patch: Partial<TrackFields> = {};
  let artwork: StagedArtwork | undefined;
  for (const row of chosen) {
    // A cover on a file that already has one is only staged when the user ticked it, so it replaces.
    if (row.field === "artwork") artwork = { url: row.suggested, overwrite: !row.blank };
    else patch[row.field] = row.suggested;
  }
  return { patch, artwork };
}

export function trackQuery(track: Track): { id: string; title: string; artist: string } {
  return { id: track.id, title: track.title || track.fileName.replace(/\.[^.]+$/, ""), artist: track.artist };
}

export interface Resolved {
  candidate: BeatportCandidate | null;
  /** High score, or the user picked this candidate: blank fields start ticked. */
  confident: boolean;
  rows: DiffRow[];
  chosen: DiffRow[];
}

/** One track's current view: which candidate, its diff rows, and the rows that will be staged. */
export function resolveTrack(
  track: Track,
  candidates: readonly BeatportCandidate[],
  pickedId: string | undefined,
  flipped: ReadonlySet<string>,
): Resolved {
  const candidate = candidates.find((c) => c.beatportId === pickedId) ?? candidates[0] ?? null;
  const confident = candidate !== null && (pickedId !== undefined || candidate.score >= CONFIDENT_SCORE);
  const rows = buildRows(track, candidate);
  return { candidate, confident, rows, chosen: chosenRows(track.id, rows, flipped, confident) };
}
