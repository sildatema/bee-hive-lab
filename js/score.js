import { BEE, MUTATIONS, templateHive } from './bees.js';
import { COMBOS } from './combos.js';
import { findCombos, pickActive } from './match.js';
import { parseEffect, estimate, SCORED } from './effects.js';

export const FIELD = { b: { b: 0.75, w: 0.2, r: 0.05 }, r: { r: 0.75, w: 0.2, b: 0.05 }, w: { w: 0.7, r: 0.15, b: 0.15 } };
const COLOR = { r: 'red', b: 'blue', w: 'white' };
// Ability streams: [colour ('' = any), bonus names]
const STREAMS = {
  bluebomb: ['b', ['bomb pollen', 'bomb power', 'blue bomb pollen'], ['instant bomb conversion', 'unique instant bomb conversion', 'instant blue bomb conversion']],
  redbomb: ['r', ['bomb pollen', 'bomb power', 'red bomb pollen'], ['instant bomb conversion', 'unique instant bomb conversion']],
  buzzbomb: ['', ['bomb pollen', 'bomb power', 'buzz bomb pollen'], ['instant bomb conversion', 'unique instant bomb conversion', 'unique instant buzz bomb conversion']],
  bubble: ['b', ['bubble pollen'], []], balloon: ['b', [], []], flame: ['r', ['flame pollen'], []], target: ['', [], []],
  mark: ['', ['mark ability pollen'], []], triangulate: ['', ['triangulate pollen'], ['unique instant triangulate conversion']],
  pulse: ['', ['pulse pollen'], ['instant pulse conversion']], goo: ['', [], []], beam: ['', [], []],
};
const SKEYS = Object.keys(STREAMS);
// Constants of the estimate. `convert` is set so that the optimizer lands near the Diamond Bee count of the blue guide hive. See "How the score works" in the app.
export const K = { gather: 0.45, tool: 30, fade: 0.92, baseCrit: 0.1, critPower: 1.5, baseIC: 0.2, convert: 5, travel: 0.00016, wrongField: 0.2 };
// Play style, also estimated. A macro stands in a pattern: it misses targets and aimed throws, and loses more time walking.
const STYLE = { macro: { target: 0.55, triangulate: 0.7, mark: 0.8, aimed: 0.25, travel: 1.6 }, active: { target: 1, triangulate: 1, mark: 1, aimed: 1, travel: 1 } };
// Balloon Blessing at 100 stacks: x4 Capacity and x2.5 Honey at Hive. Balloon Aura at 10 stacks: x1.2 Pollen and +20% Honey From Tokens. (Wiki, Balloon page)
// ctx.bless is the blessing you reach with a full blue hive of 15 gifted Buoyant Bees; fewer Buoyant Bees reach less,
// and blue balloons fill slowly in red and white fields (estimate).
export const BLESSING = { capacity: 3, honey: 1.5, pollen: 0.2, tokens: 0.2, bees: 15 };
const AIMED = /Catching|Petal|Hitting|Collector Swing|Triangulate|Coconut/i;
const sat = (n, t) => 1 - Math.exp(-n / t);

const compiled = Object.fromEntries(COMBOS.map(c => {
  const stats = [], guesses = [];
  for (const text of c.effects) {
    const p = parseEffect(text);
    if (p && SCORED.has(p.stat)) stats.push(p); else guesses.push({ text, ...estimate(text) });
  }
  return [c.id, { stats, guesses }];
}));
const gifts = Object.fromEntries(Object.values(BEE).map(b => { const p = parseEffect(b.gift), ok = p && SCORED.has(p.stat); return [b.id, { stat: ok ? p : null, guess: ok ? 0 : estimate(b.gift).pct }]; }));

