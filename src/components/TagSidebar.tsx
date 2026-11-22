import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { hasTag } from "../lib/comments";
import type { AddResult, TagGroup } from "../state/useTagGroups";
import type { Track } from "../types";

interface TagSidebarProps {
  groups: readonly TagGroup[];
  /** Tracks chips apply to: the multi-selection, or the active track. */
  targets: readonly Track[];
  onApplyTag: (tag: string) => void;
  onAddTag: (groupId: string, name: string) => AddResult;
  onAddGroup: (name: string) => AddResult;
}

type Coverage = "none" | "some" | "all";

function coverage(targets: readonly Track[], tag: string): Coverage {
  if (targets.length === 0) return "none";
  const count = targets.filter((t) => hasTag(t.comments, tag)).length;
  if (count === 0) return "none";
  return count === targets.length ? "all" : "some";
}

const ADD_MESSAGES: Record<Exclude<AddResult, "added">, string> = {
  duplicate: "Already exists",
  invalid: "Enter a name",
};

interface InlineAddProps {
  label: string;
  placeholder: string;
  onSubmit: (name: string) => AddResult;
}

/** A `+ Label` button that expands into an inline input (Enter adds, Esc cancels). */
function InlineAdd({ label, placeholder, onSubmit }: InlineAddProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setValue("");
    setMessage(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = onSubmit(value);
    if (result === "added") close();
    else setMessage(ADD_MESSAGES[result]);
  };

  if (!open) {
    return (
      <button type="button" className="chip border-dashed text-muted" onClick={() => setOpen(true)}>
        <Plus aria-hidden className="size-3" />
        {label}
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-1">
      <div className="flex gap-1">
        <input
          autoFocus
          value={value}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={32}
          className="field-input flex-1"
          onChange={(event) => {
            setValue(event.target.value);
            setMessage(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        />
        <button type="submit" className="btn btn-primary">
          Add
        </button>
      </div>
      {message && (
        <span role="alert" className="text-xs text-red-400">
          {message}
        </span>
      )}
    </form>
  );
}

export function TagSidebar({ groups, targets, onApplyTag, onAddTag, onAddGroup }: TagSidebarProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  const toggleGroup = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const targetLabel =
    targets.length === 0
      ? "Select a track to tag"
      : targets.length === 1
        ? "Applies to 1 track"
        : `Applies to ${targets.length} tracks`;

  return (
    <aside className="flex w-64 shrink-0 flex-col border-l border-line bg-surface">
      <div className="border-b border-line px-3 py-2.5">
        <h2 className="text-sm font-semibold">Vibe &amp; Energy Tags</h2>
        <p className="mt-0.5 text-xs text-muted">{targetLabel}</p>
      </div>

      <div className="flex-1 overflow-y-auto">
        {groups.map((group) => {
          const isCollapsed = collapsed.has(group.id);
          const Chevron = isCollapsed ? ChevronRight : ChevronDown;
          return (
            <section key={group.id} className="border-b border-line px-3 py-2.5">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={!isCollapsed}
                className="flex w-full items-center gap-1.5 text-left text-sm font-semibold"
              >
                <Chevron aria-hidden className="size-3.5 text-muted" />
                {group.name}
                <span className="ml-auto text-xs font-normal text-muted">{group.tags.length}</span>
              </button>

              {!isCollapsed && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {group.tags.map((tag) => {
                    const state = coverage(targets, tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className="chip"
                        aria-pressed={state === "all"}
                        data-partial={state === "some"}
                        disabled={targets.length === 0}
                        onClick={() => onApplyTag(tag)}
                      >
                        {tag}
                      </button>
                    );
                  })}
                  <InlineAdd
                    label="Add Tag"
                    placeholder={`New ${group.name} tag`}
                    onSubmit={(name) => onAddTag(group.id, name)}
                  />
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="border-t border-line px-3 py-2.5">
        <InlineAdd label="Add Category" placeholder="New category name" onSubmit={onAddGroup} />
      </div>
    </aside>
  );
}
