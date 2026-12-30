import { Button, Modal } from "@heroui/react";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { Markdown } from "../../components/Markdown";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Events } from "../../nui/schema";
import { useUi } from "../../stores/ui";

export function AlertDialog() {
  const locale = useUi((s) => s.locale);
  const [isOpen, setOpen] = useState(false);
  const [data, setData] = useState<Events["sendAlert"]>({} as Events["sendAlert"]);

  useNuiEvent("sendAlert", (d) => { setData(d); setOpen(true); });
  useNuiEvent("closeAlertDialog", () => setOpen(false));

  const close = (button: "confirm" | "cancel") => {
    setOpen(false);
    void fetchNui("closeAlert", button);
  };

  return (
    <Dialog isOpen={isOpen} onClose={() => close("cancel")} size={data.size} centered={data.centered} scrollInside={data.overflow}>
      <Modal.Header><Modal.Heading><Markdown>{data.header}</Markdown></Modal.Heading></Modal.Header>
      <Modal.Body><Markdown className="flex flex-col gap-2 text-sm text-muted">{data.content}</Markdown></Modal.Body>
      <Modal.Footer>
        {data.cancel && <Button variant="tertiary" onPress={() => close("cancel")}>{data.labels?.cancel ?? locale.cancel}</Button>}
        <Button autoFocus onPress={() => close("confirm")}>{data.labels?.confirm ?? locale.confirm}</Button>
      </Modal.Footer>
    </Dialog>
  );
}
