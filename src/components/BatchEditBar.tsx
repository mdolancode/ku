import { useState, type FormEvent } from "react";
import { validateField } from "../lib/validation";
import type { TrackFields } from "../types";

type BatchField = "genre" | "label" | "bpm" | "key";

const BATCH_FIELDS: readonly { field: BatchField; label: string; width: string }[] = [
  { field: "genre", label: "Genre", width: "w-36" },
  { field: "label", label: "Label", width: "w-36" },
  { field: "bpm", label: "BPM", width: "w-16" },
  { field: "key", label: "Key", width: "w-14" },
];

const EMPTY: Record<BatchField, string> = { genre: "", label: "", bpm: "", key: "" };

interface BatchEditBarProps {
  count: number;
  onApply: (patch: Partial<TrackFields>) => void;
  onClear: () => void;
}

/** Floating bar shown when 2+ rows are selected. Typed values are staged, never written. */
export function BatchEditBar({ count, onApply, onClear }: BatchEditBarProps) {
  const [values, setValues] = useState<Record<BatchField, string>>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const hasValues = Object.values(values).some((value) => value.trim() !== "");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = {
      genre: values.genre.trim(),
      label: values.label.trim(),
      bpm: values.bpm.trim(),
      key: values.key.trim(),
    };
    const problem = validateField("bpm", trimmed.bpm);
    if (problem) {
      setError(problem);
      return;
    }
    onApply(trimmed);
    setValues(EMPTY);
    setError(null);
  };

  return (
    <form
      onSubmit={submit}
      aria-label="Batch edit"
      className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col gap-1 rounded-lg border border-line bg-surface-2 px-3 py-2 shadow-2xl"
    >
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-xs font-semibold">Batch Edit · {count} tracks</span>
        {BATCH_FIELDS.map(({ field, label, width }) => (
          <input
            key={field}
            value={values[field]}
            placeholder={label}
            aria-label={`Batch ${label}`}
            className={`field-input ${width}`}
            onChange={(event) => {
              setValues((prev) => ({ ...prev, [field]: event.target.value }));
              setError(null);
            }}
          />
        ))}
        <button type="submit" className="btn btn-primary" disabled={!hasValues}>
          Apply
        </button>
        <button type="button" className="btn" onClick={onClear}>
          Clear Selection
        </button>
      </div>
      {error && (
        <span role="alert" className="text-xs text-red-400">
          {error}
        </span>
      )}
    </form>
  );
}
