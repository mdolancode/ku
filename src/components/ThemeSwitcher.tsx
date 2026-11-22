import { Check } from "lucide-react";
import { THEMES, type ThemeId } from "../lib/themes";

interface ThemeSwitcherProps {
  theme: ThemeId;
  onChange: (theme: ThemeId) => void;
}

/** Compact 5-swatch switcher. Each swatch paints itself from its theme's own CSS variables. */
export function ThemeSwitcher({ theme, onChange }: ThemeSwitcherProps) {
  return (
    <div role="radiogroup" aria-label="Color theme" className="flex items-center gap-1.5">
      {THEMES.map(({ id, label }) => {
        const active = id === theme;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            data-theme-id={id}
            onClick={() => onChange(id)}
            className={`theme-swatch relative size-5 overflow-hidden rounded-full border-2 transition-transform hover:scale-110 ${
              active ? "border-fg" : "border-line"
            }`}
            // Left half: theme background, right half: accent.
            style={{ background: "linear-gradient(135deg, var(--bg) 50%, var(--accent) 50%)" }}
          >
            {active && (
              <Check
                aria-hidden
                strokeWidth={3}
                className="absolute inset-0 m-auto size-2.5 text-fg mix-blend-difference"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
