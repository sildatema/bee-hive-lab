import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBOS } from '../js/combos.js';
import { BEES, BEE, MUT_IDS, cell, templateHive } from '../js/bees.js';
import { slotXY, slotAt, placeAt } from '../js/grid.js';
import { COMBO, PLACES, findCombos, pickActive, nearMisses } from '../js/match.js';
import { parseEffect, estimate, SCORED } from '../js/effects.js';
import { evaluate, makeContext } from '../js/score.js';

const empty = () => Array(50).fill(null);
const put = (cells, id, at, tweak = {}) => {
  const c = COMBO[id], slots = placeAt(c, at);
  assert.ok(slots, `${id} fits at ${at}`);
  c.slots.forEach(([, , b, g, m], k) => { cells[slots[k]] = { ...cell(b, 10, !!g, m), ...tweak }; });
  return slots;
};

test('data: 204 combos, 46 bees, everything known and placeable', () => {
  assert.equal(COMBOS.length, 204); assert.equal(BEES.length, 46);
  for (const c of COMBOS) {
    assert.ok(PLACES.get(c.id).some(Boolean), c.id);
    for (const s of c.slots) { assert.ok(BEE[s[2]], s[2]); assert.ok(MUT_IDS.includes(s[4])); }
  }
});
test('grid: columns 2 and 4 sit half a slot higher, as in the game', () => {
  assert.equal(slotXY(0).y - slotXY(1).y, 1); assert.equal(slotXY(2).y, slotXY(0).y); assert.equal(slotXY(3).y, slotXY(1).y);
  assert.equal(slotXY(0).y - slotXY(5).y, 2);
  for (let i = 0; i < 50; i++) { const { x, y } = slotXY(i); assert.equal(slotAt(x, y), i); }
  assert.equal(slotAt(0, 0), -1); assert.equal(slotAt(5, 1), -1);
});
test('every combo is found again wherever it is placed', () => {
  for (const c of COMBOS) for (let i = 0; i < 50; i++) if (PLACES.get(c.id)[i]) {
    const h = empty(); put(h, c.id, i);
    assert.ok(findCombos(h).some(m => m.id === c.id), `${c.id} at ${i}`);
  }
});
test('order, gifted and mutation all matter', () => {
  const h = empty(), s = put(h, 'battle-momentum', 20);
  [h[s[0]], h[s[2]]] = [h[s[2]], h[s[0]]];
  assert.ok(!findCombos(h).some(m => m.id === 'battle-momentum'));
  for (const tweak of [{ g: false }, { m: '' }]) { const r = empty(); put(r, 'rock-star', 20, tweak); assert.ok(!findCombos(r).some(m => m.id === 'rock-star')); }
});
test('one bee counts for one combo, and a combo counts once', () => {
  const { active, blocked } = pickActive([{ id: 'a', slots: [1, 2] }, { id: 'b', slots: [2, 3] }, { id: 'a', slots: [8, 9] }], id => id === 'b' ? 5 : 1);
  assert.deepEqual(active.map(m => [m.id, m.slots]), [['b', [2, 3]], ['a', [8, 9]]]); assert.deepEqual(blocked, []);
});
test('near misses name the slot and bee to change, and respect locks', () => {
  const h = empty(), s = put(h, 'battle-momentum', 20); h[s[1]] = cell('basic');
  const n = nearMisses(h, [], () => 0, 999).find(m => m.id === 'battle-momentum');
  assert.equal(n.slot, s[1]); assert.equal(n.need[2], 'ninja');
  h[s[1]].k = true;
  assert.ok(!nearMisses(h, [], () => 0, 999).some(m => m.id === 'battle-momentum' && m.slot === s[1]));
});
test('effects: plain stats parse, triggers do not', () => {
  assert.deepEqual(parseEffect('+20% Rare Bee Pollen'), { op: 'add', v: 0.2, pct: true, stat: 'rare bee pollen' });
  assert.deepEqual(parseEffect('x0.75 Pollen'), { op: 'mul', v: 0.75, pct: false, stat: 'pollen' });
  assert.equal(parseEffect('-30% Blue Pollen').v, -0.3);
  assert.equal(parseEffect('+20% chance for Blue Bomb to lob Blue Bomb'), null);
  assert.equal(parseEffect('Fetch lobs Buzz Bomb'), null);
  assert.ok(estimate('Fetch lobs Buzz Bomb').lob);
  for (const t of COMBOS.flatMap(c => c.effects)) assert.ok(Number.isFinite(estimate(t).pct), t);
  for (const b of BEES) assert.ok(parseEffect(b.gift), b.gift);
});
test('empty hive scores zero without NaN', () => {
  const r = evaluate(empty(), makeContext());
  assert.equal(r.honey, 0); assert.equal(r.attack, 0); assert.equal(r.capacity, 1);
});
test('levels, gifted bees and combos raise the score; reference is 100', () => {
  const ctx = makeContext({ col: 'b' }), H = (l, g) => evaluate(Array.from({ length: 50 }, () => cell('basic', l, g)), { ...ctx, combos: false }).honey;
  assert.ok(Math.abs(H(10, false) - 100) < 1e-9); assert.ok(H(15, false) > 100); assert.ok(H(10, true) > 120);
  const on = evaluate(Array.from({ length: 50 }, () => cell('basic', 10, false)), ctx);
  assert.deepEqual(on.active.map(a => a.id), ['basic-squad']); assert.ok(on.honey > 100);
});
test('a gifted hive bonus counts once per bee type', () => {
  const h = empty(); h[0] = cell('buoyant'); h[1] = cell('buoyant'); h[2] = cell('bumble');
  assert.ok(Math.abs(evaluate(h, makeContext({ combos: false, gear: 'none' })).capacity - 1.32) < 1e-9);
});
test('community hives win in their own colour', () => {
  for (const col of 'rbw') { const ctx = makeContext({ col, combos: false, style: 'active' }); const s = c => evaluate(templateHive(c), ctx).honey;
    for (const other of 'rbw') if (other !== col && !(col === 'w' && other === 'r')) assert.ok(s(col) > s(other), `${col} field: ${s(col)} vs ${other} ${s(other)}`); }
});
test('converting counts towards honey', () => {
  const ctx = makeContext({ col: 'b', combos: false, gear: 'mid' }), h = templateHive('b'), base = evaluate(h, ctx);
  assert.ok(evaluate(h.map(c => ({ ...c, m: 'conv' })), ctx).honey > base.honey * 1.05);
  assert.ok(evaluate(h.map(c => c.b === 'diamond' ? cell('frosty') : c), ctx).honey < base.honey * 0.9);
  assert.ok(Math.abs(base.field + base.hive + base.walk - 1) < 1e-9);
});
test('a macro gets less from lobs and aimed abilities than an active player', () => {
  const H = (col, o) => evaluate(templateHive(col), makeContext({ col, combos: false, ...o })).pollen;
  assert.ok(H('r', { style: 'macro' }) < H('r', { style: 'active' }));
  assert.ok(makeContext({ lob: 0.1 }).weight('jugglers') < makeContext({ lob: 0.9 }).weight('jugglers'));
});
test('every bee has a picture', async () => {
  const fs = await import('node:fs');
  for (const b of BEES) assert.ok(fs.existsSync(new URL(`../img/bees/${b.id}.webp`, import.meta.url)), b.id);
});
test('Balloon Blessing follows the setting, the Buoyant count and the field', () => {
  const at = (bless, col = 'b', hive = 'b') => evaluate(templateHive(hive), makeContext({ col, bless, combos: false }));
  assert.equal(at(80).bless, 80); assert.equal(at(100, 'b', 'r').bless, 0); assert.ok(at(80, 'r').bless < 40); // far less pollen reaches the balloons of a blue hive in a red field
  assert.ok(at(80).honey > at(20).honey * 1.2);
});
