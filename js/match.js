import { COMBOS } from './combos.js';
import { SIZE, placeAt } from './grid.js';

export const COMBO = Object.fromEntries(COMBOS.map(c => [c.id, c]));
export const PLACES = new Map(COMBOS.map(c => [c.id, Array.from({ length: SIZE }, (_, i) => placeAt(c, i))]));
const byFirst = {};
for (const c of COMBOS) (byFirst[c.slots[0][2]] ??= []).push(c);

export const fits = (cell, need) => !!cell && cell.b === need[2] && (!need[3] || cell.g) && (!need[4] || cell.m === need[4]);

export function findCombos(cells) {
  const out = [];
  for (let i = 0; i < SIZE; i++) {
    const list = cells[i] && byFirst[cells[i].b];
    if (!list) continue;
    next: for (const c of list) {
      const slots = PLACES.get(c.id)[i];
      if (!slots) continue;
      for (let k = 0; k < slots.length; k++) if (!fits(cells[slots[k]], c.slots[k])) continue next;
      out.push({ id: c.id, slots });
    }
  }
  return out;
}

/** A bee counts for one combo and a combo counts once. The most valuable combos are taken first. */
export function pickActive(matches, weight = () => 0) {
  const used = new Set(), ids = new Set(), active = [], blocked = [];
  for (const m of [...matches].sort((a, b) => weight(b.id) - weight(a.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.slots[0] - b.slots[0]))) {
    if (ids.has(m.id)) continue;
    if (m.slots.some(s => used.has(s))) { blocked.push(m); continue; }
    ids.add(m.id); m.slots.forEach(s => used.add(s)); active.push(m);
  }
  return { active, blocked: blocked.filter((m, i) => !ids.has(m.id) && blocked.findIndex(o => o.id === m.id) === i) };
}

/** Combos that need exactly one slot changed, best first. Locked slots and slots used by active combos are left alone. */
export function nearMisses(cells, active = [], weight = () => 0, max = 12) {
  const used = new Set(active.flatMap(m => m.slots)), have = new Set(active.map(m => m.id)), out = [];
  for (const c of COMBOS) {
    if (have.has(c.id)) continue;
    for (const slots of PLACES.get(c.id)) {
      if (!slots) continue;
      let miss = -1, bad = 0;
      for (let k = 0; k < slots.length && bad < 2; k++) {
        if (used.has(slots[k])) bad = 2;
        else if (!fits(cells[slots[k]], c.slots[k])) { bad++; miss = k; }
      }
      if (bad === 1 && !cells[slots[miss]]?.k) { out.push({ id: c.id, slots, slot: slots[miss], need: c.slots[miss] }); break; }
    }
  }
  return out.sort((a, b) => weight(b.id) - weight(a.id)).slice(0, max);
}
