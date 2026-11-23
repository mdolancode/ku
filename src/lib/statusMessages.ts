import type { EngineRecord, FileResult, ScanResult, UndoResult, WriteResult } from "./engine";

export type StatusKind = "info" | "success" | "warning" | "error";

export interface Status {
  kind: StatusKind;
  message: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function recordsOf(results: readonly FileResult[]): EngineRecord[] {
  return results.flatMap((r) => (r.ok && r.record ? [r.record] : []));
}

function fileLabel(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

function firstFailure(results: readonly FileResult[]): string {
  const failed = results.find((r) => !r.ok);
  return failed ? `${fileLabel(failed.filePath)}: ${failed.error ?? "failed"}` : "";
}

export function writingStatus(fileCount: number): Status {
  return { kind: "info", message: `Writing tags to ${plural(fileCount, "file")}…` };
}

export function scanStatus(result: ScanResult, newCount: number): Status {
  if (result.tracks.length === 0) {
    return { kind: "warning", message: "No MP3, AIFF, FLAC, WAV or M4A files found in that folder." };
  }
  const skipped = result.errors.length;
  const parts = [`Found ${plural(result.tracks.length, "track")}`];
  if (newCount > 0) parts.push(`${newCount} new`);
  if (skipped > 0) parts.push(`${skipped} unreadable skipped`);
  return { kind: skipped > 0 ? "warning" : "success", message: parts.join(" · ") };
}

export function writeStatus(result: WriteResult): Status {
  if (result.failed > 0) {
    return {
      kind: "error",
      message: `Wrote ${result.written}, ${result.failed} failed (still staged). ${firstFailure(result.results)}`,
    };
  }
  const warned = result.results.find((r) => r.warning);
  return {
    kind: warned ? "warning" : "success",
    message: `Wrote tags to ${plural(result.written, "file")}. Undo is available.${warned ? ` ${warned.warning}` : ""}`,
  };
}

export function undoStatus(result: UndoResult): Status {
  if (result.nothingToUndo) return { kind: "info", message: "Nothing to undo." };
  if (result.failed > 0) {
    return {
      kind: "error",
      message: `Restored ${result.restored}, ${result.failed} could not be restored. ${firstFailure(result.results)}`,
    };
  }
  return { kind: "success", message: `Restored original tags on ${plural(result.restored, "file")}.` };
}
