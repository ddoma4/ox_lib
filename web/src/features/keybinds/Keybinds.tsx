import { Button, Chip, CloseButton, EmptyState, Kbd, Modal, ScrollShadow, SearchField, Tabs } from "@heroui/react";
import { useEffect, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { LibIcon } from "../../components/LibIcon";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Events, Keybind } from "../../nui/schema";
import { useUi } from "../../stores/ui";
import { keyName } from "./keys";

const matches = (query: string, ...fields: (string | undefined)[]) => fields.some((f) => f?.toLowerCase().includes(query.toLowerCase().trim()));

export function Keybinds() {
  const locale = useUi((s) => s.locale);
  const [data, setData] = useState<Events["openKeybinds"] | null>(null);
  const [query, setQuery] = useState("");
  const [recording, setRecording] = useState<string | null>(null);
  const [problem, setProblem] = useState("");

  useNuiEvent("openKeybinds", (d) => { setQuery(""); setRecording(null); setProblem(""); setData(d); });

  const close = () => { setData(null); void fetchNui("closeKeybinds"); };
  const rebind = async (id: string, key?: string) => {
    setRecording(null);
    const r = await fetchNui("rebindKey", { id, ...(key ? { key } : {}) });
    setProblem(r.ok ? "" : "That key could not be used.");
    if (r.ok) setData((d) => d && { ...d, keybinds: r.keybinds });
  };

  useEffect(() => {
    if (!recording) return;
    // Capture phase: Escape must stop recording, not close the dialog.
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") return setRecording(null);
      const key = keyName(e.code);
      if (key) void rebind(recording, key);
      else setProblem("That key cannot be used. Try a letter, number or function key.");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording]);

  const binds = (data?.keybinds ?? []).filter((b) => matches(query, b.description, b.name, b.category, b.key));
  const commands = (data?.commands ?? []).filter((c) => matches(query, c.name, c.help, c.resource));
  const groups = groupBy(binds);
  const used = new Map<string, number>();
  data?.keybinds.forEach((b) => { if (b.key) used.set(b.key, (used.get(b.key) ?? 0) + 1); });

  return (
    <Dialog isOpen={data !== null} onClose={close} size="lg">
      <Modal.Header className="flex-row items-center justify-between"><Modal.Heading>Keybinds and commands</Modal.Heading><CloseButton aria-label={locale.close} onPress={close} /></Modal.Header>
      <Modal.Body className="flex flex-col gap-3 overflow-hidden p-1">
        <SearchField aria-label="Search" value={query} onChange={setQuery} fullWidth autoFocus>
          <SearchField.Group><SearchField.SearchIcon /><SearchField.Input placeholder="Search by name, resource or key" /><SearchField.ClearButton /></SearchField.Group>
        </SearchField>
        {problem && <p role="alert" className="text-sm text-danger">{problem}</p>}
        <Tabs className="min-h-0 w-full">
          <Tabs.ListContainer>
            <Tabs.List aria-label="Type">
              <Tabs.Tab id="keys">Keybinds ({binds.length})<Tabs.Indicator /></Tabs.Tab>
              <Tabs.Tab id="commands">Commands ({commands.length})<Tabs.Indicator /></Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
          <Tabs.Panel id="keys" className="pt-3">
            <ScrollShadow className="flex h-96 flex-col gap-4 overflow-y-auto">
              {!binds.length && <EmptyState>No keybinds found</EmptyState>}
              {[...groups].map(([category, list]) => (
                <section key={category} className="flex flex-col gap-1">
                  <h3 className="px-2 text-xs font-medium text-muted">{category}</h3>
                  {list.map((b) => (
                    <Row key={b.id} bind={b} recording={recording === b.id} shared={!!b.key && used.get(b.key)! > 1} onRecord={() => { setProblem(""); setRecording(b.id); }} onReset={() => void rebind(b.id)} />
                  ))}
                </section>
              ))}
            </ScrollShadow>
          </Tabs.Panel>
          <Tabs.Panel id="commands" className="pt-3">
            <ScrollShadow className="flex h-96 flex-col gap-1 overflow-y-auto">
              {!commands.length && <EmptyState>No commands found</EmptyState>}
              {commands.map((c) => (
                <div key={c.name} className="flex items-start justify-between gap-4 rounded-xl px-2 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-mono text-foreground">{c.name} <span className="text-muted">{c.params?.map((p) => `[${p.name}]`).join(" ")}</span></p>
                    {c.help && <p className="text-muted">{c.help}</p>}
                  </div>
                  <div className="flex shrink-0 gap-2">{c.restricted && <Chip size="sm" color="warning" variant="soft">Restricted</Chip>}<Chip size="sm" variant="soft">{c.resource}</Chip></div>
                </div>
              ))}
            </ScrollShadow>
          </Tabs.Panel>
        </Tabs>
      </Modal.Body>
    </Dialog>
  );
}

function groupBy(binds: Keybind[]) {
  const out = new Map<string, Keybind[]>();
  binds.forEach((b) => out.set(b.category, [...(out.get(b.category) ?? []), b]));
  return out;
}

function Row({ bind, recording, shared, onRecord, onReset }: { bind: Keybind; recording: boolean; shared: boolean; onRecord: () => void; onReset: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl px-2 py-1.5 text-sm">
      <div className="min-w-0"><p className="truncate text-foreground">{bind.description}</p>{shared && <p className="text-xs text-warning">Another action uses this key</p>}</div>
      <div className="flex shrink-0 items-center gap-1">
        {bind.overridden && <Button isIconOnly size="sm" variant="ghost" aria-label={`Restore the default key for ${bind.description}`} onPress={onReset}><LibIcon icon="arrow-rotate-left" /></Button>}
        <Button size="sm" variant={recording ? "primary" : "tertiary"} aria-label={`Change the key for ${bind.description}`} onPress={onRecord}>
          {recording ? "Press a key" : <Kbd>{bind.key || "None"}</Kbd>}
        </Button>
      </div>
    </div>
  );
}
