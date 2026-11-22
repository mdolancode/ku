import { getCurrentWebview } from "@tauri-apps/api/webview";
import { FolderOpen, X } from "lucide-react";
import { useEffect, useState } from "react";
import { folderFromDroppedPath, pickLibraryFolder } from "../lib/library";

interface FolderModalProps {
  /** Currently remembered folder, shown when the modal is re-opened. */
  currentFolder: string | null;
  onSelect: (folder: string) => void;
  onClose: () => void;
}

export function FolderModal({ currentFolder, onSelect, onClose }: FolderModalProps) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Native file drops only exist inside the Tauri webview (not in a plain browser).
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    const attach = async () => {
      try {
        const stop = await getCurrentWebview().onDragDropEvent((event) => {
          const { type } = event.payload;
          if (type === "enter" || type === "over") setDragging(true);
          else if (type === "leave") setDragging(false);
          else if (type === "drop") {
            setDragging(false);
            const [first] = event.payload.paths;
            if (first) onSelect(folderFromDroppedPath(first));
          }
        });
        if (cancelled) stop();
        else unlisten = stop;
      } catch {
        // Not running inside Tauri (e.g. `vite` in a browser); the picker button still works.
      }
    };

    void attach();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [onSelect]);

  const choose = async () => {
    setBusy(true);
    setError(null);
    try {
      const folder = await pickLibraryFolder();
      if (folder) onSelect(folder);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The folder picker is only available in the desktop app.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Select library folder"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-xl border border-line bg-surface p-4 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-2 right-2 rounded-md p-1 text-muted hover:text-fg"
        >
          <X aria-hidden className="size-4" />
        </button>

        <div
          className={`flex flex-col items-center gap-6 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragging ? "border-accent bg-row-selected" : "border-line"
          }`}
        >
          <h2 className="text-xl font-medium">Drop Music Folder Here</h2>
          <button type="button" className="btn btn-primary h-9 px-4 text-sm" onClick={choose} disabled={busy}>
            <FolderOpen aria-hidden className="size-4" />
            Select Library Folder
          </button>
          <p className="text-xs text-muted italic">(Automatically scans for new files on future launches)</p>
          {currentFolder && (
            <p className="max-w-full truncate text-xs text-muted" title={currentFolder}>
              Current: {currentFolder}
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs text-red-400">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
