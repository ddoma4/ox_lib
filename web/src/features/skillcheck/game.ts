import type { Difficulty } from "../../nui/schema";

const PRESETS = { easy: { area: 50, speed: 1 }, medium: { area: 40, speed: 1.5 }, hard: { area: 25, speed: 1.75 } };
/** One turn at speed 1. */
export const TURN_MS = 2000;

export interface Round { start: number; area: number; speed: number; key: string }

export function createRound(d: Difficulty, inputs: string[] | undefined, random = Math.random): Round {
  const { area, speed } = typeof d === "object" ? { area: d.areaSize, speed: d.speedMultiplier } : PRESETS[d];
  const keys = inputs?.length ? inputs : ["e"];
  // The zone never starts in the first third, so there is always time to react.
  const start = 120 + Math.floor(random() * Math.max(0, 360 - area - 120));
  return { start, area, speed: Math.max(speed, 0.0001), key: keys[Math.floor(random() * keys.length)]!.toLowerCase() };
}

export const isHit = (r: Round, angle: number) => angle >= r.start && angle <= r.start + r.area;

/** The pressed key, by position when the keyboard layout is not Latin. */
export function pressedKey(e: Pick<KeyboardEvent, "key" | "code">): string {
  if (e.key.charCodeAt(0) >= 880) {
    const m = /^(?:Key|Digit)(.)$/.exec(e.code);
    if (m) return m[1]!.toLowerCase();
  }
  return e.key.toLowerCase();
}
