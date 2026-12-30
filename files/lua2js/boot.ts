import { createRuntime, type Modules, type NativeSpec } from "./runtime.ts";
import { LuaError, LuaTable, toJS, toLua, Vec, type LuaFunction, type Result, type Value } from "./values.ts";

export interface BootOptions {
  context: "client" | "server";
  scripts: string[];
  modules: Modules;
  natives: NativeSpec;
}

/** Several values, or a vector, cannot cross an export from JS: `init.lua` unpacks this marker. */
export function packResults(r: Value[]): any {
  const plain = (v: Value) => (v instanceof Vec ? { __ox_vec: [...v.v] } : (toJS(v) ?? null));
  if (r.length <= 1 && !(r[0] instanceof Vec)) return toJS(r[0]);
  return { __ox_ret: r.length, v: r.map(plain) };
}

/** Recreates the parts of the CfxLua environment that ox_lib uses, then runs its scripts in order. */
export function boot(host: any, { context, scripts, modules, natives }: BootOptions) {
  const $ = createRuntime(host, { natives, modules });
  const { E, lua, luaMulti, thread, tostring } = $;
  const server = context === "server";
  const resource: string = host.GetCurrentResourceName();
  /** Results of a call that must not suspend. */
  const results = (r: Result, what: string): Value[] => {
    const v = $.run(r);
    if (!Array.isArray(v)) throw new LuaError(`${what} must not wait while it loads`);
    return v;
  };

  // --------------------------------------------------------------- scheduler
  let threads = 0;
  const wait = luaMulti("Wait", function* (ms: number = 0) { yield Math.max(0, ms); return []; });
  const createThread = lua("CreateThread", (f: Value) => { host.setTimeout(() => thread(f, [], "CreateThread"), 0); return ++threads; });
  const createThreadNow = lua("CreateThreadNow", (f: Value) => { const id = ++threads; thread(f, [id], "CreateThreadNow"); return id; });
  const setTimeout = lua("SetTimeout", (ms: number, f: Value) => { host.setTimeout(() => thread(f, [], "SetTimeout"), ms); });

  const promises = new WeakMap<LuaTable, Promise<Value>>();
  const promiseClass = new LuaTable();
  promiseClass.set("__index", promiseClass);
  promiseClass.set("new", lua("promise.new", () => {
    const p = new LuaTable();
    let done!: (v: Value) => void, fail!: (e: any) => void;
    // Wrapped so that a Lua value with a `then` field is never treated as a promise.
    const inner = new Promise<{ v: Value }>((res, rej) => { done = (v) => res({ v }); fail = rej; });
    inner.catch(() => {});
    promises.set(p, inner as Promise<any>);
    p.mt = promiseClass;
    p.set("resolve", lua("resolve", (_: Value, v: Value) => done(v)));
    p.set("reject", lua("reject", (_: Value, e: Value) => fail(new LuaError(e))));
    return p;
  }));
  const awaitPromise = luaMulti("Await", function* (p: Value) {
    if (p instanceof LuaTable && promises.has(p)) return [((yield promises.get(p)!) as { v: Value }).v];
    if (typeof p?.then === "function") return [toLua(yield p)];
    throw new LuaError("Citizen.Await expects a promise");
  });

  // ------------------------------------------------------------------ events
  const on = (register: Function) => lua("AddEventHandler", (name: string, f?: LuaFunction) => {
    if (!f) { register(name, () => {}); return undefined; }
    const handler = (...args: any[]) => thread(f, args.map((a) => toLua(a)), `event '${name}'`);
    register(name, handler);
    return new LuaTable([], [["name", name], ["key", handler]]);
  });
  const emit = (f: Function) => lua("TriggerEvent", (...args: Value[]) => { f(...args.map((a) => (a === undefined ? null : toJS(a)))); });

  // ------------------------------------------------------------------- state
  const stateBag = (bag: any): LuaTable => {
    const t = new LuaTable();
    const setter = lua("state.set", (_: Value, k: string, v: Value, replicated?: boolean) => { bag.set(k, toJS(v) ?? null, !!replicated); });
    t.mt = $.lib({
      __index: (_: Value, k: string) => (k === "set" ? setter : toLua(bag[k])),
      __newindex: (_: Value, k: string, v: Value) => { bag.set(k, toJS(v) ?? null, server); },
    });
    return t;
  };
  const entity = (name: string) => lua(name, (id: Value) => new LuaTable([], [["state", stateBag(host[name](id).state)]]));

  // ----------------------------------------------------------------- exports
  const publish = (name: string, f: Value) => {
    host.on(`__cfx_export_${resource}_${name}`, (setCB: Function) => setCB((...args: any[]) => {
      const r = $.run($.call(f, args.map((a) => toLua(a))));
      return Array.isArray(r) ? packResults(r) : r.then(packResults);
    }));
  };
  const exportsTable = new LuaTable();
  exportsTable.mt = $.lib({
    __call: (_: Value, name: string, f: Value) => publish(name, f),
    __index: (_: Value, name: string) => {
      const t = new LuaTable();
      t.mt = $.lib({
        __index: (_: Value, fn: string) => luaMulti(`exports.${name}.${fn}`, (_self: Value, ...args: Value[]) =>
          $.foreign((...a: any[]) => host.exports[name][fn](...a), args)),
      });
      return t;
    },
  });

  // --------------------------------------------------------------------- NUI
  const registerNui = lua("RegisterNUICallback", (name: string, f: Value) => {
    host.RegisterNuiCallbackType(name);
    host.on(`__cfx_nui:${name}`, (data: any, cb: Function) =>
      // JSON keys stay strings, as json.decode leaves them in Lua.
      thread(f, [toLua(data, false), lua("cb", (v: Value) => cb(toJS(v, true)))], `NUI callback '${name}'`));
  });
  const encode = (v: Value, options?: LuaTable): string => {
    const js = toJS(v, true) ?? null;
    const sorted = (x: any): any =>
      Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x;
    return JSON.stringify(options?.get("sort_keys") ? sorted(js) : js, null, options?.get("indent") ? 2 : undefined);
  };
  const json = $.lib({
    encode,
    decode: (s: Value) => { if (typeof s !== "string") throw new LuaError("json.decode expects a string"); return toLua(JSON.parse(s), false); },
    load: (path: string) => {
      const s = host.LoadResourceFile(resource, `${path.replaceAll(".", "/")}.json`);
      if (!s) throw new LuaError(`json file '${path}' not found`);
      return toLua(JSON.parse(s), false);
    },
  });

  const http = lua("PerformHttpRequest", (url: string, cb: Value, method = "GET", data = "", headers?: LuaTable) => {
    const body = method === "GET" || method === "HEAD" ? undefined : data;
    host.fetch(url, { method, body, headers: { "User-Agent": "ox_lib", ...(headers ? toJS(headers) : {}) } }).then(
      async (r: Response) => {
        const t = await r.text();
        const h = toLua(Object.fromEntries(r.headers as any));
        thread(cb, r.ok ? [r.status, t, h, undefined] : [r.status, undefined, h, t], "PerformHttpRequest");
      },
      (e: Error) => thread(cb, [0, undefined, new LuaTable(), String(e.message)], "PerformHttpRequest"),
    );
  });
  const readdir = lua("readdir", (path: string) => {
    let names: string[];
    try { names = (host.require ?? require)("fs").readdirSync(path); } catch { return undefined; }
    let i = 0;
    return $.lib({ lines: () => lua("lines", () => names[i++]), close: () => undefined });
  });

  $.lib({
    Wait: wait, CreateThread: createThread, SetTimeout: setTimeout, promise: promiseClass,
    Citizen: $.lib({
      Wait: wait, CreateThread: createThread, CreateThreadNow: createThreadNow, SetTimeout: setTimeout, Await: awaitPromise,
      Trace: (s: Value) => { console.log(tostring(s).replace(/\n$/, "")); },
      ResultAsString: () => undefined,
      // Only used for Lua stack traces, which do not exist here.
      InvokeNative: () => "",
    }),
    AddEventHandler: on(host.on), RegisterNetEvent: on(host.onNet), RegisterServerEvent: on(host.onNet),
    RemoveEventHandler: (h: LuaTable) => { host.removeEventListener(h.get("name"), h.get("key")); },
    TriggerEvent: emit(host.emit),
    ...(server
      ? { TriggerClientEvent: emit(host.emitNet), TriggerLatentClientEvent: emit(host.TriggerLatentClientEvent), PerformHttpRequest: http }
      : { TriggerServerEvent: emit(host.emitNet), TriggerLatentServerEvent: emit(host.TriggerLatentServerEvent), RegisterNUICallback: registerNui }),
    GlobalState: stateBag(host.GlobalState), Entity: entity("Entity"), Player: entity("Player"),
    json, exports: exportsTable, io: $.lib({ readdir }),
    msgpack: $.lib({ pack: (v: Value) => host.msgpack_pack(toJS(v) ?? null), setoption: () => undefined }),
    noop: () => undefined,
  }, E);
  if (!server) E.set("LocalPlayer", new LuaTable([], [["state", stateBag(host.LocalPlayer.state)]]));

  // --------------------------------------------------------- lib, as in init.lua
  let status: Value = "ox_lib has not yet loaded.";
  const lib = new LuaTable([], [["name", resource], ["context", context]]);
  lib.mt = $.lib({
    __newindex: (t: LuaTable, k: string, f: Value) => {
      t.set(k, f);
      if ($.origin?.startsWith("resource/")) publish(k, f);
    },
    __index: luaMulti("import", (t: LuaTable, k: string) => {
      const m = modules[`imports/${k}`];
      if (!m) return [undefined];
      // Set first, so that a module which refers to itself does not load twice.
      const v = results($.call(m($, E), []), `imports/${k}`)[0];
      if (t.get(k) === undefined || v !== undefined) t.set(k, v ?? E.get("noop"));
      return [t.get(k)];
    }),
  });
  E.set("lib", lib);
  E.set("cache", new LuaTable([], [["resource", resource], ["game", host.GetGameName()]]));
  lib.set("hasLoaded", lua("hasLoaded", () => status));
  publish("hasLoaded", lib.get("hasLoaded"));
  lib.set("require", E.get("require"));
  lib.set("loadJson", json.get("load"));

  if (!host.LoadResourceFile(resource, "web/build/index.html")) {
    status = "^1Unable to load UI. Run 'bun run build' in ox_lib, or download a release.^0";
    throw new Error(status);
  }
  results($.call(E.get("require"), ["Ox.Class"]), "Ox.Class");
  status = true;

  for (const path of scripts) thread(modules[path]!($, E), [], path);
  return $;
}
