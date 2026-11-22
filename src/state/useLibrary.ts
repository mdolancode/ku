import { useCallback, useMemo, useRef, useState } from "react";
import { appendTag, formatTag } from "../lib/comments";
import {
  FIELD_KEYS,
  NO_OVERWRITE,
  pickFields,
  type FieldKey,
  type OverwriteField,
  type OverwriteFlags,
  type Track,
  type TrackFields,
} from "../types";

export interface SelectModifiers {
  shift: boolean;
  toggle: boolean;
}

type FieldSnapshot = Record<string, TrackFields>;

function indexFields(tracks: readonly Track[]): FieldSnapshot {
  const index: FieldSnapshot = {};
  for (const track of tracks) index[track.id] = pickFields(track);
  return index;
}

function dirtyKeys(track: Track, base: TrackFields | undefined): FieldKey[] {
  if (!base) return [];
  return FIELD_KEYS.filter((key) => track[key] !== base[key]);
}

/**
 * Library state for the workspace.
 *
 * Every edit (inline, batch, chip, Beatport) only changes `tracks`. `baseline`
 * mirrors what is "on disk", so the difference between the two is the staged
 * set behind `Write Tags (N pending)`. Nothing here touches real files yet:
 * `writeTags` simulates the write by advancing the baseline and records a
 * rollback snapshot that `undo` restores.
 */
export function useLibrary(initial: readonly Track[]) {
  const [tracks, setTracks] = useState<Track[]>(() => [...initial]);
  const [baseline, setBaseline] = useState<FieldSnapshot>(() => indexFields(initial));
  const [history, setHistory] = useState<FieldSnapshot[]>([]);
  const [overwrite, setOverwrite] = useState<OverwriteFlags>(NO_OVERWRITE);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [activeId, setActiveId] = useState<string | null>(initial[0]?.id ?? null);
  const anchorRef = useRef<string | null>(null);

  // Newly scanned files float to the top; otherwise keep scan order.
  const orderedTracks = useMemo(
    () => [...tracks.filter((t) => t.isNew), ...tracks.filter((t) => !t.isNew)],
    [tracks],
  );
  const orderedIds = useMemo(() => orderedTracks.map((t) => t.id), [orderedTracks]);

  const dirtyFields = useMemo(() => {
    const map = new Map<string, ReadonlySet<FieldKey>>();
    for (const track of tracks) {
      const keys = dirtyKeys(track, baseline[track.id]);
      if (keys.length > 0) map.set(track.id, new Set(keys));
    }
    return map;
  }, [tracks, baseline]);

  const pendingCount = dirtyFields.size;

  const isFieldDirty = useCallback(
    (id: string, field: FieldKey) => dirtyFields.get(id)?.has(field) ?? false,
    [dirtyFields],
  );

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeId) ?? null,
    [tracks, activeId],
  );

  /** Chips and batch actions hit the selection, falling back to the active track. */
  const targetIds = useMemo(() => {
    if (selectedIds.size > 0) return orderedIds.filter((id) => selectedIds.has(id));
    return activeId ? [activeId] : [];
  }, [selectedIds, orderedIds, activeId]);

  const targetTracks = useMemo(() => {
    const ids = new Set(targetIds);
    return tracks.filter((t) => ids.has(t.id));
  }, [tracks, targetIds]);

  const patchTracks = useCallback(
    (ids: ReadonlySet<string>, patch: (track: Track) => Track) => {
      setTracks((prev) => prev.map((t) => (ids.has(t.id) ? patch(t) : t)));
    },
    [],
  );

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

  const applyTrackPatch = useCallback(
    (id: string, patch: Partial<TrackFields>) => {
      patchTracks(new Set([id]), (t) => ({ ...t, ...patch }));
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

  /* ------------------------- write / rollback ------------------------- */

  /** Simulated write: commits staged edits to the baseline and logs a rollback snapshot. */
  const writeTags = useCallback((): number => {
    const changed = tracks.filter((t) => dirtyFields.has(t.id));
    if (changed.length === 0) return 0;
    const snapshot: FieldSnapshot = {};
    for (const track of changed) snapshot[track.id] = baseline[track.id] as TrackFields;
    setHistory((prev) => [...prev, snapshot]);
    setBaseline((prev) => ({ ...prev, ...indexFields(changed) }));
    return changed.length;
  }, [tracks, dirtyFields, baseline]);

  const undo = useCallback((): number => {
    const last = history[history.length - 1];
    if (!last) return 0;
    setHistory((prev) => prev.slice(0, -1));
    setTracks((prev) => prev.map((t) => (last[t.id] ? { ...t, ...last[t.id] } : t)));
    setBaseline((prev) => ({ ...prev, ...last }));
    return Object.keys(last).length;
  }, [history]);

  return {
    orderedTracks,
    activeTrack,
    activeId,
    selectedIds,
    targetTracks,
    overwrite,
    pendingCount,
    canUndo: history.length > 0,
    isFieldDirty,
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
    writeTags,
    undo,
  };
}

export type Library = ReturnType<typeof useLibrary>;
