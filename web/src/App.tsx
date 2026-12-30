import { lazy, Suspense, useEffect, useState } from "react";
import { SpatialAudio } from "./audio/engine";
import { ContextMenu } from "./features/context/ContextMenu";
import { DebugOverlay } from "./features/debug/DebugOverlay";
import { AlertDialog } from "./features/dialog/AlertDialog";
import { Draws } from "./features/draw/Draws";
import { InputDialog } from "./features/dialog/InputDialog";
import { Keybinds } from "./features/keybinds/Keybinds";
import { LayoutEditor } from "./features/layout/LayoutEditor";
import { ListMenu } from "./features/menu/ListMenu";
import { Notifications } from "./features/notify/Notifications";
import { CircularProgress, LinearProgress } from "./features/progress/Progress";
import { RadialMenu } from "./features/radial/RadialMenu";
import { ThemeSettings } from "./features/settings/ThemeSettings";
import { SkillCheck } from "./features/skillcheck/SkillCheck";
import { TextUI } from "./features/textui/TextUI";
import { fetchNui, useNuiEvent } from "./nui";
import { layoutSchema, themeSchema } from "./nui/schema";
import { useTheme } from "./stores/theme";
import { useUi } from "./stores/ui";
import { setClipboard } from "./utils/clipboard";
import { isEnvBrowser } from "./utils/misc";

// Never downloaded in the game.
const Dev = lazy(() => import("./dev/Dev"));

export function App() {
  const { setLocale, setLayout, setState } = useUi();
  const { setTheme, setServerAccent } = useTheme();
  const [audio] = useState(() => new SpatialAudio((id) => void fetchNui("soundEnded", id)));

  useNuiEvent("setLocale", setLocale);
  useNuiEvent("setTheme", setTheme);
  useNuiEvent("setClipboard", setClipboard);
  useNuiEvent("syncState", ({ key, value }) => setState(key, value));
  useNuiEvent("playSound", (s) => audio.play(s));
  useNuiEvent("updateSounds", (u) => audio.update(u));
  useNuiEvent("stopSound", (id) => audio.stop(id));
  useNuiEvent("soundVolume", ({ id, volume }) => audio.setVolume(id, volume));

  useEffect(() => {
    void fetchNui("getConfig").then((c) => {
      setServerAccent(c.primaryColor);
      const theme = themeSchema.safeParse(c.theme);
      const layout = layoutSchema.safeParse(c.layout);
      if (theme.success) setTheme(theme.data);
      if (layout.success) setLayout(layout.data);
    });
    // Asks the game for the locale, so it must come after the listeners above.
    void fetchNui("init");
  }, [setLayout, setServerAccent, setTheme]);

  return (
    <>
      {isEnvBrowser() && <Suspense><Dev /></Suspense>}
      <Draws />
      <TextUI />
      <LinearProgress />
      <CircularProgress />
      <ContextMenu />
      <ListMenu />
      <RadialMenu />
      <SkillCheck />
      <AlertDialog />
      <InputDialog />
      <ThemeSettings />
      <Keybinds />
      <Notifications />
      <LayoutEditor />
      <DebugOverlay />
    </>
  );
}
