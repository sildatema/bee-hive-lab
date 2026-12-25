import test from 'node:test';
import assert from 'node:assert/strict';
import { BEE, cell, templateHive } from '../js/bees.js';
import { COMBOS } from '../js/combos.js';
import { PLACES } from '../js/match.js';
import { evaluate, makeContext } from '../js/score.js';
import { optimize } from '../js/optimize.js';
import { encode, decode } from '../js/share.js';
const quick = { steps: 1500, runs: 2 }, count = (h, f) => h.filter(c => c && f(BEE[c.b], c)).length;

test('no single combo placement can still improve the result, also with locked and ungifted bees', () => {
  const ctx = makeContext(), start = templateHive('b').map((c, i) => ({ ...c, k: i < 25 }));
  const [r] = optimize(start, ctx, { ...quick, gifted: false }), goal = evaluate(r.cells, ctx).goal;
  for (const c of COMBOS) if (c.slots.every(s => !s[3] && !s[4] && BEE[s[2]].rar !== 'event')) for (const p of PLACES.get(c.id)) {
    if (!p || p.some(i => r.cells[i].k)) continue;
    const h = r.cells.slice(); c.slots.forEach(([, , b], k) => { h[p[k]] = cell(b, h[p[k]].l, false); });
    assert.ok(evaluate(h, ctx).goal <= goal * (1 + 1e-6), c.id);
  }
});
