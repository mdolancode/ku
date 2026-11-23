import { useTable } from "@tanstack/react-table";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import type { Library } from "../state/useLibrary";
import type { Track } from "../types";
import { BatchEditBar } from "./BatchEditBar";
import {
  columns,
  features,
  TableContext,
  type EditingCell,
  type TableContextValue,
} from "./trackTableColumns";

const ROW_HEIGHT = 32;
const OVERSCAN = 8;
const GRID_COLUMNS =
  "2.25rem minmax(11rem,2.2fr) minmax(8rem,1.4fr) minmax(8rem,1.2fr) minmax(8rem,1.2fr) 4.5rem 3.75rem minmax(10rem,2fr) 5.5rem";

interface TrackTableProps {
  library: Library;
  tracks: readonly Track[];
  /** A folder scan is in progress. */
  loading: boolean;
  /** A library folder has been chosen (so an empty table means "no audio found"). */
  hasFolder: boolean;
}

function emptyMessage(loading: boolean, hasFolder: boolean): string {
  if (loading) return "Scanning your library…";
  if (!hasFolder) return "Choose a library folder to see your tracks.";
  return "No MP3, AIFF, FLAC, WAV or M4A files found in this folder.";
}

/**
 * Windowed table: only rows in (and near) the viewport are mounted, using
 * fixed-height rows, so libraries with thousands of tracks stay fast.
 */
export function TrackTable({ library, tracks, loading, hasFolder }: TrackTableProps) {
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ height: 600, scrollTop: 0 });

  const data = useMemo(() => [...tracks], [tracks]);
  const table = useTable({
    features,
    columns,
    data,
    getRowId: (row) => row.id,
  });

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setViewport((prev) => ({ ...prev, height: entry.contentRect.height }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const rows = table.getRowModel().rows;
  const first = Math.max(0, Math.floor(viewport.scrollTop / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(
    rows.length,
    Math.ceil((viewport.scrollTop + viewport.height) / ROW_HEIGHT) + OVERSCAN,
  );
  const visibleRows = rows.slice(first, last);

  const contextValue = useMemo<TableContextValue>(
    () => ({ library, editing, setEditing }),
    [library, editing],
  );

  const { selectRow } = library;
  const onRowClick = useCallback(
    (event: MouseEvent, id: string) => {
      selectRow(id, { shift: event.shiftKey, toggle: event.metaKey || event.ctrlKey });
    },
    [selectRow],
  );

  const selectedCount = library.selectedIds.size;

  return (
    <TableContext.Provider value={contextValue}>
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          role="table"
          aria-label="Tracks"
          aria-rowcount={rows.length}
          className="min-h-0 flex-1 overflow-auto"
          onScroll={(event) => {
            const { scrollTop } = event.currentTarget;
            setViewport((prev) => (prev.scrollTop === scrollTop ? prev : { ...prev, scrollTop }));
          }}
        >
          <div className="min-w-[60rem]">
            {table.getHeaderGroups().map((group) => (
              <div
                key={group.id}
                role="row"
                className="sticky top-0 z-10 grid items-center gap-x-2 border-b border-l-2 border-b-line border-l-transparent bg-surface px-2 text-xs font-semibold"
                style={{ gridTemplateColumns: GRID_COLUMNS, height: ROW_HEIGHT }}
              >
                {group.headers.map((header) => (
                  <div key={header.id} role="columnheader" className="min-w-0">
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </div>
                ))}
              </div>
            ))}

            {rows.length === 0 && (
              <div role="status" className="px-4 py-16 text-center text-sm text-muted">
                {emptyMessage(loading, hasFolder)}
              </div>
            )}

            <div
              role="rowgroup"
              style={{ paddingTop: first * ROW_HEIGHT, paddingBottom: (rows.length - last) * ROW_HEIGHT }}
            >
              {visibleRows.map((row, offset) => {
                const track = row.original;
                const index = first + offset;
                const selected = library.selectedIds.has(track.id);
                const active = library.activeId === track.id;
                const background = selected
                  ? "bg-row-selected"
                  : index % 2 === 1
                    ? "bg-row-alt hover:bg-row-hover"
                    : "bg-bg hover:bg-row-hover";
                const edge = active
                  ? "border-l-accent"
                  : track.isNew
                    ? "border-l-accent/50"
                    : "border-l-transparent";
                return (
                  <div
                    key={row.id}
                    role="row"
                    aria-selected={selected}
                    aria-rowindex={index + 1}
                    onClick={(event) => onRowClick(event, track.id)}
                    className={`grid cursor-default items-center gap-x-2 border-l-2 px-2 text-xs ${background} ${edge}`}
                    style={{ gridTemplateColumns: GRID_COLUMNS, height: ROW_HEIGHT }}
                  >
                    {row.getAllCells().map((cell) => (
                      <div key={cell.id} role="cell" className="flex h-full min-w-0 items-center">
                        <table.FlexRender cell={cell} />
                        {cell.column.id === "title" && track.isNew && (
                          <span className="pointer-events-none ml-1.5 shrink-0 rounded bg-accent px-1 text-[10px] leading-4 font-bold text-accent-fg">
                            NEW
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {selectedCount >= 2 && (
          <BatchEditBar
            count={selectedCount}
            onApply={library.applyBatch}
            onClear={library.clearSelection}
          />
        )}
      </div>
    </TableContext.Provider>
  );
}
