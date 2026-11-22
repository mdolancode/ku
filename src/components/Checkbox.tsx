interface CheckboxProps {
  checked: boolean;
  onChange: () => void;
  /** Accessible name; there is no visible text label. */
  label: string;
  indeterminate?: boolean;
  disabled?: boolean;
  title?: string;
}

export function Checkbox({ checked, onChange, label, indeterminate, disabled, title }: CheckboxProps) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={title ?? label}
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = Boolean(indeterminate) && !checked;
      }}
      onChange={onChange}
      // Clicking a checkbox must not also select/load the row underneath it.
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      className="size-3.5 shrink-0 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}
