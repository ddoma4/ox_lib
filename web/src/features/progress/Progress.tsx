import { Label, ProgressBar, ProgressCircle, Surface } from "@heroui/react";
import { useState } from "react";
import { Movable } from "../../components/Movable";
import { Presence } from "../../components/Presence";
import { fetchNui, useNuiEvent } from "../../nui";
import { useLive } from "../../stores/ui";
import { useTimer } from "./useTimer";

export function LinearProgress() {
  const { value, visible, start, cancel, completed } = useTimer();
  const [label, setLabel] = useState("");
  const text = useLive(label);

  useNuiEvent("progress", (data) => { setLabel(data.label ?? ""); start(data.duration); });
  useNuiEvent("progressCancel", cancel);

  return (
    <Movable id="progress" className="inset-x-0 bottom-0 z-50 justify-center pb-[8vh]">
      {/* A cancelled progress must not report completion: it could end the next one. */}
      <Presence visible={visible} onExited={() => { if (completed.current) void fetchNui("progressComplete"); }}>
        <Surface className="ox-panel w-90 rounded-2xl px-4 py-3">
          <ProgressBar aria-label={text || "Progress"} value={value} className="w-full">
            <Label className="truncate">{text}</Label>
            <ProgressBar.Output className="text-muted tabular-nums">{`${Math.floor(value)}%`}</ProgressBar.Output>
            <ProgressBar.Track><ProgressBar.Fill className="transition-[width] duration-50 ease-linear" /></ProgressBar.Track>
          </ProgressBar>
        </Surface>
      </Presence>
    </Movable>
  );
}

export function CircularProgress() {
  const { value, visible, start, cancel, completed } = useTimer();
  const [data, setData] = useState<{ label: string; position: "middle" | "bottom" }>({ label: "", position: "middle" });
  const text = useLive(data.label);

  useNuiEvent("circleProgress", (d) => { setData({ label: d.label ?? "", position: d.position ?? "middle" }); start(d.duration); });
  useNuiEvent("progressCancel", cancel);

  return (
    <Movable id="progress" className={`inset-x-0 z-50 justify-center ${data.position === "middle" ? "inset-y-0 items-center" : "bottom-0 pb-[8vh]"}`}>
      <Presence visible={visible} onExited={() => { if (completed.current) void fetchNui("progressComplete"); }}>
        <Surface className="ox-panel flex min-w-32 flex-col items-center gap-2 rounded-3xl p-4">
          <div className="relative grid place-items-center">
            <ProgressCircle aria-label={text || "Progress"} value={value} className="[&_svg]:size-20">
              <ProgressCircle.Track>
                <ProgressCircle.TrackCircle />
                <ProgressCircle.FillCircle className="transition-[stroke-dashoffset] duration-50 ease-linear" />
              </ProgressCircle.Track>
            </ProgressCircle>
            <span className="absolute text-sm font-medium tabular-nums">{Math.floor(value)}%</span>
          </div>
          {text && <span className="max-w-56 truncate text-sm">{text}</span>}
        </Surface>
      </Presence>
    </Movable>
  );
}
