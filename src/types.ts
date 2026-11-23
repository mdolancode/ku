/** The tag fields Kū reads from, and writes to, audio files. */
export interface TrackFields {
  title: string;
  artist: string;
  genre: string;
  label: string;
  bpm: string;
  key: string;
  comments: string;
}

export type FieldKey = keyof TrackFields;

export const FIELD_KEYS: readonly FieldKey[] = [
  "title",
  "artist",
  "genre",
  "label",
  "bpm",
  "key",
  "comments",
];

export const FIELD_LABELS: Record<FieldKey, string> = {
  title: "Track Title",
  artist: "Artist",
  genre: "Genre",
  label: "Label",
  bpm: "BPM",
  key: "Key",
  comments: "Comments",
};

/** A scanned audio file plus its in-app (possibly staged) tag values. */
export interface Track extends TrackFields {
  /** The absolute file path: stable across scans, so staged edits and logs key on it. */
  id: string;
  filePath: string;
  fileName: string;
  durationSec: number;
  /** File modification time (unix seconds). */
  modifiedAt: number;
  /** Per-row "Override Comments" checkbox: chips replace Comments instead of appending. */
  overrideComments: boolean;
  /** Added since the last scan of this folder; highlighted at the top of the table. */
  isNew: boolean;
  /** The file has an embedded cover on disk. */
  hasArtwork: boolean;
  /** Small cached JPEG of the embedded cover (`~/.ku/artwork_cache`), or null. */
  artworkCachePath: string | null;
  /**
   * Beatport cover staged for the next Write Tags, or null. Not on disk yet.
   * `overwrite` is fixed at staging time (only true when the Artwork overwrite box was ticked).
   */
  stagedArtwork: StagedArtwork | null;
}

export interface StagedArtwork {
  url: string;
  overwrite: boolean;
}

/** Fields that have a "allow Beatport to overwrite" checkbox (Artwork is not a text column). */
export type OverwriteField = "genre" | "label" | "bpm" | "key" | "artwork";

export const OVERWRITE_FIELDS: readonly OverwriteField[] = ["genre", "label", "bpm", "key", "artwork"];

/** The overwrite fields that are editable tag columns. */
export type TextOverwriteField = Exclude<OverwriteField, "artwork">;

export const TEXT_OVERWRITE_FIELDS: readonly TextOverwriteField[] = ["genre", "label", "bpm", "key"];

export type OverwriteFlags = Record<OverwriteField, boolean>;

/**
 * Blank-First Protection: every overwrite checkbox starts UNCHECKED, so Beatport
 * enrichment only fills empty fields until the user ticks a column header.
 */
export const DEFAULT_OVERWRITE: Readonly<OverwriteFlags> = Object.freeze({
  genre: false,
  label: false,
  bpm: false,
  key: false,
  artwork: false,
});

export function isOverwriteField(field: FieldKey): field is TextOverwriteField {
  return (TEXT_OVERWRITE_FIELDS as readonly string[]).includes(field);
}

/** Accepts values like `124`, `128.5`. */
export const BPM_PATTERN = /^\d{2,3}(\.\d{1,2})?$/;

export function pickFields(source: TrackFields): TrackFields {
  return {
    title: source.title,
    artist: source.artist,
    genre: source.genre,
    label: source.label,
    bpm: source.bpm,
    key: source.key,
    comments: source.comments,
  };
}
