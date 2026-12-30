import type { CSSProperties } from "react";

const camel = (k: string) => (k.startsWith("--") ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()));

/** Script-supplied styles: an object with camelCase or kebab-case keys, or a CSS string. */
export function toStyle(style: unknown): CSSProperties | undefined {
  if (typeof style === "string") {
    const pairs = style.split(";").map((d) => d.split(/:(.*)/s).map((s) => s.trim())).filter((d) => d[0] && d[1]);
    return Object.fromEntries(pairs.map(([k, v]) => [camel(k!), v]));
  }
  if (!style || typeof style !== "object" || Array.isArray(style)) return undefined;
  return Object.fromEntries(Object.entries(style).filter(([, v]) => typeof v !== "object").map(([k, v]) => [camel(k), v]));
}

/** Rules for one part of a component, such as `{ ".description": { color: "red" } }`. */
export const partStyle = (style: unknown, selector: string) =>
  toStyle(style && typeof style === "object" ? (style as Record<string, unknown>)[selector] : undefined);
