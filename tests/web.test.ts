import { describe, expect, test } from "bun:test";
import { events } from "../web/src/nui/schema.ts";
import { alias } from "../web/src/nui/alias.ts";
import { initialValue, submitValue, validate, visibleRows, namedValues } from "../web/src/features/dialog/form.ts";
import { pageItems, pageOf } from "../web/src/features/radial/geometry.ts";
import { createRound, isHit, pressedKey } from "../web/src/features/skillcheck/game.ts";
import { keyName } from "../web/src/features/keybinds/keys.ts";
import { contrastText, resolveColor } from "../web/src/utils/color.ts";
import { partStyle, toStyle } from "../web/src/utils/style.ts";
import { fillTokens } from "../web/src/stores/ui.ts";
import { svgUrl } from "../web/src/utils/svg.ts";
import { compile } from "../files/lua2js/codegen.ts";
import { createRuntime } from "../files/lua2js/runtime.ts";

const parse = (name: keyof typeof events, data?: unknown): any => {
  const r = events[name].safeParse(data);
  if (!r.success) throw new Error(`${name}: ${r.error.issues[0]!.path.join(".")} ${r.error.issues[0]!.message}`);
  return r.data;
};
const row = (r: object): any => parse("openDialog", { heading: "", rows: [r] }).rows[0];

describe("messages from the game", () => {
  test("the smallest payload of each kind is accepted", () => {
    const minimal: [keyof typeof events, unknown][] = [
      ["notify", { title: "a" }], ["notify", { description: "a" }], ["progress", { duration: 1 }], ["circleProgress", { duration: 1 }], ["progressCancel", undefined],
      ["textUi", { text: "a" }], ["textUiHide", undefined], ["sendAlert", { header: "a", content: "b" }], ["openDialog", { heading: "a", rows: [] }],
      ["showContext", { title: "a", options: [] }], ["setMenu", { title: "a", items: [] }], ["openRadialMenu", false], ["openRadialMenu", { items: [] }],
      ["startSkillCheck", { difficulty: "easy" }], ["syncState", { key: "a" }], ["editLayout", []], ["debugStats", false],
    ];
    for (const [name, data] of minimal) expect(() => parse(name, data)).not.toThrow();
  });
  test("Lua's nil, empty tables and numbers-as-text are accepted", () => {
    expect(parse("notify", { title: 5, description: null }).title).toBe("5");
    expect(parse("showContext", { title: "a", options: { Named: { title: null, metadata: [] } } }).options.Named.metadata).toEqual([]);
    expect(parse("sendAlert", { header: "a", labels: [] }).labels).toEqual({ cancel: undefined, confirm: undefined });
  });
  test("context options keep their order and the index the game expects", () => {
    const o = parse("showContext", { title: "a", options: Array.from({ length: 12 }, (_, i) => ({ title: `o${i}` })) }).options;
    expect(Object.entries<any>(o).map(([k, v]) => `${k}:${v.title}`)).toEqual(Array.from({ length: 12 }, (_, i) => `${i}:o${i}`));
  });
  test("an unknown optional value falls back, a missing required one is refused", () => {
    expect(parse("sendAlert", { header: "a", size: "huge" }).size).toBe("md");
    expect(events.progress.safeParse({ label: "x" }).success).toBe(false);
  });
});

test("rotated names are the same in Lua and in the UI", () => {
  const $ = createRuntime({});
  const lua = new Function(`return ${compile("local seed, name = ... return ('n%x'):format(joaat(seed .. name) & 0xFFFFFFFF)", "t")}`)()($, $.E);
  for (const name of ["init", "clickContext", "saveTheme", "notify"]) expect(alias(name, "s3ed")).toBe(lua("s3ed", name));
  expect(alias("init", "")).toBe("init");
});

