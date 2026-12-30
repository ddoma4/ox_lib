import {
  Autocomplete, Button, Calendar, Checkbox, ColorArea, ColorField, ColorPicker, ColorSlider, ColorSwatch, DateField, DatePicker, DateRangePicker,
  Description, EmptyState, FieldError, I18nProvider, InputGroup, Label, ListBox, NumberField, parseColor, RangeCalendar, SearchField, Select, Slider,
  Spinner, TextArea, TextField, TimeField, useFilter, type Color,
} from "@heroui/react";
import { CalendarDate, Time } from "@internationalized/date";
import { useState, type ReactNode } from "react";
import { LibIcon } from "../../components/LibIcon";
import type { InputRow } from "../../nui/schema";
import { DATE_FORMAT, parseDate, type Value } from "./form";

export interface FieldProps {
  row: InputRow;
  value: Value;
  error?: string | undefined;
  checking?: boolean | undefined;
  autoFocus?: boolean;
  onChange: (value: Value) => void;
}

const RowIcon = ({ row }: { row: InputRow }) => (row.icon ? <LibIcon icon={row.icon} color={row.iconColor} className="text-muted" /> : null);

function Texts({ row, error }: { row: InputRow; error?: string | undefined }) {
  return (
    <>
      {row.description && !error && <Description>{row.description}</Description>}
      <FieldError>{error}</FieldError>
    </>
  );
}

/** Shared by the fields that all take the same label, state and width. */
const base = ({ row, error }: FieldProps) => ({
  isRequired: !!row.required, isDisabled: !!row.disabled, isInvalid: !!error, className: "w-full",
  // Errors come from form.ts, so the browser must not add its own.
  validationBehavior: "aria" as const,
});

export function Field(props: FieldProps) {
  switch (props.row.type) {
    case "input": return <TextRow {...props} />;
    case "textarea": return <TextAreaRow {...props} />;
    case "number": return <NumberRow {...props} />;
    case "checkbox": return <CheckboxRow {...props} />;
    case "select": case "multi-select": return props.row.searchable ? <SearchSelectRow {...props} /> : <SelectRow {...props} />;
    case "slider": return <SliderRow {...props} />;
    case "color": return <ColorRow {...props} />;
    case "date": return <DateRow {...props} />;
    case "date-range": return <DateRangeRow {...props} />;
    case "time": return <TimeRow {...props} />;
  }
}

function TextRow(props: FieldProps) {
  const { row, value, error, checking, autoFocus, onChange } = props;
  const [shown, setShown] = useState(false);
  return (
    <TextField {...base(props)} value={String(value ?? "")} onChange={onChange} autoFocus={!!autoFocus}>
      <Label>{row.label}</Label>
      <InputGroup fullWidth>
        {row.icon && <InputGroup.Prefix><RowIcon row={row} /></InputGroup.Prefix>}
        <InputGroup.Input type={row.password && !shown ? "password" : "text"} placeholder={row.placeholder} autoComplete="off" spellCheck={false} />
        {(checking || row.password) && (
          <InputGroup.Suffix className={row.password ? "pe-0" : ""}>
            {checking && <Spinner size="sm" aria-label="Checking" />}
            {row.password && (
              <Button isIconOnly size="sm" variant="ghost" aria-label={shown ? "Hide password" : "Show password"} onPress={() => setShown(!shown)}>
                <LibIcon icon={shown ? "eye-slash" : "eye"} />
              </Button>
            )}
          </InputGroup.Suffix>
        )}
      </InputGroup>
      <Texts row={row} error={error} />
    </TextField>
  );
}

function TextAreaRow(props: FieldProps) {
  const { row, value, error, autoFocus, onChange } = props;
  const text = String(value ?? "");
  const min = Number(row.min ?? 2);
  const rows = row.autosize ? Math.min(Math.max(text.split("\n").length, min), Number(row.max ?? 12)) : min;
  return (
    <TextField {...base(props)} value={text} onChange={onChange} autoFocus={!!autoFocus}>
      <Label>{row.label}</Label>
      <TextArea fullWidth rows={rows} placeholder={row.placeholder} className={row.autosize ? "resize-none" : "resize-y"} />
      <Texts row={row} error={error} />
    </TextField>
  );
}

