import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import type { InputRow } from "../../nui/schema";

dayjs.extend(customParseFormat);

export type Value = unknown;
export const DATE_FORMAT = "DD/MM/YYYY";

const empty = (v: Value) => v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && !v.length);

const toTime = (v: unknown, format?: string): number | undefined => {
  if (v === true) return Date.now();
  if (typeof v === "number") return v;
  if (typeof v !== "string") return undefined;
  const strict = dayjs(v, [format ?? DATE_FORMAT, "YYYY-MM-DD", "HH:mm"], true);
  const d = strict.isValid() ? strict : dayjs(v);
  return d.isValid() ? d.valueOf() : undefined;
};
export const parseDate = toTime;

export function initialValue(row: InputRow): Value {
  const d = row.default ?? undefined;
  switch (row.type) {
    case "checkbox": return row.checked ?? false;
    case "input": case "textarea": return d === undefined ? "" : String(d);
    case "slider": return typeof d === "number" ? d : (Number(row.min) || 0);
    case "date": return toTime(d, row.format) ?? null;
    case "time": return toTime(d) ?? null;
    case "date-range": return Array.isArray(d) && d.length === 2 ? d.map((x) => toTime(x, row.format) ?? null) : null;
    case "multi-select": return Array.isArray(d) ? d : null;
    default: return d ?? null;
  }
}

/** Values by row index as Lua counts, and by name. */
export function namedValues(rows: InputRow[], values: Value[]): Record<string, Value> {
  const out: Record<string, Value> = {};
  rows.forEach((r, i) => {
    out[i + 1] = values[i];
    if (r.name) out[r.name] = values[i];
  });
  return out;
}

/** Which rows are shown. A row also hides when a row it depends on is hidden. */
export function visibleRows(rows: InputRow[], values: Value[]): boolean[] {
  const index = (f: string | number) => (typeof f === "number" ? f - 1 : rows.findIndex((r) => r.name === f));
  const known = new Map<number, boolean>();
  const visible = (i: number, path: number[]): boolean => {
    const cached = known.get(i);
    if (cached !== undefined) return cached;
    // Rows that depend on each other in a circle are judged by value only.
    if (path.includes(i)) return true;
    const ok = (rows[i]?.condition ?? []).every((c) => {
      const j = index(c.field);
      // A condition on a row that does not exist is a script mistake; showing the row is the safe choice.
      if (j < 0 || j >= rows.length) return true;
      if (!visible(j, [...path, i])) return false;
      const v = values[j];
      if (c.equals !== undefined && c.equals !== null && v !== c.equals) return false;
      if (c.notEquals !== undefined && c.notEquals !== null && v === c.notEquals) return false;
      if (c.includes !== undefined && c.includes !== null && !(Array.isArray(v) || typeof v === "string" ? (v as unknown[]).includes(c.includes) : false)) return false;
      return c.filled === undefined || c.filled === !empty(v);
    });
    known.set(i, ok);
    return ok;
  };
  return rows.map((_, i) => visible(i, []));
}

/** The first problem with a value, or undefined. */
export function validate(row: InputRow, value: Value): string | undefined {
  if (empty(value)) return row.required ? "This field is required" : undefined;
  if (row.type === "input" || row.type === "textarea") {
    const text = String(value);
    // For text rows, `min` and `max` have always meant length; for a textarea they are rows.
    const min = row.minLength ?? (row.type === "input" ? Number(row.min ?? 0) : 0);
    const max = row.maxLength ?? (row.type === "input" ? Number(row.max ?? Infinity) : Infinity);
    if (text.length < min) return `Enter at least ${min} characters`;
    if (text.length > max) return `Enter at most ${max} characters`;
    if (row.pattern) {
      let re: RegExp;
      try { re = new RegExp(row.pattern, "u"); } catch { console.warn(`ox_lib: invalid pattern '${row.pattern}'`); return undefined; }
      if (!re.test(text)) return row.patternMessage ?? "Invalid format";
    }
  }
  if (row.type === "number" && typeof value === "number") {
    if (row.min !== undefined && value < Number(row.min)) return `Must be at least ${row.min}`;
    if (row.max !== undefined && value > Number(row.max)) return `Must be at most ${row.max}`;
  }
  return undefined;
}

/** What the script receives. Hidden rows are nil. */
export function submitValue(row: InputRow, value: Value, visible: boolean): Value {
  if (!visible) return null;
  if ((row.type === "date" || row.type === "date-range") && row.returnString) {
    const text = (v: unknown) => (typeof v === "number" ? dayjs(v).format(row.format ?? DATE_FORMAT) : null);
    return Array.isArray(value) ? value.map(text) : text(value);
  }
  return value ?? null;
}
