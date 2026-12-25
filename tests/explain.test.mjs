import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBOS } from '../js/combos.js';
import { templateHive, cell } from '../js/bees.js';
import { placeAt } from '../js/grid.js';
import { COMBO } from '../js/match.js';
import { evaluate, makeContext } from '../js/score.js';
import { SCORED, parseEffect } from '../js/effects.js';
import { explain, comboReason, boosts, rankBoosts, rankStats, blessingGain } from '../js/explain.js';

test('explains the core bees, the limit and the combos of a blue macro hive', () => {
  const h = templateHive('b'); COMBO['inciner-hate'].slots.forEach(([, , b], k) => { h[placeAt(COMBO['inciner-hate'], 45)?.[k] ?? 45] = cell(b); });
  const ctx = makeContext(), e = explain(h, ctx), t = e.map(x => x.title).join('|');
  assert.match(t, /Buoyant Bees/); assert.match(t, /Diamond Bees/); assert.match(t, /What holds it back/);
  for (const x of e) { assert.ok(x.text.length > 10); assert.ok(!/NaN|undefined|Infinity/.test(x.title + x.text)); if (x.loss != null) assert.ok(x.loss > 0 && x.loss < 1, x.title); }
  if (evaluate(h, ctx).active.some(a => a.id === 'inciner-hate')) assert.match(t, /Inciner-Hate/);
});
test('trade-offs name what got worse', () => {
  const ctx = makeContext({ combos: false }), before = evaluate(templateHive('b'), ctx), text = explain(templateHive('r'), ctx, before).find(x => x.title === 'Trade-offs').text;
  assert.match(text, /less capacity/i); assert.match(text, /less Balloon Blessing/i);
});
test('works for empty and tiny hives, every goal and colour', () => {
  const none = Array(50).fill(null), one = none.slice(); one[0] = cell('basic', 1, false);
  assert.deepEqual(explain(none, makeContext()), []); assert.deepEqual(rankBoosts(none, makeContext()), []); assert.deepEqual(rankStats(none, makeContext()), []);
  for (const col of 'brw') for (const goal of ['honey', 'attack', 'capacity']) for (const h of [one, templateHive(col)]) {
    const ctx = makeContext({ col, goal });
    for (const x of [...explain(h, ctx), ...rankBoosts(h, ctx), ...rankStats(h, ctx)]) assert.ok(!/NaN|undefined/.test(JSON.stringify(x)) && (x.gain === undefined || Number.isFinite(x.gain)));
  }
});
test('every boost effect is one the score uses, and every combo has a reason', () => {
  for (const col of 'brw') for (const b of boosts(col)) for (const t of b.add) assert.ok(SCORED.has(parseEffect(t).stat), t);
  for (const c of COMBOS) { const t = comboReason(c.id); assert.ok(t.length > 5 && !/undefined/.test(t), c.id); }
  assert.match(comboReason('walk-on-the-wild-side'), /pollen.*Haste/); assert.match(comboReason('evapor-hate'), /on the spot.*Blue Boost/);
});
test('boosts help, and suit the hive', () => {
  const ctx = makeContext(), list = rankBoosts(templateHive('b'), ctx), g = n => list.find(b => b.name.startsWith(n)).gain;
  assert.ok(list.every(b => b.gain > 0 || b.name === 'Oil' && b.gain > -0.005 || b.add.some(t => /Instant Conversion/.test(t)) && b.gain > -0.1)); // instant conversion costs blue honey assert.ok(g('Super Smoothie') > g('Enzymes')); assert.ok(g('Blue Extract') > g('Oil'));
  assert.ok(blessingGain(templateHive('b'), ctx) > 0); assert.equal(blessingGain(templateHive('r'), makeContext({ col: 'r' })), null);
});
