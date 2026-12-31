/* Lua values and their conversion to and from JavaScript. */

export type Value = any;
/** A finished call is an array of results; a call that may suspend is an iterator. */
export type Result = Value[] | Generator<any, Value[], any>;
export interface LuaFunction { (...args: any[]): any; $g?: (a: Value[]) => Result; $name?: string }

export class LuaError extends Error {
  constructor(public value: Value) {
    super(typeof value === "string" ? value : value instanceof LuaTable ? "(error object is a table)" : String(value));
    this.name = "LuaError";
  }
}

let ids = 0x10000;

export class LuaTable {
  arr: Value[];
  private index: Map<Value, number> | undefined;
  private keys: Value[] = [];
  private vals: Value[] = [];
  private dead = 0;
  mt: LuaTable | undefined;
  id = 0;

  constructor(arr: Value[] = [], pairs?: [Value, Value][]) {
    let n = arr.length;
    while (n && arr[n - 1] === undefined) n--;
    this.arr = n === arr.length ? arr : arr.slice(0, n);
    if (pairs) for (const [k, v] of pairs) this.set(k, v);
  }

  get(k: Value): Value {
    if (typeof k === "number" && k > 0 && k <= this.arr.length && Number.isInteger(k)) return this.arr[k - 1];
    const i = this.index?.get(k);
    return i === undefined ? undefined : this.vals[i];
  }

  set(k: Value, v: Value): void {
    if (k === undefined) throw new LuaError("index is nil");
    if (typeof k === "number") {
      if (Number.isNaN(k)) throw new LuaError("index is NaN");
      const n = this.arr.length;
      if (Number.isInteger(k) && k > 0 && k <= n + 1) {
        if (k <= n) {
          this.arr[k - 1] = v;
          if (v === undefined && k === n) while (this.arr.length && this.arr[this.arr.length - 1] === undefined) this.arr.pop();
          return;
        }
        if (v === undefined) { this.setHash(k, v); return; }
        this.arr.push(v);
        if (this.index) {
          this.setHash(k, undefined);
          for (let j = this.arr.length + 1; ; j++) {
            const i = this.index.get(j);
            if (i === undefined || this.vals[i] === undefined) break;
            this.arr.push(this.vals[i]);
            this.vals[i] = undefined;
            this.dead++;
          }
        }
        return;
      }
    }
    this.setHash(k, v);
  }

  private setHash(k: Value, v: Value) {
    const i = this.index?.get(k);
    if (i !== undefined) {
      if (this.vals[i] === undefined && v !== undefined) this.dead--;
      else if (this.vals[i] !== undefined && v === undefined) this.dead++;
      this.vals[i] = v;
      return;
    }
    if (v === undefined) return;
    // Removed keys stay until a new key is added, so that removal during pairs() is safe.
    if (this.dead > 16 && this.dead > this.keys.length / 2) this.compact();
    (this.index ??= new Map()).set(k, this.keys.length);
    this.keys.push(k);
    this.vals.push(v);
  }

  private compact() {
    const { keys, vals } = this;
    this.index = new Map();
    this.keys = [];
    this.vals = [];
    this.dead = 0;
    keys.forEach((k, i) => {
      if (vals[i] === undefined) return;
      this.index!.set(k, this.keys.length);
      this.keys.push(k);
      this.vals.push(vals[i]);
    });
  }

  next(k: Value): [Value, Value] | undefined {
    let i = 0;
    if (k !== undefined) {
      if (typeof k === "number" && k > 0 && Number.isInteger(k) && k <= this.arr.length) i = k;
      else {
        const h = this.index?.get(k);
        // The array part can shrink while it is being traversed.
        if (h === undefined && !(typeof k === "number")) throw new LuaError("invalid key to 'next'");
        i = h === undefined ? this.arr.length : this.arr.length + h + 1;
      }
    }
    for (; i < this.arr.length; i++) if (this.arr[i] !== undefined) return [i + 1, this.arr[i]];
    for (let h = i - this.arr.length; h < this.keys.length; h++) if (this.vals[h] !== undefined) return [this.keys[h], this.vals[h]];
    return undefined;
  }

  *entries(): Generator<[Value, Value]> {
    for (let e = this.next(undefined); e; e = this.next(e[0])) yield e;
  }

  get length() { return this.arr.length; }
  get hashSize() { return this.keys.length - this.dead; }
  clear() { this.arr = []; this.index = undefined; this.keys = []; this.vals = []; this.dead = 0; }
  toString() { return `table: 0x${(this.id ||= ids += 16).toString(16).padStart(8, "0")}`; }
}

const AXES = ["x", "y", "z", "w"] as const;

