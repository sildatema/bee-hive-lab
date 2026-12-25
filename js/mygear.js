// The "My gear" page: everything a player owns, with their own values. Anything left on Typical follows the Gear menu.
import { ITEMS, AMULETS, BADGES, TIERS, NECTAR, FIELDS, EXTRA, GEAR, CASE, typical, averageBeequip, fieldOf, fill, pretty } from './gear.js';
import { BEEQUIPS } from './beequips.js';
import { BEE } from './bees.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const opt = (v, text, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(text)}</option>`;
const nice = v => +v.toFixed(v < 10 ? 2 : 1);
const copy = v => JSON.parse(JSON.stringify(v ?? null));
const label = tpl => tpl.replace(/^\S+ /, '');
const LISTS = { badges: 'Badges', nectar: 'Nectars', beequips: 'Beequips' };

/** One number to fill in, such as + [45] % Blue Pollen */
function row(path, [tpl, lo, hi], v) {
  const x = tpl[0] === 'x', p = tpl.includes('%'), id = `g-${path.join('-')}-${tpl}`.replace(/[^\w-]/g, c => c === '%' ? 'p' : c === '+' ? 'a' : '_');
  const range = lo < 0 ? `${lo} to ${hi}` : lo === hi ? `${hi}` : `${lo.toLocaleString('en-US')} to ${hi.toLocaleString('en-US')}`;
  return `<label class="stat" for="${id}"><span>${esc(label(tpl))} <small>${range}${p ? '%' : ''}</small></span><span class="val">${x ? '×' : lo < 0 ? '' : '+'}<input type="number" step="any" inputmode="decimal" id="${id}" data-gear="${esc(path.join('|'))}" data-stat="${esc(tpl)}" data-hi="${hi}" value="${v ?? ''}" placeholder="–">${p ? '%' : ''}</span></label>`;
}
const filled = v => Array.isArray(v) || Object.keys(v).length > 0; // an empty object means none
const modes = (k, own, level) => `<label>Use <select id="g-${k}" data-gear="${k}" data-mode="1">${opt('~', `Typical ${GEAR[level].toLowerCase()}`, !(k in own))}${opt('own', k in AMULETS ? 'My own amulet' : 'My own', k in own && filled(own[k]))}${k === 'beequips' ? '' : opt('', 'None', k in own && !filled(own[k]))}</select></label>`;

export function summary(k, own, level, col) {
  const mine = k in own, v = mine ? own[k] : typical(level, col)[k], text = k in AMULETS ? Object.entries(v ?? {}).filter(([, x]) => x).map(([t, x]) => t.includes('#') ? pretty(fill(t, x)) : t).join(', ')
    : k === 'badges' ? `${Object.values(v ?? {}).filter(x => x > 0).length} badges` : k === 'nectar' ? Object.entries(v ?? {}).filter(([, h]) => h).map(([n, h]) => `${n} ${h} h`).join(', ') : `${v?.length ?? 0} of ${CASE}`;
  return `${mine ? 'Yours' : 'Typical'}: ${text || 'none'}`;
}

