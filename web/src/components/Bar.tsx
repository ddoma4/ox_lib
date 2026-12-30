import { ProgressBar } from "@heroui/react";
import { useLiveNumber } from "../stores/ui";
import { resolveColor } from "../utils/color";
import { clamp } from "../utils/misc";

/** A thin progress bar for menu entries. `value` may follow synced state. */
export function Bar({ value, color, label }: { value: number | string; color?: string | undefined; label: string }) {
  const n = clamp(useLiveNumber(value) ?? 0, 0, 100);
  return (
    <ProgressBar aria-label={label} value={n} size="sm" className="w-full">
      <ProgressBar.Track>
        <ProgressBar.Fill {...(color ? { style: { backgroundColor: resolveColor(color) } } : {})} />
      </ProgressBar.Track>
    </ProgressBar>
  );
}
