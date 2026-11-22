import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { mockBeatportMatch, type BeatportMatch } from "../lib/beatportMock";
import {
  FIELD_LABELS,
  isOverwriteField,
  type OverwriteFlags,
  type Track,
  type TrackFields,
} from "../types";

type DiffField = keyof BeatportMatch;

const DIFF_FIELDS: readonly DiffField[] = ["genre", "label", "mix", "bpm", "key", "releaseDate"];
const GRID = "grid grid-cols-[3.5rem_5.5rem_1fr_1fr] items-center gap-x-2 px-2 py-1.5";

interface BeatportDrawerProps {
  track: Track;
  overwrite: OverwriteFlags;
  onApply: (patch: Partial<TrackFields>) => void;
  onClose: () => void;
}

/**
 * Blank-first: a field can only be updated when the file's value is empty, or
 * when the user ticked that column's overwrite checkbox in the table header.
 * Mix Name / Release Date have no header checkbox, so they are blank-only.
 */
function canUpdate(field: DiffField, current: string, overwrite: OverwriteFlags): boolean {
  if (current.trim() === "") return true;
  return isOverwriteField(field) && overwrite[field];
}

export function BeatportDrawer({ track, overwrite, onApply, onClose }: BeatportDrawerProps) {
  const [query, setQuery] = useState(() => [track.artist, track.title].filter(Boolean).join(" - "));
  const [match, setMatch] = useState<BeatportMatch>(() => mockBeatportMatch(query));
  const [chosen, setChosen] = useState<ReadonlySet<DiffField>>(new Set());

  const rows = useMemo(
    () =>
      DIFF_FIELDS.map((field) => ({
        field,
        current: track[field],
        suggested: match[field],
        allowed: canUpdate(field, track[field], overwrite),
        differs: match[field] !== track[field],
      })),
    [track, match, overwrite],
  );

  // Default selection: every differing field that blank-first rules allow.
  useEffect(() => {
    setChosen(new Set(rows.filter((r) => r.allowed && r.differs).map((r) => r.field)));
  }, [rows]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const toggle = (field: DiffField) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });

  const apply = () => {
    const patch: Partial<TrackFields> = {};
    for (const { field, suggested } of rows) {
      if (chosen.has(field)) patch[field] = suggested;
    }
    onApply(patch);
    onClose();
  };

  return (
    <aside
      className="absolute inset-y-0 right-0 z-30 flex w-[26rem] flex-col border-l border-line bg-surface shadow-2xl"
      aria-label="Beatport Match and Diff Inspector"
    >
      <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
        <h2 className="text-sm font-semibold">Beatport Match &amp; Diff Inspector</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:text-fg">
          <X aria-hidden className="size-4" />
        </button>
      </div>

      <form
        className="p-3"
        onSubmit={(event) => {
          event.preventDefault();
          setMatch(mockBeatportMatch(query));
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Manual Beatport Search"
          aria-label="Manual Beatport Search"
          className="field-input h-8 w-full"
        />
        <p className="mt-1.5 text-[11px] text-muted">
          Sample match data only: live Beatport lookup isn't connected yet. Press Enter to re-run.
        </p>
      </form>

      <div className="px-3">
        <div className="overflow-hidden rounded-md border border-line text-xs">
          <div className={`${GRID} border-b border-line bg-surface-2 font-semibold`}>
            <span>Update</span>
            <span>Field</span>
            <span>Current File Tags</span>
            <span>Beatport Match</span>
          </div>
          {rows.map(({ field, current, suggested, allowed, differs }) => (
            <div key={field} className={`${GRID} border-b border-line last:border-b-0`}>
              <input
                type="checkbox"
                aria-label={`Update ${FIELD_LABELS[field]}`}
                checked={chosen.has(field)}
                disabled={!allowed || !differs}
                onChange={() => toggle(field)}
                title={allowed ? undefined : "File already has a value. Tick this column's header checkbox to allow overwriting."}
                className="size-3.5 accent-accent disabled:opacity-40"
              />
              <span className="truncate">{FIELD_LABELS[field]}</span>
              <span className="truncate text-muted" title={current}>
                {current || "(blank)"}
              </span>
              <span className={`truncate ${differs ? "text-accent" : "text-muted"}`} title={suggested}>
                {suggested}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-auto flex justify-end gap-2 border-t border-line p-3">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={apply} disabled={chosen.size === 0}>
          Stage {chosen.size} {chosen.size === 1 ? "Change" : "Changes"}
        </button>
      </div>
    </aside>
  );
}
