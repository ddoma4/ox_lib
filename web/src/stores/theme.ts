import { create } from "zustand";
import { contrastText, resolveColor } from "../utils/color";
import type { Theme } from "../nui/schema";

export const DEFAULT_THEME: Theme = { mode: "dark", accent: undefined, radius: 8, blur: 0, speed: 1 };
export const DEFAULT_ACCENT = "#0485f7";

interface ThemeStore {
  theme: Theme;
  /** From the ox:primaryColor convar; used until the player picks a colour. */
  serverAccent: string;
  setTheme: (theme: Theme) => void;
  setServerAccent: (color?: string) => void;
}

export const useTheme = create<ThemeStore>((set) => ({
  theme: DEFAULT_THEME,
  serverAccent: DEFAULT_ACCENT,
  setTheme: (theme) => set({ theme }),
  setServerAccent: (color) => {
    // `blue` is the convar's default, which here means HeroUI's own accent.
    const hex = !color || color === "blue" ? DEFAULT_ACCENT : resolveColor(color);
    if (hex && /^#[0-9a-f]{6}$/i.test(hex)) set({ serverAccent: hex });
  },
}));

/** Writes the theme to CSS variables, so that changes show without a reload. */
function apply({ theme, serverAccent }: ThemeStore) {
  const root = document.documentElement;
  const accent = theme.accent ?? serverAccent;
  root.classList.toggle("dark", theme.mode === "dark");
  root.classList.toggle("light", theme.mode === "light");
  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-foreground", contrastText(accent));
  root.style.setProperty("--radius", `${theme.radius / 16}rem`);
  root.style.setProperty("--ox-blur", `${theme.blur}px`);
  root.style.setProperty("--ox-opacity", theme.blur > 0 ? "72%" : "100%");
  root.style.setProperty("--ox-duration", `${duration(theme.speed)}ms`);
  root.style.setProperty("--default-transition-duration", `${theme.speed > 0 ? 150 / theme.speed : 0}ms`);
  root.toggleAttribute("data-reduce-motion", theme.speed === 0);
  if (theme.speed === 0) root.setAttribute("data-reduce-motion", "true");
}

const duration = (speed: number) => (speed > 0 ? Math.round(180 / speed) : 0);
/** Length of enter and leave animations in ms. */
export const animationMs = () => duration(useTheme.getState().theme.speed);

useTheme.subscribe(apply);
apply(useTheme.getState());
