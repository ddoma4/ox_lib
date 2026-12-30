/** A strict stand-in for the parts of the Figma plugin API the mockup plugin uses. */
const ENUMS: Record<string, string[]> = {
  layoutMode: ["NONE", "HORIZONTAL", "VERTICAL"], primaryAxisSizingMode: ["FIXED", "AUTO"], counterAxisSizingMode: ["FIXED", "AUTO"],
  primaryAxisAlignItems: ["MIN", "MAX", "CENTER", "SPACE_BETWEEN"], counterAxisAlignItems: ["MIN", "MAX", "CENTER", "BASELINE"],
  layoutSizingHorizontal: ["FIXED", "HUG", "FILL"], textAutoResize: ["NONE", "WIDTH_AND_HEIGHT", "HEIGHT", "TRUNCATE"], textAlignHorizontal: ["LEFT", "CENTER", "RIGHT", "JUSTIFIED"],
};
const FRAME = ["layoutMode", "primaryAxisSizingMode", "counterAxisSizingMode", "primaryAxisAlignItems", "counterAxisAlignItems", "itemSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "clipsContent", "cornerRadius"];
const ALLOWED: Record<string, string[]> = {
  FRAME, COMPONENT: [...FRAME, "description"], INSTANCE: FRAME, RECTANGLE: ["cornerRadius"], VECTOR: [], ELLIPSE: [],
  TEXT: ["characters", "fontName", "fontSize", "lineHeight", "textAutoResize", "textAlignHorizontal"],
};
const COMMON = ["name", "x", "y", "fills", "strokes", "strokeWeight", "dashPattern", "opacity", "effects", "layoutSizingHorizontal"];

export function createFigma(pageNames = ["Logo and banner", "ox_lib - ng", "Interface"]) {
  const fonts = new Set<string>();
  let ids = 0;
  class Node {
    [k: string]: any;
    constructor(type: string, init: object = {}) {
      Object.defineProperties(this, { p: { value: { type, id: `${++ids}`, name: type, x: 0, y: 0, width: 100, height: 100, children: [], parent: null, fills: [], strokes: [], ...init }, enumerable: false } });
      return new Proxy(this, {
        get: (t, k: string) => (k in t ? (t as any)[k] : t.p[k]),
        set: (t, k: string, v) => {
          if (type !== "PAGE" && !COMMON.includes(k) && !ALLOWED[type]?.includes(k)) throw new Error(`${type} has no property '${k}'`);
          if (ENUMS[k] && !ENUMS[k].includes(v)) throw new Error(`invalid ${k}: ${v}`);
          if (["characters", "fontSize"].includes(k) && !fonts.has(t.p.fontName?.style)) throw new Error(`font not loaded: ${t.p.fontName?.style}`);
          if (k === "fontName" && !fonts.has(v.style)) throw new Error(`font not loaded: ${v.style}`);
          if (k === "layoutSizingHorizontal" && v === "FILL" && (t.p.parent?.layoutMode ?? "NONE") === "NONE") throw new Error("FILL can only be set on children of auto-layout frames");
          if (typeof v === "number" && !Number.isFinite(v)) throw new Error(`${k} is not a number`);
          if (k === "fills" || k === "strokes") for (const f of v) for (const c of Object.values(f.color as object)) if (!(c >= 0 && c <= 1)) throw new Error(`colour out of range in ${t.p.name}`);
          t.p[k] = v;
          return true;
        },
      });
    }
    resize(w: number, h: number) { if (!(w >= 0.01 && h >= 0.01)) throw new Error(`invalid size ${w}x${h}`); this.p.width = w; this.p.height = h; }
    appendChild(c: any) {
      if (!c) throw new Error("appendChild(undefined)");
      if (this.p.type === "INSTANCE") throw new Error("cannot add to an instance");
      if (c.p.parent) c.p.parent.p.children = c.p.parent.p.children.filter((x: any) => x.id !== c.id);
      c.p.parent = this;
      this.p.children.push(c);
    }
    findAll(f: (n: any) => boolean): any[] { return this.p.children.flatMap((c: any) => [...(f(c) ? [c] : []), ...c.findAll(f)]); }
    findOne(f: (n: any) => boolean) { return this.findAll(f)[0] ?? null; }
    async loadAsync() {}
    clone(type = this.p.type): any {
      const { children, parent: _, type: _type, id: _id, ...rest } = this.p;
      const n: any = new Node(type, { ...rest, children: [] });
      children.forEach((c: any) => { const k = c.clone(); k.p.parent = n; n.p.children.push(k); });
      return n;
    }
    createInstance() { if (this.p.type !== "COMPONENT") throw new Error("not a component"); const n = this.clone("INSTANCE"); n.p.main = this; return n; }
    async getMainComponentAsync() { return this.p.main; }
  }
  const pages = pageNames.map((name) => new Node("PAGE", { name }));
  const background = new Node("COMPONENT", { name: "interface_background", width: 1920, height: 1080 });
  pages.at(-1)!.appendChild(background);
  const placed = background.createInstance();
  pages.find((p) => p.name === "ox_lib - ng")?.appendChild(placed);

  const variables: any[] = [];
  const collections: any[] = [];
  const result: { message?: string } = {};
  const figma = {
    root: { children: pages }, currentPage: { selection: [] as any[] }, viewport: { scrollAndZoomIntoView() {} },
    async setCurrentPageAsync() {}, async loadFontAsync(f: any) { if (f.family !== "Poppins" || !["Regular", "Medium", "SemiBold", "Bold"].includes(f.style)) throw new Error(`no font ${f.family} ${f.style}`); fonts.add(f.style); },
    createFrame: () => new Node("FRAME", { layoutMode: "NONE" }), createRectangle: () => new Node("RECTANGLE"), createText: () => new Node("TEXT", { characters: "", fontName: { family: "Poppins", style: "Regular" }, textAutoResize: "WIDTH_AND_HEIGHT" }),
    createComponentFromNode: (n: any) => n.clone("COMPONENT"),
    createNodeFromSvg(src: string) {
      const size = /width="([\d.]+)" height="([\d.]+)"/.exec(src);
      if (!size || /NaN|undefined|COLOR/.test(src)) throw new Error(`bad svg: ${src.slice(0, 200)}`);
      const f: any = new Node("FRAME", { layoutMode: "NONE", width: +size[1]!, height: +size[2]!, viewBox: /viewBox="([^"]+)"/.exec(src)![1] });
      for (const m of src.matchAll(/<(path|circle)[^>]*\/>/g)) {
        const has = (a: string) => new RegExp(`\\s${a}="(?!none)`).test(m[0]);
        const c: any = new Node("VECTOR", { svg: m[0], fills: has("fill") ? [{ color: {} }] : [], strokes: has("stroke") ? [{ color: {} }] : [] });
        c.p.parent = f;
        f.p.children.push(c);
      }
      return f;
    },
    variables: {
      async getLocalVariableCollectionsAsync() { return collections; }, async getLocalVariablesAsync() { return variables; },
      createVariableCollection(name: string) { const c = { name, id: `c${collections.length}`, modes: [{ modeId: "m" }] }; collections.push(c); return c; },
      createVariable(name: string, c: any) { if (!/^[\w-]+$/.test(name)) throw new Error("bad variable name"); const v = { name, variableCollectionId: c.id, setValueForMode() {}, scopes: [] }; variables.push(v); return v; },
      setBoundVariableForPaint: (p: any, _: string, v: any) => ({ ...p, bound: v.name }),
    },
    closePlugin(m: string) { result.message = m; },
  };
  return { figma, pages, result, placed, variables };
}

const css = (p: any) => { const { r, g, b } = p.color; return `rgb(${[r, g, b].map((x) => Math.round(x * 255)).join(" ")} / ${p.opacity ?? 1})`; };

/** Lays the nodes out with CSS flexbox, which matches auto layout closely enough to look at. */
export function toHtml(n: any, parent?: any): string {
  const p = n.p;
  const free = !parent || (parent.layoutMode ?? "NONE") === "NONE";
  const s: string[] = ["box-sizing:border-box", "flex:none"];
  if (free && parent) s.push(`position:absolute;left:${p.x}px;top:${p.y}px${p.anchor ? `;transform:translate(${-100 * p.anchor[0]}%,${-100 * p.anchor[1]}%)` : ""}`); else s.push("position:relative");
  if (p.opacity !== undefined) s.push(`opacity:${p.opacity}`);
  if (p.layoutSizingHorizontal === "FILL") s.push(parent.layoutMode === "HORIZONTAL" ? "flex:1 1 0;min-width:0" : "align-self:stretch");
  if (p.type === "TEXT") {
    s.push(`font:${{ Regular: 400, Medium: 500, SemiBold: 600 }[p.fontName.style as "Regular"]} ${p.fontSize}px/${p.lineHeight.value}px Poppins,sans-serif;color:${css(p.fills[0])};text-align:${(p.textAlignHorizontal ?? "left").toLowerCase()}`);
    s.push(p.textAutoResize === "HEIGHT" ? `white-space:pre-wrap;${p.layoutSizingHorizontal ? "" : `width:${p.width}px`}` : "white-space:pre");
    return `<div style="${s.join(";")}">${p.characters.replace(/</g, "&lt;")}</div>`;
  }
  if (p.viewBox) {
    const shapes = p.children.filter((c: any) => c.p.svg).map((c: any) => c.p.svg.replace(/ fill="(?!none)[^"]*"/, () => ` fill="${css(c.p.fills[0])}"`).replace(/ stroke="(?!none)[^"]*"/, () => ` stroke="${css(c.p.strokes[0])}"`).replace("/>", ` opacity="${c.p.opacity ?? 1}"/>`));
    const rest = p.children.filter((c: any) => !c.p.svg).map((c: any) => toHtml(c, n));
    return `<div style="${s.join(";")};width:${p.width}px;height:${p.height}px"><svg width="${p.width}" height="${p.height}" viewBox="${p.viewBox}" style="display:block">${shapes.join("")}</svg>${rest.join("")}</div>`;
  }
  if (p.fills[0]?.color) s.push(`background:${css(p.fills[0])}`);
  if (p.strokes[0]) s.push(`box-shadow:inset 0 0 0 ${p.strokeWeight}px ${css(p.strokes[0])}`);
  if (p.cornerRadius) s.push(`border-radius:${p.cornerRadius}px`);
  if (p.clipsContent) s.push("overflow:hidden");
  const auto = (p.layoutMode ?? "NONE") !== "NONE";
  if (auto) {
    const rowDir = p.layoutMode === "HORIZONTAL", map: any = { MIN: "flex-start", MAX: "flex-end", CENTER: "center", SPACE_BETWEEN: "space-between" };
    s.push(`display:flex;flex-direction:${rowDir ? "row" : "column"};gap:${p.itemSpacing}px;padding:${p.paddingTop}px ${p.paddingRight}px ${p.paddingBottom}px ${p.paddingLeft}px;align-items:${map[p.counterAxisAlignItems ?? "MIN"]};justify-content:${map[p.primaryAxisAlignItems ?? "MIN"]}`);
    const fixedW = (rowDir ? p.primaryAxisSizingMode : p.counterAxisSizingMode) === "FIXED", fixedH = (rowDir ? p.counterAxisSizingMode : p.primaryAxisSizingMode) === "FIXED";
    if (fixedW && p.layoutSizingHorizontal !== "FILL") s.push(`width:${p.width}px`);
    if (fixedH) s.push(`height:${p.height}px`);
  } else s.push(`width:${p.width}px;height:${p.height}px`);
  if (p.main?.name === "interface_background") s.push("background:url(/bg.jpg) center/cover");
  return `<div style="${s.join(";")}">${p.children.map((c: any) => toHtml(c, n)).join("")}</div>`;
}
