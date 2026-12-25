import { BEES, BEE, MUTATIONS, TEMPLATES, cell, templateHive } from './bees.js';
import { COMBOS, COMBO_DATE } from './combos.js';
import { SIZE, slotXY, placeAt } from './grid.js';
import { COMBO, nearMisses } from './match.js';
import { evaluate, makeContext, comboGuess, hasGuess } from './score.js';
import { GEAR, gearFor, cleanOwn, fill, pretty } from './gear.js';
import { gearView, changeGear, addGear, removeGear, without, summary } from './mygear.js';
import { explain, rankBoosts, rankStats, bestStat, blessingGain } from './explain.js';
import { encode, decode } from './share.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const num = v => Math.round(v).toLocaleString('en-US');
const COLORS = { b: ['Blue', 'var(--blue)'], r: ['Red', 'var(--red)'], w: ['White', 'var(--white)'] };
const RING = ['#0b3d91', '#b0126e', '#0a6b57', '#5b21b6', '#111111', '#9a1b1b', '#0e7490', '#4d5b00', '#7a3b00', '#1d4d1f'];
const STYLES = { macro: 'Macro', active: 'Playing myself' };
const BUFFS = [['blue boost', 'Blue Boost'], ['red boost', 'Red Boost'], ['white boost', 'White Boost'], ['baby love', 'Baby Love, ×2 pollen', 1], ['bear morph', 'Bear Morph, ×2 pollen', 1], ['inspire', 'Inspire, ×2 pollen'], ['focus', 'Focus'], ['melody', 'Melody', 1], ['bomb combo', 'Bomb Combo'], ['haste', 'Haste'], ['rage', 'Rage'], ['pollen mark', 'Pollen Mark'], ['honey mark', 'Honey Mark']];
const PREFER = { worth: ['Only when worth it', 0], prefer: ['Prefer combos', 0.03], most: ['As many as possible', 0.12] };
const face = id => `img/bees/${id}.webp`;
const TOOLS = {
  place: ['Place', 'Pick a bee below, then click slots. Hold and drag to fill several.'],
  style: ['Restyle', 'Click bees to give them the level, gifted and mutation set here.'],
  swap: ['Swap', 'Click two slots to swap them.'],
  lock: ['Lock', 'Locked bees stay put when the optimizer runs.'],
  erase: ['Erase', 'Click bees to remove them.'],
};
const GOALS = { honey: 'Honey', attack: 'Attack', capacity: 'Capacity' };

/* ---------- state and storage ---------- */
const blank = () => Array(SIZE).fill(null);
const store = {
  get() { try { return JSON.parse(localStorage.getItem('hive-lab')) ?? {}; } catch { return {}; } },
  set(v) { try { localStorage.setItem('hive-lab', JSON.stringify(v)); } catch { /* storage may be blocked; the app works without it */ } },
};
const pack = cells => ({ code: encode(cells), locks: cells.flatMap((c, i) => c?.k ? [i] : []) });
const unpack = p => { const cells = decode(p?.code); if (!cells) return null; for (const i of Array.isArray(p.locks) ? p.locks : []) if (cells[i]) cells[i].k = true; return cells; };
const old = store.get(), pickOld = (v, ok, d) => ok(v) ? v : d;
const opts = { slots: 50, level: 15, gifted: true, mutations: false, maxMythic: 50, ban: [], effort: 'normal', prefer: 'prefer' };
if (old.opts && typeof old.opts === 'object') {
  opts.slots = clampInt(old.opts.slots, 25, 50, 50); opts.level = clampInt(old.opts.level, 1, 25, 15); opts.maxMythic = clampInt(old.opts.maxMythic, 0, 50, 50);
  opts.gifted = old.opts.gifted !== false; opts.mutations = old.opts.mutations === true; if (Object.hasOwn(PREFER, old.opts.prefer)) opts.prefer = old.opts.prefer; opts.ban = (Array.isArray(old.opts.ban) ? old.opts.ban : []).filter(b => Object.hasOwn(BEE, b));
}
const S = {
  hives: { A: unpack(old.A) ?? templateHive('b'), B: unpack(old.B) ?? blank() },
  cur: old.cur === 'B' ? 'B' : 'A',
  context: { col: pickOld(old.col, v => v in COLORS, 'b'), goal: pickOld(old.goal, v => v in GOALS, 'honey'), combos: old.combos !== false,
    style: old.style === 'active' ? 'active' : 'macro',
    lob: old.style && typeof old.lob === 'number' ? Math.min(1, Math.max(0, old.lob)) : 0.1,
    gear: pickOld(old.gear, v => Object.hasOwn(GEAR, v), 'late'),
    own: cleanOwn(old.own),
    bless: old.gear && old.bless != null ? clampInt(old.bless, 0, 100, 80) : null, // null: what fits the gear
    est: Object.fromEntries(Object.entries(old.est ?? {}).filter(([k, v]) => Object.hasOwn(COMBO, k) && Number.isFinite(v))) },
  saved: (Array.isArray(old.saved) ? old.saved : []).filter(s => typeof s?.name === 'string' && unpack(s)),
  brush: { b: 'buoyant', l: 15, g: true, m: '' },
  tool: 'place', placing: null, first: null, tab: 'score', undo: { A: [], B: [] },
  filter: { q: '', gifted: true, mut: true, mine: false }, open: new Set(), results: null, worker: null,
};
function clampInt(v, lo, hi, d) { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
let ctx = makeContext(S.context), result;
const hive = () => S.hives[S.cur];
const persist = () => store.set({ A: pack(S.hives.A), B: pack(S.hives.B), cur: S.cur, ...S.context, saved: S.saved, opts });

let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4200); }
function remember() { const u = S.undo[S.cur]; u.push(hive().map(c => c && { ...c })); if (u.length > 60) u.shift(); }
function setHive(cells, which = S.cur) { S.hives[which] = cells.map(c => c && { ...c }); }

/* ---------- hive ---------- */
const slots = Array.from({ length: SIZE }, (_, i) => {
  const el = document.createElement('button'), { x, y } = slotXY(i);
  el.type = 'button'; el.className = 'slot'; el.dataset.i = i;
  el.style.left = `calc(var(--w) * ${(x * 0.78).toFixed(2)})`; el.style.top = `calc(var(--h) * ${y / 2})`;
  return el;
});
const rings = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
rings.setAttribute('class', 'rings'); rings.setAttribute('viewBox', '0 0 412 787.5'); rings.setAttribute('aria-hidden', 'true');
$('hive').append(...slots, rings);
const hexPoints = (x, y, inset = 0) => [[24, 0], [76, 0], [100, 37.5], [76, 75], [24, 75], [0, 37.5]]
  .map(([a, b]) => `${(x + 50 + (a - 50) * (1 - inset)).toFixed(1)},${(y + 37.5 + (b - 37.5) * (1 - inset)).toFixed(1)}`).join(' ');

