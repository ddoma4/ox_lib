import { compile } from "./codegen.ts";
import { joaat, parseLuaNumber } from "./lexer.ts";
import { exec } from "./pattern.ts";
import {
  formatG, LuaError, LuaTable, numberToString, toJS, toLua, Vec, vectorLike,
  type LuaFunction, type Result, type Value,
} from "./values.ts";

export type NativeSpec = Record<string, string | string[]>;
export interface Modules { [path: string]: ($: Runtime, E: LuaTable) => LuaFunction }
export type Runtime = ReturnType<typeof createRuntime>;

const none: Value[] = [];
const isIter = (v: any): v is Generator<any, Value[], any> => !!v && typeof v.next === "function";

/** Runs a call to completion. Returns the results, or a promise if it suspended. */
export function run(r: Result): Value[] | Promise<Value[]> {
  if (Array.isArray(r)) return r;
  const step = (mode: "next" | "throw", v?: any): Value[] | Promise<Value[]> => {
    const s = r[mode](v);
    if (s.done) return s.value;
    const wait: Promise<any> = typeof s.value === "number" ? new Promise((res) => setTimeout(res, s.value)) : s.value;
    return wait.then((x) => step("next", x), (e) => step("throw", e));
  };
  return step("next");
}

function runSync(r: Result): Value[] {
  if (Array.isArray(r)) return r;
  const s = r.next();
  if (!s.done) throw new LuaError("attempt to yield across a metamethod or C-call boundary");
  return s.value;
}

