import { ChevronsLeft, ChevronsRight, FolderOpen, Pause, Play, Sparkles, Undo2 } from "lucide-react";
import type { RefObject } from "react";
import { formatTime } from "../lib/format";
import type { ThemeId } from "../lib/themes";
import { PHRASE_BARS, type Playback } from "../state/usePlayback";
import type { Track } from "../types";
import { ArtworkThumb } from "./ArtworkThumb";
import { ThemeSwitcher } from "./ThemeSwitcher";

interface WaveformPlayerProps {
  track: Track | null;
  /** The library has tracks to match (Match Beatport falls back to all tracks with no selection). */
  hasTracks: boolean;
  playback: Playback;
  /** Element wavesurfer renders into (owned by App so the playback hook can attach to it). */
  waveformRef: RefObject<HTMLDivElement | null>;
  pendingCount: number;
  canUndo: boolean;
  /** True while a scan, write or undo is running. */
  busy: boolean;
  writing: boolean;
  undoing: boolean;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  onOpenFolder: () => void;
  onMatchBeatport: () => void;
  onWriteTags: () => void;
  onUndo: () => void;
}

export function WaveformPlayer({
  track,
  hasTracks,
  playback,
  waveformRef,
  pendingCount,
  canUndo,
  busy,
  writing,
  undoing,
  theme,
  onThemeChange,
  onOpenFolder,
  onMatchBeatport,
  onWriteTags,
  onUndo,
}: WaveformPlayerProps) {
  const { status, error, playing, position, duration, ready, play, pause, jumpBars } = playback;

  const titleLine = track
    ? `${track.title || track.fileName}`
    : "Select a track to preview it";
  const subtitle = track?.artist || (track && track.title ? track.fileName : "");

  const overlay =
    status === "loading"
      ? "Loading waveform…"
      : status === "error"
        ? (error ?? "Could not load this file.")
        : track === null
          ? "Click a track in the table to load its waveform"
          : null;

  return (
    <header className="flex shrink-0 gap-3 border-b border-line bg-surface p-3">
      <section className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="rounded-md border border-line bg-bg px-3 py-2">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <ArtworkThumb
                path={track?.artworkCachePath ?? null}
                size={56}
                label={track ? `Cover art for ${titleLine}` : ""}
              />
              <div className="min-w-0 truncate">
                <span className="text-sm font-semibold">{titleLine}</span>
                {subtitle && <span className="ml-2 text-xs text-muted">{subtitle}</span>}
              </div>
            </div>
            <div className="shrink-0 text-right font-mono leading-tight">
              <div className="text-sm font-semibold text-accent">
                {track?.bpm ? `${Number.parseFloat(track.bpm).toFixed(1)} BPM` : "-- BPM"}
              </div>
              <div className="text-xs text-muted">{track?.key || "--"}</div>
            </div>
          </div>
          <div className="relative mt-1 h-[72px]">
            <div
              ref={waveformRef}
              role="slider"
              aria-label="Track position"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(position)}
              className={`h-full w-full ${ready ? "cursor-pointer" : "opacity-30"}`}
            />
            {overlay && (
              <div
                role={status === "error" ? "alert" : "status"}
                className={`pointer-events-none absolute inset-0 flex items-center justify-center text-xs ${
                  status === "error" ? "text-red-400" : "text-muted"
                }`}
              >
                {overlay}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" className="btn w-10" onClick={play} disabled={!ready || playing} aria-label="Play">
            <Play aria-hidden className="size-3.5" />
          </button>
          <button type="button" className="btn w-10" onClick={pause} disabled={!ready || !playing} aria-label="Pause">
            <Pause aria-hidden className="size-3.5" />
          </button>
          <div className="ml-1 flex items-center gap-1">
            <button
              type="button"
              className="btn"
              onClick={() => jumpBars(-PHRASE_BARS)}
              disabled={!ready}
              title="Jump back 16 bars ( [ )"
            >
              <ChevronsLeft aria-hidden className="size-3.5" />
              16
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => jumpBars(PHRASE_BARS)}
              disabled={!ready}
              title="Jump forward 16 bars ( ] )"
            >
              16
              <ChevronsRight aria-hidden className="size-3.5" />
            </button>
          </div>
          <span className="ml-2 font-mono text-xs text-muted tabular-nums">
            {formatTime(position)} / {formatTime(duration)}
          </span>
        </div>
      </section>

      <aside className="flex w-[22rem] shrink-0 flex-col justify-between gap-3 rounded-md border border-line bg-bg p-3">
        <div className="flex flex-wrap justify-end gap-1.5">
          <button type="button" className="btn" onClick={onOpenFolder}>
            <FolderOpen aria-hidden className="size-3.5" />
            Folder
          </button>
          <button type="button" className="btn" onClick={onMatchBeatport} disabled={!hasTracks}>
            <Sparkles aria-hidden className="size-3.5" />
            Match Beatport
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onWriteTags}
            disabled={pendingCount === 0 || busy}
          >
            {writing ? "Writing…" : `Write Tags (${pendingCount} pending)`}
          </button>
          <button type="button" className="btn" onClick={onUndo} disabled={!canUndo || busy}>
            <Undo2 aria-hidden className="size-3.5" />
            {undoing ? "Undoing…" : "Undo"}
          </button>
        </div>
        <div className="flex justify-end">
          <ThemeSwitcher theme={theme} onChange={onThemeChange} />
        </div>
      </aside>
    </header>
  );
}
