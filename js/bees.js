// Stats: Bee Swarm Simulator Wiki (CC BY-SA), read 2026-12-25.
// Row: name, colour, rarity, pollen, seconds, honey, seconds, attack, energy, speed, gifted hive bonus, abilities, extra
// `ab` (ability pollen) and `sup` (support strength) are ESTIMATES made for this tool, not game data.
const B = (name, col, rar, ga, gt, ca, ct, atk, nrg, spd, gift, tokens, ab = {}, sup = {}, extra = {}) =>
  ({ id: name.toLowerCase(), name, col, rar, ga, gt, ca, ct, atk, nrg, spd, gift, tokens, ab, sup, crit: 0, ic: 0, ...extra });

export const BEES = [
  B('Basic', 'w', 'common', 10, 4, 80, 4, 1, 20, 14, 'x1.2 Pollen', []),
  B('Bomber', 'w', 'rare', 10, 4, 120, 4, 2, 20, 15.4, 'x1.1 Bomb Pollen', ['Buzz Bomb'], { buzzbomb: 3 }),
  B('Brave', 'w', 'rare', 10, 4, 200, 4, 6, 30, 16.8, '+1 Bee Attack', []),
  B('Bumble', 'b', 'rare', 18, 4, 80, 4, 1, 40, 10.5, 'x1.1 Capacity', ['Blue Bomb'], { bluebomb: 3 }),
  B('Cool', 'b', 'rare', 10, 3, 120, 4, 2, 20, 14, 'x1.1 Blue Pollen', ['Blue Boost'], {}, { blueboost: 1 }),
  B('Hasty', 'w', 'rare', 10, 3, 80, 3, 1, 20, 19.6, '+15% Player Movespeed', ['Haste'], {}, { haste: 1 }),
  B('Looker', 'w', 'rare', 13, 4, 160, 4, 1, 20, 14, '+25% Critical Power', ['Focus'], {}, { focus: 1 }, { crit: 0.05 }),
  B('Rad', 'r', 'rare', 13, 4, 80, 3, 1, 20, 14, 'x1.1 Red Pollen', ['Red Boost'], {}, { redboost: 1 }),
  B('Rascal', 'r', 'rare', 10, 4, 80, 4, 3, 20, 16.1, 'x1.25 Red Bomb Pollen', ['Red Bomb'], { redbomb: 3 }),
  B('Stubborn', 'w', 'rare', 10, 4, 80, 3, 2, 20, 11.9, '+15% Ability Token Lifespan', []),
  B('Bubble', 'b', 'epic', 10, 4, 160, 4, 3, 20, 16.1, 'x1.25 Bubble Pollen', ['Blue Bomb'], { bluebomb: 4 }),
  B('Bucko', 'b', 'epic', 17, 4, 80, 3, 5, 30, 15.4, '+20% Blue Field Capacity', ['Blue Boost'], {}, { blueboost: 1 }),
  B('Commander', 'w', 'epic', 15, 4, 80, 4, 4, 30, 14, '+3% Critical Chance', ['Focus', 'Buzz Bomb'], { buzzbomb: 3 }, { focus: 1 }, { crit: 0.05 }),
  B('Demo', 'w', 'epic', 10, 4, 330, 4, 3, 20, 16.8, 'x1.25 Buzz Bomb Pollen', ['Buzz Bomb+'], { buzzbomb: 5 }),
  B('Exhausted', 'w', 'epic', 10, 4.6, 240, 4, 2, Infinity, 10.5, '+20% White Field Capacity', ['Buzz Bomb', 'Token Link'], { buzzbomb: 3 }, { link: 1 }),
  B('Fire', 'r', 'epic', 10, 4, 80, 4, 4, 25, 11.2, 'x1.25 Flame Pollen', ['Red Bomb+'], { redbomb: 4, flame: 3 }),
  B('Frosty', 'b', 'epic', 10, 4, 80, 4, 1, 25, 11.2, 'x1.25 Blue Bomb Pollen', ['Blue Boost', 'Blue Bomb+'], { bluebomb: 5 }, { blueboost: 0.7 }),
  B('Honey', 'w', 'epic', 10, 4, 360, 2, 2, 20, 14, 'x1.5 Honey From Tokens', ['Honey Gift'], {}, { gift: 1 }),
  B('Rage', 'r', 'epic', 10, 4, 80, 4, 5, 20, 15.4, '+10% Bee Attack', ['Rage', 'Token Link'], {}, { rage: 1, link: 1 }),
  B('Riley', 'r', 'epic', 10, 2, 140, 4, 5, 25, 15.4, '+20% Red Field Capacity', ['Red Boost'], {}, { redboost: 1 }),
  B('Shocked', 'w', 'epic', 10, 4, 80, 2, 2, 20, 19.6, 'x1.1 White Pollen', ['Haste', 'Token Link'], {}, { haste: 1, link: 1 }),
  B('Baby', 'w', 'legendary', 10, 5, 80, 5, 0, 15, 10.5, '+25% Loot Luck', ['Baby Love'], {}, { love: 1 }),
  B('Carpenter', 'w', 'legendary', 10, 3, 120, 4, 5, 25, 11.2, 'x1.25 Tool Pollen', ['Honey Mark+', 'Pollen Mark'], { mark: 4 }, { honeymark: 1, pollenmark: 1 }),
  B('Demon', 'r', 'legendary', 35, 4, 60, 4, 8, 20, 10.5, '+20% Instant Bomb Conversion', ['Red Bomb', 'Red Bomb+'], { redbomb: 6 }, {}, { ic: 0.1 }),
  B('Diamond', 'b', 'legendary', 10, 4, 1000, 4, 1, 20, 14, 'x1.2 Convert Rate', ['Blue Boost', 'Honey Gift+'], {}, { blueboost: 0.7, gift: 0.7 }),
  B('Lion', 'w', 'legendary', 20, 4, 160, 2, 10, 60, 19.6, '+5% Gifted Bee Pollen', ['Buzz Bomb+'], { buzzbomb: 5 }),
  B('Music', 'w', 'legendary', 16, 4, 240, 4, 1, 20, 16.1, '+25% Bee Gather Pollen', ['Melody', 'Focus', 'Token Link'], {}, { melody: 1, focus: 0.7, link: 1 }),
  B('Ninja', 'b', 'legendary', 10, 2, 80, 2, 4, 20, 21, '+5% Bee Movespeed', ['Haste', 'Blue Bomb+'], { bluebomb: 5 }, { haste: 1 }, { crit: 0.1 }),
  B('Shy', 'r', 'legendary', 10, 2, 320, 4, 2, 40, 18.2, '+5% Bee Ability Pollen', ['Red Boost', 'Red Bomb'], { redbomb: 4 }, { redboost: 0.7 }),
  B('Buoyant', 'b', 'mythic', 15, 5, 150, 3, 4, 60, 14, 'x1.2 Capacity', ['Blue Bomb', 'Inflate Balloons', '★ Surprise Party'], { balloon: 26, bluebomb: 4 }),
  B('Fuzzy', 'w', 'mythic', 100, 6, 40, 6, 3, 50, 11.9, 'x1.1 Bomb Power', ['Fuzz Bombs', 'Buzz Bomb+', '★ Pollen Haze'], { buzzbomb: 7 }),
  B('Precise', 'r', 'mythic', 20, 4, 80, 4, 8, 40, 11.2, '+3% Super-Crit Chance', ['Target Practice'], { target: 25 }, { focus: 0.3 }, { crit: 0.05, scrit: 0.03 }),
  B('Spicy', 'r', 'mythic', 14, 4, 300, 2, 5, 20, 14, '+25% Flame Duration', ['Inferno', 'Rage', '★ Flame Fuel'], { flame: 28 }, { rage: 0.5 }),
  B('Tadpole', 'b', 'mythic', 10, 6, 120, 4, 1, 10, 11.2, '+25% Bubble Duration', ['Blue Boost', 'Summon Frog', '★ Baby Love'], { bubble: 42 }, { blueboost: 0.5, love: 0.2 }),
  B('Vector', 'w', 'mythic', 18, 4, 144, 2.72, 5, 45.6, 16.24, '+15% Mark Duration', ['Pollen Mark+', 'Triangulate', '★ Mark Surge'], { mark: 9, triangulate: 13 }, { pollenmark: 0.15 }),
  B('Bear', 'w', 'event', 15, 2, 200, 2, 5, 35, 14, '+10% Pollen', ['Bear Morph'], {}, { morph: 1 }),
  B('Cobalt', 'b', 'event', 10, 4, 140, 3, 7, 35, 18.2, '+15% Instant Blue Conversion', ['Blue Pulse', 'Blue Bomb Sync'], { pulse: 9 }, { bluesync: 1 }, { crit: 0.05, ic: 0.1 }),
  B('Crimson', 'r', 'event', 10, 4, 140, 3, 7, 35, 18.2, '+15% Instant Red Conversion', ['Red Pulse', 'Red Bomb Sync'], { pulse: 9 }, { redsync: 1 }, { crit: 0.05, ic: 0.1 }),
  // Digital and Tabby grow over time. Half of their maximum growth is assumed.
  B('Digital', 'w', 'event', 72, 4, 580, 4, 8, 20, 11.9, '+1% Bee Ability Pollen', ['Glitch', 'Mind Hack', '★ Map Corruption'], {}, { glitch: 1 }, { crit: 0.1, giftText: '+1% Ability Duplication Chance' }),
  B('Festive', 'r', 'event', 40, 4, 150, 1, 1, 20, 16.1, 'x1.25 Convert Rate at Hive', ['Festive Gift', 'Honey Mark', 'Red Bomb+'], { redbomb: 5 }, { honeymark: 0.7 }),
  B('Gummy', 'w', 'event', 10, 4, 700, 4, 3, 50, 14, '+5% Honey Per Pollen', ['Gumdrop Barrage', 'Glob'], { goo: 10 }),
  B('Photon', 'w', 'event', 20, 2, 240, 2, 4, Infinity, 21, '+5% Instant Conversion', ['Beamstorm', 'Haste'], { beam: 10 }, { haste: 1 }, { ic: 0.2 }),
  B('Puppy', 'w', 'event', 25, 4, 280, 4, 2, 40, 16.1, '+20% Bond from Treats', ['Fetch', 'Puppy Love'], {}, { fetch: 1 }),
  B('Tabby', 'w', 'event', 60, 4, 1000, 3, 4, 28, 16.1, '+50% Critical Power', ['Scratch', 'Tabby Love'], { beam: 5 }, { tabby: 1 }),
  B('Vicious', 'b', 'event', 10, 4, 80, 4, 9, 50, 17.5, '-15% Mob Respawn Time', ['Impale', 'Blue Bomb+'], { bluebomb: 5 }),
  B('Windy', 'w', 'event', 10, 3, 180, 2, 4, 20, 19.6, '+15% Instant White Conversion', ['White Boost', 'Rain Cloud', 'Tornado'], { beam: 7 }, { whiteboost: 1 }),
];
// Order matters: share links store a bee's position in this list. Only ever add at the end.
export const BEE = Object.fromEntries(BEES.map(b => [b.id, b]));

