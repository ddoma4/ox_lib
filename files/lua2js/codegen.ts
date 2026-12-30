import { parse, type Expr, type Stat } from "./parser.ts";

/*
 * Every Lua function that calls anything becomes a generator, so Wait and
 * Citizen.Await can suspend at any depth. A call evaluates to an array of
 * return values straight away, or to an iterator that is delegated to.
 */
interface Fn {
  temps: string[];
  calls: boolean;
  vararg: boolean;
}

const ARITH: Record<string, string> = {
  "+": "add", "-": "sub", "*": "mul", "/": "div", "//": "idiv", "%": "mod", "^": "pow", "..": "concat",
  "&": "band", "|": "bor", "~": "bxor", "<<": "shl", ">>": "shr",
};

/** Compiles Lua source to a JS expression: `($, E) => luaFunction`. */
export function compile(src: string, chunk: string): string {
  const ast = parse(src, chunk);
  const scopes: Map<string, string>[] = [];
  const fns: Fn[] = [];
  let id = 0;
  const str = JSON.stringify;
  const fn = () => fns[fns.length - 1]!;
  const temp = () => { const t = `t$${++id}`; fn().temps.push(t); return t; };
  const declare = (n: string) => { const v = `${n}$${++id}`; scopes[scopes.length - 1]!.set(n, v); return v; };
  const lookup = (n: string) => {
    for (let i = scopes.length - 1; i >= 0; i--) { const v = scopes[i]!.get(n); if (v) return v; }
    return undefined;
  };
  const scoped = <T>(f: () => T): T => { scopes.push(new Map()); try { return f(); } finally { scopes.pop(); } };

  const isMulti = (e: Expr | undefined) => !!e && (e.k === "call" || e.k === "method" || e.k === "vararg");

  const multi = (e: Expr): string => {
    if (e.k === "vararg") {
      if (!fn().vararg) throw new SyntaxError(`${chunk}: cannot use '...' outside a vararg function`);
      return "va$";
    }
    if (e.k === "call") return invoke(expr(e.f), list(e.a), e.line);
    if (e.k === "method") {
      const o = temp();
      const obj = `(${o}=${expr(e.o)})`;
      const last = e.a[e.a.length - 1];
      const args = isMulti(last)
        ? `[${[o, ...e.a.slice(0, -1).map(expr), `...${multi(last!)}`].join(",")}]`
        : `[${[o, ...e.a.map(expr)].join(",")}]`;
      return invoke(`$.get(${obj},${str(e.m)})`, args, e.line, e.m);
    }
    throw new Error("not a multi-value expression");
  };

  const describe = (e: Expr): string =>
    e.k === "name" ? e.v : e.k === "index" && e.i.k === "str" ? e.i.v : "?";
  const invoke = (f: string, args: string, line: number, label?: string) => {
    fn().calls = true;
    const t = temp();
    return `(A(${t}=$.call(${f},${args},${line}${label ? `,${str(label)}` : ""}))?${t}:yield* ${t})`;
  };

  /** An expression list as a JS array. */
  const list = (es: Expr[]): string => {
    if (!es.length) return "$.none";
    const last = es[es.length - 1]!;
    if (!isMulti(last)) return `[${es.map(expr).join(",")}]`;
    if (es.length === 1) return multi(last);
    return `[${es.slice(0, -1).map(expr).join(",")},...${multi(last)}]`;
  };

  const literal = (e: Expr) => ["nil", "true", "false", "num", "str"].includes(e.k);

  const isBool = (e: Expr): boolean =>
    e.k === "true" || e.k === "false" || (e.k === "un" && e.op === "not") ||
    (e.k === "bin" && ["==", "~=", "<", "<=", ">", ">="].includes(e.op)) || (e.k === "paren" && isBool(e.e));

  /** A JS boolean with Lua truthiness: only nil and false are falsy. */
  const cond = (e: Expr): string => {
    if (e.k === "paren") return cond(e.e);
    if (e.k === "bin" && e.op === "and") return `(${cond(e.l)}&&${cond(e.r)})`;
    if (e.k === "bin" && e.op === "or") return `(${cond(e.l)}||${cond(e.r)})`;
    return isBool(e) ? expr(e) : `$.truthy(${expr(e)})`;
  };

  const expr = (e: Expr): string => {
    switch (e.k) {
      case "nil": return "undefined";
      case "true": case "false": return e.k;
      case "num": return Number.isFinite(e.v) ? (e.v < 0 ? `(${e.v})` : String(e.v)) : "Infinity";
      case "str": return str(e.v).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
      case "name": return lookup(e.v) ?? (e.v === "_ENV" ? "E" : `$.global(E,${str(e.v)})`);
      case "paren": return expr(e.e);
      case "vararg": case "call": case "method": return `${multi(e)}[0]`;
      case "index": {
        if (!e.safe) return `$.get(${expr(e.o)},${expr(e.i)},${str(describe(e.o))})`;
        const t = temp();
        return `((${t}=${expr(e.o)})===undefined?undefined:$.get(${t},${expr(e.i)}))`;
      }
      case "fn": return func(e.p, e.va, e.b, e.name);
      case "table": return table(e.items);
      case "un": {
        if (e.op === "not") return `!${cond(e.e)}`;
        if (e.op === "-") return e.e.k === "num" ? `(-${e.e.v})` : `$.unm(${expr(e.e)})`;
        return e.op === "#" ? `$.len(${expr(e.e)})` : `$.bnot(${expr(e.e)})`;
      }
      case "bin": {
        if (e.op === "and" || e.op === "or") {
          const t = temp();
          const l = `${t}=${expr(e.l)}`;
          return e.op === "and" ? `($.truthy(${l})?${expr(e.r)}:${t})` : `($.truthy(${l})?${t}:${expr(e.r)})`;
        }
        const l = expr(e.l);
        const r = expr(e.r);
        switch (e.op) {
          case "==": return literal(e.l) || literal(e.r) ? `(${l}===${r})` : `$.eq(${l},${r})`;
          case "~=": return literal(e.l) || literal(e.r) ? `(${l}!==${r})` : `!$.eq(${l},${r})`;
          case "<": return `$.lt(${l},${r})`;
          case "<=": return `$.le(${l},${r})`;
          // Operands stay in source order.
          case ">": return `$.gt(${l},${r})`;
          case ">=": return `$.ge(${l},${r})`;
        }
        return `$.${ARITH[e.op]}(${l},${r})`;
      }
    }
  };

  const table = (items: { key?: Expr; value: Expr }[]): string => {
    if (!items.length) return "$.table()";
    const pos: string[] = [];
    const keyed: string[] = [];
    items.forEach((it, i) => {
      if (it.key) keyed.push(`[${expr(it.key)},${expr(it.value)}]`);
      else pos.push(i === items.length - 1 && isMulti(it.value) ? `...${multi(it.value)}` : expr(it.value));
    });
    return keyed.length ? `$.table([${pos.join(",")}],[${keyed.join(",")}])` : `$.table([${pos.join(",")}])`;
  };

  const func = (params: string[], va: boolean, b: Stat[], name = "anonymous"): string => {
    fns.push({ temps: [], calls: false, vararg: va });
    const code = scoped(() => {
      const head = params.map((p, i) => `let ${declare(p)}=a$[${i}];`).join("");
      return `${head}${va ? `const va$=a$.slice(${params.length});` : ""}${block(b)}`;
    });
    const f = fns.pop()!;
    const temps = f.temps.length ? `let ${f.temps.join(",")};` : "";
    return `$.${f.calls ? "fn" : "sync"}(function${f.calls ? "*" : ""}(a$){${temps}${code}return $.none;},${str(name)})`;
  };

  const store = (t: Expr, v: string): string => {
    if (t.k === "name") {
      const local = lookup(t.v);
      return local ? `${local}=${v};` : `$.set(E,${str(t.v)},${v});`;
    }
    if (t.k !== "index") throw new Error("cannot assign");
    return `$.set(${expr(t.o)},${expr(t.i)},${v}${origin(t.o)});`;
  };
  // lib.* assignments carry their file, which decides whether they are exported.
  const origin = (o: Expr) => (o.k === "name" && o.v === "lib" && !lookup("lib") ? ",chunk$" : "");

  const block = (b: Stat[]): string => scoped(() => stats(b));

  const stats = (b: Stat[]): string => {
    let out = "";
    for (let i = b.length - 1; i >= 0; i--) {
      const s = b[i]!;
      if (s.k !== "label") continue;
      const before = b.slice(0, i);
      const after = b.slice(i + 1);
      if (after.length && before.some((x) => x.k === "local" || x.k === "localfn"))
        throw new SyntaxError(`${chunk}: label '${s.l}' must end its block when the block declares locals`);
      return `L$${s.l}:{${stats(before)}}${stats(after)}`;
    }
    for (let i = 0; i < b.length; i++) {
      const s = b[i]!;
      if (s.k === "local" && s.attribs.includes("close")) {
        out += stat(s);
        const v = lookup(s.names[s.attribs.indexOf("close")]!)!;
        const err = `e$${++id}`;
        fn().calls = true;
        return `${out}let ${err};try{${stats(b.slice(i + 1))}}catch(e){${err}=e;throw e;}finally{yield* $.close(${v},${err});}`;
      }
      out += stat(s);
      if (s.k === "return" || s.k === "break" || s.k === "goto") break;
    }
    return out;
  };

  const stat = (s: Stat): string => {
    switch (s.k) {
      case "local": {
        const last = s.v[s.v.length - 1];
        if (s.names.length > 1 && isMulti(last)) {
          const values = list(s.v);
          const t = temp();
          return `${t}=${values};${s.names.map((n, i) => `let ${declare(n)}=${t}[${i}];`).join("")}`;
        }
        // All values are evaluated before any name comes into scope.
        const values = s.v.map(expr);
        const extra = values.slice(s.names.length).map((v) => `${v};`).join("");
        return s.names.map((n, i) => `let ${declare(n)}=${values[i] ?? "undefined"};`).join("") + extra;
      }
      case "localfn": { const v = declare(s.n); return `let ${v};${v}=${expr(s.f)};`; }
      case "assign": {
        if (s.t.length === 1 && s.v.length === 1) return store(s.t[0]!, expr(s.v[0]!));
        let pre = "";
        const targets = s.t.map((t): Expr | [string, string, string] => {
          if (t.k !== "index") return t;
          const o = temp();
          const k = temp();
          pre += `${o}=${expr(t.o)};${k}=${expr(t.i)};`;
          return [o, k, origin(t.o)];
        });
        const vals = temp();
        pre += `${vals}=${list(s.v)};`;
        return pre + targets
          .map((t, i) => (Array.isArray(t) ? `$.set(${t[0]},${t[1]},${vals}[${i}]${t[2]});` : store(t, `${vals}[${i}]`)))
          .join("");
      }
      case "compound": {
        const op = ARITH[s.op]!;
        if (s.t.k === "name") return store(s.t, `$.${op}(${expr(s.t)},${expr(s.v)})`);
        if (s.t.k !== "index") throw new Error("cannot assign");
        const o = temp();
        const k = temp();
        return `${o}=${expr(s.t.o)};${k}=${expr(s.t.i)};$.set(${o},${k},$.${op}($.get(${o},${k}),${expr(s.v)}));`;
      }
      case "expr": return `${multi(s.e)};`;
      case "do": return `{${block(s.b)}}`;
      case "while": return `while(${cond(s.c)}){${block(s.b)}}`;
      case "repeat": return scoped(() => `while(true){${stats(s.b)}if(${cond(s.c)})break;}`);
      case "if": return s.arms.map((a) => `if(${cond(a.c)}){${block(a.b)}}`).join("else ") + (s.e ? `else{${block(s.e)}}` : "");
      case "fornum": {
        const i = `i$${++id}`, z = `z$${id}`, st = `s$${id}`;
        const step = s.s ? expr(s.s) : "1";
        const test = /^\(?-?[\d.]+\)?$/.test(step)
          ? step.includes("-") ? `${i}>=${z}` : `${i}<=${z}`
          : `(${st}>0?${i}<=${z}:${i}>=${z})`;
        const head = `let ${i}=$.num(${expr(s.a)}),${z}=$.num(${expr(s.z)}),${st}=$.step(${step});${test};${i}+=${st}`;
        return scoped(() => `for(${head}){let ${declare(s.v)}=${i};${block(s.b)}}`);
      }
      case "forin": {
        const init = temp();
        const f = `f$${++id}`, st = `s$${id}`, c = `c$${id}`, r = `r$${id}`;
        fn().calls = true;
        return `${init}=${list(s.e)};{const ${f}=${init}[0],${st}=${init}[1];let ${c}=${init}[2];while(true){` +
          `let ${r}=$.call(${f},[${st},${c}],0,"for iterator");if(!A(${r}))${r}=yield* ${r};${c}=${r}[0];if(${c}===undefined)break;` +
          scoped(() => `${s.names.map((n, i) => `let ${declare(n)}=${r}[${i}];`).join("")}${block(s.b)}`) + `}}`;
      }
      case "return": return `return ${list(s.v)};`;
      case "break": return "break;";
      case "goto": return `break L$${s.l};`;
      case "label": return "";
    }
  };

  const main = func([], true, ast, chunk);
  return `($,E)=>{const A=Array.isArray,chunk$=${str(chunk)};return ${main};}`;
}

/** Names read as globals; used to collect the natives a build needs. */
export function globals(src: string): Set<string> {
  const out = new Set<string>();
  for (const m of compile(src, "scan").matchAll(/\$\.global\(E,"(\w+)"\)/g)) out.add(m[1]!);
  return out;
}
