import type { EngineRecord, FileUpdate } from "../lib/engine";
import { FIELD_KEYS, pickFields, type FieldKey, type Track, type TrackFields } from "../types";

export type FieldSnapshot = Record<string, TrackFields>;

/**
 * `tracks` hold what the user sees (including staged edits); `baseline` holds
 * what is currently on disk. The difference between them IS the staged set.
 */
export interface LibraryCore {
  tracks: Track[];
  baseline: FieldSnapshot;
}

export const EMPTY_CORE: LibraryCore = { tracks: [], baseline: {} };

export function trackFromRecord(record: EngineRecord, isNew: boolean): Track {
  return {
    ...pickFields(record),
    id: record.id,
    filePath: record.filePath,
    fileName: record.fileName,
    durationSec: record.durationSec,
    modifiedAt: record.modifiedAt,
    overrideComments: false,
    isNew,
    hasArtwork: record.hasArtwork,
    artworkCachePath: record.artworkCachePath,
    stagedArtwork: null,
  };
}

/** A track has pending changes when any tag differs from disk or a cover is staged. */
export function isPending(track: Track, baseline: TrackFields | undefined): boolean {
  return track.stagedArtwork !== null || dirtyFieldKeys(track, baseline).length > 0;
}

export function dirtyFieldKeys(track: Track, baseline: TrackFields | undefined): FieldKey[] {
  if (!baseline) return [];
  return FIELD_KEYS.filter((key) => track[key] !== baseline[key]);
}

/**
 * Takes fresh on-disk values for a file but keeps any field the user has staged
 * (a field is staged when it differs from the previous baseline).
 */
function mergeTrack(track: Track, previousBase: TrackFields | undefined, record: EngineRecord): Track {
  const next: Track = {
    ...track,
    durationSec: record.durationSec,
    modifiedAt: record.modifiedAt,
    hasArtwork: record.hasArtwork,
    artworkCachePath: record.artworkCachePath,
  };
  for (const key of FIELD_KEYS) {
    const staged = previousBase !== undefined && track[key] !== previousBase[key];
    if (!staged) next[key] = record[key];
  }
  return next;
}

/** Applies a full folder scan, preserving staged edits for files that are still present. */
export function applyScan(
  core: LibraryCore,
  records: readonly EngineRecord[],
  newIds: ReadonlySet<string>,
): LibraryCore {
  const existing = new Map(core.tracks.map((track) => [track.id, track]));
  const baseline: FieldSnapshot = {};
  const tracks = records.map((record) => {
    baseline[record.id] = pickFields(record);
    const current = existing.get(record.id);
    // A file flagged NEW stays NEW for the rest of the session, even across rescans.
    return current
      ? {
          ...mergeTrack(current, core.baseline[record.id], record),
          isNew: current.isNew || newIds.has(record.id),
        }
      : trackFromRecord(record, newIds.has(record.id));
  });
  return { tracks, baseline };
}

/** Applies per-file records returned by a write or undo (disk is now the source of truth). */
export function applyRecords(core: LibraryCore, records: readonly EngineRecord[]): LibraryCore {
  if (records.length === 0) return core;
  const byId = new Map(records.map((record) => [record.id, record]));
  const baseline: FieldSnapshot = { ...core.baseline };
  const tracks = core.tracks.map((track) => {
    const record = byId.get(track.id);
    if (!record) return track;
    const merged = mergeTrack(track, core.baseline[track.id], record);
    baseline[track.id] = pickFields(record);
    // A write embeds the staged cover (it now shows as the on-disk cover); an undo does not clear a
    // newer staged cover. Keep staging only if the cover still isn't on disk.
    if (merged.stagedArtwork !== null && record.hasArtwork) merged.stagedArtwork = null;
    return merged;
  });
  return { tracks, baseline };
}

/** One update per track with staged changes: only the fields that actually differ from disk. */
export function buildUpdates(core: LibraryCore): FileUpdate[] {
  const updates: FileUpdate[] = [];
  for (const track of core.tracks) {
    const base = core.baseline[track.id];
    const keys = dirtyFieldKeys(track, base);
    if (keys.length === 0 && track.stagedArtwork === null) continue;
    const changes: Partial<TrackFields> = {};
    for (const key of keys) changes[key] = track[key];
    const update: FileUpdate = { filePath: track.filePath, changes };
    if (track.stagedArtwork !== null) {
      update.artworkUrl = track.stagedArtwork.url;
      if (track.stagedArtwork.overwrite) update.overwriteArtwork = true;
    }
    updates.push(update);
  }
  return updates;
}
