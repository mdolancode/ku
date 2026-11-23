import { FIELD_LABELS } from "../types";
import type { DiffField, DiffRow } from "../lib/beatportDiff";

const GRID = "grid grid-cols-[3.5rem_5.5rem_1fr_1fr] items-center gap-x-2 px-2 py-1.5";

const LABELS: Record<DiffField, string> = {
  genre: FIELD_LABELS.genre,
  label: FIELD_LABELS.label,
  bpm: FIELD_LABELS.bpm,
  key: FIELD_LABELS.key,
  artwork: "Artwork",
};

interface BeatportDiffTableProps {
  rows: readonly DiffRow[];
  /** Fields that will be staged. */
  chosen: ReadonlySet<DiffField>;
  onToggle: (field: DiffField) => void;
}

function blockedReason(field: DiffField): string {
  return field === "artwork"
    ? "File already has cover art. Tick Art in the Track Title header to allow replacing it."
    : "File already has a value. Tick this column's header checkbox to allow overwriting.";
}

/** Current file value vs Beatport value per field; blank-first rules decide what can be ticked. */
export function BeatportDiffTable({ rows, chosen, onToggle }: BeatportDiffTableProps) {
  return (
    <div className="overflow-hidden rounded-md border border-line text-xs">
      <div className={`${GRID} border-b border-line bg-surface-2 font-semibold`}>
        <span>Update</span>
        <span>Field</span>
        <span>Current File Tags</span>
        <span>Beatport Match</span>
      </div>
      {rows.map(({ field, current, suggested, allowed, differs }) => {
        const shown = field === "artwork" ? (suggested ? "500x500 cover" : "") : suggested;
        return (
          <div key={field} className={`${GRID} border-b border-line last:border-b-0`}>
            <input
              type="checkbox"
              aria-label={`Update ${LABELS[field]}`}
              checked={chosen.has(field)}
              disabled={!allowed || !differs}
              onChange={() => onToggle(field)}
              title={allowed ? undefined : blockedReason(field)}
              className="size-3.5 accent-accent disabled:opacity-40"
            />
            <span className="truncate">{LABELS[field]}</span>
            <span className="truncate text-muted" title={current}>
              {current || "(blank)"}
            </span>
            <span className={`truncate ${differs ? "text-accent" : "text-muted"}`} title={shown}>
              {shown || "(none)"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
