import { Chip, Surface } from "@heroui/react";
import { useState } from "react";
import { LibIcon } from "../../components/LibIcon";
import { useNuiEvent } from "../../nui";
import type { Events } from "../../nui/schema";

const kb = (n: number) => (n >= 1024 ? `${(n / 1024).toFixed(1)} MB` : `${Math.round(n)} KB`);
/** Callbacks are judged by how long a player would notice. */
const tone = (ms: number) => (ms < 100 ? "success" : ms < 400 ? "warning" : "danger");

export function DebugOverlay() {
  const [data, setData] = useState<Events["debugStats"]>(false);
  useNuiEvent("debugStats", setData);
  if (!data) return null;

  const stats = [
    ["Frame rate", `${data.fps} fps`],
    ["Points", String(data.points)],
    ["Nearby points", String(data.nearby)],
    ["Closest point", data.closest === undefined ? "None" : `${data.closest.toFixed(1)} m`],
    ["Lua memory", kb(data.memory)],
    ["UI messages", `${data.nui.sent} out, ${data.nui.received} in /s`],
    ["UI traffic", `${kb(data.nui.bytes / 1024)}/s`],
  ];

  return (
    <Surface className="ox-panel pointer-events-none fixed right-4 bottom-4 z-[80] flex w-80 flex-col gap-3 rounded-2xl p-4 text-xs">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><LibIcon icon="gauge-high" className="text-accent" />ox_lib debug</h2>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
        {stats.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="text-end">{v}</dd></div>)}
      </dl>
      {data.resources.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="font-medium">Resources using points</h3>
          {data.resources.slice(0, 6).map((r) => (
            <div key={r.name} className="flex justify-between gap-4 tabular-nums"><span className="truncate text-muted">{r.name}</span><span>{r.points} points, {kb(r.memory)}</span></div>
          ))}
        </section>
      )}
      <section className="flex flex-col gap-1">
        <h3 className="font-medium">Latest callbacks</h3>
        {!data.callbacks.length && <p className="text-muted">None yet</p>}
        {data.callbacks.slice(0, 8).map((c, i) => (
          <div key={i} className="flex items-center justify-between gap-4"><span className="truncate text-muted">{c.name}</span><Chip size="sm" variant="soft" color={tone(c.duration)} className="tabular-nums">{c.duration} ms</Chip></div>
        ))}
      </section>
    </Surface>
  );
}
