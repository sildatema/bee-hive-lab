import { BEE, BEES, MUTATIONS, templateHive } from './bees.js';
import { COMBOS } from './combos.js';
import { findCombos, pickActive } from './match.js';
import { parseEffect, estimate, SCORED } from './effects.js';
import { gearFor } from './gear.js';
import { TI, LIFE, TOKEN_NAMES, perSecond, tokenRule, grantRule, gatherRule } from './tokens.js';

export const FIELD = { b: { b: 0.75, w: 0.2, r: 0.05 }, r: { r: 0.75, w: 0.2, b: 0.05 }, w: { w: 0.7, r: 0.15, b: 0.15 } };
const COLOR = { r: 'red', b: 'blue', w: 'white' };
// Token times, buffs, ability pollen, levels and gifted bonuses come from the wiki. The constants here are what the wiki does not say: ESTIMATES.
export const K = { fade: 0.85, shot: 0.4, critPower: 1, convert: 1, blessPower: 0.4, travel: 25, fly: 2 };
// Play style, also estimated: seconds until you pick up a token yourself, chance to stand in a mark, share of targets hit, all three hit, triangle size in flowers (a random triangle covers 7.6% of a field of 713), time near flames, bubbles popped (seconds), fuzz bombs caught.
const STYLE = {
  macro: { pick: 9, stand: 0.35, target: 0.55, all3: 0.2, area: 45, heat: 0.6, pop: 9, fuzz: 0.35, aimed: 0.25, travel: 1.6 },
  active: { pick: 4, stand: 0.7, target: 1, all3: 0.7, area: 54, heat: 0.9, pop: 4, fuzz: 0.7, aimed: 1, travel: 1 },
};
// Balloon Blessing at 100 stacks: x4 Capacity and x2.5 Honey at Hive. Balloon Aura at 10 stacks: x1.2 Pollen and +20% Honey From Tokens. (Wiki, Balloon page)
// ctx.bless is the blessing you reach with a full blue hive of 15 gifted Buoyant Bees; fewer Buoyant Bees reach less,
// and blue balloons fill slowly in red and white fields (estimate).
export const BLESSING = { capacity: 3, honey: 1.5, pollen: 0.2, tokens: 0.2, bees: 15 };
const AIMED = /Catching|Petal|Hitting|Collector Swing|Triangulate|Coconut/i;

const NT = TOKEN_NAMES.length, BASE_RATE = TOKEN_NAMES.map((_, i) => perSecond(i)), RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic', 'event'];
const beeTokens = Object.fromEntries(BEES.map(b => [b.id, [...b.tokens.map(t => ({ i: TI[t.replace('★ ', '')], gifted: t[0] === '★' })), { i: TI.Inspire, gifted: true }]]));
const FLAME = { fire: [0.35, 0.5], demon: [0.65, 0.85] }, BUBBLE = { bubble: [0.35, 0.5], tadpole: [0.65, 0.85] };

