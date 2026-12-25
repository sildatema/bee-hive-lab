import test from 'node:test';
import assert from 'node:assert/strict';
import { BEE, cell, templateHive } from '../js/bees.js';
import { COMBOS } from '../js/combos.js';
import { PLACES } from '../js/match.js';
import { evaluate, makeContext } from '../js/score.js';
import { optimize } from '../js/optimize.js';
import { encode, decode } from '../js/share.js';
const quick = { steps: 1500, runs: 2 }, count = (h, f) => h.filter(c => c && f(BEE[c.b], c)).length;

test('preferring combos gives at least as many of them', () => {
  const ctx = makeContext(), n = comboBonus => evaluate(optimize(Array(50).fill(null), ctx, { ...quick, comboBonus })[0].cells, ctx).active.length;
  assert.ok(n(0.12) > n(0));
});
