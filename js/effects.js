/** "+20% Rare Bee Pollen" -> {op:'add', v:0.2, pct:true, stat:'rare bee pollen'}; null for anything with a trigger. */
export function parseEffect(text) {
  const m = text.trim().match(/^([+-]|x)(\d+(?:\.\d+)?)(%?) ([^.]+)$/);
  if (!m || /\b(chance (for|to)|when|while|lobs?|grants?)\b/i.test(m[4].replace(/Lob (Pollen|Bounces?|Field|Size|Speed|Instant)/, ''))) return null;
  const n = +m[2];
  return { op: m[1] === 'x' ? 'mul' : 'add', v: (m[1] === '-' ? -n : n) / (m[3] ? 100 : 1), pct: !!m[3], stat: m[4].toLowerCase().replace(/^(max .*) stacks?$/, '$1 stacks').replace(/bounces$/, 'bounce') };
}

// Stats the score works out properly. Everything else gets a rough estimate below.
export const SCORED = new Set(['pollen', 'red pollen', 'blue pollen', 'white pollen', 'bomb pollen', 'bomb power', 'blue bomb pollen', 'red bomb pollen',
  'buzz bomb pollen', 'bubble pollen', 'flame pollen', 'pulse pollen', 'triangulate pollen', 'mark ability pollen', 'tool pollen', 'collector speed',
  'bee gather pollen', 'bee ability pollen', 'mythic bee pollen', 'legendary bee pollen', 'epic bee pollen', 'rare bee pollen', 'event bee pollen',
  'basic bee pollen', 'tabby bee pollen', 'gifted bee pollen', 'capacity', 'red field capacity', 'blue field capacity', 'white field capacity',
  'bee movespeed', 'player movespeed', 'convert rate', 'convert rate at hive', 'hive balloon convert rate', 'instant conversion', 'unique instant conversion', 'instant red conversion', 'instant blue conversion',
  'instant white conversion', 'unique instant red conversion', 'instant bomb conversion', 'unique instant bomb conversion', 'instant blue bomb conversion',
  'unique instant buzz bomb conversion', 'instant pulse conversion', 'instant bee gather conversion', 'unique instant bee gather conversion',
  'unique instant triangulate conversion', 'critical chance', 'critical power', 'super-crit chance', 'super-crit power', 'honey from tokens',
  'honey at hive', 'honey per goo', 'honey per pollen', 'honey from instant conversion', 'bee attack', 'rare bee attack', 'brave bee attack',
  'bee ability rate', 'convert amount', 'farmed field pollen', 'farmed field capacity', 'instant red bomb conversion', 'instant buzz bomb conversion', 'blue convert rate', 'red convert rate', 'colorless convert rate', 'instant flame conversion', 'max blue boost stacks', 'max red boost stacks', 'max color boost stacks', 'max bomb combo stacks', 'max focus stacks', 'max haste stacks', 'max rage stacks', 'max honey mark stacks',
  'max pollen mark stacks', 'color boost duration', 'focus duration', 'haste duration', 'melody duration', 'baby love duration', 'inspire duration', 'honey mark duration', 'pollen mark duration',
  'mark duration', 'flame duration', 'bubble duration', 'ability token lifespan', 'bee energy', 'epic bee ability rate', 'lob bounce', 'lob field boundary bounce', 'lob pollen', 'lob size', 'lob speed',
  'unique lob instant conversion', 'ability duplication chance', 'blue bee attack', 'red bee attack', 'colorless bee attack', 'lion bee attack', 'bee attack speed', 'brave bee attack speed']);

// ---- Rough guesses, in % honey. Nobody has published measured values for these. ----
const TOKEN = [['Shooting Star', 3], ['Inspire', 2.5], ['Inferno', 2, 'r'], ['Colorless Pulse', 1.5], ['Red and Blue Pulse', 1.5], ['Glob', 1.5], ['Honey Gift', 1.2],
  ['Buzz Bomb+', 1.2], ['Buzz Bombs+', 1.2], ['Blue Bomb+', 1.2, 'b'], ['Buzz Bomb', 0.8], ['Blue Bomb', 0.8, 'b'], ['Red Bomb', 0.8, 'r'],
  ['White Boost', 1, 'w'], ['Red Boost', 0.8, 'r'], ['Blue Boost', 0.8, 'b'], ['Focus', 0.6], ['Rage', 0.5], ['Bubble', 0.7, 'b'], ['Flame', 0.7, 'r'], ['Abilities', 2], ['copies', 2]];
const NO_HONEY = /Stinger|Treats|Snowflake|Sprouts|Aphid|Loot Luck|Bond|Respawn|Attack Speed per stack|Impaled/i;
const STAT = [[/max .*stacks?/, 1.2, 1], [/nectar/, 0.1], [/coconut field/, 0.1], [/duped/, 0.01], [/dark flame/, 0.05],
  [/movespeed/, 0.05]];

/** {pct, lob, col}: guessed honey gain, whether you must catch lobbed tokens, and the hive colour it suits. */
export function estimate(text) {
  if (NO_HONEY.test(text)) return { pct: 0, lob: false, col: '' };
  if (/no longer collects/.test(text)) return { pct: -3, lob: false, col: '' };
  if (/consume Goo/.test(text)) return { pct: 3, lob: false, col: '' };
  const p = parseEffect(text);
  if (p) {
    const s = STAT.find(([re]) => re.test(p.stat));
    if (!s) return { pct: 0, lob: false, col: '' };
    const amount = s[2] ? p.v : (p.op === 'mul' ? p.v - 1 : p.v) * 100;
    return { pct: amount * s[1], lob: !!s[3], col: /\bred|flame|rage/.test(p.stat) ? 'r' : /blue|bubble/.test(p.stat) ? 'b' : '' };
  }
  const lob = /\blobs?\b|lobbed/i.test(text);
  const chance = text.match(/(\d+(?:\.\d+)?)(?:%?-\d+)?% chance/);
  const odds = chance ? 0.3 + 0.7 * chance[1] / 100 : 1;
  const grant = text.match(/grants? (?:an additional )?(?:\+|x)?(\d+(?:\.\d+)?)%? /);
  if (grant && !lob) return { pct: /x1\.05/.test(text) ? 5 : Math.min(4, grant[1] * (/per stack/i.test(text) ? 0.32 : 0.08)), lob: false, col: /flame|\brage\b/i.test(text) ? 'r' : /bubble|blue/i.test(text) ? 'b' : '' };
  const after = text.split(/\b(?:lobs?|spawns?|summons?|learns|lobbed)\b/i).slice(1).join(' ') || text;
  const t = TOKEN.find(([name]) => after.includes(name));
  const times = /twice|\b2\b/.test(after) ? 1.6 : /\b3\b/.test(after) ? 2 : 1;
  return { pct: Math.round((t ? t[1] : 1) * odds * times * 100) / 100, lob, col: t?.[2] ?? '' };
}
