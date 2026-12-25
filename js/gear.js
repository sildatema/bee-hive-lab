// What a player wears. Item stats, amulet ranges, badges and nectars come from the wiki (read 2026-12-25).
// Which item fits which stage is this tool's estimate, with average rolls, not perfect ones. `own` replaces any part with the player's real gear.
import { BEES } from './bees.js';
import { BEEQUIPS } from './beequips.js';
import { parseEffect } from './effects.js';

const NAME = { b: 'Blue', r: 'Red', w: 'White' };
export const GEAR = { none: 'No gear', mid: 'Mid game', late: 'Late game', end: 'End game' };
export const CASE = 15; // most beequips on one hive

/** Equipment by slot: name -> effects */
export const ITEMS = {
  mask: ['Mask', {
    'Helmet': ['+10% Pollen'], 'Propeller Hat': ['+15% Pollen', '+5% Bee Ability Rate'], "Beekeeper's Mask": ['+20% Pollen', '+20% Bee Gather Pollen', '+10% Bee Ability Rate'],
    'Honey Mask': ['+25% Pollen', '+25% Bee Gather Pollen', 'x1.25 Capacity', '+50% Honey From Tokens', '+80 Convert Amount', '+15% Bee Ability Rate'],
    'Bubble Mask': ['x1.5 Blue Pollen', 'x1.5 Capacity', 'x1.25 Blue Field Capacity', 'x1.25 Bubble Pollen', '+15% Bee Ability Rate'],
    'Fire Mask': ['x1.5 Red Pollen', '+15% Instant Red Conversion', 'x1.5 Capacity', '+50% Instant Flame Conversion', '+15% Bee Attack', '+15% Bee Ability Rate'],
    'Diamond Mask': ['x1.5 Blue Pollen', '+15% Instant Blue Conversion', '+25% Pollen', 'x3 Capacity', 'x1.5 Bubble Pollen', '+20% Bee Ability Rate'],
    'Demon Mask': ['x1.5 Red Pollen', '+25% Pollen', 'x1.5 Capacity', 'x1.5 Red Field Capacity', '+20% Instant Red Conversion', '+50% Instant Flame Conversion', 'x1.25 Flame Pollen', '+25% Bee Attack', '+20% Bee Ability Rate'],
    'Gummy Mask': ['x1.25 White Pollen', '+25% Pollen', 'x1.5 Capacity', 'x1.5 White Field Capacity', '+20% Bee Ability Rate'],
  }],
  bag: ['Bag', {
    'Pouch': ['+200 Capacity'], 'Jar': ['+750 Capacity'], 'Backpack': ['+3500 Capacity'], 'Canister': ['+10000 Capacity', '+30% Convert Rate'], 'Mega-Jug': ['+25000 Capacity', '+40% Convert Rate'],
    'Compressor': ['+50000 Capacity', '+55% Convert Rate'], 'Elite Barrel': ['+125000 Capacity', '+70% Convert Rate'], 'Port-O-Hive': ['+250000 Capacity', '+100% Convert Rate', '+5% Instant Conversion'],
    'Blue Port-O-Hive': ['+400000 Capacity', '+150% Convert Rate', '+10% Blue Convert Rate', '+10% Instant Blue Conversion', '+10% Blue Pollen'], 'Red Port-O-Hive': ['+400000 Capacity', '+150% Convert Rate', '+10% Red Convert Rate', '+10% Instant Red Conversion', '+10% Red Pollen'],
    'Porcelain Port-O-Hive': ['+600000 Capacity', '+250% Convert Rate', 'x1.25 Convert Rate At Hive', '+10% Instant Conversion', '+50% White Pollen'],
    'Coconut Canister': ['+1000000 Capacity', '+400% Convert Rate', 'x1.5 Convert Rate At Hive', '+10% Instant Conversion', '+10% Instant White Conversion', '+100% White Pollen'],
  }],
  left: ['Left guard', {
    'Bomber Guard': ['+15000 Capacity', '+5% White Pollen', '+15% Bomb Pollen'], 'Looker Guard': ['+15000 Capacity', '+1% Critical Chance', '+25% Critical Power'], 'Red Guard': ['+25000 Capacity', '+15% Red Pollen', '+1 Red Bee Attack'],
    'Elite Red Guard': ['+75000 Capacity', '+25% Red Pollen', '+5% Critical Chance', '+1 Red Bee Attack'], 'Riley Guard': ['+150000 Capacity', '+35% Red Pollen', '+8% Critical Chance', '+2 Red Bee Attack'],
    'Crimson Guard': ['+250000 Capacity', '+50% Red Pollen', '+20% Red Bomb Pollen', '+3 Red Bee Attack', '+10% Critical Chance'],
  }],
  right: ['Right guard', {
    'Brave Guard': ['+15000 Capacity', '+5% White Pollen', '+1 Colorless Bee Attack'], 'Hasty Guard': ['+15000 Capacity', '+1% Bee Movespeed', 'x1.1 Player Movespeed'], 'Blue Guard': ['+25000 Capacity', '+15% Blue Pollen', '+1 Blue Bee Attack'],
    'Elite Blue Guard': ['+75000 Capacity', '+25% Blue Pollen', '+50% Critical Power', '+1 Blue Bee Attack'], 'Bucko Guard': ['+150000 Capacity', '+35% Blue Pollen', '+75% Critical Power', '+2 Blue Bee Attack'],
    'Cobalt Guard': ['+250000 Capacity', '+50% Blue Pollen', '+20% Blue Bomb Pollen', '+3 Blue Bee Attack', '+100% Critical Power'],
  }],
  belt: ['Belt', {
    'Belt Pocket': ['+5000 Capacity', '+10 Convert Amount'], 'Belt Bag': ['+25000 Capacity', '+20 Convert Amount'], 'Mondo Belt Bag': ['+100000 Capacity', '+50 Convert Amount'],
    'Honeycomb Belt': ['+150000 Capacity', '+25% Capacity', '+75 Convert Amount', '+20% Buzz Bomb Pollen', '+50% Honey From Tokens', '+1 Colorless Bee Attack'],
    'Petal Belt': ['+250000 Capacity', '+50% Capacity', '+100 Convert Amount', '+75% Honey From Tokens', '+30% Buzz Bomb Pollen', '+1 Colorless Bee Attack'],
    'Coconut Belt': ['+350000 Capacity', '+75% Capacity', '+120 Convert Amount', '+100% Honey From Tokens', 'x1.1 Coconut Field Pollen', '+10% Gifted Bee Pollen', '+1 Bee Attack'],
  }],
  boots: ['Boots', {
    'Basic Boots': [], 'Hiking Boots': ['+1 Bee Attack'], "Beekeeper's Boots": ['+25% Bee Gather Pollen', '+1 Bee Attack'],
    'Coconut Clogs': ['+15% Pollen', 'x1.15 Coconut Field Pollen', '+25% Honey From Tokens', '+2 Bee Attack'], 'Gummy Boots': ['+20% Pollen', '+50% Honey From Tokens', '+3 Bee Attack'],
  }],
  tool: ['Tool', { // extra: how full Tide Blessing usually is, an estimate
    'Electro-Magnet': [], 'Scissors': [], 'Honey Dipper': [], 'Bubble Wand': [], 'Scythe': [], 'Golden Rake': [], 'Porcelain Dipper': [], 'Spark Staff': [], 'Petal Wand': [], 'Sticker-Seeker': [], 'Dark Scythe': [], 'Gummyballer': [],
    'Tide Popper': ['x1.15 Blue Pollen', 'x1.15 Honey From Tokens', 'x1.15 Convert Rate At Hive', 'x1.15 Bee Gather Pollen', 'x1.15 Tool Pollen'],
  }],
};
// Pollen per second of each tool in blue, red and white fields: patches x pollen x multiplier / swing time. Tide Popper includes its waves (estimate).
const TOOL = { 'Electro-Magnet': [72, 72, 72], 'Scissors': [60, 60, 60], 'Honey Dipper': [109, 109, 109], 'Bubble Wand': [240, 120, 120], 'Scythe': [104, 208, 104], 'Golden Rake': [239, 239, 239], 'Porcelain Dipper': [210, 210, 315],
  'Spark Staff': [216, 216, 216], 'Petal Wand': [634, 634, 634], 'Sticker-Seeker': [130, 130, 130], 'Dark Scythe': [871, 871, 871], 'Gummyballer': [652, 652, 652], 'Tide Popper': [417, 190, 230] };

