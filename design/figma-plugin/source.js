/* Draws every ox_lib interface on the page "ox_lib - ng". Built into code.js by build.js, which fills in ICONS and TOKENS. */
const PAGE = "ox_lib - ng";
const BACKGROUND = "interface_background";
const FONT = "Poppins";
const W = 1920, H = 1080, GAP = 120, COLUMNS = 4;

let vars = {};
const rgb = (hex) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 });

/** A fill from a token name such as "overlay" or "accent/0.15", linked to the file's colour variables. */
function paint(token) {
  const [name, opacity] = token.split("/");
  const p = { type: "SOLID", color: rgb(name[0] === "#" ? name : TOKENS[name]), opacity: opacity ? Number(opacity) : 1 };
  return vars[name] ? figma.variables.setBoundVariableForPaint(p, "color", vars[name]) : p;
}

function box(name, dir, props, children) {
  const f = figma.createFrame();
  f.name = name;
  f.layoutMode = dir === "row" ? "HORIZONTAL" : "VERTICAL";
  f.primaryAxisSizingMode = "AUTO";
  f.counterAxisSizingMode = "AUTO";
  f.fills = props.fill ? [paint(props.fill)] : [];
  f.clipsContent = !!props.clip;
  f.itemSpacing = props.gap || 0;
  const [t, r, b, l] = props.pad === undefined ? [0, 0, 0, 0] : typeof props.pad === "number" ? [props.pad, props.pad, props.pad, props.pad] : props.pad.length === 2 ? [props.pad[0], props.pad[1], props.pad[0], props.pad[1]] : props.pad;
  f.paddingTop = t; f.paddingRight = r; f.paddingBottom = b; f.paddingLeft = l;
  if (props.radius) f.cornerRadius = props.radius;
  if (props.stroke) { f.strokes = [paint(props.stroke)]; f.strokeWeight = props.strokeWeight || 1; if (props.dash) f.dashPattern = props.dash; }
  if (props.align) f.counterAxisAlignItems = props.align;
  if (props.justify) f.primaryAxisAlignItems = props.justify;
  if (props.opacity !== undefined) f.opacity = props.opacity;
  if (props.shadow) f.effects = [{ type: "INNER_SHADOW", color: { r: 1, g: 1, b: 1, a: 0.3 }, offset: { x: 0, y: 0 }, radius: 1, spread: 0, visible: true, blendMode: "NORMAL" }];
  if (props.w || props.h) {
    f.resize(props.w || f.width, props.h || f.height);
    const main = dir === "row" ? props.w : props.h, cross = dir === "row" ? props.h : props.w;
    f.primaryAxisSizingMode = main ? "FIXED" : "AUTO";
    f.counterAxisSizingMode = cross ? "FIXED" : "AUTO";
  }
  for (const c of children.flat(9)) {
    if (!c) continue;
    f.appendChild(c);
    if (!fills.has(c)) continue;
    // Text must wrap by height first: Figma ignores FILL on text that grows sideways.
    if (c.type === "TEXT") c.textAutoResize = "HEIGHT";
    c.layoutSizingHorizontal = "FILL";
  }
  return f;
}
const fills = new Set();
/** Makes a node take the free width of its parent. */
const fill = (n) => { fills.add(n); return n; };
const row = (name, props, ...c) => box(name, "row", Object.assign({ align: "CENTER" }, props), c);
const col = (name, props, ...c) => box(name, "col", props, c);

function text(value, { size = 14, weight = "Regular", color = "foreground", w, align } = {}) {
  const t = figma.createText();
  t.fontName = { family: FONT, style: weight };
  t.characters = value;
  t.fontSize = size;
  t.lineHeight = { unit: "PIXELS", value: Math.round(size * 1.43) };
  t.fills = [paint(color)];
  if (align) t.textAlignHorizontal = align;
  if (w) { t.textAutoResize = "HEIGHT"; t.resize(w, t.height); }
  t.name = value.slice(0, 40);
  return t;
}
/** Text that wraps to the width of its parent. */
const para = (value, o) => { const t = text(value, o); t.textAutoResize = "HEIGHT"; return fill(t); };

