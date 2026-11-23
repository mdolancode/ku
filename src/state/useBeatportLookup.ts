import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, matchBeatport, type BeatportLookup } from "../lib/engine";
import { trackQuery } from "../lib/beatportDiff";
import type { Track } from "../types";

/** Small batches keep progress visible (the engine paces ~1 request/second) and stay under its cap. */
const BATCH = 10;

/**
 * Runs the live Beatport lookup for `tracks` once when mounted, batch by batch,
 * then lets the drawer re-run a single track with a manual query. Read-only: it
 * never stages anything; staging happens only when the user accepts fields.
 */
export function useBeatportLookup(tracks: readonly Track[]) {
  const [lookups, setLookups] = useState<Record<string, BeatportLookup>>({});
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState({ done: 0, total: tracks.length });
  const [error, setError] = useState<string | null>(null);
  const initial = useRef(tracks);
  const token = useRef(0);

  useEffect(() => {
    const mine = ++token.current;
    const queries = initial.current.map(trackQuery);
    const run = async () => {
      for (let start = 0; start < queries.length; start += BATCH) {
        const results = await matchBeatport(queries.slice(start, start + BATCH));
        if (mine !== token.current) return;
        setLookups((prev) => ({ ...prev, ...Object.fromEntries(results.map((r) => [r.id, r])) }));
        setProgress({ done: Math.min(queries.length, start + BATCH), total: queries.length });
      }
    };
    run()
      .catch((failure: unknown) => {
        if (mine === token.current) setError(errorMessage(failure));
      })
      .finally(() => {
        if (mine === token.current) setLoading(false);
      });
    return () => {
      token.current += 1; // a closed drawer ignores late results
    };
  }, []);

  const rerun = useCallback(async (track: Track, query: string) => {
    setLoading(true);
    setError(null);
    const mine = token.current;
    try {
      const [result] = await matchBeatport([{ ...trackQuery(track), query }]);
      if (mine === token.current && result) setLookups((prev) => ({ ...prev, [track.id]: result }));
    } catch (failure) {
      if (mine === token.current) setError(errorMessage(failure));
    } finally {
      if (mine === token.current) setLoading(false);
    }
  }, []);

  return { lookups, loading, progress, error, rerun };
}
