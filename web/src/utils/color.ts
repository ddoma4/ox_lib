// Mantine colour names that existing scripts pass as `colorScheme` and `iconColor` (shade 6).
const LEGACY: Record<string, string> = {
  dark: "#a1a1aa", gray: "#a1a1aa", red: "#fa5252", pink: "#e64980", grape: "#be4bdb", violet: "#7950f2", indigo: "#4c6ef5",
  blue: "#228be6", cyan: "#15aabf", teal: "#12b886", green: "#40c057", lime: "#82c91e", yellow: "#fab005", orange: "#fd7e14",
};

/** Accepts any CSS colour, or a Mantine name such as `red` or `teal.6`. */
export function resolveColor(color: string | undefined, fallback?: string): string | undefined {
  if (!color) return fallback;
  const name = color.replace(/\.\d$/, "").toLowerCase();
  return LEGACY[name] ?? color;
}

/** Black or white text, whichever reads better on a #rrggbb background. */
export function contrastText(hex: string): string {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  // White is kept a little longer than strict contrast suggests, as HeroUI does with its blue accent.
  return luminance > 0.36 ? "#18181b" : "#fcfcfc";
}
