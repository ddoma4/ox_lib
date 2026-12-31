import { afterEach, beforeEach, expect, test } from "bun:test";
import { events } from "../web/src/nui/schema.ts";
import { fakeFiveM, tick } from "./fivem.ts";

let g: ReturnType<typeof fakeFiveM>;
beforeEach(async () => { g = fakeFiveM("client"); await tick(); });
// A script error is logged, not thrown, so it would otherwise go unnoticed.
afterEach(() => {
  expect(g.errors).toEqual([]);
  // The UI must accept everything the Lua code sends.
  for (const { action, data } of g.nui) {
    const r = (events as any)[action]?.safeParse(data);
    expect({ action, ok: r?.success, issue: r?.error?.issues[0] }).toEqual({ action, ok: true, issue: undefined });
  }
});

test("loads without script errors", () => {
  expect(g.errors).toEqual([]);
  expect(g.export("hasLoaded")).toBe(true);
});

test("init sends the locale, getConfig sends theme and layout", async () => {
  expect(await g.callback("init")).toBe(1);
  expect(g.last("setLocale").ui.confirm).toBe("Confirm");
  const c = await g.callback("getConfig");
  expect(c).toMatchObject({ primaryColor: "blue", primaryShade: 8, theme: { mode: "dark", radius: 8, speed: 1 }, layout: [] });
});

test("alert dialog: focus, await, result, and a second call is refused while open", async () => {
  const p = g.export("alertDialog", { header: "Hi", content: "There", cancel: true });
  expect(p).toBeInstanceOf(Promise);
  expect(g.last("sendAlert")).toEqual({ header: "Hi", content: "There", cancel: true });
  expect(g.focus[0]).toBe(true);
  expect(g.export("alertDialog", { header: "2", content: "" })).toBeUndefined();
  await g.callback("closeAlert", "confirm");
  expect(await p).toBe("confirm");
  expect(g.focus[0]).toBe(false);
});

test("alert dialog timeout rejects", async () => {
  const p = g.export("alertDialog", { header: "Hi", content: "" }, 10);
  await expect(p).rejects.toThrow("timeout");
});

test("input dialog normalises string rows and returns values with gaps", async () => {
  const p = g.export("inputDialog", "Form", ["Name", { type: "number", label: "Age" }, { type: "checkbox", label: "Ok" }]);
  expect(g.last("openDialog").rows[0]).toEqual({ type: "input", label: "Name" });
  await g.callback("inputData", ["Bob", null, false]);
  expect(await p).toEqual(["Bob", null, false]);
});

test("cancelled input dialog returns nil", async () => {
  const p = g.export("inputDialog", "Form", ["Name"]);
  await g.callback("inputData", undefined);
  expect(await p).toBeUndefined();
});

test("live validation runs a client function, including an async one", async () => {
  const validate = async (v: string) => v === "FREE";
  g.export("inputDialog", "Plate", [{ type: "input", label: "Plate", validate }]);
  expect(g.last("openDialog").rows[0].validate).toBe(true);
  expect(await g.callback("validateInput", { index: 0, value: "FREE", values: {} })).toEqual({ valid: true });
  expect(await g.callback("validateInput", { index: 0, value: "USED", values: {} })).toEqual({ valid: false });
  expect(await g.callback("validateInput", { index: 5, value: "x", values: {} })).toEqual({ valid: true });
});

test("live validation with a server callback", async () => {
  g.export("inputDialog", "Plate", [{ type: "input", label: "Plate", validate: "garage:plate" }]);
  const r = g.callback("validateInput", { index: 0, value: "ABC", values: {} });
  await tick();
  const [, , key, value] = g.net.find(([n]) => n === "__ox_cb_garage:plate")!;
  expect(value).toBe("ABC");
  g.host.source = 1;
  g.events.emit("__ox_cb_ox_lib", key, false);
  expect(await r).toEqual({ valid: false });
});

