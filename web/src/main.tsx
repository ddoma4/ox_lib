import { library } from "@fortawesome/fontawesome-svg-core";
import { fab } from "@fortawesome/free-brands-svg-icons";
import { far } from "@fortawesome/free-regular-svg-icons";
import { fas } from "@fortawesome/free-solid-svg-icons";
import { I18nProvider } from "@heroui/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./index.css";

library.add(fas, far, fab);

if (!CSS.supports("color", "color-mix(in oklab, red, blue)"))
  console.warn("ox_lib: this game client is too old for the interface (Chromium 111 or newer is needed). Update FiveM.");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Fixed, so that numbers and lists look the same whatever language the player's system uses. */}
    <ErrorBoundary><I18nProvider locale="en-GB"><App /></I18nProvider></ErrorBoundary>
  </StrictMode>,
);
