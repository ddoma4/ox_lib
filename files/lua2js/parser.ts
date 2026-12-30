import { lex, LuaSyntaxError, type Token } from "./lexer.ts";

export type Expr =
  | { k: "nil" } | { k: "true" } | { k: "false" } | { k: "vararg" }
  | { k: "num"; v: number } | { k: "str"; v: string }
  | { k: "name"; v: string }
  | { k: "index"; o: Expr; i: Expr; safe?: boolean }
  | { k: "call"; f: Expr; a: Expr[]; line: number }
  | { k: "method"; o: Expr; m: string; a: Expr[]; line: number; safe?: boolean }
  | { k: "fn"; p: string[]; va: boolean; b: Stat[]; name?: string }
  | { k: "bin"; op: string; l: Expr; r: Expr }
  | { k: "un"; op: string; e: Expr }
  | { k: "paren"; e: Expr }
  | { k: "table"; items: { key?: Expr; value: Expr }[] };

export type Stat =
  | { k: "local"; names: string[]; attribs: (string | undefined)[]; v: Expr[] }
  | { k: "assign"; t: Expr[]; v: Expr[] }
  | { k: "compound"; t: Expr; op: string; v: Expr }
  | { k: "expr"; e: Expr }
  | { k: "do"; b: Stat[] }
  | { k: "while"; c: Expr; b: Stat[] }
  | { k: "repeat"; c: Expr; b: Stat[] }
  | { k: "if"; arms: { c: Expr; b: Stat[] }[]; e?: Stat[] }
  | { k: "fornum"; v: string; a: Expr; z: Expr; s?: Expr; b: Stat[] }
  | { k: "forin"; names: string[]; e: Expr[]; b: Stat[] }
  | { k: "localfn"; n: string; f: Expr }
  | { k: "return"; v: Expr[] }
  | { k: "break" } | { k: "goto"; l: string } | { k: "label"; l: string };

// [left, right] binding powers from the Lua 5.4 manual.
const BIN: Record<string, [number, number]> = {
  or: [1, 1], and: [2, 2],
  "<": [3, 3], ">": [3, 3], "<=": [3, 3], ">=": [3, 3], "~=": [3, 3], "==": [3, 3],
  "|": [4, 4], "~": [5, 5], "&": [6, 6], "<<": [7, 7], ">>": [7, 7], "..": [9, 8],
  "+": [10, 10], "-": [10, 10], "*": [11, 11], "/": [11, 11], "//": [11, 11], "%": [11, 11], "^": [14, 13],
};
const UNARY = 12;
const COMPOUND = new Set(["+=", "-=", "*=", "/=", "//=", "..=", "|=", "&=", "^=", "<<=", ">>="]);

