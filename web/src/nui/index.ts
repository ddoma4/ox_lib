import { useEffect, useRef } from "react";
import { isEnvBrowser } from "../utils/misc";
import { alias } from "./alias";
import { events, type Callbacks, type EventInput, type Events } from "./schema";

type Name = keyof Events;
type Handler = (data: never) => void;

const names = new Map(Object.keys(events).map((n) => [alias(n), n as Name]));
const handlers = new Map<Name, Set<Handler>>();

window.addEventListener("message", (e: MessageEvent) => {
  const name = names.get(e.data?.action);
  if (!name) return;
  const result = events[name].safeParse(e.data.data);
  if (!result.success) {
    // Shown in the F8 console, so that script authors can find the mistake.
    const issue = result.error.issues[0];
    console.warn(`ox_lib: invalid data for '${name}' at '${issue?.path.join(".") ?? ""}': ${issue?.message ?? ""}`);
    return;
  }
  handlers.get(name)?.forEach((h) => h(result.data as never));
});

/** Handles one kind of message from the game. The data is already validated. */
export function useNuiEvent<K extends Name>(name: K, handler: (data: Events[K]) => void) {
  const saved = useRef(handler);
  useEffect(() => { saved.current = handler; });
  useEffect(() => {
    const h: Handler = (data) => saved.current(data);
    const set = handlers.get(name) ?? new Set();
    handlers.set(name, set.add(h));
    return () => { set.delete(h); };
  }, [name]);
}

const nativeFetch = window.fetch.bind(window);

if (!isEnvBrowser()) {
  // Nothing else in the page may talk to the game or the network.
  window.fetch = () => Promise.reject(new Error("fetch is disabled"));
  window.XMLHttpRequest = undefined as never;
}

type Mock = { [K in keyof Callbacks]?: (data: Callbacks[K][0]) => Callbacks[K][1] };
let mock: Mock = {};
/** Browser-only answers to callbacks, set by the dev panel. */
export const setMock = (m: Mock) => { mock = m; };

/** Sends a callback to the game and returns its answer. */
export async function fetchNui<K extends keyof Callbacks>(
  name: K,
  ...[data]: undefined extends Callbacks[K][0] ? [Callbacks[K][0]?] : [Callbacks[K][0]]
): Promise<Callbacks[K][1]> {
  if (isEnvBrowser()) {
    console.debug(`NUI callback '${name}'`, data);
    return (mock[name] as ((d: unknown) => Callbacks[K][1]) | undefined)?.(data) ?? (1 as Callbacks[K][1]);
  }
  const resource = window.GetParentResourceName?.() ?? "ox_lib";
  const body = JSON.stringify(data);
  const response = await nativeFetch(`https://${resource}/${alias(name)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    ...(body === undefined ? {} : { body }),
  });
  return response.json();
}

/** Pretends the game sent a message. Used by the dev panel. */
export function debugData<K extends Name>(name: K, data?: EventInput<K>) {
  if (isEnvBrowser()) window.dispatchEvent(new MessageEvent("message", { data: { action: alias(name), data } }));
}
