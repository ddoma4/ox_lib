import { cn } from "@heroui/react";
import { useState } from "react";
import { LibIcon } from "../../components/LibIcon";
import { Presence } from "../../components/Presence";
import { fetchNui, useNuiEvent } from "../../nui";
import type { RadialItem } from "../../nui/schema";
import { useUi } from "../../stores/ui";
import { clamp } from "../../utils/misc";
import { INNER, pageItems, pageOf, segment, SIZE } from "./geometry";

export function RadialMenu() {
  const locale = useUi((s) => s.locale);
  const [visible, setVisible] = useState(false);
  const [menu, setMenu] = useState<{ items: RadialItem[]; sub: boolean; page: number }>({ items: [], sub: false, page: 1 });

  useNuiEvent("openRadialMenu", (data) => {
    if (!data) return setVisible(false);
    const index = data.option === undefined ? -1 : data.items.findIndex((i) => i.menu === data.option);
    setMenu({ items: data.items, sub: !!data.sub, page: pageOf(data.items.length, index) });
    setVisible(true);
  });
  useNuiEvent("refreshItems", (items) => setMenu((m) => ({ ...m, items })));

  const turn = async (by: 1 | -1) => {
    setVisible(false);
    if (!(await fetchNui("radialTransition"))) return;
    setMenu((m) => ({ ...m, page: m.page + by }));
    setVisible(true);
  };
  const isRoot = !menu.sub && menu.page === 1;
  const back = () => {
    if (menu.page > 1) void turn(-1);
    else if (menu.sub) void fetchNui("radialBack");
  };
  const centre = () => {
    if (!isRoot) return back();
    setVisible(false);
    void fetchNui("radialClose");
  };

  const { items, more } = pageItems(menu.items, menu.page);
  const entries: { item: RadialItem; press: () => void }[] = items.map(({ item, index }) => ({ item, press: () => void fetchNui("radialClick", index) }));
  if (more) entries.push({ item: { icon: "ellipsis", label: locale.more } as RadialItem, press: () => void turn(1) });

  return (
    <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
      <Presence visible={visible}>
        <div className="pointer-events-auto relative" style={{ width: SIZE, height: SIZE }} onContextMenu={(e) => { e.preventDefault(); back(); }}>
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0" role="menu">
            {/* A menu with one or two items still shows a whole ring. */}
            {[1, 2].filter((i) => i >= entries.length).map((i) => <path key={`empty${i}`} d={segment(i, entries.length).d} className="fill-overlay opacity-50" />)}
            {entries.map(({ item, press }, i) => (
              <path
                key={i} d={segment(i, entries.length).d} role="menuitem" aria-label={item.label} tabIndex={0} onClick={press}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") press(); }}
                className="peer cursor-(--cursor-interactive) fill-overlay stroke-border transition-colors outline-none hover:fill-accent focus-visible:fill-accent"
                strokeWidth="1"
              />
            ))}
          </svg>
          {entries.map(({ item }, i) => <Label key={i} item={item} {...segment(i, entries.length)} />)}
          <button
            type="button" onClick={centre} aria-label={isRoot ? locale.close : "Back"}
            className="absolute inset-0 m-auto grid cursor-(--cursor-interactive) place-items-center rounded-full bg-accent text-2xl text-accent-foreground outline-none hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            style={{ width: INNER * 1.5, height: INNER * 1.5 }}
          >
            <LibIcon icon={isRoot ? "xmark" : "arrow-rotate-left"} />
          </button>
        </div>
      </Presence>
    </div>
  );
}

function Label({ item, x, y }: { item: RadialItem; x: number; y: number }) {
  const width = clamp(item.iconWidth ?? 28, 0, 100);
  const height = clamp(item.iconHeight ?? 28, 0, 100);
  return (
    <span
      className="pointer-events-none absolute flex w-24 -translate-1/2 flex-col items-center gap-1.5 text-center text-overlay-foreground"
      style={{ left: x, top: y }}
    >
      {item.icon && <span className="grid place-items-center [&>*]:size-full" style={{ width, height }}><LibIcon icon={item.icon} /></span>}
      <span className={cn("line-clamp-3 leading-tight font-medium wrap-break-word", item.label.length > 15 ? "text-[11px]" : "text-xs")}>{item.label}</span>
    </span>
  );
}
