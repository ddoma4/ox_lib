export type Token = {
  t: "name" | "kw" | "num" | "str" | "hash" | "op" | "eof";
  v: string;
  n?: number;
  line: number;
};

const KEYWORDS = new Set(
  "and break do else elseif end false for function goto if in local nil not or repeat return then true until while".split(" "),
);

// Longest first, so that `..=` is not read as `..` and `=`.
const OPS = (
  "... <<= >>= //= ..= :: == ~= <= >= << >> // .. += -= *= /= |= &= ^= ?. ?[ " +
  "+ - * / % ^ # & ~ | < > = ( ) { } [ ] ; : , ."
).split(" ");

const ESCAPES: Record<string, string> = {
  n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", f: "\f", v: "\v", "\\": "\\", '"': '"', "'": "'", "\n": "\n",
};

export class LuaSyntaxError extends Error {
  constructor(message: string, chunk: string, line: number) {
    super(`${chunk}:${line}: ${message}`);
    this.name = "LuaSyntaxError";
  }
}

export function lex(src: string, chunk = "chunk"): Token[] {
  const out: Token[] = [];
  let i = 0;
  let line = 1;
  const fail = (m: string): never => {
    throw new LuaSyntaxError(m, chunk, line);
  };
  const push = (t: Token["t"], v: string, n?: number, at = line) => {
    const token: Token = { t, v, line: at };
    if (n !== undefined) token.n = n;
    out.push(token);
  };

  src = src.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (src[0] === "#") while (i < src.length && src[i] !== "\n") i++;

  const longBracket = (): string | null => {
    const m = /^\[(=*)\[/.exec(src.slice(i, i + 64));
    if (!m) return null;
    const close = `]${m[1]}]`;
    let start = i + m[0].length;
    if (src[start] === "\n") start++, line++;
    const end = src.indexOf(close, start);
    if (end < 0) return fail("unfinished long string or comment");
    const body = src.slice(start, end);
    for (const c of body) if (c === "\n") line++;
    i = end + close.length;
    return body;
  };

  while (i < src.length) {
    const c = src[i]!;
    if (c === "\n") { line++; i++; continue; }
    if (c === " " || c === "\t" || c === "\f" || c === "\v") { i++; continue; }

    if (c === "-" && src[i + 1] === "-") {
      i += 2;
      if (src[i] === "[" && longBracket() !== null) continue;
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    // CfxLua also accepts C-style block comments.
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) fail("unfinished comment");
      for (const x of src.slice(i, end)) if (x === "\n") line++;
      i = end + 2;
      continue;
    }

    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < src.length && /\w/.test(src[j]!)) j++;
      const v = src.slice(i, j);
      push(KEYWORDS.has(v) ? "kw" : "name", v);
      i = j;
      continue;
    }

    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^(0[xX][0-9a-fA-F]*(?:\.[0-9a-fA-F]*)?(?:[pP][+-]?\d+)?|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(src.slice(i, i + 80))!;
      i += m[0].length;
      push("num", m[0], parseLuaNumber(m[0])!);
      continue;
    }

    if (c === "`") {
      const end = src.indexOf("`", i + 1);
      if (end < 0) fail("unfinished hash literal");
      push("hash", src.slice(i + 1, end), joaat(src.slice(i + 1, end)));
      i = end + 1;
      continue;
    }

    if (c === '"' || c === "'") {
      const at = line;
      let s = "";
      i++;
      while (src[i] !== c) {
        if (i >= src.length || src[i] === "\n") fail("unfinished string");
        if (src[i] !== "\\") { s += src[i++]; continue; }
        const e = src[++i]!;
        if (e in ESCAPES) { if (e === "\n") line++; s += ESCAPES[e]; i++; }
        else if (e === "x") { s += String.fromCharCode(parseInt(src.slice(i + 1, i + 3), 16)); i += 3; }
        else if (e === "z") { i++; while (/\s/.test(src[i] ?? "")) { if (src[i] === "\n") line++; i++; } }
        else if (e === "u") { const end = src.indexOf("}", i); s += String.fromCodePoint(parseInt(src.slice(i + 2, end), 16)); i = end + 1; }
        else if (/\d/.test(e)) { const m = /^\d{1,3}/.exec(src.slice(i, i + 3))!; s += String.fromCharCode(+m[0]); i += m[0].length; }
        else fail(`invalid escape sequence '\\${e}'`);
      }
      i++;
      push("str", s, undefined, at);
      continue;
    }

    if (c === "[") {
      const at = line;
      const body = longBracket();
      if (body !== null) { push("str", body, undefined, at); continue; }
    }

    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) return fail(`unexpected symbol near '${c}'`);
    push("op", op);
    i += op.length;
  }
  push("eof", "<eof>");
  return out;
}

export function parseLuaNumber(s: string): number | undefined {
  s = s.trim();
  const hex = /^([+-]?)0x([0-9a-f]*)(?:\.([0-9a-f]*))?(?:p([+-]?\d+))?$/i.exec(s);
  if (hex && (hex[2] || hex[3])) {
    const frac = hex[3] ?? "";
    let v = 0;
    for (const d of hex[2]! + frac) v = v * 16 + parseInt(d, 16);
    v *= 2 ** (Number(hex[4] ?? 0) - 4 * frac.length);
    return hex[1] === "-" ? -v : v;
  }
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return Number(s);
  return undefined;
}

/** UTF-8 bytes of a string, without TextEncoder (not available in the FiveM JS runtime). */
function utf8Bytes(str: string): number[] {
  const out: number[] = [];
  for (const ch of str) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/** Signed 32-bit Jenkins one-at-a-time hash: the value of a CfxLua hash literal. */
export function joaat(str: string): number {
  let h = 0;
  for (const b of utf8Bytes(str.toLowerCase())) {
    h = (h + b) | 0;
    h = (h + (h << 10)) | 0;
    h ^= h >>> 6;
  }
  h = (h + (h << 3)) | 0;
  h ^= h >>> 11;
  return (h + (h << 15)) | 0;
}