test("context menu: indexes, callbacks, args and submenus", async () => {
  const got: any[] = [];
  g.export("registerContext", [
    { id: "a", title: "A", options: [{ title: "One", args: { x: 1 }, onSelect: (a: any) => { got.push(a); } }, { title: "Two", menu: "b" }] },
    { id: "b", title: "B", menu: "a", onBack: () => { got.push("back"); }, options: { Named: { description: "n", onSelect: () => { got.push("named"); } } } },
  ]);
  g.export("showContext", "a");
  expect(g.last("showContext").options).toEqual([{ args: { x: 1 }, title: "One" }, { menu: "b", title: "Two" }]);
  expect(g.export("getOpenContextMenu")).toBe("a");
  await g.callback("clickContext", "0");
  expect(got).toEqual([{ x: 1 }]);
  expect(g.export("getOpenContextMenu")).toBeUndefined();
  g.export("showContext", "b");
  await g.callback("openContext", { id: "a", back: true });
  expect(got.at(-1)).toBe("back");
  g.export("showContext", "b");
  await g.callback("clickContext", "Named");
  expect(got.at(-1)).toBe("named");
  expect(() => g.export("showContext", "nope")).toThrow("No context menu");
});

test("list menu converts indexes both ways", async () => {
  const got: any[] = [];
  g.export("registerMenu", { id: "m", title: "M", options: [{ label: "x" }, { label: "y", values: ["a", "b"], args: { k: 1 } }], onSideScroll: (...a: any[]) => { got.push(["side", ...a]); } },
    (...a: any[]) => { got.push(["cb", ...a]); });
  g.export("showMenu", "m", 2);
  expect(g.last("setMenu")).toMatchObject({ title: "M", startItemIndex: 1 });
  await g.callback("changeIndex", [1, 1]);
  await g.callback("confirmSelected", [1, 0]);
  await tick();
  expect(got[0]).toEqual(["side", 2, 2, { k: 1 }]);
  expect(got[1].slice(0, 4)).toEqual(["cb", 2, 1, { k: 1 }]);
  expect(g.export("getOpenMenu")).toBeUndefined();
});

test("radial menu opens, enters a submenu and goes back", async () => {
  g.export("registerRadial", { id: "sub", items: [{ label: "Deep", icon: "x" }] });
  g.export("addRadialItem", [{ id: "1", label: "Sub", icon: "bars", menu: "sub" }, { id: "2", label: "B", icon: "x" }]);
  g.commands.get("+ox_lib-radial")!(0, [], "");
  await tick(130);
  expect(g.last("openRadialMenu").items.map((i: any) => i.label)).toEqual(["Sub", "B"]);
  await g.callback("radialClick", 0);
  await tick(130);
  expect(g.last("openRadialMenu")).toMatchObject({ sub: true, items: [{ label: "Deep" }] });
  await g.callback("radialBack");
  await tick(130);
  expect(g.last("openRadialMenu").items).toHaveLength(2);
  await g.callback("radialClose");
  expect(g.focus[0]).toBe(false);
});

test("progress bar completes, and can be cancelled", async () => {
  const p = g.export("progressBar", { label: "Work", duration: 40 });
  expect(g.last("progress")).toEqual({ label: "Work", duration: 40 });
  expect(g.export("progressActive")).toBe(true);
  await tick(60);
  await g.callback("progressComplete");
  expect(await p).toBe(true);
  const q = g.export("progressCircle", { duration: 1000 });
  await tick(10);
  g.export("cancelProgress");
  expect(await q).toBe(false);
  expect(g.nui.at(-1).action).toBe("progressCancel");
});

test("skill check resolves", async () => {
  const p = g.export("skillCheck", ["easy", { areaSize: 60, speedMultiplier: 2 }], ["w"]);
  expect(g.last("startSkillCheck").difficulty[1]).toEqual({ areaSize: 60, speedMultiplier: 2 });
  await g.callback("skillCheckOver", true);
  expect(await p).toBe(true);
});

