import { readStorage, STORAGE_KEYS, writeStorage } from "./storage";

/**
 * Remembers which files the last scan of the library folder saw, so the next
 * scan can flag files added since then as NEW. Files are compared by path
 * (copied files keep old modification times, so mtimes can't be trusted).
 */
interface KnownFiles {
  folder: string;
  ids: string[];
}

function load(): KnownFiles | null {
  const raw = readStorage(STORAGE_KEYS.knownFiles);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as KnownFiles).folder === "string" &&
      Array.isArray((parsed as KnownFiles).ids)
    ) {
      return parsed as KnownFiles;
    }
  } catch {
    // Corrupt entry: treat as a first scan.
  }
  return null;
}

/**
 * Files present now that the previous scan of this same folder didn't have.
 * The first scan of a folder reports nothing: flagging an entire library as new
 * would make the badge meaningless.
 */
export function detectNewFiles(folder: string, ids: readonly string[]): Set<string> {
  const known = load();
  if (!known || known.folder !== folder) return new Set();
  const seen = new Set(known.ids);
  return new Set(ids.filter((id) => !seen.has(id)));
}

export function rememberFiles(folder: string, ids: readonly string[]): void {
  const entry: KnownFiles = { folder, ids: [...ids] };
  writeStorage(STORAGE_KEYS.knownFiles, JSON.stringify(entry));
}
