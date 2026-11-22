import { open } from "@tauri-apps/plugin-dialog";

const AUDIO_EXTENSION = /\.(mp3|aiff?|flac|wav|m4a)$/i;

/** Opens the native folder picker. Resolves to `null` when the user cancels. */
export async function pickLibraryFolder(): Promise<string | null> {
  const result = await open({
    directory: true,
    multiple: false,
    recursive: true,
    title: "Select Library Folder",
  });
  return typeof result === "string" ? result : null;
}

/**
 * Turns a dropped path into a library folder. The webview only reports paths,
 * so a dropped audio file resolves to the folder that contains it.
 */
export function folderFromDroppedPath(path: string): string {
  if (!AUDIO_EXTENSION.test(path)) return path;
  const parent = path.replace(/[\\/][^\\/]*$/, "");
  return parent === "" ? path : parent;
}
