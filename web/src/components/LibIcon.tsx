import { FontAwesomeIcon, type FontAwesomeIconProps } from "@fortawesome/react-fontawesome";
import type { IconProp } from "@fortawesome/fontawesome-svg-core";
import { cn } from "@heroui/react";
import type { Icon } from "../nui/schema";
import { resolveColor } from "../utils/color";
import { isIconUrl } from "../utils/misc";

export type IconAnimation = "spin" | "spinPulse" | "spinReverse" | "pulse" | "beat" | "fade" | "beatFade" | "bounce" | "shake";

// `pulse` is the old Font Awesome name for a stepped spin.
const ANIMATIONS: Record<IconAnimation, string> = {
  spin: "fa-spin", spinPulse: "fa-spin-pulse", spinReverse: "fa-spin fa-spin-reverse", pulse: "fa-spin-pulse", beat: "fa-beat",
  fade: "fa-fade", beatFade: "fa-beat-fade", bounce: "fa-bounce", shake: "fa-shake",
};

type Props = Omit<FontAwesomeIconProps, "icon" | "color"> & { icon: Icon; color?: string | undefined; animation?: IconAnimation | undefined };

/** A Font Awesome icon by name, `[prefix, name]`, or an image URL. */
export function LibIcon({ icon, color, animation, className, style, ...props }: Props) {
  if (isIconUrl(icon)) return <img src={icon} alt="" className={cn("size-[1.25em] object-contain", className)} />;
  return (
    <FontAwesomeIcon
      {...props}
      icon={icon as IconProp}
      fixedWidth
      className={cn(className, animation && ANIMATIONS[animation])}
      style={{ ...style, ...(color ? { color: resolveColor(color) } : {}) }}
    />
  );
}