// Mutation strengths are the middle of the wiki's range at level 25. Ranges depend on level and luck.
export const MUTATIONS = {
  conv: { name: 'Convert Amount', short: 'CON', color: '#feca41', v: 1.2 },
  atk: { name: 'Attack', short: 'ATK', color: '#e83a36', v: 1.12 },
  gath: { name: 'Gather Amount', short: 'GTH', color: '#a9dc52', v: 1.2 },
  nrg: { name: 'Energy', short: 'NRG', color: '#b98f55', v: 1.25 },
  ic: { name: 'Instant Conversion', short: 'IC', color: '#e4ee1c', v: 0.14 },
  spd: { name: 'Movespeed', short: 'SPD', color: '#4fb8f0', v: 4 },
  crit: { name: 'Critical Chance', short: 'CRT', color: '#47cf72', v: 0.02 },
  rate: { name: 'Ability Rate', short: 'RTE', color: '#b8a5ed', v: 1.03 },
};
export const MUT_IDS = ['', ...Object.keys(MUTATIONS)];

// Community builds as summarised by bssmeta.org/guides/hive-meta. `fill` singles are this tool's own guess.
export const TEMPLATES = {
  b: { name: 'Blue: Buoyant and Diamond', bees: { buoyant: 15, tadpole: 8, diamond: 10, music: 3 }, fill: ['ninja', 'bubble', 'bucko', 'commander', 'basic', 'bumble', 'cobalt', 'photon', 'tabby', 'digital', 'gummy', 'bear', 'puppy', 'cool'] },
  r: { name: 'Red: Precise, Spicy, Vector', bees: { precise: 11, spicy: 11, vector: 9, carpenter: 3, tadpole: 2, baby: 2, riley: 2 }, fill: ['tabby', 'crimson', 'photon', 'digital', 'commander', 'basic', 'bear', 'gummy', 'music', 'puppy'] },
  w: { name: 'White: Vector', bees: { vector: 19, precise: 7, baby: 4 }, fill: ['honey', 'carpenter', 'digital', 'photon', 'tabby', 'windy', 'gummy', 'puppy', 'bear', 'crimson', 'cobalt', 'festive', 'vicious', 'music', 'commander', 'lion', 'shocked', 'basic', 'looker'] },
};
export const cell = (b, l = 15, g = true, m = '') => ({ b, l, g, m, k: false });
export function templateHive(col, level = 15) {
  const t = TEMPLATES[col], list = [...Object.entries(t.bees).flatMap(([b, n]) => Array(n).fill(b)), ...t.fill].slice(0, 50);
  return Array.from({ length: 50 }, (_, i) => list[i] ? cell(list[i], level) : null);
}
