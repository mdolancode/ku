import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { resolveTrack, rowKey, stagingFor, type DiffField } from "../lib/beatportDiff";
import { useBeatportLookup } from "../state/useBeatportLookup";
import type { OverwriteFlags, StagedArtwork, Track, TrackFields } from "../types";
import { BeatportCandidates } from "./BeatportCandidates";
import { BeatportCoverCompare } from "./BeatportCoverCompare";
import { BeatportDiffTable } from "./BeatportDiffTable";
import { BeatportStatusLines } from "./BeatportStatusLines";

interface BeatportDrawerProps {
  /** Selected tracks, or every track when nothing is selected. */
  tracks: readonly Track[];
  /** The track whose match is shown first. */
  activeId: string | null;
  overwrite: OverwriteFlags;
  /** Stages tag values and/or a cover for one track. Never writes to disk. */
  onApply: (id: string, patch: Partial<TrackFields>, artwork?: StagedArtwork) => void;
  onClose: () => void;
}

export function BeatportDrawer({ tracks, activeId, overwrite, onApply, onClose }: BeatportDrawerProps) {
  const { lookups, loading, progress, error, rerun } = useBeatportLookup(tracks);
  const [focusId, setFocusId] = useState(() => tracks.find((t) => t.id === activeId)?.id ?? tracks[0]?.id);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");

  const track = tracks.find((t) => t.id === focusId) ?? tracks[0] ?? null;
  const lookup = track ? lookups[track.id] : undefined;
  const candidates = lookup?.candidates ?? [];

  const resolved = useMemo(
    () =>
      tracks.map((t) => ({
        track: t,
        ...resolveTrack(t, lookups[t.id]?.candidates ?? [], picked[t.id], overwrite, flipped),
      })),
    [tracks, lookups, picked, overwrite, flipped],
  );
  const current = resolved.find((r) => r.track.id === track?.id);
  const stagedTotal = resolved.reduce((sum, r) => sum + r.chosen.length, 0);

  useEffect(() => {
    if (track) setQuery(lookup?.query ?? [track.artist, track.title].filter(Boolean).join(" "));
  }, [track?.id, lookup?.query]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const toggle = (field: DiffField) => {
    if (!track) return;
    const key = rowKey(track.id, field);
    setFlipped((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const choose = (trackId: string, beatportId: string) => {
    setPicked((prev) => ({ ...prev, [trackId]: beatportId }));
    setFlipped((prev) => new Set([...prev].filter((key) => !key.startsWith(`${trackId}|`))));
  };

  /** Stages every track's accepted fields (its own best/picked match), then closes. */
  const apply = () => {
    for (const { track: t, chosen } of resolved) {
      if (chosen.length === 0) continue;
      const { patch, artwork } = stagingFor(chosen, overwrite.artwork && t.hasArtwork);
      onApply(t.id, patch, artwork);
    }
    onClose();
  };

  const candidate = current?.candidate ?? null;
  const artRow = current?.rows.find((r) => r.field === "artwork");
  const chosenFields = new Set<DiffField>(current?.chosen.map((r) => r.field));

  return (
    <aside
      className="absolute inset-y-0 right-0 z-30 flex w-[28rem] flex-col border-l border-line bg-surface shadow-2xl"
      aria-label="Beatport Match and Diff Inspector"
    >
      <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
        <h2 className="text-sm font-semibold">Beatport Match &amp; Diff Inspector</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:text-fg">
          <X aria-hidden className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto py-3">
        {tracks.length > 1 && (
          <div className="px-3">
            <select
              aria-label="Track"
              value={track?.id}
              onChange={(event) => setFocusId(event.target.value)}
              className="field-input h-8 w-full"
            >
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title || t.fileName}
                </option>
              ))}
            </select>
          </div>
        )}

        <form
          className="px-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (track && query.trim()) void rerun(track, query.trim());
          }}
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Manual Beatport Search"
            aria-label="Manual Beatport Search"
            className="field-input h-8 w-full"
          />
          <p className="mt-1.5 text-[11px] text-muted">Press Enter to search Beatport for this track again.</p>
        </form>

        <BeatportStatusLines loading={loading} progress={progress} error={error} lookup={lookup} />

        {track && candidate && current && (
          <>
            <BeatportCoverCompare
              track={track}
              beatportCover={candidate.artworkUrl}
              willStage={chosenFields.has("artwork")}
              protectedByBlankFirst={track.hasArtwork && !overwrite.artwork}
            />
            <div className="space-y-2 px-3">
              {!current.confident && (
                <p className="text-[11px] text-amber-400">
                  Low-confidence match ({candidate.score}). Pick a candidate or tick fields to stage them.
                </p>
              )}
              <BeatportDiffTable rows={current.rows} chosen={chosenFields} onToggle={toggle} />
              {artRow && !artRow.allowed && artRow.differs && (
                <p className="text-[11px] text-muted">Existing cover art is protected (Blank-First).</p>
              )}
            </div>
            {candidates.length > 1 && (
              <div className="space-y-1 px-3">
                <h3 className="text-xs font-semibold">Alternative mixes &amp; remixes</h3>
                <BeatportCandidates
                  candidates={candidates}
                  selectedId={candidate.beatportId}
                  onSelect={(id) => choose(track.id, id)}
                />
              </div>
            )}
          </>
        )}
        <p className="px-3 text-[11px] text-muted">
          Changes are staged only. Nothing is written until you click Write Tags.
        </p>
      </div>

      <div className="flex justify-end gap-2 border-t border-line p-3">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={apply} disabled={loading || stagedTotal === 0}>
          Stage {stagedTotal} {stagedTotal === 1 ? "Change" : "Changes"}
        </button>
      </div>
    </aside>
  );
}