function icon(name, size = 16, color = "foreground") {
  const [w, h, d] = ICONS[name];
  const scale = size / Math.max(w, h);
  const n = figma.createNodeFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${(w - size / scale) / 2} ${(h - size / scale) / 2} ${size / scale} ${size / scale}"><path d="${d}" fill="#ffffff"/></svg>`);
  n.name = `icon/${name}`;
  n.fills = [];
  tint(n, color);
  return n;
}
function tint(n, color) {
  for (const v of n.findAll((x) => x.type === "VECTOR")) { if (v.fills.length) v.fills = [paint(color)]; if (v.strokes.length) v.strokes = [paint(color)]; }
}
function svg(name, w, h, body) {
  const n = figma.createNodeFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
  n.name = name;
  n.fills = [];
  n.clipsContent = false;
  return n;
}
/** Imports shapes, then links each one's colour to a token. `shapes` is a list of [svg, token]. */
function shapes(name, w, h, list) {
  const n = svg(name, w, h, list.map(([s, token]) => s.replace("COLOR", TOKENS[token])).join(""));
  const found = n.findAll((x) => x.type === "VECTOR" || x.type === "ELLIPSE" || x.type === "LINE" || x.type === "RECTANGLE");
  found.forEach((v, i) => { const token = list[i] && list[i][1]; if (!token) return; if (v.fills.length) v.fills = [paint(token)]; if (v.strokes.length) v.strokes = [paint(token)]; });
  return n;
}

// ------------------------------------------------------------- shared pieces
const panel = (name, props, ...c) => col(name, Object.assign({ fill: "overlay", radius: 24, shadow: true }, props), ...c);

let components = {};
function component(name, node, note) {
  const c = figma.createComponentFromNode(node);
  c.name = name;
  c.description = note;
  components[name] = c;
  return c;
}
/** An instance of a local component with its first text changed. */
function use(name, label) {
  const i = components[name].createInstance();
  if (label !== undefined) i.findOne((n) => n.type === "TEXT").characters = label;
  return i;
}
function makeComponents() {
  const button = (variant, fillToken, color) => component(`Button/${variant}`, row("Button", { fill: fillToken, radius: 18, pad: [8, 16], h: 36, justify: "CENTER" }, text("Button", { weight: "Medium", color })), "HeroUI Button. Change the text on the instance.");
  return [
    button("Primary", "accent", "accent-foreground"), button("Tertiary", "default", "default-foreground"), button("Ghost", undefined, "foreground"),
    component("Kbd", row("Kbd", { fill: "default", radius: 8, pad: [3, 8], justify: "CENTER" }, text("E", { size: 12, weight: "Medium", color: "muted" })), "HeroUI Kbd. A keyboard key."),
    component("Close button", row("Close", { fill: "default", radius: 12, w: 24, h: 24, justify: "CENTER" }, icon("xmark", 11, "muted")), "HeroUI CloseButton."),
  ];
}
const bar = (value, w, color = "accent") => { const track = col("Track", { fill: "default", radius: 4, w, h: 6, clip: true }, col("Fill", { fill: color, radius: 4, w: Math.max(1, Math.round((w * value) / 100)), h: 6 })); return track; };
const between = (name, props, a, b) => fill(row(name, Object.assign({ justify: "SPACE_BETWEEN" }, props), a, b));
const buttons = (...b) => fill(row("Footer", { gap: 8, justify: "MAX" }, ...b));

function dialog(name, w, title, body, footer) {
  return panel(name, { w, pad: 24, gap: 16 }, fill(text(title, { size: 16, weight: "SemiBold" })), ...body.map(fill), footer);
}
function field(label, { value, placeholder, left, right, error, description, required, focus, w } = {}) {
  const input = row("Input", { fill: "field", stroke: error ? "danger" : focus ? "accent" : "border", strokeWeight: focus ? 2 : 1, radius: 12, pad: [9, 12], gap: 10, h: 38 },
    left && icon(left, 14, "muted"), fill(text(value || placeholder || "", { color: value ? "foreground" : "muted" })), right && icon(right, 14, "muted"));
  const f = col(`Field/${label}`, Object.assign({ gap: 6 }, w ? { w } : {}),
    row("Label", { gap: 2 }, text(label, { weight: "Medium", color: error ? "danger" : "foreground" }), required && text("*", { color: "danger" })), fill(input),
    error && text(error, { size: 12, color: "danger" }), description && !error && text(description, { size: 12, color: "muted" }));
  return f;
}
const check = (label, on) => row(`Checkbox/${label}`, { gap: 10 }, row("Control", { fill: on ? "accent" : "field", stroke: on ? "accent" : "border", radius: 5, w: 18, h: 18, justify: "CENTER" }, on && icon("check", 10, "accent-foreground")), text(label, { weight: "Medium" }));
function slider(label, value, percent, w) {
  const fillW = Math.max(28, Math.round((w * percent) / 100));
  return col(`Slider/${label}`, { gap: 6 }, row("Label", { w, justify: "SPACE_BETWEEN" }, text(label, { weight: "Medium" }), text(value, { color: "muted" })),
    row("Track", { fill: "default", radius: 10, w, h: 20, clip: true }, row("Fill", { fill: "accent", radius: 10, w: fillW, h: 20, pad: [2, 2], justify: "MAX" }, col("Thumb", { fill: "#ffffff", radius: 8, w: 24, h: 16 }))));
}
const backdrop = () => { const r = figma.createRectangle(); r.name = "Backdrop"; r.resize(W, H); r.fills = [paint("#000000/0.6")]; return r; };

