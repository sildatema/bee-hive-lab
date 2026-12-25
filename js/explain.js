// Explains a hive by taking parts away and scoring it again, and ranks boosts by scoring the hive with each one active.
import { BEE } from './bees.js';
import { fullNectars } from './gear.js';
import { COMBO } from './match.js';
import { evaluate, hasGuess } from './score.js';
import { parseEffect } from './effects.js';
import { grantRule, tokenRule, gatherRule, TOKEN_NAMES } from './tokens.js';

const pc = v => `${Math.round(v * 100)}%`;
const metric = (r, goal) => goal === 'attack' ? r.attack : goal === 'capacity' ? r.capacity : r.honey;
const WORD = { honey: 'honey score', attack: 'attack', capacity: 'capacity' };

const ROLE = {
  buoyant: (r, ctx) => ctx.col === 'b' ? `They fill balloons, which hold pollen without filling your bag, and they convert balloons three times as fast as normal. A full balloon gives Balloon Blessing, about ×${Math.round(r.bless)} with this many: that is ×${(1 + 0.03 * r.bless).toFixed(1)} capacity and ×${(1 + 0.015 * r.bless).toFixed(2)} honey at the hive.` : 'They add capacity and balloons, though blue balloons fill slowly in this field.',
  diamond: r => `They convert far more per second than other bees, and Shimmering Honey adds bonus honey to what they convert at the hive (25%, +2.5% per level, doubled if gifted). In this hive that is about +${Math.round(r.shimmer * 100)}% honey at the hive. They also make Blue Boosts.`,
  tadpole: r => `They make bubbles, which get +15% pollen for each kind of gifted blue bee. Gifted ones also make Baby Love (×2 pollen for 30 seconds): in this hive it runs about ${pc(r.buffs['baby love'])} of the time.`,
  spicy: () => 'They cover the field in flames, the main pollen source of a red hive, and help Precise Bees.',
  precise: (r, ctx) => `Their target shots collect pollen based on their attack, up to ×4 near flames, and make Focus tokens.${ctx.style === 'macro' ? ' A macro misses many targets, so they count for less here.' : ''}`,
  vector: () => 'Their marks and triangles collect pollen in every field colour.',
  fuzzy: () => 'They carry very large loads of pollen and drop fuzz bombs, which need no aiming.',
  demon: () => 'They carry a lot of pollen, leave a flame on most flowers they visit, convert some pollen instantly, and complete strong combos.',
  lion: () => 'They have the most attack of all bees, drop bombs, and complete strong combos.',
  music: r => `Token Link collects tokens you do not walk over, and Melody (+100% crit power) runs about ${pc(r.buffs.melody)} of the time.`,
  honey: () => 'They convert quickly, and their Honey Marks convert pollen while you are still collecting.',
  shocked: r => `Token Link collects tokens you do not walk over, and Haste (about ${Math.round(r.buffs.haste)} stacks here) makes you walk faster.`,
  baby: r => `Baby Love doubles all pollen for 30 seconds: in this hive it runs about ${pc(r.buffs['baby love'])} of the time.`,
  brave: () => 'They have high attack for a rare bee, and each combo that adds flat attack helps them.',
  bumble: () => 'They complete capacity combos, and one gifted Bumble gives ×1.1 capacity.',
};
const role = (id, r, ctx) => ROLE[id]?.(r, ctx) ?? (BEE[id].tokens.length ? `They bring ${BEE[id].tokens.map(t => t.replace('★ ', '')).join(' and ')}.` : 'They mainly add their gifted hive bonus and complete combos.');

const REASONS = [
  [/instant/, 'more pollen turned into honey on the spot, so there is less to convert at the hive'],
  [/convert rate/, 'less time standing at the hive'],
  [/capacity/, 'a bigger bag, so fewer trips'],
  [/attack/, 'stronger bees against mobs'],
  [/honey/, 'more honey from the same pollen'],
  [/crit/, 'bigger and more frequent crits'],
  [/pollen|collector/, 'more pollen while collecting'],
];
export function comboReason(id) {
  const why = p => p && p.v > 0 && !(p.op === 'mul' && p.v < 1) ? REASONS.find(([re]) => re.test(p.stat))?.[1] : null, first = [], rest = [];
  for (const text of COMBO[id].effects) {
    const g = grantRule(text), r = tokenRule(text) ?? gatherRule(text);
    if (g) { const w = why(parseEffect(g.text)); if (w) first.push(`${w} whenever ${g.buff} is active${g.stack ? ', growing with each stack' : ''}`); }
    else if (r) first.push(`extra ${TOKEN_NAMES[Array.isArray(r.to) ? r.to[0] : r.to]} tokens`);
    else { const w = why(parseEffect(text)); if (w) rest.push(w); }
  }
  return [...new Set([...first, ...rest])].slice(0, 2).join('; also ') || 'its triggered effect, which is a guess in this model';
}

