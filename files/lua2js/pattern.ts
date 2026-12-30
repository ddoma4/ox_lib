/* Lua 5.4 pattern matching, ported from lstrlib.c. */
const ESC = "%";
type Capture = { s: number; len: number };
const POSITION = -2;
const UNCLOSED = -1;

const classes: Record<string, RegExp> = {
  a: /[A-Za-z]/, c: /[\x00-\x1f\x7f]/, d: /[0-9]/, g: /[\x21-\x7e]/, l: /[a-z]/,
  p: /[!-/:-@[-`{-~]/, s: /[ \t-\r]/, u: /[A-Z]/, w: /[A-Za-z0-9]/, x: /[0-9A-Fa-f]/,
};

function single(c: string, cl: string): boolean {
  const re = classes[cl.toLowerCase()];
  if (!re) return cl === c;
  return re.test(c) === (cl === cl.toLowerCase());
}

class Matcher {
  caps: Capture[] = [];
  depth = 0;
  constructor(public s: string, public p: string) {}

  classEnd(p: number): number {
    if (p >= this.p.length) throw new Error("malformed pattern (ends with '%')");
    const c = this.p[p++];
    if (c === ESC) {
      if (p >= this.p.length) throw new Error("malformed pattern (ends with '%')");
      return p + 1;
    }
    if (c === "[") {
      if (this.p[p] === "^") p++;
      do {
        if (p >= this.p.length) throw new Error("malformed pattern (missing ']')");
        if (this.p[p++] === ESC) p++;
      } while (this.p[p] !== "]");
      return p + 1;
    }
    return p;
  }

  set(c: string, p: number, end: number): boolean {
    let sig = true;
    if (this.p[p + 1] === "^") { sig = false; p++; }
    while (++p < end) {
      if (this.p[p] === ESC) { if (single(c, this.p[++p]!)) return sig; }
      else if (this.p[p + 1] === "-" && p + 2 < end) {
        p += 2;
        if (this.p[p - 2]! <= c && c <= this.p[p]!) return sig;
      } else if (this.p[p] === c) return sig;
    }
    return !sig;
  }

  one(s: number, p: number, ep: number): boolean {
    if (s >= this.s.length) return false;
    const c = this.s[s]!;
    switch (this.p[p]) {
      case ".": return true;
      case ESC: return single(c, this.p[p + 1]!);
      case "[": return this.set(c, p, ep - 1);
      default: return this.p[p] === c;
    }
  }

  match(s: number, p: number): number {
    if (++this.depth > 200) throw new Error("pattern too complex");
    try {
      for (;;) {
        if (p >= this.p.length) return s;
        switch (this.p[p]) {
          case "(": {
            const position = this.p[p + 1] === ")";
            this.caps.push({ s, len: position ? POSITION : UNCLOSED });
            const r = this.match(s, p + (position ? 2 : 1));
            if (r < 0) this.caps.pop();
            return r;
          }
          case ")": {
            const i = this.caps.findLastIndex((c) => c.len === UNCLOSED);
            if (i < 0) throw new Error("invalid pattern capture");
            this.caps[i]!.len = s - this.caps[i]!.s;
            const r = this.match(s, p + 1);
            if (r < 0) this.caps[i]!.len = UNCLOSED;
            return r;
          }
          case "$":
            if (p + 1 === this.p.length) return s === this.s.length ? s : -1;
            break;
          case ESC: {
            const n = this.p[p + 1];
            if (n === "b") {
              if (this.s[s] !== this.p[p + 2]) return -1;
              let count = 1, i = s + 1;
              for (; i < this.s.length; i++) {
                if (this.s[i] === this.p[p + 3]) { if (--count === 0) break; }
                else if (this.s[i] === this.p[p + 2]) count++;
              }
              if (i >= this.s.length) return -1;
              s = i + 1; p += 4;
              continue;
            }
            if (n === "f") {
              p += 2;
              const ep = this.classEnd(p);
              if (this.set(this.s[s - 1] ?? "\0", p, ep - 1) || !this.set(this.s[s] ?? "\0", p, ep - 1)) return -1;
              p = ep;
              continue;
            }
            if (n && /[0-9]/.test(n)) {
              const c = this.caps[+n - 1];
              if (!c || c.len < 0) throw new Error(`invalid capture index %${n}`);
              const sub = this.s.substr(c.s, c.len);
              if (!this.s.startsWith(sub, s)) return -1;
              s += sub.length; p += 2;
              continue;
            }
          }
        }
        const ep = this.classEnd(p);
        const q = this.p[ep];
        if (q === "?") {
          if (this.one(s, p, ep)) { const r = this.match(s + 1, ep + 1); if (r >= 0) return r; }
          p = ep + 1;
          continue;
        }
        if (q === "*" || q === "+") {
          let i = 0;
          while (this.one(s + i, p, ep)) i++;
          for (const min = q === "+" ? 1 : 0; i >= min; i--) { const r = this.match(s + i, ep + 1); if (r >= 0) return r; }
          return -1;
        }
        if (q === "-") {
          for (;;) {
            const r = this.match(s, ep + 1);
            if (r >= 0) return r;
            if (!this.one(s, p, ep)) return -1;
            s++;
          }
        }
        if (!this.one(s, p, ep)) return -1;
        s++; p = ep;
      }
    } finally {
      this.depth--;
    }
  }

  captures(s: number, e: number, whole: boolean): (string | number)[] {
    if (!this.caps.length) return whole ? [this.s.slice(s, e)] : [];
    return this.caps.map((c) => {
      if (c.len === UNCLOSED) throw new Error("unfinished capture");
      return c.len === POSITION ? c.s + 1 : this.s.substr(c.s, c.len);
    });
  }
}

export interface Match { start: number; end: number; caps: (string | number)[]; whole: string }

export function exec(s: string, p: string, init: number): Match | undefined {
  const anchor = p[0] === "^";
  if (anchor) p = p.slice(1);
  for (let i = init; i <= s.length; i++) {
    const m = new Matcher(s, p);
    const e = m.match(i, 0);
    if (e >= 0) return { start: i, end: e, caps: m.captures(i, e, false), whole: s.slice(i, e) };
    if (anchor) break;
  }
  return undefined;
}
