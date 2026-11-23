import type { Track } from "../types";
import { ArtworkThumb } from "./ArtworkThumb";

const SIZE = 120;

interface BeatportCoverCompareProps {
  track: Track;
  /** The candidate's 500x500 cover URL ("" when Beatport has none). */
  beatportCover: string;
  /** Whether the Artwork row will be staged (drives the status line). */
  willStage: boolean;
  /** The file already has an embedded cover (staging replaces it, so it starts unticked). */
  hasExisting: boolean;
}

/** Current embedded cover next to the Beatport cover (loaded from Beatport's 500x500 CDN image). */
export function BeatportCoverCompare({
  track,
  beatportCover,
  willStage,
  hasExisting,
}: BeatportCoverCompareProps) {
  const note = !beatportCover
    ? "Beatport has no cover for this match."
    : willStage
      ? hasExisting
        ? "This cover will replace the existing one when you click Write Tags."
        : "This cover will be staged and embedded on Write Tags."
      : hasExisting
        ? "This file already has a cover. Tick Artwork below to replace it."
        : "Cover not selected.";
  return (
    <section aria-label="Cover art comparison" className="px-3">
      <div className="flex items-start gap-4">
        <figure className="flex flex-col items-center gap-1">
          <ArtworkThumb path={track.artworkCachePath} size={SIZE} label="Current cover" />
          <figcaption className="text-[11px] text-muted">Current Cover</figcaption>
        </figure>
        <figure className="flex flex-col items-center gap-1">
          <ArtworkThumb path={null} url={beatportCover || null} size={SIZE} label="Beatport cover" />
          <figcaption className="text-[11px] text-muted">Beatport Cover</figcaption>
        </figure>
        <p className="min-w-0 flex-1 self-center text-[11px] text-muted">{note}</p>
      </div>
    </section>
  );
}