/** Amulets: every stat this tool counts, with the lowest and highest roll of any tier. Stats such as Defense and Loot Luck do not change honey and are left out. */
const S3 = (a, b) => ['White', 'Red', 'Blue'].map(c => [`+#% ${c} Pollen`, a, b]), ZONES = (names, a, b) => names.map(n => [`+#% ${n} Pollen`, a, b]);
export const AMULETS = {
  star: ['Star Amulet', [['x# Capacity', 1.25, 2.5], ['x# Convert Rate', 1.05, 1.25], ['+#% Pollen', 5, 20], ...S3(15, 70), ['+#% Bee Gather Pollen', 15, 70], ['+#% Instant Conversion', 3, 12], ['+#% Bee Ability Rate', 1, 7], ['+#% Critical Chance', 1, 7]], ['Pop Star', 'Scorching Star', 'Gummy Star']],
  ant: ['Ant Amulet', [['+#% Convert Rate', 15, 110], ...S3(1, 30), ['+#% Pollen', 1, 5], ['+#% Critical Chance', 1, 3], ['+#% Critical Power', 5, 50], ['+# Bee Attack', 0, 1]]],
  king: ['King Beetle Amulet', [['+#% Convert Rate', 25, 100], ['+# Bee Attack', 0, 1], ['+# Blue Bee Attack', 0, 1], ['+# Red Bee Attack', 0, 1], ...ZONES(['Blue Flower Field', 'Bamboo Field', 'Mushroom Field', 'Strawberry Field', 'Clover Field'], 20, 100)]],
  stick: ['Stick Bug Amulet', [['+# Capacity', 25000, 300000], ['x# Convert Rate', 1.05, 1.25], ...S3(10, 30), ['+#% Pollen', 1, 10], ['+#% Tool Pollen', 1, 20], ['+#% Honey From Tokens', 20, 100], ['+#% Bomb Pollen', 5, 15], ['+#% Blue Bomb Pollen', 10, 30], ['+#% Red Bomb Pollen', 10, 30], ['+#% Buzz Bomb Pollen', 10, 30], ['+#% Bee Attack', 3, 10], ['+# Bee Attack', 1, 1], ['+# Blue Bee Attack', 1, 2], ['+# Red Bee Attack', 1, 2]]],
  moon: ['Moon Amulet', [['+# Capacity', 25000, 250000], ['+#% Pollen', 1, 5], ['+#% White Pollen', 20, 50], ['+#% Honey Per Pollen', 2, 8], ['+#% Instant Conversion', 1, 5], ['+#% Tool Pollen', 10, 20], ['+#% Bee Gather Pollen', 10, 25], ['+#% Pineapple Patch Pollen', 50, 150]]],
  cog: ['Cog Amulet', [['+# Capacity', 22500, 250000], ...S3(5, 30), ['+#% Pollen', 1, 10], ['+#% Bubble Pollen', 4, 30], ['+#% Flame Pollen', 4, 30], ['+#% Bee Gather Pollen', 4, 30], ['+#% Mark Ability Pollen', 8, 20], ['+#% Instant Blue Conversion', 1, 5], ['+#% Instant Red Conversion', 1, 5], ['+#% Instant White Conversion', 1, 5], ['+#% Super-Crit Power', 10, 25], ['+#% Honey From Tokens', 25, 75], ['+#% Ability Token Lifespan', 5, 10], ['+#% Bee Attack', 3, 15]]],
  shell: ['Shell Amulet', [['+#% Pollen', 1, 5], ['+#% White Pollen', 8, 40], ['+#% Tool Pollen', 1, 20], ['+#% Honey From Tokens', 10, 50], ['+# Convert Amount', 2, 25], ...ZONES(['Stump Field'], 10, 65), ...ZONES(['Cactus Field', 'Pineapple Patch', 'Pumpkin Patch', 'Dandelion Field', 'Clover Field', 'Spider Field', 'Sunflower Field'], 5, 30)]],
};
const STAR_OF = { b: 'Pop Star', r: 'Scorching Star', w: 'Gummy Star' };

