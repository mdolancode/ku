import { createColumnHelper, tableFeatures } from "@tanstack/react-table";
import { createContext, useContext } from "react";
import type { Library } from "../state/useLibrary";
import { FIELD_LABELS, type FieldKey, type Track } from "../types";
import { ArtworkThumb } from "./ArtworkThumb";
import { Checkbox } from "./Checkbox";
import { EditableCell } from "./EditableCell";

export interface EditingCell {
  id: string;
  field: FieldKey;
}

/**
 * Column definitions live at module scope (stable identity for the table), so
 * cells and headers read live workspace state through this context instead of
 * closing over component state.
 */
export interface TableContextValue {
  library: Library;
  editing: EditingCell | null;
  setEditing: (cell: EditingCell | null) => void;
}

export const TableContext = createContext<TableContextValue | null>(null);

function useTableContext(): TableContextValue {
  const value = useContext(TableContext);
  if (!value) throw new Error("Track table cells must render inside <TrackTable>");
  return value;
}

export const features = tableFeatures({});
const helper = createColumnHelper<typeof features, Track>();

function SelectAllHeader() {
  const { library } = useTableContext();
  const total = library.orderedTracks.length;
  const selected = library.selectedIds.size;
  return (
    <Checkbox
      label="Select all tracks"
      checked={total > 0 && selected === total}
      indeterminate={selected > 0 && selected < total}
      onChange={library.toggleAll}
    />
  );
}

function RowCheckbox({ track }: { track: Track }) {
  const { library } = useTableContext();
  return (
    <Checkbox
      label={`Select ${track.title}`}
      checked={library.selectedIds.has(track.id)}
      onChange={() => library.toggleSelected(track.id)}
    />
  );
}

function FieldHeader({ field }: { field: FieldKey }) {
  return <span className="truncate">{FIELD_LABELS[field]}</span>;
}

/** Title cell: a 28px cover (or vinyl placeholder for missing art) beside the editable title. */
function TitleCell({ track }: { track: Track }) {
  const staged = track.stagedArtwork?.url ?? null;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <span
        title={
          staged
            ? "Beatport cover staged. Click Write Tags to embed it."
            : track.hasArtwork
              ? undefined
              : "No embedded cover art"
        }
        className={staged ? "rounded-[4px] ring-1 ring-accent" : undefined}
      >
        <ArtworkThumb path={track.artworkCachePath} url={staged} size={28} />
      </span>
      <FieldCell track={track} field="title" />
    </div>
  );
}

/** Cover thumbnail width (px) + the gap between it and the title text in `TitleCell`. */
const TITLE_TEXT_INSET_PX = 28 + 8;

/** Title header, inset so the label lines up with the title text (not the cover) in the rows below. */
function TitleHeader() {
  return (
    <span className="block truncate" style={{ paddingLeft: TITLE_TEXT_INSET_PX }}>
      {FIELD_LABELS.title}
    </span>
  );
}

function FieldCell({ track, field, mono }: { track: Track; field: FieldKey; mono?: boolean }) {
  const { library, editing, setEditing } = useTableContext();
  return (
    <EditableCell
      field={field}
      value={track[field]}
      mono={mono}
      dirty={library.isFieldDirty(track.id, field)}
      editing={editing?.id === track.id && editing.field === field}
      onStartEdit={() => setEditing({ id: track.id, field })}
      onStopEdit={() => setEditing(null)}
      onCommit={(value) => library.setField(track.id, field, value)}
    />
  );
}

function OverrideCell({ track }: { track: Track }) {
  const { library } = useTableContext();
  return (
    <div className="flex w-full justify-center">
      <Checkbox
        label={`Override Comments for ${track.title}`}
        title="Chips replace Comments instead of appending"
        checked={track.overrideComments}
        onChange={() => library.setOverrideComments(track.id)}
      />
    </div>
  );
}

export const columns = helper.columns([
  helper.display({
    id: "select",
    header: () => <SelectAllHeader />,
    cell: ({ row }) => <RowCheckbox track={row.original} />,
  }),
  helper.accessor("title", {
    header: () => <TitleHeader />,
    cell: ({ row }) => <TitleCell track={row.original} />,
  }),
  helper.accessor("artist", {
    header: () => <FieldHeader field="artist" />,
    cell: ({ row }) => <FieldCell track={row.original} field="artist" />,
  }),
  helper.accessor("genre", {
    header: () => <FieldHeader field="genre" />,
    cell: ({ row }) => <FieldCell track={row.original} field="genre" />,
  }),
  helper.accessor("label", {
    header: () => <FieldHeader field="label" />,
    cell: ({ row }) => <FieldCell track={row.original} field="label" />,
  }),
  helper.accessor("bpm", {
    header: () => <FieldHeader field="bpm" />,
    cell: ({ row }) => <FieldCell track={row.original} field="bpm" mono />,
  }),
  helper.accessor("key", {
    header: () => <FieldHeader field="key" />,
    cell: ({ row }) => <FieldCell track={row.original} field="key" mono />,
  }),
  helper.accessor("comments", {
    header: () => <FieldHeader field="comments" />,
    cell: ({ row }) => <FieldCell track={row.original} field="comments" />,
  }),
  helper.display({
    id: "overrideComments",
    header: () => <span className="truncate">Override</span>,
    cell: ({ row }) => <OverrideCell track={row.original} />,
  }),
]);
