import { BEES, MUT_IDS } from './bees.js';
import { SIZE } from './grid.js';
// "1" + base64url of 16 bits per slot (0 = empty):
// bee 6 bits | level 5 bits | gifted 1 bit | mutation 4 bits
const VERSION = '1';
const index = Object.fromEntries(BEES.map((b, i) => [b.id, i + 1]));
export function encode(cells) {
  const bytes = [];
  for (const c of cells) {
    const v = c ? (index[c.b] << 10) | (c.l << 5) | ((c.g ? 1 : 0) << 4) | MUT_IDS.indexOf(c.m) : 0;
    bytes.push(v >> 8, v & 255);
  }
  return VERSION + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decode(code) {
  try {
    if (typeof code !== 'string' || code[0] !== VERSION || !/^[\w-]+$/.test(code)) return null;
    const s = atob(code.slice(1).replace(/-/g, '+').replace(/_/g, '/'));
    if (s.length !== SIZE * 2) return null;
    const cells = [];
    for (let i = 0; i < SIZE; i++) {
      const v = (s.charCodeAt(2 * i) << 8) | s.charCodeAt(2 * i + 1);
      if (!v) { cells.push(null); continue; }
      const bee = BEES[(v >> 10) - 1], l = (v >> 5) & 31, m = MUT_IDS[v & 15];
      if (!bee || l < 1 || l > 25 || m === undefined) return null;
      cells.push({ b: bee.id, l, g: !!(v & 16), m, k: false });
    }
    return cells;
  } catch { return null; }
}