export function parse(src: string, chunk = "chunk"): Stat[] {
  const toks = lex(src, chunk);
  let p = 0;
  const tok = () => toks[p]!;
  const fail = (m: string, t: Token = tok()): never => {
    throw new LuaSyntaxError(`${m} near '${t.v}'`, chunk, t.line);
  };
  const is = (v: string) => (tok().t === "op" || tok().t === "kw") && tok().v === v;
  const eat = (v: string) => (is(v) ? (p++, true) : false);
  const need = (v: string) => { if (!eat(v)) fail(`'${v}' expected`); };
  const name = (): string => (tok().t === "name" ? toks[p++]!.v : fail("<name> expected"));

  const block = (): Stat[] => {
    const out: Stat[] = [];
    while (tok().t !== "eof" && !["end", "else", "elseif", "until"].some(is)) {
      if (eat(";")) continue;
      if (eat("return")) {
        const v = tok().t === "eof" || [";", "end", "else", "elseif", "until"].some(is) ? [] : exprs();
        eat(";");
        out.push({ k: "return", v });
        if (tok().t !== "eof" && !["end", "else", "elseif", "until"].some(is)) fail("'end' expected");
        break;
      }
      out.push(stat());
    }
    return out;
  };

  const body = (self: boolean, fname?: string): Expr => {
    const params: string[] = self ? ["self"] : [];
    let va = false;
    need("(");
    while (!is(")")) {
      if (eat("...")) { va = true; break; }
      params.push(name());
      if (!eat(",")) break;
    }
    need(")");
    const b = block();
    need("end");
    const fn: Expr = { k: "fn", p: params, va, b };
    if (fname) fn.name = fname;
    return fn;
  };

  const stat = (): Stat => {
    if (eat("if")) {
      const arms = [{ c: expr(), b: (need("then"), block()) }];
      let e: Stat[] | undefined;
      for (;;) {
        if (eat("elseif")) arms.push({ c: expr(), b: (need("then"), block()) });
        else if (eat("else")) { e = block(); need("end"); break; }
        else { need("end"); break; }
      }
      return e ? { k: "if", arms, e } : { k: "if", arms };
    }
    if (eat("while")) { const c = expr(); need("do"); const b = block(); need("end"); return { k: "while", c, b }; }
    if (eat("do")) { const b = block(); need("end"); return { k: "do", b }; }
    if (eat("repeat")) { const b = block(); need("until"); return { k: "repeat", b, c: expr() }; }
    if (eat("break")) return { k: "break" };
    if (eat("goto")) return { k: "goto", l: name() };
    if (eat("::")) { const l = name(); need("::"); return { k: "label", l }; }
    if (eat("for")) {
      const names = [name()];
      if (eat("=")) {
        const a = expr(); need(",");
        const z = expr();
        const s = eat(",") ? expr() : undefined;
        need("do"); const b = block(); need("end");
        return s ? { k: "fornum", v: names[0]!, a, z, s, b } : { k: "fornum", v: names[0]!, a, z, b };
      }
      while (eat(",")) names.push(name());
      need("in");
      const e = exprs();
      need("do"); const b = block(); need("end");
      return { k: "forin", names, e, b };
    }
    if (eat("function")) {
      let full = name();
      let t: Expr = { k: "name", v: full };
      let self = false;
      while (is(".") || is(":")) {
        self = toks[p++]!.v === ":";
        const n = name();
        full += (self ? ":" : ".") + n;
        t = { k: "index", o: t, i: { k: "str", v: n } };
        if (self) break;
      }
      return { k: "assign", t: [t], v: [body(self, full)] };
    }
    if (eat("local")) {
      if (eat("function")) { const n = name(); return { k: "localfn", n, f: body(false, n) }; }
      const names: string[] = [];
      const attribs: (string | undefined)[] = [];
      do {
        names.push(name());
        if (eat("<")) { attribs.push(name()); need(">"); } else attribs.push(undefined);
      } while (eat(","));
      return { k: "local", names, attribs, v: eat("=") ? exprs() : [] };
    }

    const start = tok();
    const e = suffixed();
    if (tok().t === "op" && COMPOUND.has(tok().v)) {
      const op = toks[p++]!.v.slice(0, -1);
      assignable(e, start);
      return { k: "compound", t: e, op, v: expr() };
    }
    if (is("=") || is(",")) {
      const t = [e];
      while (eat(",")) t.push(suffixed());
      need("=");
      t.forEach((x) => assignable(x, start));
      return { k: "assign", t, v: exprs() };
    }
    if (e.k !== "call" && e.k !== "method") fail("syntax error", start);
    return { k: "expr", e };
  };
  const assignable = (e: Expr, at: Token) => {
    if (e.k !== "name" && e.k !== "index") fail("cannot assign", at);
  };

  const exprs = (): Expr[] => { const out = [expr()]; while (eat(",")) out.push(expr()); return out; };

  const expr = (min = 0): Expr => {
    let l: Expr;
    const t = tok();
    if ((t.t === "op" && ["-", "#", "~"].includes(t.v)) || (t.t === "kw" && t.v === "not")) {
      p++;
      l = { k: "un", op: t.v, e: expr(UNARY) };
    } else l = simple();
    for (;;) {
      const o = tok();
      const bp = o.t === "op" || o.t === "kw" ? BIN[o.v] : undefined;
      if (!bp || bp[0] <= min) return l;
      p++;
      l = { k: "bin", op: o.v, l, r: expr(bp[1]) };
    }
  };

  const simple = (): Expr => {
    const t = tok();
    if (t.t === "num" || t.t === "hash") { p++; return { k: "num", v: t.n! }; }
    if (t.t === "str") { p++; return { k: "str", v: t.v }; }
    if (eat("nil")) return { k: "nil" };
    if (eat("true")) return { k: "true" };
    if (eat("false")) return { k: "false" };
    if (eat("...")) return { k: "vararg" };
    if (is("{")) return table();
    if (eat("function")) return body(false);
    return suffixed();
  };

  const table = (): Expr => {
    need("{");
    const items: { key?: Expr; value: Expr }[] = [];
    while (!is("}")) {
      if (eat("[")) { const key = expr(); need("]"); need("="); items.push({ key, value: expr() }); }
      else if (tok().t === "name" && toks[p + 1]!.t === "op" && toks[p + 1]!.v === "=") {
        const key: Expr = { k: "str", v: name() };
        p++;
        items.push({ key, value: expr() });
      } else if (is(".") && toks[p + 1]!.t === "name") {
        // CfxLua set constructor: { .a, .b }
        p++;
        items.push({ key: { k: "str", v: name() }, value: { k: "true" } });
      } else items.push({ value: expr() });
      if (!eat(",") && !eat(";")) break;
    }
    need("}");
    return { k: "table", items };
  };

  const args = (): Expr[] => {
    if (tok().t === "str") return [{ k: "str", v: toks[p++]!.v }];
    if (is("{")) return [table()];
    need("(");
    const a = is(")") ? [] : exprs();
    need(")");
    return a;
  };

  const suffixed = (): Expr => {
    let e: Expr;
    if (eat("(")) { const x = expr(); need(")"); e = { k: "paren", e: x }; }
    else e = { k: "name", v: name() };
    for (;;) {
      const line = tok().line;
      if (eat(".")) e = { k: "index", o: e, i: { k: "str", v: name() } };
      else if (eat("?.")) e = { k: "index", o: e, i: { k: "str", v: name() }, safe: true };
      else if (eat("[")) { const i = expr(); need("]"); e = { k: "index", o: e, i }; }
      else if (eat("?[")) { const i = expr(); need("]"); e = { k: "index", o: e, i, safe: true }; }
      else if (eat(":")) { const m = name(); e = { k: "method", o: e, m, a: args(), line }; }
      else if (is("(") || is("{") || tok().t === "str") e = { k: "call", f: e, a: args(), line };
      else return e;
    }
  };

  const out = block();
  if (tok().t !== "eof") fail("'<eof>' expected");
  return out;
}
