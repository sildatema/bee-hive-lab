// Ability tokens: use cooldown, attempt cooldown, success rate, seconds before the token disappears.
// Bee Swarm Simulator Wiki (CC BY-SA), "Ability Tokens", read 2026-12-25. Average seconds per token = use + attempt x (1 / success - 1).
export const TOKENS = {
  'Blue Bomb': [8, 4, 0.25, 4], 'Blue Bomb+': [8, 4, 0.25, 4], 'Red Bomb': [8, 4, 0.25, 4], 'Red Bomb+': [8, 4, 0.25, 4], 'Buzz Bomb': [8, 4, 0.25, 4], 'Buzz Bomb+': [8, 4, 0.25, 4],
  'Blue Boost': [4.5, 4.5, 1 / 3, 4], 'Red Boost': [4.5, 4.5, 1 / 3, 4], 'White Boost': [4.5, 4.5, 1 / 3, 4], Haste: [4.5, 4.5, 1 / 3, 4], Focus: [4.5, 4.5, 1 / 3, 4],
  'Token Link': [5, 5, 1 / 3, 4], 'Honey Gift': [120, 60, 0.25, 10], 'Honey Gift+': [120, 60, 0.25, 10], 'Pollen Mark': [20, 5, 0.25, 8], 'Pollen Mark+': [20, 5, 0.25, 8],
  'Honey Mark': [20, 5, 0.25, 8], 'Honey Mark+': [20, 5, 0.25, 8], Rage: [50, 3, 0.5, 24], 'Baby Love': [60, 5, 1 / 9, 8], Melody: [45, 15, 1 / 3, 8], Inspire: [60, 5, 0.01, 8],
  'Inflate Balloons': [28, 8, 0.25, 4], 'Surprise Party': [360, 15, 0.125, 24], 'Fuzz Bombs': [20, 10, 1 / 3, 4], 'Pollen Haze': [75, 15, 1 / 6, 8], 'Target Practice': [24, 6, 0.25, 8],
  Inferno: [30, 5, 1 / 6, 4], 'Flame Fuel': [45, 15, 1 / 3, 8], 'Summon Frog': [50, 10, 0.25, 8], Triangulate: [20, 10, 1 / 3, 4], 'Mark Surge': [24, 6, 0.25, 4], 'Bear Morph': [45, 15, 0.5, 15],
  'Blue Pulse': [12, 6, 0.25, 12], 'Red Pulse': [12, 6, 0.25, 12], 'Blue Bomb Sync': [30, 15, 1 / 3, 24], 'Red Bomb Sync': [30, 15, 1 / 3, 24], Glob: [6, 3, 1 / 3, 4], 'Gumdrop Barrage': [9, 4, 0.25, 4],
  Beamstorm: [20, 10, 1 / 3, 12], 'Puppy Love': [80, 10, 0.2, 8], Fetch: [140, 5, 0.5, 8], Scratch: [12, 6, 0.25, 10], 'Tabby Love': [120, 60, 0.2, 16], 'Rain Cloud': [45, 20, 0.5, 24],
  Tornado: [80, 10, 1 / 3, 24], Glitch: [60, 10, 1 / 3, 12], 'Map Corruption': [360, 15, 0.125, 24], 'Mind Hack': [90, 2, 1 / 3, 16], Impale: [30, 1, 1, 24], 'Festive Gift': [300, 30, 1 / 6, 24],
};
export const TOKEN_NAMES = Object.keys(TOKENS);
export const TI = Object.fromEntries(TOKEN_NAMES.map((n, i) => [n, i]));
const T = TOKEN_NAMES.map(n => TOKENS[n]);
export const LIFE = T.map(t => t[3]);
/** Tokens per second. Bee Ability Rate r shortens both cooldowns and raises the success rate. */
export const perSecond = (i, r = 1) => { const [use, attempt, ok] = T[i]; return 1 / (use / r + attempt / r * (1 / Math.min(1, ok * r) - 1)); };

