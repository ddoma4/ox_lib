/** The async clipboard API is not allowed in the game's page. */
export function setClipboard(value: string) {
  const el = document.createElement("textarea");
  el.value = value;
  document.body.append(el);
  el.select();
  document.execCommand("copy");
  el.remove();
}