const compiled = Object.fromEntries(COMBOS.map(c => {
  const stats = [], rules = [], grants = [], gathers = [], guesses = [];
  for (const text of c.effects) {
    const p = parseEffect(text), g = grantRule(text), gp = g && parseEffect(g.text);
    const rule = tokenRule(text), gather = gatherRule(text);
    if (p && SCORED.has(p.stat)) stats.push(p);
    else if (gp && SCORED.has(gp.stat)) grants.push({ buff: g.buff.toLowerCase(), stack: g.stack, p: gp });
    else if (rule) rules.push(rule);
    else if (gather) gathers.push(gather);
    else guesses.push({ text, ...estimate(text) });
  }
  return [c.id, { stats, rules, grants, gathers, guesses, noLink: c.effects.some(t => /Token Link no longer/.test(t)) }];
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

/** Average stacks of a buff that lasts `d` seconds and is refreshed `rate` times a second */
const stacks = (rate, d, max) => { if (rate <= 0 || d <= 0) return 0; const p = 1 - Math.exp(-rate * d); return p > 0.999999 ? max : p * (1 - p ** max) / (1 - p); };
const lam = new Float64Array(NT), wl = new Float64Array(NT), wu = new Float64Array(NT), act = new Float64Array(NT), lob = new Float64Array(NT), catchT = new Float64Array(NT);
const I = Object.fromEntries(Object.entries({ bb: 'Blue Bomb', bbp: 'Blue Bomb+', rb: 'Red Bomb', rbp: 'Red Bomb+', zb: 'Buzz Bomb', zbp: 'Buzz Bomb+', link: 'Token Link', tp: 'Target Practice', pm: 'Pollen Mark', pmp: 'Pollen Mark+',
  hm: 'Honey Mark', hmp: 'Honey Mark+', bs: 'Blue Bomb Sync', rs: 'Red Bomb Sync', bp: 'Blue Pulse', rp: 'Red Pulse' }).map(([k, v]) => [k, TI[v]]));

/** Puts each beequip on the best bee that can wear it, one per bee. The ones that fit the fewest bees choose first. */
const worn = new Int8Array(16), PLAIN = { ca: 0, caX: 1, ga: 0, gaX: 1, gb: 1, gr: 1, gw: 1, nrg: 0, nrgX: 1, rate: 1, abil: 1, atk: 0, atkX: 1, crit: 0, scrit: 0, spd: 0, spdX: 1, ic: 0 };
const INDEX = Object.fromEntries(BEES.map((b, i) => [b.id, i])), kind = new Int8Array(64), quality = new Float64Array(64);
function dress(cells, list) {
  const on = Array(cells.length).fill(PLAIN);
  if (list.length) cells.forEach((c, i) => { kind[i] = c ? INDEX[c.b] : -1; quality[i] = c ? (1 + 0.1 * c.l) * (c.g ? 1.5 : 1) : 0; });
  list.forEach((e, k) => {
    let best = -1, top = 0;
    for (let i = 0; i < cells.length; i++) {
      if (kind[i] < 0) continue; // empty, or already wearing one
      const v = e.fit[kind[i]] * quality[i]; if (v <= top) continue;
      const c = cells[i]; if (c.l < e.lvl || e.gifted && !c.g || e.mut && (e.mut === 'any' ? !c.m : c.m !== e.mut)) continue;
      top = v; best = i;
    }
    worn[k] = best; if (best >= 0) { on[best] = e.mod; kind[best] = -1; }
  });
  return on;
}

function run(cells, ctx, active) {
  const flat = {}, add = {}, mul = {}, ST = STYLE[ctx.style], share = FIELD[ctx.col];
  const apply = (p, x = 1) => {
    if (p.op === 'mul') mul[p.stat] = (mul[p.stat] ?? 1) * (1 + (p.v - 1) * x);
    else if (p.stat.startsWith('unique ')) add[p.stat] = 1 - (1 - (add[p.stat] ?? 0)) * (1 - p.v * x); // each source works on what the others left (wiki)
    else if (!p.pct) flat[p.stat] = (flat[p.stat] ?? 0) + p.v * x;
    else add[p.stat] = (add[p.stat] ?? 0) + p.v * x;
  };
  for (const p of ctx.wear.stats) apply(p); // gear and amulets
  for (const text of ctx.extra ?? []) apply(parseEffect(text)); // boosts that are active right now
  const M = s => Math.max(0, 1 + (add[s] ?? 0)) * (mul[s] ?? 1);
  const A = s => add[s] ?? 0, F = s => flat[s] ?? 0;

  let guess = 0, n = 0, noLink = false, blueTypes = 0;
  const count = {}, giftedKinds = new Set();
  for (const c of cells) if (c) {
    n++; count[c.b] = (count[c.b] ?? 0) + 1;
    if (c.g && !giftedKinds.has(c.b)) { giftedKinds.add(c.b); if (BEE[c.b].col === 'b') blueTypes++; const p = gifts[c.b]; if (p.stat) apply(p.stat); guess += p.guess; }
  }
  for (const a of active) { const k = compiled[a.id]; for (const p of k.stats) apply(p); guess += comboGuess(a.id, ctx); if (k.noLink) noLink = true; }
  if (!n) return { honey: 0, attack: 0, capacity: 1, pollen: 0, convert: 0, ic: 0, crit: 0, field: 0, hive: 0, walk: 0, bless: 0, shimmer: 0, guess: 0, n, add, mul, flat, parts: {}, buffs: {}, wearing: [] };

  const on = dress(cells, ctx.wear.beequips), wearing = [];
  ctx.wear.beequips.forEach((e, k) => { if (worn[k] >= 0) { wearing.push([e.i, worn[k]]); for (const p of e.stats) apply(p); } });

  // ---- Bees one by one ----
  const flameBees = (count.fire ?? 0) * 0.3 + (count.demon ?? 0) * 0.5 + (count.spicy ?? 0) * 0.6;
  const heat = flameBees ? (1 - Math.exp(-flameBees / 4)) * ST.heat : 0; // Flame Heat, 0 to 1
  const guessBless = Math.min(100, ctx.bless * Math.min(1.1, ((count.buoyant ?? 0) ? cells.reduce((x, c) => x + (c?.b === 'buoyant' ? c.g ? 1 : 0.6 : 0), 0) / BLESSING.bees : 0) ** 0.7)) * (ctx.col === 'b' ? 1 : 0.15);
  lam.fill(0); wl.fill(0); wu.fill(0); lob.fill(0);
  let gather = 0, conv = 0, convBalloon = 0, shimmer = 0, base = 0, crit = 0, scrit = 0, ic = 0, ups = 0, flames = 0, bubbles = 0, shots = 0, giftedCount = 0, pulseB = 0, pulseR = 0;
  const gathers = { epic: 0, ninja: 0, brave: 0 };
  const rarX = {}, giftX = M('gifted bee pollen'), spdX = M('bee movespeed'), nrgX = M('bee energy'), epicRate = M('epic bee ability rate'), allRate = M('bee ability rate'), flatConvert = F('convert amount'), colConvert = { b: M('blue convert rate'), r: M('red convert rate'), w: M('colorless convert rate') };
  for (const r of RARITIES) rarX[r] = M(r + ' bee pollen');
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]; if (!c) continue;
    const q = on[i], b = BEE[c.b], g = c.g ? 1.5 : 1, up = c.l - 1, mv = c.m ? MUTATIONS[c.m].v : 0, gi = c.g ? 1 : 0;
    ups += up; giftedCount += gi;
    const group = rarX[b.rar] * (c.g ? giftX : 1) * (b.id === 'basic' || b.id === 'tabby' ? M(b.id + ' bee pollen') : 1);
    const steam = b.id === 'spicy' ? 1 + heat : 1;
    const speed = (b.spd * (1 + 0.03 * up) * spdX + (c.m === 'spd' ? mv : 0) + q.spd) * q.spdX * steam;
    const cycle = b.gt / steam + K.fly * 14 / speed; // seconds per flower
    const actions = (b.nrg + q.nrg) * (1 + 0.05 * up) * nrgX * q.nrgX * (c.m === 'nrg' ? mv : 1);
    const awake = b.nrg === Infinity ? 1 : actions * cycle / (actions * cycle + (b.sleep ?? 30));
    const each = awake / cycle; // flowers per second
    gather += (b.ga + q.ga) * q.gaX * (share.b * q.gb + share.w * q.gw + share.r * q.gr) * each * (1 + 0.05 * up) * g * (c.m === 'gath' ? mv : 1) * group;
    const cv = (b.ca + flatConvert + q.ca) * q.caX / b.ct * colConvert[b.col] * (1 + 0.1 * up) * g * (c.m === 'conv' ? mv : 1);
    conv += cv; convBalloon += b.id === 'buoyant' ? 3 * cv : cv; // Balloon Enthusiast
    if (b.id === 'diamond') shimmer += cv * (0.25 + 0.025 * up) * (c.g ? 2 : 1); // Shimmering Honey
    const rate = allRate * q.rate * (c.m === 'rate' ? mv : 1) * (b.rar === 'epic' ? epicRate : 1);
    for (const t of beeTokens[b.id]) if (!t.gifted || c.g) { const r = (rate === 1 ? BASE_RATE[t.i] : perSecond(t.i, rate)) * awake; lam[t.i] += r; wl[t.i] += r * group * q.abil; wu[t.i] += r * group * q.abil * up; }
    if (FLAME[b.id]) flames += each * FLAME[b.id][gi] * (1 + 0.1 * up) * group;
    if (BUBBLE[b.id]) bubbles += each * BUBBLE[b.id][gi] * (1 + 0.05 * up) * group;
    if (b.rar === 'epic') gathers.epic += each;
    if (b.id in gathers) gathers[b.id] += each;
    if (b.col === 'b') pulseB++; else if (b.col === 'r') pulseR++;
    crit += b.crit + (c.m === 'crit' ? mv : 0) + q.crit; scrit += (b.scrit ?? 0) + q.scrit; ic += (gi && b.icGift || b.ic) + (c.m === 'ic' ? mv : 0) + q.ic;
  }
  const up = ups / n, capacity = () => M('capacity') * M(COLOR[ctx.col] + ' field capacity') * M('farmed field capacity');

  // ---- How many tokens you collect: by walking over them, through Token Links, or by hitting all three targets ----
  const life = M('ability token lifespan'), walkOver = 1 / ST.pick;
  const links = (noLink ? 0 : lam[I.link] * (1 - Math.exp(-LIFE[I.link] * life * walkOver))) + lam[I.tp] * ST.all3 * 0.5;
  const dup = 1 + 0.14 * (lam[TI.Glitch] ? 1 - Math.exp(-lam[TI.Glitch] * 30) : 0) + A('ability duplication chance');
  for (let i = 0; i < NT; i++) { catchT[i] = 1 - Math.exp(-LIFE[i] * life * (walkOver + links)); act[i] = lam[i] * catchT[i] * dup; }

  // ---- Combo effects such as "Focus lobs Buzz Bomb" ----
  const caught = 1 - (1 - ctx.lob) ** Math.max(0.2, 1 + 0.4 * F('lob bounce') + 0.3 * F('lob field boundary bounce') + 0.6 * A('lob size') - 0.4 * A('lob speed') + (mul['lob size'] ?? 1) - 1);
  for (const a of active) {
    const k = compiled[a.id];
    for (const r of k.rules) { let x = 0; for (const f of r.from) x += act[f]; x *= r.times * (r.lob ? caught : ST.stand); for (const t of r.to) lob[t] += x; }
    for (const r of k.gathers) lob[r.to] += gathers[r.who] * r.times * caught;
  }
  const N = i => act[i] + lob[i], lobX = M('lob pollen');
  const P = (i, per) => catchT[i] * dup * (wl[i] + per * wu[i]) + lob[i] * (1 + per * up) * lobX; // activations x level bonus

  // ---- Buffs ----
  const cd = M('color boost duration'), cs = 10 + F('max color boost stacks');
  const boost = (name, x = 0) => stacks(N(TI[name]) + 0.12 * N(TI['Surprise Party']), 15 * cd, cs + x);
  const allMarks = M('mark duration'), bombsPerSecond = N(I.bb) + N(I.bbp) + N(I.rb) + N(I.rbp) + N(I.zb) + N(I.zbp) + N(TI['Fuzz Bombs']) * 4 * ST.fuzz;
  const buffs = {
    'blue boost': boost('Blue Boost', F('max blue boost stacks')), 'red boost': boost('Red Boost', F('max red boost stacks')), 'white boost': boost('White Boost'),
    focus: stacks(N(TI.Focus) + N(I.tp) * 3 * ST.target, 20 * M('focus duration'), 10 + F('max focus stacks')), haste: stacks(N(TI.Haste), 20 * M('haste duration'), 10 + F('max haste stacks')),
    melody: stacks(N(TI.Melody), 30 * M('melody duration'), 1), 'baby love': stacks(N(TI['Baby Love']), 30 * M('baby love duration'), 1), rage: stacks(N(TI.Rage), 45, 4 + F('max rage stacks')),
    'bomb combo': stacks(bombsPerSecond, 5, 10 + F('max bomb combo stacks')), 'bear morph': stacks(N(TI['Bear Morph']), 30, 1), inspire: stacks(N(TI.Inspire), 5 * M('inspire duration'), 50),
    'pollen mark': stacks((N(I.pm) * (7 + 0.2 * up) + N(I.pmp) * (8 + 0.25 * up)) * M('pollen mark duration') * allMarks / 10, 10, 3 + F('max pollen mark stacks')) * ST.stand,
    'honey mark': stacks((N(I.hm) * (7 + 0.2 * up) + N(I.hmp) * (8 + 0.25 * up)) * M('honey mark duration') * allMarks / 10, 10, 3 + F('max honey mark stacks')) * ST.stand,
    'puppy love': stacks(N(TI['Puppy Love']), 10 + up, 1), 'blue sync': stacks(N(I.bs), 30, 1), 'red sync': stacks(N(I.rs), 30, 1),
  };
  for (const a of active) for (const r of compiled[a.id].grants) apply(r.p, r.stack ? buffs[r.buff] : Math.min(1, buffs[r.buff]));

  // ---- Attack ----
  let attack = 0;
  const atkFlat = F('bee attack'), rareAtk = F('rare bee attack'), braveAtk = F('brave bee attack'), lionAtk = F('lion bee attack'), colAtk = { b: F('blue bee attack'), r: F('red bee attack'), w: F('colorless bee attack') }, colPct = { b: A('blue bee attack'), r: A('red bee attack'), w: A('colorless bee attack') };
  const atkPct = 1 + A('bee attack'), atkSpeed = M('bee attack speed');
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]; if (!c) continue;
    const b = BEE[c.b], isB = b.id === 'brave', isL = b.id === 'lion';
    if (!b.atk) continue;
    const own = on[i].atkX * (b.atk + on[i].atk + atkFlat + (b.rar === 'rare' ? rareAtk : 0) + (isB ? braveAtk : 0) + (isL ? lionAtk : 0) + colAtk[b.col])
      * (c.g ? 1.5 : 1) * (c.m === 'atk' ? MUTATIONS.atk.v : 1) * (atkPct + colPct[b.col]) * (b.id === 'buoyant' ? 1 + 2 * guessBless / 100 : 1);
    attack += own * atkSpeed * (isB ? M('brave bee attack speed') : 1);
    if (b.id === 'precise') shots += (own + buffs.rage) * (1 + 0.25 * heat) * (1 + 0.1 * (c.l - 1));
  }

  // ---- Star passive of the Supreme Star Amulet: 45 seconds, after every 30 boost tokens, at most once a minute ----
  const frogs = P(TI['Summon Frog'], 0.05) * (20 + 2 * up) / 4, popped = 1 - Math.exp(-4 * M('bubble duration') / ST.pop), pops = (bubbles / (1 + 0.05 * up) + frogs / (1 + 0.05 * up)) * popped;
  const boosts = N(TI['Blue Boost']) + N(TI['Red Boost']) + N(TI['White Boost']), star = ctx.wear.star && boosts ? 45 / Math.max(60, 30 / boosts) : 0;
  const grown = star ? ctx.col === 'b' ? Math.min(1, pops * 45 / 250) : ctx.col === 'r' ? heat : 0.3 : 0; // how far the star grows (red and white: estimate)
  const starPollen = 1 + star * (1 + (ctx.col === 'w' ? 0 : ctx.col === 'b' ? 2.5 : 3) * grown / 2) * (ctx.col === 'w' ? 0.3 : 1);
  // Bubble Bloat: every Pop Star gives 2 minutes and each bubble 4 seconds, up to 2.5 hours for x6 Blue Field Capacity and Convert Rate at Hive
  const bloat = ctx.col === 'b' && star ? 1 - Math.exp(-star * (120 / 45 + 4 * pops) / 1.5) : 0;

  // ---- Pollen per second in the field ----
  const cr = M('red pollen') * (1 + 0.2 * buffs['red boost']) * (1 + 0.1 * buffs['red sync']) * (flameBees ? 1.2 + 0.8 * heat : 1);
  const cb = M('blue pollen') * (1 + 0.2 * buffs['blue boost']) * (1 + 0.1 * buffs['blue sync']), cw = M('white pollen') * (1 + 0.2 * buffs['white boost']);
  const V = (b, w, r) => share.b * cb * b + share.w * cw * w + share.r * cr * r, mixed = V(1, 1, 1);
  const uni = names => 1 - names.reduce((x, s) => x * (1 - Math.min(0.9, Math.max(0, A(s)))), 1);
  const abil = M('bee ability pollen'), bomb = M('bomb pollen') * M('bomb power') * (1 + 0.25 * buffs['bomb combo']), sb = buffs['blue sync'], sr = buffs['red sync'];
  const bombIC = ['instant bomb conversion', 'unique instant bomb conversion'];
  const parts = {
    gather: gather * mixed * M('bee gather pollen') * (1 + 0.5 * buffs['puppy love']),
    tool: ctx.wear.tool * mixed * M('tool pollen') * M('collector speed') * (1 + 0.02 * buffs.haste),
    bluebomb: 10 * (13 * P(I.bb, 0.1) + 29 * P(I.bbp, 0.1)) * V(1, sb, sb * sr) * bomb * M('blue bomb pollen') * abil,
    redbomb: 10 * (13 * P(I.rb, 0.1) + 29 * P(I.rbp, 0.1)) * V(sb * sr, sr, 1) * bomb * M('red bomb pollen') * abil,
    buzzbomb: 7 * (13 * P(I.zb, 0.1) + 29 * P(I.zbp, 0.1) + 29 * (2 + up / 5) * ST.fuzz * P(TI['Fuzz Bombs'], 0.1)) * mixed * bomb * M('buzz bomb pollen') * abil,
  };
  // Bubbles: from gathering, and from frogs (one bubble every 4 seconds, estimate)
  parts.bubble = (bubbles + frogs) * popped * 29 * V(8, 6, 4) * (1 + 0.15 * blueTypes) * M('bubble pollen') * abil;
  // Flames: from gathering, and from Inferno (a ring of 6 and two Fire Bees)
  const fuel = stacks(N(TI['Flame Fuel']), 15, 1), infernoFlames = P(TI.Inferno, 0.1) * (6 + 2 * (15 + up) / 6 * 0.35), flameCount = flames / (1 + 0.1 * up) + N(TI.Inferno) * 9;
  parts.flame = (flames + infernoFlames) * 4 * M('flame duration') * (1 + 0.5 * fuel) * 9 * V(2, 3, 5) * M('flame pollen') * abil;
  parts.target = count.precise ? catchT[I.tp] * dup * lam[I.tp] / count.precise * shots * 2 * 3 * ST.target * 29 * (1 + 3 * heat) * K.shot * mixed * abil : 0; // K.shot: the shots take more than a flower holds
  const pmUp = N(I.pm) * (7 + 0.2 * up) + N(I.pmp) * (8 + 0.25 * up), hmUp = N(I.hm) * (7 + 0.2 * up) + N(I.hmp) * (8 + 0.25 * up), marksUp = (pmUp + hmUp) * allMarks;
  parts.triangulate = P(TI.Triangulate, 0.2) * 10 * ST.area * (1 + 0.5 * Math.min(4, marksUp * 0.4)) * V(1, 1 + Math.min(1, pmUp * 0.5), 1) * M('triangulate pollen') * abil;
  // A mark can surge 5 times, and marks that overlap share their flowers (a field has about 713; a mark covers about 60)
  const surges = N(TI['Mark Surge']), perMark = marksUp ? surges * marksUp / Math.max(1e-9, N(I.pm) + N(I.pmp) + N(I.hm) + N(I.hmp)) : 0, limit = perMark > 5 ? 5 / perMark : 1;
  parts.mark = P(TI['Mark Surge'], 0.1) * limit * 7 * 713 * (1 - Math.exp(-60 * marksUp / 713)) * mixed * M('mark ability pollen') * abil;
  const hops = k => { let x = 0; for (let i = 0; i < k; i++) x += 1 + 0.1 * i; return x; }; // power per hop: estimate
  const both = count.cobalt && count.crimson, fires = P(I.bp, 0.1) + P(I.rp, 0.1);
  parts.pulse = ((both ? fires : P(I.bp, 0.1)) * hops(pulseB) + (both ? fires : P(I.rp, 0.1)) * hops(pulseR)) * 9 * 5 * mixed * M('pulse pollen') * abil;
  const beamG = giftedKinds.has('photon');
  parts.beam = N(TI.Beamstorm) * (25 + 2 * up) * 2 * 40 * V(1, beamG ? 1.5 : 1, 1) * abil; // 40 pollen left in a flower: estimate
  parts.other = (P(TI.Scratch, 1 / 7) * 7 * 12 + N(TI.Tornado) * (14 + buffs.haste) * 49 * 10 + N(TI.Fetch) * 1500 + lam[TI.Glitch] * 400) * mixed * abil;
  // Flowers run out of pollen, so doubling one ability gives less than double (estimate)
  for (const s in parts) { if (!parts[s]) delete parts[s]; else if (s !== 'gather' && s !== 'tool') { const x = parts[s] / mixed; parts[s] = mixed * (x > 100 ? 100 * (x / 100) ** K.fade : x); } }

  const cc = Math.min(0.95, crit / n + 0.03 * buffs.focus + A('critical chance')), cp = K.critPower + buffs.melody + A('critical power');
  const precision = count.precise ? stacks(N(I.tp) * ST.all3, 60, 10) : 0;
  const sc = Math.min(0.6, 0.02 + scrit / n + 0.02 * precision + A('super-crit chance')), scX = 1 + A('super-crit power');
  const critX = 1 + cc * cp * (1 + sc * scX), superShare = cc * sc * (1 + cp * (1 + scX)) / critX; // super-crits are always converted instantly

  // ---- Balloons: pollen under a balloon goes into the balloon, gets +20% and does not fill the bag ----
  const blue = ctx.col === 'b', balloons = (N(TI['Inflate Balloons']) + 4 * N(TI['Surprise Party'])) * (20 + 2 * up), under = balloons ? (1 - Math.exp(-0.14 * balloons)) * (blue ? 1 : 0.5) : 0;
  const swell = (1 + (blue ? 0.2 : 0.1)) * (1 + 0.05 * N(TI['Inflate Balloons']) * 25), aura = Math.min(1, balloons * 0.12) * (blue ? 1 : 0.5);
  if (parts.bubble && under) parts.bubble *= 1 + 0.5 * under * 0.3; // gold bubbles
  const all = M('pollen') * M('farmed field pollen') * starPollen * (1 + BLESSING.pollen * aura) * critX * (1 + buffs['baby love']) * (1 + buffs['bear morph']) * (1 + buffs.inspire) * (1 + 0.5 * buffs['pollen mark']);

  // ---- Instant conversion ----
  const inst = { gather: uni(['instant bee gather conversion', 'unique instant bee gather conversion']), bluebomb: uni([...bombIC, 'instant blue bomb conversion']), redbomb: uni([...bombIC, 'instant red bomb conversion']), buzzbomb: uni([...bombIC, 'instant buzz bomb conversion', 'unique instant buzz bomb conversion']),
    triangulate: uni(['unique instant triangulate conversion']), pulse: uni(['instant pulse conversion']), flame: Math.min(1, A('instant flame conversion') + (ctx.col === 'r' ? 0.5 * star : 0)), beam: beamG ? 1 : 0, mark: marksUp ? hmUp / (pmUp + hmUp) : 0, target: 0.5 * heat };
  const colourIC = share.r * uni(['instant red conversion', 'unique instant red conversion']) + share.b * Math.min(0.9, A('instant blue conversion') + 0.1 * sb + (ctx.col === 'b' ? 0.1 * star : 0)) + share.w * A('instant white conversion') + share.r * 0.1 * sr;
  const slow = (1 - Math.min(0.9, ic / n + A('instant conversion'))) * (1 - Math.min(0.9, A('unique instant conversion'))) * (1 - Math.min(0.9, colourIC)) * (1 - superShare);
  let pollen = 0, kept = 0;
  for (const s in parts) { parts[s] *= all; pollen += parts[s]; kept += parts[s] * Math.max(0.03, slow * (1 - (inst[s] ?? 0))); }
  const lobIC = Math.min(0.5, A('unique lob instant conversion')) * 0.2;
  kept *= 1 - lobIC;
  const balloon = kept * under * swell, bag0 = kept * (1 - under), total = pollen - kept + bag0 + balloon, instant = (pollen - kept) / total;

  // ---- Converting ----
  // In the field: Honey Marks give 2 links per stack, Precise Bees turn Flame Heat into conversion, Flame Fuel and gifted pulses convert too
  const rate = M('convert rate') * (ctx.col === 'r' ? 1 + star * (1 + 3 * grown / 2) : 1), hm = buffs['honey mark'];
  const inField = rate * conv * (2 * hm * (1 + 0.25 * hm) / n + 4 * (N(I.tp) * ST.stand * 0.5 * 0.5 * (1 + 9 * heat) + 0.1 * fuel * flameCount + (giftedKinds.has('cobalt') ? 0.25 * N(I.bp) * pulseB / n : 0) + (giftedKinds.has('crimson') ? 0.25 * N(I.rp) * pulseR / n : 0)));
  const hiveRate = M('convert rate at hive') * (1 + 5 * bloat), atHive = conv * rate * hiveRate, balloonRate = convBalloon * rate * hiveRate * M('hive balloon convert rate');
  const bag = bag0 / (1 + inField / K.convert / Math.max(1e-9, bag0));
  const hiveTime = K.convert * (bag / atHive + balloon / balloonRate), cap = capacity() * (1 + 5 * bloat);
  // Balloon Blessing grows with the pollen that reaches the hive balloon, so instant conversion costs stacks. ctx.bless belongs to the blue guide hive in this gear.
  const saved = balloon / (1 + hiveTime), bless = ctx.refSaved ? Math.min(100, ctx.bless * (saved / ctx.refSaved) ** K.blessPower) : guessBless;
  const walkTime = K.travel * ST.travel * bag / ((ctx.wear.bag + F('capacity')) * M('player movespeed') * (1 + 0.1 * buffs.haste) * cap * (1 + BLESSING.capacity * bless / 100));
  const field = 1 / (1 + hiveTime + walkTime);

  // ---- Honey ----
  const shine = (bag * shimmer / conv + balloon * shimmer / convBalloon) / Math.max(1e-9, bag + balloon); // Diamond Bees' bonus honey
  const hiveHoney = (bag + balloon) * M('honey at hive') * (1 + BLESSING.honey * bless / 100) * (1 + shine) + (bag0 - bag);
  const goo = lam[TI.Glob] ? (1 - Math.exp(-(N(TI.Glob) + N(TI['Gumdrop Barrage'])) * 10)) * Math.sqrt((giftedKinds.has('gummy') ? 100 : 70) / 200) * 0.4 * M('honey per goo') : 0;
  const honey = field * (hiveHoney + (pollen - kept) * (1 + A('honey from instant conversion')) + total * goo) * M('honey per pollen')
    * (1 + 0.05 * (M('honey from tokens') + BLESSING.tokens * aura)) * Math.max(0.1, 1 + guess / 100);
  return { honey, attack, capacity: cap, pollen, convert: atHive, ic: instant, crit: cc, field, hive: hiveTime * field, walk: walkTime * field, bless, shimmer: shine, guess, n, add, mul, flat, parts, buffs, balloon: balloon / total, saved, bloat, wearing };
}