export function createRuntime(host: any, options: { natives?: NativeSpec; modules?: Modules; resource?: string } = {}) {
  const { natives = {}, modules = {} } = options;
  const E = new LuaTable();
  const strings = new LuaTable();
  let origin: string | undefined;

  // ---------------------------------------------------------------- functions
  const define = (g: (a: Value[]) => Result, name: string): LuaFunction => {
    // Calling the function from JavaScript converts at the boundary.
    const f: LuaFunction = (...args: any[]) => {
      const r = run(g(args.map((a) => toLua(a))));
      return Array.isArray(r) ? toJS(r[0]) : r.then((x) => toJS(x[0]));
    };
    f.$g = g;
    f.$name = name;
    return f;
  };
  const lua = (name: string, g: (...a: any[]) => Value) => define((a) => [g(...a)], name);
  const luaMulti = (name: string, g: (...a: any[]) => Result) => define((a) => g(...a), name);

  const convert = (v: any, spec?: string): Value => {
    if (spec === "b") return v === undefined || v === null ? false : !!v;
    if (spec === "v" && Array.isArray(v)) return new Vec(v);
    return toLua(v);
  };
  function* awaiting(p: Promise<any>, spec?: string): Generator<any, Value[], any> {
    return [convert(yield p, spec)];
  }
  /** Calls a JavaScript function or a function reference from another resource. */
  const foreign = (f: Function, args: Value[]): Result => {
    const r = f(...args.map((a) => toJS(a)));
    return r instanceof Promise || typeof r?.then === "function" ? awaiting(r) : [toLua(r)];
  };
  const native = (name: string, f: Function): LuaFunction => {
    const spec = natives[name];
    return define((args) => {
      const flat: any[] = [];
      for (const a of args) {
        // The Lua runtime spreads vectors over consecutive native arguments.
        if (a instanceof Vec) flat.push(...a.v);
        else flat.push(a === undefined ? null : toJS(a));
      }
      const r = f(...flat);
      if (r instanceof Promise) return awaiting(r);
      if (Array.isArray(spec)) return Array.isArray(r) ? spec.map((s, i) => convert(r[i], s)) : [convert(r, spec[0])];
      return [convert(r, spec)];
    }, name);
  };

  const call = (f: Value, args: Value[], line = 0, label?: string): Result => {
    if (typeof f === "function") return f.$g ? f.$g(args) : foreign(f, args);
    const h = metamethod(f, "__call");
    if (h !== undefined) return call(h, [f, ...args], line, label);
    throw new LuaError(`${line ? `line ${line}: ` : ""}attempt to call a ${type(f)} value${label ? ` (${label})` : ""}`);
  };
  const callSync = (f: Value, ...args: Value[]): Value => runSync(call(f, args))[0];
  const thread = (f: Value, args: Value[] = [], name = "thread"): void => {
    const report = (e: any) => console.error(`^1SCRIPT ERROR in ${name}: ${e?.stack ?? e?.message ?? e}^0`);
    try {
      const r = run(call(f, args));
      if (!Array.isArray(r)) r.catch(report);
    } catch (e) {
      report(e);
    }
  };

  // ------------------------------------------------------------------- values
  const type = (v: Value): string => {
    if (v === undefined || v === null) return "nil";
    if (v instanceof LuaTable) return "table";
    if (v instanceof Vec) return v.type;
    const t = typeof v;
    return t === "object" ? "userdata" : t;
  };
  const metatable = (v: Value): LuaTable | undefined => (v instanceof LuaTable ? v.mt : undefined);
  const metamethod = (v: Value, k: string): Value => metatable(v)?.get(k);

  const get = (o: Value, k: Value, name?: string): Value => {
    for (let depth = 0; depth < 100; depth++) {
      if (o instanceof LuaTable) {
        const v = o.get(k);
        if (v !== undefined || !o.mt) return v;
        const h = o.mt.get("__index");
        if (h === undefined) return undefined;
        if (typeof h === "function") return callSync(h, o, k);
        o = h;
        continue;
      }
      if (typeof o === "string") return strings.get(k);
      if (o instanceof Vec) return o.get(k);
      if (o === undefined || o === null) throw new LuaError(`attempt to index a nil value${name && name !== "?" ? ` ('${name}')` : ""} (field '${String(k)}')`);
      if (typeof o === "object") return toLua(o[k]);
      throw new LuaError(`attempt to index a ${type(o)} value (field '${String(k)}')`);
    }
    throw new LuaError("'__index' chain too long; possible loop");
  };
  const set = (o: Value, k: Value, v: Value, from?: string): void => {
    for (let depth = 0; depth < 100; depth++) {
      if (o instanceof LuaTable) {
        const h = o.mt?.get("__newindex");
        if (h === undefined || o.get(k) !== undefined) return o.set(k, v);
        if (typeof h === "function") {
          const previous = origin;
          origin = from;
          try { callSync(h, o, k, v); } finally { origin = previous; }
          return;
        }
        o = h;
        continue;
      }
      if (o instanceof Vec) throw new LuaError("vectors are read-only");
      if (o === undefined) throw new LuaError(`attempt to index a nil value (field '${String(k)}')`);
      throw new LuaError(`attempt to index a ${type(o)} value`);
    }
    throw new LuaError("'__newindex' chain too long; possible loop");
  };

  const truthy = (v: Value) => v !== undefined && v !== false && v !== null;
  const tostring = (v: Value): string => {
    switch (typeof v) {
      case "string": return v;
      case "number": return numberToString(v);
      case "boolean": return String(v);
      case "undefined": return "nil";
      case "function": return `function: ${(v as LuaFunction).$name || v.name || "builtin"}`;
    }
    const h = metamethod(v, "__tostring");
    if (h !== undefined) return String(callSync(h, v));
    const n = metamethod(v, "__name");
    return typeof n === "string" ? String(v).replace("table", n) : String(v);
  };
  const tonumber = (v: Value, base?: number): number | undefined => {
    if (base !== undefined) {
      const s = String(v).trim().toLowerCase();
      const digits = s.replace(/^-/, "");
      if (!digits || [...digits].some((c) => Number.isNaN(parseInt(c, 36)) || parseInt(c, 36) >= base)) return undefined;
      return parseInt(s, base);
    }
    return typeof v === "number" ? v : typeof v === "string" ? parseLuaNumber(v) : undefined;
  };

  // --------------------------------------------------------------- operators
  const arith = (event: string, f: (a: number, b: number) => number) => (a: Value, b: Value): Value => {
    if (typeof a === "number" && typeof b === "number") return f(a, b);
    if (a instanceof Vec || b instanceof Vec) return vecOp(event, f, a, b);
    const h = metamethod(a, event) ?? metamethod(b, event);
    if (h !== undefined) return callSync(h, a, b);
    const x = tonumber(a), y = tonumber(b);
    if (x !== undefined && y !== undefined) return f(x, y);
    const bad = x === undefined ? a : b;
    throw new LuaError(`attempt to perform arithmetic on a ${type(bad)} value`);
  };
  const vecOp = (event: string, f: (a: number, b: number) => number, a: Value, b: Value): Value => {
    if (event === "__mul" && a instanceof Vec && a.quat && b instanceof Vec) return b.quat ? quatMul(a, b) : quatRotate(a, b);
    if (a instanceof Vec && b instanceof Vec) {
      if (a.v.length !== b.v.length) throw new LuaError(`attempt to combine ${a.type} with ${b.type}`);
      return a.map((n, i) => f(n, b.v[i]!));
    }
    if (a instanceof Vec && typeof b === "number") return a.map((n) => f(n, b));
    if (b instanceof Vec && typeof a === "number") return b.map((n) => f(a, n));
    throw new LuaError(`attempt to perform arithmetic on a ${type(a instanceof Vec ? b : a)} value`);
  };
  // Quaternions are stored as x, y, z, w.
  const quatMul = (a: Vec, b: Vec) => {
    const [ax, ay, az, aw] = a.v as [number, number, number, number];
    const [bx, by, bz, bw] = b.v as [number, number, number, number];
    return new Vec([
      aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
      aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz,
    ], true);
  };
  const quatRotate = (q: Vec, p: Vec) => {
    const [x, y, z, w] = q.v as [number, number, number, number];
    const r = quatMul(quatMul(q, new Vec([p.v[0]!, p.v[1]!, p.v[2] ?? 0, 0], true)), new Vec([-x, -y, -z, w], true));
    return new Vec(r.v.slice(0, 3));
  };

  const int = (v: Value): bigint => {
    const n = tonumber(v);
    if (n === undefined) throw new LuaError(`attempt to perform bitwise operation on a ${type(v)} value`);
    if (!Number.isInteger(n)) throw new LuaError("number has no integer representation");
    return BigInt.asIntN(64, BigInt(n));
  };
  const bit = (event: string, f: (a: bigint, b: bigint) => bigint) => (a: Value, b: Value): Value => {
    const h = metamethod(a, event) ?? metamethod(b, event);
    return h !== undefined ? callSync(h, a, b) : Number(BigInt.asIntN(64, f(int(a), int(b))));
  };
  const u64 = (n: bigint) => BigInt.asUintN(64, n);
  const shift = (a: bigint, n: bigint): bigint =>
    n >= 64n || n <= -64n ? 0n : n >= 0n ? u64(a) << n : u64(a) >> -n;

  const compare = (event: "__lt" | "__le", a: Value, b: Value): boolean => {
    if ((typeof a === "number" && typeof b === "number") || (typeof a === "string" && typeof b === "string"))
      return event === "__lt" ? a < b : a <= b;
    const h = metamethod(a, event) ?? metamethod(b, event);
    if (h !== undefined) return truthy(callSync(h, a, b));
    const ta = type(a), tb = type(b);
    throw new LuaError(ta === tb ? `attempt to compare two ${ta} values` : `attempt to compare ${ta} with ${tb}`);
  };
  const eq = (a: Value, b: Value): boolean => {
    if (a === b) return true;
    if (a instanceof Vec && b instanceof Vec) return a.equals(b);
    if (!(a instanceof LuaTable && b instanceof LuaTable)) return false;
    const h = metamethod(a, "__eq") ?? metamethod(b, "__eq");
    return h !== undefined && truthy(callSync(h, a, b));
  };
  const concat = (a: Value, b: Value): Value => {
    const ok = (v: Value) => typeof v === "string" || typeof v === "number";
    if (ok(a) && ok(b)) return tostring(a) + tostring(b);
    const h = metamethod(a, "__concat") ?? metamethod(b, "__concat");
    if (h !== undefined) return callSync(h, a, b);
    throw new LuaError(`attempt to concatenate a ${type(ok(a) ? b : a)} value`);
  };
  const len = (v: Value): number => {
    if (typeof v === "string") return v.length;
    if (v instanceof Vec) return Math.hypot(...v.v);
    if (v instanceof LuaTable) {
      const h = metamethod(v, "__len");
      return h !== undefined ? callSync(h, v) : v.length;
    }
    if (typeof v?.length === "number") return v.length;
    throw new LuaError(`attempt to get length of a ${type(v)} value`);
  };

  // ----------------------------------------------------------------- strings
  const at = (i: number, n: number) => (i >= 0 ? i : Math.max(n + i + 1, 0));
  const sub = (s: string, i = 1, j = -1) => s.slice(Math.max(at(i, s.length), 1) - 1, Math.max(at(j, s.length), 0));
  const text = (v: Value, fname: string): string => {
    if (typeof v === "string") return v;
    if (typeof v === "number") return numberToString(v);
    throw new LuaError(`bad argument #1 to '${fname}' (string expected, got ${v === undefined ? "no value" : type(v)})`);
  };

  const format = (fmt: string, ...args: Value[]): string => {
    let n = 0;
    return text(fmt, "format").replace(/%([-+ #0]*)(\d*)(?:\.(\d*))?([a-zA-Z%])/g, (all, flags: string, width: string, prec: string | undefined, conv: string) => {
      if (conv === "%") return "%";
      const v = args[n++];
      const need = (): number => {
        const x = tonumber(v);
        if (x === undefined) throw new LuaError(`bad argument #${n + 1} to 'format' (number expected, got ${n > args.length ? "no value" : type(v)})`);
        return x;
      };
      const whole = () => {
        const x = need();
        if (!Number.isInteger(x)) throw new LuaError(`bad argument #${n + 1} to 'format' (number has no integer representation)`);
        return x;
      };
      const p = prec === undefined ? undefined : +prec;
      let out: string;
      switch (conv) {
        case "d": case "i": { const x = whole(); out = (x < 0 ? "-" : "") + numberToString(Math.abs(x)).padStart(p ?? 0, "0"); break; }
        case "u": out = numberToString(whole()); break;
        case "c": out = String.fromCharCode(whole()); break;
        case "x": case "X": case "o": {
          out = u64(BigInt(whole())).toString(conv === "o" ? 8 : 16).padStart(p ?? 0, "0");
          if (flags.includes("#") && conv !== "o") out = `0x${out}`;
          if (conv === "X") out = out.toUpperCase();
          break;
        }
        case "f": case "F": { const x = need(); out = Number.isFinite(x) ? x.toFixed(p ?? 6) : numberToString(x); break; }
        case "e": case "E": out = need().toExponential(p ?? 6).replace(/e([+-])(\d)$/, "e$10$2"); if (conv === "E") out = out.toUpperCase(); break;
        case "g": case "G": { const x = need(); out = Number.isFinite(x) ? formatG(x, p ?? 6, flags.includes("#")) : numberToString(x); break; }
        case "q": out = typeof v === "string" ? `"${v.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\\n")}"` : tostring(v); break;
        case "s":
          if (n > args.length) throw new LuaError(`bad argument #${n + 1} to 'format' (no value)`);
          out = tostring(v);
          if (p !== undefined) out = out.slice(0, p);
          break;
        default: throw new LuaError(`invalid conversion '${all}' to 'format'`);
      }
      if ("dieEfFgG".includes(conv) && !out.startsWith("-")) out = (flags.includes("+") ? "+" : flags.includes(" ") ? " " : "") + out;
      if (width && out.length < +width) {
        if (flags.includes("-")) out = out.padEnd(+width);
        else if (flags.includes("0") && conv !== "s") {
          const sign = /^[+-]/.exec(out)?.[0] ?? "";
          out = sign + out.slice(sign.length).padStart(+width - sign.length, "0");
        } else out = out.padStart(+width);
      }
      return out;
    });
  };

  const find = (s: Value, p: Value, init = 1, plain?: Value): Value[] => {
    s = text(s, "find"); p = text(p, "find");
    const i = Math.max(at(init, s.length), 1) - 1;
    if (i > s.length) return [undefined];
    if (truthy(plain) || !/[\^$*+?.([%-]/.test(p)) {
      const f = s.indexOf(p, i);
      return f < 0 ? [undefined] : [f + 1, f + p.length];
    }
    const m = exec(s, p, i);
    return m ? [m.start + 1, m.end, ...m.caps] : [undefined];
  };
  function* gsub(s: Value, p: Value, r: Value, max = Infinity): Generator<any, Value[], any> {
    s = text(s, "gsub"); p = text(p, "gsub");
    let out = "", i = 0, n = 0;
    while (n < max) {
      const m = exec(s, p, i);
      if (!m) break;
      out += s.slice(i, m.start);
      n++;
      const first = m.caps[0] ?? m.whole;
      let v: Value;
      if (typeof r === "string" || typeof r === "number")
        v = String(r).replace(/%(.)/g, (_, c: string) => {
          if (c === "0") return m.whole;
          if (c === "%") return "%";
          if (!/\d/.test(c)) throw new LuaError("invalid use of '%' in replacement string");
          const cap = c === "1" ? first : m.caps[+c - 1];
          if (cap === undefined) throw new LuaError(`invalid capture index %${c} in replacement string`);
          return tostring(cap);
        });
      else if (r instanceof LuaTable) v = get(r, first);
      else { const x = call(r, m.caps.length ? m.caps : [m.whole]); v = (Array.isArray(x) ? x : yield* x)[0]; }
      out += truthy(v) ? tostring(v) : m.whole;
      i = m.end;
      if (m.end === m.start) { if (i < s.length) out += s[i]; i++; }
      if (i > s.length || p[0] === "^") break;
    }
    return [out + s.slice(i), n];
  }

  const lib = (entries: Record<string, LuaFunction | Value>, into = new LuaTable()) => {
    for (const [k, v] of Object.entries(entries)) into.set(k, typeof v === "function" && !(v as LuaFunction).$g ? lua(k, v as any) : v);
    return into;
  };

  lib({
    len: (s: Value) => text(s, "len").length,
    sub: (s: Value, i?: number, j?: number) => sub(text(s, "sub"), i, j),
    upper: (s: Value) => text(s, "upper").toUpperCase(),
    lower: (s: Value) => text(s, "lower").toLowerCase(),
    rep: (s: Value, n: number, sep = "") => (n > 0 ? Array(n).fill(text(s, "rep")).join(sep) : ""),
    reverse: (s: Value) => text(s, "reverse").split("").reverse().join(""),
    byte: luaMulti("byte", (s: string, i = 1, j = i) => [...sub(s, i, j)].map((c) => c.charCodeAt(0))),
    char: (...c: number[]) => String.fromCharCode(...c),
    format,
    find: luaMulti("find", find),
    match: luaMulti("match", (s, p, init = 1) => {
      s = text(s, "match");
      const m = exec(s, text(p, "match"), Math.max(at(init, s.length), 1) - 1);
      return !m ? [undefined] : m.caps.length ? m.caps : [m.whole];
    }),
    gmatch: (s: Value, p: Value) => {
      s = text(s, "gmatch");
      let i = 0;
      return luaMulti("gmatch iterator", () => {
        const m = i <= s.length ? exec(s, p, i) : undefined;
        if (!m) return [undefined];
        i = m.end === m.start ? m.end + 1 : m.end;
        return m.caps.length ? m.caps : [m.whole];
      });
    },
    gsub: luaMulti("gsub", gsub),
    strtrim: (s: string, chars = " \t\r\n") => {
      let a = 0, b = s.length;
      while (a < b && chars.includes(s[a]!)) a++;
      while (b > a && chars.includes(s[b - 1]!)) b--;
      return s.slice(a, b);
    },
    strsplit: luaMulti("strsplit", (sep: string, s: string, max = Infinity) => {
      const out: string[] = [];
      let cur = "";
      for (let i = 0; i < s.length; i++) {
        if (sep.includes(s[i]!) && out.length < max - 1) { out.push(cur); cur = ""; } else cur += s[i];
      }
      return [...out, cur];
    }),
    strjoin: (sep: string, ...parts: Value[]) => parts.map(tostring).join(sep),
  }, strings);

  // ------------------------------------------------------------------ tables
  const needTable = (v: Value, fname: string): LuaTable => {
    if (v instanceof LuaTable) return v;
    throw new LuaError(`bad argument #1 to '${fname}' (table expected, got ${v === undefined ? "no value" : type(v)})`);
  };
  function* sort(t: LuaTable, cmp?: Value): Generator<any, Value[], any> {
    const list = needTable(t, "sort").arr;
    const less = cmp === undefined ? (a: Value, b: Value) => compare("__lt", a, b) : (a: Value, b: Value) => truthy(callSync(cmp, a, b));
    list.sort((a, b) => (less(a, b) ? -1 : less(b, a) ? 1 : 0));
    return none;
  }
  const tableLib = lib({
    insert: luaMulti("insert", (...a: Value[]) => {
      const t = needTable(a[0], "insert");
      if (a.length === 2) t.set(t.length + 1, a[1]);
      else {
        const pos = a[1];
        if (pos < 1 || pos > t.length + 1) throw new LuaError("bad argument #2 to 'insert' (position out of bounds)");
        t.arr.splice(pos - 1, 0, a[2]);
      }
      return none;
    }),
    remove: (t: LuaTable, pos?: number) => {
      const n = needTable(t, "remove").length;
      if (pos === undefined) { const v = t.get(n); if (n) t.set(n, undefined); return v; }
      if (n + 1 === pos) return t.get(pos);
      if (n && (pos < 1 || pos > n)) throw new LuaError("bad argument #2 to 'remove' (position out of bounds)");
      return t.arr.splice(pos - 1, 1)[0];
    },
    concat: (t: LuaTable, sep = "", i = 1, j = len(t)) => {
      const out: string[] = [];
      for (; i <= j; i++) {
        const v = t.get(i);
        if (typeof v !== "string" && typeof v !== "number") throw new LuaError(`invalid value (at index ${i}) in table for 'concat'`);
        out.push(tostring(v));
      }
      return out.join(sep);
    },
    unpack: luaMulti("unpack", (t: Value, i = 1, j = len(t)) => {
      const out: Value[] = [];
      for (; i <= j; i++) out.push(get(t, i));
      return out;
    }),
    pack: (...a: Value[]) => { const t = new LuaTable([...a]); t.set("n", a.length); return t; },
    sort: luaMulti("sort", sort),
    move: (a: LuaTable, f: number, e: number, t: number, b = a) => {
      const vals: Value[] = [];
      for (let i = f; i <= e; i++) vals.push(a.get(i));
      vals.forEach((v, i) => b.set(t + i, v));
      return b;
    },
    // CfxLua additions
    create: () => new LuaTable(),
    clone: (t: LuaTable) => {
      const c = new LuaTable([...needTable(t, "clone").arr]);
      for (const [k, v] of t.entries()) if (c.get(k) === undefined) c.set(k, v);
      c.mt = t.mt;
      return c;
    },
    wipe: (t: LuaTable) => { t.clear(); return t; },
    type: (t: Value) => {
      if (!(t instanceof LuaTable)) return undefined;
      if (!t.length && !t.hashSize) return "empty";
      return !t.hashSize ? "array" : t.length ? "mixed" : "hash";
    },
  });

  // -------------------------------------------------------------------- math
  const angle = (v: Value, f: (n: number) => number): Value => (v instanceof Vec ? v.map(f) : f(v));
  const mathLib = lib({
    pi: Math.PI, huge: Infinity, maxinteger: Number.MAX_SAFE_INTEGER, mininteger: Number.MIN_SAFE_INTEGER,
    floor: (n: Value) => Math.floor(num(n)), ceil: (n: Value) => Math.ceil(num(n)), abs: (n: Value) => Math.abs(num(n)),
    sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
    atan: (y: number, x = 1) => Math.atan2(y, x), exp: Math.exp,
    log: (n: number, b?: number) => (b === undefined ? Math.log(n) : b === 2 ? Math.log2(n) : b === 10 ? Math.log10(n) : Math.log(n) / Math.log(b)),
    rad: (d: number) => (d * Math.PI) / 180, deg: (r: number) => (r * 180) / Math.PI,
    max: (...n: Value[]) => Math.max(...n.map(num)), min: (...n: Value[]) => Math.min(...n.map(num)),
    fmod: (a: number, b: number) => a % b,
    modf: luaMulti("modf", (n: number) => [Math.trunc(n), Number.isFinite(n) ? n - Math.trunc(n) : 0]),
    tointeger: (n: Value) => { const x = tonumber(n); return x !== undefined && Number.isInteger(x) ? x : undefined; },
    type: (n: Value) => (typeof n !== "number" ? undefined : Number.isInteger(n) ? "integer" : "float"),
    ult: (a: number, b: number) => u64(BigInt(a)) < u64(BigInt(b)),
    random: (a?: number, b?: number) => {
      if (a === undefined) return Math.random();
      const [lo, hi] = b === undefined ? [1, a] : [a, b];
      if (lo > hi) throw new LuaError("bad argument to 'random' (interval is empty)");
      return lo + Math.floor(Math.random() * (hi - lo + 1));
    },
    randomseed: () => undefined,
  });
  function num(v: Value): number {
    const n = tonumber(v);
    if (n === undefined) throw new LuaError(`number expected, got ${v === undefined ? "no value" : type(v)}`);
    return n;
  }

  const vec = (size?: number) => (...a: Value[]) => {
    const n = a.flatMap((x) => (x instanceof Vec ? x.v : x instanceof LuaTable ? x.arr : [num(x)])) as number[];
    if (size && n.length === 1) while (n.length < size) n.push(n[0]!);
    if (size && n.length < size) throw new LuaError(`vector${size} expects ${size} numbers, got ${n.length}`);
    const v = size ? n.slice(0, size) : n;
    return v.length === 1 ? v[0] : new Vec(v);
  };
  const quat = (...a: Value[]) => {
    if (a.length === 2 && a[1] instanceof Vec) {
      const h = (a[0] * Math.PI) / 360;
      const m = Math.hypot(...a[1].v) || 1;
      return new Vec([...a[1].v.map((n) => (n / m) * Math.sin(h)), Math.cos(h)], true);
    }
    const [w, x, y, z] = a;
    return new Vec([x ?? 0, y ?? 0, z ?? 0, w ?? 1], true);
  };
  const glm = lib({
    sincos: luaMulti("sincos", (v) => [angle(v, Math.sin), angle(v, Math.cos)]),
    rad: (v: Value) => angle(v, (n) => (n * Math.PI) / 180), deg: (v: Value) => angle(v, (n) => (n * 180) / Math.PI),
    tointeger: (v: Value) => Math.trunc(num(v)),
  });

  // -------------------------------------------------------------------- core
  const errorValue = (e: any): Value => (e instanceof LuaError ? e.value : e?.message !== undefined ? e.message : toLua(e));
  const ipairs = luaMulti("ipairs iterator", (t, i) => { const v = get(t, i + 1); return v === undefined ? [undefined] : [i + 1, v]; });
  const next = luaMulti("next", (t, k) => needTable(t, "next").next(k) ?? [undefined]);

  const load = (src: Value, chunk = "=(load)", _mode?: string, env: LuaTable = E): Value[] => {
    if (typeof src !== "string") return [undefined, "only text chunks are supported"];
    try {
      const make = new Function(`return ${compile(src, String(chunk).replace(/^[@=]+/, ""))}`)();
      return [make($, env)];
    } catch (e: any) {
      return [undefined, e.message];
    }
  };

  lib({
    _VERSION: "Lua 5.4", _G: E, string: strings, table: tableLib, math: mathLib,
    type, tostring, tonumber, next,
    print: (...a: Value[]) => { console.log(a.map(tostring).join("\t")); },
    warn: (...a: Value[]) => { console.warn(a.map(tostring).join("")); },
    error: (v: Value) => { throw v instanceof Error ? v : new LuaError(v); },
    assert: luaMulti("assert", (...a) => {
      if (truthy(a[0])) return a;
      throw new LuaError(a.length > 1 ? a[1] : "assertion failed!");
    }),
    select: luaMulti("select", (n, ...a) => (n === "#" ? [a.length] : n < 0 ? a.slice(n) : a.slice(n - 1))),
    rawget: (t: LuaTable, k: Value) => t.get(k), rawset: (t: LuaTable, k: Value, v: Value) => { t.set(k, v); return t; },
    rawequal: (a: Value, b: Value) => a === b, rawlen: (v: Value) => (v instanceof LuaTable ? v.length : len(v)),
    getmetatable: (v: Value) => { const m = metatable(v); return m?.get("__metatable") ?? m; },
    setmetatable: (t: Value, m: Value) => {
      if (needTable(t, "setmetatable").mt?.get("__metatable") !== undefined) throw new LuaError("cannot change a protected metatable");
      t.mt = m;
      return t;
    },
    pairs: luaMulti("pairs", (t) => {
      const h = metamethod(t, "__pairs");
      return h !== undefined ? call(h, [t]) : [next, needTable(t, "pairs"), undefined];
    }),
    ipairs: luaMulti("ipairs", (t) => [ipairs, t, 0]),
    pcall: luaMulti("pcall", function* (f, ...a) {
      try { const r = call(f, a); return [true, ...(Array.isArray(r) ? r : yield* r)]; } catch (e) { return [false, errorValue(e)]; }
    }),
    xpcall: luaMulti("xpcall", function* (f, h, ...a) {
      try { const r = call(f, a); return [true, ...(Array.isArray(r) ? r : yield* r)]; } catch (e) {
        const r = call(h, [errorValue(e)]);
        return [false, ...(Array.isArray(r) ? r : yield* r)];
      }
    }),
    load: luaMulti("load", load),
    collectgarbage: () => 0,
    vec: vec(), vec2: vec(2), vec3: vec(3), vec4: vec(4), vector2: vec(2), vector3: vec(3), vector4: vec(4), quat,
    joaat: (s: string) => joaat(s) >>> 0,
    os: lib({
      time: (t?: LuaTable) => Math.floor((t ? new Date(t.get("year"), t.get("month") - 1, t.get("day"), t.get("hour") ?? 12, t.get("min") ?? 0, t.get("sec") ?? 0) : new Date()).getTime() / 1000),
      clock: () => (host.performance?.now?.() ?? Date.now()) / 1000,
      date, getenv: () => undefined,
    }),
    // `__js` lets shared Lua code detect that no real call stack is available.
    debug: lib({
      __js: true,
      getinfo: () => { const s = origin ? `@ox_lib/${origin}` : "[js]"; return new LuaTable([], [["short_src", s], ["source", `@${s}`], ["currentline", 0]]); },
      traceback: (m?: Value) => `${m === undefined ? "" : `${tostring(m)}\n`}${new Error().stack}`,
    }),
  }, E);

  function date(fmt = "%c", time?: number): Value {
    const utc = fmt[0] === "!";
    if (utc) fmt = fmt.slice(1);
    const raw = time === undefined ? new Date() : new Date(time * 1000);
    // Shift so that the UTC getters below give the wanted zone.
    const d = utc ? raw : new Date(raw.getTime() - raw.getTimezoneOffset() * 60000);
    const p = (n: number, w = 2) => String(n).padStart(w, "0");
    const yday = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1;
    if (fmt.startsWith("*t")) return new LuaTable([], [
      ["year", d.getUTCFullYear()], ["month", d.getUTCMonth() + 1], ["day", d.getUTCDate()], ["hour", d.getUTCHours()],
      ["min", d.getUTCMinutes()], ["sec", d.getUTCSeconds()], ["wday", d.getUTCDay() + 1], ["yday", yday], ["isdst", false]]);
    const [day, month] = [d.toLocaleString("en", { weekday: "long", timeZone: "UTC" }), d.toLocaleString("en", { month: "long", timeZone: "UTC" })];
    const map: Record<string, () => string> = {
      Y: () => String(d.getUTCFullYear()), y: () => p(d.getUTCFullYear() % 100), m: () => p(d.getUTCMonth() + 1), d: () => p(d.getUTCDate()),
      H: () => p(d.getUTCHours()), I: () => p(d.getUTCHours() % 12 || 12), M: () => p(d.getUTCMinutes()), S: () => p(d.getUTCSeconds()),
      p: () => (d.getUTCHours() < 12 ? "AM" : "PM"), A: () => day, a: () => day.slice(0, 3), B: () => month, b: () => month.slice(0, 3),
      j: () => p(yday, 3), w: () => String(d.getUTCDay()), "%": () => "%", c: () => expand("%a %b %d %H:%M:%S %Y"),
      x: () => expand("%m/%d/%y"), X: () => expand("%H:%M:%S"), F: () => expand("%Y-%m-%d"), T: () => expand("%H:%M:%S"),
    };
    const expand = (s: string): string => s.replace(/%(.)/g, (all, c: string) => map[c]?.() ?? all);
    return expand(fmt);
  }

  vectorLike.set("__index", lua("vector fields", (t: LuaTable, k: Value) => {
    const i = typeof k === "string" && k.length === 1 ? "xyzw".indexOf(k) : -1;
    return i >= 0 ? t.arr[i] : undefined;
  }));

  // ----------------------------------------------------------------- modules
  const loaded = new Map<string, Value>();
  function* require(name: string): Generator<any, Value[], any> {
    if (loaded.has(name)) return [loaded.get(name)];
    if (name === "glm") return [glm];
    const path = `${name.replace(/^Ox\./, "modules.").replace(/^@ox_lib\./, "").replaceAll(".", "/")}.lua`;
    const m = modules[path];
    if (!m) throw new LuaError(`module '${name}' not found\n\tno file '${path}'`);
    const r = call(m($, E), []);
    const v = (Array.isArray(r) ? r : yield* r)[0] ?? true;
    if (!loaded.has(name)) loaded.set(name, v);
    return [loaded.get(name)];
  }
  E.set("require", luaMulti("require", require));

  // Anything not defined above is looked up as a native.
  const cached = new Map<string, Value>();
  const env = new LuaTable();
  env.set("__index", lua("globals", (_: LuaTable, k: Value) => {
    if (k === "source") return host.source ?? "";
    if (cached.has(k)) return cached.get(k);
    const f = typeof k === "string" && /^[A-Z]/.test(k) ? host[k] : undefined;
    if (typeof f !== "function" || /^(Object|Array|Map|Set|Date|Promise|Error|Symbol|Proxy|Number|String|Boolean|Function|RegExp)$/.test(k)) return undefined;
    const wrapped = f.$g ? f : native(k, f);
    cached.set(k, wrapped);
    return wrapped;
  }));
  E.mt = env;

  function* close(v: Value, err: Value): Generator<any, void, any> {
    if (!truthy(v)) return;
    const h = metamethod(v, "__close");
    if (h === undefined) throw new LuaError("variable got a non-closable value");
    const r = call(h, [v, err === undefined ? undefined : errorValue(err)]);
    if (!Array.isArray(r)) yield* r;
  }

  const $ = {
    E, none, fn: define, sync: define, call, get, set, truthy, eq, concat, len, close, tostring, type, thread, run, load, lib, lua, luaMulti,
    get origin() { return origin; },
    modules, foreign,
    table: (arr?: Value[], pairs?: [Value, Value][]) => {
      if (!pairs) return new LuaTable(arr);
      const t = new LuaTable([], pairs.filter((p) => p[1] !== undefined));
      arr!.forEach((v, i) => { if (v !== undefined) t.set(i + 1, v); });
      return t;
    },
    global: (e: LuaTable, k: string) => { const v = e.get(k); return v !== undefined ? v : e.mt ? get(e, k) : undefined; },
    num: (v: Value) => { const n = tonumber(v); if (n === undefined) throw new LuaError("'for' value must be a number"); return n; },
    step: (v: Value) => { const n = tonumber(v); if (!n) throw new LuaError(n === 0 ? "'for' step is zero" : "'for' step must be a number"); return n; },
    lt: (a: Value, b: Value) => compare("__lt", a, b), le: (a: Value, b: Value) => compare("__le", a, b),
    gt: (a: Value, b: Value) => compare("__lt", b, a), ge: (a: Value, b: Value) => compare("__le", b, a),
    add: arith("__add", (a, b) => a + b), sub: arith("__sub", (a, b) => a - b), mul: arith("__mul", (a, b) => a * b),
    div: arith("__div", (a, b) => a / b), idiv: arith("__idiv", (a, b) => Math.floor(a / b)),
    mod: arith("__mod", (a, b) => { if (b === Infinity) return a >= 0 ? a : b; const r = a % b; return r !== 0 && r < 0 !== b < 0 ? r + b : r; }),
    pow: arith("__pow", (a, b) => a ** b),
    unm: (a: Value) => {
      if (typeof a === "number") return -a;
      if (a instanceof Vec) return a.map((n) => -n);
      const h = metamethod(a, "__unm");
      return h !== undefined ? callSync(h, a) : -num(a);
    },
    band: bit("__band", (a, b) => a & b), bor: bit("__bor", (a, b) => a | b), bxor: bit("__bxor", (a, b) => a ^ b),
    shl: bit("__shl", (a, b) => shift(a, b)), shr: bit("__shr", (a, b) => shift(a, -b)),
    bnot: (a: Value) => Number(~int(a)),
  };
  return $;
}
export { isIter };
