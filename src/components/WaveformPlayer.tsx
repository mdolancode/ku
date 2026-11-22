import { ChevronsLeft, ChevronsRight, FolderOpen, Pause, Play, Sparkles, Undo2 } from "lucide-react";
import { useMemo } from "react";
import { barsToSeconds, formatTime } from "../lib/format";
import { generatePeaks } from "../lib/waveform";
import type { ThemeId } from "../lib/themes";
import type { usePlayback } from "../state/usePlayback";
import type { Track } from "../types";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { WaveformCanvas } from "./WaveformCanvas";

const PEAK_COUNT = 900;
const PHRASE_BARS = 16;

interface WaveformPlayerProps {
  track: Track | null;
  playback: ReturnType<typeof usePlayback>;
  pendingCount: number;
  canUndo: boolean;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  onOpenFolder: () => void;
  onMatchBeatport: () => void;
  onWriteTags: () => void;
  onUndo: () => void;
}

export function WaveformPlayer({
  track,
  playback,
  pendingCount,
  canUndo,
  theme,
  onThemeChange,
  onOpenFolder,
  onMatchBeatport,
  onWriteTags,
  onUndo,
}: WaveformPlayerProps) {
  const { playing, position, duration, bpm, play, pause, seek, jumpBars } = playback;

  const trackId = track?.id ?? "empty";
  const peaks = useMemo(() => generatePeaks(trackId, PEAK_COUNT), [trackId]);

  const phraseMarks = useMemo(() => {
    if (duration <= 0) return [];
    const phrase = barsToSeconds(PHRASE_BARS, bpm);
    const marks: number[] = [];
    for (let t = phrase; t < duration; t += phrase) marks.push(t / duration);
    return marks;
  }, [bpm, duration]);

  const progress = duration > 0 ? position / duration : 0;
  const hasTrack = track !== null;
  const titleLine = track
    ? `${track.title || track.fileName}${track.mix ? ` [${track.mix}]` : ""}`
    : "No track loaded";

  return (
    <header className="flex shrink-0 gap-3 border-b border-line bg-surface p-3">
      <section className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="rounded-md border border-line bg-bg px-3 py-2">
          <div className="flex items-baseline justify-between gap-4">
            <div className="min-w-0 truncate">
              <span className="text-sm font-semibold">{titleLine}</span>
              {track?.artist && <span className="ml-2 text-xs text-muted">{track.artist}</span>}
            </div>
            <div className="shrink-0 text-right font-mono leading-tight">
              <div className="text-sm font-semibold text-accent">
                {track?.bpm ? `${Number.parseFloat(track.bpm).toFixed(1)} BPM` : "-- BPM"}
              </div>
              <div className="text-xs text-muted">{track?.key || "--"}</div>
            </div>
          </div>
          <div className="mt-1">
            <WaveformCanvas
              peaks={peaks}
              progress={progress}
              phraseMarks={phraseMarks}
              themeKey={theme}
              disabled={!hasTrack}
              onSeek={(fraction) => seek(fraction * duration)}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" className="btn w-10" onClick={play} disabled={!hasTrack || playing} aria-label="Play">
            <Play aria-hidden className="size-3.5" />
          </button>
          <button type="button" className="btn w-10" onClick={pause} disabled={!hasTrack || !playing} aria-label="Pause">
            <Pause aria-hidden className="size-3.5" />
          </button>
          <div className="ml-1 flex items-center gap-1">
            <button
              type="button"
              className="btn"
              onClick={() => jumpBars(-PHRASE_BARS)}
              disabled={!hasTrack}
              title="Jump back 16 bars ( [ )"
            >
              <ChevronsLeft aria-hidden className="size-3.5" />
              16
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => jumpBars(PHRASE_BARS)}
              disabled={!hasTrack}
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
          <button type="button" className="btn" onClick={onMatchBeatport} disabled={!hasTrack}>
            <Sparkles aria-hidden className="size-3.5" />
            Match Beatport
          </button>
          <button type="button" className="btn btn-primary" onClick={onWriteTags} disabled={pendingCount === 0}>
            Write Tags ({pendingCount} pending)
          </button>
          <button type="button" className="btn" onClick={onUndo} disabled={!canUndo}>
            <Undo2 aria-hidden className="size-3.5" />
            Undo
          </button>
        </div>
        <div className="flex justify-end">
          <ThemeSwitcher theme={theme} onChange={onThemeChange} />
        </div>
      </aside>
    </header>
  );
}