// ------------------------------------------------------------------- screens
/** Places a node by its corner or centre. */
const at = (node, x, y, ax = 0, ay = 0) => { node.x = Math.round(x - node.width * ax); node.y = Math.round(y - node.height * ay); return node; };
const C = [W / 2, H / 2, 0.5, 0.5];

function toast(tone, name, title, description, ring = 0.7) {
  const r = 17, len = 2 * Math.PI * r;
  const badge = shapes("Timer", 36, 36, [
    [`<circle cx="18" cy="18" r="16" fill="COLOR"/>`, tone],
    ...(ring ? [[`<circle cx="18" cy="18" r="${r}" fill="none" stroke="COLOR" stroke-width="2" stroke-linecap="round" stroke-dasharray="${len * ring} ${len}" transform="rotate(-90 18 18)"/>`, tone]] : []),
  ]);
  const disc = badge.findOne((n) => n.type !== "FRAME" && n.fills.length > 0);
  if (disc) disc.opacity = 0.15;
  const glyph = icon(name, 16, tone);
  badge.appendChild(glyph);
  glyph.x = 10; glyph.y = 10;
  return row(`Notification/${title || description}`, { fill: "overlay", radius: 16, pad: 12, gap: 12, w: 320, shadow: true }, badge,
    fill(col("Text", { gap: 0 }, title && para(title, { weight: "Medium" }), description && para(description, { color: "muted" }))));
}

function contextOption(name, title, description, { arrow, progress, disabled, iconColor = "muted", readOnly, hover } = {}) {
  return row(`Option/${title}`, { fill: hover ? "default-hover" : readOnly ? "surface-secondary" : "default", radius: 16, pad: [10, 12], gap: 12, w: 312, opacity: disabled ? 0.5 : 1 },
    icon(name, 16, iconColor), fill(col("Text", { gap: 2 }, text(title, { weight: "Medium" }), description && text(description, { size: 12, color: "muted" }), progress !== undefined && col("Progress", { pad: [6, 0, 0, 0] }, bar(progress, 232)))),
    arrow && icon("chevron-right", 11, "muted"));
}
function menuItem(name, label, { selected, progress, checked, value, color } = {}) {
  const on = selected ? "accent-foreground" : "foreground", quiet = selected ? "accent-foreground" : "muted";
  return row(`Item/${label}`, { fill: selected ? "accent" : undefined, radius: 16, pad: [8, 12], gap: 12, w: 344, h: 48 }, icon(name, 16, color || quiet),
    fill(col("Text", { gap: 6 }, text(label, { weight: "Medium", color: on }), progress !== undefined && bar(progress, 288, color || "accent"))),
    value && row("Value", { gap: 8 }, icon("chevron-left", 11, quiet), text(value, { size: 12, color: quiet }), icon("chevron-right", 11, quiet)),
    checked !== undefined && row("Check", { fill: checked ? "accent" : undefined, stroke: checked ? "accent" : "border", radius: 6, w: 20, h: 20, justify: "CENTER" }, checked && icon("check", 11, "accent-foreground")));
}

