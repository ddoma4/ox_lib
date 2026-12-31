import { Button, CloseButton, cn, ColorSwatchPicker, Label, ListBox, Modal, ScrollShadow, Slider, Switch, Tabs } from "@heroui/react";
import { useEffect, useState, type ReactNode } from "react";
import { Dialog } from "../../components/Dialog";
import { LibIcon } from "../../components/LibIcon";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Command, Events, Icon, Theme } from "../../nui/schema";
import { DEFAULT_ACCENT, DEFAULT_THEME, useTheme } from "../../stores/theme";
import { useUi } from "../../stores/ui";
import { Commands, Keybinds } from "../keybinds/Keybinds";

type Data = Events["openSettings"];
type Tab = NonNullable<Data["tab"]>;

const ACCENTS = [DEFAULT_ACCENT, "#7c5cff", "#d946ef", "#e5484d", "#f76b15", "#e2a336", "#30a46c", "#12a594"];

const SLIDERS = [
  { key: "radius", min: 0, max: 16, step: 1, unit: "px" },
  { key: "speed", min: 0, max: 2, step: 0.25, unit: "x" },
] as const;

const TABS: { id: Tab; label: "appearance" | "notifications" | "layout" | "keybinds" | "commands" | "locale"; icon: Icon }[] = [
  { id: "appearance", label: "appearance", icon: "palette" },
  { id: "notifications", label: "notifications", icon: "bell" },
  { id: "layout", label: "layout", icon: "up-down-left-right" },
  { id: "keybinds", label: "keybinds", icon: "keyboard" },
  { id: "commands", label: "commands", icon: "terminal" },
  { id: "language", label: "locale", icon: "language" },
];

/** Every setting of ox_lib. Changes work at once, so there is nothing to confirm. */
export function Settings() {
  const locale = useUi((s) => s.locale);
  const { theme, setTheme } = useTheme();
  const [data, setData] = useState<Data | null>(null);
  const [commands, setCommands] = useState<Command[]>([]);
  const [tab, setTab] = useState<Tab>("appearance");
  const [isChanged, setChanged] = useState(false);

  useNuiEvent("openSettings", (d) => { setTheme(d.theme); setChanged(false); setTab(d.tab ?? "appearance"); setData(d); });

  useNuiEvent("setCommands", setCommands);

  // Lets the interfaces of other resources follow along. Delayed, so that dragging a slider does not flood the game.
  useEffect(() => {
    if (!isChanged) return;
    const timer = setTimeout(() => void fetchNui("previewTheme", theme), 50);
    return () => clearTimeout(timer);
  }, [isChanged, theme]);

  const changeTheme = (value: Theme) => { setChanged(true); setTheme(value); };
  const leave = (to: "closeSettings" | "openLayout") => {
    if (isChanged) void fetchNui("saveTheme", theme);
    setChanged(false);
    setData(null);
    void fetchNui(to);
  };

  const panels: Record<Tab, (d: Data) => ReactNode> = {
    appearance: () => <Appearance theme={theme} onChange={changeTheme} />,
    notifications: (d) => <NotificationSettings data={d} onChange={(changes) => setData({ ...d, ...changes })} />,
    layout: () => <LayoutSettings onEdit={() => leave("openLayout")} />,
    keybinds: (d) => <Keybinds keybinds={d.keybinds} onChange={(keybinds) => setData((now) => now && { ...now, keybinds })} />,
    commands: () => <Commands commands={commands} />,
    language: (d) => <Language data={d} onChange={(value) => setData({ ...d, locale: value })} />,
  };

  return (
    <Dialog isOpen={data !== null} onClose={() => leave("closeSettings")} size="xl">
      <Modal.Header className="flex-row items-center justify-between">
        <Modal.Heading>{locale.settings.title}</Modal.Heading>
        <CloseButton aria-label={locale.close} onPress={() => leave("closeSettings")} />
      </Modal.Header>
      <Modal.Body className="overflow-hidden p-1">
        {data && (
          <Tabs orientation="vertical" selectedKey={tab} onSelectionChange={(k) => setTab(k as Tab)} className="h-[28rem] max-h-[65vh] w-full gap-6">
            <Tabs.ListContainer className="w-48 shrink-0">
              <Tabs.List aria-label={locale.settings.title} className="w-full">
                {TABS.filter((t) => t.id !== "language" || data.locales).map(({ id, label, icon }) => (
                  <Tabs.Tab key={id} id={id} className="w-full justify-start gap-3"><LibIcon icon={icon} className="w-4" />{locale.settings[label]}<Tabs.Indicator /></Tabs.Tab>
                ))}
              </Tabs.List>
            </Tabs.ListContainer>
            <Tabs.Panel id={tab} className="flex h-full min-w-0 flex-1 flex-col gap-4 p-1">{panels[tab](data)}</Tabs.Panel>
          </Tabs>
        )}
      </Modal.Body>
    </Dialog>
  );
}

