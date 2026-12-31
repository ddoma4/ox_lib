import { z } from "zod";

/*
 * Every message the game may send. Scripts supply most of this data, so it is
 * checked once here and components can rely on the types.
 *
 * Lua has no difference between an empty array and an empty object, and sends
 * nil as null or leaves it out, so both are accepted.
 */
const opt = <T extends z.ZodType>(schema: T) => schema.nullish().transform((v) => v ?? undefined);
const record = <T extends z.ZodType>(value: T) =>
  z.preprocess((v) => (Array.isArray(v) ? Object.fromEntries(v.map((x, i) => [String(i), x])) : v), z.record(z.string(), value));
const text = z.union([z.string(), z.number(), z.boolean()]).transform(String);
const object = <T extends z.ZodRawShape>(shape: T) => z.preprocess((v) => (Array.isArray(v) && !v.length ? {} : v), z.object(shape));

export const iconSchema = z.union([z.string(), z.tuple([z.string(), z.string()])]);
const iconAnimation = opt(z.enum(["spin", "spinPulse", "spinReverse", "pulse", "beat", "fade", "beatFade", "bounce", "shake"]).catch("fade"));
/** A number, or `{{key}}` text that follows a synced state value. */
const liveNumber = z.union([z.number(), z.string()]);
/** Any value, which may also be left out: a bare z.unknown() makes its key required. */
const any = z.unknown().optional();
const style = any;
const size = opt(z.enum(["xs", "sm", "md", "lg", "xl"]).catch("md"));
const corner = opt(z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]).catch("top-left"));
const point = z.object({ x: z.number(), y: z.number() });
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const themeSchema = object({
  accent: opt(z.string().regex(/^#[0-9a-f]{6}$/i)).catch(undefined),
  radius: z.number().catch(8),
  speed: z.number().catch(1),
});
export const layoutSchema = object({ notify: opt(point), progress: opt(point), textUi: opt(point) });

const metadata = z.union([
  z.array(z.union([z.string(), z.number(), object({ label: text, value: opt(text), progress: opt(liveNumber), colorScheme: opt(z.string()) })])),
  record(text),
]);
const contextOption = object({
  title: opt(text), description: opt(text), menu: opt(z.string()), arrow: opt(z.boolean()), image: opt(z.string()),
  icon: opt(iconSchema), iconColor: opt(z.string()), iconAnimation, progress: opt(liveNumber), colorScheme: opt(z.string()),
  readOnly: opt(z.boolean()), disabled: opt(z.boolean()), metadata: opt(metadata),
});

const condition = object({ field: z.union([z.string(), z.number()]), equals: any, notEquals: any, includes: any, filled: opt(z.boolean()) });
const row = object({
  type: z.enum(["input", "number", "checkbox", "select", "multi-select", "slider", "color", "date", "date-range", "time", "textarea"]),
  label: text.catch(""), name: opt(z.string()), description: opt(text), placeholder: opt(text), default: any,
  icon: opt(iconSchema), iconColor: opt(z.string()), disabled: opt(z.boolean()), required: opt(z.boolean()),
  password: opt(z.boolean()), checked: opt(z.boolean()), clearable: opt(z.boolean()), searchable: opt(z.boolean()),
  options: opt(z.array(object({ value: z.union([z.string(), z.number()]), label: opt(text) }))),
  maxSelectedValues: opt(z.number()), precision: opt(z.number()), step: opt(z.number()),
  min: opt(z.union([z.number(), z.string()])), max: opt(z.union([z.number(), z.string()])),
  minLength: opt(z.number()), maxLength: opt(z.number()), autosize: opt(z.boolean()),
  format: opt(z.string()), returnString: opt(z.boolean()),
  pattern: opt(z.string()), patternMessage: opt(text), validate: opt(z.boolean()),
  condition: z.preprocess((v) => (v == null ? undefined : Array.isArray(v) ? v : [v]), z.array(condition).optional()),
});

const menuItem = object({
  label: opt(text), description: opt(text), image: opt(z.string()), icon: opt(iconSchema), iconColor: opt(z.string()), iconAnimation,
  progress: opt(liveNumber), colorScheme: opt(z.string()), checked: opt(z.boolean()),
  values: opt(z.array(z.union([text, object({ label: text, description: opt(text) })]))),
  defaultIndex: opt(z.number()), close: opt(z.boolean()),
});
const radialItem = object({
  icon: opt(iconSchema), label: text.catch(""), menu: opt(z.string()), iconWidth: opt(z.number()), iconHeight: opt(z.number()),
});
const difficulty = z.union([z.enum(["easy", "medium", "hard"]), object({ areaSize: z.number(), speedMultiplier: z.number() })]);

const keybind = object({
  id: z.string(), name: z.string(), resource: z.string(), category: z.string(), description: text, key: opt(z.string()), defaultKey: opt(z.string()), overridden: z.boolean(),
});
const command = object({
  name: z.string(), help: opt(text), resource: z.string(), restricted: opt(z.boolean()),
  params: opt(z.array(object({ name: text, help: opt(text) }))),
});

const draw = object({
  id: z.string(), kind: z.enum(["text", "image"]), world: opt(z.boolean()), x: opt(z.number()), y: opt(z.number()), opacity: opt(z.number()),
  text: opt(text), size: opt(z.number()), weight: opt(z.number()), color: opt(z.string()), background: opt(z.union([z.boolean(), z.string()])),
  align: opt(z.enum(["left", "center", "right"]).catch("center")), icon: opt(iconSchema),
  url: opt(z.string()), svg: opt(z.string()), width: opt(z.number()), height: opt(z.number()), radius: opt(z.number()),
});

export const events = {
  setLocale: object({ language: opt(z.string()), ui: opt(object({ cancel: opt(z.string()), close: opt(z.string()), confirm: opt(z.string()), more: opt(z.string()), settings: opt(record(z.string())), position: opt(record(z.string())) })) }),
  setClipboard: text,
  setTheme: themeSchema,
  notify: object({
    id: opt(text), title: opt(text), description: opt(text), duration: opt(z.number()), showDuration: opt(z.boolean()),
    position: opt(z.string()), type: opt(z.string()), icon: opt(iconSchema), iconColor: opt(z.string()), iconAnimation,
    alignIcon: opt(z.enum(["top", "center"]).catch("center")), style,
  }),
  progress: object({ label: opt(text), duration: z.number() }),
  circleProgress: object({ label: opt(text), duration: z.number(), position: opt(z.enum(["middle", "bottom"]).catch("middle")) }),
  progressCancel: z.unknown(),
  textUi: object({
    text, position: opt(z.enum(["right-center", "left-center", "top-center", "bottom-center"]).catch("right-center")),
    icon: opt(iconSchema), iconColor: opt(z.string()), iconAnimation, alignIcon: opt(z.enum(["top", "center"]).catch("center")), style,
  }),
  textUiHide: z.unknown(),
  sendAlert: object({
    header: opt(text), content: opt(text), centered: opt(z.boolean()), size, overflow: opt(z.boolean()), cancel: opt(z.boolean()),
    labels: opt(object({ cancel: opt(text), confirm: opt(text) })),
  }),
  closeAlertDialog: z.unknown(),
  openDialog: object({ heading: opt(text), rows: z.array(row), options: opt(object({ allowCancel: opt(z.boolean()), size })) }),
  closeInputDialog: z.unknown(),
  showContext: object({
    title: opt(text), position: corner, menu: opt(z.string()), canClose: opt(z.boolean()),
    // Order matters, so an array stays an array of entries.
    options: record(contextOption),
  }),
  hideContext: z.unknown(),
  setMenu: object({ title: opt(text), position: corner, canClose: opt(z.boolean()), items: z.array(menuItem), startItemIndex: opt(z.number()) }),
  closeMenu: z.unknown(),
  openRadialMenu: z.union([z.literal(false), object({ items: z.array(radialItem), sub: opt(z.boolean()), option: opt(z.string()) })]),
  refreshItems: z.array(radialItem),
  startSkillCheck: object({ difficulty: z.union([difficulty, z.array(difficulty).min(1)]), inputs: opt(z.array(z.string())) }),
  skillCheckCancel: z.unknown(),
  syncState: object({ key: z.string(), value: any }),
  editLayout: layoutSchema,
  openSettings: object({
    tab: opt(z.enum(["appearance", "notifications", "layout", "keybinds", "commands", "language"])), theme: themeSchema,
    sound: z.boolean(), position: z.string(), locale: z.string(), locales: opt(z.array(object({ label: text, value: z.string() }))),
    keybinds: z.array(keybind),
  }),
  setCommands: z.array(command),
  debugStats: z.union([z.literal(false), object({
    points: z.number(), nearby: z.number(), closest: opt(z.number()), memory: z.number(), fps: z.number(),
    resources: z.array(object({ name: z.string(), points: z.number(), memory: z.number() })),
    callbacks: z.array(object({ resource: z.string(), name: z.string(), duration: z.number() })),
    nui: object({ sent: z.number(), received: z.number(), bytes: z.number() }),
  })]),
  playSound: object({ id: z.string(), url: z.string(), position: vec3, distance: z.number(), refDistance: z.number(), volume: z.number(), loop: z.boolean() }),
  updateSounds: object({ position: vec3, forward: vec3, sounds: z.array(object({ id: z.string(), position: vec3, occluded: z.boolean() })) }),
  stopSound: z.string(),
  draw,
  // Without x and y the drawing is out of view.
  moveDraws: z.array(object({ id: z.string(), x: opt(z.number()), y: opt(z.number()), scale: opt(z.number()) })),
  removeDraw: z.string(),
  soundVolume: object({ id: z.string(), volume: z.number() }),
};

export type Events = { [K in keyof typeof events]: z.output<(typeof events)[K]> };
export type EventInput<K extends keyof Events> = z.input<(typeof events)[K]>;
export type Icon = z.output<typeof iconSchema>;
export type Draw = z.output<typeof draw>;
export type Theme = z.output<typeof themeSchema>;
export type Layout = Partial<z.output<typeof layoutSchema>>;
export type InputRow = Events["openDialog"]["rows"][number];
export type ContextOption = z.output<typeof contextOption>;
export type MenuItem = z.output<typeof menuItem>;
export type RadialItem = z.output<typeof radialItem>;
export type Difficulty = z.output<typeof difficulty>;
export type Keybind = z.output<typeof keybind>;
export type Command = z.output<typeof command>;

/** Requests to the game, with what each sends and returns. */
export interface Callbacks {
  init: [undefined, number];
  getConfig: [undefined, { primaryColor?: string; primaryShade?: number; theme?: unknown; layout?: unknown }];
  closeAlert: ["confirm" | "cancel", number];
  inputData: [unknown[] | undefined, number];
  validateInput: [{ index: number; value: unknown; values: Record<string, unknown> }, { valid: boolean; message?: string }];
  openContext: [{ id: string; back: boolean }, number];
  clickContext: [string, number];
  closeContext: [undefined, number];
  confirmSelected: [[number, number | undefined], number];
  changeIndex: [[number, number], number];
  changeSelected: [[number, number | boolean | null, "isScroll" | "isCheck" | null], number];
  changeChecked: [[number, boolean], number];
  closeMenu: ["Escape" | "Backspace" | undefined, number];
  progressComplete: [undefined, number];
  radialClick: [number, number];
  radialBack: [undefined, number];
  radialClose: [undefined, number];
  radialTransition: [undefined, boolean];
  skillCheckOver: [boolean, number];
  saveTheme: [Theme | false, number];
  previewTheme: [Theme, number];
  saveSettings: [{ sound?: boolean; position?: string; locale?: string }, number];
  closeSettings: [undefined, number];
  openLayout: [undefined, number];
  saveLayout: [Layout | false, number];
  /** One element, or `false` for all of them. */
  resetLayout: [keyof Layout | false, number];
  rebindKey: [{ id: string; key?: string }, { ok: boolean; keybinds: Keybind[] }];
  soundEnded: [string, number];
}