const BOMBS = ['Blue Bomb', 'Blue Bomb+', 'Red Bomb', 'Red Bomb+', 'Buzz Bomb', 'Buzz Bomb+'], BUZZ = ['Buzz Bomb', 'Buzz Bomb+'], BOOSTS = ['Blue Boost', 'Red Boost', 'White Boost'];
const PM = ['Pollen Mark', 'Pollen Mark+'], HM = ['Honey Mark', 'Honey Mark+'];
const GROUPS = [[/^Buzz Bombs?$/, BUZZ], [/^Blue Bomb$/, ['Blue Bomb', 'Blue Bomb+']], [/^Red Bomb$/, ['Red Bomb', 'Red Bomb+']], [/^Bombs$/, BOMBS], [/^Color Boosts?$/, BOOSTS], [/^Honey Gifts?$/, ['Honey Gift', 'Honey Gift+']],
  [/^Pollen Marks?$/, PM], [/^Honey Marks?$/, HM], [/^Marks$/, [...PM, ...HM]], [/^Token Links?$/, ['Token Link']], [/^Triangulates?$/, ['Triangulate']], [/^Bear Morphs?$/, ['Bear Morph']]];
const source = s => (GROUPS.find(([re]) => re.test(s))?.[1] ?? (TI[s] != null ? [s] : null))?.map(n => TI[n]);
const NAMES = [...TOKEN_NAMES].sort((a, b) => b.length - a.length);
const lobbed = s => { const t = s.replace(/^(an?|the|\d+) /, '').replace(/^Red or Blue Boost.*/, 'Red Boost').replace(/Bombs\+/, 'Bomb+'); return NAMES.find(n => t.startsWith(n)); };

/** "Melody has a 25% chance to lob Honey Gift" -> {from, to, times, lob}. null when the text is no simple token rule. */
export function tokenRule(text) {
  const m = text.match(/^(?:\+(\d+)% chance for )?([A-Z][A-Za-z ]*?)(?: ha(?:s|ve) a (\d+(?:\.\d+)?)%?(?:-(\d+)%)? chance)?(?: to)? (lobs?|spawns?) (.+?)( twice)?( when first activated)?$/);
  if (!m) return null;
  const from = source(m[2]), what = m[6].match(/^(\d+) /), to = lobbed(m[6]);
  if (!from || !to || / when | every | after /i.test(m[6])) return null;
  const pct = m[1] ?? (m[4] ? (+m[3] + +m[4]) / 2 : m[3]);
  const both = /^Red or Blue Boost/.test(m[6]);
  return { from, to: both ? [TI['Red Boost'], TI['Blue Boost']] : [TI[to]], times: (pct ? pct / 100 : 1) * (what ? +what[1] : 1) * (m[7] ? 2 : 1) * (both ? 0.5 : 1), lob: /^lob/.test(m[5]) };
}
/** "Ninja Bees have a 50% chance to lob Blue Bomb when gathering" -> {who, to, times}: happens each time such a bee gathers */
export function gatherRule(text) {
  const m = text.match(/^(Epic|Ninja|Brave) Bees?(?: have a (\d+)% chance to)? lobs? (.+) when gathering$/i), to = m && lobbed(m[3]);
  return to ? { who: m[1].toLowerCase(), to: TI[to], times: (m[2] ?? 100) / 100 } : null;
}
/** "Blue Boost grants +5% Unique Instant Conversion per Stack" -> {buff, text, stack} */
export function grantRule(text) {
  const m = text.match(/^(Blue Boost|Haste|Melody|Baby Love|Rage|Bomb Combo|Bear Morphs?) grants? (?:an additional )?(.+?)( per stack)?$/i);
  return m ? { buff: m[1].replace('Morphs', 'Morph'), text: m[2].replace('Super Crit', 'Super-Crit'), stack: !!m[3] } : null;
}
