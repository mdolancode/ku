import { useCallback, useEffect, useState } from "react";
import { barsToSeconds } from "../lib/format";
import type { Track } from "../types";

const FALLBACK_BPM = 124;

/**
 * Transport for the loaded track. Milestone 1 has no decoded audio, so this
 * advances a clock in real time; the waveform/scrub UI is the real thing and
 * will drive an <audio> element (OS default output) once files are wired in.
 */
export function usePlayback(track: Track | null) {
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);

  const trackId = track?.id ?? null;
  const duration = track?.duration ?? 0;
  const bpm = Number.parseFloat(track?.bpm ?? "") || FALLBACK_BPM;

  useEffect(() => {
    setPosition(0);
  }, [trackId]);

  useEffect(() => {
    if (!playing || duration <= 0) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      setPosition((prev) => Math.min(duration, prev + delta));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  useEffect(() => {
    if (playing && duration > 0 && position >= duration) setPlaying(false);
  }, [playing, position, duration]);

  const play = useCallback(() => {
    if (duration <= 0) return;
    setPosition((prev) => (prev >= duration - 0.05 ? 0 : prev));
    setPlaying(true);
  }, [duration]);

  const pause = useCallback(() => setPlaying(false), []);

  const toggle = useCallback(() => {
    if (playing) pause();
    else play();
  }, [playing, play, pause]);

  const seek = useCallback(
    (seconds: number) => setPosition(Math.min(duration, Math.max(0, seconds))),
    [duration],
  );

  const jumpBars = useCallback(
    (bars: number) => {
      const delta = barsToSeconds(bars, bpm);
      setPosition((prev) => Math.min(duration, Math.max(0, prev + delta)));
    },
    [bpm, duration],
  );

  return { playing, position, duration, bpm, play, pause, toggle, seek, jumpBars };
}
