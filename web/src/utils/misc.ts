/** True in a regular browser, false inside the game (CEF). */
export const isEnvBrowser = (): boolean => !window.invokeNative;

export const noop = () => {};

export const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

export const isIconUrl = (icon: unknown): icon is string =>
  typeof icon === "string" && (icon.includes("://") || /\.(png|webp|jpe?g|svg|gif)$/i.test(icon) || icon.startsWith("data:image"));