/** Guessed honey gain of one combo, in %. A number in ctx.est[id] (set by the user) replaces the guess. */
export function comboGuess(id, ctx) {
  if (ctx.est?.[id] != null) return ctx.est[id];
  let sum = 0;
  for (const g of compiled[id].guesses) sum += g.pct * (g.lob ? ctx.lob : 1) * (AIMED.test(g.text) ? STYLE[ctx.style].aimed : 1) * (g.col && g.col !== ctx.col ? 0.3 : 1);
  return sum;
}
export const hasGuess = id => compiled[id].guesses.length > 0;

function run(cells, ctx, active) {
  const flat = {}, add = {}, mul = {};
  const apply = p => {
    if (p.op === 'mul') mul[p.stat] = (mul[p.stat] ?? 1) * p.v;
    else if (!p.pct) flat[p.stat] = (flat[p.stat] ?? 0) + p.v;
    else add[p.stat] = (add[p.stat] ?? 0) + p.v;
  };
  for (const text of ctx.extra ?? []) apply(parseEffect(text)); // boosts that are active right now
  const M = s => Math.max(0, 1 + (add[s] ?? 0)) * (mul[s] ?? 1);
  const A = s => add[s] ?? 0;

  let guess = 0;
  const seen = new Set();
  for (const c of cells) if (c?.g && !seen.has(c.b)) { seen.add(c.b); const p = gifts[c.b]; if (p.stat) apply(p.stat); guess += p.guess; }
  for (const a of active) { compiled[a.id].stats.forEach(apply); guess += comboGuess(a.id, ctx); }

  let gather = 0, convert = 0, attack = 0, crit = 0, scrit = 0, ic = 0, n = 0, buoyant = 0;
  const st = {}, sup = {};
  const share = FIELD[ctx.col];
  const atkPct = 1 + A('bee attack'), atkSpeed = M('bee attack speed');
  for (const c of cells) {
    if (!c) continue;
    n++;
    if (c.b === 'buoyant') buoyant += c.g ? 1 : 0.6;
    const b = BEE[c.b], g = c.g ? 1.5 : 1, up = c.l - 1, mv = c.m ? MUTATIONS[c.m].v : 0;
    const group = M(b.rar + ' bee pollen') * (c.g ? M('gifted bee pollen') : 1) * (b.id === 'basic' || b.id === 'tabby' ? M(b.id + ' bee pollen') : 1);
    const awake = b.nrg === Infinity ? 1 : 1 - 3 / (b.nrg * (1 + 0.05 * up) * (c.m === 'nrg' ? mv : 1) + 3);
    const speed = 1 + 0.15 * ((b.spd * (1 + 0.03 * up) * M('bee movespeed') + (c.m === 'spd' ? mv : 0)) / 14 - 1);
    gather += b.ga / b.gt * (1 + 0.05 * up) * g * (c.m === 'gath' ? mv : 1) * group * awake * speed * (b.col === ctx.col ? 1.2 : 1);
    convert += b.ca / b.ct * (1 + 0.1 * up) * g * (c.m === 'conv' ? mv : 1);
    const isB = b.id === 'brave', isL = b.id === 'lion';
    attack += (b.atk ? b.atk + (flat['bee attack'] ?? 0) + (b.rar === 'rare' ? flat['rare bee attack'] ?? 0 : 0) + (isB ? flat['brave bee attack'] ?? 0 : 0)
      + (isL ? flat['lion bee attack'] ?? 0 : 0) + (b.col === 'b' ? flat['blue bee attack'] ?? 0 : 0) : 0)
      * g * (c.m === 'atk' ? mv : 1) * (atkPct + (b.col === 'b' ? A('blue bee attack') : 0)) * atkSpeed * (isB ? M('brave bee attack speed') : 1);
    crit += b.crit + (c.m === 'crit' ? mv : 0); scrit += b.scrit ?? 0; ic += b.ic + (c.m === 'ic' ? mv : 0);
    const power = (1 + 0.04 * up) * (c.g ? 1.25 : 1) * (c.m === 'rate' ? mv : 1) * awake;
    for (const s in b.ab) st[s] = (st[s] ?? 0) + b.ab[s] * power * group;
    for (const s in b.sup) sup[s] = (sup[s] ?? 0) + b.sup[s] * (0.7 + 0.02 * up) * (c.g ? 1.15 : 1);
  }
  const capacity = M('capacity') * M(COLOR[ctx.col] + ' field capacity');
  if (!n) return { honey: 0, attack: 0, capacity: 1, pollen: 0, convert: 0, ic: 0, crit: 0, field: 0, hive: 0, walk: 0, bless: 0, guess: 0, n, add, mul, flat, parts: {} };
  const S = (k, t = 1) => sup[k] ? sat(sup[k], t) : 0;

  // Colour bonuses, weighted by the flowers of the field
  const colour = {
    r: M('red pollen') * (1 + 0.25 * S('redboost', 1.2)), b: M('blue pollen') * (1 + 0.25 * S('blueboost', 1.4)), w: M('white pollen') * (1 + 0.2 * S('whiteboost', 0.6)),
  };
  const mixed = share.r * colour.r + share.b * colour.b + share.w * colour.w;
  const colourOf = s => { const c = STREAMS[s][0]; return c ? colour[c] * (c === ctx.col ? 1 : ctx.col === 'w' ? K.wrongField * 1.5 : K.wrongField) : mixed; };
  const uni = names => 1 - names.reduce((x, s) => x * (1 - Math.min(0.9, Math.max(0, A(s)))), 1);

  const parts = {}, inst = {};
  parts.gather = K.gather * gather * mixed * M('bee gather pollen') * (1 + 0.12 * S('haste', 1.2));
  inst.gather = uni(['instant bee gather conversion', 'unique instant bee gather conversion']);
  parts.tool = K.tool * mixed * M('tool pollen') * M('collector speed') * (1 + 0.1 * S('haste', 1.2));
  const abil = M('bee ability pollen') * (1 + 0.1 * S('link', 1.5) + 0.08 * S('glitch', 0.7));
  for (const s of SKEYS) if (st[s]) {
    parts[s] = 24 * (st[s] / 24) ** K.fade * colourOf(s) * abil * STREAMS[s][1].reduce((x, k) => x * M(k), 1) * (STYLE[ctx.style][s] ?? 1);
    inst[s] = uni(STREAMS[s][2]);
  }
  // Core pairs that boost each other: Tadpole's bubbles with Buoyant's balloons, Spicy's flames with Precise's crits.
  // Gold balloons also turn bubbles gold, which collect x1.5 pollen.
  if (parts.bubble && parts.balloon) { const x = 0.35 * Math.min(parts.bubble, parts.balloon); parts.bubble += x; parts.balloon += x; }
  if (parts.flame && parts.target) { const x = 0.45 * Math.min(parts.flame, parts.target); parts.flame += x; parts.target += x; }

  const cc = Math.min(0.9, K.baseCrit + crit / 50 + 0.15 * S('focus', 1.5) + A('critical chance'));
  const cp = K.critPower + 0.6 * S('melody', 1.3) + 0.2 * S('rage', 1.5) + A('critical power');
  const sc = Math.min(0.5, 0.02 + scrit / 50 * 4 + A('super-crit chance'));
  const critX = 1 + cc * cp * (1 + sc * (1 + A('super-crit power')));
  const bless = Math.min(100, ctx.bless * Math.min(1.1, (buoyant / BLESSING.bees) ** 0.7)) * (ctx.col === 'b' ? 1 : 0.15), aura = Math.min(1, buoyant / 8) * (ctx.col === 'b' ? 1 : 0.5);
  const all = M('pollen') * (1 + BLESSING.pollen * aura) * critX * (1 + 0.28 * S('love', 2.2)) * (1 + 0.14 * S('morph', 0.6)) * (1 + 0.08 * S('pollenmark', 1.2))
    * (1 + 0.05 * S('fetch', 0.6)) * (1 + 0.05 * S('tabby', 0.6)) * (1 + 0.04 * S(ctx.col === 'r' ? 'redsync' : 'bluesync', 0.6) * (ctx.col === 'w' ? 0 : 1));

  const colourIC = share.r * uni(['instant red conversion', 'unique instant red conversion']) + share.b * A('instant blue conversion') + share.w * A('instant white conversion');
  const slow = (1 - K.baseIC - ic / 50) * (1 - A('instant conversion')) * (1 - A('unique instant conversion')) * (1 - colourIC);
  // Pollen near a balloon goes into the balloon, so all of it has to be converted at the hive.
  let pollen = 0, bag = 0;
  for (const s in parts) { parts[s] *= all; pollen += parts[s]; if (s !== 'balloon') bag += parts[s] * Math.max(0.08, slow * (1 - (inst[s] ?? 0))); }
  const balloon = parts.balloon ?? 0, carried = bag + balloon, instant = 1 - carried / pollen;

  const conv = convert * M('convert rate') * M('convert rate at hive') ;
  // Seconds at the hive and walking, per second of collecting
  const hiveTime = K.convert * (bag + balloon / M('hive balloon convert rate')) / conv, walkTime = K.travel * STYLE[ctx.style].travel * bag / M('player movespeed') / (capacity * (1 + BLESSING.capacity * bless / 100));
  const field = 1 / (1 + hiveTime + walkTime);
  const honeyX = M('honey per pollen') * (1 + (A('honey at hive') + BLESSING.honey * bless / 100) * (1 - instant)) * (1 + A('honey from instant conversion') * instant)
    * (1 + 0.12 * S('honeymark', 1.2)) * (1 + 0.05 * S('gift', 1) * M('honey from tokens') + 0.04 * (M('honey from tokens') + BLESSING.tokens * aura - 1))
    * (1 + A('honey per goo') * (parts.goo ? Math.min(1, 6 * parts.goo / pollen) : 0));
  const honey = pollen * field * honeyX * Math.max(0.1, 1 + guess / 100);
  return { honey, attack, capacity, pollen, convert: conv, ic: instant, crit: cc, field, hive: hiveTime * field, walk: walkTime * field, bless, guess, n, add, mul, flat, parts };
}

