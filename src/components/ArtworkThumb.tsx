import { convertFileSrc } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

interface ArtworkThumbProps {
  /** Cached thumbnail path from the scan, or null when the track has no cover. */
  path: string | null;
  /** Square size in px (56 in the player, 28 in the table). */
  size: number;
  /** Accessible description; empty marks the image decorative. */
  label?: string;
  /** A direct image URL (e.g. a Beatport cover) instead of a cached file path. */
  url?: string | null;
}

/** Minimal vinyl disc drawn only with theme tokens, so it follows all five themes. */
export function VinylPlaceholder({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden
      className="block shrink-0 rounded-[4px] bg-surface-2 text-muted"
    >
      <circle cx="24" cy="24" r="21" fill="var(--bg)" stroke="var(--line)" strokeWidth="1.5" />
      <circle cx="24" cy="24" r="16" fill="none" stroke="var(--line)" strokeWidth="1" />
      <circle cx="24" cy="24" r="11.5" fill="none" stroke="var(--line)" strokeWidth="1" />
      <circle cx="24" cy="24" r="7" fill="var(--accent)" />
      <circle cx="24" cy="24" r="1.8" fill="var(--bg)" />
    </svg>
  );
}

/**
 * Square cover thumbnail. Falls back to the vinyl placeholder when there is no
 * cover, or when the image fails to load (missing cache file, offline URL).
 */
export function ArtworkThumb({ path, url = null, size, label = "" }: ArtworkThumbProps) {
  const source = url ?? (path ? convertFileSrc(path) : null);
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [source]);

  if (source === null || failed) return <VinylPlaceholder size={size} />;
  return (
    <img
      src={source}
      alt={label}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className="block shrink-0 rounded-[4px] border border-line bg-surface-2 object-cover"
      style={{ width: size, height: size }}
    />
  );
}
