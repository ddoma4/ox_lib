const NAMED: Record<string, string> = {
  Backspace: "BACK", Tab: "TAB", Enter: "RETURN", CapsLock: "CAPITAL", Space: "SPACE", PageUp: "PAGEUP", PageDown: "PAGEDOWN", End: "END", Home: "HOME",
  ArrowLeft: "LEFT", ArrowUp: "UP", ArrowRight: "RIGHT", ArrowDown: "DOWN", Insert: "INSERT", Delete: "DELETE",
};

/** The key's name in resource/src/keybinds/client.lua, or undefined when it cannot be bound. */
export function keyName(code: string): string | undefined {
  const m = /^(?:Key([A-Z])|Digit(\d)|(F(?:[1-9]|1[0-2]))|Numpad(\d))$/.exec(code);
  if (m) return m[1] ?? m[2] ?? m[3] ?? `NUMPAD${m[4]}`;
  if (/^(Shift|Control|Alt)/.test(code)) return code.startsWith("Shift") ? "SHIFT" : code.startsWith("Control") ? "CONTROL" : "MENU";
  return NAMED[code];
}
