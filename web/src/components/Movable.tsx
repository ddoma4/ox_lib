import { cn } from "@heroui/react";
import type { ReactNode } from "react";
import { useUi } from "../stores/ui";
import { anchorStyle } from "../utils/anchor";

export type MovableId = "notify" | "progress" | "textUi";

/** Uses `className` for the default place, or the place the player chose in the layout editor. */
// Notifications stay above the dialogs, which HeroUI puts at 100000.
export function Movable({ id, className, children }: { id: MovableId; className: string; children: ReactNode }) {
  const place = useUi((s) => s.layout[id]);
  return (
    <div className={cn("pointer-events-none fixed flex", id === "notify" && "z-[100001]", !place && className)} style={place ? anchorStyle(place) : undefined}>
      {children}
    </div>
  );
}
