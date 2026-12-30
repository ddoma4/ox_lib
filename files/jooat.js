// Replaces GetHashKey("literal") with its value at build time.
// Adapted from https://github.com/overextended/ox/blob/main/scripts/joaat.ts
import { joaat } from "./lua2js/lexer.ts";

const RE = /\bGetHashKey\(\s*(["'`])((?:(?!\1)[^\\]|\\.)*)\1\s*\)/g;

export function inlineHashes(code) {
  return code.replace(RE, (all, quote, value) => (quote === "`" && value.includes("${") ? all : String(joaat(value))));
}