test("an export with several results is sent as a marker", () => {
  g.export("showTextUI", "Press E", { icon: "x" });
  expect(g.export("isTextUIOpen")).toEqual({ __ox_ret: 2, v: [true, "Press E"] });
  g.export("hideTextUI");
  expect(g.export("isTextUIOpen")).toEqual({ __ox_ret: 2, v: [false, null] });
});

test("notify applies the saved position and does not change the caller's table", () => {
  const data = { title: "T", sound: { set: "a", name: "b" } };
  g.export("notify", data);
  expect(g.last("notify")).toEqual({ title: "T", position: "top-right" });
  expect(data.sound).toBeDefined();
});

test("theme is validated, saved and broadcast", async () => {
  await g.callback("saveTheme", { accent: "#ff0000", radius: 99, mode: "purple", speed: 0 });
  expect(g.last("setTheme")).toEqual({ mode: "dark", accent: "#ff0000", radius: 16, speed: 0 });
  expect(JSON.parse(g.kvp.get("ox_theme")).radius).toBe(16);
});

test("other resources hear about previews and saves", async () => {
  const heard: any[] = [];
  g.host.on("ox_lib:themeChanged", (t: any) => heard.push(t));
  await g.callback("previewTheme", { accent: "#ff0000", radius: 99 });
  expect(heard.at(-1)).toEqual({ mode: "dark", accent: "#ff0000", radius: 16, speed: 1 });
  expect(g.export("getTheme").radius).toBe(8);
  await g.callback("saveTheme", { radius: 4 });
  expect(heard.at(-1).radius).toBe(4);
});

test("a light theme from an older version becomes dark, also for other resources", async () => {
  g = fakeFiveM("client", { GetResourceKvpString: (k: string) => (k === "ox_theme" ? '{"mode":"light","accent":"#12a594","radius":4,"speed":2}' : null) });
  await tick();
  const dark = { mode: "dark", accent: "#12a594", radius: 4, speed: 2 };
  expect(g.export("getTheme")).toEqual(dark);
  expect(JSON.parse(g.kvp.get("ox_theme"))).toEqual(dark);
});

test("corrupt saved theme falls back to defaults", async () => {
  g = fakeFiveM("client", { GetResourceKvpString: (k: string) => (k === "ox_theme" ? "{not json" : null) });
  await tick();
  expect(g.errors).toEqual([]);
  expect(g.export("getTheme")).toEqual({ mode: "dark", radius: 8, speed: 1 });
});

test("layout ignores unknown elements and clamps", async () => {
  g.export("editLayout");
  await g.callback("saveLayout", { notify: { x: 2, y: 0.5 }, evil: { x: 1, y: 1 } });
  expect(g.export("getLayout")).toEqual({ notify: { x: 1, y: 0.5 } });
});

test("state bag changes reach the UI", () => {
  g.export("syncState", "fuel");
  g.setState("player:1", "fuel", { level: 40 });
  expect(g.last("syncState")).toEqual({ key: "fuel", value: { level: 40 } });
});

test("a rebound key drives the keybind instead of the game mapping", async () => {
  let down = false;
  g = fakeFiveM("client", { IsRawKeyPressed: (k: number) => down && k === 71, IsRawKeyReleased: () => false });
  await tick();
  g.export("addRadialItem", { id: "1", label: "A", icon: "x" });
  const r = await g.callback("rebindKey", { id: "ox_lib:ox_lib-radial", key: "g" });
  expect(r.ok).toBe(true);
  expect(r.keybinds.find((k: any) => k.name === "ox_lib-radial")).toMatchObject({ key: "G", overridden: true });
  g.commands.get("+ox_lib-radial")!(0, [], "");
  await tick(130);
  expect(g.last("openRadialMenu")).toBeUndefined();
  down = true; await tick(20); down = false; await tick(130);
  expect(g.last("openRadialMenu").items).toHaveLength(1);
  expect((await g.callback("rebindKey", { id: "ox_lib:ox_lib-radial", key: "nonsense" })).ok).toBe(false);
  expect((await g.callback("rebindKey", { id: "ox_lib:ox_lib-radial" })).keybinds.find((k: any) => k.name === "ox_lib-radial").overridden).toBe(false);
});

