import { expect, test } from "bun:test";
import { alias } from "../web/src/nui/alias.ts";
import { fakeFiveM, tick } from "./fivem.ts";

test("with a seed, messages and callbacks use the names the UI was built with", async () => {
  const seed = "s3ed";
  const g = fakeFiveM("client", { GetResourceMetadata: (_: string, key: string) => (key === "ox_seed" ? seed : null) });
  await tick();
  const p = g.export("alertDialog", { header: "a", content: "b" });
  expect(g.nui.at(-1)).toEqual({ action: alias("sendAlert", seed), data: { header: "a", content: "b" } });
  await g.callback(alias("closeAlert", seed), "confirm");
  expect(await p).toBe("confirm");
  await expect(g.callback("closeAlert", "confirm")).rejects.toThrow("no NUI callback");
  expect(g.events.eventNames().some((n) => String(n).startsWith("__ox_cb_"))).toBe(false);
  expect(g.errors).toEqual([]);
});
