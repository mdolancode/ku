import { convertFileSrc } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import WaveSurfer from "wavesurfer.js";
import { barsToSeconds } from "../lib/format";
import { readCssColor } from "../lib/themes";
import type { Track } from "../types";

const FALLBACK_BPM = 124;
export const PHRASE_BARS = 16;

export type PlaybackStatus = "idle" | "loading" | "ready" | "error";

/** Last path segment of a failed asset URL isn't useful; map failures to something actionable. */
function loadErrorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/decode|EncodingError|unsupported/i.test(text)) return "This file's audio could not be decoded.";
  return "Could not load this file for playback.";
}

/**
 * Drives a wavesurfer.js instance for the active track.
 *
 * Audio is streamed from disk through Tauri's asset protocol
 * (`convertFileSrc`) and played via the webview's media element, so it always
 * goes out the OS default audio device.
 */
export function usePlayback(
  containerRef: RefObject<HTMLDivElement | null>,
  track: Track | null,
  themeKey: string,
) {
  const surferRef = useRef<WaveSurfer | null>(null);
  const [status, setStatus] = useState<PlaybackStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);

  const filePath = track?.filePath ?? null;
  const bpm = Number.parseFloat(track?.bpm ?? "") || FALLBACK_BPM;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;

  // One wavesurfer instance for the life of the player.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const surfer = WaveSurfer.create({
      container,
      height: 72,
      barWidth: 2,
      barGap: 1,
      barRadius: 1,
      cursorWidth: 2,
      normalize: true,
      dragToSeek: true,
      hideScrollbar: true,
      waveColor: readCssColor("--muted"),
      progressColor: readCssColor("--accent"),
      cursorColor: readCssColor("--fg"),
    });
    surferRef.current = surfer;

    const subs = [
      surfer.on("play", () => setPlaying(true)),
      surfer.on("pause", () => setPlaying(false)),
      surfer.on("finish", () => setPlaying(false)),
      surfer.on("timeupdate", (time) => setPosition(time)),
      surfer.on("ready", (length) => {
        // Render the progress cursor at the far left for the newly loaded track.
        surfer.seekTo(0);
        setPosition(0);
        setDuration(length);
        setStatus("ready");
      }),
      surfer.on("error", (failure) => {
        setStatus("error");
        setError(loadErrorMessage(failure));
        setPlaying(false);
      }),
    ];
    return () => {
      subs.forEach((unsubscribe) => unsubscribe());
      surfer.destroy();
      surferRef.current = null;
    };
  }, [containerRef]);

  // Re-color the waveform when the theme changes.
  useEffect(() => {
    surferRef.current?.setOptions({
      waveColor: readCssColor("--muted"),
      progressColor: readCssColor("--accent"),
      cursorColor: readCssColor("--fg"),
    });
  }, [themeKey]);

  // Load whichever track is active.
  useEffect(() => {
    const surfer = surferRef.current;
    if (!surfer) return;
    // Reset the previous track's playhead before loading, so the cursor can't stay stuck at 100%.
    surfer.stop();
    surfer.seekTo(0);
    setPlaying(false);
    setPosition(0);
    if (filePath === null) {
      surfer.empty();
      setDuration(0);
      setStatus("idle");
      setError(null);
      return;
    }
    setStatus("loading");
    setError(null);
    surfer.load(convertFileSrc(filePath)).catch((failure: unknown) => {
      // A newer load() superseding this one rejects with AbortError; that's not a failure.
      if (failure instanceof DOMException && failure.name === "AbortError") return;
      setStatus("error");
      setError(loadErrorMessage(failure));
    });
  }, [filePath]);

  const play = useCallback(() => {
    void surferRef.current?.play().catch(() => setError("Playback was blocked or failed."));
  }, []);

  const pause = useCallback(() => surferRef.current?.pause(), []);

  const toggle = useCallback(() => {
    const surfer = surferRef.current;
    if (!surfer) return;
    if (surfer.isPlaying()) surfer.pause();
    else play();
  }, [play]);

  const jumpBars = useCallback((bars: number) => {
    const surfer = surferRef.current;
    if (!surfer) return;
    const length = surfer.getDuration();
    if (length <= 0) return;
    const target = surfer.getCurrentTime() + barsToSeconds(bars, bpmRef.current);
    surfer.setTime(Math.min(length, Math.max(0, target)));
  }, []);

  return {
    status,
    error,
    playing,
    position,
    duration,
    ready: status === "ready",
    play,
    pause,
    toggle,
    jumpBars,
  };
}

export type Playback = ReturnType<typeof usePlayback>;
