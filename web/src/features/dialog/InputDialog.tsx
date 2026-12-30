import { Button, Modal } from "@heroui/react";
import { useRef, useState, type FormEvent } from "react";
import { Dialog } from "../../components/Dialog";
import { Markdown } from "../../components/Markdown";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Events, InputRow } from "../../nui/schema";
import { animationMs } from "../../stores/theme";
import { useUi } from "../../stores/ui";
import { Field } from "./Field";
import { initialValue, namedValues, submitValue, validate, visibleRows, type Value } from "./form";

const DEBOUNCE = 350;
type Check = { state: "pending" | "valid" | "invalid"; message?: string | undefined };

export function InputDialog() {
  const locale = useUi((s) => s.locale);
  const [isOpen, setOpen] = useState(false);
  const [form, setForm] = useState<Events["openDialog"]>({ rows: [] } as unknown as Events["openDialog"]);
  const [values, setValues] = useState<Value[]>([]);
  const [touched, setTouched] = useState<Record<number, boolean>>({});
  const [checks, setChecks] = useState<Record<number, Check>>({});
  const [submitting, setSubmitting] = useState(false);
  // Gives every dialog fresh fields, even when the same one opens twice.
  const [opened, setOpened] = useState(0);
  // Increases whenever running checks go out of date, per row and for the whole dialog.
  const tokens = useRef<Record<number, number>>({});
  const session = useRef(0);
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const reset = () => {
    session.current++;
    Object.values(timers.current).forEach(clearTimeout);
    timers.current = {};
    setTouched({});
    setChecks({});
    setSubmitting(false);
  };

  useNuiEvent("openDialog", (data) => {
    reset();
    setForm(data);
    setOpened((n) => n + 1);
    setValues(data.rows.map(initialValue));
    setOpen(true);
  });
  useNuiEvent("closeInputDialog", () => { reset(); setOpen(false); });

  const { rows } = form;
  const visible = visibleRows(rows, values);
  const canCancel = form.options?.allowCancel !== false;

  const finish = (result?: Value[]) => {
    reset();
    setOpen(false);
    // The script may open another dialog straight away, so let this one leave first.
    setTimeout(() => void fetchNui("inputData", result), animationMs() + 20);
  };

  /** Asks the script about one value. Answers that are out of date are dropped. */
  const check = async (i: number, value: Value, all: Value[]): Promise<boolean> => {
    const token = (tokens.current[i] = (tokens.current[i] ?? 0) + 1);
    const mine = session.current;
    setChecks((c) => ({ ...c, [i]: { state: "pending" } }));
    let result: { valid: boolean; message?: string };
    try { result = await fetchNui("validateInput", { index: i, value, values: namedValues(rows, all) }); } catch { result = { valid: false }; }
    if (tokens.current[i] !== token || session.current !== mine) return false;
    setChecks((c) => ({ ...c, [i]: result.valid ? { state: "valid" } : { state: "invalid", message: result.message ?? "Not available" } }));
    return result.valid;
  };

  const change = (i: number, row: InputRow, value: Value) => {
    const next = values.map((v, j) => (j === i ? value : v));
    setValues(next);
    setTouched((t) => ({ ...t, [i]: true }));
    if (!row.validate) return;
    clearTimeout(timers.current[i]);
    tokens.current[i] = (tokens.current[i] ?? 0) + 1;
    setChecks((c) => Object.fromEntries(Object.entries(c).filter(([k]) => Number(k) !== i)));
    if (validate(row, value) || value === "" || value === null) return;
    timers.current[i] = setTimeout(() => void check(i, value, next), DEBOUNCE);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setTouched(Object.fromEntries(rows.map((_, i) => [i, true])));
    if (rows.some((r, i) => visible[i] && validate(r, values[i]))) return;

    const mine = session.current;
    const open = rows.flatMap((r, i) => (r.validate && visible[i] && values[i] !== "" && values[i] !== null && checks[i]?.state !== "valid" ? [i] : []));
    if (open.length) {
      setSubmitting(true);
      open.forEach((i) => clearTimeout(timers.current[i]));
      const ok = await Promise.all(open.map((i) => check(i, values[i], values)));
      if (session.current !== mine) return;
      setSubmitting(false);
      if (!ok.every(Boolean)) return;
    }
    finish(rows.map((r, i) => submitValue(r, values[i], visible[i]!)));
  };

  const first = rows.findIndex((r, i) => visible[i] && !r.disabled);

  return (
    <Dialog isOpen={isOpen} onClose={canCancel ? () => finish() : undefined} size={form.options?.size ?? "sm"}>
      <form onSubmit={(e) => void submit(e)} noValidate className="flex min-h-0 flex-col">
        <Modal.Header><Modal.Heading><Markdown>{form.heading}</Markdown></Modal.Heading></Modal.Header>
        <Modal.Body className="flex flex-col gap-4 p-1">
          {rows.map((row, i) => visible[i] && (
            <Field
              key={`${opened}-${i}`} row={row} value={values[i]} autoFocus={i === first} checking={checks[i]?.state === "pending"}
              error={(touched[i] ? validate(row, values[i]) : undefined) ?? (checks[i]?.state === "invalid" ? checks[i].message : undefined)}
              onChange={(v) => change(i, row, v)}
            />
          ))}
        </Modal.Body>
        <Modal.Footer>
          {canCancel && <Button variant="tertiary" onPress={() => finish()}>{locale.cancel}</Button>}
          <Button type="submit" isPending={submitting}>{locale.confirm}</Button>
        </Modal.Footer>
      </form>
    </Dialog>
  );
}
