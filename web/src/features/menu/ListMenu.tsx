import { cn, Kbd, Surface } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { Bar } from "../../components/Bar";
import { LibIcon } from "../../components/LibIcon";
import { Markdown } from "../../components/Markdown";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Events, MenuItem } from "../../nui/schema";
import { useLive } from "../../stores/ui";
import { clamp } from "../../utils/misc";

const PLACES = { "top-left": "top-4 left-4", "top-right": "top-4 right-4", "bottom-left": "bottom-4 left-4", "bottom-right": "bottom-4 right-4" };
const DEBOUNCE = 100;

const valueAt = (item: MenuItem | undefined, i = 0) => {
  const v = item?.values?.[i];
  return typeof v === "object" ? v : v === undefined ? undefined : { label: v, description: undefined };
};

export function ListMenu() {
  const [menu, setMenu] = useState<Events["setMenu"]>({ items: [] } as unknown as Events["setMenu"]);
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState(0);
  const [scroll, setScroll] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const list = useRef<HTMLDivElement>(null);
  // One pending callback of each kind, so that holding a key does not flood the game.
  const pending = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const later = (name: string, send: () => unknown) => { clearTimeout(pending.current[name]); pending.current[name] = setTimeout(send, DEBOUNCE); };

  const announce = (items: MenuItem[], i: number, s: Record<number, number>, c: Record<number, boolean>) => {
    const item = items[i];
    if (!item) return;
    later("selected", () => void fetchNui("changeSelected", [i, item.values ? (s[i] ?? 0) : item.checked !== undefined ? (c[i] ?? false) : null, item.values ? "isScroll" : item.checked !== undefined ? "isCheck" : null]));
  };

  useNuiEvent("setMenu", (data) => {
    const s: Record<number, number> = {};
    const c: Record<number, boolean> = {};
    data.items.forEach((item, i) => {
      if (item.values) s[i] = clamp((item.defaultIndex ?? 1) - 1, 0, Math.max(0, item.values.length - 1));
      else if (item.checked !== undefined) c[i] = item.checked;
    });
    const start = clamp(data.startItemIndex ?? 0, 0, Math.max(0, data.items.length - 1));
    setMenu(data);
    setScroll(s);
    setChecked(c);
    setSelected(start);
    setVisible(true);
    announce(data.items, start, s, c);
  });
  const hide = () => { Object.values(pending.current).forEach(clearTimeout); setVisible(false); };
  useNuiEvent("closeMenu", hide);

  useEffect(() => {
    if (!visible) return;
    const { items } = menu;
    const onKey = (e: KeyboardEvent) => {
      const item = items[selected];
      const move = (by: number) => { const n = (selected + by + items.length) % items.length; setSelected(n); announce(items, n, scroll, checked); };
      const side = (by: number) => {
        if (!item?.values?.length) return;
        const n = ((scroll[selected] ?? 0) + by + item.values.length) % item.values.length;
        setScroll({ ...scroll, [selected]: n });
        later("index", () => void fetchNui("changeIndex", [selected, n]));
      };
      switch (e.code) {
        case "ArrowDown": move(1); break;
        case "ArrowUp": move(-1); break;
        case "ArrowRight": side(1); break;
        case "ArrowLeft": side(-1); break;
        case "Enter": case "NumpadEnter":
          if (!item || e.repeat) break;
          if (item.checked !== undefined && !item.values) {
            const n = !checked[selected];
            setChecked({ ...checked, [selected]: n });
            later("checked", () => void fetchNui("changeChecked", [selected, n]));
            break;
          }
          void fetchNui("confirmSelected", [selected, scroll[selected]]);
          if (item.close !== false) hide();
          break;
        case "Escape": case "Backspace":
          if (menu.canClose === false) break;
          hide();
          void fetchNui("closeMenu", e.code);
          break;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [selected, menu, visible]);

  if (!visible) return null;
  const item = menu.items[selected];
  const hint = valueAt(item, scroll[selected])?.description ?? item?.description;

  return (
    <div className={cn("pointer-events-none fixed z-40 flex w-92 flex-col gap-2", PLACES[menu.position ?? "top-left"])}>
      <Surface className="ox-panel flex flex-col rounded-3xl p-2">
        <header className="flex items-center justify-between gap-3 px-3 py-2">
          <Markdown className="min-w-0 truncate text-base font-semibold">{menu.title}</Markdown>
          <span className="text-xs text-muted tabular-nums">{selected + 1} / {menu.items.length}</span>
        </header>
        <div ref={list} role="listbox" aria-label={menu.title} className="flex max-h-[26.5rem] flex-col gap-1 overflow-hidden p-1">
          {menu.items.map((it, i) => <Item key={i} item={it} index={scroll[i] ?? 0} checked={checked[i] ?? false} selected={i === selected} />)}
        </div>
        <footer className="flex items-center justify-between gap-2 px-3 pt-2 pb-1 text-xs whitespace-nowrap text-muted">
          <span className="flex items-center gap-1.5"><Kbd><LibIcon icon="arrows-up-down" /></Kbd>Move</span>
          {item?.values && <span className="flex items-center gap-1.5"><Kbd><LibIcon icon="arrows-left-right" /></Kbd>Change</span>}
          <span className="flex items-center gap-1.5"><Kbd>Enter</Kbd>{item?.checked !== undefined && !item.values ? "Toggle" : "Select"}</span>
        </footer>
      </Surface>
      {hint && <Surface className="ox-panel rounded-2xl px-4 py-3 text-sm text-muted"><Markdown>{hint}</Markdown></Surface>}
    </div>
  );
}

function Item({ item, index, checked, selected }: { item: MenuItem; index: number; checked: boolean; selected: boolean }) {
  const text = useLive(item.label);
  if (!item.label) return null;
  return (
    <div role="option" aria-selected={selected} aria-label={text} className={cn("flex min-h-12 shrink-0 items-center gap-3 rounded-2xl px-3 py-2 text-sm", selected && "bg-accent text-accent-foreground")}>
      {item.icon && <LibIcon icon={item.icon} color={selected ? undefined : item.iconColor} animation={item.iconAnimation} className={cn("text-base", !selected && "text-muted")} />}
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="truncate font-medium">{text}</span>
        {item.progress !== undefined && !item.values && item.checked === undefined && <Bar value={item.progress} color={selected ? "currentColor" : item.colorScheme} label={text} />}
      </span>
      {item.values
        ? (
          <span className={cn("flex min-w-0 items-center gap-2 text-xs", !selected && "text-muted")}>
            <LibIcon icon="chevron-left" /><span className="max-w-32 truncate">{valueAt(item, index)?.label}</span><LibIcon icon="chevron-right" />
          </span>
        )
        : item.checked !== undefined && (
          // Shows state only: the menu is driven by keys. The icon keeps it readable without colour.
          <span role="img" aria-label={checked ? "On" : "Off"} className={cn("grid size-5 place-items-center rounded-md border text-xs", selected ? "border-current" : checked ? "border-accent bg-accent text-accent-foreground" : "border-border")}>
            {checked && <LibIcon icon="check" />}
          </span>
        )}
    </div>
  );
}
