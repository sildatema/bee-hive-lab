import test from 'node:test';
import assert from 'node:assert/strict';
import { BEE, cell, templateHive } from '../js/bees.js';
import { BEEQUIPS } from '../js/beequips.js';
import { ITEMS, AMULETS, BADGES, NECTAR, EXTRA, GEAR, CASE, FIELDS, gearFor, typical, averageBeequip, cleanOwn, fill } from '../js/gear.js';
import { gearView, changeGear, addGear, removeGear, without } from '../js/mygear.js';
import { parseEffect, SCORED } from '../js/effects.js';
import { makeContext, evaluate } from '../js/score.js';

const honey = (own, o = {}, h = templateHive(o.col ?? 'b')) => { const c = makeContext({ combos: false, ...o, own }); return evaluate(h, c).honey * c.unit; };
const known = t => { const p = parseEffect(t); return p && (SCORED.has(p.stat) || / (field|patch|forest) (pollen|capacity)$/.test(p.stat) || p.stat === 'red bee attack'); };

test('every stat you can fill in is one the score counts', () => {
  const all = [...Object.values(AMULETS).flatMap(a => a[1]), ...Object.values(NECTAR).flat(), ...EXTRA, ...Object.values(BADGES).map(([t, v]) => [t, v[0], v[4]]), ...Object.values(BEEQUIPS).flatMap(b => b.hive)];
  for (const [t, lo, hi] of all) for (const v of [lo, hi]) assert.ok(known(fill(t, v)), fill(t, v));
  for (const [, items] of Object.values(ITEMS)) for (const e of Object.values(items).flat()) assert.ok(known(e), e);
});
test('beequip data: 41 beequips, sound ranges, and a bee that can wear each', () => {
  assert.equal(Object.keys(BEEQUIPS).length, 41);
  for (const [n, b] of Object.entries(BEEQUIPS)) {
    for (const [t, lo, hi, ...avg] of [...b.hive, ...b.bee]) { assert.ok(lo <= hi, `${n} ${t}`); for (const a of avg) assert.ok(Number.isFinite(a) && a <= hi + 1e-9, `${n} ${t} ${a}`); }
    const w = gearFor('none', 'b', { beequips: [averageBeequip(n)] }).beequips[0]; assert.ok(w.few > 0, n);
  }
});
test('typical beequips respect the case size, wear limits and a level 15 hive', () => {
  for (const g of ['mid', 'late', 'end']) for (const col of 'brw') {
    const list = typical(g, col).beequips, n = {}; assert.ok(list.length <= CASE, `${g} ${col}`);
    for (const e of list) { n[e.n] = (n[e.n] ?? 0) + 1; assert.ok(n[e.n] <= BEEQUIPS[e.n].limit, e.n); assert.ok(BEEQUIPS[e.n].lvl <= 15 && !BEEQUIPS[e.n].need.mut, e.n); }
  }
  assert.equal(typical('end', 'b').beequips.length, CASE);
});
test('a beequip only counts when a bee can wear it, and each bee wears one', () => {
  const own = { beequips: [averageBeequip('Candy Ring'), averageBeequip('Pinecone'), averageBeequip('Pinecone')] }, c = makeContext({ combos: false, gear: 'none', own });
  assert.equal(evaluate(Array.from({ length: 50 }, () => cell('basic')), c).wearing.length, 0);
  assert.equal(evaluate(Array.from({ length: 50 }, (_, i) => cell(i ? 'basic' : 'stubborn')), c).wearing.length, 1);
  assert.equal(evaluate(Array.from({ length: 50 }, (_, i) => cell(i < 3 ? 'stubborn' : 'basic')), c).wearing.length, 3);
  assert.equal(evaluate(Array.from({ length: 50 }, () => cell('stubborn', 13)), c).wearing.length, 2, 'Candy Ring needs level 14');
  const talisman = makeContext({ col: 'r', combos: false, own: { beequips: [averageBeequip('Demon Talisman')] } });
  assert.equal(evaluate([cell('demon')], talisman).wearing.length, 0); assert.equal(evaluate([cell('demon', 15, true, 'atk')], talisman).wearing.length, 1);
});
test('beequips help each colour, and the ones players buy for blue help blue', () => {
  for (const g of ['mid', 'late', 'end']) for (const col of 'brw') assert.ok(honey({}, { gear: g, col }) > honey({ beequips: [] }, { gear: g, col }), `${g} ${col}`);
  for (const n of ['Candy Ring', 'Pinecone', 'Camphor Lip Balm']) assert.ok(honey({ beequips: [averageBeequip(n)] }) > honey({ beequips: [] }), n);
});
test('your own amulet replaces the typical one, and its numbers matter', () => {
  const star = v => ({ star: { 'x# Capacity': 2.5, '+#% Blue Pollen': v } });
  assert.ok(honey(star(70)) > honey(star(15))); assert.ok(honey({ star: {} }) < honey({}));
  assert.ok(honey({ moon: { '+#% Instant Conversion': 5 } }) < honey({ moon: {} }), 'instant conversion on an amulet costs blue honey');
  const own = structuredClone(typical('late', 'b')); assert.ok(Math.abs(honey(own) / honey({}) - 1) < 1e-9, 'typing in the typical gear changes nothing');
});
test('field bonuses count only for the field you farm', () => {
  const king = { king: { '+#% Bamboo Field Pollen': 100 } };
  assert.ok(honey({ ...king, field: { b: 'Bamboo Field' } }) > honey({ ...king, field: { b: 'Pine Tree Forest' } }) * 1.3);
  assert.equal(honey({ ...king, field: { b: 'Pine Tree Forest' } }), honey({ king: {} }));
});
test('better equipment, badges and nectar give more honey', () => {
  assert.ok(honey({ bag: 'Coconut Canister' }, { gear: 'mid' }) > honey({}, { gear: 'mid' }));
  assert.ok(honey({ mask: 'Diamond Mask' }) > honey({ mask: 'Helmet' })); assert.ok(honey({ badges: { Bamboo: 5, Pumpkin: 5 } }) > honey({ badges: { Bamboo: 1 } }));
  assert.ok(honey({ nectar: { Comforting: 24 } }) > honey({ nectar: { Comforting: 1 } })); assert.ok(honey({ extra: [{ t: '+#% Blue Pollen', v: 50 }] }) > honey({}));
});
test('a damaged save is cleaned', () => {
  assert.deepEqual(cleanOwn(null), {}); assert.deepEqual(cleanOwn([1]), {});
  const o = cleanOwn({ mask: '__proto__', bag: 'Pouch', star: { '+#% Blue Pollen': 40, 'x# Nonsense': 2, '+#% Pollen': 'a' }, badges: { Honey: 9, Quest: 2, toString: 1 }, nectar: { Comforting: 99 }, beequips: [...Array(5).fill({ n: 'Beret', h: null }), { n: 'nope' }, 7], extra: [{ t: '+#% Pollen', v: Infinity }, { t: '+#% Pollen', v: 5 }], field: { b: 'Rose Field', r: 'Rose Field' } });
  assert.deepEqual(o, { bag: 'Pouch', star: { '+#% Blue Pollen': 40 }, badges: { Quest: 2 }, nectar: { Comforting: 24 }, beequips: [{ n: 'Beret', h: {}, b: {} }, { n: 'Beret', h: {}, b: {} }], extra: [{ t: '+#% Pollen', v: 5 }], field: { r: 'Rose Field' } });
  assert.ok(Number.isFinite(honey(o)));
});
test('the page: change, add and remove gear', () => {
  const own = {}, el = (dataset, value, checked) => ({ dataset, value, checked }), draw = () => gearView({ own, level: 'late', col: 'b', open: new Set(), cells: templateHive('b'), wearing: [] });
  assert.ok(changeGear(own, 'late', 'b', el({ gear: 'star', mode: '1' }, 'own')).redraw); assert.equal(own.star['+#% Blue Pollen'], 43);
  assert.deepEqual(changeGear(own, 'late', 'b', el({ gear: 'star', stat: '+#% Blue Pollen', hi: '70' }, '61,5')), {}); assert.equal(own.star['+#% Blue Pollen'], 61.5);
  assert.ok(changeGear(own, 'late', 'b', el({ gear: 'star', stat: 'x# Convert Rate', hi: '1.25' }, '25')).error); assert.equal(own.star['x# Convert Rate'], 1.15);
  changeGear(own, 'late', 'b', el({ gear: 'star', stat: '+#% Pollen', hi: '20' }, '')); assert.ok(!('+#% Pollen' in own.star));
  assert.ok(changeGear(own, 'late', 'b', el({ gear: 'nectar', nectar: 'Comforting' }, '30')) .error);
  changeGear(own, 'late', 'b', el({ gear: 'beequips', mode: '1' }, 'own')); const n = own.beequips.length;
  assert.equal(addGear(own, 'beequips', () => ({ value: 'Snow Tiara' })), null); assert.equal(own.beequips.length, n + 1); removeGear(own, 'beequips:0'); assert.equal(own.beequips.length, n);
  assert.ok(addGear(own, 'extra', id => ({ value: id === 'g-exval' ? '' : '+#% Pollen' }))); assert.equal(addGear(own, 'extra', id => ({ value: id === 'g-exval' ? '12' : '+#% Pollen' })), null);
  const html = draw(); assert.ok(!/undefined|NaN|\[object/.test(html), html.match(/.{40}(undefined|NaN|\[object).{40}/)?.[0]);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]); assert.equal(new Set(ids).size, ids.length, ids.filter((x, i) => ids.indexOf(x) !== i).join()); 
  assert.deepEqual(cleanOwn(JSON.parse(JSON.stringify(own))), own); assert.ok(without(own, 'late', 'b').length > 20);
  for (const g of Object.keys(GEAR)) for (const col of 'brw') assert.ok(!/undefined|NaN/.test(gearView({ own: { cog: { '+#% Pollen': 1 } }, level: g, col, open: new Set(['cog']), cells: [], wearing: [] })), g + col);
  for (const col of 'brw') for (const f of FIELDS[col]) assert.ok(evaluate(templateHive(col), makeContext({ col, combos: false, own: { field: { [col]: f } } })).honey > 0);
  assert.ok(BEE.basic);
});