function drawHive() {
  hive().forEach((c, i) => {
    const el = slots[i], b = c && BEE[c.b], m = c?.m && MUTATIONS[c.m];
    el.className = `slot${b ? ` col-${b.col}` : ''}${S.first === i ? ' first' : ''}`;
    el.innerHTML = b ? `<i></i><img src="${face(b.id)}" alt="" draggable="false">${c.k ? '<span class="t">🔒</span>' : ''}<span class="n">${b.name}</span><span class="u">${c.g ? '<span class="star">★</span>' : ''}${c.l}${m ? ` <span class="mut" style="background:${m.color}">${m.short}</span>` : ''}</span>` : '<i></i>';
    const where = `column ${i % 5 + 1}, row ${Math.floor(i / 5) + 1} from the bottom`;
    el.setAttribute('aria-label', b ? `${c.g ? 'Gifted ' : ''}${b.name} Bee level ${c.l}${m ? `, ${m.name} mutation` : ''}${c.k ? ', locked' : ''}, ${where}` : `Empty slot, ${where}`);
  });
  rings.innerHTML = result.active.map((a, n) => {
    const color = RING[n % RING.length];
    return a.slots.map(s => { const { x, y } = slotXY(s); const p = hexPoints(x * 78, y * 37.5, 0.07); return `<polygon points="${p}" fill="none" stroke="${color}" stroke-width="6" stroke-linejoin="round"/>`; }).join('');
  }).join('');
}
function ghostSlots(i) {
  const c = COMBO[S.placing];
  for (let k = 0; k < c.slots.length; k++) { // the hovered slot may be any bee of the shape
    const p = placeAt({ slots: [c.slots[k], ...c.slots.filter((_, j) => j !== k)] }, i);
    if (p) { const rest = p.slice(1); rest.splice(k, 0, p[0]); return rest; }
  }
  return null;
}
function showGhost(i) {
  slots.forEach(s => s.classList.remove('ghost', 'no'));
  if (!S.placing || i == null) return;
  const p = ghostSlots(i);
  (p ?? [i]).forEach(s => slots[s].classList.add('ghost', ...(p ? [] : ['no'])));
}
let stroke = false, strokeSaved = false; // one undo step per drag
function useTool(i, dragging = false) {
  const h = hive(), c = h[i], br = S.brush;
  if (S.placing) {
    if (dragging) return;
    const p = ghostSlots(i), combo = COMBO[S.placing];
    if (!p) return toast(`${combo.name} does not fit there.`);
    if (p.some(s => h[s]?.k)) return toast('A locked bee is in the way. Unlock it first.');
    remember();
    combo.slots.forEach(([, , b, g, m], k) => { h[p[k]] = cell(b, h[p[k]]?.l ?? br.l, !!g || br.g, m); });
    S.placing = null; showGhost(null); refresh();
    return toast(result.active.some(a => a.id === combo.id) ? `${combo.name} is active.` : S.context.combos ? `${combo.name} is placed, but another combo uses one of its bees.` : `${combo.name} is placed. Combos are switched off.`);
  }
  if (S.tool === 'swap') {
    if (dragging) return;
    if (S.first == null) { S.first = i; return drawHive(); }
    if (S.first !== i) { remember(); [h[S.first], h[i]] = [h[i], h[S.first]]; }
    S.first = null; return refresh();
  }
  if (S.tool === 'lock') { if (c && !dragging) { remember(); h[i] = { ...c, k: !c.k }; refresh(); } return; }
  const next = S.tool === 'erase' ? null : S.tool === 'style' ? c && { ...c, l: br.l, g: br.g, m: br.m } : { ...cell(br.b, br.l, br.g, br.m), k: !!c?.k };
  if (JSON.stringify(next) === JSON.stringify(c)) return;
  if (!dragging || !strokeSaved) { remember(); strokeSaved = true; }
  h[i] = next; refresh();
}
$('hive').addEventListener('pointerdown', e => {
  const el = e.target.closest('.slot'); if (!el || e.button || e.pointerType !== 'mouse') return;
  stroke = true; strokeSaved = false; useTool(+el.dataset.i);
});
$('hive').addEventListener('pointerover', e => { const el = e.target.closest('.slot'); if (!el) return; showGhost(+el.dataset.i); if (stroke && e.buttons === 1) useTool(+el.dataset.i, true); });
$('hive').addEventListener('pointerleave', () => showGhost(null));
$('hive').addEventListener('focusin', e => S.placing && showGhost(+e.target.dataset.i));
addEventListener('pointerup', () => { stroke = false; });
// Touch and keyboard act on click, so that scrolling the page with a finger never places a bee
$('hive').addEventListener('click', e => { if (e.detail && e.pointerType === 'mouse') return; const el = e.target.closest('.slot'); if (el) useTool(+el.dataset.i); });
$('hive').addEventListener('keydown', e => {
  const d = { ArrowUp: 5, ArrowDown: -5, ArrowLeft: -1, ArrowRight: 1 }[e.key], i = +e.target.dataset?.i;
  if (d && slots[i + d]) { e.preventDefault(); slots[i + d].focus(); }
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && (S.placing || S.first != null)) { S.placing = null; S.first = null; showGhost(null); drawHive(); drawTools(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); $('undo').click(); }
});

