import { useCallback, useEffect, useState } from "react";
import { sanitizeTagName } from "../lib/comments";
import { readStorage, STORAGE_KEYS, writeStorage } from "../lib/storage";

export interface TagGroup {
  id: string;
  name: string;
  tags: string[];
}

export type AddResult = "added" | "duplicate" | "invalid";

const DEFAULT_GROUPS: readonly TagGroup[] = [
  { id: "set-time", name: "Set Time", tags: ["Opener", "Warmup", "Peak", "Afterhours"] },
  { id: "energy", name: "Energy", tags: ["1-Low", "2-Groovy", "3-Driving", "4-High", "5-Peak"] },
  {
    id: "vibe",
    name: "Vibe",
    tags: ["Hypnotic", "Melodic", "Percussive", "Deep Bassline", "Dubby", "Vocal"],
  },
];

function cloneDefaults(): TagGroup[] {
  return DEFAULT_GROUPS.map((group) => ({ ...group, tags: [...group.tags] }));
}

function isTagGroup(value: unknown): value is TagGroup {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every((tag) => typeof tag === "string")
  );
}

function loadGroups(): TagGroup[] {
  const raw = readStorage(STORAGE_KEYS.tagGroups);
  if (!raw) return cloneDefaults();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isTagGroup)) return parsed;
  } catch {
    // Fall through to defaults on corrupt storage.
  }
  return cloneDefaults();
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Preset + custom tag chips. Plain names only: no per-tag color coding. */
export function useTagGroups() {
  const [groups, setGroups] = useState<TagGroup[]>(loadGroups);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.tagGroups, JSON.stringify(groups));
  }, [groups]);

  const addTag = useCallback(
    (groupId: string, rawName: string): AddResult => {
      const name = sanitizeTagName(rawName);
      if (!name) return "invalid";
      const group = groups.find((g) => g.id === groupId);
      if (!group) return "invalid";
      if (group.tags.some((tag) => sameName(tag, name))) return "duplicate";
      setGroups((prev) =>
        prev.map((g) => (g.id === groupId ? { ...g, tags: [...g.tags, name] } : g)),
      );
      return "added";
    },
    [groups],
  );

  const addGroup = useCallback(
    (rawName: string): AddResult => {
      const name = sanitizeTagName(rawName);
      if (!name) return "invalid";
      if (groups.some((g) => sameName(g.name, name))) return "duplicate";
      setGroups((prev) => [...prev, { id: `custom-${Date.now()}`, name, tags: [] }]);
      return "added";
    },
    [groups],
  );

  return { groups, addTag, addGroup };
}