const goalValue = (r, goal) => goal === 'attack' ? r.attack * (1 + r.honey) ** 0.1 : goal === 'capacity' ? r.capacity ** 3 * (1 + r.honey) ** 0.1 : r.honey;

/** Balloon Blessing stacks a blue guide hive usually holds (estimate): x100 takes 10 trillion pollen in the hive balloon */
export const BLESS = { none: 20, mid: 45, late: 80, end: 100 };

/** options: col 'r'|'b'|'w', goal 'honey'|'attack'|'capacity', combos boolean, style 'macro'|'active', lob 0-1 (share of lobbed tokens caught), bless 0-100 (Balloon Blessing stacks), gear 'none'|'mid'|'late'|'end', est {comboId: %} */
export function makeContext(options = {}) {
  const ctx = { col: 'b', goal: 'honey', combos: true, style: 'macro', lob: 0.1, bless: null, gear: 'late', own: {}, est: {}, ...options };
  ctx.bless ??= BLESS[ctx.gear];
  ctx.wear = gearFor(ctx.gear, ctx.col, ctx.own);
  ctx.refSaved = run(templateHive('b'), { ...ctx, col: 'b', refSaved: 0, extra: [], wear: gearFor(ctx.gear, 'b') }, []).saved; // typical gear, so better gear of your own earns more blessing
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