export function gearView({ own, level, col, open, back, cells, wearing }) {
  const t = typical(level, col), at = k => k in own ? own[k] : t[k], worth = k => `<span class="worth" data-worth="${k}"></span>`;
  const box = (k, name, body) => `<details class="gbox" data-box="${k}"${open.has(k) ? ' open' : ''}><summary><span class="gname">${esc(name)}</span>${worth(k)}<small data-sum="${k}">${esc(summary(k, own, level, col))}</small></summary><div class="gbody">${modes(k, own, level)}${body}</div></details>`;
  const mine = k => k in own && filled(own[k]);
  const wearer = Object.fromEntries(wearing.map(([i, slot]) => [i, cells[slot]]));
  const bq = (e, i) => {
    const q = BEEQUIPS[e.n], c = wearer[i], n = q.need;
    const who = [n.gifted && 'gifted', n.mut && { any: 'mutated', nrg: 'Energy mutated', conv: 'Convert Amount mutated' }[n.mut], n.col && { b: 'blue', r: 'red' }[n.col], n.rar?.join(' or '), n.token && `${n.token} token`].filter(Boolean).join(', ');
    return `<div class="bq"><div class="bqtop"><strong>${esc(e.n)}</strong>${worth(`beequips:${i}`)}<button type="button" data-gdel="beequips:${i}" aria-label="Remove ${esc(e.n)}">Remove</button></div>
      <p class="muted">${c ? `Worn by ${BEE[c.b].name} Bee.` : `<span class="down">No free bee in this hive can wear it, so it does not count.</span>`} Needs level ${q.lvl}${who ? `, ${who}` : ''}${n.types ? `: ${n.types.map(b => BEE[b].name).join(', ')}` : ''}.</p>
      ${q.hive.length ? `<h4>Hive bonus</h4><div class="stats">${q.hive.map(r => row(['beequips', i, 'h'], r, e.h[r[0]])).join('')}</div>` : ''}${q.bee.length ? `<h4>Bee that wears it</h4><div class="stats">${q.bee.map(r => row(['beequips', i, 'b'], r, e.b[r[0]])).join('')}</div>` : ''}</div>`;
  };
  const list = at('beequips') ?? [], count = {}; for (const e of list) count[e.n] = (count[e.n] ?? 0) + 1;
  const can = Object.keys(BEEQUIPS).filter(n => (count[n] ?? 0) < BEEQUIPS[n].limit).sort();
  const names = Object.entries(count).map(([n, k]) => `${k > 1 ? `${k} ` : ''}${n}`).join(', ');
  const extra = own.extra ?? [];
  return `<h2>My gear</h2><p>Fill in what you own. Everything on “Typical” follows the Gear menu at the top, with average rolls. The percentages show how much honey this hive gets from each item.</p>
  <p class="gcmp" id="gearCmp"></p>
  <div class="gfield"><label>Field you farm <select id="g-field" data-gear="field">${FIELDS[col].map(f => opt(f, f, f === fieldOf(col, own))).join('')}</select></label>${Object.keys(own).length ? '<button type="button" data-greset="1">Reset to typical</button>' : back ? '<button type="button" data-gback="1">Bring my gear back</button>' : ''}</div>
  <p class="muted">Bonuses for one field, such as Bamboo Field Pollen, only count for this field.</p>
  <h3>Equipment</h3><div class="equip">${Object.entries(ITEMS).map(([k, [name, all]]) => `<label for="g-${k}"><span>${name} ${worth(k)}</span><select id="g-${k}" data-gear="${k}">${opt('~', `Typical: ${t[k] ?? 'none'}`, !(k in own))}${opt('', 'None', own[k] === '')}${Object.keys(all).map(n => opt(n, n, own[k] === n)).join('')}</select></label>`).join('')}</div>
  <h3>Amulets</h3>${Object.entries(AMULETS).map(([k, [name, stats, passives]]) => box(k, name, mine(k) ? `<p class="muted">Type the numbers from your amulet. Leave a stat empty if it is not on it.</p><div class="stats">${stats.map(s => row([k], s, own[k][s[0]])).join('')}</div>${passives ? `<div class="checks">${passives.map(p => `<label class="check"><input type="checkbox" id="g-${k}-${p.replace(/ /g, '_')}" data-gear="${k}" data-passive="${p}"${own[k][p] ? ' checked' : ''}> ${p}</label>`).join('')}</div><p class="muted">Pop Star counts in blue fields, Scorching Star in red and Gummy Star in white. The other star passives are not in the model.</p>` : ''}` : '')).join('')}
  <h3>Beequips</h3>${box('beequips', 'Beequips', mine('beequips') ? `${list.length ? '<button type="button" data-gclear="1">Remove all beequips</button>' : ''}${list.map(bq).join('')}${list.length < CASE ? `<div class="gadd"><select id="g-bqnew" aria-label="Beequip to add">${can.map(n => opt(n, n)).join('')}</select><button type="button" data-gadd="beequips">Add beequip</button></div><p class="muted">New ones start with average rolls. Change them to what yours says.</p>` : `<p class="muted">Your case is full: ${CASE} is the maximum.</p>`}` : names ? `<p class="muted">${esc(names)}</p>` : '')}
  <h3>Badges and nectars</h3>${box('badges', 'Badges', mine('badges') ? `<div class="equip">${Object.entries(BADGES).map(([n, [tpl, v]]) => `<label for="g-badge-${n.replace(/ /g, '_')}"><span>${n}</span><select id="g-badge-${n.replace(/ /g, '_')}" data-gear="badges" data-badge="${n}">${TIERS.map((name, i) => opt(i, i ? `${name}: ${pretty(fill(tpl, v[i - 1]))}` : 'None', (own.badges[n] ?? 0) === i)).join('')}</select></label>`).join('')}</div>` : '')}
  ${box('nectar', 'Nectars', mine('nectar') ? `<p class="muted">Hours you usually have left, up to 24.</p><div class="stats">${Object.keys(NECTAR).map(n => `<label class="stat" for="g-nectar-${n}"><span>${n}</span><span class="val"><input type="number" min="0" max="24" step="any" inputmode="decimal" id="g-nectar-${n}" data-gear="nectar" data-nectar="${n}" value="${own.nectar[n] || ''}" placeholder="–"> h</span></label>`).join('')}</div>` : '')}
  <h3>Anything else</h3><p class="muted">For bonuses that are not listed above, such as your sticker stack.</p>
  ${extra.map((e, i) => `<div class="bqtop"><span>${esc(pretty(fill(e.t, e.v)))}</span>${worth(`extra:${i}`)}<button type="button" data-gdel="extra:${i}" aria-label="Remove ${esc(fill(e.t, e.v))}">Remove</button></div>`).join('')}
  <div class="gadd"><input type="number" step="any" inputmode="decimal" id="g-exval" aria-label="Value" placeholder="Value"><select id="g-exstat" aria-label="Stat">${EXTRA.map(([s]) => opt(s, `${s[0] === 'x' ? '× ' : s.includes('%') ? '% ' : '+ '}${label(s)}`)).join('')}</select><button type="button" data-gadd="extra">Add</button></div>
  <p class="note">Defense, Loot Luck, Jump Power and passives such as Coconut Haste are not in this list, because the honey score does not use them. Your gear is saved in this browser only.</p>`;
}