export class Vec {
  constructor(public v: number[], public quat = false) {}
  get type() { return this.quat ? "quat" : `vector${this.v.length}`; }
  get(k: Value): Value {
    if (typeof k === "number") return this.v[k - 1];
    if (typeof k !== "string") return undefined;
    if (k.length === 1) return this.v["xyzw".indexOf(k) >= 0 ? "xyzw".indexOf(k) : "rgba".indexOf(k)];
    // Swizzles such as .xy
    const parts = [...k].map((c) => this.v["xyzw".indexOf(c)]);
    return parts.length <= 4 && parts.every((p) => p !== undefined) ? new Vec(parts as number[]) : undefined;
  }
  equals(o: Vec) { return this.v.length === o.v.length && this.v.every((n, i) => n === o.v[i]); }
  map(f: (n: number, i: number) => number) { return new Vec(this.v.map(f), this.quat); }
  toString() { return `${this.type}(${this.v.map((n) => numberToString(n)).join(", ")})`; }
}

/** Lua's %.14g */
export function numberToString(n: number): string {
  if (Number.isInteger(n)) return Math.abs(n) < 1e15 ? String(n === 0 ? 0 : n) : Math.abs(n) <= 2 ** 63 ? BigInt(n).toString() : formatG(n, 14);
  if (Number.isNaN(n)) return Object.is(n, -NaN) ? "nan" : "nan";
  if (!Number.isFinite(n)) return n > 0 ? "inf" : "-inf";
  return formatG(n, 14);
}

export function formatG(n: number, precision: number, alt = false): string {
  if (n === 0) return "0";
  precision ||= 1;
  const exp = +n.toExponential(precision - 1).split("e")[1]!;
  const strip = (s: string) => (alt || !s.includes(".") ? s : s.replace(/\.?0+$/, ""));
  if (exp < -4 || exp >= precision) {
    const [m, e] = n.toExponential(precision - 1).split("e") as [string, string];
    return `${strip(m)}e${e[0]}${e.slice(1).padStart(2, "0")}`;
  }
  return strip(n.toFixed(Math.max(0, precision - 1 - exp)));
}

const isPlain = (v: object) => {
  const p = Object.getPrototypeOf(v);
  // Objects can come from another realm, so compare by shape rather than identity.
  return p === null || p === Object.prototype || (Object.getPrototypeOf(p) === null && p.constructor?.name === "Object");
};

/** FiveM has no JavaScript decoder for Lua's vector2, vector3, vector4 and quat (types 20 to 23), so they arrive as raw floats. */
const readVector = ({ buffer, type }: { buffer: Uint8Array; type: number }) => {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  return new Vec(Array.from({ length: buffer.byteLength / 4 }, (_, i) => view.getFloat32(i * 4, true)), type === 23);
};

/** `msgpack`: integer keys arrive as numeric strings and are restored; JSON keys stay strings. */
export function toLua(v: any, msgpack = true): Value {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "bigint") return Number(v);
  if (typeof v !== "object" || v instanceof LuaTable || v instanceof Vec) return v;
  if (Array.isArray(v)) {
    const t = new LuaTable(v.map((x) => toLua(x, msgpack)));
    // Vectors from JavaScript resources and natives are bare arrays: let .x/.y/.z/.w work on them.
    if (v.length >= 2 && v.length <= 4 && v.every((x) => typeof x === "number")) t.mt = vectorLike;
    return t;
  }
  if (v instanceof Map) return new LuaTable([], [...v].map(([k, x]) => [toLua(k, msgpack), toLua(x, msgpack)]));
  if (v.type >= 20 && v.type <= 23 && ArrayBuffer.isView(v.buffer)) return readVector(v as any);
  if (!isPlain(v)) return v;
  const t = new LuaTable();
  for (const k of Object.keys(v)) t.set(msgpack && /^(0|-?[1-9]\d{0,14})$/.test(k) ? Number(k) : k, toLua(v[k], msgpack));
  return t;
}

export const vectorLike = new LuaTable();

/** `json`: vectors become objects and functions are dropped, as with json.encode. */
export function toJS(v: Value, json = false, seen: Set<LuaTable> = new Set()): any {
  if (v === undefined) return json ? null : undefined;
  if (v instanceof Vec) return json ? Object.fromEntries(v.v.map((n, i) => [AXES[i], n])) : [...v.v];
  if (typeof v === "function") return json ? undefined : v;
  if (json && typeof v === "number" && !Number.isFinite(v)) return null;
  if (!(v instanceof LuaTable)) return v;
  if (seen.has(v)) throw new LuaError("cannot convert a table that contains itself");
  seen.add(v);
  try {
    if (!v.hashSize) return v.arr.map((x) => (x === undefined ? null : toJS(x, json, seen) ?? null));
    const out: Record<string, any> = {};
    for (const [k, x] of v.entries()) {
      const c = toJS(x, json, seen);
      if (c !== undefined) out[typeof k === "string" ? k : tostringKey(k)] = c;
    }
    return out;
  } finally {
    seen.delete(v);
  }
}
const tostringKey = (k: Value) => (typeof k === "number" ? numberToString(k) : String(k));
