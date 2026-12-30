export const PAGE_ITEMS = 6;
export const SIZE = 380;
const C = SIZE / 2;
export const OUTER = C - 2;
export const INNER = 58;

/** Items shown on a page. When there are more, the last place on each page but the last leads onwards. */
export function pageItems<T>(items: T[], page: number): { items: { item: T; index: number }[]; more: boolean } {
  if (items.length <= PAGE_ITEMS) return { items: items.map((item, index) => ({ item, index })), more: false };
  const per = PAGE_ITEMS - 1;
  const start = per * (page - 1);
  const more = start + PAGE_ITEMS < items.length;
  return { items: items.slice(start, start + (more ? per : PAGE_ITEMS)).map((item, i) => ({ item, index: start + i })), more };
}

/** The page that holds an item. */
export function pageOf(length: number, index: number): number {
  if (index < 0 || length <= PAGE_ITEMS) return 1;
  const last = Math.ceil((length - 1) / (PAGE_ITEMS - 1));
  return Math.min(Math.floor(index / (PAGE_ITEMS - 1)) + 1, last);
}

const at = (r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)] as const; };

/** A ring segment. The first is centred at the top, and the gap has the same width all along. */
export function segment(i: number, count: number) {
  const slots = Math.max(count, 3);
  const angle = 360 / slots;
  const mid = i * angle;
  const gap = (r: number) => ((3 / r) * 180) / Math.PI;
  const p = (r: number, side: 1 | -1) => at(r, mid + side * (angle / 2 - gap(r))).map((n) => n.toFixed(2)).join(" ");
  const large = angle > 180 ? 1 : 0;
  const d = `M${p(OUTER, -1)}A${OUTER} ${OUTER} 0 ${large} 1 ${p(OUTER, 1)}L${p(INNER, 1)}A${INNER} ${INNER} 0 ${large} 0 ${p(INNER, -1)}Z`;
  const [x, y] = at((OUTER + INNER) / 2, mid);
  return { d, x, y };
}
