import { BEES, BEE, cell } from './bees.js';
import { COMBOS } from './combos.js';
import { SIZE } from './grid.js';
import { PLACES } from './match.js';
import { evaluate } from './score.js';

const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * Simulated annealing: start somewhere, keep trying small changes, and accept fewer bad ones over time.
 * options: comboBonus (extra value per active combo, 0.02 = 2%), slots (bees owned, 25-50), level (for empty slots), gifted, mutations, maxMythic, ban [beeId], steps, runs, seed, keep (results)
 * Locked cells never move or change. A slot keeps its level when its bee changes, as with Royal Jelly in the game.
 */
export function optimize(start, ctx, options = {}, onProgress = () => {}) {
  const o = { slots: 50, level: 15, gifted: true, mutations: false, maxMythic: 50, ban: [], steps: 12000, runs: 4, seed: 1, keep: 3, comboBonus: 0, ...options };
  const value = cells => { const r = evaluate(cells, ctx); return r.goal * (1 + o.comboBonus * r.active.length); };
  const rand = rng(o.seed), pick = a => a[Math.floor(rand() * a.length)];
  const free = Array.from({ length: SIZE }, (_, i) => i).filter(i => !start[i]?.k && (i < o.slots || start[i]));
  const isFree = new Set(free);
  const fixed = start.filter(c => c?.k);
  const pool = BEES.filter(b => !o.ban.includes(b.id) && (b.rar !== 'event' || !fixed.some(c => c.b === b.id))).map(b => b.id);
  const levels = start.map(c => c?.l ?? o.level);
  const allowed = new Set(pool);
  const spots = ctx.combos ? COMBOS.filter(c => (o.mutations || c.slots.every(s => !s[4])) && (o.gifted || c.slots.every(s => !s[3]))
    && c.slots.every(s => allowed.has(s[2]))).flatMap(c => PLACES.get(c.id).filter(p => p && p.every(i => isFree.has(i))).map(p => ({ c, p }))) : [];
  // Good combos are proposed more often than weak ones
  const ranked = [...spots].sort((a, b) => ctx.weight(b.c.id) - ctx.weight(a.c.id));
  const legal = cells => {
    let mythic = 0; const ev = new Set();
    for (const c of cells) if (c) { const r = BEE[c.b].rar; if (r === 'mythic') mythic++; else if (r === 'event') { if (ev.has(c.b) && !c.k) return false; ev.add(c.b); } }
    return mythic <= Math.max(o.maxMythic, fixedMythic);
  };
  const fixedMythic = fixed.filter(c => BEE[c.b].rar === 'mythic').length;
  if (!free.length || !pool.length) { const cells = start.map(c => c && { ...c }); return [{ cells, score: value(cells) }]; }

  /** Puts a combo down. An event bee that already sits elsewhere is moved, because the game allows only one. */
  const place = (cells, { c, p }) => {
    const next = cells.slice();
    c.slots.forEach(([, , b, g, m], k) => {
      const at = p[k], was = next[at];
      if (BEE[b].rar === 'event' && was?.b !== b) {
        const from = next.findIndex((x, i) => x?.b === b && isFree.has(i));
        if (from >= 0) next[from] = was && { ...was, l: levels[from] };
      }
      next[at] = cell(b, levels[at], o.gifted || !!g, m);
    });
    return next;
  };

  const simple = pool.filter(b => !['mythic', 'event'].includes(BEE[b].rar));
  const results = [], total = o.runs * o.steps;
  for (let run = 0; run < o.runs; run++) {
    let cur = start.map((c, i) => c && { ...c });
    // The first run improves the current hive when it is legal and full enough; the others start from scratch.
    const filled = free.filter(i => cur[i]).length;
    if (run > 0 || filled < free.length || !legal(cur) || free.some(i => !allowed.has(cur[i].b))) {
      for (const i of free) if (run > 0 || !cur[i] || !allowed.has(cur[i].b)) cur[i] = cell(pick(simple.length ? simple : pool), levels[i], o.gifted);
      if (!legal(cur)) for (const i of free) cur[i] = simple.length ? cell(pick(simple), levels[i], o.gifted) : null;
    }
    let score = value(cur), best = cur, bestScore = score;
    for (let step = 0; step < o.steps; step++) {
      const heat = 0.03 * (1 - step / o.steps) ** 2 + 0.00005;
      let next = cur.slice(); const r = rand();
      if (r < 0.3 && ranked.length) next = place(cur, ranked[Math.floor(rand() ** 1.8 * ranked.length)]);
      else if (r < 0.55) {
        const a = pick(free), b = pick(free);
        [next[a], next[b]] = [next[b], next[a]];
        // Levels stay with the slot so that swapping cannot create or lose levels
        if (next[a]) next[a] = { ...next[a], l: levels[a] }; if (next[b]) next[b] = { ...next[b], l: levels[b] };
      } else if (r < 0.65) {
        const a = pick(free), b = pick(free);
        if (next[b]) next[a] = { ...next[b], l: levels[a] };
      } else {
        const a = pick(free);
        next[a] = cell(pick(pool), levels[a], o.gifted);
      }
      if (legal(next)) {
        const s = value(next);
        if (s >= score || rand() < Math.exp((s / score - 1) / heat)) { cur = next; score = s; if (s > bestScore) { best = next; bestScore = s; } }
      }
      if (step % 500 === 0) onProgress((run * o.steps + step) / total, bestScore);
    }
    // Finish by trying every possible combo placement, so an obvious one is never left out
    for (let pass = 0, better = true; better && pass < 4; pass++) {
      better = false;
      for (const spot of ranked) {
        const next = place(best, spot);
        if (!legal(next)) continue;
        const s = value(next);
        if (s > bestScore * (1 + 1e-9)) { best = next; bestScore = s; better = true; }
      }
    }
    results.push({ cells: best.map(c => c && { ...c }), score: bestScore });
  }
  onProgress(1, Math.max(...results.map(r => r.score)));
  const key = cells => cells.map(c => c ? c.b + c.g + c.m : '-').join();
  return results.sort((a, b) => b.score - a.score).filter((r, i, all) => all.findIndex(x => key(x.cells) === key(r.cells)) === i).slice(0, o.keep);
}
