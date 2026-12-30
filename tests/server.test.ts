import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fakeFiveM, root, tick } from "./fivem.ts";

test("server bundle loads, lists locales and publishes exports", async () => {
  const g = fakeFiveM("server");
  await tick();
  expect(g.errors).toEqual([]);
  const locales = g.bags.global["ox_lib:locales"];
  expect(locales.length).toBeGreaterThan(30);
  expect(locales.some((l: any) => l.value.startsWith("._"))).toBe(false);
  g.export("addAce", 5, "command.x", false);
  expect(g.calls).toContainEqual(["ExecuteCommand", "add_ace player.5 command.x deny"]);
  expect(g.export("checkDependency", "x", "1.0.0")).toEqual({ __ox_ret: 2, v: [false, expect.stringContaining("requires version")] });
});

test("players only receive commands they may use", async () => {
  const g = fakeFiveM("server", { IsPlayerAceAllowed: () => false });
  await tick();
  g.host.emit("ox_lib:registerCommand", "shop", { name: "/buy", help: "Buy" }, false);
  g.host.emit("ox_lib:registerCommand", "admin", { name: "/ban" }, true);
  g.host.source = 3;
  g.events.emit("__ox_cb_ox_lib:getCommands", "ox_lib", "key1");
  await tick();
  const reply = g.net.find(([n]) => n === "__ox_cb_ox_lib")!;
  expect(reply.at(-1).map((c: any) => c.name)).toEqual(["/buy"]);
});

test("manifest entries exist and none is a macOS metadata file", () => {
  const files = [...readFileSync(path.join(root, "fxmanifest.lua"), "utf8").matchAll(/^\s+'([^'@]+\.\w+)',$/gm)].map((m) => m[1]!);
  expect(files.length).toBeGreaterThan(100);
  expect(files.filter((f) => !existsSync(path.join(root, f)))).toEqual([]);
  expect(files.filter((f) => path.basename(f).startsWith("._"))).toEqual([]);
});