/** Badges: stat and its value at Cub, Hotshot, Ace, Master and Grandmaster */
const five = x => [1, 2, 3, 4, 5].map(i => +(i * x).toFixed(2)), times = x => five(x).map(v => +(1 + v).toFixed(2));
export const TIERS = ['None', 'Cub', 'Hotshot', 'Ace', 'Master', 'Grandmaster'];
export const BADGES = {
  Honey: ['x# Convert Rate', times(0.3)], Quest: ['x# Capacity', times(0.25)], Battle: ['+#% Critical Power', [10, 20, 40, 70, 100]], Ability: ['+# Capacity', [25000, 50000, 100000, 150000, 250000]], Goo: ['+#% Honey Per Pollen', five(2)], Playtime: ['+#% Bee Movespeed', five(1)],
  'Sticker Stack': ['+#% Bee Gather Pollen', five(5)], 'Hive Combo': ['+#% Lob Pollen', five(10)], Sunflower: ['+#% Capacity', five(10)], Dandelion: ['+#% Honey At Hive', five(3)], Mushroom: ['+#% Instant Red Conversion', five(3)], 'Blue Flower': ['+#% Instant Blue Conversion', five(3)],
  Spider: ['+#% White Pollen', [10, 15, 20, 25, 30]], Strawberry: ['+#% Red Pollen', five(5)], Bamboo: ['+#% Blue Pollen', five(5)], Pineapple: ['+#% Instant White Conversion', five(3)], Pumpkin: ['x# Convert Rate At Hive', times(0.2)], Cactus: ['+#% Instant Conversion', five(1)],
  Rose: ['+#% Red Field Capacity', five(5)], 'Pine Tree': ['+#% Blue Field Capacity', five(5)], Stump: ['+#% Tool Pollen', five(5)], Coconut: ['x# White Pollen', times(0.04)], Pepper: ['+#% Flame Pollen', five(5)], 'Mountain Top': ['+#% Gifted Bee Pollen', five(1)],
};

