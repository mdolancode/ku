const MAX_TAG_LENGTH = 32;

export function formatTag(tag: string): string {
  return `[${tag}]`;
}

export function hasTag(comments: string, tag: string): boolean {
  return comments.includes(formatTag(tag));
}

/** Append-only: preserves existing notes and never duplicates a tag. */
export function appendTag(comments: string, tag: string): string {
  if (hasTag(comments, tag)) return comments;
  const trimmed = comments.trim();
  return trimmed ? `${trimmed} ${formatTag(tag)}` : formatTag(tag);
}

/** Strips brackets/control characters so a custom tag can't break the `[Tag]` format. */
export function sanitizeTagName(raw: string): string {
  return raw
    .replace(/[[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TAG_LENGTH);
}
