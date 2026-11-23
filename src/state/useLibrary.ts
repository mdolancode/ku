import { useCallback, useMemo, useRef, useState } from "react";
import type { EngineRecord, FileUpdate } from "../lib/engine";
import { appendTag, formatTag } from "../lib/comments";
import {
  FIELD_KEYS,
  DEFAULT_OVERWRITE,
  type FieldKey,
  type OverwriteField,
  type OverwriteFlags,
  type StagedArtwork,
  type Track,
  type TrackFields,
} from "../types";
import {
  applyRecords,
  applyScan,
  buildUpdates,
  dirtyFieldKeys,
  EMPTY_CORE,
  isPending,
  type LibraryCore,
} from "./libraryCore";

export interface SelectModifiers {
  shift: boolean;
  toggle: boolean;
}

/**
 * Library state for the workspace.
 *
 * Every edit (inline, batch, chip, Beatport) only changes the in-memory
 * `tracks`; the file on disk is untouched until the user clicks Write Tags.
 * See `libraryCore.ts` for how staged edits survive rescans, writes and undos.
 */
export function useLibrary() {
  const [core, setCore] = useState<LibraryCore>(EMPTY_CORE);
  const [overwrite, setOverwrite] = useState<OverwriteFlags>({ ...DEFAULT_OVERWRITE });
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const anchorRef = useRef<string | null>(null);

  const { tracks, baseline } = core;

  // Newly scanned files float to the top; otherwise keep scan order.
  const orderedTracks = useMemo(
    () => [...tracks.filter((t) => t.isNew), ...tracks.filter((t) => !t.isNew)],
    [tracks],
  );
  const orderedIds = useMemo(() => orderedTracks.map((t) => t.id), [orderedTracks]);

  const dirtyFields = useMemo(() => {
    const map = new Map<string, ReadonlySet<FieldKey>>();
    for (const track of tracks) {
      const keys = dirtyFieldKeys(track, baseline[track.id]);
      if (keys.length > 0) map.set(track.id, new Set(keys));
    }
    return map;
  }, [tracks, baseline]);

  // A staged cover alone also makes a track pending, even with no tag edits.
  const pendingCount = useMemo(
    () => tracks.filter((t) => isPending(t, baseline[t.id])).length,
    [tracks, baseline],
  );

  const isFieldDirty = useCallback(
    (id: string, field: FieldKey) => dirtyFields.get(id)?.has(field) ?? false,
    [dirtyFields],
  );

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeId) ?? null,
    [tracks, activeId],
  );

  /** Chips and batch actions hit the selection, falling back to the active track. */
  const targetTracks = useMemo(() => {
    if (selectedIds.size > 0) return orderedTracks.filter((t) => selectedIds.has(t.id));
    return activeTrack ? [activeTrack] : [];
  }, [selectedIds, orderedTracks, activeTrack]);

  const patchTracks = useCallback((ids: ReadonlySet<string>, patch: (track: Track) => Track) => {
    setCore((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (ids.has(t.id) ? patch(t) : t)),
    }));
  }, []);

  /* --------------------------- disk results --------------------------- */

  /** Replaces the library with a fresh scan; keeps staged edits and selection where possible. */
  const loadLibrary = useCallback(
    (records: readonly EngineRecord[], newIds: ReadonlySet<string>) => {
      const present = new Set(records.map((r) => r.id));
      setCore((prev) => applyScan(prev, records, newIds));
      setSelectedIds((prev) => new Set([...prev].filter((id) => present.has(id))));
      setActiveId((prev) => (prev !== null && present.has(prev) ? prev : null));
      if (anchorRef.current !== null && !present.has(anchorRef.current)) anchorRef.current = null;
    },
    [],
  );

  const applyDiskRecords = useCallback((records: readonly EngineRecord[]) => {
    setCore((prev) => applyRecords(prev, records));
  }, []);

  const getStagedUpdates = useCallback((): FileUpdate[] => buildUpdates(core), [core]);

  /* ---------------------------- selection ---------------------------- */

  const selectRow = useCallback(
    (id: string, mods: SelectModifiers) => {
      if (mods.shift && anchorRef.current) {
        const from = orderedIds.indexOf(anchorRef.current);
        const to = orderedIds.indexOf(id);
        if (from >= 0 && to >= 0) {
          const [lo, hi] = from < to ? [from, to] : [to, from];
          setSelectedIds(new Set(orderedIds.slice(lo, hi + 1)));
          setActiveId(id);
          return;
        }
      }
      if (mods.toggle) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
        anchorRef.current = id;
        setActiveId(id);
        return;
      }
      setSelectedIds(new Set([id]));
      anchorRef.current = id;
      setActiveId(id);
    },
    [orderedIds],
  );

  /** Checkbox toggle: changes the selection without changing the loaded track. */
  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    anchorRef.current = id;
  }, []);

  const toggleAll = useCallback(() => {
    setSelectedIds((prev) => (prev.size === orderedIds.length ? new Set() : new Set(orderedIds)));
  }, [orderedIds]);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  /* ------------------------------ edits ------------------------------ */

  const setField = useCallback(
    (id: string, field: FieldKey, value: string) => {
      patchTracks(new Set([id]), (t) => (t[field] === value ? t : { ...t, [field]: value }));
    },
    [patchTracks],
  );

  const setOverrideComments = useCallback(
    (id: string) => {
      patchTracks(new Set([id]), (t) => ({ ...t, overrideComments: !t.overrideComments }));
    },
    [patchTracks],
  );

  const toggleOverwrite = useCallback((field: OverwriteField) => {
    setOverwrite((prev) => ({ ...prev, [field]: !prev[field] }));
  }, []);

  /** Explicit user-typed batch values overwrite on the selected rows; blanks are ignored. */
  const applyBatch = useCallback(
    (patch: Partial<TrackFields>) => {
      const entries = FIELD_KEYS.flatMap((key) => {
        const value = patch[key]?.trim();
        return value ? ([[key, value]] as const) : [];
      });
      if (entries.length === 0 || selectedIds.size === 0) return;
      patchTracks(selectedIds, (t) => ({ ...t, ...Object.fromEntries(entries) }));
    },
    [patchTracks, selectedIds],
  );

  /** Stages tag values and/or a Beatport cover for one track. Nothing touches disk until Write Tags. */
  const applyTrackPatch = useCallback(
    (id: string, patch: Partial<TrackFields>, artwork?: StagedArtwork | null) => {
      patchTracks(new Set([id]), (t) => ({
        ...t,
        ...patch,
        ...(artwork === undefined ? {} : { stagedArtwork: artwork }),
      }));
    },
    [patchTracks],
  );

  /** Append `[Tag]` to Comments, or replace Comments on rows with Override Comments checked. */
  const applyTag = useCallback(
    (tag: string) => {
      patchTracks(new Set(targetTracks.map((t) => t.id)), (t) => ({
        ...t,
        comments: t.overrideComments ? formatTag(tag) : appendTag(t.comments, tag),
      }));
    },
    [patchTracks, targetTracks],
  );

  return {
    orderedTracks,
    trackCount: tracks.length,
    activeTrack,
    activeId,
    selectedIds,
    targetTracks,
    overwrite,
    pendingCount,
    isFieldDirty,
    loadLibrary,
    applyDiskRecords,
    getStagedUpdates,
    selectRow,
    toggleSelected,
    toggleAll,
    clearSelection,
    setField,
    setOverrideComments,
    toggleOverwrite,
    applyBatch,
    applyTrackPatch,
    applyTag,
  };
}

export type Library = ReturnType<typeof useLibrary>;