/** Nectars from planters: strength is min + (max - min) x (hours / 24) ^ 0.7 */
const HPP = ['x# Honey Per Pollen', 1.01, 1.05];
export const NECTAR = {
  Comforting: [['x# Colorless Convert Rate', 1.2, 2], ['x# Blue Pollen', 1.1, 1.5], ['x# Convert Rate At Hive', 1.1, 2], HPP], Motivating: [['x# Convert Rate', 1.1, 1.5], ['x# Blue Pollen', 1.1, 1.5], ['+#% Bee Ability Rate', 1, 5], HPP],
  Satisfying: [['x# Red Convert Rate', 1.2, 2], ['x# White Pollen', 1.2, 2], ['x# Honey At Hive', 1.05, 1.5], HPP], Refreshing: [['x# Blue Convert Rate', 1.2, 2], ['x# Red Pollen', 1.1, 1.5], ['+#% Unique Instant Conversion', 5, 20], HPP],
  Invigorating: [['x# Convert Rate', 1.1, 1.5], ['x# Red Pollen', 1.1, 1.5], ['+#% Bee Attack', 2, 10], HPP],
};
const USED = { b: ['Comforting', 'Satisfying', 'Motivating'], r: ['Invigorating', 'Satisfying', 'Refreshing'], w: ['Satisfying', 'Motivating'] };
const strength = (min, max, hours) => min + (max - min) * (Math.min(24, hours) / 24) ** 0.7;
/** What filling each nectar to 24 hours adds on top of the hours you already have */
export const fullNectars = (col, hours = {}) => USED[col].filter(n => (hours[n] ?? 0) < 24).map(n => ({
  name: `${n} Nectar`, hours: hours[n] ?? 0, text: NECTAR[n].map(([t, a, b]) => `${fill(t, a)} to ${fill(t, b).split(' ')[0]} ${t.split(' ').slice(1).join(' ')}`.replace(/^(\S+) .*? to /, '$1 to ')).join(', '),
  add: NECTAR[n].map(([t, a, b]) => { const now = hours[n] ? strength(a, b, hours[n]) : t[0] === 'x' ? 1 : 0; return fill(t, +(t[0] === 'x' ? b / now : b - now).toFixed(3)); }) }));

