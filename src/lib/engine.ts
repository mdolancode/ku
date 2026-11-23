import { invoke } from "@tauri-apps/api/core";
import { FIELD_KEYS, type TrackFields } from "../types";

/** One audio file as reported by the Python tag engine. */
export interface EngineRecord extends TrackFields {
  id: string;
  filePath: string;
  fileName: string;
  durationSec: number;
  modifiedAt: number;
  hasArtwork: boolean;
  artworkCachePath: string | null;
}

export interface UndoAvailability {
  available: boolean;
  createdAt: string | null;
  files: number;
}

export interface ScanResult {
  folder: string;
  tracks: EngineRecord[];
  errors: { filePath: string; error: string }[];
  undo: UndoAvailability;
}

export interface FileUpdate {
  filePath: string;
  changes: Partial<TrackFields>;
  /** Beatport cover to embed as the front cover. */
  artworkUrl?: string;
  /** Replace an existing embedded cover (only set when the Artwork overwrite box is ticked). */
  overwriteArtwork?: boolean;
}

export interface FileResult {
  filePath: string;
  ok: boolean;
  skipped?: boolean;
  error?: string;
  warning?: string;
  record?: EngineRecord;
}

export interface WriteResult {
  results: FileResult[];
  written: number;
  failed: number;
  logFile: string | null;
}

export interface UndoResult {
  results: FileResult[];
  restored: number;
  failed: number;
  remaining: number;
  nothingToUndo: boolean;
}

type Obj = Record<string, unknown>;

const isObject = (value: unknown): value is Obj => typeof value === "object" && value !== null;

function isEngineRecord(value: unknown): value is EngineRecord {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.filePath === "string" &&
    typeof value.fileName === "string" &&
    typeof value.durationSec === "number" &&
    typeof value.modifiedAt === "number" &&
    typeof value.hasArtwork === "boolean" &&
    (value.artworkCachePath === null || typeof value.artworkCachePath === "string") &&
    FIELD_KEYS.every((key) => typeof value[key] === "string")
  );
}

function isFileResult(value: unknown): value is FileResult {
  return (
    isObject(value) &&
    typeof value.filePath === "string" &&
    typeof value.ok === "boolean" &&
    (value.record === undefined || isEngineRecord(value.record))
  );
}

function arrayOf<T>(value: unknown, guard: (item: unknown) => item is T, what: string): T[] {
  if (!Array.isArray(value) || !value.every(guard)) {
    throw new Error(`The tag engine returned an unexpected ${what}.`);
  }
  return value;
}

function isScanError(value: unknown): value is ScanResult["errors"][number] {
  return isObject(value) && typeof value.filePath === "string" && typeof value.error === "string";
}

function parseUndo(value: unknown): UndoAvailability {
  if (!isObject(value) || typeof value.available !== "boolean") {
    return { available: false, createdAt: null, files: 0 };
  }
  return {
    available: value.available,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : null,
    files: typeof value.files === "number" ? value.files : 0,
  };
}

function count(value: unknown, name: string): number {
  if (typeof value !== "number") throw new Error(`The tag engine returned an unexpected ${name}.`);
  return value;
}

/** Tauri rejects with the Rust `Err(String)`; normalize anything thrown into a message. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Something went wrong.";
}

export async function scanFolder(folderPath: string): Promise<ScanResult> {
  const raw = await invoke<unknown>("scan_folder", { folderPath });
  if (!isObject(raw)) throw new Error("The tag engine returned an unexpected scan result.");
  return {
    folder: typeof raw.folder === "string" ? raw.folder : folderPath,
    tracks: arrayOf(raw.tracks, isEngineRecord, "track list"),
    errors: arrayOf(raw.errors ?? [], isScanError, "error list"),
    undo: parseUndo(raw.undo),
  };
}

export async function writeTags(updates: readonly FileUpdate[]): Promise<WriteResult> {
  const raw = await invoke<unknown>("write_tags", { updatesJson: JSON.stringify(updates) });
  if (!isObject(raw)) throw new Error("The tag engine returned an unexpected write result.");
  return {
    results: arrayOf(raw.results, isFileResult, "write result"),
    written: count(raw.written, "write count"),
    failed: count(raw.failed, "failure count"),
    logFile: typeof raw.logFile === "string" ? raw.logFile : null,
  };
}

export async function undoLastWrite(): Promise<UndoResult> {
  const raw = await invoke<unknown>("undo_last_write");
  if (!isObject(raw)) throw new Error("The tag engine returned an unexpected undo result.");
  return {
    results: arrayOf(raw.results, isFileResult, "undo result"),
    restored: count(raw.restored, "restore count"),
    failed: count(raw.failed, "failure count"),
    remaining: typeof raw.remaining === "number" ? raw.remaining : 0,
    nothingToUndo: raw.nothingToUndo === true,
  };
}

/** One Beatport catalog match for a track (a release/mix), ranked by `score` (0-100). */
export interface BeatportCandidate {
  beatportId: string;
  title: string;
  mixName: string;
  artists: string[];
  genre: string;
  label: string;
  bpm: string;
  key: string;
  releaseYear: string;
  /** 500x500 CDN cover URL, or "" when Beatport has none. */
  artworkUrl: string;
  score: number;
}

export interface BeatportLookup {
  id: string;
  query: string;
  provider?: "relay" | "public";
  candidates: BeatportCandidate[];
  error?: string;
  warning?: string;
}

/** What the engine needs to search for one track. `query` overrides the auto-built search. */
export interface BeatportTrackQuery {
  id: string;
  title: string;
  artist: string;
  query?: string;
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");

function isCandidate(value: unknown): value is BeatportCandidate {
  return (
    isObject(value) &&
    typeof value.beatportId === "string" &&
    typeof value.title === "string" &&
    typeof value.score === "number" &&
    Array.isArray(value.artists)
  );
}

function parseLookup(value: unknown): BeatportLookup {
  if (!isObject(value) || typeof value.id !== "string") {
    throw new Error("The tag engine returned an unexpected Beatport result.");
  }
  return {
    id: value.id,
    query: str(value.query),
    provider: value.provider === "relay" || value.provider === "public" ? value.provider : undefined,
    candidates: arrayOf(value.candidates ?? [], isCandidate, "Beatport candidate list"),
    error: typeof value.error === "string" ? value.error : undefined,
    warning: typeof value.warning === "string" ? value.warning : undefined,
  };
}

/** Live Beatport search (hosted relay first, public search fallback). Results are in request order. */
export async function matchBeatport(tracks: readonly BeatportTrackQuery[]): Promise<BeatportLookup[]> {
  const raw = await invoke<unknown>("match_beatport", { tracksJson: JSON.stringify(tracks) });
  if (!isObject(raw) || !Array.isArray(raw.results)) {
    throw new Error("The tag engine returned an unexpected Beatport result.");
  }
  return raw.results.map(parseLookup);
}