/** Applies one change. Returns { redraw, error } or null when it was not a gear control. */
export function changeGear(own, level, col, el) {
  const d = el.dataset; if (!d.gear) return null;
  const [k, i, part] = d.gear.split('|');
  if (k === 'field') { own.field = { ...own.field, [col]: el.value }; return { redraw: true }; }
  if (k in ITEMS) { if (el.value === '~') delete own[k]; else own[k] = el.value; return { redraw: true }; }
  if (d.mode) {
    if (el.value === '~') delete own[k];
    else if (el.value === '') own[k] = {};
    else own[k] = start(k, level, col);
    return { redraw: true, open: k };
  }
  if (d.passive) { if (el.checked) own[k][d.passive] = 1; else delete own[k][d.passive]; return {}; }
  if (d.badge) { own.badges[d.badge] = +el.value; return {}; }
  const text = el.value.trim(), v = Number(text.replace(',', '.'));
  if (d.nectar) { if (!text) own.nectar[d.nectar] = 0; else if (v >= 0 && v <= 24) own.nectar[d.nectar] = v; else return { error: 'Nectar runs from 0 to 24 hours.' }; return {}; }
  const target = k === 'beequips' ? own.beequips[+i][part] : own[k];
  if (!text) { if (el.validity?.badInput) return { error: 'That is not a number.' }; delete target[d.stat]; return {}; }
  const hi = +d.hi, max = d.stat[0] === 'x' ? 1 + Math.abs(hi - 1) * 1.2 : Math.max(Math.abs(hi) * 1.2, 1);
  if (!Number.isFinite(v) || Math.abs(v) > max || d.stat[0] === 'x' && v <= 0) return { error: `${label(d.stat)} goes up to ${d.stat[0] === 'x' ? '×' : ''}${hi.toLocaleString('en-US')}${d.stat.includes('%') ? '%' : ''}. Check the number.` };
  target[d.stat] = v; return {};
}
/** Your own values start as a copy of the typical ones, so you only change what differs */
function start(k, level, col) {
  const v = copy(typical(level, col)[k]) ?? copy(typical('late', col)[k]);
  if (k === 'beequips') return (v ?? []).map(round);
  if (k in AMULETS) return v ?? { [AMULETS[k][1][0][0]]: AMULETS[k][1][0][1] };
  return v ?? {};
}
const round = e => ({ n: e.n, h: tidy(e.h, 'hive', e.n), b: tidy(e.b, 'bee', e.n) });
const tidy = (o, part, n) => Object.fromEntries(Object.entries(o).map(([t, v]) => [t, t[0] === 'x' ? +v.toFixed(2) : t === '+# Capacity' ? v : v < 0 ? Math.round(v) : Math.max(1, Math.round(v))]));

export function addGear(own, kind, get) {
  if (kind === 'beequips') { const n = get('g-bqnew').value; if (!n || own.beequips.length >= CASE) return 'Your case is full.'; own.beequips.push(round(averageBeequip(n))); return null; }
  const v = Number(get('g-exval').value.replace(',', '.')), t = get('g-exstat').value, [, lo, hi] = EXTRA.find(e => e[0] === t);
  if (!get('g-exval').value.trim() || !Number.isFinite(v) || v < lo || v > hi) return `Type a value from ${lo} to ${hi.toLocaleString('en-US')} first.`;
  (own.extra ??= []).push({ t, v }); return null;
}
export function removeGear(own, ref) {
  const [k, i] = ref.split(':'); own[k].splice(+i, 1); if (k === 'extra' && !own.extra.length) delete own.extra;
}
/** Every part that gets its own percentage, with the gear you would have without it */
export function without(own, level, col) {
  const out = [], t = typical(level, col), at = k => k in own ? own[k] : t[k];
  for (const k in ITEMS) if (at(k)) out.push([k, { ...own, [k]: '' }]);
  for (const k in AMULETS) if (Object.keys(at(k) ?? {}).length) out.push([k, { ...own, [k]: {} }]);
  for (const k in LISTS) if (Object.keys(at(k) ?? {}).length) out.push([k, { ...own, [k]: k === 'beequips' ? [] : {} }]);
  if ('beequips' in own) own.beequips.forEach((_, i) => out.push([`beequips:${i}`, { ...own, beequips: own.beequips.filter((_, j) => j !== i) }]));
  (own.extra ?? []).forEach((_, i) => out.push([`extra:${i}`, { ...own, extra: own.extra.filter((_, j) => j !== i) }]));
  return out;
}