/** Fields by colour. Bonuses for one field only count while you farm it. */
export const FIELDS = { b: ['Pine Tree Forest', 'Bamboo Field', 'Blue Flower Field', 'Stump Field'], r: ['Rose Field', 'Pepper Patch', 'Strawberry Field', 'Mushroom Field', 'Cactus Field'], w: ['Pumpkin Patch', 'Coconut Field', 'Pineapple Patch', 'Spider Field', 'Sunflower Field', 'Dandelion Field', 'Clover Field', 'Mountain Top Field'] };
export const fieldOf = (col, own = {}) => own.field?.[col] ?? FIELDS[col][0];

/** Stats you can add yourself for anything that is not in the lists */
export const EXTRA = [...S3(0, 500), ...['Pollen', 'Bee Gather Pollen', 'Bee Ability Pollen', 'Tool Pollen', 'Bomb Pollen', 'Bubble Pollen', 'Flame Pollen', 'Gifted Bee Pollen', 'Convert Rate', 'Convert Rate At Hive', 'Honey At Hive', 'Honey Per Pollen', 'Honey From Tokens', 'Instant Conversion', 'Instant Red Conversion', 'Instant Blue Conversion', 'Instant White Conversion', 'Capacity', 'Critical Chance', 'Critical Power', 'Super-Crit Chance', 'Super-Crit Power', 'Bee Ability Rate', 'Bee Movespeed', 'Bee Energy', 'Bee Attack', 'Mark Duration', 'Ability Token Lifespan'].map(s => [`+#% ${s}`, 0, 1000]),
  ...['Pollen', 'Red Pollen', 'Blue Pollen', 'White Pollen', 'Convert Rate', 'Convert Rate At Hive', 'Honey At Hive', 'Honey Per Pollen', 'Capacity'].map(s => [`x# ${s}`, 0.1, 20]), ['+# Capacity', 0, 1e7], ['+# Convert Amount', 0, 1e4], ['+# Bee Attack', 0, 100]];

export const fill = (tpl, v) => tpl[0] === '+' && v < 0 ? tpl.replace('+#', `-${-v}`) : tpl.replace('#', v);
/** For reading, not for the score: +200000 Capacity becomes +200,000 Capacity */
export const pretty = text => text.replace(/\d{4,}(?!\.)/, n => Number(n).toLocaleString('en-US'));
const lines = o => Object.entries(o).filter(([t, v]) => t.includes('#') && (t[0] === 'x' ? v !== 1 : v)).map(([t, v]) => fill(t, v));

