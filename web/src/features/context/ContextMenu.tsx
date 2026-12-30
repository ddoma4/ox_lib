import { Button, cn, CloseButton, ScrollShadow, Surface, Tooltip } from "@heroui/react";
import { useEffect, useState } from "react";
import { Bar } from "../../components/Bar";
import { LibIcon } from "../../components/LibIcon";
import { Markdown } from "../../components/Markdown";
import { Presence } from "../../components/Presence";
import { fetchNui, useNuiEvent } from "../../nui";
import type { ContextOption, Events } from "../../nui/schema";
import { animationMs } from "../../stores/theme";
import { useLive, useUi } from "../../stores/ui";

const PLACES = { "top-left": "top-[12vh] left-[22vw]", "top-right": "top-[12vh] right-[22vw]", "bottom-left": "bottom-[12vh] left-[22vw]", "bottom-right": "bottom-[12vh] right-[22vw]" };

export function ContextMenu() {
  const locale = useUi((s) => s.locale);
  const [visible, setVisible] = useState(false);
  const [menu, setMenu] = useState<Events["showContext"]>({ options: {} } as Events["showContext"]);
  const canClose = menu.canClose !== false;

  useNuiEvent("hideContext", () => setVisible(false));
  useNuiEvent("showContext", (data) => {
    if (!visible) { setMenu(data); setVisible(true); return; }
    setVisible(false);
    setTimeout(() => { setMenu(data); setVisible(true); }, animationMs());
  });

  const close = () => {
    if (!canClose) return;
    setVisible(false);
    void fetchNui("closeContext");
  };
  const back = () => { if (menu.menu) void fetchNui("openContext", { id: menu.menu, back: true }); };

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => { if (e.code === "Escape") close(); };
    // Capture phase: an open details popover would otherwise keep Escape for itself.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <div className={cn("fixed z-40 w-84", PLACES[menu.position ?? "top-right"])}>
      <Presence visible={visible}>
        <Surface className="ox-panel flex max-h-[76vh] flex-col rounded-3xl p-2" role="menu" aria-label={menu.title}>
          <header className="flex items-center gap-1 p-1">
            {menu.menu && <Button isIconOnly size="sm" variant="ghost" aria-label="Back" onPress={back}><LibIcon icon="chevron-left" /></Button>}
            <Markdown className="min-w-0 flex-1 px-2 text-base font-semibold wrap-break-word">{menu.title}</Markdown>
            {canClose && <CloseButton aria-label={locale.close} onPress={close} />}
          </header>
          <ScrollShadow className="flex min-h-0 flex-col gap-1 overflow-y-auto p-1">
            {Object.entries(menu.options).map(([id, option]) => <Option key={id} id={id} option={option} />)}
          </ScrollShadow>
        </Surface>
      </Presence>
    </div>
  );
}

function Option({ id, option }: { id: string; option: ContextOption }) {
  const numeric = !Number.isNaN(Number(id));
  const title = option.title ?? (numeric ? undefined : id);
  const press = () => {
    if (option.menu) void fetchNui("openContext", { id: option.menu, back: false });
    else void fetchNui("clickContext", id);
  };
  const content = (
    <>
      {option.icon && <LibIcon icon={option.icon} color={option.iconColor} animation={option.iconAnimation} className="text-base text-muted" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-start">
        {title && <Markdown className="text-sm font-medium wrap-break-word">{title}</Markdown>}
        {option.description && <Markdown className="text-xs font-normal wrap-break-word text-muted">{option.description}</Markdown>}
        {option.progress !== undefined && <span className="pt-1.5"><Bar value={option.progress} color={option.colorScheme} label={title ?? "Progress"} /></span>}
      </span>
      {(option.menu || option.arrow) && option.arrow !== false && <LibIcon icon="chevron-right" className="text-xs text-muted" />}
    </>
  );
  const box = "flex h-auto min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2.5 whitespace-normal";
  const details = !option.disabled && (option.metadata || option.image);

  // A read-only entry is information, so it does not look or act like a button.
  const entry = option.readOnly
    ? details
      ? <Tooltip.Trigger className={cn(box, "bg-surface-secondary/60")}>{content}</Tooltip.Trigger>
      : <div className={cn(box, "bg-surface-secondary/60")}>{content}</div>
    : <Button variant="tertiary" className={box} isDisabled={!!option.disabled} onPress={press}>{content}</Button>;

  if (!details) return entry;
  return (
    <Tooltip delay={200} closeDelay={0}>
      {entry}
      <Tooltip.Content placement="right top" offset={14} className="max-w-72 rounded-2xl p-3 text-sm"><Metadata option={option} /></Tooltip.Content>
    </Tooltip>
  );
}

function Metadata({ option }: { option: ContextOption }) {
  const { metadata, image } = option;
  const list = Array.isArray(metadata) ? metadata : Object.entries(metadata ?? {}).map(([label, value]) => ({ label, value, progress: undefined, colorScheme: undefined }));
  return (
    <div className="flex min-w-44 flex-col gap-2">
      {image && <img src={image} alt="" className="max-h-44 rounded-xl object-cover" />}
      {list.map((m, i) => typeof m === "object"
        ? (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-6"><span className="text-muted">{m.label}</span><Live text={m.value} /></div>
            {m.progress !== undefined && <Bar value={m.progress} color={m.colorScheme ?? option.colorScheme} label={m.label} />}
          </div>
        )
        : <Live key={i} text={String(m)} />)}
    </div>
  );
}
const Live = ({ text }: { text?: string | undefined }) => <span className="tabular-nums">{useLive(text)}</span>;
