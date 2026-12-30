import { create } from "zustand";
import type { Events, Layout } from "../nui/schema";

const LOCALE = { cancel: "Cancel", close: "Close", confirm: "Confirm", more: "More..." };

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
  setLocale: ({ ui }) => set({ locale: { cancel: ui?.cancel ?? LOCALE.cancel, close: ui?.close ?? LOCALE.close, confirm: ui?.confirm ?? LOCALE.confirm, more: ui?.more ?? LOCALE.more } }),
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
