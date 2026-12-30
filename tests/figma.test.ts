import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createFigma } from "./figma-stub.ts";

const code = readFileSync(path.join(import.meta.dir, "../design/figma-plugin/code.js"), "utf8");
async function run(stub: ReturnType<typeof createFigma>) {
  new Function("figma", code)(stub.figma);
  while (!stub.result.message) await Bun.sleep(1);
  return stub.result.message;
}

test("draws every screen over interface_background and leaves the rest of the file alone", async () => {
  const stub = createFigma();
  expect(await run(stub)).toBe("Drew 18 ox_lib screens.");
  const page = stub.pages.find((p) => p.name === "ox_lib - ng")!;
  const frames = page.children.filter((n: any) => n.type === "FRAME");
  expect(frames).toHaveLength(18);
  for (const f of frames) {
    expect(f.children[0].type).toBe("INSTANCE");
    expect(f.children[0].name).toBe("interface_background");
    expect(f.children.length).toBeGreaterThan(1);
    expect(f.x).toBeGreaterThan(stub.placed.x + stub.placed.width);
  }
  expect(page.children[0].id).toBe(stub.placed.id);
  expect(stub.pages.filter((p) => p.name !== "ox_lib - ng").map((p) => p.children.length)).toEqual([0, 1]);
});

test("a second run adds a new set and reuses the colours", async () => {
  const stub = createFigma();
  await run(stub);
  const colours = stub.variables.length;
  delete stub.result.message;
  await run(stub);
  const frames = stub.pages[1]!.children.filter((n: any) => n.type === "FRAME");
  expect(frames).toHaveLength(36);
  expect(new Set(frames.map((f: any) => `${f.x},${f.y}`)).size).toBe(36);
  expect(stub.variables).toHaveLength(colours);
});

test("explains a missing page", async () => {
  expect(await run(createFigma(["Interface"]))).toContain('no page named "ox_lib - ng"');
});