function radial(items, hovered) {
  const S = 380, c = S / 2, outer = c - 2, inner = 58, angle = 360 / Math.max(items.length, 3);
  const p = (r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return [(c + r * Math.cos(a)).toFixed(2), (c + r * Math.sin(a)).toFixed(2)]; };
  const list = items.map((_, i) => {
    const g = (r) => ((3 / r) * 180) / Math.PI, m = i * angle, pt = (r, s) => p(r, m + s * (angle / 2 - g(r))).join(" ");
    return [`<path d="M${pt(outer, -1)}A${outer} ${outer} 0 0 1 ${pt(outer, 1)}L${pt(inner, 1)}A${inner} ${inner} 0 0 0 ${pt(inner, -1)}Z" fill="COLOR"/>`, i === hovered ? "accent" : "overlay"];
  });
  list.push([`<circle cx="${c}" cy="${c}" r="43.5" fill="COLOR"/>`, "accent"]);
  const n = shapes("Radial menu", S, S, list);
  items.forEach(([name, label], i) => {
    const [x, y] = p((outer + inner) / 2, i * angle).map(Number);
    const l = col(`Label/${label}`, { gap: 6, align: "CENTER" }, icon(name, 28, i === hovered ? "accent-foreground" : "overlay-foreground"), text(label, { size: label.length > 15 ? 11 : 12, weight: "Medium", align: "CENTER", w: 92, color: i === hovered ? "accent-foreground" : "overlay-foreground" }));
    n.appendChild(l);
    at(l, x, y, 0.5, 0.5);
  });
  const close = icon("xmark", 24, "accent-foreground");
  n.appendChild(close);
  at(close, c, c, 0.5, 0.5);
  return n;
}

const tabs = (active) => row("Tabs", { fill: "default", radius: 18, pad: 3, w: 464 }, ...["Keybinds (4)", "Commands (2)"].map((t, i) => row(t, { fill: i === active ? "segment" : undefined, radius: 15, h: 30, w: 229, justify: "CENTER" }, text(t, { weight: "Medium", color: i === active ? "foreground" : "muted" }))));
const keyRow = (label, key, { changed, warning, recording } = {}) => row(`Keybind/${label}`, { w: 464, pad: [6, 8], justify: "SPACE_BETWEEN" }, col("Text", {}, text(label), warning && text("Another action uses this key", { size: 12, color: "warning" })),
  row("Actions", { gap: 10 }, changed && icon("arrow-rotate-left", 13), recording ? use("Button/Primary", "Press a key") : use("Kbd", key)));
const chip = (label, color) => row("Chip", { fill: `${color}/0.15`, radius: 10, pad: [2, 8] }, text(label, { size: 12, weight: "Medium", color }));
const search = () => row("Search", { fill: "field", stroke: "accent", strokeWeight: 2, radius: 12, pad: [9, 12], gap: 10, w: 464, h: 38 }, icon("magnifying-glass", 14, "muted"), text("Search by name, resource or key", { color: "muted" }));
const managerDialog = (active, body) => panel("Keybind manager", { w: 512, pad: 24, gap: 14 }, between("Header", {}, text("Keybinds and commands", { size: 16, weight: "SemiBold" }), use("Close button")), search(), tabs(active), ...body);