// ---- Typical gear per stage ----
const BQ = { // which beequips: from guides, and only what a level 15 hive without mutations can wear
  mid: { b: { Thimble: 3, Beret: 2 }, r: { Thimble: 3, Thumbtack: 2 }, w: { Thimble: 3, 'Warm Scarf': 2 } },
  late: { b: { 'Candy Ring': 1, 'Camphor Lip Balm': 1, Pinecone: 2, 'Elf Cap': 2, Beret: 2, Thimble: 2 }, r: { 'Candy Ring': 1, 'Rose Headband': 1, 'Electric Candle': 3, Poinsettia: 2, 'Toy Horn': 1, Thimble: 2 }, w: { 'Candy Ring': 1, 'Snow Tiara': 1, 'Paper Angel': 2, 'Warm Scarf': 3, 'Elf Cap': 1, Thimble: 2 } },
  end: { b: { 'Candy Ring': 1, 'Camphor Lip Balm': 1, 'Snow Tiara': 1, Pinecone: 2, 'Elf Cap': 2, Beret: 2, 'Toy Drum': 2, 'Reindeer Antlers': 1, 'Bead Lizard': 1, 'Rose Headband': 1, Kazoo: 1 },
    r: { 'Candy Ring': 1, 'Rose Headband': 1, 'Festive Wreath': 1, 'Electric Candle': 3, Poinsettia: 2, 'Toy Horn': 2, 'Toy Drum': 2, 'Reindeer Antlers': 1, 'Elf Cap': 2 }, w: { 'Candy Ring': 1, 'Snow Tiara': 1, 'Paper Angel': 2, 'Warm Scarf': 3, 'Elf Cap': 2, 'Toy Drum': 2, 'Reindeer Antlers': 1, Poinsettia: 2, Kazoo: 1 } },
};
const AT = { mid: 3, late: 4, end: 5 };
/** A beequip with the average roll of a stage */
export const averageBeequip = (name, level = 'late') => { const at = AT[level] ?? 4, pick = rows => Object.fromEntries(rows.filter(r => r[0][0] === 'x' ? Math.abs(r[at] - 1) >= 0.005 : Math.abs(r[at]) >= 0.3 || r[0] === '+# Attack' && r[at] > 0.3).map(r => [r[0], r[at]])); return { n: name, h: pick(BEEQUIPS[name].hive), b: pick(BEEQUIPS[name].bee) }; };

export function typical(level, col) {
  if (!BQ[level]) return {};
  const C = NAME[col], blue = col === 'b', end = level === 'end', mid = level === 'mid', own = { b: 'Bubble', r: 'Flame', w: 'Bee Gather' }[col];
  // Amulets roll at random. Blue players keep rolls without instant conversion, other colours keep it.
  const fifth = (gather, ic) => blue ? { '+#% Bee Gather Pollen': gather } : { '+#% Instant Conversion': ic };
  const badge = (honey, other, field) => ({ Honey: honey, Quest: other, Battle: other, Ability: other, Goo: other, Playtime: other, 'Sticker Stack': other, Sunflower: field, Dandelion: field, Pumpkin: field, ...{ b: { 'Blue Flower': field, Bamboo: field, 'Pine Tree': field }, r: { Mushroom: field, Strawberry: field, Rose: field }, w: { Pineapple: field, Spider: field, Coconut: field } }[col] });
  const beequips = Object.entries(BQ[level][col]).flatMap(([n, k]) => Array.from({ length: k }, () => averageBeequip(n, level)));
  const nectar = Object.fromEntries((mid ? USED[col].slice(0, 1) : USED[col].slice(0, 3)).map(n => [n, 12]));
  if (mid) return { mask: { b: 'Bubble Mask', r: 'Fire Mask', w: 'Honey Mask' }[col], bag: 'Porcelain Port-O-Hive', left: 'Riley Guard', right: 'Bucko Guard', belt: 'Mondo Belt Bag', boots: "Beekeeper's Boots", tool: 'Porcelain Dipper',
    star: { 'x# Capacity': 2, [`+#% ${C} Pollen`]: 32, 'x# Convert Rate': 1.1, '+#% Pollen': 10, '+#% Bee Ability Rate': 3, ...fifth(32, 6) }, ant: { '+#% Convert Rate': 85, [`+#% ${C} Pollen`]: 17, '+#% Critical Power': 32 }, king: { '+#% Convert Rate': 60 },
    stick: { '+# Capacity': 150000, 'x# Convert Rate': 1.17, [`+#% ${C} Pollen`]: 22, '+#% Honey From Tokens': 70 }, moon: { '+# Capacity': 100000, '+#% Bee Gather Pollen': 17 }, badges: badge(2, 2, 1), nectar, beequips };
  return { mask: { b: 'Diamond Mask', r: 'Demon Mask', w: 'Gummy Mask' }[col], bag: 'Coconut Canister', left: 'Crimson Guard', right: 'Cobalt Guard', belt: end ? 'Coconut Belt' : 'Petal Belt', boots: end ? 'Gummy Boots' : 'Coconut Clogs', tool: end ? { b: 'Tide Popper', r: 'Dark Scythe', w: 'Gummyballer' }[col] : 'Petal Wand',
    star: { 'x# Capacity': 2.5, [`+#% ${C} Pollen`]: end ? 58 : 43, 'x# Convert Rate': end ? 1.2 : 1.15, '+#% Pollen': end ? 17 : 13, '+#% Bee Ability Rate': end ? 6 : 4, ...fifth(end ? 58 : 43, end ? 10 : 8), [STAR_OF[col]]: 1 },
    ant: { '+#% Convert Rate': 100, [`+#% ${C} Pollen`]: 25, '+#% Critical Power': 42, '+#% Critical Chance': 2 }, king: { '+#% Convert Rate': end ? 80 : 65 }, stick: { '+# Capacity': 200000, 'x# Convert Rate': 1.22, [`+#% ${C} Pollen`]: 27, '+#% Honey From Tokens': 90 }, moon: { '+# Capacity': 150000, '+#% Pollen': 3 },
    ...(end ? { cog: { '+# Capacity': 200000, [`+#% ${C} Pollen`]: 27, [`+#% ${own} Pollen`]: 27 } } : {}), badges: end ? badge(5, 4, 3) : badge(4, 3, 2), nectar, beequips };
}

