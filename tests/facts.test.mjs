import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBOS } from '../js/combos.js';
import { BEES, cell, templateHive } from '../js/bees.js';
import { TOKENS, TI, TOKEN_NAMES, perSecond, tokenRule, grantRule, gatherRule } from '../js/tokens.js';
import { parseEffect } from '../js/effects.js';
import { evaluate, makeContext } from '../js/score.js';
import { GEAR, gearFor } from '../js/gear.js';
import { SCORED } from '../js/effects.js';
import { explain, rankStats, bestStat } from '../js/explain.js';
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d * Math.abs(b), `${a} is not ${b}`);
const ctx = makeContext({ combos: false }), H = (h, c = ctx) => evaluate(h, c);
const swap = (h, from, to) => h.map(c => c.b === from ? { ...c, ...to } : c);

test('token times match the averages on the wiki', () => {
  for (const [name, s] of Object.entries({ 'Blue Bomb': 20, 'Blue Boost': 13.5, Focus: 13.5, 'Token Link': 15, 'Honey Gift': 300, 'Pollen Mark': 35, Rage: 53, 'Baby Love': 100, Melody: 75, Inspire: 555, 'Inflate Balloons': 52,
    'Surprise Party': 465, 'Fuzz Bombs': 40, 'Pollen Haze': 150, 'Target Practice': 42, Inferno: 55, 'Flame Fuel': 75, 'Summon Frog': 80, Triangulate: 40, 'Mark Surge': 42, 'Bear Morph': 60, 'Blue Pulse': 30, 'Blue Bomb Sync': 60,
    Glob: 12, 'Gumdrop Barrage': 21, Beamstorm: 40, 'Puppy Love': 120, Fetch: 145, Scratch: 30, 'Tabby Love': 360, 'Rain Cloud': 65, Tornado: 100, Glitch: 80, 'Map Corruption': 465, 'Mind Hack': 94, Impale: 30 })) near(1 / perSecond(TI[name]), s);
  for (const b of BEES) for (const t of b.tokens) assert.ok(TOKENS[t.replace('★ ', '')], `${b.name}: ${t}`);
});
test('Shimmering Honey: +60% at level 15, doubled when gifted, only for what Diamond Bees convert', () => {
  near(H(Array.from({ length: 50 }, () => cell('diamond', 15, false))).shimmer, 0.6); near(H(Array.from({ length: 50 }, () => cell('diamond', 15, true))).shimmer, 1.2);
  assert.equal(H(templateHive('r')).shimmer, 0); const s = H(templateHive('b')).shimmer; assert.ok(s > 0.2 && s < 1.2);
});
test('unique instant conversion: each source works on what the others left', () => {
  const u = extra => evaluate(templateHive('b'), { ...ctx, extra }).add['unique instant conversion'];
  near(u(['+50% Unique Instant Conversion', '+50% Unique Instant Conversion']), 0.75);
});
test('instant conversion misses the bonuses you get at the hive', () => {
  const gain = bless => { const c = makeContext({ combos: false, bless }), b = templateHive('b'); return evaluate(b, { ...c, extra: ['+20% Instant Conversion'] }).honey / evaluate(b, c).honey; };
  assert.ok(gain(100) < gain(0));
});
test('buffs never pass their maximum, and time and shares stay sane', () => {
  for (const col of 'brw') for (const style of ['macro', 'active']) for (const b of [...BEES.map(b => Array.from({ length: 50 }, () => cell(b.id, 25))), templateHive(col)]) {
    const r = H(b, makeContext({ col, style, combos: false, bless: 100 }));
    for (const [k, m] of Object.entries({ 'blue boost': 10, 'red boost': 10, 'white boost': 10, focus: 10, haste: 10, melody: 1, 'baby love': 1, rage: 4, 'bomb combo': 10, 'bear morph': 1, inspire: 50, 'pollen mark': 3, 'honey mark': 3 })) assert.ok(r.buffs[k] >= 0 && r.buffs[k] <= m + 1e-9, k);
    near(r.field + r.hive + r.walk, 1); assert.ok(r.ic >= 0 && r.ic <= 1); assert.ok(Number.isFinite(r.honey) && r.honey > 0);
    for (const v of Object.values(r.parts)) assert.ok(Number.isFinite(v) && v > 0);
  }
});
test('passives and abilities the wiki describes change the result the right way', () => {
  const b = templateHive('b'), base = H(b);
  assert.ok(H(swap(b, 'diamond', { b: 'frosty' })).honey < base.honey); // convert, Shimmering Honey
  assert.ok(H(swap(b, 'tadpole', { g: false })).buffs['baby love'] < 0.1 && base.buffs['baby love'] > 0.4); // Baby Love needs gifted Tadpole Bees
  assert.ok(H(swap(b, 'buoyant', { b: 'bumble' })).balloon === 0 && base.balloon > 0.3); // balloons
  assert.ok(H(swap(b, 'music', { b: 'looker' })).buffs['blue boost'] <= base.buffs['blue boost']); // Token Link collects
  const kinds = swap(b, 'bubble', { b: 'stubborn' }); assert.ok(H(kinds).parts.bubble < base.parts.bubble); // +15% bubble pollen per gifted blue kind
  const r = templateHive('r'), rc = makeContext({ col: 'r', combos: false });
  assert.ok(H(r.map(c => ({ ...c, m: 'atk' })), rc).parts.target > H(r, rc).parts.target); // shots follow attack
});
test('combo texts are read as rules', () => {
  const n = i => TOKEN_NAMES[i], r = tokenRule('Honey Gift has a 75% chance to lob Honey Gift');
  assert.deepEqual([r.from.map(n), r.to.map(n), r.times, r.lob], [['Honey Gift', 'Honey Gift+'], ['Honey Gift'], 0.75, true]);
  assert.equal(tokenRule('Token Link lobs Buzz Bomb+ twice').times, 2); assert.equal(tokenRule('Tabby Love lobs 2 Inspires').times, 2);
  assert.equal(tokenRule('Frogs lob Blue Bomb+ when they despawn'), null); assert.equal(gatherRule('Ninja Bees have a 50% chance to lob Blue Bomb when gathering').times, 0.5);
  const g = grantRule('Blue Boost grants +5% Unique Instant Conversion per Stack'); assert.ok(g.stack); assert.equal(parseEffect(g.text).v, 0.05);
  const own = makeContext(); for (const c of COMBOS) assert.ok(Number.isFinite(own.weight(c.id)), c.id);
  const b = templateHive('b'); assert.ok(evaluate(b, own, [{ id: 'evapor-hate' }]).ic > evaluate(b, own, []).ic + 0.2); // 10 Blue Boost stacks x 5%
});
test('gear: every stat is read and counted, and better gear gives better numbers', () => {
  for (const g of Object.keys(GEAR)) for (const col of 'brw') for (const [name, ...effects] of gearFor(g, col).items) for (const t of effects) { const p = parseEffect(t); assert.ok(p && (SCORED.has(p.stat) || / (field|patch|forest) pollen$/.test(p.stat)), `${name}: ${t}`); }
  for (const col of 'brw') { const at = Object.keys(GEAR).map(gear => evaluate(templateHive(col), makeContext({ col, gear, combos: false }))); for (let i = 1; i < at.length; i++) { assert.ok(at[i].pollen > at[i - 1].pollen); assert.ok(at[i].convert > at[i - 1].convert); } }
});
test('instant conversion costs a blue macro honey, and helps a red hive', () => {
  const gain = (col, gear) => { const c = makeContext({ col, gear, combos: false }), h = templateHive(col); return evaluate(h, { ...c, extra: ['+20% Instant Conversion'] }).honey / evaluate(h, c).honey - 1; };
  for (const gear of ['mid', 'late', 'end']) { assert.ok(gain('b', gear) < 0, gear); assert.ok(gain('r', gear) > 0, gear); }
});
test('instant conversion also costs Balloon Blessing', () => {
  const c = makeContext({ combos: false, bless: 60 }), h = templateHive('b');
  assert.ok(evaluate(h, { ...c, extra: ['+40% Instant Conversion'] }).bless < evaluate(h, c).bless - 3);
});
test('blue hives are never told to look for instant conversion', () => {
  for (const gear of Object.keys(GEAR)) for (const style of ['macro', 'active']) for (const h of [templateHive('b'), templateHive('r'), Array.from({ length: 50 }, () => cell('demon'))]) {
    const c = makeContext({ gear, style }); assert.notEqual(bestStat(h, c).name, 'Instant conversion'); assert.ok(!explain(h, c).some(x => x.title === 'What holds it back' && /instant conversion would/.test(x.text)));
  }
});
test('honey at hive multipliers and nectars count', () => {
  const c = makeContext({ combos: false }), h = templateHive('b'), at = t => evaluate(h, { ...c, extra: [t] }).honey / evaluate(h, c).honey;
  assert.ok(at('x1.5 Honey At Hive') > 1.2); assert.ok(at('+15% Honey At Hive') > 1.03); assert.ok(at('x1.5 Blue Convert Rate') > 1.01);
});
test('marks surge at most 5 times each, so more Vector Bees stop helping', () => {
  const c = makeContext({ col: 'w', combos: false }), part = n => evaluate(Array.from({ length: 50 }, (_, i) => cell(i < n ? 'vector' : 'stubborn')), c).parts.mark;
  assert.ok(part(40) / part(20) < 2.5, String(part(40) / part(20)));
});