/** Returns [{title, text, loss}]; loss is the share of the goal that disappears without that part. */
export function explain(cells, ctx, before = null) {
  const r = evaluate(cells, ctx), goal = ctx.goal, full = metric(r, goal), out = [];
  if (!r.n) return out;
  const plain = { ...ctx, combos: false }, bare = metric(evaluate(cells, plain), goal), count = {};
  for (const c of cells) if (c) count[c.b] = (count[c.b] ?? 0) + 1;
  const without = test => 1 - metric(evaluate(cells.map(c => c && test(c.b) ? { ...c, b: 'stubborn', g: false, m: '' } : c), plain), goal) / bare;
  const core = Object.keys(count).filter(b => count[b] >= 3 && b !== 'stubborn').map(b => ({ b, loss: without(x => x === b) })).filter(x => x.loss > 0.01).sort((a, b) => b.loss - a.loss).slice(0, 4);
  for (const { b, loss } of core) out.push({ title: `${count[b]} ${BEE[b].name} Bees`, text: role(b, r, ctx), loss });
  const few = Object.keys(count).filter(b => count[b] < 3 && b !== 'stubborn');
  if (few.length >= 4) out.push({ title: `${few.length} kinds of support bees`, text: 'A gifted hive bonus counts once per kind, and buffs such as Focus and Melody have a maximum. One or two of many kinds beats many of the same.', loss: without(b => count[b] < 3) });
  const combos = r.active.map(a => ({ id: a.id, loss: 1 - metric(evaluate(cells, ctx, r.active.filter(x => x.id !== a.id)), goal) / full })).filter(x => x.loss > 0.004).sort((a, b) => b.loss - a.loss).slice(0, 3);
  for (const { id, loss } of combos) out.push({ title: COMBO[id].name, text: `Gives ${comboReason(id)}.`, loss });
  if (goal === 'honey') {
    const top = Math.max(r.hive, r.field, r.walk), best = bestStat(cells, ctx), tip = ` Of the stats on gear, ${best.name.toLowerCase()} would help this hive most.`;
    out.push({ title: 'What holds it back', text: top === r.hive ? `Converting takes ${pc(r.hive)} of the time, more than anything else.${tip}`
      : top === r.walk ? `Walking takes ${pc(r.walk)} of the time, because the bag fills quickly.${tip}` : `Collecting already takes ${pc(r.field)} of the time, so converting keeps up well.${tip}` });
  }
  const trade = [];
  if (before?.n) for (const [name, a, b] of [['honey score', before.honey, r.honey], ['attack', before.attack, r.attack], ['capacity', before.capacity, r.capacity], ['convert rate', before.convert, r.convert], ['Balloon Blessing', before.bless, r.bless]]) if (a > 0 && b / a < 0.95) trade.push(`${pc(1 - b / a)} less ${name}`);
  if (r.active.length) trade.push('moving any outlined bee breaks its combo');
  if (r.guess >= 2 && r.active.some(a => hasGuess(a.id))) trade.push(`about ${Math.round(r.guess)}% of the ${WORD.honey} comes from guessed combo effects`);
  if (trade.length) out.push({ title: 'Trade-offs', text: `${trade.join('; ')}.`.replace(/^./, x => x.toUpperCase()) });
  return out;
}