const goalValue = (r, goal) => goal === 'attack' ? r.attack * (1 + r.honey) ** 0.1 : goal === 'capacity' ? r.capacity ** 3 * (1 + r.honey) ** 0.1 : r.honey;

/** options: col 'r'|'b'|'w', goal 'honey'|'attack'|'capacity', combos boolean, style 'macro'|'active', lob 0-1 (share of lobbed tokens caught), bless 0-100 (Balloon Blessing stacks), est {comboId: %} */
export function makeContext(options = {}) {
  const ctx = { col: 'b', goal: 'honey', combos: true, style: 'macro', lob: 0.1, bless: 50, est: {}, ...options };
  const ref = templateHive(ctx.col), base = goalValue(run(ref, ctx, []), ctx.goal);
  const w = {};
  for (const c of COMBOS) w[c.id] = goalValue(run(ref, ctx, [{ id: c.id }]), ctx.goal) / base - 1;
  ctx.weights = w;
  ctx.weight = id => w[id];
  ctx.unit = run(Array.from({ length: 50 }, () => ({ b: 'basic', l: 10, g: false, m: '' })), ctx, []).honey / 100;
  return ctx;
}

/** `only` scores with exactly these active combos. honey is an index: 100 = fifty level 10 Basic Bees in the same field. */
export function evaluate(cells, ctx, only = null) {
  const { active, blocked } = only ? { active: only, blocked: [] } : ctx.combos ? pickActive(findCombos(cells), ctx.weight) : { active: [], blocked: [] };
  const r = run(cells, ctx, active);
  return { ...r, honey: r.honey / ctx.unit, goal: goalValue(r, ctx.goal), active, blocked };
}
