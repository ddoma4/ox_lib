/** UTF-8 bytes of a string, without TextEncoder (not available in every JS runtime). */
function utf8Bytes(str: string): number[] {
  const out: number[] = [];
  for (const ch of str) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/** Signed 32-bit Jenkins hash, the same as `joaat` in Lua. */
export function joaat(str: string): number {
  let h = 0;
  for (const b of utf8Bytes(str.toLowerCase())) {
    h = (h + b) | 0;
    h = (h + (h << 10)) | 0;
    h ^= h >>> 6;
  }
  h = (h + (h << 3)) | 0;
  h ^= h >>> 11;
  return (h + (h << 15)) | 0;
}

/** Builds made with --obfuscate rename messages and callbacks; see interface/client/bridge.lua. */
export const alias = (name: string, seed: string = __OX_SEED__) => (seed ? `n${(joaat(seed + name) >>> 0).toString(16)}` : name);