/* ---------- controls ---------- */
const seg = (el, items, cur, on) => {
  el.innerHTML = Object.entries(items).map(([k, v]) => `<button type="button" role="radio" aria-checked="${k === cur}" data-k="${k}">${v}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; on(k); $(el.id)?.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true }); };
};
function drawTools() {
  seg($('tools'), Object.fromEntries(Object.entries(TOOLS).map(([k, v]) => [k, v[0]])), S.placing ? '' : S.tool, k => { S.tool = k; S.placing = null; S.first = null; showGhost(null); drawTools(); drawHive(); });
  $('toolHint').textContent = S.placing ? `Placing ${COMBO[S.placing].name}. Click a slot in the hive, or press Esc to stop.` : TOOLS[S.tool][1];
}
function drawBees() {
  const q = $('beeSearch').value.trim().toLowerCase();
  $('bees').innerHTML = ['mythic', 'event', 'legendary', 'epic', 'rare', 'common'].map(r => {
    const list = BEES.filter(b => b.rar === r && b.id.includes(q));
    return list.length ? `<h3>${r[0].toUpperCase() + r.slice(1)}</h3><div class="row">${list.map(b => `<button type="button" class="bee col-${b.col}" data-b="${b.id}" aria-pressed="${b.id === S.brush.b}" title="${esc(`${b.name} Bee. Gifted bonus: ${b.gift}. ${b.tokens.length ? `Abilities: ${b.tokens.join(', ')}` : 'No abilities'}${b.passive ? `. Passive: ${b.passive}` : ''}`)}"><img src="${face(b.id)}" alt="" draggable="false"><span>${b.name}</span></button>`).join('')}</div>` : '';
  }).join('') || '<p class="muted">No bee with that name.</p>';
}
function drawBrush() { $('level').value = S.brush.l; $('gifted').checked = S.brush.g; $('mutation').value = S.brush.m; }
$('mutation').innerHTML = `<option value="">None</option>${Object.entries(MUTATIONS).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join('')}`;
$('level').onchange = e => { S.brush.l = clampInt(e.target.value, 1, 25, S.brush.l); drawBrush(); };
$('gifted').onchange = e => { S.brush.g = e.target.checked; };
$('mutation').onchange = e => { S.brush.m = e.target.value; };
$('applyAll').onclick = () => { if (!hive().some(Boolean)) return toast('This hive is empty.'); remember(); setHive(hive().map(c => c && { ...c, l: S.brush.l, g: S.brush.g })); refresh(); toast(`All bees are now level ${S.brush.l}${S.brush.g ? ' and gifted' : ', not gifted'}.`); };
$('beeSearch').oninput = drawBees;
$('bees').onclick = e => { const b = e.target.closest('[data-b]'); if (!b) return; S.brush.b = b.dataset.b; S.tool = 'place'; S.placing = null; drawTools(); drawBees(); };
$('undo').onclick = () => { const p = S.undo[S.cur].pop(); if (p) { S.hives[S.cur] = p; S.first = null; refresh(); } };
$('clear').onclick = () => { if (!hive().some(Boolean)) return; remember(); setHive(blank()); refresh(); toast('Hive cleared. Undo brings it back.'); };
$('share').onclick = async () => {
  if (!hive().some(Boolean)) return toast('This hive is empty, so there is nothing to share yet.');
  const url = `${location.origin}${location.pathname}#${S.context.col}${encode(hive())}`;
  try { await navigator.clipboard.writeText(url); toast('Link copied. Anyone who opens it sees this hive.'); } catch { prompt('Copy this link:', url); }
};
$('gear').innerHTML = Object.entries(GEAR).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
$('gear').onchange = e => { S.context.gear = e.target.value; recontext(); };
$('myGear').onclick = () => { S.tab = 'gear'; drawTabs(); drawView(); if (innerWidth <= 1120) $('tabs').scrollIntoView({ block: 'start' }); };
$('combosOn').onchange = e => { S.context.combos = e.target.checked; recontext(); };
$('comboNote').textContent = `Test Realm list, ${new Date(`${COMBO_DATE}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
function drawLoad() {
  $('load').innerHTML = `<option value="">Load a hive…</option><optgroup label="Guide builds">${Object.entries(TEMPLATES).map(([k, t]) => `<option value="t:${k}">${t.name}</option>`).join('')}</optgroup>${S.saved.length ? `<optgroup label="Saved by you">${S.saved.map((s, i) => `<option value="s:${i}">${esc(s.name)}</option>`).join('')}</optgroup>` : ''}`;
  $('forget').hidden = true; S.loaded = null;
}
$('load').onchange = e => {
  const [kind, k] = e.target.value.split(':'); if (!kind) return;
  remember(); setHive(kind === 't' ? templateHive(k, S.brush.l) : unpack(S.saved[+k]));
  if (kind === 't') { S.context.col = k; recontext(); } else refresh();
  $('forget').hidden = kind !== 's'; S.loaded = kind === 's' ? +k : null;
  toast(kind === 't' ? 'Loaded. The core bees come from community guides; the single support bees are a guess.' : 'Loaded. Undo brings the previous hive back.');
};
$('save').onclick = () => {
  if (!hive().some(Boolean)) return toast('This hive is empty.');
  const name = prompt('Name this hive:', `Hive ${S.saved.length + 1}`)?.trim().slice(0, 40); if (!name) return;
  S.saved.push({ name, ...pack(hive()) }); persist(); drawLoad(); toast(`Saved "${name}" in this browser.`);
};
$('forget').onclick = () => { const s = S.saved[S.loaded]; if (s && confirm(`Delete the saved hive "${s.name}"?`)) { S.saved.splice(S.loaded, 1); persist(); drawLoad(); } };

/* ---------- right side ---------- */
const TABS = { score: 'Bonuses', gear: 'My gear', combos: 'Combos', optimize: 'Optimizer', boosts: 'Boosts', compare: 'Compare', how: 'How it works' };
function drawTabs() {
  $('tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" aria-selected="${k === S.tab}" data-k="${k}">${v}</button>`).join('');
}
$('tabs').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { S.tab = b.dataset.k; drawTabs(); drawView(); } };
const shape = c => {
  const w = Math.max(256, Math.max(...c.slots.map(s => s[0])) * 78 + 100), h = Math.max(...c.slots.map(s => s[1])) * 37.5 + 75;
  return `<svg viewBox="-3 -3 ${w + 6} ${h + 6}" role="img" aria-label="Shape of ${esc(c.name)}">${c.slots.map(([x, y, b, g, m]) => `<polygon points="${hexPoints(x * 78, y * 37.5, 0.03)}" fill="${COLORS[BEE[b].col][1]}" stroke="var(--wax-deep)" stroke-width="4"/><image class="f-${BEE[b].col}" href="${face(b)}" x="${x * 78 + 21}" y="${y * 37.5 + 5}" width="58" height="58"/>${g ? `<text x="${x * 78 + 25}" y="${y * 37.5 + 68}" font-size="22" fill="#8a4b00">★</text>` : ''}${m ? `<circle cx="${x * 78 + 68}" cy="${y * 37.5 + 62}" r="7" fill="${MUTATIONS[m].color}" stroke="#222"/>` : ''}`).join('')}</svg>`;
};
const effects = c => c.effects.map(esc).join('<br>');
const needs = c => { const g = c.slots.filter(s => s[3]).length, m = [...new Set(c.slots.map(s => s[4]).filter(Boolean))].map(k => MUTATIONS[k].name); return [g ? (g === c.slots.length ? 'all gifted' : `${g} gifted`) : '', m.length ? `${m.join(' and ')} mutation` : ''].filter(Boolean).join(', '); };
const signed = v => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;

/** Small picture of a hive with its combos outlined, in the same colours as the list next to it */
const miniHive = (cells, active) => `<svg class="mini" viewBox="0 0 412 788" role="img" aria-label="Layout of this hive">${cells.map((c, i) => { const { x, y } = slotXY(i), X = x * 78, Y = y * 37.5; return `<polygon points="${hexPoints(X, Y, 0.03)}" fill="${c ? COLORS[BEE[c.b].col][1] : 'var(--cell-empty)'}"/>${c ? `<image class="f-${BEE[c.b].col}" href="${face(c.b)}" x="${X + 20}" y="${Y + 7}" width="60" height="60"/>` : ''}`; }).join('')}${active.map((a, n) => a.slots.map(s => { const { x, y } = slotXY(s); return `<polygon points="${hexPoints(x * 78, y * 37.5, 0.07)}" fill="none" stroke="${RING[n % RING.length]}" stroke-width="8" stroke-linejoin="round"/>`; }).join('')).join('')}</svg>`;
const timeBar = r => `<div class="time" role="img" aria-label="Estimated time: ${pct(r.field)} collecting, ${pct(r.hive)} converting, ${pct(r.walk)} walking"><div style="flex:${r.field}" class="t1"></div><div style="flex:${r.hive}" class="t2"></div><div style="flex:${r.walk}" class="t3"></div></div><p class="muted keys"><span><i class="t1"></i>Collecting ${pct(r.field)}</span><span><i class="t2"></i>Converting ${pct(r.hive)}</span><span><i class="t3"></i>Walking ${pct(r.walk)}</span></p>`;

const loss = v => v == null ? '' : ` <span class="muted">(${v >= 0.005 ? `−${pct(v)}` : 'under 1%'} without)</span>`;
const whyList = list => `<ul class="why">${list.map(x => `<li><strong>${esc(x.title)}</strong>${loss(x.loss)}: ${esc(x.text)}</li>`).join('')}</ul>`;

function totals(r) {
  const names = new Set([...Object.keys(r.add), ...Object.keys(r.mul), ...Object.keys(r.flat)]);
  return [...names].sort().map(s => {
    const bits = [];
    if (r.flat[s]) bits.push(`${r.flat[s] > 0 ? '+' : ''}${+r.flat[s].toFixed(2)}`);
    if (r.add[s]) bits.push(`${r.add[s] > 0 ? '+' : ''}${+(r.add[s] * 100).toFixed(1)}%`);
    if (r.mul[s]) bits.push(`×${+r.mul[s].toFixed(3)}`);
    return `<tr><td>${s.replace(/\b\w/g, x => x.toUpperCase())}</td><td>${bits.join(' and ')}</td></tr>`;
  }).join('');
}
function viewScore() {
  const r = result, dup = Object.entries(hive().reduce((n, c) => { if (c && BEE[c.b].rar === 'event') n[c.b] = (n[c.b] ?? 0) + 1; return n; }, {})).filter(([, n]) => n > 1);
  const near = S.context.combos ? nearMisses(hive(), r.active, ctx.weight, 6) : [];
  const other = [...new Map(hive().filter(c => c?.g).map(c => [c.b, BEE[c.b]])).values()];
  return `<div><span class="big">${num(r.honey)}</span> <span class="muted">honey score in a ${COLORS[S.context.col][0].toLowerCase()} field (estimate)</span></div>
  <div class="nums"><div><b>${num(r.attack)}</b><span>Total attack</span></div><div><b>×${r.capacity.toFixed(2)}</b><span>Capacity</span></div><div><b>${num(r.convert)}/s</b><span>Convert rate</span></div><div><b>${pct(r.ic)}</b><span>Converts instantly (est.)</span></div>${S.context.col === 'b' || r.bless >= 1 ? `<div><b>×${Math.round(r.bless)}</b><span>Balloon Blessing (est.)</span></div>` : ''}<div><b>${r.n}/50</b><span>Bees</span></div></div>
  ${r.n ? timeBar(r) : ''}
  ${r.n >= 10 ? `<details class="whybox" ${S.whyOpen === false ? '' : 'open'}><summary>Why this hive works</summary>${whyList(explain(hive(), ctx))}<p class="muted">From the same estimate as the score. “Without” means that combo is broken, or those bees are swapped for plain Stubborn Bees.</p></details>` : ''}
  ${dup.length ? `<p class="note">${dup.map(([b, n]) => `${n} ${BEE[b].name} Bees`).join(' and ')}: the game allows one of each event bee.</p>` : ''}
  <h2>Active combos (${r.active.length})</h2>
  ${!S.context.combos ? '<p class="muted">Hive Combos are switched off, as in the main game before the Beesmas update.</p>' : r.active.length ? `<div class="list">${r.active.map((a, n) => { const c = COMBO[a.id]; return `<div class="item plain"><div><strong><span class="dot" style="background:${RING[n % RING.length]}"></span>${esc(c.name)}</strong><p>${effects(c)}</p></div><span class="muted">${S.context.goal === 'honey' ? signed(ctx.weight(a.id) * 100) : ''}</span></div>`; }).join('')}</div>` : '<p class="muted">None yet. Open Combos to place one.</p>'}
  ${r.blocked.length ? `<p class="note">In shape but not counted, because a bee already belongs to another combo: ${r.blocked.map(b => esc(COMBO[b.id].name)).join(', ')}.</p>` : ''}
  ${near.length ? `<h2>One bee away</h2><div class="list">${near.map((m, k) => { const c = COMBO[m.id], [, , b, g, mu] = m.need, i = m.slot, now = hive()[i]; return `<div class="item plain"><div><strong>${esc(c.name)}</strong><p>${now ? `${now.g ? 'Gifted ' : ''}${BEE[now.b].name}` : 'Empty slot'} → ${g ? 'gifted ' : ''}${BEE[b].name}${mu ? ` with ${MUTATIONS[mu].name}` : ''} <span class="muted">(column ${i % 5 + 1}, row ${Math.floor(i / 5) + 1})</span></p><p class="muted">${effects(c)}</p></div><button type="button" data-near="${k}">Change it</button></div>`; }).join('')}</div>` : ''}
  ${r.n >= 10 ? `<h2>Buffs from your bees</h2><p class="muted">Average while collecting, from how often each token appears (estimate)</p><table><tbody>${BUFFS.filter(([k]) => r.buffs[k] >= 0.05).map(([k, t, one]) => `<tr><td>${t}</td><td>${one ? `${pct(Math.min(1, r.buffs[k]))} of the time` : `${r.buffs[k].toFixed(1)} stacks`}</td></tr>`).join('')}</tbody></table>` : ''}
  ${gearList()}
  <h2>All bonuses added up</h2>
  ${totals(r) ? `<table><tbody>${totals(r)}</tbody></table>` : '<p class="muted">No bonuses yet.</p>'}
  ${other.length ? `<details style="margin-top:14px"><summary>Gifted hive bonuses (${other.length})</summary><table><tbody>${other.map(b => `<tr><td>${b.name}</td><td>${esc(b.giftText ?? b.gift)}</td></tr>`).join('')}</tbody></table></details>` : ''}`;
}
function comboList() {
  const f = S.filter, q = f.q.trim().toLowerCase(), mine = {};
  hive().forEach(c => { if (c) mine[c.b] = (mine[c.b] ?? 0) + 1; });
  const list = COMBOS.filter(c => (f.gifted || c.slots.every(s => !s[3])) && (f.mut || c.slots.every(s => !s[4]))
    && (!q || `${c.name} ${c.effects.join(' ')} ${c.slots.map(s => s[2]).join(' ')}`.toLowerCase().includes(q))
    && (!f.mine || Object.entries(c.slots.reduce((n, s) => { n[s[2]] = (n[s[2]] ?? 0) + 1; return n; }, {})).every(([b, n]) => (mine[b] ?? 0) >= n)))
    .sort((a, b) => ctx.weight(b.id) - ctx.weight(a.id));
  const on = new Set(result.active.map(a => a.id));
  return `<p class="muted">${list.length} combos, best for ${GOALS[S.context.goal].toLowerCase()} first</p><div class="list">${list.map(c => `<div class="item">${shape(c)}<div><strong>${esc(c.name)}</strong> ${on.has(c.id) ? '<span class="up">active</span>' : ''}<p class="muted">${composition(c.slots.map(s => ({ b: s[2] }))).map(([b, n]) => `${n > 1 ? `${n} ` : ''}${BEE[b].name}`).join(', ')}</p><p>${effects(c)}</p>${needs(c) ? `<p class="muted">Needs: ${needs(c)}</p>` : ''}<div class="est">${signed(ctx.weight(c.id) * 100)} ${GOALS[S.context.goal].toLowerCase()} (est.)${hasGuess(c.id) ? `<label>of which guessed <input type="number" step="0.5" data-est="${c.id}" value="${+comboGuess(c.id, ctx).toFixed(2)}" aria-label="Guessed value of ${esc(c.name)} in percent">%</label>${S.context.est[c.id] != null ? `<button type="button" data-unest="${c.id}">Reset</button>` : ''}` : ''}</div></div><button type="button" data-place="${c.id}">Place</button></div>`).join('')}</div>`;
}
function viewCombos() {
  const f = S.filter;
  return `<div class="filters"><input type="search" id="cq" placeholder="Search name, bee or bonus" aria-label="Search combos" value="${esc(f.q)}"><label class="check"><input type="checkbox" id="cm" ${f.mine ? 'checked' : ''}> I have the bees</label><label class="check"><input type="checkbox" id="cg" ${f.gifted ? 'checked' : ''}> Include gifted</label><label class="check"><input type="checkbox" id="cu" ${f.mut ? 'checked' : ''}> Include mutations</label></div><div id="clist">${comboList()}</div>`;
}
const composition = cells => Object.entries(cells.reduce((n, c) => { if (c) n[c.b] = (n[c.b] ?? 0) + 1; return n; }, {})).sort((a, b) => b[1] - a[1]);
const delta = (a, b) => b ? (a / b - 1) * 100 : null;
function usable() {
  if (!S.context.combos) return '<p class="note">Hive Combos are switched off at the top of the page, so the optimizer ignores them.</p>';
  const why = c => c.slots.some(s => opts.ban.includes(s[2])) ? 'ban' : !opts.mutations && c.slots.some(s => s[4]) ? 'mut' : !opts.gifted && c.slots.some(s => s[3]) ? 'gift' : '';
  const n = COMBOS.reduce((o, c) => { const w = why(c); o[w] = (o[w] ?? 0) + 1; return o; }, {});
  const skipped = [n.mut && `${n.mut} need mutations`, n.gift && `${n.gift} need gifted bees`, n.ban && `${n.ban} use a bee you left out`].filter(Boolean);
  return `<p id="usable">The optimizer can use ${n[''] ?? 0} of the ${COMBOS.length} combos.${skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''}</p>`;
}
function viewOptimize() {
  const locked = hive().filter(c => c?.k).length;
  return `<div class="form"><p>${locked ? `${locked} locked ${locked === 1 ? 'bee stays' : 'bees stay'} where ${locked === 1 ? 'it is' : 'they are'}. Every other slot may change.` : 'Nothing is locked, so every slot may change. Use the Lock tool to keep bees you already have.'}</p>
  ${usable()}
  <div class="pair"><span>Best for</span><div class="seg" id="goal"></div></div>
  <div class="pair"><label>Hive slots you own <input type="number" id="oSlots" min="25" max="50" value="${opts.slots}"></label><label>Level of new bees <input type="number" id="oLevel" min="1" max="25" value="${opts.level}"></label><label>Most mythic bees <input type="number" id="oMyth" min="0" max="50" value="${opts.maxMythic}"></label></div>
  <div class="pair"><label class="check"><input type="checkbox" id="oGift" ${opts.gifted ? 'checked' : ''}> New bees are gifted</label><label class="check"><input type="checkbox" id="oMut" ${opts.mutations ? 'checked' : ''}> Allow combos that need mutations</label></div>
  <div class="pair"><label>Balloon Blessing you usually reach <input type="number" id="oBless" min="0" max="100" value="${ctx.bless}"></label><span class="muted">0 to 100, with about 15 Buoyant Bees${S.context.bless == null ? '. Set from your gear' : ''}</span></div>
  <div class="pair"><label>Combos <select id="oPrefer">${Object.entries(PREFER).map(([k, [t]]) => `<option value="${k}" ${k === opts.prefer ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
  <div class="pair"><label>Lobbed tokens you catch <input type="range" id="oLob" min="0" max="100" step="5" value="${Math.round(S.context.lob * 100)}"> <output id="lobOut">${Math.round(S.context.lob * 100)}%</output></label><label>Search <select id="oEffort"><option value="quick">Quick</option><option value="normal">Normal</option><option value="long">Thorough</option></select></label></div>
  <details ${opts.ban.length ? 'open' : ''}><summary>Bees to leave out (${opts.ban.length})</summary><div class="bans">${BEES.map(b => `<button type="button" data-ban="${b.id}" aria-pressed="${opts.ban.includes(b.id)}">${b.name}</button>`).join('')}</div></details>
  <div><button type="button" class="main" id="run">${S.worker ? 'Stop' : 'Find better hives'}</button></div><progress id="bar" max="1" value="0" ${S.worker ? '' : 'hidden'} aria-label="Search progress"></progress></div><div id="found">${foundHtml()}</div>`;
}
function foundHtml() {
  if (!S.results) return '';
  const { list, before, goal, c } = S.results, name = GOALS[goal].toLowerCase();
  return list.map((r, k) => {
    const e = evaluate(r.cells, c), key = goal === 'honey' ? 'honey' : goal, d = before.n ? delta(e[key], before[key]) : null;
    const reasons = e.active.map((a, n) => `<li><span class="dot" style="background:${RING[n % RING.length]}"></span><strong>${esc(COMBO[a.id].name)}</strong>: ${COMBO[a.id].effects.map(esc).join(', ')}</li>`).join('');
    return `<div class="result"><h3>Option ${k + 1}: ${key === 'capacity' ? `×${e.capacity.toFixed(2)}` : num(e[key])} ${key === 'honey' ? 'honey score' : name}${d == null ? '' : ` <span class="${d >= 0 ? 'up' : 'down'}">${signed(d)}</span>`}</h3>
    <div class="res">${miniHive(r.cells, e.active)}<div>
    <p class="muted">Honey ${num(e.honey)}, convert rate ${num(e.convert)}/s, capacity ×${e.capacity.toFixed(2)}, attack ${num(e.attack)}</p>${timeBar(e)}
    <p class="muted">${composition(r.cells).map(([b, n]) => `${n} ${BEE[b].name}`).join(', ')}</p>
    <div><strong>Why it works</strong>${whyList(explain(r.cells, c, before))}<p class="muted">An estimate, like the score. “Without” means that combo is broken, or those bees are swapped for plain Stubborn Bees.</p><p>${boostLine(r.cells, c)}</p></div>
    ${reasons ? `<details><summary>${e.active.length} active combos</summary><ul class="why">${reasons}</ul></details>` : ''}</div></div>
    <div class="pair" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="main" data-use="${k}">Use in Hive ${S.cur}</button><button type="button" data-other="${k}">Put in Hive ${S.cur === 'A' ? 'B' : 'A'}</button></div></div>`;
  }).join('') + (list.length ? '<p class="note">These percentages come from an estimate, and it overrates mixed hives compared with guide builds. Use the options as ideas, and test one change at a time in the game before you spend rare items.</p>' : '');
}
function boostLine(cells, c) {
  const b = rankBoosts(cells, c).filter(x => !x.rare).slice(0, 2), s = bestStat(cells, c);
  return b.length ? `Boost first with ${b.map(x => esc(x.name)).join(' and ')}. Look for ${esc(s.name.toLowerCase())} on beequips and amulets.` : '';
}
/* ---------- my gear ---------- */
const ownCount = () => Object.keys(S.context.own).filter(k => k !== 'field').length;
function viewGear() { const { own, gear, col } = S.context; return gearView({ own, level: gear, col, open: S.open, back: S.lastOwn, cells: hive(), wearing: result.wearing }); }
/** Fills in what each item is worth to this hive, without redrawing the inputs */
function gearWorth() {
  const { own, gear, col } = S.context, h = hive();
  for (const [k, o] of without(own, gear, col)) {
    const el = document.querySelector(`[data-worth="${k}"]`); if (!el) continue;
    const g = result.n ? (result.honey / evaluate(h, { ...ctx, wear: gearFor(gear, col, o) }, result.active).honey - 1) * 100 : 0;
    el.textContent = !result.n || Math.abs(g) < 0.05 ? '' : signed(g); el.className = `worth ${g > 0 ? 'up' : 'down'}`;
  }
  document.querySelectorAll('[data-sum]').forEach(el => { el.textContent = summary(el.dataset.sum, own, gear, col); });
  let text = result.n ? 'This is a typical set. Nothing here is your own yet.' : 'Add some bees first to see what each item is worth.';
  if (result.n && Object.keys(own).length) { const c = makeContext({ ...S.context, own: {} }), d = (result.honey * ctx.unit / (evaluate(h, c).honey * c.unit) - 1) * 100; text = `With your gear this hive makes about <strong class="${d >= 0 ? 'up' : 'down'}">${signed(d)}</strong> honey compared with typical ${GEAR[gear].toLowerCase()} gear.`; }
  $('gearCmp').innerHTML = text;
}
/** Number fields keep their place: only a change of layout redraws the page */
function gearChanged(redraw, focus) {
  ctx = makeContext(S.context); result = evaluate(hive(), ctx); drawTop(); drawHive(); persist();
  if (redraw) { drawView(); if (focus) $(focus)?.focus({ preventScroll: true }); } else gearWorth();
}

const gearList = () => { const g = ctx.wear, on = new Set(result.wearing.map(([i]) => i)), items = [...g.items, ...g.list.map((e, i) => [on.has(i) ? e.n : `${e.n} (nobody can wear it)`, ...Object.entries(e.h).map(([t, v]) => fill(t, +v.toFixed(2)))])]; return items.length ? `<details style="margin-top:14px"><summary>Gear counted (${GEAR[S.context.gear].toLowerCase()}${ownCount() ? ', with your own items' : ''})</summary><p class="muted">Average rolls, not perfect ones, except for what you filled in under My gear.</p><table><tbody>${items.map(([n, ...e]) => `<tr><td>${esc(n)}</td><td>${e.map(t => esc(pretty(t))).join(', ')}</td></tr>`).join('')}</tbody></table></details>` : ''; };
function viewBoosts() {
  if (!result.n) return '<p>Add some bees first. Then this page shows which boosts help this hive most.</p>';
  const h = hive(), up = v => `<span class="${v >= 0.005 ? 'up' : ''}">${signed(v * 100)}</span>`, list = rankBoosts(h, ctx), stats = rankStats(h, ctx), bl = blessingGain(h, ctx);
  const bees = h.filter(Boolean), level = bees.reduce((n, c) => n + c.l, 0) / bees.length, blue = S.context.col === 'b', macro = S.context.style === 'macro';
  const row = b => `<tr><td><strong>${esc(b.name)}</strong><br><span class="muted">${esc(b.time)}. ${esc(b.note ?? b.add.join(', '))}</span></td><td>${up(b.gain)}</td></tr>`;
  return `<h2>Do this first</h2><ul class="why steps">
  ${blue ? `<li><strong>${macro ? 'Keep the cheap boosts running while you macro' : 'Start with the cheap boosts'}.</strong> Guides keep the Blue Field Booster and Blue Extract going all the time, and add Oil when there is enough fruit.${list.find(b => b.name === 'Enzymes').gain < 0.02 ? ' They also use Enzymes for the convert rate, but its 10% instant conversion cancels that out for this hive.' : ' Enzymes help here too, for the convert rate.'}</li>` : '<li><strong>Use the free field booster.</strong> It costs nothing and is ready every 45 minutes. Collect in the field it picks.</li>'}
  <li><strong>Keep your nectars up.</strong> One guide ranks nectar as the biggest honey buff. Use your planters all the time.</li>
  ${bl != null ? `<li><strong>Raise your Balloon Blessing.</strong> Ten more stacks are worth ${up(bl)} here, every hour you macro. Boost Pine Tree Forest to ×3 or ×4 with Glitter and then Loaded Dice, stay for all 15 minutes to fill balloons, then convert the hive balloon. The blessing lasts 1 hour, and fully converting a balloon refreshes it.</li>` : ''}
  <li><strong>${level < 17 ? 'Save your rare items' : 'Practise before you spend rare items'}.</strong> ${level < 17 ? `Your bees average level ${level.toFixed(0)}. Guides keep Glitter, Super Smoothies and Marshmallow Bees for the endgame, because a honey boost before that is worth only a few hours of macroing.` : 'Guides warn that the first 5 to 10 big boosts usually go badly.'}</li></ul>
  <h2>Boosts for this hive</h2><p class="muted">Honey while the boost is active, with nothing else running (estimate)</p>
  <table><tbody>${list.filter(b => !b.rare).map(row).join('')}</tbody></table>
  <h2>Rare items, best saved for a big boost</h2><table><tbody>${list.filter(b => b.rare).map(row).join('')}</tbody></table>
  <h2>What to look for on gear</h2><p class="muted">Honey gained from 20% more of each: use it to choose beequips, amulets and gear</p>${blue ? '<p class="note">Avoid instant conversion on a blue hive. That pollen skips the balloon, so it misses Balloon Blessing, Shimmering Honey and your other bonuses at the hive.</p>' : ''}
  <table><tbody>${stats.map(s => `<tr><td>${esc(s.name)}</td><td>${up(s.gain)}</td></tr>`).join('')}</tbody></table>
  <p class="note">Item numbers come from the wiki. The advice comes from <a href="https://bssmeta.org/guides/boosting">BSSMeta's boosting guide</a>. The gains are this model's estimate.</p>`;
}
function viewCompare() {
  const a = evaluate(S.hives.A, ctx), b = evaluate(S.hives.B, ctx);
  if (!a.n || !b.n) return `<p>Hive ${a.n ? 'B' : 'A'} is empty. Fill it, open a friend's link, or send an optimizer result there to compare.</p>`;
  const row = (t, x, y, f) => { const d = delta(y, x); return `<tr><td>${t}</td><td>${f(x)}</td><td>${f(y)}</td><td class="${Math.abs(d) < 0.05 ? '' : d > 0 ? 'up' : 'down'}">${Math.abs(d) < 0.05 ? 'same' : signed(d)}</td></tr>`; };
  const ca = Object.fromEntries(composition(S.hives.A)), cb = Object.fromEntries(composition(S.hives.B));
  const diff = Object.keys({ ...ca, ...cb }).filter(k => (ca[k] ?? 0) !== (cb[k] ?? 0)).sort((x, y) => Math.abs((cb[y] ?? 0) - (ca[y] ?? 0)) - Math.abs((cb[x] ?? 0) - (ca[x] ?? 0)));
  const only = (x, y) => x.active.filter(m => !y.active.some(n => n.id === m.id)).map(m => esc(COMBO[m.id].name)).join(', ') || 'none';
  return `<table><thead><tr><th></th><th>Hive A</th><th>Hive B</th><th>B against A</th></tr></thead><tbody>${row('Honey score (est.)', a.honey, b.honey, num)}${row('Attack', a.attack, b.attack, num)}${row('Capacity', a.capacity, b.capacity, v => `×${v.toFixed(2)}`)}${row('Convert rate', a.convert, b.convert, num)}${row('Instant conversion (est.)', a.ic, b.ic, v => pct(v))}${row('Time converting (est.)', a.hive, b.hive, v => pct(v))}${row('Critical chance (est.)', a.crit, b.crit, v => pct(v))}</tbody></table>
  <h2>Combos</h2><p><strong>Only in A:</strong> ${only(a, b)}</p><p><strong>Only in B:</strong> ${only(b, a)}</p>
  <h2>Different bees</h2>${diff.length ? `<table><thead><tr><th>Bee</th><th>A</th><th>B</th></tr></thead><tbody>${diff.map(k => `<tr><td>${BEE[k].name}</td><td>${ca[k] ?? 0}</td><td>${cb[k] ?? 0}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Both hives have the same bees.</p>'}`;
}
const viewHow = () => `<div class="prose"><h2>What the honey score means</h2><p>100 is a hive of fifty level 10 Basic Bees with the same gear, so only compare scores at the same gear level. A score of 300 means the model expects about three times as much. It is not honey per hour, and it leaves out the items you use. Equipment, amulets, beequips, badges and nectars are typical for the stage you pick at the top, unless you fill in your own under My gear.</p>
<h2>From the game</h2><ul><li>Bee stats, gifted hive bonuses and level growth, from the wiki.</li><li>How often every ability token appears, how long it stays, and how strong its buff is. From these, the model works out how many Boost, Focus or Baby Love stacks a hive keeps up.</li><li>Bee passives: Shimmering Honey (Diamond), Balloon Enthusiast (Buoyant), Gathering Bubbles and Gathering Flames.</li><li>Balloon Blessing: at 100 stacks it gives ×4 Capacity and ×2.5 Honey at Hive. Pollen under a balloon goes into the balloon instead of your bag.</li><li>The stats of masks, bags, belts, boots, guards and tools, the roll ranges of amulets, the stats, limits and wearing rules of all 41 beequips, badge tiers, nectar strengths, and the Pop Star, Scorching Star and Gummy Star passives with Bubble Bloat.</li><li>Each source of unique instant conversion works on what the others left: two of 50% make 75%.</li><li>All 204 combo shapes and bonuses. Two fan sites list them identically.</li><li>Columns 2 and 4 sit half a slot higher, so you can copy a layout slot by slot.</li></ul>
<h2>Estimated for this tool</h2><ul><li>How many tokens you walk over, how many marks you stand in, how many bubbles you pop, and how fast flowers run out of pollen.</li><li>The strength of Beamstorm, pulses, Fetch, Tornado and Glitch. The wiki gives no exact numbers for these.</li><li>Which gear, beequips, badges and nectars belong to mid, late and end game. Amulets and beequips get average rolls, not perfect ones, and nectars count as half full. Each beequip goes to the best bee in the hive that can wear it.</li><li>Time spent collecting, converting and walking. More convert rate means less time at the hive, so more honey.</li><li>How many blessing stacks a hive reaches, from your setting and the pollen that ends up in balloons. Instant conversion lowers it.</li><li>Macro counts fewer lobbed tokens, aimed throws and targets hit, and more walking.</li><li>Shooting Stars, and combos that depend on planters, blooms or gear. You can change each guess in the Combos tab. Combos such as "Focus lobs Buzz Bomb" are worked out from token times.</li><li>Mutations use a middle strength. Digital and Tabby Bee count as half grown.</li></ul>
<h2>Assumed combo rules</h2><ul><li>A bee counts for one combo, and the same combo counts once.</li><li>When combos share a bee, the more valuable one counts. The game may choose differently.</li><li>Flipped shapes do not count. Fan sites believe this, but nobody has confirmed it.</li></ul>
<p>The model likes variety more than guide writers do, so its results score above guide builds. Trust small differences least. Hive Combos were still in the Test Realm when this list was made (${COMBO_DATE}), and they can change.</p></div>`;
function drawView() {
  $('view').innerHTML = { score: viewScore, gear: viewGear, combos: viewCombos, optimize: viewOptimize, boosts: viewBoosts, compare: viewCompare, how: viewHow }[S.tab]();
  if (S.tab === 'gear') gearWorth();
  if (S.tab === 'optimize') { seg($('goal'), GOALS, S.context.goal, k => { S.context.goal = k; recontext(); }); $('oEffort').value = opts.effort; }
}
$('view').addEventListener('toggle', e => { const box = e.target.dataset?.box; if (box) S.open[e.target.open ? 'add' : 'delete'](box); if (e.target.matches('.whybox')) S.whyOpen = e.target.open; }, true);
$('view').addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'cq') { S.filter.q = t.value; $('clist').innerHTML = comboList(); }
  if (t.id === 'oLob') $('lobOut').textContent = `${t.value}%`;
});
$('view').addEventListener('change', e => {
  const t = e.target, f = S.filter;
  if (t.dataset.gear) {
    const r = changeGear(S.context.own, S.context.gear, S.context.col, t);
    if (r.error) { toast(r.error); return drawView(); }
    if (r.open) S.open.add(r.open);
    return gearChanged(r.redraw, t.id);
  }
  if (t.id === 'cm' || t.id === 'cg' || t.id === 'cu') { f[{ cm: 'mine', cg: 'gifted', cu: 'mut' }[t.id]] = t.checked; $('clist').innerHTML = comboList(); }
  else if (t.dataset.est) { const v = parseFloat(t.value); if (Number.isFinite(v)) S.context.est[t.dataset.est] = Math.min(100, Math.max(-50, v)); recontext(); }
  else if (t.id === 'oSlots') t.value = opts.slots = clampInt(t.value, 25, 50, opts.slots);
  else if (t.id === 'oLevel') t.value = opts.level = clampInt(t.value, 1, 25, opts.level);
  else if (t.id === 'oMyth') t.value = opts.maxMythic = clampInt(t.value, 0, 50, opts.maxMythic);
  else if (t.id === 'oGift' || t.id === 'oMut') { opts[t.id === 'oGift' ? 'gifted' : 'mutations'] = t.checked; $('usable')?.replaceWith(document.createRange().createContextualFragment(usable())); }
  else if (t.id === 'oPrefer') opts.prefer = t.value;
  else if (t.id === 'oEffort') opts.effort = t.value;
  else if (t.id === 'oBless') { S.context.bless = clampInt(t.value, 0, 100, ctx.bless); recontext(); }
  else if (t.id === 'oLob') { S.context.lob = t.value / 100; recontext(); }
  persist();
});
$('view').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.greset) { S.lastOwn = S.context.own; S.context.own = {}; gearChanged(true); }
  else if (d.gback) { S.context.own = S.lastOwn; S.lastOwn = null; gearChanged(true); }
  else if (d.gclear) { S.context.own.beequips = []; gearChanged(true, 'g-bqnew'); }
  else if (d.gdel) { removeGear(S.context.own, d.gdel); gearChanged(true); }
  else if (d.gadd) { const no = addGear(S.context.own, d.gadd, $); if (no) return toast(no); gearChanged(true, d.gadd === 'extra' ? 'g-exval' : 'g-bqnew'); }
  else if (d.place) { S.placing = d.place; S.first = null; drawTools(); toast(`Click a slot to place ${COMBO[d.place].name}.`); if (innerWidth <= 760) $('hive').scrollIntoView({ block: 'center' }); }
  else if (d.unest) { delete S.context.est[d.unest]; recontext(); }
  else if (d.near) { const m = nearMisses(hive(), result.active, ctx.weight, 6)[+d.near]; if (!m) return; const [, , bee, g, mu] = m.need, now = hive()[m.slot]; remember(); hive()[m.slot] = cell(bee, now?.l ?? S.brush.l, !!g || (now?.g ?? S.brush.g), mu); refresh(); }
  else if (d.ban) { opts.ban = opts.ban.includes(d.ban) ? opts.ban.filter(x => x !== d.ban) : [...opts.ban, d.ban]; b.setAttribute('aria-pressed', opts.ban.includes(d.ban)); b.closest('details').querySelector('summary').textContent = `Bees to leave out (${opts.ban.length})`; $('usable')?.replaceWith(document.createRange().createContextualFragment(usable())); persist(); }
  else if (b.id === 'run') S.worker ? stopRun() : startRun();
  else if (d.use) { remember(); setHive(S.results.list[+d.use].cells); refresh(); toast(`Hive ${S.cur} updated. Undo brings the old one back.`); }
  else if (d.other) { const o = S.cur === 'A' ? 'B' : 'A'; S.undo[o].push(S.hives[o]); setHive(S.results.list[+d.other].cells, o); S.tab = 'compare'; drawTabs(); refresh(); toast(`Placed in Hive ${o}.`); }
});
function stopRun() { S.worker?.terminate(); S.worker = null; if (S.tab === 'optimize') drawView(); }
function startRun() {
  const [steps, runs] = { quick: [6000, 2], normal: [16000, 4], long: [45000, 6] }[opts.effort], context = structuredClone(S.context), goal = context.goal, c = ctx, before = result;
  S.results = null;
  const w = S.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => {
    if (w !== S.worker) return;
    if (data.progress != null) { const bar = $('bar'); if (bar) bar.value = data.progress; return; }
    if (data.done) S.results = { list: data.done, before, goal, c }; else toast(`The search failed: ${data.error}`);
    stopRun();
  };
  w.onerror = () => { if (w === S.worker) { toast('The search could not start in this browser.'); stopRun(); } };
  w.postMessage({ cells: hive(), context, options: { slots: opts.slots, level: opts.level, gifted: opts.gifted, mutations: opts.mutations, maxMythic: opts.maxMythic, ban: opts.ban, comboBonus: PREFER[opts.prefer][1], steps, runs, seed: Date.now() % 1e9 } });
  drawView();
}

