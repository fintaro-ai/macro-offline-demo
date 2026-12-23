// „Level“: die Karte zu js/level.js. Ein Weg führt vom Eingang durch acht Landschaften der Firma bis zum Haupthaus auf dem Hügel.
// Zweck: Auf einen Blick sehen, wo man steht und was als Nächstes kommt. Ein großer Knopf bringt einen direkt in die nächste Lage.
// Was etwas bedeutet: goldener Weg = geschafft · Biene = hier geht es weiter · sechs Ecken = Prüfung, mehrere Leute wollen gleichzeitig etwas · Sterne = wie es gelöst wurde.
// Nichts ist gesperrt: Jeder Punkt lässt sich antippen. Handy: der Weg klettert nach oben, bedient wird unten. Computer: die ganze Insel zum Ziehen und Nähern, daneben die nächste Lage.
// Unten steht immer dieselbe Zeile: links alle Etappen, in der Mitte KIRA, rechts das eine, was gerade hilft (Handy: zurück zu meinem Level oder heute auffrischen, Computer: ganze Karte).
{
  const S = V.S, G = V.G, U = V.ui, el = V.el, ic = U.ic, L = V.level, Q = L.stift, { F, misch } = Q, W = V.levelwelten, body = document.body, ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  const klemm = (x, a, b) => Math.max(a, Math.min(b, x)), eins = (n, a, b) => `${n} ${n === 1 ? a : b}`, vor = id => (V.arbeit.von(id)?.name || V.people[id]?.name || '').split(' ')[0];
  const btn = (t, c, f, bild) => { const b = el('button', c); b.type = 'button'; if (bild) b.append(ic(bild)); if (t) b.append(el('span', '', t)); b.onclick = () => { V.sfx.start(); V.sfx.tap(); f(); }; return b; };
  // Boden je Landschaft: Wiese, Weizen, Rosen, Lavendel, Garten, Blaustern, Strand, Klee
  const DUNKEL = h => misch(h, '#0f1c44', .76), FB = h => F(h, DUNKEL(h));
  const BODEN = { start: '#d5e39d', post: '#f0d79f', kunde: '#f2c9bd', plan: '#d6cbec', wissen: '#b2d78c', ki: '#c4d3f3', schutz: '#eedfae', firma: '#a6d7a4' };
  let host = null, w = null, ab = null, beob = null, form = '', P = {}, K = {}, bieneBei = '', flug = 0, kam = null, frei = null, gebaut = '';

  /* ==================== Weg: weiche Linie durch Punkte, Knoten in gleichen Abständen ==================== */
  const linie = (p, n = 12) => {
    const l = []; let s = 0; for (let i = 0; i < p.length - 1; i++) { const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]]; for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t), q = [f(0), f(1)], v = l[l.length - 1]; s += v ? Math.hypot(q[0] - v[0], q[1] - v[1]) : 0; l.push([...q, s]); } } return l;
  };
  const bei = (l, s) => { s = klemm(s, 0, l[l.length - 1][2]); let a = 0, b = l.length - 1; while (b - a > 1) { const m = a + b >> 1; l[m][2] <= s ? a = m : b = m; } const t = (s - l[a][2]) / ((l[b][2] - l[a][2]) || 1); return [l[a][0] + (l[b][0] - l[a][0]) * t, l[a][1] + (l[b][1] - l[a][1]) * t]; };
  const stueck = (l, a, b) => { const p = [bei(l, a), ...l.filter(x => x[2] > a && x[2] < b), bei(l, b)]; return 'M' + p.map(x => `${x[0].toFixed(1)} ${x[1].toFixed(1)}`).join('L'); };
  const rund = p => { const n = p.length, g = i => p[(i + n) % n]; let d = `M${g(0).join(' ')}`; for (let i = 0; i < n; i++) { const [a, b, c, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; d += `C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c.join(' ')}`; } return d + 'Z'; };
  const zufall = n => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- Was in der Landschaft steht ---------- */
  const bei0 = (x, y, s, f) => `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s})">${f}</g>`;
  const blumen = c => [[-9, 2], [0, -4], [9, 3], [3, 6]].map(([x, y]) => `<path d="M${x} ${y}v-9" style="stroke:light-dark(#5d9a4a,#2c5b3a);stroke-width:1.800"/><circle cx="${x}" cy="${y - 11}" r="4" style="${F(c)}"/><circle cx="${x}" cy="${y - 11}" r="1.500" style="${F('#ffe9a8')}"/>`).join('');
  const busch = c => `<ellipse cx="2" cy="2" rx="19" ry="7" style="fill:#0d1a33;opacity:.13"/><circle cx="-9" cy="-6" r="9" style="${F(misch(c, '#1b3b2a', .14))}"/><circle cx="8" cy="-6" r="10" style="${F(c)}"/><circle cy="-11" r="10" style="${F(misch(c, '#ffffff', .14))}"/>`;
  const stein = () => `<ellipse cx="2" cy="2" rx="15" ry="6" style="fill:#0d1a33;opacity:.13"/><path d="M-13 1-8-10 3-13 13-3 12 3-9 4z" style="${F('#c3c6cf')}"/><path d="M-13 1-8-10 3-13 1-3-9 4z" style="${F('#dfe2e9')}"/>`;
  const ballen = () => `<ellipse cx="2" cy="3" rx="19" ry="7" style="fill:#0d1a33;opacity:.13"/><rect x="-16" y="-15" width="31" height="19" rx="9" style="${F('#e3b457')}"/><ellipse cx="13" cy="-5.500" rx="6" ry="9.500" style="${F('#f5d489')}"/><path d="M13-10.500a3 5 0 1 0 .1 0M-4-15v19M3-15v19" style="fill:none;stroke:light-dark(#b98527,#6d5a34);stroke-width:1.500"/>`;
  const kiste = c => Q.kasten(-9, -9, 0, 18, 18, 14, c), baum = (c, s = 1) => Q.baum(0, 0, s, c), tanne = c => Q.tanne(0, 0, 1, c), korb = () => Q.korb(0, 0, .5), lampe = () => Q.lampe(0, 0);
  const DEKO = {
    start: [baum('#8fb94a'), baum('#6faa4a', .9), busch('#7fb04c'), blumen('#f08a4b'), blumen('#ffd04a'), tanne('#4a9460')], post: [ballen(), baum('#d99a3c'), ballen(), busch('#c9a24a'), kiste('#c98d57'), blumen('#e8674a')],
    kunde: [baum('#e58aa6'), blumen('#ffffff'), baum('#d86f92', .9), busch('#c7788f'), kiste('#c98d57'), lampe()], plan: [blumen('#8d63c9'), blumen('#a985dd'), tanne('#5b7fa8'), busch('#9a83c4'), blumen('#ffffff'), lampe()],
    wissen: [baum('#4f9a45', 1.1), baum('#6aae4e'), tanne('#3f8a5c'), busch('#5ea34a'), blumen('#ffffff'), baum('#3f8f4a', 1.15)], ki: [korb(), blumen('#ffb400'), blumen('#5d78d8'), baum('#6fa0b8'), blumen('#ff8f6b'), busch('#7f9fd0')],
    schutz: [stein(), tanne('#4f8f86'), stein(), busch('#8fae7a'), stein(), blumen('#ffffff')], firma: [baum('#3f9a6a'), baum('#f0a63c'), busch('#4f9f6a'), blumen('#ffd04a'), tanne('#2f7f5a'), lampe()],
  };
  // Verteilt Dinge auf freie Stellen: nie auf dem Weg, nie im Haus
  const streu = (id, n, r, stelle, frei) => { const l = []; for (let k = 0; k < n * 14 && l.length < n; k++) { const [x, y] = stelle(r); if (frei(x, y) && !l.some(p => Math.hypot(p[0] - x, (p[1] - y) * 1.4) < 38)) l.push([x, y]); } return l.sort((a, b) => a[1] - b[1]).map(([x, y], i) => bei0(x, y, (.78 + r() * .3).toFixed(2), DEKO[id][i * 5 % DEKO[id].length])).join(''); };
  const wegDicht = (l, x, y) => { let m = 1e9; for (const p of l) m = Math.min(m, Math.hypot(p[0] - x, p[1] - y)); return m; };
  const spur = (l, a, b) => { const d = stueck(l, a, b); return `<path class="lk-w1" d="${d}"/><path class="lk-w2" d="${d}"/>`; };
  const gold = (l, x, id) => `<path class="lk-w3" data-g="${id}" d="${stueck(l, x[0], x[1])}"/>`;
  const wolke = '<path d="M18 40a16 16 0 0 1 3-31 24 24 0 0 1 45-1 19 19 0 0 1 28 14 10 10 0 0 1-2 18z"/>';

  /* ==================== Knoten, Schilder, KI-Kollegen ==================== */
  const knoten = (l, i, x, y) => {
    const b = btn('', 'lk-n' + (l.pruefung ? ' pr' : ''), () => { if (!frei?.zog) L.spiele(l.id); }), z = el('span', 'lk-z'), st = el('span', 'lk-st'); b.dataset.l = l.id; b.id = 'lk-' + l.id; b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.setProperty('--w', W.find(v => v.id === l.welt).farbe);
    l.pruefung ? z.append(ic('team')) : z.textContent = i + 1; b.append(z, st); K[l.id] = { b, st, l, i }; return b;
  };
  const schild = v => { const b = btn('', 'lk-s glas', () => { if (!frei?.zog) weltBlatt(v.id); }), n = el('span', 'lk-sn', W.indexOf(v) + 1), t = el('span', 'lk-stx'), i = el('small'); b.id = 'lk-welt-' + v.id; b.style.setProperty('--w', v.farbe); t.append(el('b', '', v.name), i); b.append(n, t); K['w-' + v.id] = { b, i }; return b; };
  const kollege = (id, x, y) => { const s = el('span', 'lk-ki'); s.setAttribute('aria-hidden', 'true'); s.dataset.ki = id; s.style.left = x + 'px'; s.style.top = y + 'px'; s.hidden = true; return s; };
  const kiVon = v => v.gaben.find(g => g.art === 'kollege')?.was;

  /* ==================== Handy: der Weg klettert nach oben ==================== */
  const B = 390, H = 690, OBEN = 230;
  const kamm = k => `C70 ${-74 + k % 3 * 9} 118 ${-30 - k % 2 * 14} 195 ${-52}S330 ${-86 + k % 2 * 26} 400 ${-40 - k % 3 * 10}`;
  const hoch = () => {
    const f = w.clientWidth / B, karte = el('div', 'lk-hoch'), inhalt = el('div', 'lk-inhalt'), himmel = el('div', 'lk-himmel'); karte.tabIndex = -1; karte.setAttribute('role', 'region'); karte.setAttribute('aria-label', 'Levelkarte'); P = {};
    himmel.style.height = OBEN * f + 'px'; himmel.innerHTML = `<svg viewBox="0 0 ${B} ${OBEN}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="262" cy="104" r="28" class="lk-sonne"/><g class="lk-wo a" transform="translate(26 74)">${wolke}</g><g class="lk-wo b" transform="translate(196 128) scale(.8)">${wolke}</g><path d="M0 ${OBEN}V170Q80 128 150 168T300 152T${B} 174V${OBEN}z" style="${FB('#b9dccb')}"/></svg>`;
    const teile = W.map((v, k) => {
      const sp = k % 2 ? x => B - x : x => x, y0 = (OBEN + (7 - k) * H) * f, a = el('section', 'lk-a'), l = linie([[195, H + 30], [178, H - 30], [112, H - 108], [76, H - 205], [92, H - 310], [70, H - 415], [92, H - 520], [152, H - 605], [195, 26], [200, -90]].map(([x, y]) => [sp(x), y])), r = zufall(71 + k * 13), g = BODEN[v.id];
      a.dataset.w = v.id; a.style.cssText = `top:${y0}px;height:${H * f}px;z-index:${9 - k};--w:${v.farbe}`; a.setAttribute('aria-label', `Etappe ${k + 1}, ${v.name}`);
      const s0 = l.find(p => p[1] < H - 78)[2], s1 = l.find(p => p[1] < 34)[2], n = v.level.length, je = (s1 - s0) / (n - 1), knt = v.level.map((x, i) => { const s = s0 + je * i, [px, py] = bei(l, s); P[x.id] = { x: px * f, y: y0 + py * f, k }; return [x, i, px * f, py * f, [i ? s - je / 2 : 0, i === n - 1 ? l[l.length - 1][2] : s + je / 2]]; });
      const hx = sp(276), hy = 372, /* das Schild steht auf Höhe der Lücke zwischen zwei Leveln, so verdeckt „Hier bist du“ es nie */ sy = knt.slice(1).map((x, i) => (x[3] + knt[i][3]) / 2 / f).sort((a, b) => Math.abs(a - hy - 168) - Math.abs(b - hy - 168))[0] - 26 / f, boden = `M-10 -50${kamm(k)}L400 ${H + 2}L-10 ${H + 2}Z`, frei0 = (x, y) => wegDicht(l, x, y) > 50 && !(Math.abs(x - hx) < 128 && y > hy - 150 && y < sy + 62);
      a.innerHTML = `<svg class="lk-boden" viewBox="0 -100 ${B} ${H + 100}" aria-hidden="true"><defs><clipPath id="lk-c${k}"><path d="${boden}"/></clipPath><linearGradient id="lk-v${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:light-dark(#fff,#8fa8e8);stop-opacity:.5"/><stop offset=".2" style="stop-color:light-dark(#fff,#8fa8e8);stop-opacity:0"/><stop offset=".74" style="stop-color:#1a2c50;stop-opacity:0"/><stop offset="1" style="stop-color:#1a2c50;stop-opacity:.2"/></linearGradient></defs><path d="${boden}" style="${FB(g)}"/><g clip-path="url(#lk-c${k})"><ellipse cx="${sp(330)}" cy="150" rx="170" ry="92" style="${FB(misch(g, '#ffffff', .3))}"/><ellipse cx="${sp(40)}" cy="330" rx="150" ry="120" style="${FB(misch(g, v.farbe, .13))}"/><ellipse cx="${sp(300)}" cy="600" rx="190" ry="96" style="${FB(misch(g, v.farbe, .16))}"/><path d="${boden}" fill="url(#lk-v${k})"/>${spur(l, 0, l[l.length - 1][2])}${knt.map(x => gold(l, x[4], x[0].id)).join('')}</g>${streu(v.id, 13, r, r => [10 + r() * 370, 6 + r() * (H - 50)], frei0)}</svg>`;
      const haus = L.bild(v.id, 'lk-haus'); haus.style.cssText = `left:${(hx - 126) * f}px;top:${(hy - 165) * f}px;width:${252 * f}px`; const s = schild(v); s.style.left = hx * f + 'px'; s.style.top = sy * f + 'px';
      a.append(haus, s, ...knt.map(x => knoten(...x.slice(0, 4)))); const ki = kiVon(v); if (ki) a.append(kollege(ki, sp(172) * f, (hy + 84) * f)); return a;
    });
    inhalt.style.height = (OBEN + 8 * H) * f + 'px'; inhalt.append(himmel, ...teile.reverse()); karte.append(inhalt); kam = { art: 'hoch', karte, inhalt, f }; karte.addEventListener('scroll', sichtbar, { passive: true }); return karte;
  };

  /* ==================== Computer: die ganze Insel ==================== */
  const IB = 2600, IH = 1340, HAUS = { start: [300, 900], post: [820, 890], kunde: [1340, 900], plan: [1860, 890], wissen: [2250, 470], ki: [1720, 460], schutz: [1160, 450], firma: [600, 440] };
  const WEG = [['start', [60, 1010], [175, 1085], [300, 1108], [430, 1084]], ['post', [560, 1020], [690, 1082], [820, 1106], [950, 1082]], ['kunde', [1080, 1020], [1210, 1084], [1340, 1108], [1470, 1084]], ['plan', [1600, 1020], [1730, 1082], [1860, 1106], [2000, 1084]], ['wissen', [2150, 1040], [2330, 985], [2445, 850], [2400, 720], [2250, 668]], ['ki', [2030, 612], [1870, 664], [1720, 686], [1570, 662]], ['schutz', [1440, 604], [1310, 662], [1160, 684], [1010, 660]], ['firma', [880, 602], [745, 660], [600, 682], [440, 640], [330, 520]]];
  const insel = () => {
    const karte = el('div', 'lk-insel'), welt = el('div', 'lk-welt'), pk = WEG.flatMap(x => x.slice(1)), l = linie(pk), anf = []; { let i = 0; for (const x of WEG) { anf.push(l[Math.max(0, i * 12)][2]); i += x.length - 1; } anf.push(l[l.length - 1][2]); } karte.dataset.roll = ''; karte.setAttribute('role', 'region'); karte.setAttribute('aria-label', 'Levelkarte. Ziehen verschiebt, das Mausrad geht näher heran.'); P = {};
    const rand = [[-60, 960], [30, 700], [120, 470], [240, 250], [600, 170], [1000, 210], [1320, 170], [1700, 200], [2100, 170], [2440, 250], [2610, 520], [2620, 860], [2500, 1110], [2140, 1235], [1700, 1220], [1200, 1262], [760, 1218], [340, 1250], [40, 1170]], um = d => rund(rand.map(([x, y]) => [x + (x - 1300) * d, y + (y - 710) * d * 1.7])), r = zufall(4711);
    const drin = (x, y) => { let c = false; for (let i = 0, j = rand.length - 1; i < rand.length; j = i++) { const [a, b] = rand[i], [d, e] = rand[j]; if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; }, innen = (x, y) => drin(x - 46, y) && drin(x + 46, y) && drin(x, y - 40) && drin(x, y + 56), amHaus = (x, y) => W.some(v => { const [a, b] = HAUS[v.id]; return Math.abs(x - a) < 172 && y > b - 160 && y < b + 178; });
    let s = `<svg class="lk-boden" viewBox="0 0 ${IB} ${IH}" aria-hidden="true"><defs>${W.map(v => `<radialGradient id="lk-r-${v.id}"><stop offset=".45" style="stop-color:light-dark(${BODEN[v.id]},${DUNKEL(BODEN[v.id])})"/><stop offset="1" style="stop-color:light-dark(${BODEN[v.id]},${DUNKEL(BODEN[v.id])});stop-opacity:0"/></radialGradient>`).join('')}<clipPath id="lk-ic"><path d="${um(0)}"/></clipPath></defs><path d="${um(.05)}" style="${F('#a9dcee', '#16355f')}"/><path d="${um(.022)}" style="${F('#cdeef5', '#1e4474')}"/><g transform="translate(0 40)"><path d="${um(0)}" style="${F('#c79d6d')}"/></g><g transform="translate(0 20)"><path d="${um(0)}" style="${F('#e2c08c')}"/></g><path d="${um(0)}" style="${FB('#c4dd9f')}"/><g clip-path="url(#lk-ic)">`;
    for (const v of W) { const [x, y] = HAUS[v.id]; s += `<ellipse cx="${x}" cy="${y + 40}" rx="370" ry="300" fill="url(#lk-r-${v.id})"/>`; } s += '</g>' + spur(l, 0, l[l.length - 1][2]);
    const kn = []; W.forEach((v, k) => { const n = v.level.length, a = anf[k], je = (anf[k + 1] - a) / n; v.level.forEach((x, i) => { const m = a + je * (i + .5), [px, py] = bei(l, m); P[x.id] = { x: px, y: py, k, s: m }; kn.push([x, i, px, py]); s += gold(l, [m - je / 2, m + je / 2], x.id); }); });
    const frei0 = (x, y) => innen(x, y) && wegDicht(l, x, y) > 58 && !amHaus(x, y); W.forEach(v => { const [x, y] = HAUS[v.id]; s += streu(v.id, 17, r, r => [x - 300 + r() * 600, y - 260 + r() * 560], frei0); });
    s += `<g class="lk-wellen">${[[-260, 420], [-190, 1190], [420, 1400], [1420, 1410], [2260, 1380], [2760, 700], [2700, 260], [1500, 40], [780, 50], [120, 130]].map(([x, y]) => `<path d="M${x} ${y}q15-9 30 0t30 0t30 0"/>`).join('')}</g></svg>`; welt.innerHTML = s;
    for (const v of W) { const [x, y] = HAUS[v.id], h = L.bild(v.id, 'lk-haus'); h.style.cssText = `left:${x - 150}px;top:${y - 196}px;width:300px`; welt.append(h); } W.forEach(v => { const [x, y] = HAUS[v.id], z = schild(v), ki = kiVon(v); z.style.left = x + 'px'; z.style.top = y + 126 + 'px'; welt.append(z); if (ki) welt.append(kollege(ki, x + (v.id === 'post' ? 128 : -140), y + 98)); }); welt.append(...kn.map(x => knoten(...x)));
    const wo = el('div', 'lk-wolken'); wo.setAttribute('aria-hidden', 'true'); wo.innerHTML = [0, 1, 2].map(i => `<svg class="w${i}" viewBox="0 0 110 46">${wolke}</svg>`).join(''); karte.append(welt, wo);
    kam = { art: 'insel', karte, welt, x: 0, y: 0, z: .5, weit: false, l }; ziehen(karte); return karte;
  };
  // Freie Fläche neben der Tafel, in Bildpunkten
  const raum = () => { const b = w.getBoundingClientRect(), t0 = w.querySelector('.lk-tafel')?.getBoundingClientRect(), t = t0?.width ? t0 : null, li = w.dataset.lage !== 'turm' && document.documentElement.dataset.hand === 'links' && t; return { x: li ? t.right - b.left : 0, y: 60, b: li ? b.right - t.right : t && w.dataset.lage !== 'turm' ? t.left - b.left : b.width, h: ((w.dataset.lage === 'turm' && t || P.fuss?.getBoundingClientRect() || b).top - b.top || b.height) - 60 }; };
  const stelle = (weich = true, ms = 700) => {
    const { welt } = kam, a = raum(), min = Math.min(a.b / IB, a.h / (IH + 120)) * .96; kam.z = klemm(kam.z, min, 1.7); const px = a.b / 2 / kam.z, py = a.h / 2 / kam.z; kam.x = px * 2 > IB ? IB / 2 : klemm(kam.x, px - 170, IB + 170 - px); kam.y = py * 2 > IH ? IH / 2 : klemm(kam.y, py - 130, IH + 130 - py); const weit = kam.z < .74, neu = weit !== kam.weit;
    welt.style.transition = weich && !ruhig.matches ? `transform ${ms}ms cubic-bezier(.3,.8,.3,1)` : 'none'; welt.style.transform = `translate(${(a.x + a.b / 2 - kam.x * kam.z).toFixed(1)}px,${(a.y + a.h / 2 - kam.y * kam.z).toFixed(1)}px) scale(${kam.z.toFixed(4)})`; welt.style.setProperty('--g', klemm(1 / kam.z, 1, 9).toFixed(3)); kam.weit = weit; w.dataset.weit = weit; welt.dataset.nah = weit ? 'nein' : 'ja'; welt.dataset.eng = weit && kam.z < .225; if (P.zoom) { P.zoom.replaceChildren(ic(weit ? 'suche' : 'ganz'), el('span', '', weit ? 'Näher' : 'Ganze Karte')); } if (neu && bieneBei && P.biene && !P.biene.hidden) bieneAuf(bieneBei); // von Weitem schwebt sie über dem Haus der Welt
  };
  const alles = () => { kam.x = IB / 2; kam.y = IH / 2 + 20; kam.z = 0; stelle(); }, zuWelt = (id, weich = true) => {
    if (kam?.art === 'insel') { const [x, y] = HAUS[id], a = raum(), l = W.find(v => v.id === id).level.map(l => P[l.id]), x0 = Math.min(x - 160, ...l.map(p => p.x - 118)), x1 = Math.max(x + 160, ...l.map(p => p.x + 50)), y0 = y - 210, y1 = Math.max(...l.map(p => p.y)) + 96; kam.z = klemm(Math.min(a.b / (x1 - x0), a.h / (y1 - y0)), .78, 1.2); kam.x = (x0 + x1) / 2; kam.y = Math.max((y0 + y1) / 2, y1 - a.h / 2 / kam.z); stelle(weich); }
    else if (kam) { const a = kam.inhalt.querySelector(`[data-w=${id}]`), d = P.dock.offsetHeight; rolle(a.offsetTop + a.offsetHeight / 2 - (kam.karte.clientHeight - d) / 2, weich); }
  };
  const rolle = (y, weich) => kam.karte.scrollTo({ top: y, behavior: weich && !ruhig.matches ? 'smooth' : 'instant' });
  const zuLevel = (id, weich) => { const p = P[id]; if (!p || !kam) return; if (kam.art === 'insel') zuWelt(K[id].l.welt, weich); else rolle(p.y - (kam.karte.clientHeight - P.dock.offsetHeight) * .52, weich); };
  // Ziehen verschiebt, zwei Finger und Mausrad gehen näher heran. Ein kurzer Tipp bleibt ein Tipp
  const ziehen = k => {
    const f = new Map(); frei = { zog: false }; const mitte = () => { const l = [...f.values()]; return { x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length, d: l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 }; }; let vorher = null, weg = 0;
    const naeher = (q, x, y) => { const a = raum(), r = k.getBoundingClientRect(), dx = (x - r.left - a.x - a.b / 2) / kam.z, dy = (y - r.top - a.y - a.h / 2) / kam.z, z0 = kam.z; kam.z = klemm(kam.z * q, .2, 1.7); kam.x += dx * (1 - z0 / kam.z); kam.y += dy * (1 - z0 / kam.z); };
    k.addEventListener('pointerdown', e => { if (e.button) return; f.set(e.pointerId, { x: e.clientX, y: e.clientY }); vorher = mitte(); if (f.size === 1) { weg = 0; frei.zog = false; } });
    k.addEventListener('pointermove', e => { if (!f.has(e.pointerId)) return; f.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mitte(); weg += Math.hypot(m.x - vorher.x, m.y - vorher.y) + Math.abs(m.d - vorher.d); if (weg > 7) { if (!frei.zog) { frei.zog = true; k.classList.add('zieht'); try { k.setPointerCapture(e.pointerId); } catch (x) { /* Zeiger schon weg */ } } kam.x -= (m.x - vorher.x) / kam.z; kam.y -= (m.y - vorher.y) / kam.z; if (m.d && vorher.d) naeher(m.d / vorher.d, m.x, m.y); stelle(false); vorher = m; } });
    const los = e => { f.delete(e.pointerId); vorher = f.size ? mitte() : null; if (!f.size) { k.classList.remove('zieht'); setTimeout(() => { if (frei) frei.zog = false; }, 0); } }; k.addEventListener('pointerup', los); k.addEventListener('pointercancel', los); k.addEventListener('wheel', e => { e.preventDefault(); naeher(Math.exp(-klemm(e.deltaY, -120, 120) * .0024), e.clientX, e.clientY); stelle(true, 160); }, { passive: false });
  };
  // Mit Tastatur: Pfeile gehen von Level zu Level, die Karte kommt mit
  const tasten = e => { const b = e.target.closest?.('.lk-n'); if (!b) return; const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; const l = L.alle(), z = l[l.findIndex(x => x.id === b.dataset.l) + d]; if (!z) return; e.preventDefault(); K[z.id].b.focus({ preventScroll: true }); };

  /* ==================== Bedienung: unten am Handy, rechts am Computer ==================== */
  const dran = () => { const s = L.stand(), id = s.angefangen || s.naechstes, l = id && L.level(id); return { s, l, an: !!s.angefangen }; };
  const worte = d => d.an ? 'Du warst mittendrin' : !d.s.fertig ? 'Dein erstes Level' : d.l && L.fertig(d.l.id) ? 'Noch Sterne zu holen' : d.l?.pruefung ? 'Prüfung' : 'Als Nächstes', bild = id => { if (V.people[id]?.robot || V.kollegen.some(k => k.id === id)) return V.avatar.bau(id, { vor: 'robo', stand: 'idle' }); return U.face(id); };
  const haupt = d => { const b = btn(d.an ? 'Weitermachen' : d.l ? d.s.fertig ? 'Weiter' : 'Los geht es' : 'Noch einmal von vorn', 'btn lk-weiter', () => d.l ? L.weiter() : L.spiele(W[0].level[0].id), 'pfeil'); b.id = 'lk-weiter'; return b; };
  // Einmal am Tag ein Level, das eine Weile her ist. Am Handy steht es rechts neben KIRA, am Computer mit Namen in der Tafel
  const auffrischen = (d, klein) => { const t = L.taeglich(); if (!t || t.id === d.l?.id || L.her(t.id) === 'heute') return null; const b = btn(klein ? 'Heute auffrischen' : '', klein ? 'fuss-b rechts' : 'lk-heute', () => L.spiele(t.id), 'uhr'); b.id = 'lk-heute'; if (klein) b.setAttribute('aria-label', `Heute auffrischen: ${t.titel}`); else { const x = el('span'); x.append(el('small', '', 'Heute auffrischen'), el('b', '', t.titel)); b.append(x); } return b; };
  const dauer = l => { const n = L.minuten(l); return typeof n === 'number' ? eins(n, 'Minute', 'Minuten') : String(n); };
  const dock = () => {
    const d = dran(), t = el('div', 'lk-als'), x = el('span'); if (d.l) { const nr = W.find(v => v.id === d.l.welt).level.indexOf(L.level(d.l.id)) + 1; t.append(bild(d.l.wer)); x.append(el('small', '', d.an || L.fertig(d.l.id) ? worte(d) : `${d.l.pruefung ? 'Prüfung' : `Level ${nr}`}, ${vor(d.l.wer)} braucht dich`), el('b', '', d.l.titel)); t.onclick = () => P.los.click(); /* wer auf den Namen tippt, meint dasselbe wie „Weiter“ */ } else x.append(el('small', '', 'Alle Sterne geholt'), el('b', '', 'Du kannst das ganze Macro')); t.append(x);
    P.los = haupt(d); P.heute?.remove(); P.heute = auffrischen(d, true); if (P.heute) P.fuss.append(P.heute); P.dock.replaceChildren(t, P.los, P.fuss); w.style.setProperty('--dock', P.dock.offsetHeight + 'px'); sichtbar();
  };
  const tafel = () => {
    const d = dran(), k = P.tafel, kopf = el('div', 'lk-tk'), t = el('div', 'lk-tt'), f = d.l && !V.kollegen.some(x => x.id === d.l.wer) && V.people[d.l.wer] && !V.people[d.l.wer].robot; P.tafelBild?.remove();
    if (d.l) {
      const v = W.find(v => v.id === d.l.welt); k.style.setProperty('--w', v.farbe); if (f) { const m = el('img', 'lk-person'); m.src = `img/leute/${d.l.wer}-winkt.webp`; m.alt = ''; m.onerror = () => { const g = U.face(d.l.wer, 'xl'); m.replaceWith(g); }; kopf.append(m); } else { const m = bild(d.l.wer); m.classList.add('lk-person'); kopf.append(m); } const wo = el('div', 'lk-wo2'); wo.append(el('small', '', worte(d)), el('b', '', `${vor(d.l.wer)} braucht dich`)); kopf.append(wo);
      t.append(el('h1', '', d.l.titel), el('p', 'lk-lage', d.l.lage), el('p', 'lk-dauer', `${v.name}, etwa ${dauer(d.l)}`));
    } else t.append(el('h1', '', 'Alle Sterne geholt'), el('p', 'lk-lage', 'Du kannst das ganze Macro. Spiel jedes Level, so oft du willst.'));
    k.replaceChildren(...[kopf, t, haupt(d), auffrischen(d)].filter(Boolean)); if (kam?.art === 'insel') stelle(false);
  };
  const sterneOben = () => { const s = L.stand(); P.sterne.replaceChildren(ic('star'), el('b', '', s.sterne), el('span', '', s.sterne === 1 ? 'Stern' : 'Sterne')); P.sterne.setAttribute('aria-label', `${s.sterne} von ${s.von} Sternen. Alle Etappen zeigen`); P.sterne.hidden = !s.spiel || !s.sterne; };
  // „Mein Level“ erscheint nur, wenn es gerade nicht zu sehen ist
  const sichtbar = () => { if (kam?.art !== 'hoch' || !P.hier) return; const l = dran().l, p = l && P[l.id], y = p && p.y - kam.karte.scrollTop, weg = p && (y < 60 || y > kam.karte.clientHeight - P.dock.offsetHeight - 10); P.hier.hidden = !weg; if (P.heute) P.heute.hidden = !!weg; if (weg) P.hier.dataset.r = y < 60 ? 'auf' : 'ab'; };

  const stand = () => {
    if (!w) return; const d = dran(), sp = d.s.spiel; w.dataset.spiel = sp;
    for (const { b, st, l, i } of Object.values(K)) if (l) { const f = L.fertig(l.id), j = d.l?.id === l.id, u = !f && L.kann(l.welt), n = L.sterne(l.id); b.classList.toggle('da', f); b.classList.toggle('jetzt', j); b.classList.toggle('uber', u); st.replaceChildren(L.sternbild(l.id)); st.firstChild.setAttribute('aria-hidden', 'true'); st.hidden = !f || !sp; b.setAttribute('aria-label', `${l.pruefung ? 'Prüfung' : 'Level ' + (i + 1)}: ${l.titel}${f ? `, geschafft${sp ? `, ${eins(n, 'Stern', 'Sterne')}` : ''}` : j ? ', hier geht es weiter' : ''}`); if (j) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); w.querySelector(`[data-g="${l.id}"]`)?.classList.toggle('an', f); }
    d.s.welten.forEach(x => { const k = K['w-' + x.id]; if (!k) return; k.b.classList.toggle('ganz', x.ganz); k.i.textContent = x.ganz ? sp ? `Geschafft, ${x.sterne} von ${x.von} Sternen` : 'Geschafft' : x.kann && !x.fertig ? 'Übersprungen' : x.fertig ? `${x.fertig} von ${x.level} geschafft` : eins(x.level, 'Level', 'Level'); });
    for (const v of W) L.gaben(v.id).forEach(g => { if (g.art !== 'kollege') return; const k = w.querySelector(`[data-ki="${g.was}"]`); if (!k) return; if (g.da && !k.firstChild) k.append(V.avatar.bau(g.was, { vor: 'robo', stand: 'idle' })); k.hidden = !g.da; }); sterneOben(); form === 'hoch' ? dock() : tafel();
  };

  /* ==================== Die Biene fliegt voraus ==================== */
  const setzBiene = (x, y, q = 0) => { P.biene.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${q.toFixed(1)}deg)`; };
  // Auf der Insel sucht sich „Hier bist du“ den ersten Platz neben dem Punkt, an dem es keinen anderen Punkt und kein Schild verdeckt, danach die Biene
  const platz = (p, id) => {
    const zu = [], b = P.du.offsetWidth || 124, h = P.du.offsetHeight || 36, kasten = (x, y, b, h) => [p.x + x, p.y + y, p.x + x + b, p.y + y + h], trifft = (a, c) => a[0] < c[2] && a[2] > c[0] && a[1] < c[3] && a[3] > c[1]; for (const x of L.alle()) if (x.id !== id && P[x.id]) zu.push([P[x.id].x - 34, P[x.id].y - 34, P[x.id].x + 34, P[x.id].y + (x.fertig ? 56 : 40)]); zu.push(kasten(-40, -40, 80, L.fertig(id) ? 100 : 88)); for (const v of W) { const [x, y] = HAUS[v.id], z = K['w-' + v.id].b, m = klemm(1 / kam.z, 1, 9), g = Math.max(98, z.offsetWidth / 2) * m + 8, h2 = z.offsetHeight / 2 * m + 4; zu.push([x - g, y + 126 - h2, x + g, y + 126 + h2]); }
    const nimm = (l, b, h) => { const o = l.find(([x, y]) => !zu.some(c => trifft(kasten(x, y, b, h), c))) || l[0]; zu.push(kasten(...o, b, h)); return o; }, du = nimm([[-b / 2, L.fertig(id) ? 64 : 52], [-b / 2, -46 - h], [46, -h / 2], [-46 - b, -h / 2], [18, 50], [-18 - b, 50]], b, h); return [nimm([[30, -76], [-78, -76], [-14, -94], [4, -94], [-24, -126], [46, -22], [du[0] + b / 2 - 24, du[1] - 45]], 48, 42), du]; /* sonst sitzt sie auf dem Schild „Hier bist du“ */
  };
  // Am Handy schwebt sie schräg über dem Punkt. Liegt dort ein Schild oder ein anderer Punkt, weicht sie zur freien Seite aus
  const am = (id, li) => {
    const q = K[id].b.getBoundingClientRect(), mx = q.left + q.width / 2, my = q.top + q.height / 2, zu = [...kam.inhalt.querySelectorAll('.lk-n,.lk-s')].filter(e => e !== K[id].b).map(e => e.getBoundingClientRect()), frei = ([x, y]) => mx + x > 4 && mx + x + 48 < innerWidth - 4 && !zu.some(c => mx + x < c.right && mx + x + 48 > c.left && my + y + 6 < c.bottom && my + y + 42 > c.top), l = li ? [[-66, -78], [20, -78], [42, -24], [-90, -24]] : [[22, -78], [-68, -78], [-90, -24], [42, -24]]; return l.find(frei) || l[0];
  };
  const bieneAuf = id => {
    const p = P[id], insel = kam.art === 'insel'; bieneBei = id; P.biene.hidden = P.du.hidden = !p; if (!p) return; const li = !insel && p.x > kam.karte.clientWidth / 2; P.biene.classList.toggle('li', li); P.du.classList.toggle('li', li);
    if (insel && kam.weit) { const [x, y] = HAUS[K[id].l.welt]; setzBiene(x - 60, y - 190); } else if (insel) { const [[bx, by], [dx, dy]] = platz(p, id); setzBiene(p.x + bx, p.y + by); P.du.style.transform = `translate(${p.x + dx}px,${p.y + dy}px)`; } else { const [x, y] = am(id, li); setzBiene(p.x + x, p.y + y); P.du.style.transform = `translate(${p.x + (li ? -44 - P.du.offsetWidth : 44)}px,${p.y - (K[id].i ? 26 : -12)}px)`; }
  };
  const fliegt = async (a, b) => {
    const p = P[a], q = P[b], nr = ++flug; if (!p || !q || ruhig.matches || document.hidden) { bieneAuf(b); zuLevel(b, false); return; } P.du.hidden = true; const weit = Math.hypot(q.x - p.x, q.y - p.y), ms = klemm(620 + weit * 1.1, 700, 1500), t0 = performance.now(), y0 = kam.karte.scrollTop, ziel = kam.art === 'hoch' ? klemm(q.y - (kam.karte.clientHeight - P.dock.offsetHeight) * .52, 0, kam.inhalt.offsetHeight) : 0; if (kam.art === 'insel') zuWelt(K[b].l.welt);
    await new Promise(r => { const f = t => { if (nr !== flug || !w) return r(); const k = klemm((t - t0) / ms, 0, 1), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, bogen = Math.sin(k * Math.PI) * Math.min(90, weit * .5); setzBiene(p.x + (q.x - p.x) * e - 22 + Math.sin(k * 9) * 14, p.y + (q.y - p.y) * e - 70 - bogen, Math.sin(k * 7) * 10); if (kam.art === 'hoch') kam.karte.scrollTop = y0 + (ziel - y0) * e; k < 1 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); }); if (nr === flug && w) { const st = P.biene.style; st.transition = 'transform .3s ease-out'; setTimeout(() => { st.transition = ''; }, 340); bieneAuf(b); K[b].b.classList.add('neu'); setTimeout(() => K[b]?.b.classList.remove('neu'), 700); }
  };

  /* ==================== Blätter: eine Welt, alle Welten ==================== */
  const weltBlatt = id => {
    const v = L.welt(id), nr = W.findIndex(x => x.id === id) + 1, sp = L.stand().spiel; if (kam?.art === 'insel') setTimeout(() => zuWelt(id), 60); else zuWelt(id, true);
    U.open('lvwelt', v.farbe, b => {
      const kopf = el('div', 'lk-bk'), t = el('div', 'lk-bt'), wo = v.level.find(l => !L.fertig(l.id)) || v.level[0]; kopf.style.setProperty('--w', v.farbe); t.append(el('p', '', v.satz)); if (sp) { const p = el('p', 'lk-bs'); p.append(ic('star'), el('b', '', `${v.sterne} von ${v.von} Sternen`)); t.append(p); } kopf.append(L.bild(id), t); b.append(kopf);
      const los = btn(L.fertig(wo.id) ? 'Noch einmal spielen' : v.fertig ? 'Hier weitermachen' : 'Diese Etappe anfangen', 'btn lk-weiter', () => { U.close(); L.spiele(wo.id); }, 'pfeil'); los.id = 'lk-welt-los'; b.append(los);
      const li = el('ul', 'lk-liste'); v.level.forEach((l, i) => { const z = el('li'), k = btn('', 'lk-lz', () => { U.close(); L.spiele(l.id); }), n = el('span', 'lk-ln' + (L.fertig(l.id) ? ' da' : '')), x = el('span', 'lk-lt'); k.style.setProperty('--w', v.farbe); l.pruefung ? n.append(ic('team')) : n.textContent = i + 1; x.append(el('b', '', l.titel), el('small', '', l.pruefung ? `Prüfung. ${l.ziel}` : l.ziel)); if (sp && L.fertig(l.id)) x.append(L.sternbild(l.id)); k.append(n, x); z.append(k); if (L.kannZurueck(l.id)) { const r = btn('So war es', 'lk-lr', () => { U.close(); L.rueckblick(l.id); }, 'weiter'); r.setAttribute('aria-label', `So hast du „${l.titel}“ gemacht`); z.append(r); } li.append(z); }); b.append(el('h3', '', 'Level'), li);
      if (sp) { const g = el('ul', 'lk-gaben'); for (const x of L.gaben(id)) { const z = el('li', x.da ? 'da' : ''), t = el('span'); t.append(el('b', '', x.name), el('small', '', x.da ? x.satz : `Ab ${x.ab} Sternen${v.sterne ? `, noch ${Math.max(0, x.ab - v.sterne)}` : ''}`)); z.append(x.art === 'kollege' ? V.avatar.bau(x.was, { vor: 'robo', stand: 'idle' }) : ic({ farbe: 'sonne', ansicht: 'sicht', zimmer: 'home' }[x.art]), t); if (x.da && x.art !== 'kollege' && x.art !== 'zimmer') z.append(btn(x.art === 'farbe' ? 'Anziehen' : 'Öffnen', 'lk-kn', () => { if (x.art !== 'farbe') U.close(); L.gabeTun(x); })); g.append(z); } b.append(el('h3', '', 'Das gibt es hier'), g); }
      if (!v.ganz) { const k = btn(v.kann ? 'Doch noch spielen' : 'Das kenne ich schon', 'btn alt', () => { if (v.kann) { L.kannNicht(id); weltBlatt(id); } else { U.close(); L.einstufung(id); } }), p = el('p', 'lk-klein', v.kann ? 'Du hast diese Etappe übersprungen. Sie bleibt trotzdem offen.' : 'Drei kurze Fragen, dann ist die Etappe übersprungen.'); k.id = 'lk-kenne'; const z = el('div', 'lk-skip'); z.append(k, p); b.append(z); }
      const zur = btn('Alle Etappen', 'lk-kn', weltenBlatt, 'menu'); zur.classList.add('lk-zur'); b.append(zur);
    }, { title: v.name, sub: `Etappe ${nr} von 8, ${v.ort.charAt(0).toLowerCase()}${v.ort.slice(1)}` });
  };
  const weltenBlatt = () => { const s = L.stand(); U.open('lvwelten', '#e08a1e', b => { const l = el('ul', 'lk-wl'); s.welten.forEach((x, i) => { const v = W[i], z = el('li'), k = btn('', 'lk-wz', () => weltBlatt(v.id)), t = el('span', 'lk-lt'), bal = el('i', 'lk-bal'); k.style.setProperty('--w', v.farbe); bal.style.setProperty('--p', x.kann && !x.fertig ? 1 : x.fertig / x.level); t.append(el('b', '', `${i + 1}. ${v.name}`), el('small', '', x.kann && !x.fertig ? 'Übersprungen' : `${x.fertig} von ${x.level} geschafft${s.spiel && x.sterne ? `, ${eins(x.sterne, 'Stern', 'Sterne')}` : ''}`), bal); k.append(L.bild(v.id), t); z.append(k); l.append(z); }); b.append(l); }, { title: 'Alle Etappen', sub: 'Fang an, wo du willst. Nichts ist gesperrt.' }); };

  /* ==================== Aufbau ==================== */
  const bau = () => {
    const r = host.getBoundingClientRect(), f = r.width < 700 && !body.classList.contains('wide') ? 'hoch' : 'breit', lage = f === 'hoch' ? '' : innerHeight > innerWidth ? 'turm' : r.height < 520 ? 'flach' : '', art = `${f}${f === 'hoch' ? Math.round(r.width) : ''}`; if (!r.width) return;
    if (gebaut === art) { w.dataset.lage = lage; if (kam.art === 'insel') { kam.weit ? alles() : stelle(false); } else sichtbar(); return; }
    gebaut = art; form = f; flug++; K = {}; const kr = P.kira; P = {}; w.dataset.form = f; w.dataset.lage = lage; w.replaceChildren();
    const karte = f === 'hoch' ? hoch() : insel(); P.kira = kr || V.rede?.knopf?.({ text: 'Reden' }); P.sterne = btn('', 'lk-sterne glas', weltenBlatt); P.sterne.id = 'lk-sterne';
    P.biene = L.biene('lk-biene'); P.du = el('span', 'lk-du', 'Hier bist du'); P.du.setAttribute('aria-hidden', 'true'); (kam.inhalt || kam.welt).append(P.du, P.biene);
    P.fuss = el('div', 'fuss-kira lk-fuss'); const welten = btn('Alle Etappen', 'fuss-b links', weltenBlatt, 'menu'); welten.id = 'lk-welten'; P.fuss.append(...[welten, P.kira].filter(Boolean));
    if (f === 'hoch') { P.dock = el('section', 'lk-dock glas'); P.dock.setAttribute('aria-label', 'Weiter'); P.hier = btn('Mein Level', 'fuss-b rechts', () => zuLevel(dran().l.id, true), 'pfeil'); P.hier.id = 'lk-hier'; P.hier.hidden = true; P.fuss.append(P.hier); w.append(P.sterne, P.dock, karte); }
    else { P.tafel = el('section', 'lk-tafel glas'); P.tafel.setAttribute('aria-label', 'Als Nächstes'); P.zoom = btn('', 'fuss-b rechts', () => kam.weit ? zuLevel(dran().l?.id || W[0].level[0].id, true) : alles()); P.zoom.id = 'lk-zoom'; P.fuss.append(P.zoom); w.append(P.sterne, P.tafel, P.fuss, karte); }
    karte.addEventListener('keydown', tasten); karte.addEventListener('focusin', e => { const b = e.target.closest('.lk-n'); if (b?.matches(':focus-visible')) zuLevel(b.dataset.l, true); }); stand(); const id = dran().l?.id || W[0].level[0].id; bieneAuf(id); zuLevel(id, false);
  };
  const ereignis = (was, x) => { if (!w) return; if (was === 'zu') { stand(); if ([document.body, document.getElementById('sicht')].includes(document.activeElement)) document.getElementById('lk-weiter')?.focus({ preventScroll: true }); const n = dran().l?.id; if (n && n !== bieneBei) fliegt(bieneBei, n); } else if ((was === 'stand' || was === 'gabe') && !L.offen) { stand(); const n = dran().l?.id; if (n) bieneAuf(n); } void x; };

  V.sicht.reg({
    id: 'level', gruppe: 'ki', name: 'Level', satz: 'Echte Lagen aus dem Alltag. Löse sie im laufenden Macro, Schritt für Schritt.', kennt: 'Levelspiel', bild: 'img/sicht/level.webp', welt: false,
    start(h) { host = h; w = el('div', 'lk'); h.append(w); gebaut = ''; P = {}; bau(); ab = L.ereignisse(ereignis); beob = new ResizeObserver(() => { if (w) bau(); }); beob.observe(h); },
    stopp() { flug++; beob?.disconnect(); ab?.(); if (L.offen) L.zu(); host = w = ab = beob = kam = frei = null; P = {}; K = {}; gebaut = ''; V.voice.hush(); },
    neu() { if (w && !L.offen) stand(); },
    anfang() { const s = L.stand(); if (!body.classList.contains('title')) V.voice.say([['kira', s.fertig ? 'Schön, dass du da bist. Tipp auf Weiter, dann geht es los.' : 'Willkommen. Jedes Level ist eine echte Lage aus dem Alltag. Tipp unten auf Los geht es.']]); },
  });
  void S; void G;
}