// ---- What the score needs ----
const statsOf = (effects, field) => effects.map(parseEffect).map(p => {
  const z = p.stat.match(/^(.+ (?:field|patch|forest)) (pollen|capacity)$/);
  return !z || /^(red|blue|white) field$/.test(z[1]) ? p : z[1] === field.toLowerCase() ? { ...p, stat: `farmed field ${z[2]}` } : null;
}).filter(Boolean);
const canWear = (q, b) => { const n = q.need; return !(n.types && !n.types.includes(b.id) || n.rar && !n.rar.includes(b.rar) || n.col && n.col !== b.col || n.token && !b.tokens.some(t => t.replace('★', '').includes(n.token))); };
const onBee = b => { const g = (t, d) => b[t] ?? d; return { ca: g('+# Convert Amount', 0), caX: g('x# Convert Rate', 1) * g('x# Convert Rate At Hive', 1), ga: g('+# Gather Amount', 0), gaX: g('x# Gather Amount', 1), gb: g('x# Blue Gather Amount', 1), gr: g('x# Red Gather Amount', 1), gw: g('x# White Gather Amount', 1),
  nrg: g('+# Energy', 0), nrgX: g('x# Energy', 1), rate: g('x# Ability Rate', 1), abil: g('x# Ability Pollen', 1), atk: g('+# Attack', 0), atkX: g('x# Attack', 1), crit: g('+#% Critical Chance', 0) / 100, scrit: g('+#% Super-Crit Chance', 0) / 100, spd: g('+# Movespeed', 0), spdX: g('x# Movespeed', 1), ic: g('+#% Instant Conversion', 0) / 100 }; };
