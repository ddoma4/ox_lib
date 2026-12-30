import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { compile } from "../files/lua2js/codegen.ts";
import { createRuntime } from "../files/lua2js/runtime.ts";
import { packResults } from "../files/lua2js/boot.ts";
import { LuaTable, Vec } from "../files/lua2js/values.ts";

const root = path.resolve(import.meta.dir, "..");

test("init.lua unpacks what the JS build sends, and passes everything else through", () => {
  const src = readFileSync(path.join(root, "init.lua"), "utf8");
  const unwrap = /local function unwrap[\s\S]*?\nend/.exec(src)![0];
  const $ = createRuntime({});
  const run = new Function(`return ${compile(`${unwrap}\nlocal r = ... \nlocal a, b, c = unwrap(r) return { type(a), tostring(a), tostring(b), tostring(c) }`, "t")}`)()($, $.E);
  expect(run(packResults([true, "text"]))).toEqual(["boolean", "true", "text", "nil"]);
  expect(run(packResults([false, undefined]))).toEqual(["boolean", "false", "nil", "nil"]);
  expect(run(packResults([new Vec([1, 2, 3])]))).toEqual(["vector3", "vector3(1, 2, 3)", "nil", "nil"]);
  expect(run(packResults([undefined, new Vec([1, 2]), 3]))).toEqual(["nil", "nil", "vector2(1, 2)", "3"]);
  expect(run("plain")).toEqual(["string", "plain", "nil", "nil"]);
  expect(run(packResults([new LuaTable([1])]))[0]).toBe("table");
});

test("every function upstream exports is still exported", async () => {
  // Names assigned to `lib` in the resource scripts, which is what upstream exports.
  const { fakeFiveM, tick } = await import("./fivem.ts");
  const g = fakeFiveM("client");
  await tick();
  const upstream = ["alertDialog", "closeAlertDialog", "setClipboard", "showContext", "registerContext", "getOpenContextMenu", "hideContext", "inputDialog", "closeInputDialog", "setNuiFocus", "resetNuiFocus", "registerMenu", "showMenu", "hideMenu", "setMenuOptions", "getOpenMenu", "notify", "defaultNotify", "progressBar", "progressCircle", "cancelProgress", "progressActive", "registerRadial", "getCurrentRadialId", "hideRadial", "addRadialItem", "removeRadialItem", "clearRadialItems", "disableRadial", "showRadialMenu", "skillCheck", "cancelSkillCheck", "skillCheckActive", "showTextUI", "hideTextUI", "isTextUIOpen", "cache", "getLocaleKey", "setLocale", "setValidCallback", "isCallbackValid", "getVehicleProperties", "setVehicleProperties", "checkDependency", "hasLoaded"];
  expect(upstream.filter((n) => !g.events.listenerCount(`__cfx_export_ox_lib_${n}`))).toEqual([]);
});
