/** The tag fields Kū reads and (eventually) writes to audio files. */
export interface TrackFields {
  title: string;
  artist: string;
  mix: string;
  genre: string;
  label: string;
  bpm: string;
  key: string;
  comments: string;
  releaseDate: string;
}

export type FieldKey = keyof TrackFields;

export const FIELD_KEYS: readonly FieldKey[] = [
  "title",
  "artist",
  "mix",
  "genre",
  "label",
  "bpm",
  "key",
  "comments",
  "releaseDate",
];

export const FIELD_LABELS: Record<FieldKey, string> = {
  title: "Track Title",
  artist: "Artist",
  mix: "Mix Name",
  genre: "Genre",
  label: "Label",
  bpm: "BPM",
  key: "Key",
  comments: "Comments",
  releaseDate: "Release Date",
};

export interface Track extends TrackFields {
  id: string;
  fileName: string;
  /** Duration in seconds. */
  duration: number;
  /** Per-row "Override Comments" checkbox: chips replace Comments instead of appending. */
  overrideComments: boolean;
  /** Found by the most recent library scan; highlighted at the top of the table. */
  isNew: boolean;
}

/** Fields that have a column-header "allow overwrite" checkbox. */
export type OverwriteField = "genre" | "label" | "bpm" | "key";

export const OVERWRITE_FIELDS: readonly OverwriteField[] = ["genre", "label", "bpm", "key"];

export type OverwriteFlags = Record<OverwriteField, boolean>;

export const NO_OVERWRITE: OverwriteFlags = {
  genre: false,
  label: false,
  bpm: false,
  key: false,
};

export function isOverwriteField(field: FieldKey): field is OverwriteField {
  return (OVERWRITE_FIELDS as readonly string[]).includes(field);
}

/** Accepts values like `124`, `128.5`. */
export const BPM_PATTERN = /^\d{2,3}(\.\d{1,2})?$/;

export function pickFields(track: TrackFields): TrackFields {
  return {
    title: track.title,
    artist: track.artist,
    mix: track.mix,
    genre: track.genre,
    label: track.label,
    bpm: track.bpm,
    key: track.key,
    comments: track.comments,
    releaseDate: track.releaseDate,
  };
}

export function fieldsEqual(a: TrackFields, b: TrackFields): boolean {
  return FIELD_KEYS.every((key) => a[key] === b[key]);
}