test("debug overlay collects reports from other resources", async () => {
  g.host.on("ox_lib:debugCollect", () => g.host.emit("ox_lib:debugReport", "shop", { points: 3, nearby: 1, closest: 2.5, memory: 100 }));
  g.export("debug", true);
  await tick(20);
  expect(g.last("debugStats")).toMatchObject({ points: 3, nearby: 1, closest: 2.5, fps: 60 });
  g.export("debug", false);
  expect(g.last("debugStats")).toBe(false);
});

test("spatial sound: position, occlusion, end", async () => {
  g = fakeFiveM("client", {
    GetFinalRenderedCamCoord: () => [0, 0, 0], GetFinalRenderedCamRot: () => [0, 0, 0], StartShapeTestLosProbe: () => 1,
    GetShapeTestResultIncludingMaterial: () => [2, 1, [0, 1, 0], [0, 0, 0], 0, 0],
  });
  await tick();
  const id = g.export("playSpatialSound", { file: "a.ogg", coords: [0, 5, 0] });
  expect(g.last("playSound")).toMatchObject({ id, url: "https://cfx-nui-ox_lib/a.ogg", position: [0, 5, 0], distance: 20 });
  await tick(30);
  const u = g.last("updateSounds");
  expect(u.sounds).toEqual([{ id, position: [0, 5, 0], occluded: true }]);
  expect(u.forward[1]).toBeCloseTo(1);
  await g.callback("soundEnded", id);
  expect(() => g.export("playSpatialSound", { file: "a.ogg" })).toThrow("coords or an entity");
});

test("one command opens every setting, and each one is saved", async () => {
  for (const old of ["ox_theme", "ox_layout", "ox_keybinds"]) expect(g.commands.has(old)).toBe(false);
  g.commands.get("ox_lib")!(0, [], "");
  await tick();
  const open = g.last("openSettings");
  expect(open).toMatchObject({ theme: { mode: "dark" }, sound: false, position: "top-right", locale: "en" });
  expect(open.keybinds.map((k: any) => k.name)).toContain("ox_lib-radial");
  await g.callback("saveSettings", { sound: true });
  await g.callback("saveSettings", { position: "bottom" });
  expect(g.last("notify").position).toBe("bottom");
  await g.callback("saveSettings", { locale: "hu" });
  expect([g.kvp.get("notification_position"), g.kvp.get("notification_audio"), g.kvp.get("locale")]).toEqual(["bottom", 1, "hu"]);
  expect(g.last("setLocale").ui.settings.title).toBe("Beállítások");
  await g.callback("saveSettings", { position: "nowhere", locale: "../server", sound: "yes" });
  expect([g.kvp.get("notification_position"), g.kvp.get("notification_audio"), g.kvp.get("locale")]).toEqual(["bottom", 1, "hu"]);
});

test("the old exports open the settings on their own tab", async () => {
  g.export("openThemeSettings");
  await tick();
  expect(g.last("openSettings").tab).toBe("appearance");
  g.export("openKeybinds");
  await tick();
  expect(g.last("openSettings").tab).toBe("keybinds");
});

test("the layout editor goes back to the settings only when it was opened from there", async () => {
  g.export("editLayout");
  await g.callback("saveLayout", { notify: { x: 0, y: 0 }, progress: { x: 1, y: 1 } });
  await tick();
  expect(g.last("openSettings")).toBeUndefined();
  await g.callback("openLayout");
  await g.callback("saveLayout", false);
  await tick();
  expect(g.last("openSettings").tab).toBe("layout");
  await g.callback("resetLayout", "notify");
  expect(g.export("getLayout")).toEqual({ progress: { x: 1, y: 1 } });
  await g.callback("resetLayout", false);
  expect(Object.keys(g.export("getLayout"))).toEqual([]);
});

const camera = (overrides = {}) => ({
  GetFinalRenderedCamCoord: () => [0, 0, 0], DoesEntityExist: () => true, GetEntityCoords: () => [0, 6, 0],
  GetScreenCoordFromWorldCoord: (_x: number, y: number) => (y > 0 ? [true, 0.5, 0.25] : [false, 0, 0]), ...overrides,
});

