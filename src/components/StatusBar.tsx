import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";
import type { Status } from "../lib/statusMessages";

interface StatusBarProps {
  status: Status | null;
  busy: boolean;
  folder: string | null;
  trackCount: number;
  onDismiss: () => void;
}

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
} as const;

const TONES = {
  info: "text-muted",
  success: "text-fg",
  warning: "text-amber-400",
  error: "text-red-400",
} as const;

/** Thin footer: what Kū last did (scan / write / undo) plus the library it is looking at. */
export function StatusBar({ status, busy, folder, trackCount, onDismiss }: StatusBarProps) {
  const Icon = busy ? Loader2 : status ? ICONS[status.kind] : null;
  return (
    <footer className="flex h-8 shrink-0 items-center gap-3 border-t border-line bg-surface px-3 text-xs">
      <div
        role={status?.kind === "error" ? "alert" : "status"}
        aria-live="polite"
        className={`flex min-w-0 flex-1 items-center gap-2 ${status ? TONES[status.kind] : "text-muted"}`}
      >
        {Icon && <Icon aria-hidden className={`size-3.5 shrink-0 ${busy ? "animate-spin" : ""}`} />}
        <span className="truncate" title={status?.message}>
          {status?.message ?? "Ready"}
        </span>
        {status && !busy && (
          <button type="button" onClick={onDismiss} aria-label="Dismiss message" className="ml-1 text-muted hover:text-fg">
            <X aria-hidden className="size-3" />
          </button>
        )}
      </div>
      {folder && (
        <span className="max-w-[40%] shrink-0 truncate text-muted" title={folder}>
          {trackCount} tracks · {folder}
        </span>
      )}
    </footer>
  );
}
