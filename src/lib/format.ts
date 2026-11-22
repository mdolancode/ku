export function formatTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

/** Seconds covered by `bars` bars of 4/4 at the given tempo. */
export function barsToSeconds(bars: number, bpm: number): number {
  return (bars * 4 * 60) / bpm;
}