function NumberRow(props: FieldProps) {
  const { row, value, error, autoFocus, onChange } = props;
  const limit = (v: InputRow["min"], key: "minValue" | "maxValue") => (v === undefined ? {} : { [key]: Number(v) });
  return (
    <NumberField
      {...base(props)} value={typeof value === "number" ? value : NaN} onChange={(n) => onChange(Number.isNaN(n) ? null : n)} autoFocus={!!autoFocus}
      {...limit(row.min, "minValue")} {...limit(row.max, "maxValue")} {...(row.step ? { step: row.step } : {})}
      formatOptions={{ useGrouping: false, maximumFractionDigits: row.precision ?? 10 }}
    >
      <Label>{row.label}</Label>
      <NumberField.Group>
        <NumberField.DecrementButton />
        <NumberField.Input placeholder={row.placeholder} />
        <NumberField.IncrementButton />
      </NumberField.Group>
      <Texts row={row} error={error} />
    </NumberField>
  );
}

function CheckboxRow(props: FieldProps) {
  const { row, value, error, onChange } = props;
  return (
    <Checkbox {...base(props)} isSelected={value === true} onChange={onChange}>
      <Checkbox.Content>
        <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
        {row.label}{row.required && <span className="text-danger" aria-hidden> *</span>}
      </Checkbox.Content>
      <Texts row={row} error={error} />
    </Checkbox>
  );
}

const label = (o: NonNullable<InputRow["options"]>[number]) => o.label ?? String(o.value);

function useSelection({ row, value, onChange }: FieldProps) {
  const options = row.options ?? [];
  const multiple = row.type === "multi-select";
  const find = (k: unknown) => options.find((o) => String(o.value) === String(k))?.value;
  const max = row.maxSelectedValues;
  return {
    options,
    items: options.map((o) => (
      <ListBox.Item key={String(o.value)} id={String(o.value)} textValue={label(o)}>{label(o)}<ListBox.ItemIndicator /></ListBox.Item>
    )),
    // Keys are strings, but the script gets back the value it supplied.
    selection: (multiple
      ? {
          selectionMode: "multiple",
          value: Array.isArray(value) ? value.map(String) : [],
          onChange: (keys: unknown) => { const next = (keys as unknown[]).map(find); if (!max || next.length <= max) onChange(next.length ? next : null); },
        }
      : { value: value === null || value === undefined ? null : String(value), onChange: (k: unknown) => onChange(k === null ? null : find(k)) }) as object,
    multiple,
  };
}

const ClearButton = ({ onPress }: { onPress: () => void }) => (
  <Button size="sm" variant="ghost" className="self-start" onPress={onPress}><LibIcon icon="xmark" />Clear</Button>
);

function SelectRow(props: FieldProps) {
  const { row, value, error, autoFocus, onChange } = props;
  const { items, selection, multiple } = useSelection(props);
  return (
    <div className="flex flex-col gap-1">
      <Select {...base(props)} {...selection} placeholder={row.placeholder ?? "Select"} autoFocus={!!autoFocus}>
        <Label>{row.label}</Label>
        <Select.Trigger>
          <span className="flex min-w-0 items-center gap-2"><RowIcon row={row} /><Select.Value className="truncate" /></span>
          <Select.Indicator />
        </Select.Trigger>
        <Texts row={row} error={error} />
        <Select.Popover><ListBox selectionMode={multiple ? "multiple" : "single"}>{items}</ListBox></Select.Popover>
      </Select>
      {row.clearable && value !== null && <ClearButton onPress={() => onChange(null)} />}
    </div>
  );
}

