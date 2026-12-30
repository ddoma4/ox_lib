import { cn } from "@heroui/react";
import { useCallback, useRef, useState } from "react";
import { LibIcon } from "../../components/LibIcon";
import { Markdown } from "../../components/Markdown";
import { useNuiEvent } from "../../nui";
import type { Draw } from "../../nui/schema";
import { resolveColor } from "../../utils/color";
import { svgUrl } from "../../utils/svg";

interface Place { x?: number | undefined; y?: number | undefined; scale?: number | undefined }

function apply(el: HTMLElement, { x, y, scale }: Place) {
  const shown = x !== undefined && y !== undefined;
  el.style.visibility = shown ? "visible" : "hidden";
  if (shown) el.style.transform = `translate(${x * 100}vw, ${y * 100}vh) translate(-50%, -50%) scale(${scale ?? 1})`;
}

/** Text and images that scripts draw on the screen or in the world. */
export function Draws() {
  const [draws, setDraws] = useState<Draw[]>([]);
  // World drawings move every frame, so their places skip React and go straight to the elements.
  const places = useRef(new Map<string, Place>());
  const elements = useRef(new Map<string, HTMLElement>());

  const place = (id: string, at: Place) => {
    places.current.set(id, at);
    const el = elements.current.get(id);
    if (el) apply(el, at);
  };

  useNuiEvent("draw", (d) => {
    if (!d.world) place(d.id, { x: d.x, y: d.y });
    setDraws((list) => (list.some((o) => o.id === d.id) ? list.map((o) => (o.id === d.id ? d : o)) : [...list, d]));
  });
  useNuiEvent("moveDraws", (moves) => moves.forEach(({ id, ...at }) => place(id, at)));
  useNuiEvent("removeDraw", (id) => {
    places.current.delete(id);
    setDraws((list) => list.filter((d) => d.id !== id));
  });

  const register = useCallback((id: string, el: HTMLElement | null) => {
    if (!el) { elements.current.delete(id); return; }
    elements.current.set(id, el);
    // The first place can arrive before the element exists.
    apply(el, places.current.get(id) ?? {});
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {draws.map((d) => <Item key={d.id} draw={d} register={register} />)}
    </div>
  );
}

function Item({ draw, register }: { draw: Draw; register: (id: string, el: HTMLElement | null) => void }) {
  const { id } = draw;
  const ref = useCallback((el: HTMLDivElement | null) => register(id, el), [id, register]);
  return (
    <div ref={ref} className="absolute top-0 left-0 w-max will-change-transform" style={{ opacity: draw.opacity, visibility: "hidden" }}>
      {draw.kind === "text" ? <DrawnText draw={draw} /> : <DrawnImage draw={draw} />}
    </div>
  );
}

export function DrawnText({ draw }: { draw: Draw }) {
  const panel = draw.background === true;
  const color = typeof draw.background === "string" ? resolveColor(draw.background) : undefined;
  return (
    <div
      className={cn("flex max-w-[40vw] items-center gap-2 leading-snug", panel && "ox-panel", (panel || color) && "rounded-xl px-3 py-1.5", !panel && !color && "text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.9),0_0_1px_rgb(0_0_0/0.8)]")}
      style={{ fontSize: draw.size ?? 16, fontWeight: draw.weight ?? 500, textAlign: draw.align ?? "center", ...(color ? { backgroundColor: color, color: "#fff" } : {}), ...(draw.color ? { color: resolveColor(draw.color) } : {}) }}
    >
      {draw.icon && <LibIcon icon={draw.icon} />}
      <Markdown>{draw.text}</Markdown>
    </div>
  );
}

function DrawnImage({ draw }: { draw: Draw }) {
  const src = draw.svg ? svgUrl(draw.svg) : draw.url;
  return (
    <img
      src={src} alt="" draggable={false} onError={() => console.warn(`ox_lib: could not load image '${draw.url ?? "svg"}'`)}
      className="max-w-none object-contain" style={{ width: draw.width ?? 128, height: draw.height ?? "auto", borderRadius: draw.radius }}
    />
  );
}