const SCREENS = [
  ["Notifications", (add) => {
    add(at(col("Top right", { gap: 8 }, toast("success", "circle-check", "Vehicle stored", "Your Karin Kuruma is in Legion Square garage."), toast("danger", "circle-xmark", "Payment failed", "You need $350 more.", 0.5), toast("warning", "circle-exclamation", "Low fuel", "Find a station soon.", 0.3)), W - 16, 16, 1));
    add(at(toast("accent", "circle-info", undefined, "Server restarts in 15 minutes"), W / 2, 16, 0.5));
    add(at(toast("accent", "envelope", "New message", undefined, 0), W - 16, H - 16, 1, 1));
  }],
  ["Progress bar", (add) => add(at(panel("Progress bar", { w: 360, pad: [12, 16], gap: 8, radius: 16 }, between("Label", {}, text("Using lockpick", { weight: "Medium" }), text("64%", { color: "muted" })), bar(64, 328)), W / 2, H - 86, 0.5, 1))],
  ["Progress circle", (add) => {
    const r = 34, len = 2 * Math.PI * r;
    const ring = shapes("Ring", 80, 80, [[`<circle cx="40" cy="40" r="${r}" fill="none" stroke="COLOR" stroke-width="8"/>`, "default"], [`<circle cx="40" cy="40" r="${r}" fill="none" stroke="COLOR" stroke-width="8" stroke-linecap="round" stroke-dasharray="${len * 0.42} ${len}" transform="rotate(-90 40 40)"/>`, "accent"]]);
    const value = text("42%", { weight: "Medium" });
    ring.appendChild(value);
    at(value, 40, 40, 0.5, 0.5);
    add(at(panel("Progress circle", { pad: 16, gap: 8, align: "CENTER" }, ring, text("Putting on armour")), ...C));
  }],
  ["Text UI", (add) => add(at(row("Text UI", { fill: "overlay", radius: 16, pad: [12, 16], gap: 12, shadow: true }, icon("door-open", 18, "accent"), col("Text", { gap: 2 }, row("Line", { gap: 8 }, text("E", { weight: "SemiBold" }), text("Open locker")), row("Line", { gap: 8 }, text("G", { weight: "SemiBold" }), text("Give keys")))), W - 16, H / 2, 1, 0.5))],
  ["Drawn text", (add) => {
    const tag = (label, name, fillToken, color = "foreground") => row(`Text/${label}`, { fill: fillToken, radius: 12, pad: [6, 12], gap: 8, shadow: fillToken === "overlay" }, name && icon(name, 16, color), text(label, { size: 16, weight: "Medium", color }));
    const title = text("Legion Square", { size: 32, weight: "SemiBold", color: "#ffffff" });
    title.effects = [{ type: "DROP_SHADOW", color: { r: 0, g: 0, b: 0, a: 0.9 }, offset: { x: 0, y: 1 }, radius: 3, spread: 0, visible: true, blendMode: "NORMAL" }];
    add(at(title, W / 2, H * 0.12, 0.5, 0.5));
    add(at(tag("[E] Talk to Zoltán", "comment", "overlay"), W * 0.444, H * 0.41, 0.5, 0.5));
    add(at(tag("Fuel 72%", undefined, "#12a594", "#ffffff"), W * 0.304, H * 0.48, 0.5, 0.5));
  }],
  ["Drawn images", (add) => {
    const marker = svg("SVG image", 72, 96, `<path transform="scale(1.5)" d="M24 2C36 2 46 12 46 24C46 39 24 62 24 62C24 62 2 39 2 24C2 12 12 2 24 2Z" fill="${TOKENS.accent}" stroke="#ffffff" stroke-width="3"/><circle cx="36" cy="36" r="12" fill="#ffffff"/>`);
    add(at(marker, W * 0.592, H * 0.42, 0.5, 0.5));
    add(at(row("PNG image", { fill: "#7c5cff", radius: 16, w: 120, h: 120, justify: "CENTER" }, text("PNG", { size: 36, weight: "SemiBold", color: "#ffffff" })), W * 0.6, H * 0.2, 0.5, 0.5));
  }],
  ["Context menu", (add) => {
    const x = W - W * 0.22;
    add(at(panel("Context menu", { w: 336, pad: 12, gap: 4 }, row("Header", { w: 312, pad: [0, 4, 8, 4], justify: "SPACE_BETWEEN" }, row("Title", { gap: 12 }, icon("chevron-left", 13), text("Vehicle garage", { size: 16, weight: "SemiBold" })), use("Close button")),
      contextOption("car-side", "Karin Kuruma", "Parked at Legion Square", { arrow: true, hover: true }), contextOption("gas-pump", "Fuel", "Follows synced state", { progress: 72, readOnly: true }),
      contextOption("lock", "Impounded vehicle", "Pay the fine first", { disabled: true }), contextOption("wrench", "Upgrades", "Opens another menu", { arrow: true }), contextOption("hand-holding-dollar", "Sell vehicle", undefined, { iconColor: "danger" })), x, H * 0.12, 1));
    const line = (l, v, n, c) => col(l, { gap: 6 }, row("Label", { w: 176, justify: "SPACE_BETWEEN" }, text(l, { color: "muted" }), text(v)), bar(n, 176, c));
    add(at(panel("Details", { pad: 12, gap: 8, radius: 16 }, line("Body", "55%", 55, "danger"), line("Engine", "100%", 100, "success"), line("Fuel", "72%", 72, "accent")), x + 14, H * 0.12 + 46));
  }],
  ["List menu", (add) => {
    add(at(col("List menu", { gap: 8 }, panel("Menu", { w: 368, pad: 12, gap: 4 }, row("Header", { w: 344, pad: [4, 8, 8, 8], justify: "SPACE_BETWEEN" }, text("Mechanic", { size: 16, weight: "SemiBold" }), text("3 / 9", { size: 12, color: "muted" })),
      menuItem("wrench", "Repair engine"), menuItem("lightbulb", "Headlights", { checked: true }), menuItem("spray-can", "Respray", { selected: true, value: "White" }), menuItem("oil-can", "Oil level", { progress: 30 }), menuItem("shield-halved", "Durability", { progress: 80 }), menuItem("soap", "Clean vehicle"), menuItem("truck-pickup", "Tow vehicle"),
      row("Keys", { w: 344, pad: [8, 8, 0, 8], justify: "SPACE_BETWEEN" }, ...[["arrows-up-down", "Move"], ["arrows-left-right", "Change"]].map(([i, l]) => row(l, { gap: 6 }, row("Kbd", { fill: "default", radius: 8, pad: [5, 7] }, icon(i, 11, "muted")), text(l, { size: 12, color: "muted" }))), row("Select", { gap: 6 }, use("Kbd", "Enter"), text("Select", { size: 12, color: "muted" })))),
      panel("Hint", { w: 368, pad: [12, 16], radius: 16 }, text("Choose a colour", { color: "muted" }))), 16, 16));
  }],
  ["Radial menu", (add) => add(at(radial([["id-card", "Show ID"], ["warehouse", "Garage"], ["handcuffs", "Police actions"], ["car", "Vehicle interactions"], ["palette", "Paint"], ["ellipsis", "More..."]], 1), ...C))],
  ["Skill check", (add) => {
    const r = 66, len = 2 * Math.PI * r;
    const n = shapes("Skill check", 160, 160, [[`<circle cx="80" cy="80" r="56" fill="COLOR"/>`, "overlay"], [`<circle cx="80" cy="80" r="${r}" fill="none" stroke="COLOR" stroke-width="12"/>`, "overlay"],
      [`<circle cx="80" cy="80" r="${r}" fill="none" stroke="COLOR" stroke-width="12" stroke-dasharray="${(len * 50) / 360} ${len}" transform="rotate(140 80 80)"/>`, "accent"], [`<path d="M80 4V24" fill="none" stroke="COLOR" stroke-width="4" stroke-linecap="round" transform="rotate(75 80 80)"/>`, "danger"]]);
    const label = col("Key", { gap: 8, align: "CENTER" }, row("Kbd", { fill: "default", radius: 8, pad: [4, 12] }, text("E", { size: 20, weight: "SemiBold" })), text("1 / 3", { size: 12, color: "muted" }));
    n.appendChild(label);
    at(label, 80, 80, 0.5, 0.5);
    add(at(n, ...C));
  }],
  ["Alert dialog", (add) => { add(backdrop()); add(at(dialog("Alert dialog", 448, "Sell Karin Kuruma?", [para("The dealer offers $24,500.\nYou cannot undo this.", { color: "muted" })], buttons(use("Button/Tertiary", "Cancel"), use("Button/Primary", "Sell vehicle"))), ...C)); }],
  ["Input dialog", (add) => {
    add(backdrop());
    add(at(dialog("Input dialog", 384, "Register vehicle", [field("Plate", { value: "TAKEN", left: "id-card", error: "This plate is already registered", required: true, focus: true }), field("Class", { value: "Truck", right: "chevron-down", required: true }),
      field("Load limit (kg)", { value: "1500", description: "Only shown for trucks" }), check("Insured", true), field("Insured until", { value: "30 / 12 / 2026", right: "calendar" })], buttons(use("Button/Tertiary", "Cancel"), use("Button/Primary", "Confirm"))), ...C));
  }],
  ["Input dialog - all fields", (add) => {
    add(backdrop());
    const w = 352, pair = (a, b) => row("Row", { gap: 24, align: "MIN" }, a, b);
    const color = col("Field/Colour", { gap: 6, w }, text("Colour", { weight: "Medium" }), row("Value", { gap: 8 }, col("Swatch", { fill: "#12a594", radius: 16, w: 32, h: 32 }), row("Input", { fill: "field", stroke: "border", radius: 12, pad: [9, 12], w: w - 40, h: 38 }, text("#12A594"))));
    add(at(dialog("All fields", 776, "Every field", [
      pair(field("Text", { placeholder: "Type here", left: "pen", w }), field("Password", { value: "••••••", left: "lock", right: "eye", w })), pair(field("Number", { value: "6.5", left: "minus", right: "plus", w }), slider("Slider", "24", 35, w)),
      pair(field("Searchable select", { value: "Bravo", right: "chevron-down", w }), field("Multiple select", { value: "Alpha and Charlie", right: "chevron-down", w })), pair(color, field("Date", { value: "30 / 12 / 2026", right: "calendar", w })),
      pair(field("Date range", { placeholder: "dd / mm / yyyy  -  dd / mm / yyyy", right: "calendar", w }), field("Time", { value: "01 : 40", w })), pair(field("Notes", { placeholder: "Anything else", w }), check("Agree", false)),
    ], buttons(use("Button/Tertiary", "Cancel"), use("Button/Primary", "Confirm"))), ...C));
  }],
  ["Appearance", (add) => {
    add(backdrop());
    const w = 336, swatches = ["#0485f7", "#7c5cff", "#d946ef", "#e5484d", "#f76b15", "#e2a336", "#30a46c", "#12a594"];
    const mode = (l, i, on) => row(l, { fill: on ? "accent/0.15" : undefined, radius: 18, pad: [8, 14], gap: 8 }, icon(i, 14, on ? "accent" : "muted"), text(l, { weight: "Medium", color: on ? "accent" : "muted" }));
    add(at(dialog("Appearance", 384, "Appearance", [between("Mode", {}, text("Mode", { weight: "Medium" }), row("Toggle", { fill: "default", radius: 18 }, mode("Dark", "moon", true), mode("Light", "sun", false))),
      col("Accent", { gap: 10 }, text("Accent colour", { weight: "Medium" }), row("Swatches", { gap: 10 }, ...swatches.map((c, i) => row(c, { fill: c, radius: 14, w: 28, h: 28, justify: "CENTER" }, i === 0 && icon("check", 11, "#ffffff"))))),
      slider("Corner radius", "8px", 54, w), slider("Background blur", "0px", 0, w), slider("Animation speed", "1x", 54, w)],
      fill(row("Footer", { justify: "SPACE_BETWEEN" }, use("Button/Ghost", "Reset"), row("Actions", { gap: 8 }, use("Button/Tertiary", "Cancel"), use("Button/Primary", "Save"))))), ...C));
  }],
  ["Layout editor", (add) => {
    add(backdrop());
    const guides = shapes("Guides", W, H, [[`<path d="M${W / 2} 0V${H}" fill="none" stroke="COLOR" stroke-dasharray="4 4"/>`, "muted"], [`<path d="M0 ${H / 2}H${W}" fill="none" stroke="COLOR" stroke-dasharray="4 4"/>`, "muted"]]);
    guides.opacity = 0.5;
    add(guides);
    const block = (l, i, w, h, active) => row(l, { fill: "overlay", radius: 16, w, h, gap: 12, justify: "CENTER", stroke: active ? "accent" : "border", strokeWeight: active ? 2 : 1, dash: active ? [6, 4] : undefined }, icon(i, 14, "accent"), text(l, { weight: "Medium" }), icon("up-down-left-right", 14, "muted"));
    add(at(block("Notifications", "bell", 320, 64, true), W * 0.3, 150)); add(at(block("Text UI", "keyboard", 240, 48), W - 16, H / 2, 1, 0.5)); add(at(block("Progress", "bars-progress", 360, 64), W / 2, H - 100, 0.5, 1));
    add(at(panel("Controls", { pad: 20, gap: 12, align: "CENTER" }, text("Edit layout", { size: 16, weight: "SemiBold" }), text("Drag each element to where you want it.", { color: "muted" }), row("Actions", { gap: 8 }, use("Button/Ghost", "Reset"), use("Button/Tertiary", "Cancel"), use("Button/Primary", "Save"))), W / 2, H / 3, 0.5, 0.5));
  }],
  ["Keybind manager", (add) => {
    add(backdrop());
    add(at(managerDialog(0, [text("ox_lib", { size: 12, weight: "Medium", color: "muted" }), keyRow("Open radial menu", "Z"), keyRow("Open keybind menu", "F10"), text("Vehicle", { size: 12, weight: "Medium", color: "muted" }), keyRow("Lock or unlock vehicle", "L", { changed: true, warning: true }), keyRow("Toggle engine", "L", { recording: true, warning: true })]), ...C));
  }],
  ["Keybind manager - commands", (add) => {
    add(backdrop());
    const cmd = (n, p, help, res, restricted) => row(`Command${n}`, { w: 464, pad: 8, justify: "SPACE_BETWEEN", align: "MIN" }, col("Text", {}, row("Name", { gap: 6 }, text(n, { weight: "Medium" }), text(p, { color: "muted" })), text(help, { color: "muted" })), row("Tags", { gap: 8 }, restricted && chip("Restricted", "warning"), chip(res, "muted")));
    add(at(managerDialog(1, [cmd("/me", "[action]", "Describe what you are doing", "chat"), cmd("/ban", "[id] [reason]", "Ban a player", "admin", true)]), ...C));
  }],
  ["Debug overlay", (add) => {
    const stat = (k, v, tone) => row(k, { w: 288, justify: "SPACE_BETWEEN" }, text(k, { size: 12, color: "muted" }), tone ? chip(v, tone) : text(v, { size: 12 }));
    const head = (t) => text(t, { size: 12, weight: "Medium" });
    add(at(panel("Debug overlay", { w: 320, pad: 16, gap: 12, radius: 16 }, row("Title", { gap: 8 }, icon("gauge-high", 14, "accent"), text("ox_lib debug", { weight: "SemiBold" })),
      col("Stats", { gap: 4 }, stat("Frame rate", "118 fps"), stat("Points", "42"), stat("Nearby points", "3"), stat("Closest point", "4.2 m"), stat("Lua memory", "3.1 MB"), stat("UI messages", "6 out, 2 in /s"), stat("UI traffic", "5 KB/s")),
      col("Resources", { gap: 4 }, head("Resources using points"), stat("garage", "30 points, 1.8 MB"), stat("shops", "12 points, 1.3 MB")),
      col("Callbacks", { gap: 4 }, head("Latest callbacks"), stat("garage:getVehicles", "48 ms", "success"), stat("shops:buy", "210 ms", "warning"), stat("bank:history", "640 ms", "danger"))), W - 16, H - 16, 1, 1));
  }],
];

