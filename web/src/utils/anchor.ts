import type { CSSProperties } from "react";

/** Space kept free around the screen, in pixels. */
export const MARGIN = 16;
const offset = (n: number) => `calc(${MARGIN}px + ${n} * (100% - ${2 * MARGIN}px))`;

/** 0 is at the left or top margin, 1 at the right or bottom, so an element never leaves the screen. */
export const anchorStyle = ({ x, y }: { x: number; y: number }): CSSProperties => ({
  left: offset(x), top: offset(y), right: "auto", bottom: "auto", transform: `translate(${-x * 100}%, ${-y * 100}%)`,
});
