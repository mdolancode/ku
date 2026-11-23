import type { BeatportCandidate } from "../lib/engine";

interface BeatportCandidatesProps {
  candidates: readonly BeatportCandidate[];
  selectedId: string | null;
  onSelect: (beatportId: string) => void;
}

function label(candidate: BeatportCandidate): string {
  const mix = candidate.mixName ? ` (${candidate.mixName})` : "";
  return `${candidate.title}${mix}`;
}

/** Ranked Beatport matches: the original, extended mixes and remixes, best match first. */
export function BeatportCandidates({ candidates, selectedId, onSelect }: BeatportCandidatesProps) {
  return (
    <ul aria-label="Beatport candidates" className="overflow-hidden rounded-md border border-line text-xs">
      {candidates.map((candidate) => {
        const selected = candidate.beatportId === selectedId;
        return (
          <li key={candidate.beatportId} className="border-b border-line last:border-b-0">
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(candidate.beatportId)}
              className={`flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-row-hover ${
                selected ? "bg-row-selected" : ""
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{label(candidate)}</span>
                <span className="block truncate text-muted">
                  {[candidate.artists.join(", "), candidate.label, candidate.releaseYear]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span
                title="Match confidence (0-100)"
                className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 font-mono tabular-nums"
              >
                {candidate.score}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