// ---------------------------------------------------------------------- main
async function findBackground(page) {
  const local = page.findOne((n) => n.name === BACKGROUND && (n.type === "INSTANCE" || n.type === "COMPONENT"));
  if (local) return local.type === "COMPONENT" ? local : local.getMainComponentAsync();
  for (const p of figma.root.children) {
    await p.loadAsync();
    const c = p.findOne((n) => n.name === BACKGROUND && n.type === "COMPONENT");
    if (c) return c;
  }
  return null;
}
/** Colour variables, reused when the plugin runs again. */
async function loadVariables() {
  const name = "ox_lib / HeroUI dark";
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const c = collections.find((x) => x.name === name) || figma.variables.createVariableCollection(name);
  const existing = (await figma.variables.getLocalVariablesAsync("COLOR")).filter((v) => v.variableCollectionId === c.id);
  for (const token of Object.keys(TOKENS)) {
    let v = existing.find((x) => x.name === token);
    if (!v) {
      v = figma.variables.createVariable(token, c, "COLOR");
      v.setValueForMode(c.modes[0].modeId, rgb(TOKENS[token]));
      v.scopes = ["ALL_FILLS", "STROKE_COLOR"];
    }
    vars[token] = v;
  }
}

async function main() {
  const page = figma.root.children.find((p) => p.name === PAGE);
  if (!page) return `This file has no page named "${PAGE}".`;
  await figma.setCurrentPageAsync(page);
  const background = await findBackground(page);
  if (!background) return `Could not find the component "${BACKGROUND}".`;
  await Promise.all(["Regular", "Medium", "SemiBold"].map((style) => figma.loadFontAsync({ family: FONT, style })));
  await loadVariables();

  // Nothing on the page is moved or replaced: a second run draws a new set beside the first.
  const right = page.children.reduce((m, n) => Math.max(m, n.x + n.width), 0);
  const top = page.children.length ? Math.min(...page.children.map((n) => n.y)) : 0;
  const x0 = page.children.length ? right + 400 : 0;

  const parts = makeComponents();
  let px = x0;
  parts.forEach((c) => { page.appendChild(c); c.x = px; c.y = top; px += c.width + 40; });

  const frames = SCREENS.map(([name, draw], i) => {
    const f = figma.createFrame();
    f.name = `${String(i + 1).padStart(2, "0")} - ${name}`;
    f.resize(W, H);
    f.clipsContent = true;
    page.appendChild(f);
    f.x = x0 + (i % COLUMNS) * (W + GAP);
    f.y = top + 160 + Math.floor(i / COLUMNS) * (H + GAP);
    const bg = background.createInstance();
    f.appendChild(bg);
    bg.x = 0; bg.y = 0;
    bg.resize(W, H);
    draw((n) => { f.appendChild(n); return n; });
    return f;
  });
  figma.currentPage.selection = frames;
  figma.viewport.scrollAndZoomIntoView(frames);
  return `Drew ${frames.length} ox_lib screens.`;
}

main().then((m) => figma.closePlugin(m), (e) => figma.closePlugin(`Could not finish: ${e.message}`));
