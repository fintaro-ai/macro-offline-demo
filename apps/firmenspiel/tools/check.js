// Prüft alle Handgriffe gegen data/FORMAT.md.  Aufruf: node tools/check.js [haus …]
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'data');
const only = process.argv.slice(2);
const all = [], errs = [];
global.V = { add: (house, list) => list.forEach(f => all.push({ ...f, house })) };
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') && !['firma.js', 'runde.js', 'touren.js'].includes(f))) {
  if (only.length && !only.includes(f.replace('.js', ''))) continue;
  try { new Function('V', fs.readFileSync(path.join(dir, f), 'utf8'))(global.V); } catch (e) { errs.push(`${f}: ${e.message}`); }
}
const seen = new Set(), names = new Map();
const E = (f, m) => errs.push(`${f.house}/${f.id}: ${m}`);
const len = (f, s, n, w) => { if (typeof s !== 'string' || !s.trim()) E(f, `${w} fehlt`); else if (s.length > n) E(f, `${w} zu lang (${s.length}/${n}): ${s}`); };
const cnt = (f, a, lo, hi, w) => { if (!Array.isArray(a) || a.length < lo || a.length > hi) { E(f, `${w}: ${a && a.length} statt ${lo} bis ${hi}`); return false; } return true; };
const uniq = (f, a, w) => { if (new Set(a).size !== a.length) E(f, `${w}: doppelte Texte`); };
const T = {
  sort(f, d) { if (!cnt(f, d.bins, 2, 3, 'bins') || !cnt(f, d.cards, 5, 7, 'cards')) return; d.bins.forEach(b => len(f, b, 16, 'Fach')); d.cards.forEach(c => { len(f, c[0], 48, 'Karte'); if (!(c[1] in d.bins)) E(f, 'Karte ohne Fach'); }); d.bins.forEach((b, i) => d.cards.some(c => c[1] === i) || E(f, `Fach ${b} leer`)); uniq(f, d.cards.map(c => c[0]), 'Karten'); },
  link(f, d) { if (!cnt(f, d.pairs, 3, 5, 'pairs')) return; d.pairs.forEach(p => { len(f, p[0], 26, 'links'); len(f, p[1], 26, 'rechts'); }); uniq(f, d.pairs.flat(), 'Paare'); },
  time(f, d) { cnt(f, d.steps, 3, 4, 'steps') && d.steps.forEach(s => len(f, s, 28, 'Schritt')); len(f, d.act, 14, 'act'); if (!(d.speed >= .8 && d.speed <= 1.5)) E(f, 'speed'); },
  hop(f, d) { len(f, d.root, 20, 'root'); if (!cnt(f, d.levels, 3, 4, 'levels')) return; d.levels.forEach(l => { if (cnt(f, l.opts, 3, 3, 'opts')) { l.opts.forEach(o => len(f, o, 40, 'Knoten')); uniq(f, l.opts, 'Knoten'); } if (![0, 1, 2].includes(l.ok)) E(f, 'ok'); }); },
  find(f, d) { if (!cnt(f, d.chips, 4, 5, 'chips') || !cnt(f, d.items, 7, 9, 'items')) return; d.chips.forEach(c => len(f, c[0], 14, 'Chip')); d.items.forEach(i => len(f, i[0], 34, 'Eintrag')); uniq(f, d.items.map(i => i[0]), 'Einträge'); const t = d.items[d.target]; if (!t) return E(f, 'target'); const need = d.chips.map(c => c[1]).filter(k => t[1].includes(k)); const left = d.items.filter(i => need.every(k => i[1].includes(k))); if (left.length !== 1) E(f, `mit allen passenden Chips bleiben ${left.length} Treffer`); if (need.length < 2) E(f, 'Ziel braucht mindestens 2 Chips'); d.chips.forEach(c => d.items.some(i => i[1].includes(c[1])) || E(f, `Chip ${c[0]} trifft nichts`)); },
  slot(f, d) { len(f, d.rule, 60, 'rule'); if (!cnt(f, d.days, 2, 4, 'days')) return; let ok = 0, any = 0; const free = (day, h) => !d.busy.some(b => b[0] === day && h >= b[1] && h < b[2]); for (let day = 0; day < d.days.length; day++) for (let h = d.from; h + d.len <= d.from + 8; h++) { let fr = true; for (let k = 0; k < d.len; k++) fr = fr && free(day, h + k); if (fr) { any++; if (day === d.want[0] && h >= d.want[1] && h + d.len <= d.want[2]) ok++; } } if (!ok) E(f, 'kein passender Platz'); d.busy.forEach(b => { if (b[1] < d.from || b[2] > d.from + 8 || b[2] <= b[1]) E(f, `busy außerhalb: ${b}`); }); },
  judge(f, d) { len(f, d.yes, 14, 'yes'); len(f, d.no, 14, 'no'); if (!cnt(f, d.cases, 3, 4, 'cases')) return; d.cases.forEach(c => { len(f, c.t, 44, 't'); len(f, c.d, 90, 'd'); len(f, c.why, 70, 'why'); }); if (new Set(d.cases.map(c => !!c.ok)).size < 2) E(f, 'nur eine Antwortart'); },
  order(f, d) { cnt(f, d.steps, 4, 5, 'steps') && d.steps.forEach(s => len(f, s, 34, 'Schritt')); uniq(f, d.steps || [], 'Schritte'); },
  mix(f, d) { if (!cnt(f, d.sliders, 2, 3, 'sliders')) return; d.sliders.forEach(s => { len(f, s.n, 18, 'n'); len(f, s.low, 18, 'low'); len(f, s.high, 18, 'high'); if (s.hi - s.lo < 14) E(f, 'Bereich zu eng'); if (s.start >= s.lo && s.start <= s.hi) E(f, 'start liegt im Ziel'); if (s.lo < 0 || s.hi > 100) E(f, 'Bereich'); }); },
  mark(f, d) { if (!['schwarz', 'gelb', 'weg'].includes(d.mode)) E(f, 'mode'); const m = (d.text || '').match(/\[\[(.+?)\]\]/g) || []; if (m.length < 2 || m.length > 5) E(f, `${m.length} Markierungen`); m.forEach(x => { if (x.slice(2, -2).split(/\s+/).length > 2) E(f, `Markierung zu lang: ${x}`); }); const L = (d.text || '').replace(/\[\[|\]\]/g, '').length; if (L < 60 || L > 200) E(f, `Textlänge ${L}`); },
  calc(f, d) { if (!cnt(f, d.rows, 3, 4, 'rows') || !cnt(f, d.opts, 3, 3, 'opts')) return; d.rows.forEach(r => { if (r.length !== d.head.length) E(f, 'Spalten'); }); if (d.head.length < 2 || d.head.length > 3) E(f, 'head'); len(f, d.result, 14, 'result'); len(f, d.label, 18, 'label'); d.opts.forEach(o => len(f, o, 30, 'Formel')); if (!(d.ok in d.opts)) E(f, 'ok'); },
  draw(f, d) { if (!cnt(f, d.nodes, 4, 6, 'nodes') || !cnt(f, d.edges, 3, 6, 'edges')) return; d.nodes.forEach((n, i) => { len(f, n[2], 14, 'Knoten'); if (n[0] < 14 || n[0] > 86 || n[1] < 14 || n[1] > 86) E(f, `Knoten ${n[2]} am Rand`); d.nodes.slice(i + 1).forEach(m => { if (Math.abs(n[0] - m[0]) < 28 && Math.abs(n[1] - m[1]) < 20) E(f, `Knoten ${n[2]} und ${m[2]} zu nah`); }); }); d.edges.forEach(e => { if (!d.nodes[e[0]] || !d.nodes[e[1]] || e[0] === e[1]) E(f, 'Kante'); }); },
  compose(f, d) { if (!cnt(f, d.slots, 3, 3, 'slots')) return; d.slots.forEach(s => { len(f, s.n, 18, 'Fach'); if (cnt(f, s.opts, 3, 3, 'opts')) s.opts.forEach(o => len(f, o, 52, 'Baustein')); if (![0, 1, 2].includes(s.ok)) E(f, 'ok'); }); },
  catch(f, d) { cnt(f, d.good, 3, 5, 'good') && d.good.forEach(s => len(f, s, 20, 'gut')); cnt(f, d.bad, 2, 4, 'bad') && d.bad.forEach(s => len(f, s, 20, 'schlecht')); if (!(d.need >= 5 && d.need <= 8)) E(f, 'need'); },
  route(f, d) { if (!cnt(f, d.lanes, 3, 4, 'lanes')) return; len(f, d.unit, 12, 'unit'); d.lanes.forEach(l => { len(f, l.n, 18, 'Posten'); len(f, l.tip, 26, 'tip'); }); const s = d.lanes.reduce((a, l) => a + l.need, 0); if (s !== d.total) E(f, `Summe ${s} statt ${d.total}`); if (d.total < 6 || d.total > 14) E(f, 'total'); },
  memo(f, d) { if (!cnt(f, d.pairs, 3, 4, 'pairs')) return; d.pairs.forEach(p => { len(f, p[0], 16, 'Karte'); len(f, p[1], 16, 'Karte'); }); uniq(f, d.pairs.flat(), 'Karten'); },
};
const byHouse = {}; let prev = null;
for (const f of all) {
  if (!/^[a-z0-9-]+$/.test(f.id || '')) E(f, 'id');
  if (seen.has(f.id)) E(f, 'id doppelt'); seen.add(f.id);
  if (names.has(f.name)) E(f, `Name doppelt mit ${names.get(f.name)}`); names.set(f.name, f.id);
  if (!f.id.startsWith(f.house + '-')) E(f, 'id ohne Haus-Kürzel'); const neu = f.id.includes('-neu-');
  len(f, f.name, 34, 'name'); len(f, f.line, 120, 'line'); len(f, f.order, 95, 'order'); len(f, f.done, 100, 'done');
  if (!['da', 'bau', 'plan', 'idee'].includes(f.status)) E(f, 'status');
  if (!T[f.type]) { E(f, `Typ ${f.type}`); continue; }
  len(f, f.data.q, 80, 'q'); T[f.type](f, f.data);
  const txt = JSON.stringify(f); if (/[–—]/.test(txt)) E(f, 'Gedankenstrich'); if (/\p{Extended_Pictographic}/u.test(txt)) E(f, 'Emoji'); if (/[\u16A0-\u16FF]/.test(txt)) E(f, 'Rune');
  if (neu) continue; const h = byHouse[f.house] ??= {}; h[f.type] = (h[f.type] || 0) + 1;
  if (prev && prev.house === f.house && prev.type === f.type) E(f, 'gleicher Typ wie direkt davor'); prev = f;
}
for (const [h, t] of Object.entries(byHouse)) for (const [k, n] of Object.entries(t)) if (n > 3) errs.push(`${h}: Typ ${k} kommt ${n} Mal vor`);
// Jede Funktion aus dem Katalog muss genau einmal vorkommen, mit ehrlichem Status.
for (const f of fs.readdirSync(path.join(dir, '..', 'katalog')).filter(f => f.endsWith('.json'))) { const h = f.replace('.json', ''); if (only.length && !only.includes(h)) continue; const k = JSON.parse(fs.readFileSync(path.join(dir, '..', 'katalog', f), 'utf8')), mine = all.filter(x => x.house === h); for (const c of k) { const m = mine.find(x => x.id === c.id); if (!m) errs.push(`${h}: ${c.id} fehlt`); else if (m.status !== c.status) errs.push(`${h}: ${c.id} Status ${m.status} statt ${c.status}`); } for (const m of mine) if (!m.id.includes('-neu-') && !k.some(c => c.id === m.id)) errs.push(`${h}: ${m.id} steht nicht im Katalog`); }
const st = {}; all.forEach(f => st[f.status] = (st[f.status] || 0) + 1);
console.log(`${all.length} Handgriffe`, JSON.stringify(st), JSON.stringify(Object.fromEntries(Object.entries(byHouse).map(([h, t]) => [h, Object.values(t).reduce((a, b) => a + b, 0)]))));
if (errs.length) { console.log(errs.join('\n')); process.exit(1); } console.log('alles in Ordnung');