test("text on the screen needs no thread, and can be updated and removed", async () => {
  const id = g.export("drawText", { text: "Hi", position: [0.1, 0.9], size: 24 });
  expect(g.last("draw")).toEqual({ id, kind: "text", world: false, x: 0.1, y: 0.9, text: "Hi", size: 24 });
  expect(g.export("updateDraw", id, { text: "Bye" })).toBe(true);
  expect(g.last("draw")).toMatchObject({ text: "Bye", size: 24, x: 0.1 });
  await tick(20);
  expect(g.last("moveDraws")).toBeUndefined();
  expect(g.export("removeDraw", id)).toBe(true);
  expect(g.last("removeDraw")).toBe(id);
  expect(g.export("removeDraw", id)).toBe(false);
  expect(g.export("updateDraw", id, { text: "x" })).toBe(false);
  expect(() => g.export("drawText", {})).toThrow("needs a text");
});

test("world drawings are placed, sent only when they move, scaled and hidden out of range", async () => {
  let at = [0, 6, 0];
  g = fakeFiveM("client", camera({ GetEntityCoords: () => at }));
  await tick();
  const id = g.export("drawText", { text: "NPC", entity: 5, offset: [0, 0, 1] });
  await tick(40);
  const sent = () => g.nui.filter((m) => m.action === "moveDraws").map((m) => m.data[0]);
  expect(sent()).toHaveLength(1);
  expect(sent()[0]).toMatchObject({ id, x: 0.5, y: 0.25 });
  expect(sent()[0].scale).toBeCloseTo(3 / Math.hypot(6, 1));
  at = [0, 50, 0];
  await tick(40);
  expect(sent()).toHaveLength(2);
  expect(sent()[1]).toEqual({ id });
});

test("vectors from Lua resources arrive as raw floats", async () => {
  const seen: number[][] = [];
  g = fakeFiveM("client", camera({ GetScreenCoordFromWorldCoord: (...at: number[]) => { seen.push(at); return [true, 0.5, 0.5]; } }));
  await tick();
  // What FiveM makes of vec3(0.0, 0.0, 1.5), at an offset in a bigger buffer as msgpack leaves it.
  const bytes = new Uint8Array(16);
  [0, 0, 1.5].forEach((n, i) => new DataView(bytes.buffer).setFloat32(4 + i * 4, n, true));
  g.export("drawText", { text: "Admin", entity: 5, offset: { buffer: bytes.subarray(4), type: 21 } });
  await tick(40);
  expect(seen[0]).toEqual([0, 6, 1.5]);
  expect(g.errors).toEqual([]);
});

test("a drawing goes away with its entity, and the thread stops", async () => {
  let alive = true;
  g = fakeFiveM("client", camera({ DoesEntityExist: () => alive }));
  await tick();
  const id = g.export("drawImage", { entity: 5, svg: "<svg/>" });
  await tick(20);
  alive = false;
  await tick(20);
  expect(g.last("removeDraw")).toBe(id);
});

test("images: file, url and svg, and drawings of a stopped resource are removed", async () => {
  g = fakeFiveM("client", camera({ GetInvokingResource: () => "shop" }));
  await tick();
  const id = g.export("drawImage", { file: "img/logo.png", coords: [0, 2, 0], width: 64 });
  expect(g.last("draw")).toMatchObject({ kind: "image", world: true, url: "https://cfx-nui-shop/img/logo.png", width: 64 });
  g.export("updateDraw", id, { svg: "<svg></svg>" });
  expect(g.last("draw").url).toBeUndefined();
  expect(g.last("draw").svg).toBe("<svg></svg>");
  expect(() => g.export("drawImage", { width: 5 })).toThrow("url, a file or svg");
  g.host.emit("onClientResourceStop", "shop");
  await tick();
  expect(g.last("removeDraw")).toBe(id);
});
