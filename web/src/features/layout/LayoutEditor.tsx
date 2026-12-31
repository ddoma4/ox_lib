import { Button, cn, Surface } from "@heroui/react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { LibIcon } from "../../components/LibIcon";
import type { MovableId } from "../../components/Movable";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Icon, Layout } from "../../nui/schema";
import { useUi } from "../../stores/ui";
import { anchorStyle, MARGIN } from "../../utils/anchor";
import { clamp } from "../../utils/misc";

const ELEMENTS: { id: MovableId; name: "notifications" | "text_ui" | "progress"; icon: Icon; size: string; start: { x: number; y: number } }[] = [
  { id: "notify", name: "notifications", icon: "bell", size: "w-80 h-16", start: { x: 1, y: 0 } },
  { id: "textUi", name: "text_ui", icon: "keyboard", size: "w-60 h-12", start: { x: 1, y: 0.5 } },
  { id: "progress", name: "progress", icon: "bars-progress", size: "w-90 h-16", start: { x: 0.5, y: 0.92 } },
];
const SNAP = 0.015;
const snap = (n: number) => [0, 0.5, 1].find((s) => Math.abs(n - s) < SNAP) ?? n;
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function LayoutEditor() {
  const locale = useUi((s) => s.locale);
  const setLayout = useUi((s) => s.setLayout);
  const [draft, setDraft] = useState<Layout | null>(null);
  const drag = useRef<{ id: MovableId; dx: number; dy: number } | null>(null);

  useNuiEvent("editLayout", setDraft);

  const close = (save: boolean) => {
    if (save && draft) setLayout(draft);
    void fetchNui("saveLayout", save && draft ? draft : false);
    setDraft(null);
  };

  useEffect(() => {
    if (!draft) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.code === "Escape") close(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!draft) return null;

  const down = (id: MovableId) => (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    drag.current = { id, dx: e.clientX - box.left, dy: e.clientY - box.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    // The place is a share of the free space, so it also fits other screen sizes.
    const x = (e.clientX - d.dx - MARGIN) / (window.innerWidth - 2 * MARGIN - e.currentTarget.offsetWidth);
    const y = (e.clientY - d.dy - MARGIN) / (window.innerHeight - 2 * MARGIN - e.currentTarget.offsetHeight);
    setDraft((l) => ({ ...l, [d.id]: { x: snap(clamp(x, 0, 1)), y: snap(clamp(y, 0, 1)) } }));
  };
  const nudge = (id: MovableId, at: { x: number; y: number }) => (e: KeyboardEvent) => {
    const by = KEYS[e.key];
    if (!by) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.05 : 0.01;
    setDraft((l) => ({ ...l, [id]: { x: clamp(at.x + by[0] * step, 0, 1), y: clamp(at.y + by[1] * step, 0, 1) } }));
  };

  return (
    <div className="fixed inset-0 z-[70] bg-backdrop">
      <span className="absolute inset-y-0 left-1/2 border-s border-dashed border-white/25" />
      <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/25" />
      {ELEMENTS.map(({ id, name, icon, size, start }) => {
        const at = draft[id] ?? start;
        return (
          <button
            key={id} type="button" aria-label={locale.settings[name]}
            onPointerDown={down(id)} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onKeyDown={nudge(id, at)}
            className={cn("ox-panel absolute flex cursor-grab touch-none items-center justify-center gap-3 rounded-2xl text-sm font-medium outline-2 outline-offset-2 outline-transparent outline-dashed hover:outline-accent focus-visible:outline-accent active:cursor-grabbing", size)}
            style={anchorStyle(at)}
          >
            <LibIcon icon={icon} className="text-accent" />{locale.settings[name]}<LibIcon icon="up-down-left-right" className="text-muted" />
          </button>
        );
      })}
      <Surface className="ox-panel absolute top-1/3 left-1/2 flex -translate-1/2 flex-col items-center gap-3 rounded-3xl p-5 text-center">
        <div><h2 className="text-base font-semibold">{locale.settings.layout_edit}</h2><p className="text-sm text-muted">{locale.settings.layout_hint}</p></div>
        <div className="flex gap-2">
          <Button variant="ghost" onPress={() => setDraft({})}>{locale.settings.reset}</Button>
          <Button variant="tertiary" onPress={() => close(false)}>{locale.cancel}</Button>
          <Button onPress={() => close(true)}>{locale.settings.save}</Button>
        </div>
      </Surface>
    </div>
  );
}
