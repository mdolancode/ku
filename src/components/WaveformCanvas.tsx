import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";

interface WaveformCanvasProps {
  /** Normalized peaks (0..1). */
  peaks: readonly number[];
  /** Playback progress, 0..1. */
  progress: number;
  /** Fractions (0..1) of the track where a 16-bar phrase starts. */
  phraseMarks: readonly number[];
  /** Re-draws when the theme changes (colors are read from CSS variables). */
  themeKey: string;
  onSeek: (fraction: number) => void;
  disabled?: boolean;
}

const BAR_WIDTH = 2;
const BAR_GAP = 1;

export function WaveformCanvas({
  peaks,
  progress,
  phraseMarks,
  themeKey,
  onSeek,
  disabled = false,
}: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || size.width === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    const styles = getComputedStyle(canvas);
    const accent = styles.getPropertyValue("--accent").trim() || "#00d8ff";
    const foreground = styles.getPropertyValue("--fg").trim() || "#f1f5f9";

    const middle = size.height / 2;
    const columns = Math.max(1, Math.floor(size.width / (BAR_WIDTH + BAR_GAP)));

    // Phrase (16-bar) grid lines sit behind the bars.
    ctx.fillStyle = foreground;
    ctx.globalAlpha = 0.14;
    for (const mark of phraseMarks) {
      ctx.fillRect(Math.round(mark * size.width), 0, 1, size.height);
    }

    const playedX = progress * size.width;
    for (let i = 0; i < columns; i += 1) {
      const from = Math.floor((i / columns) * peaks.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / columns) * peaks.length));
      let peak = 0;
      for (let p = from; p < to; p += 1) peak = Math.max(peak, peaks[p] ?? 0);

      const x = i * (BAR_WIDTH + BAR_GAP);
      const half = Math.max(1, peak * (size.height / 2 - 2));
      const played = x <= playedX;
      ctx.fillStyle = played ? accent : foreground;
      ctx.globalAlpha = played ? 0.95 : 0.34;
      ctx.fillRect(x, middle - half, BAR_WIDTH, half * 2);
    }

    // Playhead.
    ctx.globalAlpha = 1;
    ctx.fillStyle = foreground;
    ctx.fillRect(Math.min(size.width - 1.5, Math.max(0, playedX - 0.75)), 0, 1.5, size.height);
  }, [peaks, progress, phraseMarks, size, themeKey]);

  const seekFromPointer = useCallback(
    (event: PointerEvent<HTMLCanvasElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width === 0) return;
      onSeek(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
    },
    [onSeek],
  );

  return (
    <canvas
      ref={canvasRef}
      role="slider"
      aria-label="Track position"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      className={`block h-[72px] w-full touch-none ${disabled ? "opacity-40" : "cursor-pointer"}`}
      onPointerDown={(event) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        seekFromPointer(event);
      }}
      onPointerMove={(event) => {
        // Drag-to-scrub while the primary button is held (pointer is captured).
        if (!disabled && event.buttons === 1) seekFromPointer(event);
      }}
    />
  );
}
