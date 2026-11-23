import { invoke } from "@tauri-apps/api/core";
import { FIELD_KEYS, type TrackFields } from "../types";

/** One audio file as reported by the Python tag engine. */
export interface EngineRecord extends TrackFields {
  id: string;
  filePath: string;
  fileName: string;
  durationSec: number;
  modifiedAt: number;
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