const equipped = (e, field) => {
  const q = BEEQUIPS[e.n], mod = onBee(e.b), fit = new Float64Array(BEES.length);
  // The best bee for it: the one that converts most for a convert beequip, gathers most for a gather beequip, needs least energy when it costs energy
  BEES.forEach((b, i) => { if (canWear(q, b)) fit[i] = 1 + (mod.nrgX < 0.9 ? 0.02 * (b.nrg === Infinity ? 100 : b.nrg) - 0.01 * b.ga : mod.caX > 1.02 || mod.ca ? b.ca / b.ct / 100 : b.ga / b.gt); });
  return { name: e.n, lvl: q.lvl, gifted: q.need.gifted, mut: q.need.mut, fit, few: fit.filter(Boolean).length, stats: statsOf(lines(e.h), field), mod };
};
/** Everything worn: { tool, bag, star, items: [[name, ...effects]], stats, beequips, nectar, field, slots } */
export function gearFor(level, col, own = {}) {
  const t = typical(level, col), at = k => own[k] ?? t[k], field = fieldOf(col, own), items = [];
  for (const k in ITEMS) if (at(k)) items.push([at(k), ...ITEMS[k][1][at(k)]]);
  for (const k in AMULETS) if (at(k) && Object.keys(at(k)).length) items.push([AMULETS[k][0], ...lines(at(k))]);
  const badges = Object.entries(at('badges') ?? {}).filter(([, n]) => n), nectar = at('nectar') ?? {};
  if (badges.length) items.push(['Badges', ...badges.map(([b, n]) => fill(BADGES[b][0], BADGES[b][1][n - 1]))]);
  for (const n in nectar) if (nectar[n]) items.push([`${n} Nectar, ${nectar[n]} hours`, ...NECTAR[n].map(([s, a, b]) => fill(s, +strength(a, b, nectar[n]).toFixed(2)))]);
  if (own.extra?.length) items.push(['Other', ...own.extra.map(e => fill(e.t, e.v))]);
  const list = at('beequips') ?? [];
  return { tool: at('tool') ? TOOL[at('tool')]['brw'.indexOf(col)] : 100, bag: at('bag') ? 0 : 6e5, star: Boolean(at('star')?.[STAR_OF[col]]), items, stats: statsOf(items.flatMap(([, ...e]) => e), field), nectar, field,
    beequips: list.map((e, i) => ({ ...equipped(e, field), i })).sort((a, b) => a.few - b.few), list };
}

/** Keeps only what this tool knows, so an old or damaged save can never break the page */
export function cleanOwn(o) {
  const out = {}, obj = v => v && typeof v === 'object' && !Array.isArray(v), vals = (v, ok) => Object.fromEntries(Object.entries(obj(v) ? v : {}).filter(([k, x]) => ok(k) && Number.isFinite(x) && Math.abs(x) <= 1e7));
  if (!obj(o)) return out;
  for (const k in ITEMS) if (o[k] === '' || Object.hasOwn(ITEMS[k][1], o[k])) out[k] = o[k];
  for (const k in AMULETS) if (obj(o[k])) out[k] = vals(o[k], t => AMULETS[k][1].some(s => s[0] === t) || AMULETS[k][2]?.includes(t));
  if (obj(o.badges)) out.badges = Object.fromEntries(Object.entries(o.badges).filter(([k, v]) => Object.hasOwn(BADGES, k) && Number.isInteger(v) && v >= 0 && v <= 5));
  if (obj(o.nectar)) out.nectar = Object.fromEntries(Object.entries(vals(o.nectar, k => Object.hasOwn(NECTAR, k))).map(([k, v]) => [k, Math.min(24, Math.max(0, v))]));
  if (Array.isArray(o.beequips)) { const n = {}; out.beequips = o.beequips.filter(e => obj(e) && Object.hasOwn(BEEQUIPS, e.n) && (n[e.n] = (n[e.n] ?? 0) + 1) <= BEEQUIPS[e.n].limit).slice(0, CASE).map(e => ({ n: e.n, h: vals(e.h, t => BEEQUIPS[e.n].hive.some(r => r[0] === t)), b: vals(e.b, t => BEEQUIPS[e.n].bee.some(r => r[0] === t)) })); }
  if (Array.isArray(o.extra)) out.extra = o.extra.filter(e => obj(e) && EXTRA.some(x => x[0] === e.t) && Number.isFinite(e.v) && Math.abs(e.v) <= 1e7).slice(0, 40).map(({ t, v }) => ({ t, v }));
  if (obj(o.field)) out.field = Object.fromEntries(Object.entries(o.field).filter(([c, f]) => Object.hasOwn(FIELDS, c) && FIELDS[c].includes(f)));
  return out;
}
