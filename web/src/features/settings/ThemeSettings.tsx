import { Button, ColorSwatchPicker, Label, Modal, Slider, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { useEffect, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { LibIcon } from "../../components/LibIcon";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Theme } from "../../nui/schema";
import { DEFAULT_ACCENT, DEFAULT_THEME, useTheme } from "../../stores/theme";
import { useUi } from "../../stores/ui";

const ACCENTS = [DEFAULT_ACCENT, "#7c5cff", "#d946ef", "#e5484d", "#f76b15", "#e2a336", "#30a46c", "#12a594"];

const SLIDERS = [
  { key: "radius", label: "Corner radius", min: 0, max: 16, step: 1, unit: "px" },
  { key: "blur", label: "Background blur", min: 0, max: 24, step: 1, unit: "px" },
  { key: "speed", label: "Animation speed", min: 0, max: 2, step: 0.25, unit: "x" },
] as const;

export function ThemeSettings() {
  const locale = useUi((s) => s.locale);
  const { theme, serverAccent, setTheme } = useTheme();
  const [saved, setSaved] = useState<Theme | null>(null);

  useNuiEvent("openTheme", (t) => { setTheme(t); setSaved(t); });

  // Lets the interfaces of other resources follow along. Delayed, so that dragging a slider does not flood the game.
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => void fetchNui("previewTheme", theme), 50);
    return () => clearTimeout(timer);
  }, [saved, theme]);

  const change = (changes: Partial<Theme>) => setTheme({ ...theme, ...changes });
  const close = (save: boolean) => {
    if (save) void fetchNui("saveTheme", theme);
    else if (saved) setTheme(saved);
    setSaved(null);
    void fetchNui("closeTheme");
  };

  return (
    <Dialog isOpen={saved !== null} onClose={() => close(false)} size="sm">
      <Modal.Header><Modal.Heading>Appearance</Modal.Heading></Modal.Header>
      <Modal.Body className="flex flex-col gap-5 p-1">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">Mode</span>
          <ToggleButtonGroup aria-label="Mode" selectionMode="single" disallowEmptySelection selectedKeys={[theme.mode]} onSelectionChange={(k) => change({ mode: [...k][0] === "light" ? "light" : "dark" })}>
            <ToggleButton id="dark"><LibIcon icon="moon" />Dark</ToggleButton>
            <ToggleButton id="light"><ToggleButtonGroup.Separator /><LibIcon icon="sun" />Light</ToggleButton>
          </ToggleButtonGroup>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground">Accent colour</span>
          <ColorSwatchPicker aria-label="Accent colour" value={theme.accent ?? serverAccent} onChange={(c) => change({ accent: c.toString("hex").toLowerCase() })}>
            {[...new Set([serverAccent, ...ACCENTS])].map((c) => (
              <ColorSwatchPicker.Item key={c} color={c}><ColorSwatchPicker.Swatch /><ColorSwatchPicker.Indicator /></ColorSwatchPicker.Item>
            ))}
          </ColorSwatchPicker>
        </div>
        {SLIDERS.map(({ key, label, min, max, step, unit }) => (
          <Slider key={key} className="w-full" value={theme[key]} minValue={min} maxValue={max} step={step} onChange={(v) => change({ [key]: v as number })}>
            <Label>{label}</Label>
            <Slider.Output className="tabular-nums">{key === "speed" && theme.speed === 0 ? "Off" : `${theme[key]}${unit}`}</Slider.Output>
            <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
          </Slider>
        ))}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="ghost" className="me-auto" onPress={() => setTheme(DEFAULT_THEME)}>Reset</Button>
        <Button variant="tertiary" onPress={() => close(false)}>{locale.cancel}</Button>
        <Button onPress={() => close(true)}>Save</Button>
      </Modal.Footer>
    </Dialog>
  );
}
