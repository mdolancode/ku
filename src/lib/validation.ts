import { BPM_PATTERN, type FieldKey } from "../types";

/** Returns a user-facing error message, or `null` when the value is acceptable. */
export function validateField(field: FieldKey, value: string): string | null {
  if (field === "bpm" && value !== "" && !BPM_PATTERN.test(value)) {
    return "BPM must be a number like 124 or 128.5";
  }
  return null;
}
