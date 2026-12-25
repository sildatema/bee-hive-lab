// What a player wears. Item stats and amulet ranges come from the wiki (read 2026-12-25). Amulets use average rolls, not perfect ones. Which tier fits which stage is this tool's estimate.
// `tool`: pollen per second of the collector. `bag`: flat capacity of bag, belt, guards and amulets together. `star`: the Supreme Star Amulet passive of the field colour (Pop, Scorching or Gummy Star).
const NAME = { b: 'Blue', r: 'Red', w: 'White' };
export const GEAR = { none: 'No gear', mid: 'Mid game', late: 'Late game', end: 'End game' };

const MASK = {
  mid: {
    b: ['Bubble Mask', 'x1.5 Blue Pollen', 'x1.5 Capacity', 'x1.25 Blue Field Capacity', 'x1.25 Bubble Pollen', '+15% Bee Ability Rate'],
    r: ['Fire Mask', 'x1.5 Red Pollen', '+15% Instant Red Conversion', 'x1.5 Capacity', '+50% Instant Flame Conversion', '+15% Bee Attack', '+15% Bee Ability Rate'],
    w: ['Honey Mask', '+25% Pollen', '+25% Bee Gather Pollen', 'x1.25 Capacity', '+50% Honey From Tokens', '+80 Convert Amount', '+15% Bee Ability Rate'],
  },
  late: {
    b: ['Diamond Mask', 'x1.5 Blue Pollen', '+15% Instant Blue Conversion', '+25% Pollen', 'x3 Capacity', 'x1.5 Bubble Pollen', '+20% Bee Ability Rate'],
    r: ['Demon Mask', 'x1.5 Red Pollen', '+25% Pollen', 'x1.5 Capacity', 'x1.5 Red Field Capacity', '+20% Instant Red Conversion', '+50% Instant Flame Conversion', 'x1.25 Flame Pollen', '+25% Bee Attack', '+20% Bee Ability Rate'],
    w: ['Gummy Mask', 'x1.25 White Pollen', '+25% Pollen', 'x1.5 Capacity', 'x1.5 White Field Capacity', '+20% Bee Ability Rate'],
  },
};
const PORCELAIN = ['Porcelain Port-O-Hive', '+250% Convert Rate', 'x1.25 Convert Rate At Hive', '+10% Instant Conversion', '+50% White Pollen'];
const CANISTER = ['Coconut Canister', '+400% Convert Rate', 'x1.5 Convert Rate At Hive', '+10% Instant Conversion', '+10% Instant White Conversion', '+100% White Pollen'];
const COBALT = ['Cobalt Guard', '+50% Blue Pollen', '+20% Blue Bomb Pollen', '+3 Blue Bee Attack', '+100% Critical Power'];
const CRIMSON = ['Crimson Guard', '+50% Red Pollen', '+20% Red Bomb Pollen', '+3 Red Bee Attack', '+10% Critical Chance'];

// Badge tiers 1 (Cub) to 5 (Grandmaster): Honey, Quest, Battle, Goo, Playtime, Sticker Stack, Sunflower, Dandelion, and the three of each colour
const badges = (col, honey, other, field) => ['Badges', `x${[1.3, 1.6, 1.9, 2.2, 2.5][honey - 1]} Convert Rate`, `x${1 + 0.25 * other} Capacity`, `+${[10, 20, 40, 70, 100][other - 1]}% Critical Power`, `+${2 * other}% Honey Per Pollen`, `+${other}% Bee Movespeed`, `+${5 * other}% Bee Gather Pollen`,
  `+${10 * field}% Capacity`, `+${3 * field}% Honey At Hive`, `+${3 * field}% Instant ${NAME[col]} Conversion`, `+${col === 'w' ? 5 + 5 * field : 5 * field}% ${NAME[col]} Pollen`];

// Nectars from planters: strength is min + (max - min) x (hours / 24) ^ 0.7. Gear levels assume about 12 hours left.
const NECTAR = {
  Comforting: [[1.2, 2, 'Colorless Convert Rate'], [1.1, 1.5, 'Blue Pollen'], [1.1, 2, 'Convert Rate At Hive']], Motivating: [[1.1, 1.5, 'Convert Rate'], [1.1, 1.5, 'Blue Pollen']],
  Satisfying: [[1.2, 2, 'Red Convert Rate'], [1.2, 2, 'White Pollen'], [1.05, 1.5, 'Honey At Hive']], Invigorating: [[1.1, 1.5, 'Convert Rate'], [1.1, 1.5, 'Red Pollen']],
};
const strength = (min, max, hours) => min + (max - min) * (hours / 24) ** 0.7;
const USED = { b: ['Comforting', 'Satisfying', 'Motivating'], r: ['Invigorating', 'Satisfying'], w: ['Satisfying', 'Motivating'] };
const nectarsOf = (level, col) => level === 'none' ? [] : level === 'mid' ? USED[col].slice(0, 1) : USED[col];
const nectars = (level, col) => nectarsOf(level, col).map(n => [`${n} Nectar, 12 hours`, ...NECTAR[n].map(([a, b, s]) => `x${strength(a, b, 12).toFixed(2)} ${s}`)]);
/** What filling each nectar to 24 hours adds on top of what this gear level already counts */
export const fullNectars = (level, col) => USED[col].map(n => ({ name: `${n} Nectar`, add: NECTAR[n].map(([a, b, s]) => `x${(b / (nectarsOf(level, col).includes(n) ? strength(a, b, 12) : 1)).toFixed(3)} ${s}`), counted: nectarsOf(level, col).includes(n), text: NECTAR[n].map(([a, b, s]) => `x${a} to x${b} ${s}`).join(', ') }));

