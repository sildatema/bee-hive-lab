import test from 'node:test';
import assert from 'node:assert/strict';
import { BEE, cell, templateHive } from '../js/bees.js';
import { COMBOS } from '../js/combos.js';
import { PLACES } from '../js/match.js';
import { evaluate, makeContext } from '../js/score.js';
import { optimize } from '../js/optimize.js';
import { encode, decode } from '../js/share.js';
const quick = { steps: 1500, runs: 2 }, count = (h, f) => h.filter(c => c && f(BEE[c.b], c)).length;

test('improves on the starting hive and repeats with the same seed', () => {
  const ctx = makeContext({ col: 'b' }), start = Array.from({ length: 50 }, () => cell('basic', 12));
  const a = optimize(start, ctx, quick), b = optimize(start, ctx, quick);
  assert.ok(a[0].score > evaluate(start, ctx).goal * 1.5); assert.deepEqual(a, b);
  assert.ok(a.every((r, i) => !i || r.score <= a[i - 1].score));
});
test('never returns something worse than a full legal starting hive', () => {
  const ctx = makeContext({ col: 'r' }), start = templateHive('r');
  assert.ok(optimize(start, ctx, { steps: 200, runs: 1 })[0].score >= evaluate(start, ctx).goal);
});
test('keeps locked bees, slot levels and limits', () => {
  const start = Array(50).fill(null);
  start[7] = { ...cell('brave', 3, false), k: true }; start[8] = { ...cell('windy', 9), k: true }; start[9] = cell('cool', 21);
  const [r] = optimize(start, makeContext(), { ...quick, slots: 35, maxMythic: 5, ban: ['tadpole'] });
  assert.deepEqual(r.cells[7], start[7]); assert.deepEqual(r.cells[8], start[8]); assert.equal(r.cells[9].l, 21);
  assert.equal(r.cells.filter(Boolean).length, 35); assert.ok(r.cells.slice(35).every(c => !c));
  assert.ok(count(r.cells, b => b.rar === 'mythic') <= 5); assert.equal(count(r.cells, b => b.id === 'tadpole'), 0);
  const ev = r.cells.filter(c => c && BEE[c.b].rar === 'event').map(c => c.b); assert.equal(new Set(ev).size, ev.length);
});
test('gifted and mutation switches are respected', () => {
  const [r] = optimize(Array(50).fill(null), makeContext(), { ...quick, gifted: false });
  assert.equal(count(r.cells, (b, c) => c.g || c.m), 0);
});
test('returns instead of hanging when nothing may change', () => {
  const start = templateHive('w').map(c => c && { ...c, k: true });
  const [r] = optimize(start, makeContext({ col: 'w' }), { ...quick, slots: 49 }); assert.deepEqual(r.cells, start);
  assert.ok(optimize(Array(50).fill(null), makeContext(), { ...quick, ban: Object.keys(BEE) }).length);
  assert.ok(optimize(templateHive('r'), makeContext(), { ...quick, maxMythic: 0 })[0].cells.every(c => !c || BEE[c.b].rar !== 'mythic'));
});
test('share codes survive a round trip; bad ones are refused', () => {
  const h = templateHive('w'); h[3] = cell('rage', 25, false, 'rate'); h[4] = cell('windy', 1, true, 'crit');
  assert.deepEqual(decode(encode(h)), h);
  for (const bad of ['', '1', 'zzz', encode(h).slice(0, -4), '2' + encode(h).slice(1), encode(h) + '%', null, undefined, '1' + '_'.repeat(134)]) assert.equal(decode(bad), null);
});
for (const [gear, least] of [['mid', { buoyant: 9, diamond: 5, tadpole: 3 }], ['late', { buoyant: 7, diamond: 2, tadpole: 4 }]])
  test(`a blue macro hive in ${gear} gear is built on Buoyant, Diamond and Tadpole, and loses honey from instant conversion`, () => {
    const ctx = makeContext({ combos: false, gear }), [r] = optimize(Array(50).fill(null), ctx, { steps: 16000, runs: 1 });
    for (const id in least) { const n = count(r.cells, b => b.id === id); assert.ok(n >= least[id], `${n} ${id}`); }
    assert.ok(count(r.cells, b => b.id === 'vector') < 10);
    assert.ok(evaluate(r.cells, { ...ctx, extra: ['+20% Instant Conversion'] }).honey < evaluate(r.cells, ctx).honey);
  });
test('with combos, a late blue macro still loses honey from instant conversion', () => {
  const ctx = makeContext(), [r] = optimize(Array(50).fill(null), ctx, { steps: 12000, runs: 1, comboBonus: 0.03 });
  assert.ok(evaluate(r.cells, { ...ctx, extra: ['+20% Instant Conversion'] }).honey < evaluate(r.cells, ctx).honey);
});
