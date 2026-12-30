import { cn, Surface } from "@heroui/react";
import { useState } from "react";
import { LibIcon } from "../../components/LibIcon";
import { Markdown } from "../../components/Markdown";
import { Movable } from "../../components/Movable";
import { Presence } from "../../components/Presence";
import { useNuiEvent } from "../../nui";
import type { Events } from "../../nui/schema";
import { toStyle } from "../../utils/style";

const PLACES = {
  "right-center": "inset-y-0 right-0 items-center", "left-center": "inset-y-0 left-0 items-center",
  "top-center": "inset-x-0 top-0 justify-center", "bottom-center": "inset-x-0 bottom-0 justify-center",
};

export function TextUI() {
  const [data, setData] = useState<Events["textUi"]>({ text: "" } as Events["textUi"]);
  const [visible, setVisible] = useState(false);

  useNuiEvent("textUi", (d) => { setData(d); setVisible(true); });
  useNuiEvent("textUiHide", () => setVisible(false));

  return (
    <Movable id="textUi" className={cn("z-40 p-4", PLACES[data.position ?? "right-center"])}>
      <Presence visible={visible}>
        <Surface className="ox-panel flex max-w-96 gap-3 rounded-2xl px-4 py-3 text-sm" style={toStyle(data.style)}>
          {data.icon && (
            <LibIcon icon={data.icon} color={data.iconColor} animation={data.iconAnimation} className={cn("text-lg", !data.iconColor && "text-accent", data.alignIcon === "top" ? "self-start" : "self-center")} />
          )}
          <Markdown className="self-center">{data.text}</Markdown>
        </Surface>
      </Presence>
    </Movable>
  );
}
