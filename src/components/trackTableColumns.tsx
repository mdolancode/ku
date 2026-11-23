import { createColumnHelper, tableFeatures } from "@tanstack/react-table";
import { createContext, useContext } from "react";
import type { Library } from "../state/useLibrary";
import { FIELD_LABELS, type FieldKey, type TextOverwriteField, type Track } from "../types";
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

/** Header with a checkbox that lets Beatport overwrite existing values in that column. */
function OverwriteHeader({ field }: { field: TextOverwriteField }) {
  const { library } = useTableContext();
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate">{FIELD_LABELS[field]}</span>
      <Checkbox
        label={`Allow Beatport to overwrite existing ${FIELD_LABELS[field]}`}
        title={`Allow Beatport to overwrite existing ${FIELD_LABELS[field]} values`}
        checked={library.overwrite[field]}
        onChange={() => library.toggleOverwrite(field)}
      />
    </span>
  );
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

/** Title header, with the Blank-First "Artwork" overwrite box (cover art has no column of its own). */
function TitleHeader() {
  const { library } = useTableContext();
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate">{FIELD_LABELS.title}</span>
      <span className="ml-auto flex shrink-0 items-center gap-1 font-normal text-muted">
        Art
        <Checkbox
          label="Allow Beatport to overwrite existing cover art"
          title="Allow Beatport to overwrite existing embedded cover art"
          checked={library.overwrite.artwork}
          onChange={() => library.toggleOverwrite("artwork")}
        />
      </span>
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
    header: () => <OverwriteHeader field="genre" />,
    cell: ({ row }) => <FieldCell track={row.original} field="genre" />,
  }),
  helper.accessor("label", {
    header: () => <OverwriteHeader field="label" />,
    cell: ({ row }) => <FieldCell track={row.original} field="label" />,
  }),
  helper.accessor("bpm", {
    header: () => <OverwriteHeader field="bpm" />,
    cell: ({ row }) => <FieldCell track={row.original} field="bpm" mono />,
  }),
  helper.accessor("key", {
    header: () => <OverwriteHeader field="key" />,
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
