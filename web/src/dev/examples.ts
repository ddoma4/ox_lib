import { debugData } from "../nui";
import type { Icon, Keybind } from "../nui/schema";
import { useTheme } from "../stores/theme";

const keybinds: Keybind[] = [
  { id: "ox_lib:radial", name: "radial", resource: "ox_lib", category: "ox_lib", description: "Open radial menu", key: "Z", defaultKey: "Z", overridden: false },
  { id: "ox_lib:keybinds", name: "keybinds", resource: "ox_lib", category: "ox_lib", description: "Open settings", key: "F10", defaultKey: "F10", overridden: false },
  { id: "garage:lock", name: "lock", resource: "garage", category: "Vehicle", description: "Lock or unlock vehicle", key: "L", defaultKey: "U", overridden: true },
  { id: "garage:engine", name: "engine", resource: "garage", category: "Vehicle", description: "Toggle engine", key: "L", defaultKey: "L", overridden: false },
];

/** Changes the example list, so that rebinding can be tried in the browser. */
export function rebindExample(id: string, key?: string) {
  const bind = keybinds.find((b) => b.id === id)!;
  bind.key = key ?? bind.defaultKey;
  bind.overridden = key !== undefined;
  return keybinds.map((b) => ({ ...b }));
}

const MARKER = '<svg viewBox="0 0 48 64"><path d="M24 2a22 22 0 0 1 22 22c0 15-22 38-22 38S2 39 2 24A22 22 0 0 1 24 2Z" fill="#0485f7" stroke="#fff" stroke-width="3"/><circle cx="24" cy="24" r="8" fill="#fff"/></svg>';

/** A small PNG made on the spot, so that the example needs no file. */
function examplePng() {
  const canvas = Object.assign(document.createElement("canvas"), { width: 240, height: 240 });
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#7c5cff"; c.fillRect(0, 0, 240, 240);
  c.fillStyle = "#fff"; c.font = "500 72px Poppins"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("PNG", 120, 126);
  return canvas.toDataURL("image/png");
}

