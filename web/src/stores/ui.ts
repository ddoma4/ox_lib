import { create } from "zustand";
import type { Events, Layout } from "../nui/schema";

/** Used for anything that a language file does not have. */
const SETTINGS = {
  title: "Settings", appearance: "Appearance", notifications: "Notifications", layout: "Layout", keybinds: "Keybinds", commands: "Commands", locale: "Language",
  theme_color: "Theme colour", radius: "Corner radius", speed: "Animation speed", off: "Off", reset: "Reset", save: "Save",
  notification_audio: "Notification audio", notification_position: "Notification position",
  layout_description: "Move notifications, progress bars and the text UI to where you want them.", layout_edit: "Edit layout", layout_hint: "Drag each element to where you want it.",
  progress: "Progress", text_ui: "Text UI", search: "Search", empty: "Nothing found", press_key: "Press a key", no_key: "None", key_shared: "Another action uses this key",
  key_invalid: "That key cannot be used. Try a letter, number or function key.", key_reset: "Restore the default key", restricted: "Restricted",
};
const POSITIONS: Record<string, string> = {
  "top-left": "Top-left", top: "Top", "top-right": "Top-right", "center-left": "Center-left", "center-right": "Center-right",
  "bottom-left": "Bottom-left", bottom: "Bottom", "bottom-right": "Bottom-right",
};
const LOCALE = { cancel: "Cancel", close: "Close", confirm: "Confirm", more: "More...", settings: SETTINGS, position: POSITIONS };

interface UiStore {
  locale: typeof LOCALE;
  layout: Layout;
  /** Values mirrored from state bags with lib.syncState. */
  state: Record<string, unknown>;
  setLocale: (l: Events["setLocale"]) => void;
  setLayout: (layout: Layout) => void;
  setState: (key: string, value: unknown) => void;
}

export const useUi = create<UiStore>((set) => ({
  locale: LOCALE,
  layout: {},
  state: {},
  setLocale: ({ ui }) => set({ locale: { cancel: ui?.cancel ?? LOCALE.cancel, close: ui?.close ?? LOCALE.close, confirm: ui?.confirm ?? LOCALE.confirm, more: ui?.more ?? LOCALE.more, settings: { ...SETTINGS, ...ui?.settings }, position: { ...POSITIONS, ...ui?.position } } }),
  setLayout: (layout) => set({ layout }),
  setState: (key, value) => set((s) => ({ state: { ...s.state, [key]: value } })),
}));

const TOKEN = /\{\{\s*([\w-]+(?:\.[\w-]+)*)\s*\}\}/g;

export function fillTokens(text: string, state: Record<string, unknown>): string {
  if (!text.includes("{{")) return text;
  return text.replace(TOKEN, (_, path: string) => {
    const value = path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), state);
    return value === undefined || value === null || typeof value === "object" ? "" : String(value);
  });
}

/** Text with `{{key.field}}` replaced by synced state. Re-renders only when the result changes. */
export const useLive = (text = "") => useUi((s) => fillTokens(text, s.state));

export function useLiveNumber(value: number | string | undefined): number | undefined {
  const text = useLive(value === undefined ? "" : String(value));
  if (value === undefined) return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}
