import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { validateField } from "../lib/validation";
import type { FieldKey } from "../types";

interface EditableCellProps {
  field: FieldKey;
  value: string;
  editing: boolean;
  dirty: boolean;
  mono?: boolean;
  /** Returns nothing; the parent decides how to stage the new value. */
  onCommit: (value: string) => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
}

/** Double-click to edit. Enter/blur commits, Escape cancels. Edits are staged, not written. */
export function EditableCell({
  field,
  value,
  editing,
  dirty,
  mono = false,
  onCommit,
  onStartEdit,
  onStopEdit,
}: EditableCellProps) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const finished = useRef(false);

  useEffect(() => {
    if (editing) {
      finished.current = false;
      setDraft(value);
      setError(null);
    }
    // Re-seed only when editing begins, not on every value change while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const finish = () => {
    finished.current = true;
    onStopEdit();
  };

  const commit = (): boolean => {
    const next = draft.trim();
    const problem = validateField(field, next);
    if (problem) {
      setError(problem);
      return false;
    }
    if (next !== value) onCommit(next);
    finish();
    return true;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      finish();
    }
  };

  if (editing) {
    return (
      <div className="relative w-full">
        <input
          autoFocus
          value={draft}
          aria-label={`Edit ${field}`}
          aria-invalid={error !== null}
          className={`field-input h-6 w-full ${mono ? "font-mono" : ""}`}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => {
            if (finished.current) return;
            // Invalid values revert on blur rather than trapping focus.
            if (!commit()) finish();
          }}
        />
        {error && (
          <span
            role="alert"
            className="absolute top-full left-0 z-30 mt-0.5 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-red-400 shadow-lg"
          >
            {error}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex h-full w-full items-center gap-1 truncate ${mono ? "font-mono" : ""}`}
      title={value || undefined}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onStartEdit();
      }}
    >
      {dirty && (
        <span
          aria-label="Edited, pending write"
          className="size-1.5 shrink-0 rounded-full bg-accent"
        />
      )}
      <span className="truncate">{value}</span>
    </div>
  );
}