function SearchSelectRow(props: FieldProps) {
  const { row, error } = props;
  const { items, selection } = useSelection(props);
  const { contains } = useFilter({ sensitivity: "base" });
  return (
    <Autocomplete {...base(props)} {...selection} placeholder={row.placeholder ?? "Select"}>
      <Label>{row.label}</Label>
      <Autocomplete.Trigger>
        <Autocomplete.Value />
        {row.clearable && <Autocomplete.ClearButton />}
        <Autocomplete.Indicator />
      </Autocomplete.Trigger>
      <Texts row={row} error={error} />
      <Autocomplete.Popover>
        <Autocomplete.Filter filter={contains}>
          <SearchField autoFocus aria-label={`Search ${row.label}`} variant="secondary">
            <SearchField.Group><SearchField.SearchIcon /><SearchField.Input placeholder="Search" /><SearchField.ClearButton /></SearchField.Group>
          </SearchField>
          <ListBox renderEmptyState={() => <EmptyState>No results</EmptyState>}>{items}</ListBox>
        </Autocomplete.Filter>
      </Autocomplete.Popover>
    </Autocomplete>
  );
}

function SliderRow({ row, value, onChange }: FieldProps) {
  return (
    <Slider className="w-full" value={Number(value)} onChange={(v) => onChange(v)} minValue={Number(row.min ?? 0)} maxValue={Number(row.max ?? 100)} step={row.step ?? 1} isDisabled={!!row.disabled}>
      <Label>{row.label}</Label>
      <Slider.Output className="tabular-nums" />
      <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
    </Slider>
  );
}

const safeColor = (v: Value): Color | null => {
  try { return typeof v === "string" && v ? parseColor(v) : null; } catch { return null; }
};

function ColorRow(props: FieldProps) {
  const { row, value, error, onChange } = props;
  const format = row.format === "hexa" || row.format === "rgba" || row.format === "hsla" || row.format === "rgb" || row.format === "hsl" ? row.format : "hex";
  const color = safeColor(value);
  const emit = (c: Color | null) => onChange(c ? c.toString(format) : null);
  const alpha = format.endsWith("a");
  return (
    <ColorField {...base(props)} value={color} onChange={emit}>
      <Label>{row.label}</Label>
      <div className="flex items-center gap-2">
        <ColorPicker value={color ?? "#000000"} onChange={emit}>
          <ColorPicker.Trigger aria-label={`Pick ${row.label}`} isDisabled={!!row.disabled}><ColorSwatch size="md" /></ColorPicker.Trigger>
          <ColorPicker.Popover>
            <ColorArea aria-label="Saturation and brightness" className="max-w-full" colorSpace="hsb" xChannel="saturation" yChannel="brightness"><ColorArea.Thumb /></ColorArea>
            <ColorSlider aria-label="Hue" channel="hue" colorSpace="hsb" className="px-1"><ColorSlider.Track><ColorSlider.Thumb /></ColorSlider.Track></ColorSlider>
            {alpha && <ColorSlider aria-label="Opacity" channel="alpha" className="px-1"><ColorSlider.Track><ColorSlider.Thumb /></ColorSlider.Track></ColorSlider>}
          </ColorPicker.Popover>
        </ColorPicker>
        <ColorField.Group fullWidth><ColorField.Input placeholder={row.placeholder ?? "#0485F7"} /></ColorField.Group>
      </div>
      <Texts row={row} error={error} />
    </ColorField>
  );
}

/** A locale whose own date order matches the requested format. */
const dateLocale = (format = DATE_FORMAT) => (/^Y/.test(format) ? "sv-SE" : /^M/.test(format) ? "en-US" : "en-GB");
const toCalendar = (ms: unknown) => {
  if (typeof ms !== "number") return null;
  const d = new Date(ms);
  return new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
};
const fromCalendar = (d: { year: number; month: number; day: number }) => new Date(d.year, d.month - 1, d.day).getTime();
const dateLimits = (row: InputRow) => {
  const min = toCalendar(parseDate(row.min, row.format));
  const max = toCalendar(parseDate(row.max, row.format));
  return { ...(min ? { minValue: min } : {}), ...(max ? { maxValue: max } : {}) };
};

