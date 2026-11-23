import { Loader2 } from "lucide-react";
import type { BeatportLookup } from "../lib/engine";

interface BeatportStatusLinesProps {
  loading: boolean;
  progress: { done: number; total: number };
  error: string | null;
  lookup: BeatportLookup | undefined;
}

/** Loading state plus provider/lookup errors, so a blocked or offline search is never silent. */
export function BeatportStatusLines({ loading, progress, error, lookup }: BeatportStatusLinesProps) {
  return (
    <>
      {loading && (
        <div role="status" className="flex items-center gap-2 px-3 text-xs text-muted">
          <Loader2 aria-hidden className="size-3.5 animate-spin" />
          Searching Beatport… {progress.total > 1 ? `${progress.done}/${progress.total}` : ""}
        </div>
      )}
      {error && (
        <p role="alert" className="px-3 text-xs text-red-400">
          Beatport lookup failed: {error}
        </p>
      )}
      {lookup?.error && (
        <p role="alert" className="px-3 text-xs text-red-400">
          {lookup.error}. You can edit the search above or try again later.
        </p>
      )}
      {lookup?.warning && <p className="px-3 text-[11px] text-amber-400">{lookup.warning}</p>}
      {!loading && lookup && !lookup.error && lookup.candidates.length === 0 && (
        <p className="px-3 text-xs text-muted">No Beatport matches. Try editing the search above.</p>
      )}
    </>
  );
}