/* ---------- glue ---------- */
function refresh() { result = evaluate(hive(), ctx); drawHive(); $('undo').disabled = !S.undo[S.cur].length; if (!(S.tab === 'optimize' && S.worker)) drawView(); persist(); }
function recontext() { ctx = makeContext(S.context); drawTop(); refresh(); }
function drawTop() {
  seg($('field'), Object.fromEntries(Object.entries(COLORS).map(([k, [n, c]]) => [k, `<span class="dot" style="background:${c}"></span>${n}`])), S.context.col, k => { S.context.col = k; recontext(); });
  seg($('style'), STYLES, S.context.style, k => { S.context.style = k; S.context.lob = k === 'macro' ? 0.1 : 0.6; recontext(); });
  seg($('which'), { A: 'Hive A', B: 'Hive B' }, S.cur, k => { S.cur = k; S.first = null; drawTop(); refresh(); });
  $('combosOn').checked = S.context.combos; $('gear').value = S.context.gear; $('myGear').textContent = ownCount() ? `My gear (${ownCount()})` : 'My gear';
}
/** A shared hive opens as Hive B. Your Hive A is never touched, and an existing Hive B is kept under your saved hives. */
function openLink() {
  const code = location.hash.slice(1); if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  const cells = code[0] in COLORS ? decode(code.slice(1)) : null;
  if (!cells) return toast('That link is broken or incomplete. Your own hives are unchanged.');
  const now = S.hives.B;
  if (now.some(Boolean) && encode(now) !== encode(cells) && !S.saved.some(s => s.code === encode(now))) S.saved.push({ name: `Hive B, ${new Date().toLocaleDateString('en-GB')}`, ...pack(now) });
  S.hives.B = cells; S.undo.B = []; S.cur = 'B'; S.context.col = code[0]; recontext(); drawLoad();
  toast('Opened the shared hive as Hive B. Your Hive A is unchanged.');
}
addEventListener('hashchange', openLink);
drawTop(); drawTools(); drawBees(); drawBrush(); drawTabs(); drawLoad(); refresh(); openLink();
