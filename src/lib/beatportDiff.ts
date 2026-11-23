import type { BeatportCandidate } from "./engine";
import {
  TEXT_OVERWRITE_FIELDS,
  type OverwriteFlags,
  type StagedArtwork,
  type TextOverwriteField,
  type Track,
  type TrackFields,
} from "../types";

/** Below this score a top match is shown but nothing is pre-ticked for staging. */
export const CONFIDENT_SCORE = 70;

export type DiffField = TextOverwriteField | "artwork";

export interface DiffRow {
  field: DiffField;
  current: string;
  suggested: string;
  /** Blank-First: the file is blank, or the user ticked this field's overwrite box. */
  allowed: boolean;
  differs: boolean;
}

/**
 * Blank-First Protection: Beatport only fills blanks unless the matching
 * overwrite checkbox is ticked. For cover art, "blank" means the file has no
 * embedded cover on disk (`hasArtwork` is false).
 */
export function canUpdate(current: string, overwriteAllowed: boolean): boolean {
  return current.trim() === "" || overwriteAllowed;
}

export function buildRows(track: Track, candidate: BeatportCandidate | null, overwrite: OverwriteFlags): DiffRow[] {
  const rows: DiffRow[] = TEXT_OVERWRITE_FIELDS.map((field) => {
    const suggested = candidate?.[field] ?? "";
    return {
      field,
      current: track[field],
      suggested,
      allowed: canUpdate(track[field], overwrite[field]),
      // An empty Beatport value never counts as a change (it would blank the tag).
      differs: suggested !== "" && suggested !== track[field],
    };
  });
  const url = candidate?.artworkUrl ?? "";
  rows.push({
    field: "artwork",
    current: track.hasArtwork ? "Embedded cover" : "",
    suggested: url,
    allowed: !track.hasArtwork || overwrite.artwork,
    differs: url !== "" && url !== track.stagedArtwork?.url,
  });
  return rows;
}

export const rowKey = (trackId: string, field: DiffField) => `${trackId}|${field}`;

/**
 * Rows that will be staged. A row can only be on when blank-first allows it and it
 * differs. It starts on when the match is `confident` (high score, or picked by the
 * user) and off otherwise; `flipped` holds the rows the user toggled away from that.
 */
export function chosenRows(
  trackId: string,
  rows: readonly DiffRow[],
  flipped: ReadonlySet<string>,
  confident: boolean,
): DiffRow[] {
  return rows.filter((r) => {
    if (!r.allowed || !r.differs) return false;
    const toggled = flipped.has(rowKey(trackId, r.field));
    return confident ? !toggled : toggled;
  });
}

export interface TrackStaging {
  patch: Partial<TrackFields>;
  artwork?: StagedArtwork;
}

export function stagingFor(chosen: readonly DiffRow[], overwriteArtwork: boolean): TrackStaging {
  const patch: Partial<TrackFields> = {};
  let artwork: StagedArtwork | undefined;
  for (const row of chosen) {
    if (row.field === "artwork") artwork = { url: row.suggested, overwrite: overwriteArtwork };
    else patch[row.field] = row.suggested;
  }
  return { patch, artwork };
}

export function trackQuery(track: Track): { id: string; title: string; artist: string } {
  return { id: track.id, title: track.title || track.fileName.replace(/\.[^.]+$/, ""), artist: track.artist };
}

export interface Resolved {
  candidate: BeatportCandidate | null;
  /** High score, or the user picked this candidate: rows start ticked. */
  confident: boolean;
  rows: DiffRow[];
  chosen: DiffRow[];
}

/** One track's current view: which candidate, its diff rows, and the rows that will be staged. */
export function resolveTrack(
  track: Track,
  candidates: readonly BeatportCandidate[],
  pickedId: string | undefined,
  overwrite: OverwriteFlags,
  flipped: ReadonlySet<string>,
): Resolved {
  const candidate = candidates.find((c) => c.beatportId === pickedId) ?? candidates[0] ?? null;
  const confident = candidate !== null && (pickedId !== undefined || candidate.score >= CONFIDENT_SCORE);
  const rows = buildRows(track, candidate, overwrite);
  return { candidate, confident, rows, chosen: chosenRows(track.id, rows, flipped, confident) };
}
