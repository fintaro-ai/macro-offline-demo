// „Pinnwand“: vier Spalten, jeder Auftrag ist ein Zettel, die Bienen tragen ihn von Spalte zu Spalte.
// Was wo steht, kommt allein aus V.arbeit. Hier wird nur aufgehängt, geflogen und gezogen.
// Am Computer hängen alle Spalten nebeneinander. Am Handy ist jede Spalte eine Seite, die vier Reiter dazu liegen unten beim Daumen über KIRA.
{
  const S = V.S, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  const SP = { wartet: ['Kommt noch', 'Kommt noch', 'Hier ist Platz für einen neuen Zettel.'], arbeit: ['In Arbeit', 'In Arbeit', 'Gerade arbeitet niemand.'], ja: ['Braucht dein Ja', 'Dein Ja', 'Gerade ist nichts zu entscheiden. Kommt eine Frage, hängt sie hier.'], fertig: ['Fertig', 'Fertig', 'Was fertig ist, hängt hier.'] }, REIHE = Object.keys(SP);
  const LUPE = 2, SCHIRME = 4, RUHE = 3500;
  let D = null, ab = null, geschafft = [], sprung = 0, entwurf = '';
  const raus = new Set(), dran = {}, gespraech = {}; // raus: Zettel, die weitergegeben oder abgenommen wurden · dran: wie oft eine Arbeit schon an der Wand war
  const btn = (t, c, f) => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, txt = (e, t) => { if (e.textContent !== t) e.textContent = t; }, knopf = (z, t, c, f) => { const b = btn('', c, f); if (z) b.append(ic(z)); b.append(el('span', '', t)); return b; };
  const uhr = () => performance.now(), name = id => A.von(id).name, sagen = (id, t) => { if (!D) return; txt(D.leise, t); V.avatar.redet(id, S.set.voice); V.voice.say([[id, t]]); };
  const lupe = () => +getComputedStyle(document.documentElement).getPropertyValue('--lupe') || 1;

  /* ---------- Was hängt wo ---------- */
  // Beantwortet, aber noch zurückzunehmen: Der Zettel bleibt so lange dort hängen, wo du getippt hast. Erst danach trägt ihn die Biene weiter
  const steht = l => D.steht.get(l.nr) > Date.now(), bleibt = (l, ms) => { D.steht.set(l.nr, Date.now() + ms); setTimeout(() => D && zeichne(), ms + 30); };
  const merke = l => { const n = { text: l.satz, ohne: l.ohne, schritt: l.schritt }, alt = geschafft.find(g => g.nr === l.nr); if (alt) return void Object.assign(alt, n); geschafft = [{ nr: l.nr, wer: l.wer, r: l.r, t: Date.now(), vonDir: l.vonDir, ...n }, ...geschafft.filter(g => g.r !== l.r)].slice(0, 12); };
  // Deine eigenen zuerst, dann die der anderen, jeweils das Neueste oben
  const fertige = () => { geschafft = geschafft.filter(g => !A.alle().some(l => l.nr === g.nr && l.phase !== 'fertig')); for (const l of A.alle()) if (l.phase === 'fertig' && !raus.has(l.nr)) merke(l); const g = [...geschafft]; for (const e of [...A.ergebnisse(), ...D.frueher]) if (!g.some(x => x.r === e.r)) g.push({ nr: 'e' + e.r.id, wer: e.wer, r: e.r, t: e.t, bsp: e.bsp, text: e.r.ergebnis, vonDir: !e.bsp, gesehen: true }); return g.filter(x => !steht(x) || !A.alle().some(l => l.nr === x.nr)).sort((a, b) => !!b.vonDir - !!a.vonDir || b.t - a.t); };
  const neuFuerDich = x => x.vonDir && !x.gesehen && !x.ohne;
  // Der Tag beginnt nicht leer: drei erledigte Beispiele von vorhin aus dem Rückblick, als Beispiel beschriftet. Ohne das, was gerade läuft oder als Nächstes drankommt
  const vorhin = () => { const l = [], an = [...[...A.alle(), ...A.schlange()].map(x => x.r), ...V.kollegen.flatMap(k => A.vorschlaege(k.id, 1))]; for (const e of (V.zeit?.alle(x => x.bsp && x.phase === 'fertig' && x.r) || []).reverse()) { const r = A.rezept(e.r); if (l.length < 3 && r && e.satz === r.ergebnis && !an.includes(r) && !l.some(x => x.r === r)) l.push({ wer: e.wer, r, t: e.t, bsp: 1 }); } return l; };
  // Nur so viele fertige Zettel, wie ganz an die Wand passen. Am Handy ist jede Spalte eine eigene Seite zum Rollen
  const stapel = () => seiten() ? 5 : Math.max(2, Math.min(5, (D.hoch / lupe() - 320) / 102 + 1 | 0));
  const soll = () => {
    const l = [], dein = [...A.alle(), ...A.schlange()].filter(x => x.vonDir && x.phase !== 'fertig').map(x => x.r); for (const x of A.schlange()) if (!x.vonDir && dein.includes(x.r)) raus.add(x.nr); else if (!raus.has(x.nr)) l.push({ ...x, sp: 'wartet' });
    for (const x of A.alle()) { const offen = x.phase === 'fragt', da = offen || steht(x); if (!raus.has(x.nr) && (da || x.phase !== 'fertig')) l.push({ nr: x.nr, sp: da ? 'ja' : 'arbeit', offen, wer: x.wer, r: x.r, l: x, vonDir: x.vonDir }); }
    D.fertig = fertige(); D.passt = stapel() - (!seiten() && !!D.fertig[0] && neuFuerDich(D.fertig[0])); D.fertig.slice(0, D.passt).forEach((f, i) => l.push({ ...f, sp: 'fertig', f, i })); return plaetze(l);
  };
  // Dein Auftrag steht vor denen der anderen. Alles andere bleibt an seiner Stelle: Ein neuer Zettel nimmt die erste Lücke, eine neue Frage kommt unter die alte
  const plaetze = l => {
    const war = (x, sp) => { const z = D.z.get(x.nr); return z?.sp === sp ? z : null; }, a = l.filter(x => x.sp === 'arbeit'), voll = new Set(), nimm = (x, p) => { while (voll.has(p)) p++; voll.add(x.platz = p); };
    for (const x of a) if (x.vonDir) nimm(x, 0); for (const x of a) if (!x.vonDir && war(x, 'arbeit') && !voll.has(war(x, 'arbeit').platz)) nimm(x, war(x, 'arbeit').platz); for (const x of a) if (x.platz == null) nimm(x, 0);
    const f = x => (x.vonDir ? 0 : 1e6) + (war(x, 'ja')?.folge ?? 5e5), q = l.filter(x => x.sp === 'wartet'); return [...l.filter(x => x.sp === 'ja').sort((x, y) => f(x) - f(y)), ...q.filter(x => x.vonDir), ...q.filter(x => !x.vonDir), ...l.filter(x => x.sp === 'fertig'), ...a.sort((x, y) => x.platz - y.platz)];
  };
  // Zwei Zettel warten immer, damit jede Biene nach getaner Arbeit den nächsten holen kann. Aufträge der Person gehen vor
  const nachlegen = () => {
    while (A.schlange().filter(x => !raus.has(x.nr)).length < 2) {
      const k = V.kollegen.filter(k => { const l = A.lauf(k.id); return l && l.phase !== 'fertig' && !l.vonDir && !A.schlange(k.id).length; }).sort((a, b) => (dran[a.id] || 0) - (dran[b.id] || 0))[0]; if (!k) return;
      const r = A.vorschlaege(k.id, 9).filter(r => A.lauf(k.id).r !== r && !geschafft.slice(0, 2).some(g => g.r === r)).sort((a, b) => (dran[a.id] || 0) - (dran[b.id] || 0))[0]; if (!r) return; dran[k.id] = (dran[k.id] || 0) + 1; dran[r.id] = (dran[r.id] || 0) + 1; A.gib(r, k.id, false);
    }
  };

  /* ---------- Ein Zettel ---------- */
  const karte = z => A.frage(() => z.wer, { wenn: l => l.nr === z.nr });
  const neuerZettel = x => {
    const z = { nr: x.nr, wer: x.wer, r: x.r, sp: '', el: el('article', 'tf-z') }, e = z.el, pin = el('i', 'tf-nadel'); e.style.setProperty('--w', ((String(x.nr).split('').reduce((n, c) => n * 7 + c.charCodeAt(0), 3) % 23) - 11) / 10 + 'deg');
    z.auf = btn('', 'tf-auf', () => { V.sfx.start(); V.sfx.tap(); z.sp === 'fertig' ? lies(z.x) : gross(z); }); z.wort = el('p', 'tf-wer'); z.name = el('span'); z.macht = el('small'); z.wort.append(z.name, z.macht); z.titel = el('h3', '', x.r.titel); z.bild = el('div', 'tf-bild'); z.satz = el('p', 'tf-satz'); z.lauf = el('div', 'tf-lauf'); z.bal = el('i'); z.lauf.append(z.bal); z.sitz = el('span', 'tf-sitz'); for (const d of [pin, z.bild]) d.setAttribute('aria-hidden', 'true');
    z.los = knopf('weiter', 'Weiter', 'tf-los2', () => { V.sfx.start(); V.sfx.tap(); z.auf.focus({ preventScroll: true }); A.pause(z.wer, false); }); z.mehr = btn('Ergebnis ansehen', 'tf-los2', () => lies(z.x)); z.mehr.hidden = true;
    e.append(z.auf, z.wort, z.titel, z.bild, z.satz, z.los, z.mehr, z.lauf, pin, z.sitz); ziehbar(z.auf, e, () => ({ z, r: z.r, wer: z.wer, fest: z.sp === 'fertig' })); return z;
  };
  const fuelle = (z, x) => {
    z.wer = x.wer; z.x = x; const l = A.lauf(x.wer), k = A.von(x.wer), e = z.el, halt = x.sp === 'arbeit' && A.stand(x.wer) === 'pause', mehr = x.i === 0 && neuFuerDich(x); if (!z.frage && x.r.frag && l?.nr === x.nr && (l.phase === 'fragt' || l.wann)) { z.frage = karte(z); z.bild.after(z.frage.el); } // Frage, Ja und Nein, danach Rückgängig: der Baustein aller Ansichten, direkt auf dem Zettel
    if (x.platz != null && x.platz !== z.platz) { z.platz = x.platz; e.style.setProperty('--zr', (x.platz >> 1) + 1); e.style.setProperty('--zs', x.platz % 2 + 1); } e.style.setProperty('--k', k.farbe); e.dataset.sp = x.sp; for (const [c, an] of [['tf-halt', halt], ['tf-ohne', x.ohne], ['tf-alt', x.i > 0], ['tf-dir', x.vonDir], ['tf-offen', x.offen], ['tf-gut', mehr]]) e.classList.toggle(c, !!an);
    const t = x.sp === 'fertig' ? x.text : x.sp === 'arbeit' ? x.l.du ? 'Du machst das gerade selbst.' : x.l.satz : '', steht = halt && !x.l.du; txt(z.satz, t); z.satz.hidden = steht; z.los.hidden = !steht; if (steht) z.los.setAttribute('aria-label', `${k.name} weitermachen lassen`); z.mehr.hidden = !mehr; z.auf.tabIndex = mehr ? -1 : 0;
    txt(z.name, x.vonDir && x.sp !== 'fertig' ? `${k.name}, dein\u00a0Auftrag` : k.name); txt(z.macht, x.ohne ? `, ${(x.r.frag?.liegt || 'Nicht gemacht').toLowerCase()}` : x.bsp ? ', Beispiel' : x.vonDir ? '' : `, ${k.macht}`); z.macht.classList.toggle('immer', !!(x.ohne || x.bsp)); if (x.l) z.bal.style.transform = `scaleX(${Math.max(.04, A.prozent(x.l) / 100)})`; const a = `${x.r.titel}. ${SP[x.sp][0]}, ${k.name}. ${x.sp === 'fertig' ? 'Ergebnis' : 'Groß'} ansehen`; if (z.auf.getAttribute('aria-label') !== a) z.auf.setAttribute('aria-label', a);
  };
  // Höchstens vier lebende Bilder: erst die Frage ohne Wortlaut, dann eigene Aufträge, dann der Rest. Die nächsten Bilder holt der Kern gleich mit
  const schirme = l => {
    const will = new Set([...l.filter(x => x.sp === 'ja' && x.offen && !A.wortlaut(x.r)), ...l.filter(x => x.sp === 'arbeit')].slice(0, SCHIRME).map(x => x.nr));
    for (const z of D.z.values()) { const an = will.has(z.nr), k = z.wer; if (z.schirm && (!an || z.schirm.wer !== k)) { z.schirm.weg(); z.schirm.el.remove(); z.schirm = null; } if (an && !z.schirm) { z.schirm = A.schirm(k, { lupe: LUPE, name: false }); z.schirm.wer = k; z.bild.append(z.schirm.el); } z.bild.hidden = !an; }
    for (const x of l) if (x.sp !== 'fertig') A.vorab(x.l || { r: x.r, schritt: 0, phase: 'schaut' });
  };

  /* ---------- Nachziehen: nur was sich geändert hat ---------- */
  const lage = e => { const q = e.getBoundingClientRect(), w = e.offsetWidth || q.width, h = e.offsetHeight || q.height; return { x: q.x + (q.width - w) / 2, y: q.y + (q.height - h) / 2, w, h }; };
  const abzug = e => { const k = e.cloneNode(true); k.classList.remove('tf-weg', 'tf-land', 'tf-neu'); k.removeAttribute('id'); k.setAttribute('aria-hidden', 'true'); k.inert = true; for (const c of ['.tf-satz', '.tf-bild']) { const o = e.querySelector(c), n = k.querySelector(c); if (o && !o.offsetHeight) n.hidden = true; else if (o && c === '.tf-bild') Object.assign(n.style, { height: o.offsetHeight + 'px', aspectRatio: 'auto' }); } return k; };
  const nest = id => { const l = A.lauf(id), z = l && D.z.get(l.nr); return z ? z.sitz : D.platz[id].nest; };
  const auftritt = z => { z.el.classList.remove('tf-neu'); void z.el.offsetWidth; z.el.classList.add('tf-neu'); }, puls = s => { const r = D.sp[s].reiter; r.classList.remove('tf-puls'); void r.offsetWidth; r.classList.add('tf-puls'); };
  const zeichne = () => {
    if (!D || D.halt) return; const war = document.activeElement?.closest?.('.tf-wand .tf-z') && document.activeElement, l = soll(), da = new Set(l.map(x => x.nr)), neu = l.filter(x => D.z.get(x.nr)?.sp !== x.sp), fort = [...D.z.values()].filter(z => !da.has(z.nr)), sitzt = V.kollegen.map(k => [k.id, D.b[k.id], nest(k.id)]), eng = seiten(), hing = [...D.sp.ja.liste.children];
    const um = neu.length || fort.length || sitzt.some(([, b, n]) => b.parentNode !== n), flug = um && D.wach && !ruhig.matches && !document.hidden && !document.body.classList.contains('title'), vor = new Map(), bvor = {}, kopie = new Map(); if (flug) { for (const z of D.z.values()) vor.set(z, lage(z.flug?.k || z.el)); for (const [id, b] of sitzt) bvor[id] = lage(b.flug || b); for (const x of neu) { const z = D.z.get(x.nr); if (z) kopie.set(x.nr, abzug(z.flug?.k || z.el)); } }
    for (const z of fort) { landen(z); z.schirm?.weg(); z.el.remove(); D.z.delete(z.nr); }
    const ort = { wartet: 0, arbeit: 0, ja: 0, fertig: 0 }, zahl = { ...ort }; for (const x of l) { let z = D.z.get(x.nr); if (!z) D.z.set(x.nr, z = neuerZettel(x)); if (z.sp !== x.sp) z.folge = ++D.folge; z.sp = x.sp; const li = D.sp[x.sp].liste, i = ort[x.sp]++; if (x.sp !== 'ja' || x.offen) zahl[x.sp]++; if (li.children[i] !== z.el) li.insertBefore(z.el, li.children[i] || null); fuelle(z, x); }
    zahl.fertig = D.fertig.length; if (hing.some((e, i) => D.sp.ja.liste.children[i] !== e)) D.rutscht = uhr(); // Rücken Fragen nach, gilt ein Tipp kurz nicht
    if (war) { const z = war.offsetParent ? war : war.closest('.tf-z')?.querySelector('.tf-auf'); if (z !== document.activeElement) z?.focus({ preventScroll: true }); } // Wandert der Zettel, wandert die Tastatur mit
    for (const s of REIHE) { const sp = D.sp[s], n = zahl[s], zeig = s === 'ja' ? n : s === 'fertig' ? D.fertig.filter(neuFuerDich).length : 0; txt(sp.n, String(n)); txt(sp.rn, String(zeig)); sp.rn.hidden = !zeig; if (sp.el.dataset.n !== String(n)) { sp.el.dataset.n = sp.reiter.dataset.n = n; sp.el.setAttribute('aria-label', `${SP[s][0]}, ${n} Zettel`); sp.reiter.setAttribute('aria-label', `${SP[s][0]}, ${n} Zettel`); } sp.leer.hidden = ort[s] > 0; } D.alle.hidden = D.fertig.length <= D.passt; txt(D.alle, `Alle ${D.fertig.length} ansehen`); D.sp.arbeit.el.classList.toggle('tf-voll', ort.arbeit > 4); schirme(l);
    // Bienen setzen sich an ihren Zettel oder zurück auf den Rand der Wand
    const los = {}; for (const [id, b] of sitzt) { const n = nest(id); if (b.parentNode !== n) { los[id] = n; n.append(b); } } A.avatare();
    for (const k of V.kollegen) { const p = D.platz[k.id], st = A.stand(k.id), t = { idle: 'frei', arbeitet: 'arbeitet', fragt: 'fragt dich', fertig: 'fertig', pause: A.lauf(k.id)?.du ? 'schaut dir zu' : 'wartet' }[st]; p.dataset.st = st; txt(p.stand, t); const a = `${k.name}, ${k.macht}, ${t}. ${A.lauf(k.id) ? 'Zettel ansehen' : 'Zettel schreiben'}`; if (p.getAttribute('aria-label') !== a) p.setAttribute('aria-label', a); }
    if (flug) {
      for (const [z, v] of vor) if (!kopie.has(z.nr) && D.z.has(z.nr) && !z.flug) { const n = lage(z.el), dx = v.x - n.x, dy = v.y - n.y; if (Math.abs(dx) + Math.abs(dy) > 3 && Math.abs(dy) < 900) z.el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,.9,.3,1)' }); }
      for (const x of neu) {
        const z = D.z.get(x.nr), eigen = A.lauf(x.wer)?.nr === x.nr, her = D.her, neben = x.sp === 'ja' && ort.ja > 1; let k = kopie.get(x.nr), v = k && vor.get(z), b = eigen && los[x.wer] ? bvor[x.wer] : null; landen(z); if (!k && her?.r === x.r) { k = her.el; v = her.lage; D.her = null; }
        // Am Handy fliegt nur, was du gerade selbst aufhängst. Verlässt ein Zettel deine Seite, gleitet er hinaus, und sein neuer Reiter hüpft kurz
        if (eng) { delete los[x.wer]; if (offen(x.sp)) k && !kopie.has(x.nr) && !neben ? fliege(z, k, v) : auftritt(z); else { if (k && imBild(v)) hinaus(k, v, x.sp); puls(x.sp); } continue; }
        const solo = D.b[x.wer].flug; if (!k && x.sp === 'arbeit') { k = abzug(z.el); const p = solo ? bvor[x.wer] : lage(D.platz[x.wer]), w = z.el.offsetWidth; v = { w, h: z.el.offsetHeight, x: p.x + p.w / 2 - w / 2, y: p.y + p.h * .6, klein: .3 }; b = null; }
        if (eigen && solo) heim(D.b[x.wer]); if (los[x.wer] && eigen) delete los[x.wer]; k && !neben ? fliege(z, k, v, eigen, b) : auftritt(z); // hängt schon eine Frage da, fliegt nichts darüber
      }
      if (!eng) for (const id in los) allein(D.b[id], bvor[id]);
    }
    davor(); if (D.gross) D.gross.neu(); D.wartet.neu(); vorn(l);
  };

  /* ---------- Fliegen: Kopie des Zettels auf einer flachen Bahn, das Original wartet unsichtbar am Ziel. Die Bahn liegt hinter offenen Fragen, der Ablage und KIRA ---------- */
  const warte = ms => new Promise(r => setTimeout(r, ms)), weich = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, davor = () => D.sp.ja.el.classList.toggle('tf-davor', [...D.z.values()].some(z => z.sp === 'ja' && z.x.offen && !z.flug));
  const bahn = (e, a, z, o = {}) => {
    const h = D.luft.getBoundingClientRect(), dx = z.x - a.x, dy = z.y - a.y, weit = Math.hypot(dx, dy), oben = Math.min(a.y, z.y), hoch = Math.max(2 * (h.y + 40) - oben, oben - Math.min(80, 20 + weit * .12)), mx = (a.x + z.x) / 2, f = [], n = 18, s0 = a.klein || 1;
    for (let i = 0; i <= n; i++) { const t = weich(i / n), u = 1 - t, x = u * u * a.x + 2 * u * t * mx + t * t * z.x - h.x, y = u * u * a.y + 2 * u * t * hoch + t * t * z.y - h.y, w = o.schwung ? Math.max(-2, Math.min(2, dx / 160)) * Math.sin(Math.PI * t) : 0; f.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${w.toFixed(2)}deg) scale(${((s0 + (1 - s0) * Math.min(1, t * 1.6)) * (o.schwung ? 1 - .08 * Math.sin(Math.PI * t) : 1)).toFixed(3)})` }); }
    return e.animate(f, { duration: Math.max(380, Math.min(760, 300 + weit * .5)), easing: 'linear', fill: 'both' });
  };
  const landen = z => { const f = z.flug; if (!f) return; z.flug = null; f.k.remove(); f.bk?.remove(); z.el.classList.remove('tf-weg'); };
  const fliege = async (z, k, v, eigen, b) => {
    const f = z.flug = { k }, h = D.luft.getBoundingClientRect(), noch = () => D && z.flug === f; k.classList.add('tf-fliegt'); Object.assign(k.style, { width: v.w + 'px', height: v.h + 'px', transform: `translate(${v.x - h.x}px,${v.y - h.y}px) scale(${v.klein || 1})` }); D.luft.append(k); z.el.classList.add('tf-weg');
    let sitz = k.querySelector('.tf-sitz'); if (!sitz) k.append(sitz = el('span', 'tf-sitz'));
    if (eigen && b) { sitz.replaceChildren(); const bk = f.bk = abzug(D.b[z.wer]); bk.classList.add('tf-solo'); D.luft.append(bk); const q = lage(k); await bahn(bk, b, { x: q.x + q.w / 2 - b.w / 2, y: q.y - b.h * .72 }).finished; if (!noch()) return; bk.classList.remove('tf-solo'); bk.getAnimations().forEach(a => a.cancel()); bk.style.transform = ''; sitz.append(bk); f.bk = null; }
    else if (eigen) { if (!sitz.firstChild) sitz.append(abzug(D.b[z.wer])); else sitz.classList.add('tf-greift'); } else sitz.replaceChildren();
    if (eigen) sitz.classList.add('tf-traegt'); await warte(eigen ? 120 : 20); while (noch() && uhr() < D.rollt) await warte(60); if (!noch()) return;
    const n = lage(z.el), a = bahn(k, { ...v, ...pos(k, v) }, { x: n.x + (n.w - v.w) / 2, y: n.y }, { schwung: true }); await a.finished; if (!noch()) return; landen(z); davor(); z.el.classList.remove('tf-land'); void z.el.offsetWidth; z.el.classList.add('tf-land');
  };
  const pos = (k, v) => v.klein ? {} : (({ x, y }) => ({ x, y }))(lage(k));
  const imBild = v => { const h = D.wand.getBoundingClientRect(), m = v.x + v.w / 2; return m > h.left && m < h.right; };
  const hinaus = (k, v, sp) => { const h = D.luft.getBoundingClientRect(), x = v.x - h.x, y = v.y - h.y, r = REIHE.indexOf(sp) >= REIHE.indexOf(D.hier) ? 1 : -1; Object.assign(k.style, { width: v.w + 'px', height: v.h + 'px' }); D.luft.append(k); k.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x + r * h.width * .5}px,${y}px)`, opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'both' }).finished.finally(() => k.remove()); };
  // Eine Biene ohne Zettel: zurück auf ihren Platz oder an einen Zettel, der schon hängt
  const heim = b => { b.flug?.remove(); b.flug = null; b.classList.remove('tf-weg'); };
  const allein = async (b, v) => { heim(b); const k = b.flug = abzug(b); k.classList.add('tf-solo'); D.luft.append(k); b.classList.add('tf-weg'); const n = lage(b); await bahn(k, v, n).finished; if (b.flug === k) heim(b); };

  /* ---------- Handy: eine Spalte je Seite ---------- */
  const seiten = () => D.wand.scrollWidth > D.wand.clientWidth + 8, mitte = s => D.sp[s].el.offsetLeft + D.sp[s].el.offsetWidth / 2;
  const offen = s => { if (!seiten()) return true; if (uhr() < D.rollt) return s === D.ziel; const m = mitte(s) - D.wand.scrollLeft; return m > 0 && m < D.wand.clientWidth; };
  const zeig = sp => { if (!seiten()) return; const x = mitte(sp) - D.wand.clientWidth / 2, z = Math.max(0, Math.min(D.wand.scrollWidth - D.wand.clientWidth, x)); D.ziel = sp; if (Math.abs(z - D.wand.scrollLeft) < 4) return wo(); D.rollt = uhr() + (ruhig.matches ? 0 : 480); D.wand.scrollTo({ left: z, behavior: ruhig.matches ? 'auto' : 'smooth' }); wo(); setTimeout(wo, 520); };
  const wo = () => { if (!D) return; const m = D.wand.scrollLeft + D.wand.clientWidth / 2; D.hier = uhr() < D.rollt ? D.ziel : REIHE.reduce((a, b) => Math.abs(mitte(b) - m) < Math.abs(mitte(a) - m) ? b : a); for (const x of REIHE) D.sp[x].reiter.setAttribute('aria-current', offen(x)); D.wartet.neu(); };
  // Von selbst blättert die Wand nur, wenn gerade niemand etwas anfasst, und nie weg von einer offenen Frage. Zuerst kommt dein eigenes Ergebnis, dann erst die Frage der anderen. Bis dahin steht unten „Kiwi wartet auf dein Ja“
  const vorn = l => {
    const e = l.find(x => x.sp === 'fertig' && neuFuerDich(x)), f = l.find(x => x.offen && !D.gezeigt.has(x.nr)); if (!seiten() || offen('ja')) for (const x of l) if (x.offen) D.gezeigt.add(x.nr); if (e && offen('fertig')) D.gezeigt.add('e' + e.nr); if (!seiten() || offen('ja') && l.some(x => x.offen && (x.vonDir || !e || D.gezeigt.has('e' + e.nr)))) return;
    const z = e && !D.gezeigt.has('e' + e.nr) ? ['e' + e.nr, 'fertig'] : f && (f.vonDir || !e) ? [f.nr, 'ja'] : null; if (z && D.wach && !D.gross && !D.zieh && !U.view && uhr() - D.griff > RUHE && uhr() > D.rollt) { D.gezeigt.add(z[0]); zeig(z[1]); }
  };

  /* ---------- Geben, weitergeben, nachlesen ---------- */
  // Den frisch aufgehängten Zettel ins Bild holen: richtige Spalte, richtige Höhe
  const hin = (r, wer) => {
    const l = A.lauf(wer), z = D.z.get(l?.r === r && l.phase !== 'fertig' ? l.nr : A.schlange(wer).filter(x => x.r === r).pop()?.nr); if (!z) return; zeig(z.sp); const li = z.el.parentNode; if (li.scrollHeight < li.clientHeight + 6) return;
    li.scrollBy({ top: z.el.getBoundingClientRect().top - li.getBoundingClientRect().top - 34, behavior: ruhig.matches ? 'auto' : 'smooth' }); D.rollt = Math.max(D.rollt, uhr() + (ruhig.matches ? 0 : 480));
  };
  // Vom Vorschlag, vom leeren Zettel oder vom Ziehen. her: { el, lage } ist der Zettel, der gleich losfliegt
  const gib = (r, wer, her) => { V.sfx.start(); V.sfx.ok(); D.her = her && { ...her, r }; const g = A.gib(r, wer); D.her = null; if (g) { hin(r, g.wer); txt(D.leise, g.sofort ? `${name(g.wer)} fängt an.` : `${name(g.wer)} macht das gleich danach.`); } vorschlaege(); return g; };
  const abnehmen = z => { const l = A.lauf(z.wer); raus.add(z.nr); if (l?.nr === z.nr && l.phase !== 'fertig') { A.stopp(z.wer); l.t = 0; } zeichne(); };
  const weiter = (z, wer, her) => { const v = her || { el: abzug(z.el), lage: lage(z.el) }; D.halt = true; abnehmen(z); D.halt = false; return gib(z.r, wer, v); };
  // Ein fertiger Zettel öffnet das Ergebnis: Text, Bild und der Weg nach Macro. Der Baustein ist in allen Ansichten derselbe
  const lies = x => { V.sfx.start(); V.sfx.tap(); zu(); D.hier = D.ziel = 'fertig'; const l = A.lauf(x.wer), g = geschafft.find(g => g.nr === x.nr); if (g) g.gesehen = true; A.ergebnis(l?.nr === x.nr && l.phase === 'fertig' ? l : { wer: x.wer, r: x.r, satz: x.text, ohne: x.ohne, schritt: x.schritt || 0 }); zeichne(); };

  /* ---------- Ziehen mit Maus oder Finger. Mit dem Finger erst nach kurzem Halten, damit Wischen Wischen bleibt ---------- */
  const ziehbar = (griff, e, was) => {
    let an = null; griff.addEventListener('touchmove', m => { if (an) m.preventDefault(); }, { passive: false }); griff.addEventListener('contextmenu', m => { if (an || D?.finger) m.preventDefault(); }); griff.addEventListener('dragstart', m => m.preventDefault());
    griff.addEventListener('pointerdown', p => {
      if (p.button || !D || D.zieh || was().fest) return; const c = new AbortController(), o = { signal: c.signal }, maus = p.pointerType === 'mouse', x0 = p.clientX, y0 = p.clientY; let ziel = null, x = x0, y = y0, v = null; D.finger = !maus;
      const los = () => { const w = was(); v = lage(e); an = D.zieh = { ...w, k: abzug(e) }; an.k.classList.add('tf-zug'); an.k.querySelector('.tf-sitz')?.replaceChildren(); an.k.append(an.hin = el('span', 'tf-hin')); Object.assign(an.k.style, { width: v.w + 'px', height: v.h + 'px' }); D.hand.append(an.k); e.classList.add('tf-hebt'); D.w.classList.add('tf-zieht'); if (!maus) navigator.vibrate?.(12); V.sfx.tap(); lauf(); };
      const lauf = () => { const h = D.hand.getBoundingClientRect(); an.k.style.transform = `translate(${v.x + x - x0 - h.x}px,${v.y + y - y0 - h.y}px) rotate(2deg) scale(1.04)`; const t = treffer(x, y, an); if (t?.e !== ziel?.e) { ziel?.e.classList.remove('tf-da'); ziel = t; ziel?.e.classList.add('tf-da'); if (t) V.sfx.tap(); } txt(an.hin, t ? t.wer ? `Das macht ${name(t.wer)}` : 'Hier aufhängen' : ''); an.hin.hidden = !t; };
      const schluss = gut => { clearTimeout(uhr2); c.abort(); if (D) D.finger = false; if (!an) return; const a = an, z = lage(a.k); an = D.zieh = null; ziel?.e.classList.remove('tf-da'); e.classList.remove('tf-hebt'); D.w.classList.remove('tf-zieht'); a.hin.remove(); a.k.classList.remove('tf-zug'); const stumm = m => { m.stopImmediatePropagation(); m.preventDefault(); }; griff.addEventListener('click', stumm, { capture: true, once: true }); setTimeout(() => griff.removeEventListener('click', stumm, { capture: true }), 60);
        const q = { x: z.x, y: z.y, w: v.w, h: v.h }; if (gut && ziel) { a.k.remove(); const her = { el: a.k, lage: q }; a.z ? weiter(a.z, ziel.wer, her) : gib(a.r, ziel.wer, her); } else { const h = D.hand.getBoundingClientRect(); a.k.animate([{ transform: a.k.style.transform }, { transform: `translate(${lage(e).x - h.x}px,${lage(e).y - h.y}px)` }], { duration: ruhig.matches ? 1 : 260, easing: 'ease-out' }).finished.finally(() => a.k.remove()); } };
      const uhr2 = maus ? 0 : setTimeout(los, 300); addEventListener('pointermove', m => { if (m.pointerId !== p.pointerId) return; x = m.clientX; y = m.clientY; const d = Math.hypot(x - x0, y - y0); if (an) lauf(); else if (!maus) { if (d > 9) schluss(); } else if (d > 6) los(); }, o); addEventListener('pointerup', m => { if (m.pointerId === p.pointerId) schluss(true); }, o); addEventListener('pointercancel', () => schluss(), o); addEventListener('keydown', m => { if (m.key === 'Escape' && an) { m.stopPropagation(); schluss(); } }, { ...o, capture: true }); addEventListener('blur', () => schluss(), o);
    });
  };
  // Ziele: eine Biene am Rand oder an ihrem Zettel. Für neue Zettel zählt auch die Wand
  const treffer = (x, y, a) => {
    const in_ = (e, m) => { const q = e.getBoundingClientRect(); return q.width && x > q.left - m && x < q.right + m && y > q.top - m && y < q.bottom + m; };
    for (const k of V.kollegen) if (!a.z || k.id !== a.wer) { const p = D.platz[k.id], b = D.b[k.id]; if (in_(p, 4)) return { e: p, wer: k.id }; if (in_(b, 12)) return { e: b, wer: k.id }; }
    return !a.z && in_(D.wand, 0) ? { e: D.sp.wartet.el, wer: a.r.wer } : null;
  };

  /* ---------- Vorschläge: halbfertige Zettel auf der Ablage neben KIRA. Am Handy ist es einer ---------- */
  const vorschlaege = () => {
    if (!D) return; const l = A.vorschlaege(null, 9).filter(r => ![...D.z.values()].some(z => z.r === r)), wahl = [], da = new Set(); for (const r of l) if (wahl.length < 3 && !da.has(r.wer)) { wahl.push(r); da.add(r.wer); } for (const r of l) if (wahl.length < 3 && !wahl.includes(r)) wahl.push(r); const s = wahl.map(r => r.id).join(); if (s === D.vs) return; D.vs = s;
    // Ein doppelter Tipp gibt keinen zweiten Auftrag: Unter dem Finger liegt schon der nächste Vorschlag
    D.vor.replaceChildren(...wahl.map(r => { const b = btn('', 'tf-z tf-halb', () => { if (uhr() - D.getippt < 700) return; D.getippt = uhr(); gib(r, r.wer, { el: abzug(b), lage: lage(b) }); }), n = el('span', 'tf-wer', 'Vorschlag'); b.style.setProperty('--k', A.von(r.wer).farbe); n.append(el('small', '', ` für ${name(r.wer)}`)); b.append(n, el('span', 'tf-bitte', A.kurz(r))); b.setAttribute('aria-label', `Vorschlag aufhängen: ${r.bitte} ${name(r.wer)} macht das`); ziehbar(b, b, () => ({ r, wer: r.wer })); return b; }));
  };

  /* ---------- Blatt über der Wand: großer Zettel, leerer Zettel, alles Fertige. KIRA bleibt darunter stehen ---------- */
  const auf = (klasse, titel) => {
    zu(); const w = el('div', 'tf-ueber'), b = el('section', 'tf-blatt ' + klasse), x = btn('', 'tf-x', () => { V.sfx.tap(); zu(); }), h = el('h2', '', titel), vorher = document.activeElement; h.id = 'tf-h'; x.append(ic('close')); x.setAttribute('aria-label', 'Schließen'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-labelledby', 'tf-h'); b.tabIndex = -1;
    w.append(b); w.onpointerdown = e => { if (e.target === w) zu(); }; for (const c of D.dahinter) c.inert = true; D.w.dataset.blatt = klasse; D.wand.before(w); return D.gross = { w, b, h, x, neu() { }, weg() { }, vorher };
  };
  const zu = () => { const g = D?.gross; if (!g) return; D.gross = null; g.weg(); g.w.remove(); delete D.w.dataset.blatt; for (const c of D.dahinter) c.inert = false; D.griff = uhr(); D.selbst.hidden = true; D.wartet.neu(); (g.vorher?.isConnected && g.vorher !== document.body ? g.vorher : D.stapel).focus({ preventScroll: true }); };

  // Leerer Zettel: draufschreiben, anheften, eine Biene holt ihn. Wer lieber redet, tippt darunter auf KIRA
  const schreiben = (wer = 'nova') => {
    V.sfx.start(); V.sfx.tap(); const g = auf('tf-neuer', wer === 'nova' ? 'Was soll erledigt werden?' : `Was soll ${name(wer)} erledigen?`), f = el('form', 'tf-form'), feld = el('textarea'), sagt = el('p', 'tf-sagt'), tipps = el('div', 'tf-tipps'), los = el('button', 'btn tf-heft'); los.type = 'submit'; feld.id = 'tf-feld'; feld.rows = 2; feld.maxLength = 300; feld.placeholder = 'Schreib es einfach hin'; feld.value = entwurf; feld.setAttribute('aria-labelledby', 'tf-h'); feld.enterKeyHint = 'send'; sagt.setAttribute('aria-live', 'polite'); los.append(ic('pfeil'), el('span', '', 'Anheften'));
    const flieger = t => { const k = el('article', 'tf-z tf-leer'), q = lage(g.b), w = Math.min(250, q.w); k.append(el('p', 'tf-bitte', t), el('i', 'tf-nadel')); return { el: k, lage: { x: q.x + (q.w - w) / 2, y: q.y + 40, w, h: 120 } }; };
    const vorschlag = l => tipps.replaceChildren(...l.map(r => btn(A.kurz(r), 'chip', () => { const h = flieger(r.bitte); entwurf = ''; zu(); gib(r, undefined, h); }))), wer2 = wer === 'nova' ? null : wer, form = () => { los.hidden = !feld.value.trim(); tipps.hidden = !tipps.children.length || !los.hidden && !D.ratlos; };
    const senden = async t => {
      t = t.trim(); if (!t) return feld.focus(); const j = A.jaNein(t), q = A.fragen(), r0 = A.verstehe(t)[0];
      // „Schick das nicht ab“ auf einem leeren Zettel meint die offene Frage, nicht einen neuen Auftrag. Bei einem Ja und mehreren Fragen wird nachgefragt, denn dann ginge etwas hinaus
      if (j !== null && q.length && (!r0 || q.some(l => l.r === r0) || /^(ja|nein)/i.test(t))) { const l = q.length < 2 ? q[0] : j ? null : q.find(l => /schick/i.test(t) && /schick/i.test(l.r.frag.ja)) || q.find(l => l.vonDir); if (!l) return txt(sagt, 'Welche Frage meinst du? Tipp bitte auf dem Zettel auf eine Antwort.'); entwurf = ''; zu(); zeig('ja'); const r = await A.sag(l.wer, t); return D && sagen(l.wer, r.text); }
      const h = flieger(t); D.her = r0 && { ...h, r: r0 }; los.disabled = true; txt(sagt, 'Einen Moment, ich lese.'); const r = await A.sag(wer, t, x => txt(sagt, x)); if (!D) return; D.her = null; los.disabled = false;
      if (r.auftrag) { V.sfx.ok(); entwurf = ''; if (D.gross === g) zu(); hin(r.auftrag, r.wer); vorschlaege(); return sagen(r.wer, r.text); } txt(sagt, r.text); D.ratlos = true; vorschlag(r.vorschlaege || A.vorschlaege(wer2)); form(); sagen(wer, r.text);
    };
    f.onsubmit = e => { e.preventDefault(); senden(feld.value); }; feld.oninput = () => { entwurf = feld.value; D.ratlos = false; txt(sagt, feld.value.trim() ? '' : 'Zum Beispiel:'); form(); }; feld.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); senden(feld.value); } }; D.ratlos = false; txt(sagt, entwurf ? '' : 'Zum Beispiel:'); vorschlag(A.vorschlaege(wer2)); form(); f.append(feld, sagt, tipps, los); g.b.append(el('i', 'tf-nadel'), g.h, g.x, f); feld.focus({ preventScroll: true });
  };

  // Großer Zettel: zuschauen, entscheiden, etwas dazu sagen
  const gross = z => {
    const g = auf('tf-gross', z.r.titel), k0 = z.wer, kopf = el('header', 'tf-gk'), wer = el('p'), kt = el('div'), rechts = el('div', 'tf-rechts'), rahmen = el('div', 'tf-rahmen'), fk = z.r.frag && karte(z), satz = el('p', 'tf-gs'), punkte = el('div', 'tf-punkte'), taten = el('div', 'tf-taten'), geschah = el('h3', '', 'Was bisher geschah'), log = el('ol', 'tf-log'), reden = el('div', 'tf-reden'), f = el('form', 'tf-f'), feld = el('input'), los = el('button', 'tf-los'), an = el('div', 'tf-an'); let art = '', bk = '';
    const lauf = () => { const l = A.lauf(z.wer); return l?.nr === z.nr ? l : null; }, sch = A.schirm(z.wer, { name: false, lupe: innerWidth < 700 && 1.8, quelle: () => lauf() || { r: z.r, wer: z.wer, schritt: z.sp === 'wartet' ? 0 : z.x.ohne ? z.x.schritt || 0 : 99, phase: 'fertig' } }); rahmen.append(sch.el);
    g.b.style.setProperty('--k', A.von(z.wer).farbe); g.b.classList.toggle('tf-lang', A.wortlaut(z.r).length > 150); satz.setAttribute('aria-live', 'polite'); reden.setAttribute('aria-live', 'polite'); punkte.setAttribute('role', 'img'); kt.append(g.h, wer); kopf.append(V.avatar.bau(z.wer, { vor: 'biene' }), kt, g.x); D.selbst.onclick = () => { const w = z.wer; zu(); A.uebernimm(w); };
    const halt = knopf('pause', 'Anhalten', 'tf-t', () => { V.sfx.tap(); A.pause(z.wer); }), geben = knopf('team', 'Weitergeben', 'tf-t', () => { V.sfx.tap(); an.hidden = !an.hidden; geben.setAttribute('aria-expanded', !an.hidden); an.querySelector('button')?.focus(); }), weg = knopf('close', 'Doch nicht', 'tf-t', () => { V.sfx.tap(); zu(); abnehmen(z); }), zeigs = btn('Ergebnis ansehen', 'btn', () => lies(z.x.sp === 'fertig' ? z.x : { ...z.x, text: lauf()?.satz }));
    an.hidden = true; an.append(el('p', '', 'Wer soll das machen?'), ...V.kollegen.filter(k => k.id !== k0).map(k => { const b = btn('', 'tf-wahl', () => { zu(); weiter(z, k.id); }); b.append(V.avatar.bau(k.id, { vor: 'biene', stand: 'idle' }), el('span', '', k.name)); b.setAttribute('aria-label', `An ${k.name} geben, ${k.macht}`); return b; }));
    const plaudern = () => { const l = gespraech[k0] || []; reden.hidden = !l.length; reden.replaceChildren(...l.slice(-3).map(m => el('p', m.ich ? 'tf-ich' : 'tf-ki', m.text))); rechts.scrollTop = fk?.art ? 0 : 1e5; }, form = () => { los.hidden = !feld.value.trim(); };
    // Bei einer offenen Frage steht die Erwiderung in der Karte. Alles andere wird ein kurzes Gespräch darunter
    const senden = async t => { t = t.trim(); if (!t) return feld.focus(); feld.value = ''; form(); const fragt = A.stand(k0) === 'fragt', l = gespraech[k0] ||= [], m = { text: '…' }, neu = () => { if (D?.gross === g) plaudern(); }; if (!fragt) { l.push({ ich: 1, text: t }, m); neu(); } const r = await A.sag(k0, t, x => { m.text = x; neu(); }); m.text = r.text; if (fragt && A.stand(k0) === 'fragt' && A.lauf(k0).hinweis !== r.text) l.push({ ich: 1, text: t }, m); if (!D) return; neu(); sagen(k0, r.text); if (r.auftrag) V.sfx.ok(); };
    feld.id = 'tf-sag'; feld.autocomplete = 'off'; feld.maxLength = 300; feld.enterKeyHint = 'send'; feld.placeholder = `Sag ${name(k0)} etwas dazu`; feld.setAttribute('aria-label', feld.placeholder); feld.oninput = form; los.type = 'submit'; los.onpointerdown = e => e.preventDefault(); los.append(ic('pfeil')); los.setAttribute('aria-label', 'Sagen'); f.append(feld, los); f.onsubmit = e => { e.preventDefault(); V.sfx.start(); senden(feld.value); };
    g.z = z; rechts.append(...(fk ? [fk.el] : []), satz, punkte, taten, an, geschah, log, reden); g.b.append(el('i', 'tf-nadel'), kopf, rahmen, rechts, f);
    g.neu = () => {
      const x = z.x, l = lauf(), st = l ? A.stand(z.wer) : '', neu = x.sp === 'fertig' || l?.phase === 'fertig' ? 'fertig' : l ? 'lauf' : 'wartet', vor = A.lauf(z.wer); fk?.neu(); if (g.b.dataset.karte !== (fk?.art || '')) { g.b.dataset.karte = fk?.art || ''; rechts.scrollTop = 0; } txt(wer, `${name(z.wer)}, ${A.von(z.wer).macht}`); txt(satz, neu === 'fertig' ? l?.satz || x.text : neu === 'wartet' ? `${name(z.wer)} beginnt damit, sobald ${vor && vor.phase !== 'fertig' ? `„${vor.r.titel}“ erledigt ist` : 'Zeit ist'}.` : l.du ? 'Du machst das gerade selbst.' : st === 'pause' ? 'Angehalten. Ich mache weiter, sobald du es sagst.' : l.satz);
      if (neu !== art) { art = neu; sch.neu(); taten.replaceChildren(...(neu === 'lauf' ? [halt, geben] : neu === 'wartet' ? [geben, weg] : [zeigs])); if (neu === 'fertig') an.hidden = true; } D.selbst.hidden = neu !== 'lauf';
      if (neu === 'lauf' && bk !== String(l.pause)) { bk = String(l.pause); halt.replaceChildren(ic(l.pause ? 'weiter' : 'pause'), el('span', '', l.pause ? 'Weiter' : 'Anhalten')); } punkte.hidden = neu !== 'lauf'; if (neu === 'lauf') { punkte.setAttribute('aria-label', `Schritt ${Math.min(l.von, l.schritt + 1)} von ${l.von}`); if (punkte.dataset.s !== `${l.schritt}/${l.von}`) { punkte.dataset.s = `${l.schritt}/${l.von}`; punkte.replaceChildren(...Array.from({ length: l.von }, (_, i) => el('i', i < l.schritt ? 'da' : i === l.schritt ? 'jetzt' : ''))); } }
      const zeilen = l ? l.log.slice(0, -1) : [], s = zeilen.map(e => e.t).join('|'); geschah.hidden = log.hidden = !s; if (log.dataset.s !== s) { log.dataset.s = s; log.replaceChildren(...zeilen.map(e => el('li', '', e.t))); }
    };
    g.weg = () => sch.weg(); form(); g.neu(); plaudern(); rechts.scrollTop = 0; g.b.focus({ preventScroll: true });
  };

  // Alles, was fertig ist, zum Nachlesen
  const alleFertigen = () => { V.sfx.tap(); const g = auf('tf-liste-g', 'Was fertig ist'), l = el('div', 'tf-fertige'); l.append(...D.fertig.map(x => { const b = btn('', 'tf-fz', () => lies(x)); b.style.setProperty('--k', A.von(x.wer).farbe); b.append(el('i', 'tf-nadel'), el('b', '', x.r.titel), el('span', '', x.text), el('small', '', name(x.wer) + (x.bsp ? ', Beispiel' : ''))); return b; })); g.b.append(g.h, g.x, l); g.b.focus({ preventScroll: true }); };

  V.sicht.reg({
    id: 'tafel', gruppe: 'ki', name: 'Pinnwand', satz: 'Jeder Auftrag ist ein Zettel. Fleißige Bienen tragen ihn bis „Fertig“.', bild: 'img/sicht/tafel.webp', welt: false,
    start(h) {
      const w = el('div', 'tf'), oben = el('div', 'tf-oben'), kopf = el('header', 'tf-kopf'), stange = el('nav', 'tf-stange'), tafel = el('div', 'tf-tafel'), wand = el('div', 'tf-wand'), ablage = el('div', 'tf-ablage'), reiter = el('nav', 'tf-reiter'), brett = el('div', 'tf-brett fuss-kira'); kopf.append(el('h1', '', 'Pinnwand'), el('p', '', 'Jeder Zettel ist ein Auftrag.')); stange.setAttribute('aria-label', 'KI-Kollegen'); reiter.setAttribute('aria-label', 'Spalten der Pinnwand');
      D = { host: h, w, z: new Map(), b: {}, platz: {}, sp: {}, wand, fertig: [], frueher: [], gezeigt: new Set(), steht: new Map(), dahinter: [oben, wand, reiter], rollt: 0, folge: 0, griff: -1e4, antwort: -1e4, rutscht: -1e4, getippt: -1e4, hier: 'arbeit', ziel: '', her: null, vs: null };
      for (const k of V.kollegen) { const p = btn('', 'tf-platz', () => { const l = A.lauf(k.id), z = l && D.z.get(l.nr); z ? (V.sfx.start(), V.sfx.tap(), z.sp === 'fertig' ? lies(z.x) : gross(z)) : schreiben(k.id); }), t = el('span', 'tf-schild'); p.style.setProperty('--k', k.farbe); p.nest = el('span', 'tf-nest'); p.stand = el('small'); t.append(el('b', '', k.name), p.stand); p.append(p.nest, t); const b = D.b[k.id] = el('span', 'tf-b'); b.append(V.avatar.bau(k.id, { vor: 'biene' })); p.nest.append(b); D.platz[k.id] = p; stange.append(p); }
      for (const s of REIHE) { const e = el('section', 'tf-sp'), hd = el('h2'), li = el('div', 'tf-liste'), n = el('em'), rn = el('em'), r = btn('', '', () => { V.sfx.tap(); zeig(s); }), leer = el('p', 'tf-nix', SP[s][2]); e.dataset.sp = r.dataset.sp = s; hd.append(el('span', '', SP[s][0]), n); r.append(el('span', '', SP[s][1]), rn); e.append(hd, leer, li); wand.append(e); reiter.append(r); D.sp[s] = { el: e, liste: li, n, rn, reiter: r, leer }; }
      D.alle = btn('', 'tf-alle', alleFertigen); D.sp.fertig.el.append(D.alle); D.stapel = btn('', 'tf-stapel', () => schreiben()); const st = el('span', 'tf-leer'); st.append(el('b', '', 'Neuer Zettel')); D.stapel.append(el('i'), el('i'), st); D.vor = el('div', 'tf-vor'); D.vor.setAttribute('role', 'group'); D.vor.setAttribute('aria-label', 'Vorschläge zum Aufhängen');
      // Unten in der Mitte steht KIRA. Liegt ein Blatt auf, stehen daneben „Schließen“ und „Selbst machen“
      const zuk = knopf('close', 'Schließen', 'fuss-b links tf-zu', () => { V.sfx.tap(); zu(); }), kira = V.rede?.knopf?.({ text: 'Reden' }); D.selbst = knopf('hand', 'Selbst machen', 'fuss-b rechts', () => { }); D.selbst.hidden = true; brett.append(D.stapel, zuk, ...(kira ? [kira] : []), D.vor, D.selbst);
      D.wartet = A.wartet(() => D.gross?.z ? A.lauf(D.gross.z.wer)?.nr === D.gross.z.nr && D.gross.z.wer : D.gross || !offen('ja') ? null : A.fragen()[0]?.wer, () => { zu(); zeig('ja'); }); ablage.append(D.wartet.el, reiter, brett);
      D.luft = el('div', 'tf-luft'); D.hand = el('div', 'tf-hand'); for (const e of [D.luft, D.hand]) e.setAttribute('aria-hidden', 'true'); D.leise = el('p', 'sr'); D.leise.setAttribute('aria-live', 'polite'); oben.append(kopf, stange); tafel.append(wand, D.luft, ablage); w.append(oben, tafel, D.hand, D.leise); h.append(w);
      for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) w.addEventListener(e, () => { if (D) D.griff = uhr(); }, { passive: true }); w.addEventListener('keydown', e => { if (e.key === 'Escape' && D.gross) { e.stopPropagation(); zu(); } }); wand.addEventListener('scroll', wo, { passive: true }); D.ende = new AbortController(); document.addEventListener('keydown', e => { if (e.key === 'Escape' && D?.gross && !U.view && !w.contains(e.target)) zu(); }, { signal: D.ende.signal });
      // Doppelt getippt gilt einmal: Unter dem Finger rückt schon die nächste Frage nach
      w.addEventListener('click', e => { if (!e.target.closest?.('.fk .btn')) return; V.sfx.start(); const t = uhr(); if (t - D.antwort < 700 || t - D.rutscht < 700) return e.stopPropagation(); D.antwort = t; }, true);
      // Wird die Fläche breiter oder schmaler (Handy gedreht, Blatt offen), bleibt dieselbe Spalte vorn. --fh: Höhe der Ablage, darüber endet jedes Blatt
      let breit = 0; const miss = () => { if (!D) return; tafel.style.setProperty('--fh', ablage.offsetHeight + 'px'); const b = wand.clientWidth, x = D.hoch; if (breit && b !== breit && seiten()) { wand.scrollLeft = mitte(D.hier) - b / 2; wo(); } breit = b; D.hoch = wand.clientHeight; if (D.wach && Math.abs(x - D.hoch) > 40) zeichne(); }; D.mass = new ResizeObserver(miss); D.mass.observe(wand); D.mass.observe(ablage); D.hoch = wand.clientHeight;
      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); } for (const l of A.alle()) dran[l.r.id] ??= 1; nachlegen(); D.frueher = vorhin(); zeichne(); vorschlaege(); wo(); D.wach = true; miss(); zeig(A.fragen().length ? 'ja' : 'arbeit'); D.rollt = 0; wo();
      ab = A.auf((was, l) => {
        if (!D || was === 'tipp') return; if (was === 'neu') { dran[l.r.id] = (dran[l.r.id] || 0) + 1; if (raus.has(l.nr)) { A.stopp(l.wer); l.t = 0; return; } } if (was === 'fertig' && l && !l.wann && l.statt === undefined && A.schlange(l.wer).some(x => !raus.has(x.nr))) l.t = Math.min(l.t, 3.5); // Das Ergebnis hängt sicher an der Wand, die Biene darf gleich weiter. Nur nach einer Antwort nicht: Sie lässt sich noch zurücknehmen
        if (was === 'antwort') bleibt(l, l.ja ? A.frist + 60 : 30000); if (was === 'fertig' && l?.statt !== undefined && steht(l)) bleibt(l, 8000); if (was === 'frage') { if (D.z.get(l.nr)?.sp !== 'ja') { V.sfx.pop(); txt(D.leise, `${name(l.wer)} fragt dich etwas.`); } D.steht.delete(l.nr); }
        zeichne(); if (was === 'neu' || was === 'fertig') { clearTimeout(sprung); sprung = setTimeout(() => { if (D && !D.zieh) { nachlegen(); vorschlaege(); } }, 900); }
      });
    },
    stopp() { ab?.(); ab = null; clearTimeout(sprung); if (!D) return; D.mass.disconnect(); D.ende.abort(); D.gross?.weg(); for (const z of D.z.values()) z.schirm?.weg(); D = null; V.voice.hush(); },
    anfang(neu) { if (neu) V.voice.say([['nova', 'Das ist deine Pinnwand. Jeder Zettel ist ein Auftrag. Häng einen auf, und eine Biene holt ihn ab.']]); if (!D) return; if (seiten()) zeig(A.fragen().length ? 'ja' : 'arbeit'); let i = 0; for (const z of D.z.values()) if (!z.flug) { z.el.style.animationDelay = i++ * 70 + 'ms'; z.el.classList.add('tf-neu'); setTimeout(() => { z.el.style.animationDelay = ''; z.el.classList.remove('tf-neu'); }, 600 + i * 70); } },
  });
}
