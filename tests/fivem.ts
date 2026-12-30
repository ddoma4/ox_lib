import { EventEmitter } from "node:events";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dir, "..");
export const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/** Just enough of FiveM's JavaScript environment to run the built bundles. */
export function fakeFiveM(context: "client" | "server", overrides: Record<string, any> = {}) {
  const events = new EventEmitter();
  events.setMaxListeners(0);
  const kvp = new Map<string, any>();
  const nui: any[] = [];
  const net: any[][] = [];
  const calls: any[][] = [];
  const commands = new Map<string, Function>();
  const errors: string[] = [];
  const bags: Record<string, any> = {};
  const bag = (name: string) => {
    const data: any = (bags[name] ??= {});
    return new Proxy(data, { get: (t, k: string) => (k === "set" ? (key: string, v: any) => { t[key] = v; stateHandlers.forEach((h) => h(name, key, v)); } : t[k]) });
  };
  const stateHandlers: ((bag: string, key: string, v: any) => void)[] = [];
  let focus: any[] = [false, false];

  const host: any = {
    GetCurrentResourceName: () => "ox_lib", GetGameName: () => (context === "server" ? "fxserver" : "fivem"),
    IsDuplicityVersion: () => context === "server", GetInvokingResource: () => null,
    LoadResourceFile: (_: string, f: string) => {
      if (f === "web/build/index.html") return "<html>";
      return existsSync(path.join(root, f)) ? readFileSync(path.join(root, f), "utf8") : null;
    },
    GetResourceMetadata: () => null, GetNumResourceMetadata: () => 0, GetResourcePath: () => root,
    GetConvar: (_: string, d: any) => d, GetConvarInt: (_: string, d: any) => d, GetConvarBool: (_: string, d: any) => d,
    GetResourceKvpString: (k: string) => kvp.get(k) ?? null, GetResourceKvpInt: (k: string) => kvp.get(k) ?? 0,
    SetResourceKvp: (k: string, v: any) => { kvp.set(k, v); }, SetResourceKvpInt: (k: string, v: any) => { kvp.set(k, v); }, DeleteResourceKvp: (k: string) => { kvp.delete(k); },
    PlayerId: () => 0, GetPlayerServerId: () => 1, PlayerPedId: () => 100, GetGameTimer: () => Math.floor(performance.now()),
    GetVehiclePedIsIn: () => 0, GetCurrentPedWeapon: () => [false, 0], GetFrameTime: () => 1 / 60,
    SetNuiFocus: (...a: any[]) => { focus = a; }, IsNuiFocused: () => focus[0], IsNuiFocusKeepingInput: () => false, SetNuiFocusKeepInput() {},
    SendNuiMessage: (s: string) => { nui.push(JSON.parse(s)); },
    RegisterNuiCallbackType() {}, RegisterCommand: (n: string, f: Function) => { commands.set(n, f); },
    AddStateBagChangeHandler: (key: string, name: string, f: Function) => { stateHandlers.push((b, k, v) => { if (k === key && (!name || name === b)) f(b, k, v, 0, false); }); },
    GetControlInstructionalButton: () => "t_Z",
    on: (n: string, f: any) => events.on(n, f), onNet: (n: string, f: any) => events.on(n, f),
    removeEventListener: (n: string, f: any) => events.off(n, f),
    emit: (n: string, ...a: any[]) => { events.emit(n, ...a); }, emitNet: (n: string, ...a: any[]) => { net.push([n, ...a]); },
    GlobalState: bag("global"), LocalPlayer: { state: bag("player:1") }, Player: (id: any) => ({ state: bag(`player:${id}`) }), Entity: (id: any) => ({ state: bag(`entity:${id}`) }),
    setTimeout, msgpack_pack: (v: any) => new TextEncoder().encode(JSON.stringify(v)), exports: {}, require,
    ...overrides,
  };
  const globalObject = new Proxy(host, {
    get(t, k: string) {
      if (k in t) return t[k];
      if (typeof k !== "string" || !/^[A-Z]/.test(k)) return undefined;
      if (k in globalThis) return (globalThis as any)[k];
      // Any other native: record the call. Is*/Does*/Has* are false, the rest return 0.
      return (...a: any[]) => { calls.push([k, ...a]); return /^(Is|Does|Has|Network(Is|Does))/.test(k) ? false : 0; };
    },
  });

  const log = { ...console, error: (...a: any[]) => { errors.push(a.join(" ")); }, log() {}, warn() {} };
  const code = readFileSync(path.join(root, `resource/${context}.js`), "utf8");
  new Function("globalThis", "console", code)(globalObject, log);

  return {
    host, nui, net, calls, kvp, commands, errors, bags, events,
    get focus() { return focus; },
    /** Calls an export the way another resource does. */
    export(name: string, ...args: any[]) {
      let fn: Function | undefined;
      events.emit(`__cfx_export_ox_lib_${name}`, (f: Function) => { fn = f; });
      if (!fn) throw new Error(`no export '${name}'`);
      return fn(...args);
    },
    /** Sends a NUI callback, resolving with its response. */
    callback: (name: string, data?: any) => new Promise<any>((resolve, reject) => {
      if (!events.emit(`__cfx_nui:${name}`, data, resolve)) reject(new Error(`no NUI callback '${name}'`));
    }),
    last: (action: string) => nui.findLast((m) => m.action === action)?.data,
    setState: (name: string, key: string, v: any) => bag(name).set(key, v),
  };
}