describe("form", () => {
  test("validation", () => {
    expect(validate(row({ type: "input", label: "a", required: true }), "")).toContain("required");
    expect(validate(row({ type: "checkbox", label: "a", required: true }), false)).toContain("required");
    expect(validate(row({ type: "number", label: "a", required: true, min: 0 }), 0)).toBeUndefined();
    expect(validate(row({ type: "number", label: "a", min: 3 }), 2)).toContain("at least 3");
    expect(validate(row({ type: "input", label: "a", min: 3 }), "ab")).toContain("3 characters");
    expect(validate(row({ type: "input", label: "a", pattern: "^[A-Z]+$", patternMessage: "caps" }), "ab")).toBe("caps");
    expect(validate(row({ type: "input", label: "a", pattern: "[" }), "ab")).toBeUndefined();
    expect(validate(row({ type: "input", label: "a", pattern: "^x$" }), "")).toBeUndefined();
  });
  test("conditions by name and Lua index, chained and circular", () => {
    const rows = parse("openDialog", { heading: "", rows: [
      { type: "select", name: "kind", label: "", options: [{ value: "a" }] },
      { type: "input", name: "b", label: "", condition: { field: "kind", equals: "a" } },
      { type: "input", label: "", condition: { field: 2, filled: true } },
      { type: "input", label: "", condition: { field: "missing", equals: 1 } },
    ] }).rows;
    expect(visibleRows(rows, [null, "x", "", ""])).toEqual([true, false, false, true]);
    expect(visibleRows(rows, ["a", "x", "", ""])).toEqual([true, true, true, true]);
    const loop = parse("openDialog", { heading: "", rows: [{ type: "input", name: "a", label: "", condition: { field: "b", filled: true } }, { type: "input", name: "b", label: "", condition: { field: "a", filled: true } }] }).rows;
    expect(visibleRows(loop, ["x", "y"])).toEqual([true, true]);
  });
  test("a condition on false works", () => {
    const rows = parse("openDialog", { heading: "", rows: [{ type: "checkbox", name: "c", label: "" }, { type: "input", label: "", condition: { field: "c", equals: false } }] }).rows;
    expect(visibleRows(rows, [false, ""])).toEqual([true, true]);
    expect(visibleRows(rows, [true, ""])).toEqual([true, false]);
  });
  test("defaults and submitted values match upstream", () => {
    expect(initialValue(row({ type: "input", label: "a" }))).toBe("");
    expect(initialValue(row({ type: "checkbox", label: "a" }))).toBe(false);
    expect(initialValue(row({ type: "select", label: "a", options: [] }))).toBeNull();
    const date = row({ type: "date", label: "a", default: "24/12/2026", returnString: true });
    const v = initialValue(date);
    expect(new Date(v as number).getMonth()).toBe(11);
    expect(submitValue(date, v, true)).toBe("24/12/2026");
    expect(submitValue(row({ type: "date", label: "a", format: "YYYY-MM-DD", returnString: true }), v, true)).toBe("2026-12-24");
    expect(submitValue(date, v, false)).toBeNull();
    expect(namedValues([row({ type: "input", name: "x", label: "" })], ["v"])).toEqual({ "1": "v", x: "v" });
  });
});

describe("radial pages", () => {
  test("every item is on exactly one page, with its own index", () => {
    for (const n of [1, 6, 7, 11, 12, 16, 17]) {
      const items = Array.from({ length: n }, (_, i) => i);
      const seen: number[] = [];
      let page = 1, more = true;
      while (more) {
        const p = pageItems(items, page);
        expect(p.items.length + (p.more ? 1 : 0)).toBeLessThanOrEqual(6);
        p.items.forEach(({ item, index }) => { expect(item).toBe(index); expect(pageOf(n, index)).toBe(page); seen.push(index); });
        more = p.more; page++;
      }
      expect(seen).toEqual(items);
    }
  });
});

test("skill check zone always fits in the turn", () => {
  for (const d of ["easy", "medium", "hard", { areaSize: 300, speedMultiplier: 0 }] as const)
    for (const r of [0, 0.5, 0.999]) {
      const round = createRound(d, ["W"], () => r);
      expect(round.start).toBeGreaterThanOrEqual(120);
      if (round.area <= 240) expect(round.start + round.area).toBeLessThanOrEqual(360);
      expect(isHit(round, round.start)).toBe(true);
      expect(isHit(round, round.start - 1)).toBe(false);
      expect(round.key).toBe("w");
    }
  expect(pressedKey({ key: "ц", code: "KeyW" })).toBe("w");
});

test("helpers", () => {
  expect([keyName("KeyG"), keyName("Digit5"), keyName("F12"), keyName("Numpad3"), keyName("Enter"), keyName("ShiftLeft"), keyName("Escape"), keyName("F13")]).toEqual(["G", "5", "F12", "NUMPAD3", "RETURN", "SHIFT", undefined, undefined]);
  expect([resolveColor("teal.6"), resolveColor("#123456"), resolveColor("rgb(1 2 3)"), resolveColor(undefined, "x")]).toEqual(["#12b886", "#123456", "rgb(1 2 3)", "x"]);
  expect([contrastText("#0485f7"), contrastText("#e2a336")]).toEqual(["#fcfcfc", "#18181b"]);
  expect(toStyle({ "background-color": "red", ".description": { color: "blue" } })).toEqual({ backgroundColor: "red" });
  expect(partStyle({ ".description": { color: "blue" } }, ".description")).toEqual({ color: "blue" });
  expect(toStyle("color: red; background: url(https://a.b/c)")).toEqual({ color: "red", background: "url(https://a.b/c)" });
  expect(fillTokens("{{car.fuel}}% of {{nope}}", { car: { fuel: 0 } })).toBe("0% of ");
});

test("svg markup becomes a valid image url", () => {
  const read = (u: string) => decodeURIComponent(u.split(",")[1]!);
  expect(read(svgUrl('<svg viewBox="0 0 1 1"><path d="M0 0#"/></svg>'))).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0#"/></svg>');
  expect(read(svgUrl('<svg xmlns="http://www.w3.org/2000/svg"/>')).match(/xmlns/g)).toHaveLength(1);
});
