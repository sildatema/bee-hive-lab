// Slot 0 is the bottom-left of the hive: 5 columns, 10 rows going up.
// In the game, columns 2 and 4 sit half a slot higher than 1, 3 and 5.
export const COLS = 5, ROWS = 10, SIZE = 50;
export const slotXY = i => { const x = i % COLS; return { x, y: 2 * (ROWS - 1 - Math.floor(i / COLS)) + (x % 2 ? 0 : 1) }; };
export function slotAt(x, y) {
  if (x < 0 || x >= COLS || y < 0 || y >= 2 * ROWS || (y % 2 === 0) !== (x % 2 === 1)) return -1;
  return (ROWS - 1 - (y >> 1)) * COLS + x;
}
/** Slots a combo covers when its first bee sits in slot i, in the combo's slot order; null when it does not fit. */
export function placeAt(combo, i) {
  const o = slotXY(i), [ax, ay] = combo.slots[0], out = [];
  for (const [x, y] of combo.slots) {
    const s = slotAt(o.x + x - ax, o.y + y - ay);
    if (s < 0) return null;
    out.push(s);
  }
  return out;
}