export const examples: { group: string; items: { name: string; icon: Icon; run: () => void }[] }[] = [
  {
    group: "Feedback",
    items: [
      {
        name: "Notifications", icon: "bell", run: () => {
          debugData("notify", { title: "Vehicle stored", description: "Your Karin Kuruma is in **Legion Square** garage.", type: "success", duration: 8000 });
          debugData("notify", { title: "Payment failed", description: "You need $350 more.", type: "error", duration: 8000 });
          debugData("notify", { title: "Low fuel", description: "Find a station soon.", type: "warning", duration: 8000 });
          debugData("notify", { description: "Server restarts in 15 minutes", type: "info", position: "top", duration: 8000 });
          debugData("notify", { title: "New message", icon: "envelope", iconColor: "violet", iconAnimation: "shake", showDuration: false, position: "bottom-right", duration: 8000 });
        },
      },
      { name: "Progress bar", icon: "bars-progress", run: () => debugData("progress", { label: "Using lockpick", duration: 8000 }) },
      { name: "Progress circle", icon: "circle-notch", run: () => debugData("circleProgress", { label: "Putting on armour", duration: 8000 }) },
      { name: "Text UI", icon: "keyboard", run: () => debugData("textUi", { text: "**E**  Open locker  \n**G**  Give keys", icon: "door-open" }) },
      { name: "Hide text UI", icon: "eye-slash", run: () => debugData("textUiHide") },
    ],
  },
  {
    group: "Drawing",
    items: [
      {
        name: "Draw text", icon: "font", run: () => {
          debugData("draw", { id: "t1", kind: "text", x: 0.5, y: 0.12, text: "Legion Square", size: 32, weight: 600 });
          debugData("draw", { id: "t2", kind: "text", world: true, text: "**[E]** Talk to Zoltán", icon: "comment", background: true });
          debugData("draw", { id: "t3", kind: "text", world: true, text: "Fuel {{fuel}}%", size: 14, background: "teal" });
          debugData("moveDraws", [{ id: "t2", x: 0.444, y: 0.41, scale: 1 }, { id: "t3", x: 0.304, y: 0.48, scale: 0.8 }]);
        },
      },
      {
        name: "Draw images", icon: "image", run: () => {
          debugData("draw", { id: "i1", kind: "image", world: true, svg: MARKER, width: 72 });
          debugData("draw", { id: "i2", kind: "image", x: 0.6, y: 0.2, url: examplePng(), width: 120, radius: 16 });
          debugData("moveDraws", [{ id: "i1", x: 0.592, y: 0.42, scale: 1 }]);
        },
      },
      { name: "Clear drawings", icon: "eraser", run: () => ["t1", "t2", "t3", "i1", "i2"].forEach((id) => debugData("removeDraw", id)) },
    ],
  },
  {
    group: "Menus",
    items: [
      {
        name: "Context menu", icon: "bars", run: () => debugData("showContext", {
          title: "Vehicle garage", menu: "parent", options: [
            { title: "Karin Kuruma", description: "Parked at Legion Square", icon: "car-side", arrow: true, colorScheme: "blue", metadata: [{ label: "Body", value: "55%", progress: 55, colorScheme: "red" }, { label: "Engine", value: "100%", progress: 100, colorScheme: "green" }, { label: "Fuel", value: "{{fuel}}%", progress: "{{fuel}}" }] },
            { title: "Fuel", description: "Follows synced state", progress: "{{fuel}}", icon: "gas-pump", readOnly: true },
            { title: "Impounded vehicle", description: "Pay the fine first", icon: "lock", disabled: true },
            { title: "Upgrades", description: "Opens another menu", icon: "wrench", menu: "upgrades" },
            { title: "Sell vehicle", icon: "hand-holding-dollar", iconColor: "red" },
          ],
        }),
      },
      {
        name: "List menu", icon: "list", run: () => debugData("setMenu", {
          title: "Mechanic", position: "top-right", items: [
            { label: "Repair engine", icon: "wrench", description: "Costs 2 repair kits" },
            { label: "Headlights", icon: "lightbulb", checked: true },
            { label: "Respray", icon: "spray-can", values: ["Black", "White", { label: "Midnight blue", description: "Metallic finish" }], description: "Choose a colour" },
            { label: "Oil level", icon: "oil-can", progress: 30, description: "30% left" },
            { label: "Durability", icon: "shield-halved", progress: 80, colorScheme: "blue", iconColor: "blue" },
            { label: "Clean vehicle", icon: "soap" }, { label: "Tow vehicle", icon: "truck-pickup" }, { label: "Order parts", icon: "box" }, { label: "Finish job", icon: "flag-checkered" },
          ],
        }),
      },
      { name: "Radial menu", icon: "circle-dot", run: () => debugData("openRadialMenu", { items: [{ icon: "id-card", label: "Show ID" }, { icon: "warehouse", label: "Garage" }, { icon: "handcuffs", label: "Police actions", menu: "police" }, { icon: "car", label: "Vehicle interactions" }, { icon: "palette", label: "Paint" }, { icon: "phone", label: "Phone" }, { icon: "gear", label: "Settings" }] }) },
      { name: "Skill check", icon: "bullseye", run: () => debugData("startSkillCheck", { difficulty: ["easy", "medium", { areaSize: 60, speedMultiplier: 1 }], inputs: ["w", "a", "s", "d"] }) },
    ],
  },
  {
    group: "Dialogs",
    items: [
      { name: "Alert", icon: "triangle-exclamation", run: () => debugData("sendAlert", { header: "Sell Karin Kuruma?", content: "The dealer offers **$24,500**.  \nYou cannot undo this.", centered: true, cancel: true, labels: { confirm: "Sell vehicle" } }) },
      {
        name: "Form", icon: "pen-to-square", run: () => debugData("openDialog", {
          heading: "Register vehicle", rows: [
            { type: "input", name: "plate", label: "Plate", placeholder: "ABC 123", icon: "id-card", required: true, pattern: "^[A-Z0-9 ]{2,8}$", patternMessage: "Use 2 to 8 capital letters or digits", validate: true, description: "Try TAKEN to see the server check" },
            { type: "select", name: "class", label: "Class", options: [{ value: "car", label: "Car" }, { value: "bike", label: "Motorcycle" }, { value: "truck", label: "Truck" }], required: true },
            { type: "number", label: "Load limit (kg)", default: 1500, min: 500, max: 5000, step: 100, condition: { field: "class", equals: "truck" }, description: "Only shown for trucks" },
            { type: "checkbox", name: "insured", label: "Insured", checked: true },
            { type: "date", label: "Insured until", default: true, condition: { field: "insured", equals: true } },
          ],
        }),
      },
      {
        name: "All field types", icon: "table-list", run: () => debugData("openDialog", {
          heading: "Every field", options: { size: "md" }, rows: [
            { type: "input", label: "Text", placeholder: "Type here", icon: "pen" }, { type: "input", label: "Password", password: true, icon: "lock", default: "secret" },
            { type: "number", label: "Number", default: 6.5, min: 0, max: 10, step: 0.5 }, { type: "slider", label: "Slider", min: 10, max: 50, step: 2, default: 24 },
            { type: "select", label: "Searchable select", searchable: true, clearable: true, default: "b", options: [{ value: "a", label: "Alpha" }, { value: "b", label: "Bravo" }, { value: "c", label: "Charlie" }] },
            { type: "multi-select", label: "Multiple select", default: ["a", "c"], options: [{ value: "a", label: "Alpha" }, { value: "b", label: "Bravo" }, { value: "c", label: "Charlie" }] },
            { type: "color", label: "Colour", default: "#12a594" }, { type: "date", label: "Date", default: true, format: "DD/MM/YYYY", clearable: true },
            { type: "date-range", label: "Date range" }, { type: "time", label: "Time", format: "24", default: true }, { type: "textarea", label: "Notes", autosize: true, placeholder: "Anything else" }, { type: "checkbox", label: "Agree", required: true },
          ],
        }),
      },
    ],
  },
  {
    group: "Player tools",
    items: [
      {
        name: "Settings", icon: "gear", run: () => { debugData("openSettings", {
          theme: useTheme.getState().theme, sound: true, position: "top-right", locale: "en", keybinds,
          locales: [{ label: "Deutsch", value: "de" }, { label: "English", value: "en" }, { label: "Español", value: "es" }, { label: "Français", value: "fr" }, { label: "Magyar", value: "hu" }],
        });
          debugData("setCommands", [{ name: "/me", help: "Describe what you are doing", resource: "chat", params: [{ name: "action" }] }, { name: "/ban", help: "Ban a player", resource: "admin", restricted: true, params: [{ name: "id" }, { name: "reason" }] }]);
        },
      },
      { name: "Edit layout", icon: "up-down-left-right", run: () => debugData("editLayout", {}) },
      { name: "Debug overlay", icon: "gauge-high", run: () => debugData("debugStats", { points: 42, nearby: 3, closest: 4.2, memory: 3150, fps: 118, resources: [{ name: "garage", points: 30, memory: 1800 }, { name: "shops", points: 12, memory: 1350 }], callbacks: [{ resource: "garage", name: "garage:getVehicles", duration: 48 }, { resource: "shops", name: "shops:buy", duration: 210 }, { resource: "bank", name: "bank:history", duration: 640 }], nui: { sent: 6, received: 2, bytes: 5400 } }) },
      { name: "Hide debug", icon: "eye-slash", run: () => debugData("debugStats", false) },
    ],
  },
];
