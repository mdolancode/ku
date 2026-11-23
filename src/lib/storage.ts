export const STORAGE_KEYS = {
  theme: "ku.theme",
  lastFolder: "ku.lastFolder",
  knownFiles: "ku.knownFiles.v1",
  tagGroups: "ku.tagGroups.v1",
} as const;

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode / quota); persistence is best-effort.
  }
}
