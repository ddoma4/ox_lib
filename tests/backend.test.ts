import { expect, test } from "bun:test";
import path from "node:path";

// Runs in its own process, because the bundle sets globals and opens a database. It needs Node 22,
// which FXServer uses: Bun's node:sqlite cannot open the second, read-only connection.
const node = process.env.OX_NODE ?? Bun.which("node");
const script = `
const { EventEmitter } = require("node:events"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const root = process.argv[1], db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ox-")), "ox.db"), ev = new EventEmitter();
ev.setMaxListeners(0);
const locale = Object.assign(() => {}, { ox_lib: { getLocaleKey: () => "en" } });
Object.assign(globalThis, {
  source: 1, GlobalState: {}, exports: locale, getPlayers: () => [], getPlayerTokens: () => ["t1", "t2", "t3"], getPlayerIdentifiers: () => ["license:abc"],
  GetCurrentResourceName: () => "ox_lib", GetInvokingResource: () => null, GetGameName: () => "fxserver", IsDuplicityVersion: () => true, GetResourceState: () => "missing",
  GetConvar: (n, d) => (n === "ox_db" ? db : d), GetConvarInt: (n, d) => d, GetConvarBool: (n, d) => n === "ox_enableUserSystem" || d,
  LoadResourceFile: (_, f) => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch { return null; } },
  GetPlayerIdentifierByType: () => "license:abc", GetNumResourceMetadata: () => 0, GetResourceMetadata: () => null, AddStateBagChangeHandler() {},
  on: (n, f) => ev.on(n, f), onNet: (n, f) => ev.on(n, f), emit: (n, ...a) => ev.emit(n, ...a),
});
require(path.join(root, "dist/server/server.cjs"));
const connect = () => new Promise((r) => ev.emit("playerConnecting", "Bob", () => {}, { defer() {}, done: (reason) => r(reason ?? "allowed") }));
const dbFind = (q) => { let f; ev.emit("__cfx_export_ox_lib_dbFindAll", (x) => { f = x; }); return f(q); };
(async () => {
  const first = await connect(), second = await connect();
  console.log("RESULT" + JSON.stringify({ first, second, users: dbFind('SELECT license FROM "user"'), tokens: dbFind('SELECT count(*) n FROM "user_tokens"')[0].n }));
  process.exit(0);
})();`;

test.skipIf(!node)("the user backend starts, creates its database and lets a player in", async () => {
  const p = Bun.spawn([node!, "-e", script, path.resolve(import.meta.dir, "..")], { stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  const result = /RESULT(.*)/.exec(out)?.[1];
  if (!result) throw new Error(`backend did not run:\n${out}\n${err}`.slice(0, 1500));
  const { first, second, users, tokens } = JSON.parse(result);
  expect({ first, second, tokens }).toEqual({ first: "allowed", second: "allowed", tokens: 3 });
  expect(users).toHaveLength(1);
}, 20000);
