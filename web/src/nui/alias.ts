/** Signed 32-bit Jenkins hash, the same as `joaat` in Lua. */
export function joaat(str: string): number {
  let h = 0;
  for (const b of new TextEncoder().encode(str.toLowerCase())) {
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