function CalendarParts({ of: C, name }: { of: typeof Calendar | typeof RangeCalendar; name: string }) {
  // Both calendars have the same parts.
  const P = C as typeof Calendar;
  return (
    <P aria-label={name}>
      <P.Header>
        <P.YearPickerTrigger><P.YearPickerTriggerHeading /><P.YearPickerTriggerIndicator /></P.YearPickerTrigger>
        <P.NavButton slot="previous" /><P.NavButton slot="next" />
      </P.Header>
      <P.Grid>
        <P.GridHeader>{(day) => <P.HeaderCell>{day}</P.HeaderCell>}</P.GridHeader>
        <P.GridBody>{(date) => <P.Cell date={date} />}</P.GridBody>
      </P.Grid>
      <P.YearPickerGrid><P.YearPickerGridBody>{({ year }) => <P.YearPickerCell year={year} />}</P.YearPickerGridBody></P.YearPickerGrid>
    </P>
  );
}

const Segments = ({ slot }: { slot?: "start" | "end" }) => (
  <DateField.Input {...(slot ? { slot } : {})}>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
);

function Clearable({ row, value, onChange, children }: FieldProps & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      {children}
      {row.clearable && value !== null && <ClearButton onPress={() => onChange(null)} />}
    </div>
  );
}

function DateRow(props: FieldProps) {
  const { row, value, error, onChange } = props;
  return (
    <Clearable {...props}>
      <I18nProvider locale={dateLocale(row.format)}>
        <DatePicker {...base(props)} {...dateLimits(row)} granularity="day" value={toCalendar(value)} onChange={(d) => onChange(d ? fromCalendar(d) : null)}>
          <Label>{row.label}</Label>
          <DateField.Group fullWidth>
            {row.icon && <DateField.Prefix><RowIcon row={row} /></DateField.Prefix>}
            <Segments />
            <DateField.Suffix><DatePicker.Trigger><DatePicker.TriggerIndicator /></DatePicker.Trigger></DateField.Suffix>
          </DateField.Group>
          <Texts row={row} error={error} />
          <DatePicker.Popover><CalendarParts of={Calendar} name={row.label} /></DatePicker.Popover>
        </DatePicker>
      </I18nProvider>
    </Clearable>
  );
}

function DateRangeRow(props: FieldProps) {
  const { row, value, error, onChange } = props;
  const [start, end] = Array.isArray(value) ? value.map(toCalendar) : [];
  return (
    <Clearable {...props}>
      <I18nProvider locale={dateLocale(row.format)}>
        <DateRangePicker {...base(props)} {...dateLimits(row)} granularity="day" value={start && end ? { start, end } : null} onChange={(r) => onChange(r ? [fromCalendar(r.start), fromCalendar(r.end)] : null)}>
          <Label>{row.label}</Label>
          <DateField.Group fullWidth>
            {row.icon && <DateField.Prefix><RowIcon row={row} /></DateField.Prefix>}
            <Segments slot="start" /><DateRangePicker.RangeSeparator /><Segments slot="end" />
            <DateField.Suffix><DateRangePicker.Trigger><DateRangePicker.TriggerIndicator /></DateRangePicker.Trigger></DateField.Suffix>
          </DateField.Group>
          <Texts row={row} error={error} />
          <DateRangePicker.Popover><CalendarParts of={RangeCalendar} name={row.label} /></DateRangePicker.Popover>
        </DateRangePicker>
      </I18nProvider>
    </Clearable>
  );
}

function TimeRow(props: FieldProps) {
  const { row, value, error, onChange } = props;
  const date = typeof value === "number" ? new Date(value) : null;
  return (
    <Clearable {...props}>
      <TimeField
        {...base(props)} hourCycle={row.format === "24" ? 24 : 12} shouldForceLeadingZeros value={date ? new Time(date.getHours(), date.getMinutes()) : null}
        onChange={(t) => { if (!t) return onChange(null); const d = date ? new Date(date) : new Date(); d.setHours(t.hour, t.minute, 0, 0); onChange(d.getTime()); }}
      >
        <Label>{row.label}</Label>
        <TimeField.Group fullWidth>
          {row.icon && <TimeField.Prefix><RowIcon row={row} /></TimeField.Prefix>}
          <TimeField.Input>{(segment) => <TimeField.Segment segment={segment} />}</TimeField.Input>
        </TimeField.Group>
        <Texts row={row} error={error} />
      </TimeField>
    </Clearable>
  );
}