function Appearance({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  const text = useUi((s) => s.locale.settings);
  const serverAccent = useTheme((s) => s.serverAccent);
  const change = (changes: Partial<Theme>) => onChange({ ...theme, ...changes });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">{text.theme_color}</span>
        <ColorSwatchPicker aria-label={text.theme_color} value={theme.accent ?? serverAccent} onChange={(c) => change({ accent: c.toString("hex").toLowerCase() })}>
          {[...new Set([serverAccent, ...ACCENTS])].map((c) => (
            <ColorSwatchPicker.Item key={c} color={c}><ColorSwatchPicker.Swatch /><ColorSwatchPicker.Indicator /></ColorSwatchPicker.Item>
          ))}
        </ColorSwatchPicker>
      </div>
      {SLIDERS.map(({ key, min, max, step, unit }) => (
        <Slider key={key} className="w-full" value={theme[key]} minValue={min} maxValue={max} step={step} onChange={(v) => change({ [key]: v as number })}>
          <Label>{text[key]}</Label>
          <Slider.Output className="tabular-nums">{key === "speed" && theme.speed === 0 ? text.off : `${theme[key]}${unit}`}</Slider.Output>
          <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
        </Slider>
      ))}
      <Button variant="tertiary" className="self-start" onPress={() => onChange(DEFAULT_THEME)}><LibIcon icon="arrow-rotate-left" />{text.reset}</Button>
    </div>
  );
}

const PLACES: Record<string, string> = {
  "top-left": "top-2 left-2", top: "top-2 left-1/2 -translate-x-1/2", "top-right": "top-2 right-2",
  "center-left": "top-1/2 left-2 -translate-y-1/2", "center-right": "top-1/2 right-2 -translate-y-1/2",
  "bottom-left": "bottom-2 left-2", bottom: "bottom-2 left-1/2 -translate-x-1/2", "bottom-right": "right-2 bottom-2",
};

function NotificationSettings({ data, onChange }: { data: Data; onChange: (changes: Partial<Data>) => void }) {
  const { settings: text, position: names } = useUi((s) => s.locale);
  const { layout, setLayout } = useUi();
  // Notifications that were dragged somewhere in the layout editor are in none of these places.
  const current = layout.notify ? undefined : data.position;

  const move = (position: string) => {
    if (layout.notify) {
      setLayout({ ...layout, notify: undefined });
      void fetchNui("resetLayout", "notify");
    }
    onChange({ position });
    void fetchNui("saveSettings", { position });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-foreground">{text.notification_audio}</span>
        <Switch aria-label={text.notification_audio} isSelected={data.sound} onChange={(sound) => { onChange({ sound }); void fetchNui("saveSettings", { sound }); }}>
          <Switch.Control><Switch.Thumb /></Switch.Control>
        </Switch>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">{text.notification_position}: <span className="text-muted">{current ? names[current] : text.layout}</span></span>
        <div role="group" aria-label={text.notification_position} className="relative aspect-video w-full max-w-sm rounded-2xl border border-border bg-surface-secondary">
          {Object.entries(PLACES).map(([id, place]) => (
            <button
              key={id} type="button" aria-label={names[id]} aria-pressed={id === current} onClick={() => move(id)}
              className={cn("absolute h-8 w-24 cursor-pointer rounded-lg outline-2 outline-offset-2 outline-transparent transition-colors focus-visible:outline-accent", place, id === current ? "bg-accent" : "bg-muted/30 hover:bg-muted/50")}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function LayoutSettings({ onEdit }: { onEdit: () => void }) {
  const text = useUi((s) => s.locale.settings);
  const setLayout = useUi((s) => s.setLayout);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{text.layout_description}</p>
      <div className="flex gap-2">
        <Button onPress={onEdit}><LibIcon icon="up-down-left-right" />{text.layout_edit}</Button>
        <Button variant="tertiary" onPress={() => { setLayout({}); void fetchNui("resetLayout", false); }}><LibIcon icon="arrow-rotate-left" />{text.reset}</Button>
      </div>
    </div>
  );
}

function Language({ data, onChange }: { data: Data; onChange: (locale: string) => void }) {
  const text = useUi((s) => s.locale.settings);

  return (
    <ScrollShadow className="min-h-0 flex-1 overflow-y-auto">
      <ListBox
        aria-label={text.locale} selectionMode="single" disallowEmptySelection selectedKeys={[data.locale]}
        onSelectionChange={(keys) => {
          const value = String([...keys][0]);
          onChange(value);
          void fetchNui("saveSettings", { locale: value });
        }}
      >
        {(data.locales ?? []).map(({ label, value }) => (
          <ListBox.Item key={value} id={value} textValue={label}>{label}<ListBox.ItemIndicator /></ListBox.Item>
        ))}
      </ListBox>
    </ScrollShadow>
  );
}
