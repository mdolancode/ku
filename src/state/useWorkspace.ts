import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, scanFolder, undoLastWrite, writeTags } from "../lib/engine";
import { detectNewFiles, rememberFiles } from "../lib/knownFiles";
import { readStorage, STORAGE_KEYS, writeStorage } from "../lib/storage";
import {
  recordsOf,
  scanStatus,
  undoStatus,
  writeStatus,
  writingStatus,
  type Status,
} from "../lib/statusMessages";
import type { Library } from "./useLibrary";

/**
 * Real-library workflow: the remembered folder, scanning, and the explicit
 * Write Tags / Undo actions, with a status line describing what happened.
 */
export function useWorkspace(library: Library) {
  const [folder, setFolder] = useState<string | null>(() => readStorage(STORAGE_KEYS.lastFolder));
  const [folderModalOpen, setFolderModalOpen] = useState(() => folder === null);
  const [scanning, setScanning] = useState(false);
  const [writing, setWriting] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const scanToken = useRef(0);
  const autoScanned = useRef(false);

  const { loadLibrary, applyDiskRecords, getStagedUpdates } = library;
  const busy = scanning || writing || undoing;

  const scan = useCallback(
    async (target: string, quietIfUneventful: boolean) => {
      const token = ++scanToken.current;
      setScanning(true);
      setStatus({ kind: "info", message: "Scanning folder…" });
      try {
        const result = await scanFolder(target);
        if (token !== scanToken.current) return; // a newer scan superseded this one
        const ids = result.tracks.map((t) => t.id);
        const newIds = detectNewFiles(target, ids);
        loadLibrary(result.tracks, newIds);
        rememberFiles(target, ids);
        setCanUndo(result.undo.available);
        const next = scanStatus(result, newIds.size);
        const uneventful = next.kind === "success" && newIds.size === 0;
        setStatus(quietIfUneventful && uneventful ? null : next);
      } catch (error) {
        if (token !== scanToken.current) return;
        setStatus({ kind: "error", message: `Scan failed: ${errorMessage(error)}` });
        setFolderModalOpen(true); // the remembered folder may have moved or be unmounted
      } finally {
        if (token === scanToken.current) setScanning(false);
      }
    },
    [loadLibrary],
  );

  // Every launch after the first scans the remembered folder automatically (once).
  useEffect(() => {
    if (autoScanned.current || folder === null) return;
    autoScanned.current = true;
    void scan(folder, true);
  }, [folder, scan]);

  const chooseFolder = useCallback(
    (next: string) => {
      writeStorage(STORAGE_KEYS.lastFolder, next);
      setFolder(next);
      setFolderModalOpen(false);
      autoScanned.current = true;
      void scan(next, false);
    },
    [scan],
  );

  const write = useCallback(async () => {
    const updates = getStagedUpdates();
    if (updates.length === 0 || busy) return;
    setWriting(true);
    setStatus(writingStatus(updates.length));
    try {
      const result = await writeTags(updates);
      applyDiskRecords(recordsOf(result.results));
      if (result.written > 0) setCanUndo(true);
      setStatus(writeStatus(result));
    } catch (error) {
      setStatus({ kind: "error", message: `Write failed: ${errorMessage(error)}` });
    } finally {
      setWriting(false);
    }
  }, [getStagedUpdates, applyDiskRecords, busy]);

  const undo = useCallback(async () => {
    if (busy) return;
    setUndoing(true);
    setStatus({ kind: "info", message: "Restoring previous tags…" });
    try {
      const result = await undoLastWrite();
      applyDiskRecords(recordsOf(result.results));
      setCanUndo(result.remaining > 0);
      setStatus(undoStatus(result));
    } catch (error) {
      setStatus({ kind: "error", message: `Undo failed: ${errorMessage(error)}` });
    } finally {
      setUndoing(false);
    }
  }, [applyDiskRecords, busy]);

  return {
    folder,
    folderModalOpen,
    openFolderModal: useCallback(() => setFolderModalOpen(true), []),
    closeFolderModal: useCallback(() => setFolderModalOpen(false), []),
    chooseFolder,
    scanning,
    writing,
    undoing,
    busy,
    canUndo,
    status,
    dismissStatus: useCallback(() => setStatus(null), []),
    write,
    undo,
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
