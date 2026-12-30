import { cn, Surface } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { LibIcon } from "../../components/LibIcon";
import { Markdown } from "../../components/Markdown";
import { Movable } from "../../components/Movable";
import { useNuiEvent } from "../../nui";
import type { Events, Icon } from "../../nui/schema";
import { animationMs } from "../../stores/theme";
import { useUi } from "../../stores/ui";
import { resolveColor } from "../../utils/color";
import { partStyle, toStyle } from "../../utils/style";

type Toast = Events["notify"] & { key: string; run: number; place: Place };

const PLACES = {
  "top-left": "top-0 left-0 items-start", "top-center": "top-0 inset-x-0 items-center", "top-right": "top-0 right-0 items-end",
  "center-left": "inset-y-0 left-0 items-start justify-center", center: "inset-0 items-center justify-center", "center-right": "inset-y-0 right-0 items-end justify-center",
  "bottom-left": "bottom-0 left-0 items-start", "bottom-center": "bottom-0 inset-x-0 items-center", "bottom-right": "bottom-0 right-0 items-end",
};
type Place = keyof typeof PLACES;

const TYPES: Record<string, { icon: Icon; tone: string }> = {
  error: { icon: "circle-xmark", tone: "text-danger" },
  success: { icon: "circle-check", tone: "text-success" },
  warning: { icon: "circle-exclamation", tone: "text-warning" },
  info: { icon: "circle-info", tone: "text-accent" },
};

const toPlace = (position = "top-right"): Place => {
  const p = position === "top" ? "top-center" : position === "bottom" ? "bottom-center" : position;
  return p in PLACES ? (p as Place) : "top-right";
};

let nextKey = 0;

export function Notifications() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useNuiEvent("notify", (data) => {
    if (!data.title && !data.description) return;
    setToasts((list) => {
      const old = data.id === undefined ? undefined : list.find((t) => t.id === data.id);
      const toast: Toast = { ...data, key: old?.key ?? `t${nextKey++}`, run: (old?.run ?? 0) + 1, place: toPlace(data.position) };
      // The same id updates the notification in place and restarts its timer.
      return old ? list.map((t) => (t === old ? toast : t)) : [...list, toast];
    });
  });

  const remove = (key: string) => setToasts((list) => list.filter((t) => t.key !== key));
  // A place the player chose replaces the script's choice, so everything goes into one list.
  const custom = useUi((s) => s.layout.notify);
  const groups = custom ? (toasts.length ? [{ place: (custom.y > 0.5 ? "bottom-right" : "top-right") as Place, list: toasts }] : [])
    : [...new Set(toasts.map((t) => t.place))].map((place) => ({ place, list: toasts.filter((t) => t.place === place) }));

  return groups.map(({ place, list }) => (
    <Movable key={place} id="notify" className={cn("z-[60] flex-col gap-2 p-4", PLACES[place])}>
      <div role="status" aria-live="polite" className={cn("flex gap-2", place.startsWith("bottom") ? "flex-col-reverse" : "flex-col")}>
        {list.map((t) => <Notification key={t.key} toast={t} onDone={() => remove(t.key)} />)}
      </div>
    </Movable>
  ));
}

const RADIUS = 17;
const LENGTH = 2 * Math.PI * RADIUS;

export function Notification({ toast, onDone }: { toast: Omit<Toast, "key">; onDone: () => void }) {
  // The run that has ended, so that updating a notification brings it back.
  const [ended, setEnded] = useState(0);
  const leaving = ended === toast.run;
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const duration = toast.duration || 3000;

  useEffect(() => {
    const hide = setTimeout(() => setEnded(toast.run), duration);
    const end = setTimeout(() => done.current(), duration + animationMs());
    return () => { clearTimeout(hide); clearTimeout(end); };
  }, [toast.run, duration]);

  const type = TYPES[toast.type ?? "info"] ?? TYPES.info!;
  const color = resolveColor(toast.iconColor);
  const side = toast.place.includes("left") ? "-2rem" : toast.place.includes("right") ? "2rem" : "0";

  return (
    <Surface
      data-leaving={leaving || undefined}
      className="ox-panel ox-toast flex w-80 gap-3 rounded-2xl p-3"
      style={{ "--ox-from": toast.place.startsWith("bottom") ? "1rem" : "-1rem", "--ox-to": side, ...toStyle(toast.style) } as React.CSSProperties}
    >
      <div className={cn("relative grid size-9 shrink-0 place-items-center", type.tone, toast.alignIcon === "top" ? "self-start" : "self-center")} style={color ? { color } : undefined}>
        <span className="absolute inset-0.5 rounded-full bg-current opacity-15" />
        {toast.showDuration !== false && (
          <svg key={toast.run} viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle
              cx="18" cy="18" r={RADIUS} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={LENGTH}
              style={{ "--ox-ring": LENGTH, animation: `ox-ring ${duration}ms linear forwards` } as React.CSSProperties}
            />
          </svg>
        )}
        <LibIcon icon={toast.icon ?? type.icon} animation={toast.iconAnimation} className="relative" />
      </div>
      <div className="min-w-0 self-center text-sm">
        {toast.title && <Markdown className="font-medium wrap-break-word">{toast.title}</Markdown>}
        {toast.description && (
          <div className="wrap-break-word text-muted" style={partStyle(toast.style, ".description")}><Markdown>{toast.description}</Markdown></div>
        )}
      </div>
    </Surface>
  );
}
