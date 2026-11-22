import { useCallback, useState } from "react";
import { readStorage, STORAGE_KEYS, writeStorage } from "./storage";

/** Exactly five themes. Colors live in src/styles/themes.css. */
export const THEMES = [
  { id: "club-dark", label: "Club Dark" },
  { id: "daylight-studio", label: "Daylight Studio" },
  { id: "midnight-ultraviolet", label: "Midnight Ultraviolet" },
  { id: "afterhours-sunset", label: "Afterhours Sunset" },
  { id: "pioneer-amber", label: "Pioneer Amber" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "club-dark";

function isThemeId(value: string | null): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

export function getStoredTheme(): ThemeId {
  const stored = readStorage(STORAGE_KEYS.theme);
  return isThemeId(stored) ? stored : DEFAULT_THEME;
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme;
}

export function useTheme(): [ThemeId, (theme: ThemeId) => void] {
  const [theme, setThemeState] = useState<ThemeId>(getStoredTheme);

  const setTheme = useCallback((next: ThemeId) => {
    applyTheme(next);
    writeStorage(STORAGE_KEYS.theme, next);
    setThemeState(next);
  }, []);

  return [theme, setTheme];
}