const NAME = { b: 'Blue', r: 'Red', w: 'White' };
/** Item numbers from the wiki, read 2026-12-25 */
export const boosts = (col, hours = {}) => [
  { name: col === 'w' ? 'Field Booster (Mountain Top)' : `${NAME[col]} Field Booster`, time: '15 min, free every 45 min', add: ['x2 Pollen'], note: `+100% pollen or more in a random ${col === 'w' ? '' : `${NAME[col].toLowerCase()} `}field. Only counts in the field it picks.` },
  ...(col === 'w' ? [] : [{ name: `${NAME[col]} Extract`, time: '10 min', add: [`x1.25 ${NAME[col]} Pollen`] }]),
  ...fullNectars(col, hours).map(n => ({ name: `${n.name} (full)`, time: 'up to 24 hours, from planters', add: n.add, note: `${n.text}.${n.hours ? ` The gain is for filling it from ${n.hours} to 24 hours.` : ''}` })),
  { name: 'Enzymes', time: '10 min', add: ['x1.25 Convert Rate', '+10% Instant Conversion'] },
  { name: 'Tropical Drink', time: '10 min', add: ['x1.25 White Pollen', '+5% Critical Chance', '+10% Instant Conversion'] },
  { name: 'Glue', time: '10 min', add: ['x1.25 Bee Gather Pollen', 'x1.25 Tool Pollen'] },
  { name: 'Oil', time: '10 min', add: ['x1.2 Bee Movespeed', 'x1.2 Player Movespeed'] },
  { name: 'Purple Potion', time: '15 min', rare: true, add: ['x1.25 Capacity', 'x1.25 Convert Rate At Hive', 'x1.5 Red Pollen', 'x1.5 Blue Pollen', 'x1.3 Bee Gather Pollen', 'x1.3 Tool Pollen'], note: 'Replaces Extracts and Glue.' },
  { name: 'Super Smoothie', time: '20 min', rare: true, add: ['x1.5 Capacity', 'x1.6 Red Pollen', 'x1.6 Blue Pollen', 'x1.6 White Pollen', 'x1.4 Bee Gather Pollen', 'x1.4 Tool Pollen', 'x1.5 Convert Rate', 'x1.5 Convert Rate At Hive', '+20% Instant Conversion', '+1% Super-Crit Chance', '+6% Critical Chance', 'x1.25 Bee Movespeed', 'x1.25 Player Movespeed'], note: 'Replaces every other item in this list except field boosts and nectar.' },
];
export function rankBoosts(cells, ctx) {
  const base = evaluate(cells, ctx).honey;
  return base ? boosts(ctx.col, ctx.wear.nectar).map(b => ({ ...b, gain: evaluate(cells, { ...ctx, extra: b.add }).honey / base - 1 })).sort((a, b) => b.gain - a.gain) : [];
}
/** The best stat to look for. Blue hives never get instant conversion advice: that pollen skips the balloon, Balloon Blessing and every bonus at the hive. */
export const bestStat = (cells, ctx) => rankStats(cells, ctx).find(s => !(ctx.col === 'b' && s.name === 'Instant conversion'));
/** What +20% of each stat would do: a guide for beequips, amulets and gear */
export function rankStats(cells, ctx) {
  const base = evaluate(cells, ctx).honey, c = NAME[ctx.col];
  const list = [[`${c} pollen`, `x1.2 ${c} Pollen`], ['Capacity', 'x1.2 Capacity'], ['Convert rate', 'x1.2 Convert Rate'], ['Instant conversion', '+20% Instant Conversion'], ['Critical power', '+20% Critical Power'], ['Bee ability pollen', 'x1.2 Bee Ability Pollen'], ['Bee gather pollen', 'x1.2 Bee Gather Pollen'], ['Bomb pollen', 'x1.2 Bomb Pollen'], ...(ctx.col === 'b' ? [['Bubble pollen', 'x1.2 Bubble Pollen']] : ctx.col === 'r' ? [['Flame pollen', 'x1.2 Flame Pollen']] : [])];
  return base ? list.map(([name, e]) => ({ name, gain: evaluate(cells, { ...ctx, extra: [e] }).honey / base - 1 })).sort((a, b) => b.gain - a.gain) : [];
}
/** Gain from raising Balloon Blessing by 10 stacks; null when the hive does not live from it */
export function blessingGain(cells, ctx) {
  const r = evaluate(cells, ctx);
  return ctx.col !== 'b' || r.bless < 1 || ctx.bless > 90 ? null : evaluate(cells, { ...ctx, bless: ctx.bless + 10 }).honey / r.honey - 1;
}
