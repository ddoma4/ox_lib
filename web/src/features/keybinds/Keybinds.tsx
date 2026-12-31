import { Button, Chip, EmptyState, Kbd, ScrollShadow, SearchField } from "@heroui/react";
import { useEffect, useState } from "react";
import { LibIcon } from "../../components/LibIcon";
import { fetchNui } from "../../nui";
import type { Command, Keybind } from "../../nui/schema";
import { useUi } from "../../stores/ui";
import { keyName } from "./keys";

const matches = (query: string, ...fields: (string | undefined)[]) => fields.some((f) => f?.toLowerCase().includes(query.toLowerCase().trim()));

export function Search({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const text = useUi((s) => s.locale.settings);
  return (
    <SearchField aria-label={text.search} value={value} onChange={onChange} fullWidth>
      <SearchField.Group><SearchField.SearchIcon /><SearchField.Input placeholder={text.search} /><SearchField.ClearButton /></SearchField.Group>
    </SearchField>
  );
}

export function Keybinds({ keybinds, onChange }: { keybinds: Keybind[]; onChange: (keybinds: Keybind[]) => void }) {
  const text = useUi((s) => s.locale.settings);
  const [query, setQuery] = useState("");
  const [recording, setRecording] = useState<string | null>(null);
  const [isInvalid, setInvalid] = useState(false);

  const rebind = async (id: string, key?: string) => {
    setRecording(null);
    const r = await fetchNui("rebindKey", { id, ...(key ? { key } : {}) });
    setInvalid(!r.ok);
    if (r.ok) onChange(r.keybinds);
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
      else setInvalid(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording]);

  const binds = keybinds.filter((b) => matches(query, b.description, b.name, b.category, b.key));
  const used = new Map<string, number>();
  keybinds.forEach((b) => { if (b.key) used.set(b.key, (used.get(b.key) ?? 0) + 1); });

  return (
    <>
      <Search value={query} onChange={setQuery} />
      {isInvalid && <p role="alert" className="text-sm text-danger">{text.key_invalid}</p>}
      <ScrollShadow className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        {!binds.length && <EmptyState>{text.empty}</EmptyState>}
        {[...groupBy(binds)].map(([category, list]) => (
          <section key={category} className="flex flex-col gap-1">
            <h3 className="px-2 text-xs font-medium text-muted">{category}</h3>
            {list.map((b) => (
              <Row key={b.id} bind={b} recording={recording === b.id} shared={!!b.key && used.get(b.key)! > 1} onRecord={() => { setInvalid(false); setRecording(b.id); }} onReset={() => void rebind(b.id)} />
            ))}
          </section>
        ))}
      </ScrollShadow>
    </>
  );
}

export function Commands({ commands }: { commands: Command[] }) {
  const text = useUi((s) => s.locale.settings);
  const [query, setQuery] = useState("");
  const list = commands.filter((c) => matches(query, c.name, c.help, c.resource));

  return (
    <>
      <Search value={query} onChange={setQuery} />
      <ScrollShadow className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {!list.length && <EmptyState>{text.empty}</EmptyState>}
        {list.map((c) => (
          <div key={c.name} className="flex items-start justify-between gap-4 rounded-xl px-2 py-2 text-sm">
            <div className="min-w-0">
              <p className="font-mono text-foreground">{c.name} <span className="text-muted">{c.params?.map((p) => `[${p.name}]`).join(" ")}</span></p>
              {c.help && <p className="text-muted">{c.help}</p>}
            </div>
            <div className="flex shrink-0 gap-2">{c.restricted && <Chip size="sm" color="warning" variant="soft">{text.restricted}</Chip>}<Chip size="sm" variant="soft">{c.resource}</Chip></div>
          </div>
        ))}
      </ScrollShadow>
    </>
  );
}

function groupBy(binds: Keybind[]) {
  const out = new Map<string, Keybind[]>();
  binds.forEach((b) => out.set(b.category, [...(out.get(b.category) ?? []), b]));
  return out;
}

function Row({ bind, recording, shared, onRecord, onReset }: { bind: Keybind; recording: boolean; shared: boolean; onRecord: () => void; onReset: () => void }) {
  const text = useUi((s) => s.locale.settings);
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl px-2 py-1.5 text-sm">
      <div className="min-w-0"><p className="truncate text-foreground">{bind.description}</p>{shared && <p className="text-xs text-warning">{text.key_shared}</p>}</div>
      <div className="flex shrink-0 items-center gap-1">
        {bind.overridden && <Button isIconOnly size="sm" variant="ghost" aria-label={`${text.key_reset}: ${bind.description}`} onPress={onReset}><LibIcon icon="arrow-rotate-left" /></Button>}
        <Button size="sm" variant={recording ? "primary" : "tertiary"} aria-label={`${bind.description}: ${recording ? text.press_key : bind.key || text.no_key}`} onPress={onRecord}>
          {recording ? text.press_key : <Kbd>{bind.key || text.no_key}</Kbd>}
        </Button>
      </div>
    </div>
  );
}