/** Returns { tool, bag, star, items: [[name, ...effects]] } */
export function gearFor(level, col) {
  const C = NAME[col], own = { b: 'Bubble', r: 'Flame', w: 'Bee Gather' }[col], blue = col === 'b';
  // Amulets roll at random. Blue players keep rolls without instant conversion, other colours keep it.
  const fifth = (gather, ic) => blue ? `+${gather}% Bee Gather Pollen` : `+${ic}% Instant Conversion`;
  if (level === 'mid') return { tool: 300, bag: 1.4e6, star: false, items: [
    MASK.mid[col], PORCELAIN, ['Bucko Guard', '+35% Blue Pollen', '+75% Critical Power', '+2 Blue Bee Attack', '+10% Blue Bomb Pollen'], ['Riley Guard', '+35% Red Pollen', '+8% Critical Chance', '+2 Red Bee Attack', '+10% Red Bomb Pollen'],
    ['Mondo Belt Bag', '+50 Convert Amount', '+10% Buzz Bomb Pollen', '+1 Colorless Bee Attack'], ["Beekeeper's Boots", '+25% Bee Gather Pollen', '+1 Bee Attack'],
    ['Diamond Star Amulet', 'x2 Capacity', `+32% ${C} Pollen`, 'x1.1 Convert Rate', '+10% Pollen', '+3% Bee Ability Rate', fifth(32, 6)], ['Diamond Ant Amulet', '+85% Convert Rate', `+17% ${C} Pollen`, '+32% Critical Power'],
    ['King Beetle Amulet', '+60% Convert Rate'], ['Gold Stick Bug Amulet', 'x1.17 Convert Rate', `+22% ${C} Pollen`, '+70% Honey From Tokens'], ['Moon Amulet', '+17% Bee Gather Pollen'], badges(col, 2, 2, 1), ...nectars(level, col)] };
  if (level === 'late' || level === 'end') {
    const end = level === 'end';
    return { tool: end ? { b: 480, r: 870, w: 650 }[col] : 634, bag: end ? 2.4e6 : 2e6, star: true, items: [
      MASK.late[col], CANISTER, COBALT, CRIMSON,
      end ? ['Coconut Belt', '+75% Capacity', '+120 Convert Amount', '+100% Honey From Tokens', '+10% Gifted Bee Pollen', '+1 Bee Attack'] : ['Petal Belt', '+50% Capacity', '+100 Convert Amount', '+75% Honey From Tokens', '+30% Buzz Bomb Pollen', '+1 Colorless Bee Attack'],
      end ? ['Gummy Boots', '+20% Pollen', '+50% Honey From Tokens', '+3 Bee Attack'] : ['Coconut Clogs', '+15% Pollen', '+25% Honey From Tokens', '+2 Bee Attack'],
      ['Supreme Star Amulet', 'x2.5 Capacity', `+${end ? 58 : 43}% ${C} Pollen`, `x${end ? 1.2 : 1.15} Convert Rate`, `+${end ? 17 : 13}% Pollen`, `+${end ? 6 : 4}% Bee Ability Rate`, fifth(end ? 58 : 43, end ? 10 : 8), `x1.25 ${C} Field Capacity`],
      ['Supreme Ant Amulet', '+100% Convert Rate', `+25% ${C} Pollen`, '+42% Critical Power', '+2% Critical Chance'], ['King Beetle Amulet', `+${end ? 80 : 65}% Convert Rate`],
      ['Diamond Stick Bug Amulet', 'x1.22 Convert Rate', `+27% ${C} Pollen`, '+90% Honey From Tokens'], ['Moon Amulet', '+3% Pollen'], end ? badges(col, 5, 4, 3) : badges(col, 4, 3, 2), ...nectars(level, col),
      ...(end ? [['Supreme Cog Amulet', `+27% ${C} Pollen`, `+27% ${own} Pollen`], ...(blue ? [['Tide Popper (Tide Blessing)', 'x1.15 Blue Pollen', 'x1.15 Honey From Tokens', 'x1.15 Convert Rate At Hive', 'x1.15 Bee Gather Pollen']] : [])] : [])] };
  }
  return { tool: 100, bag: 6e5, star: false, items: [] };
}
