// „Die Tafel“: eine Pinnwand mit vier Spalten. Jeder Auftrag ist ein Zettel, die Bienen tragen ihn von Spalte zu Spalte.
// Was wo steht, kommt allein aus V.arbeit. Hier wird nur aufgehängt, geflogen und gezogen.
{
  const S = V.S, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  const SP = { wartet: ['Wartet', 'Wartet', 'Hier ist Platz. Schreib unten einen neuen Zettel.'], arbeit: ['In Arbeit', 'In Arbeit', 'Gerade arbeitet niemand.'], ja: ['Braucht dein Ja', 'Dein Ja', 'Gerade ist nichts zu entscheiden. Kommt eine Frage, hängt sie hier.'], fertig: ['Fertig', 'Fertig', 'Was fertig ist, hängt hier.'] };
  const LUPE = 2, SCHIRME = 4;
  let D = null, ab = null, geschafft = [], sprung = '';
  const raus = new Set(), dran = {}, gespraech = {}; // raus: Zettel, die weitergegeben oder abgenommen wurden · dran: wie oft eine Arbeit schon an der Tafel war
  const btn = (t, c, f) => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, txt = (e, t) => { if (e.textContent !== t) e.textContent = t; }, knopf = (z, t, c, f) => { const b = btn('', c, f); if (z) b.append(ic(z)); b.append(el('span', '', t)); return b; };
  const name = id => A.von(id).name, sagen = (id, t) => { if (!D) return; txt(D.leise, t); V.avatar.redet(id, S.set.voice); V.voice.say([['nova', t]]); };

  /* ---------- Was hängt wo ---------- */
  const merke = l => { if (geschafft.some(g => g.nr === l.nr)) return; geschafft = [{ nr: l.nr, wer: l.wer, r: l.r, t: Date.now(), text: l.satz, ohne: l.ohne, log: l.log.slice(), vonDir: l.vonDir }, ...geschafft.filter(g => g.r !== l.r)].slice(0, 12); };
  const fertige = () => { for (const l of A.alle()) if (l.phase === 'fertig' && !raus.has(l.nr)) merke(l); const g = [...geschafft]; for (const e of [...A.ergebnisse(), ...D.frueher]) if (!g.some(x => x.r === e.r)) g.push({ nr: 'e' + e.r.id, wer: e.wer, r: e.r, t: e.t, bsp: e.bsp, text: e.r.ergebnis, log: e.r.ich.map(t => ({ t })), vonDir: !e.bsp }); return g.sort((a, b) => b.t - a.t); };
  // Der Tag beginnt nicht leer: drei erledigte Beispiele von vorhin aus der Zeitkapsel, als Beispiel beschriftet. Ohne das, was gerade läuft oder als Nächstes drankommt
  const vorhin = () => { const l = [], an = [...[...A.alle(), ...A.schlange()].map(x => x.r), ...V.kollegen.flatMap(k => A.vorschlaege(k.id, 1))]; for (const e of (V.zeit?.alle(x => x.bsp && x.phase === 'fertig' && x.r) || []).reverse()) { const r = A.rezept(e.r); if (l.length < 3 && r && e.satz === r.ergebnis && !an.includes(r) && !l.some(x => x.r === r)) l.push({ wer: e.wer, r, t: e.t, bsp: 1 }); } return l; };
  // Nur so viele fertige Zettel, wie ganz an die Wand passen. Am Handy ist jede Spalte eine eigene Seite zum Rollen
  const stapel = () => seiten() ? 5 : Math.max(2, Math.min(5, (D.hoch - 320) / 102 + 1 | 0));
  const soll = () => {
    const l = []; for (const x of A.schlange()) if (!raus.has(x.nr)) l.push({ ...x, sp: 'wartet' });
    for (const x of A.alle()) if (!raus.has(x.nr) && x.phase !== 'fertig') l.push({ nr: x.nr, sp: x.phase === 'fragt' ? 'ja' : 'arbeit', wer: x.wer, r: x.r, l: x, vonDir: x.vonDir });
    D.fertig = fertige(); D.fertig.slice(0, stapel()).forEach((f, i) => l.push({ ...f, sp: 'fertig', f, i })); return plaetze(l);
  };
  // Was „In Arbeit“ hängt, bleibt an seiner Stelle. Ein neuer Zettel nimmt die erste Lücke, eine neue Frage kommt unter die alte
  const plaetze = l => {
    const war = (x, sp) => D.z.get(x.nr)?.sp === sp, a = l.filter(x => x.sp === 'arbeit'), voll = new Set(); for (const x of a) if (war(x, 'arbeit')) voll.add(x.platz = D.z.get(x.nr).platz);
    for (const x of a) if (x.platz == null) { let p = 0; while (voll.has(p)) p++; voll.add(x.platz = p); } const f = x => war(x, 'ja') ? D.z.get(x.nr).folge : 1 / 0; return [...l.filter(x => x.sp === 'ja').sort((x, y) => f(x) < f(y) ? -1 : 1), ...l.filter(x => x.sp !== 'ja' && x.sp !== 'arbeit'), ...a.sort((x, y) => x.platz - y.platz)];
  };
  // Zwei Zettel warten immer, damit jede Biene nach getaner Arbeit den nächsten holen kann. Aufträge der Person gehen vor
  const nachlegen = () => {
    while (A.schlange().filter(x => !raus.has(x.nr)).length < 2) {
      const k = V.kollegen.filter(k => { const l = A.lauf(k.id); return l && l.phase !== 'fertig' && !l.vonDir && !A.schlange(k.id).length; }).sort((a, b) => (dran[a.id] || 0) - (dran[b.id] || 0))[0]; if (!k) return;
      const r = A.vorschlaege(k.id, 9).filter(r => A.lauf(k.id).r !== r && !geschafft.slice(0, 2).some(g => g.r === r)).sort((a, b) => (dran[a.id] || 0) - (dran[b.id] || 0))[0]; if (!r) return; dran[k.id] = (dran[k.id] || 0) + 1; dran[r.id] = (dran[r.id] || 0) + 1; A.gib(r, k.id, false);
    }
  };

  /* ---------- Ein Zettel ---------- */
  const neuerZettel = x => {
    const z = { nr: x.nr, wer: x.wer, r: x.r, sp: '', el: el('article', 'tf-z') }, e = z.el; e.style.setProperty('--w', ((String(x.nr).split('').reduce((n, c) => n * 7 + c.charCodeAt(0), 3) % 23) - 11) / 10 + 'deg');
    z.auf = btn('', 'tf-auf', () => { V.sfx.start(); V.sfx.tap(); gross(z); }); z.name = el('p', 'tf-wer'); z.titel = el('h3', '', x.r.titel); z.bild = el('div', 'tf-bild'); z.satz = el('p', 'tf-satz'); z.kn = el('div', 'tf-kn'); z.lauf = el('div', 'tf-lauf'); z.bal = el('i'); z.lauf.append(z.bal); z.sitz = el('span', 'tf-sitz'); const pin = el('i', 'tf-nadel'); for (const d of [pin, z.bild]) d.setAttribute('aria-hidden', 'true');
    if (x.r.frag) z.kn.append(btn(x.r.frag.nein, 'btn alt', () => antworten(z, false)), btn(x.r.frag.ja, 'btn tf-ja', () => antworten(z, true)));
    e.append(z.auf, z.name, z.titel, z.bild, z.satz, z.kn, z.lauf, pin, z.sitz); ziehbar(z.auf, e, () => ({ z, r: z.r, wer: z.wer, fest: z.sp === 'fertig' })); return z;
  };
  const fuelle = (z, x) => {
    z.wer = x.wer; z.x = x; if (x.platz != null && x.platz !== z.platz) { z.platz = x.platz; z.el.style.setProperty('--zr', (x.platz >> 1) + 1); z.el.style.setProperty('--zs', x.platz % 2 + 1); } const k = A.von(x.wer), st = A.stand(x.wer), e = z.el; e.style.setProperty('--k', k.farbe); e.dataset.sp = x.sp; e.classList.toggle('tf-halt', x.sp === 'arbeit' && st === 'pause'); e.classList.toggle('tf-ohne', !!x.ohne); e.classList.toggle('tf-alt', x.i > 0); e.classList.toggle('tf-bsp', !!x.bsp); e.classList.toggle('tf-dir', !!x.vonDir); e.classList.toggle('tf-knapp', x.sp === 'ja' && A.fragen().length > 1);
    const t = x.sp === 'wartet' ? '' : x.sp === 'ja' ? x.r.frag.text : x.sp === 'fertig' ? x.text : x.l.du ? 'Du machst das gerade selbst.' : st === 'pause' ? 'Angehalten. Tipp hier, dann geht es weiter.' : x.l.satz;
    txt(z.satz, t); txt(z.name, x.vonDir && x.sp !== 'fertig' ? `${k.name}, für dich` : x.bsp ? `${k.name}, Beispiel` : k.name); if (x.l) z.bal.style.transform = `scaleX(${Math.max(.04, A.prozent(x.l) / 100)})`; const a = `${x.r.titel}. ${SP[x.sp][0]}, ${k.name}. Groß ansehen`; if (z.auf.getAttribute('aria-label') !== a) z.auf.setAttribute('aria-label', a);
  };
  // Höchstens vier lebende Bilder: erst die Frage, dann eigene Aufträge, dann der Rest
  const schirme = l => {
    const f = l.filter(x => x.sp === 'ja'), will = new Set([...(f.length < 2 ? f : []), ...l.filter(x => x.sp === 'arbeit').sort((a, b) => b.vonDir - a.vonDir)].slice(0, SCHIRME).map(x => x.nr));
    for (const z of D.z.values()) { const an = will.has(z.nr), k = z.wer; if (z.schirm && (!an || z.schirm.wer !== k)) { z.schirm.weg(); z.schirm.el.remove(); z.schirm = null; } if (an && !z.schirm) { z.schirm = A.schirm(k, { lupe: LUPE, name: false }); z.schirm.wer = k; z.bild.append(z.schirm.el); } z.bild.hidden = !an; }
  };

  /* ---------- Nachziehen: nur was sich geändert hat ---------- */
  const lage = e => { const q = e.getBoundingClientRect(), w = e.offsetWidth || q.width, h = e.offsetHeight || q.height; return { x: q.x + (q.width - w) / 2, y: q.y + (q.height - h) / 2, w, h }; };
  const abzug = e => { const k = e.cloneNode(true); k.classList.remove('tf-weg', 'tf-land', 'tf-neu'); k.removeAttribute('id'); k.setAttribute('aria-hidden', 'true'); k.inert = true; return k; };
  const nest = id => { const l = A.lauf(id), z = l && D.z.get(l.nr); return z ? z.sitz : D.platz[id].nest; };
  const zeichne = () => {
    if (!D || D.halt) return; const l = soll(), da = new Set(l.map(x => x.nr)), neu = l.filter(x => D.z.get(x.nr)?.sp !== x.sp), fort = [...D.z.values()].filter(z => !da.has(z.nr)), sitzt = V.kollegen.map(k => [k.id, D.b[k.id], nest(k.id)]);
    const um = neu.length || fort.length || sitzt.some(([, b, n]) => b.parentNode !== n), flug = um && D.wach && !ruhig.matches && !document.hidden && !document.body.classList.contains('title'), vor = new Map(), bvor = {}, kopie = new Map(); if (flug) { for (const z of D.z.values()) vor.set(z, lage(z.flug?.k || z.el)); for (const [id, b] of sitzt) bvor[id] = lage(b.flug || b); for (const x of neu) { const z = D.z.get(x.nr); if (z) kopie.set(x.nr, z.flug ? abzug(z.flug.k) : abzug(z.el)); } }
    for (const z of fort) { landen(z); z.schirm?.weg(); z.el.remove(); D.z.delete(z.nr); }
    const ort = { wartet: 0, arbeit: 0, ja: 0, fertig: 0 }; for (const x of l) { let z = D.z.get(x.nr); if (!z) D.z.set(x.nr, z = neuerZettel(x)); if (z.sp !== x.sp) z.folge = ++D.folge; z.sp = x.sp; const li = D.sp[x.sp].liste, i = ort[x.sp]++; if (li.children[i] !== z.el) li.insertBefore(z.el, li.children[i] || null); fuelle(z, x); }
    for (const s in SP) { const sp = D.sp[s], n = s === 'fertig' ? D.fertig.length : ort[s]; txt(sp.n, String(n)); txt(sp.rn, String(n)); if (sp.el.dataset.n !== String(n)) { sp.el.dataset.n = sp.reiter.dataset.n = n; sp.el.setAttribute('aria-label', `${SP[s][0]}, ${n} Zettel`); sp.reiter.setAttribute('aria-label', `${SP[s][0]}, ${n} Zettel`); } sp.leer.hidden = n > 0; } D.alle.hidden = D.fertig.length <= stapel(); txt(D.alle, `Alle ${D.fertig.length} ansehen`); D.sp.arbeit.el.classList.toggle('tf-voll', ort.arbeit > 4); schirme(l);
    // Bienen setzen sich an ihren Zettel oder zurück auf den Rand der Tafel
    const los = {}; for (const [id, b] of sitzt) { const n = nest(id); if (b.parentNode !== n) { los[id] = n; n.append(b); } } A.avatare();
    for (const k of V.kollegen) { const p = D.platz[k.id], st = A.stand(k.id), t = { idle: 'frei', arbeitet: 'arbeitet', fragt: 'fragt dich', fertig: 'fertig', pause: A.lauf(k.id)?.du ? 'schaut dir zu' : 'wartet' }[st]; p.dataset.st = st; txt(p.stand, t); const a = `${k.name}, ${k.macht}, ${t}. ${A.lauf(k.id) ? 'Zettel ansehen' : 'Zettel schreiben'}`; if (p.getAttribute('aria-label') !== a) p.setAttribute('aria-label', a); }
    if (flug) {
      for (const [z, v] of vor) if (!kopie.has(z.nr) && D.z.has(z.nr) && !z.flug) { const n = lage(z.el), dx = v.x - n.x, dy = v.y - n.y; if (Math.abs(dx) + Math.abs(dy) > 3 && Math.abs(dy) < 900) z.el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,.9,.3,1)' }); }
      for (const x of neu) {
        const z = D.z.get(x.nr), eigen = A.lauf(x.wer)?.nr === x.nr, her = D.her; let k = kopie.get(x.nr), v = k && vor.get(z), b = eigen && los[x.wer] ? bvor[x.wer] : null; landen(z);
        if (!k && her && her.r === x.r) { k = her.el; v = her.lage; D.her = null; } if (!k && x.sp === 'arbeit') { k = abzug(z.el); const p = lage(D.platz[x.wer]), w = z.el.offsetWidth; v = { w, h: z.el.offsetHeight, x: p.x + p.w / 2 - w / 2, y: p.y + p.h * .6, klein: .3 }; b = null; }
        if (los[x.wer] && eigen) delete los[x.wer]; if (k && !sichtbar(v, lage(z.el))) k = null, z.el.classList.remove('tf-neu'); else if (k) fliege(z, k, v, eigen, b); else { z.el.classList.remove('tf-neu'); void z.el.offsetWidth; z.el.classList.add('tf-neu'); }
      }
      for (const id in los) allein(D.b[id], bvor[id]);
    }
    if (D.gross) D.gross.neu(); vorn(l);
  };

  /* ---------- Fliegen: Kopie des Zettels auf einer Bahn mit Bogen, das Original wartet unsichtbar am Ziel ---------- */
  const warte = ms => new Promise(r => setTimeout(r, ms)), weich = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  const bahn = (e, a, z, o = {}) => {
    const h = D.host.getBoundingClientRect(), dx = z.x - a.x, dy = z.y - a.y, weit = Math.hypot(dx, dy), oben = Math.min(a.y, z.y), hoch = Math.max(2 * (h.y + 48) - oben, oben - Math.min(170, 30 + weit * .3)), mx = (a.x + z.x) / 2, f = [], n = 18, s0 = a.klein || 1, s1 = o.klein || 1;
    for (let i = 0; i <= n; i++) { const t = weich(i / n), u = 1 - t, x = u * u * a.x + 2 * u * t * mx + t * t * z.x - h.x, y = u * u * a.y + 2 * u * t * hoch + t * t * z.y - h.y, w = o.schwung ? Math.max(-7, Math.min(7, dx / 60)) * Math.sin(Math.PI * t) + Math.sin(t * 9.4) * 2.4 * u : 0; f.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${w.toFixed(2)}deg) scale(${((s0 + (s1 - s0) * Math.min(1, t * 1.6)) * (o.schwung ? 1 - .2 * Math.sin(Math.PI * t) : 1)).toFixed(3)})` }); }
    return e.animate(f, { duration: Math.max(560, Math.min(1500, 420 + weit * 1.15)), easing: 'linear', fill: 'both' });
  };
  const landen = z => { const f = z.flug; if (!f) return; z.flug = null; f.k.remove(); f.bk?.remove(); z.el.classList.remove('tf-weg'); };
  const fliege = async (z, k, v, eigen, b) => {
    const f = z.flug = { k }, h = D.host.getBoundingClientRect(), noch = () => D && z.flug === f; k.classList.add('tf-fliegt'); Object.assign(k.style, { width: v.w + 'px', height: v.h + 'px', transform: `translate(${v.x - h.x}px,${v.y - h.y}px) scale(${v.klein || 1})` }); D.luft.append(k); z.el.classList.add('tf-weg');
    let sitz = k.querySelector('.tf-sitz'); if (!sitz) k.append(sitz = el('span', 'tf-sitz'));
    if (eigen && b) { sitz.replaceChildren(); const bk = f.bk = abzug(D.b[z.wer]); bk.classList.add('tf-solo'); D.luft.append(bk); const q = lage(k); await bahn(bk, b, { x: q.x + q.w / 2 - b.w / 2, y: q.y - b.h * .72 }).finished; if (!noch()) return; bk.classList.remove('tf-solo'); bk.getAnimations().forEach(a => a.cancel()); bk.style.transform = ''; sitz.append(bk); f.bk = null; }
    else if (eigen) { if (!sitz.firstChild) sitz.append(abzug(D.b[z.wer])); else sitz.classList.add('tf-greift'); } else sitz.replaceChildren();
    if (eigen) sitz.classList.add('tf-traegt'); await warte(eigen ? 160 : 30); while (noch() && performance.now() < D.rollt) await warte(60); if (!noch()) return;
    const n = lage(z.el), a = bahn(k, { ...v, ...pos(k, v) }, { x: n.x + (n.w - v.w) / 2, y: n.y }, { schwung: true }); await a.finished; if (!noch()) return; landen(z); z.el.classList.remove('tf-land'); void z.el.offsetWidth; z.el.classList.add('tf-land');
  };
  // Am Handy fliegt nur, was von der offenen Seite kommt oder dort landet. So zieht kein fremder Zettel über eine Frage
  const sichtbar = (...l) => { const h = D.host.getBoundingClientRect(); return !seiten() || l.some(v => { const m = v.x + v.w / 2; return m > h.left && m < h.right; }); };
  const pos = (k, v) => v.klein ? {} : (({ x, y }) => ({ x, y }))(lage(k));
  // Eine Biene ohne Zettel: zurück auf ihren Platz oder an einen Zettel, der schon hängt
  const allein = async (b, v) => { if (b.flug) b.flug.remove(); const k = b.flug = abzug(b); k.classList.add('tf-solo'); D.luft.append(k); b.classList.add('tf-weg'); const n = lage(b); await bahn(k, v, n).finished; if (b.flug !== k) return; k.remove(); b.flug = null; b.classList.remove('tf-weg'); };

  /* ---------- Handy: eine Spalte je Seite. Eine Frage kommt nach vorn, aber nur wenn gerade niemand etwas anfasst ---------- */
  const seiten = () => D.wand.scrollWidth > D.wand.clientWidth + 8;
  const zeig = sp => { if (!seiten()) return; const e = D.sp[sp].el, x = e.offsetLeft - (D.wand.clientWidth - e.offsetWidth) / 2, z = Math.max(0, Math.min(D.wand.scrollWidth - D.wand.clientWidth, x)); if (Math.abs(z - D.wand.scrollLeft) < 4) return; D.rollt = performance.now() + (ruhig.matches ? 0 : 480); D.wand.scrollTo({ left: z, behavior: ruhig.matches ? 'auto' : 'smooth' }); };
  const wo = () => { if (!D) return; const m = D.wand.scrollLeft + D.wand.clientWidth / 2, l = Object.keys(SP), s = l.reduce((a, b) => Math.abs(mitte(b) - m) < Math.abs(mitte(a) - m) ? b : a); if (s !== D.hier) { D.hier = s; for (const x of l) D.sp[x].reiter.setAttribute('aria-current', x === s); } }, mitte = s => D.sp[s].el.offsetLeft + D.sp[s].el.offsetWidth / 2;
  const vorn = l => { const f = l.find(x => x.sp === 'ja' && !D.gezeigt.has(x.nr)); if (!f) return; if (!seiten() || D.hier === 'ja') return void D.gezeigt.add(f.nr); if (D.wach && !D.gross && !D.zieh && performance.now() - D.griff > 3500 && performance.now() > D.rollt) { D.gezeigt.add(f.nr); zeig('ja'); } };

  /* ---------- Entscheiden, geben, weitergeben ---------- */
  const antworten = (z, ja) => { V.sfx.start(); ja ? V.sfx.ok() : V.sfx.tap(); const b = A.fragen().length > 1 ? '' : ja ? 'arbeit' : 'fertig'; A.antworte(z.wer, ja); D?.sp[A.fragen().length ? 'ja' : ja ? 'arbeit' : 'fertig'].el.querySelector('.tf-auf')?.focus({ preventScroll: true }); if (b && !D.gross) setTimeout(() => D && zeig(b), 60); };
  // Den frisch aufgehängten Zettel ins Bild holen: richtige Spalte, richtige Höhe
  const hin = (r, wer) => {
    const l = A.lauf(wer), z = D.z.get(l?.r === r && l.phase !== 'fertig' ? l.nr : A.schlange(wer).filter(x => x.r === r).pop()?.nr); if (!z) return; zeig(z.sp); const li = z.el.parentNode; if (li.scrollHeight < li.clientHeight + 6) return;
    li.scrollBy({ top: z.el.getBoundingClientRect().top - li.getBoundingClientRect().top - 34, behavior: ruhig.matches ? 'auto' : 'smooth' }); D.rollt = Math.max(D.rollt, performance.now() + (ruhig.matches ? 0 : 480));
  };
  // Vom Vorschlag, vom leeren Zettel oder vom Ziehen. her: { el, lage } ist der Zettel, der gleich losfliegt
  const gib = (r, wer, her) => { V.sfx.start(); V.sfx.ok(); D.her = her && { ...her, r }; const g = A.gib(r, wer); D.her = null; if (g) { hin(r, g.wer); txt(D.leise, g.sofort ? `${name(g.wer)} fängt an.` : `${name(g.wer)} macht das gleich danach.`); } vorschlaege(); return g; };
  const abnehmen = z => { const l = A.lauf(z.wer); raus.add(z.nr); if (l?.nr === z.nr && l.phase !== 'fertig') { A.stopp(z.wer); l.t = 0; } zeichne(); };
  const weiter = (z, wer, her) => { const v = her || { el: abzug(z.el), lage: lage(z.el) }; D.halt = true; abnehmen(z); D.halt = false; return gib(z.r, wer, v); };

  /* ---------- Ziehen mit Maus oder Finger. Mit dem Finger erst nach kurzem Halten, damit Wischen Wischen bleibt ---------- */
  const ziehbar = (griff, e, was) => {
    let an = null; griff.addEventListener('touchmove', m => { if (an) m.preventDefault(); }, { passive: false }); griff.addEventListener('contextmenu', m => { if (an || D?.finger) m.preventDefault(); }); griff.addEventListener('dragstart', m => m.preventDefault());
    griff.addEventListener('pointerdown', p => {
      if (p.button || !D || D.zieh || was().fest) return; const c = new AbortController(), o = { signal: c.signal }, maus = p.pointerType === 'mouse', x0 = p.clientX, y0 = p.clientY; let ziel = null, x = x0, y = y0, v = null; D.finger = !maus;
      const los = () => { const w = was(); v = lage(e); an = D.zieh = { ...w, k: abzug(e) }; an.k.classList.add('tf-zug'); an.k.querySelector('.tf-sitz')?.replaceChildren(); an.k.append(an.hin = el('span', 'tf-hin')); Object.assign(an.k.style, { width: v.w + 'px', height: v.h + 'px' }); D.luft.append(an.k); e.classList.add('tf-hebt'); D.host.firstChild.classList.add('tf-zieht'); if (!maus) navigator.vibrate?.(12); V.sfx.tap(); lauf(); };
      const lauf = () => { const h = D.host.getBoundingClientRect(); an.k.style.transform = `translate(${v.x + x - x0 - h.x}px,${v.y + y - y0 - h.y}px) rotate(2deg) scale(1.04)`; const t = treffer(x, y, an); if (t?.e !== ziel?.e) { ziel?.e.classList.remove('tf-da'); ziel = t; ziel?.e.classList.add('tf-da'); if (t) V.sfx.tap(); } txt(an.hin, t ? t.wer ? `Das macht ${name(t.wer)}` : 'Hier aufhängen' : ''); an.hin.hidden = !t; };
      const schluss = gut => { clearTimeout(uhr); c.abort(); D.finger = false; if (!an) return; const a = an, z = lage(a.k); an = D.zieh = null; ziel?.e.classList.remove('tf-da'); e.classList.remove('tf-hebt'); D.host.firstChild.classList.remove('tf-zieht'); a.hin.remove(); a.k.classList.remove('tf-zug'); const stumm = m => { m.stopImmediatePropagation(); m.preventDefault(); }; griff.addEventListener('click', stumm, { capture: true, once: true }); setTimeout(() => griff.removeEventListener('click', stumm, { capture: true }), 60);
        const q = { x: z.x, y: z.y, w: v.w, h: v.h }; if (gut && ziel) { a.k.remove(); const her = { el: a.k, lage: q }; a.z ? weiter(a.z, ziel.wer, her) : gib(a.r, ziel.wer, her); } else { const h = D.host.getBoundingClientRect(); a.k.animate([{ transform: a.k.style.transform }, { transform: `translate(${lage(e).x - h.x}px,${lage(e).y - h.y}px)` }], { duration: ruhig.matches ? 1 : 260, easing: 'ease-out' }).finished.finally(() => a.k.remove()); } };
      const uhr = maus ? 0 : setTimeout(los, 300); addEventListener('pointermove', m => { if (m.pointerId !== p.pointerId) return; x = m.clientX; y = m.clientY; const d = Math.hypot(x - x0, y - y0); if (an) lauf(); else if (!maus) { if (d > 9) schluss(); } else if (d > 6) los(); }, o); addEventListener('pointerup', m => { if (m.pointerId === p.pointerId) schluss(true); }, o); addEventListener('pointercancel', () => schluss(), o); addEventListener('keydown', m => { if (m.key === 'Escape' && an) { m.stopPropagation(); schluss(); } }, { ...o, capture: true }); addEventListener('blur', () => schluss(), o);
    });
  };
  // Ziele: eine Biene am Rand oder an ihrem Zettel. Für neue Zettel zählt auch die Wand
  const treffer = (x, y, a) => {
    const in_ = (e, m) => { const q = e.getBoundingClientRect(); return q.width && x > q.left - m && x < q.right + m && y > q.top - m && y < q.bottom + m; };
    for (const k of V.kollegen) if (!a.z || k.id !== a.wer) { const p = D.platz[k.id], b = D.b[k.id]; if (in_(p, 4)) return { e: p, wer: k.id }; if (in_(b, 12)) return { e: b, wer: k.id }; }
    return !a.z && in_(D.wand, 0) ? { e: D.sp.wartet.el, wer: a.r.wer } : null;
  };

  /* ---------- Vorschläge: halbfertige Zettel neben dem Stapel ---------- */
  const vorschlaege = () => {
    if (!D) return; const l = A.vorschlaege(null, 9).filter(r => ![...D.z.values()].some(z => z.r === r)), wahl = [], da = new Set(); for (const r of l) if (wahl.length < 3 && !da.has(r.wer)) { wahl.push(r); da.add(r.wer); } for (const r of l) if (wahl.length < 3 && !wahl.includes(r)) wahl.push(r); const s = wahl.map(r => r.id).join(); if (s === D.vs) return; D.vs = s;
    D.vor.replaceChildren(...wahl.map(r => { const b = btn('', 'tf-z tf-halb', () => gib(r, r.wer, { el: abzug(b), lage: lage(b) })), n = el('span', 'tf-wer', name(r.wer)); b.style.setProperty('--k', A.von(r.wer).farbe); n.append(el('small', '', `, ${A.von(r.wer).macht}`)); b.append(n, el('span', 'tf-bitte', r.bitte)); b.setAttribute('aria-label', `An die Tafel hängen: ${r.bitte} ${name(r.wer)} macht das`); ziehbar(b, b, () => ({ r, wer: r.wer })); return b; }));
  };

  /* ---------- Blatt über der Tafel: großer Zettel oder leerer Zettel ---------- */
  const auf = (klasse, titel) => {
    zu(); const w = el('div', 'tf-ueber'), b = el('section', 'tf-blatt ' + klasse), x = btn('', 'tf-x', () => { V.sfx.tap(); zu(); }), h = el('h2', '', titel), vorher = document.activeElement; h.id = 'tf-h'; x.append(ic('close')); x.setAttribute('aria-label', 'Schließen'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-labelledby', 'tf-h'); b.tabIndex = -1;
    w.append(b); w.onpointerdown = e => { if (e.target === w) zu(); }; w.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); return zu(); } if (e.key !== 'Tab') return; const l = [...b.querySelectorAll('button,input,textarea')].filter(x => x.offsetParent && !x.disabled), i = l.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === l.length - 1) { e.preventDefault(); l.at(e.shiftKey ? -1 : 0).focus(); } }; for (const c of D.host.firstChild.children) c.inert = true; D.host.firstChild.append(w); const g = D.gross = { w, b, h, x, neu() { }, weg() { }, vorher }; return g;
  };
  const zu = () => { const g = D?.gross; if (!g) return; D.gross = null; g.weg(); V.voice.drop?.(); g.w.remove(); for (const c of D.host.firstChild.children) c.inert = false; D.griff = performance.now(); (g.vorher?.isConnected ? g.vorher : D.stapel).focus({ preventScroll: true }); };
  const hoeren = (mic, feld, los) => { const X = V.voice; V.sfx.start(); if (X.state === 'listen') return X.sent(); if (!X.canHear) return feld.focus(); mic.classList.add('listen'); X.hear(t => { feld.value = t || ''; }, (t, err) => { mic.classList.remove('listen'); if (!D || !feld.isConnected) return; if (t) los(t); else if (err && err !== 'dismissed') U.toast('Das Mikrofon ist hier nicht freigegeben. Tippen geht immer.'); }); };
  const mikro = (feld, los) => { const m = btn('', 'mic tf-mic', () => hoeren(m, feld, los)); m.append(ic('mic')); m.dataset.rede = ''; m.setAttribute('aria-label', 'Sprechen'); return m; }; // data-rede: im offenen Blatt ist das die Taste zum Reden, die schwebende bleibt weg

  // Leerer Zettel: draufschreiben oder sprechen, anheften, eine Biene holt ihn
  const schreiben = (wer = 'nova') => {
    V.sfx.start(); V.sfx.tap(); const g = auf('tf-neuer', wer === 'nova' ? 'Was soll erledigt werden?' : `Was soll ${name(wer)} erledigen?`), f = el('form', 'tf-form'), feld = el('textarea'), sagt = el('p', 'tf-sagt'), tipps = el('div', 'tf-tipps'), leiste = el('div', 'tf-reihe'), los = el('button', 'btn tf-heft'); los.type = 'submit'; feld.id = 'tf-feld'; feld.rows = 3; feld.maxLength = 300; feld.placeholder = `Zum Beispiel: ${A.vorschlaege(wer === 'nova' ? null : wer, 1)[0]?.bitte || 'Räum meinen Posteingang auf'}`; feld.setAttribute('aria-labelledby', 'tf-h'); feld.enterKeyHint = 'done'; sagt.setAttribute('aria-live', 'polite'); sagt.hidden = tipps.hidden = true; los.append(ic('pfeil'), el('span', '', 'Anheften'));
    const flieger = t => { const k = el('article', 'tf-z tf-leer'), q = lage(g.b), w = Math.min(250, q.w); k.append(el('p', 'tf-bitte', t), el('i', 'tf-nadel')); return { el: k, lage: { x: q.x + (q.w - w) / 2, y: q.y + 40, w, h: 120 } }; };
    const vorschlag = l => { tipps.hidden = !l?.length; tipps.replaceChildren(...(l || []).map(r => btn(r.bitte, 'chip', () => { const h = flieger(r.bitte); zu(); gib(r, undefined, h); }))); };
    const senden = async t => {
      t = t.trim(); if (!t) return feld.focus(); const h = flieger(t), r0 = A.verstehe(t)[0]; D.her = r0 && { ...h, r: r0 }; los.disabled = true; sagt.hidden = false; txt(sagt, 'Einen Moment, ich lese.'); const r = await A.sag(wer, t, x => txt(sagt, x)); if (!D) return; D.her = null; los.disabled = false;
      if (r.auftrag) { V.sfx.ok(); if (D.gross === g) zu(); hin(r.auftrag, r.wer); vorschlaege(); return sagen(r.wer, r.text); } txt(sagt, r.text); vorschlag(r.vorschlaege); sagen(wer, r.text);
    };
    f.onsubmit = e => { e.preventDefault(); senden(feld.value); }; feld.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); senden(feld.value); } }; leiste.append(mikro(feld, senden), los); f.append(feld, sagt, tipps, leiste); const p = el('i', 'tf-nadel'); g.b.append(p, g.x, g.h, f); feld.focus({ preventScroll: true });
  };

  // Großer Zettel: zuschauen, sprechen, entscheiden
  const gross = z => {
    const g = auf('tf-gross', z.r.titel), k0 = z.wer, kopf = el('header', 'tf-gk'), wer = el('p'), kt = el('div'), links = el('div', 'tf-links'), rechts = el('div', 'tf-rechts'), rahmen = el('div', 'tf-rahmen'), frage = el('div', 'tf-frage'), ft = el('p'), fk = el('div', 'tf-kn'), satz = el('p', 'tf-gs'), punkte = el('div', 'tf-punkte'), taten = el('div', 'tf-taten'), log = el('ol', 'tf-log'), reden = el('div', 'tf-reden'), f = el('form', 'tf-f'), feld = el('input'), an = el('div', 'tf-an'); let sch = null, art = '', bk = '';
    g.b.style.setProperty('--k', A.von(z.wer).farbe); satz.setAttribute('aria-live', 'polite'); reden.setAttribute('aria-live', 'polite'); frage.setAttribute('role', 'alert'); punkte.setAttribute('role', 'img'); kt.append(g.h, wer); kopf.append(V.avatar.bau(z.wer, { vor: 'biene' }), kt, g.x); if (z.r.frag) fk.append(btn(z.r.frag.nein, 'btn alt', () => antworten(z, false)), btn(z.r.frag.ja, 'btn tf-ja', () => antworten(z, true))); frage.append(ft, fk);
    const halt = knopf('', 'Anhalten', 'tf-b', () => { V.sfx.tap(); A.pause(z.wer); }), selbst = knopf('pfeil', 'Selbst machen', 'tf-b', () => { const w = z.wer; zu(); A.uebernimm(w); }), geben = knopf('team', 'Weitergeben', 'tf-b', () => { V.sfx.tap(); an.hidden = !an.hidden; geben.setAttribute('aria-expanded', !an.hidden); an.querySelector('button')?.focus(); }), macro = knopf('pfeil', 'In Macro ansehen', 'tf-b', () => { zu(); V.stage.frei(V.byId[z.r.fn].house); }), nochmal = knopf('plus', 'Noch einmal', 'tf-b', () => { zu(); gib(z.r, z.wer); }), weg = knopf('close', 'Doch nicht', 'tf-b', () => { V.sfx.tap(); zu(); abnehmen(z); });
    an.hidden = true; an.append(el('p', '', 'Wer soll das machen?'), ...V.kollegen.filter(k => k.id !== k0).map(k => { const b = btn('', 'tf-wahl', () => { zu(); weiter(z, k.id); }); b.append(V.avatar.bau(k.id, { vor: 'biene', stand: 'idle' }), el('span', '', k.name)); b.setAttribute('aria-label', `An ${k.name} geben, ${k.macht}`); return b; }));
    const plaudern = () => { const l = gespraech[k0] || []; reden.hidden = !l.length; reden.replaceChildren(...l.slice(-3).map(m => el('p', m.ich ? 'tf-ich' : 'tf-ki', m.text))); reden.scrollTop = 1e4; }, senden = async t => { t = t.trim(); if (!t) return feld.focus(); const l = gespraech[k0] ||= [], m = { text: '…' }; l.push({ ich: 1, text: t }, m); const neu = () => { if (D?.gross !== g) return; plaudern(); g.b.scrollTop = 1e5; }; feld.value = ''; neu(); const r = await A.sag(k0, t, x => { m.text = x; neu(); }); m.text = r.text; neu(); sagen(k0, r.text); if (r.auftrag) V.sfx.ok(); };
    feld.id = 'tf-sag'; feld.autocomplete = 'off'; feld.maxLength = 300; feld.enterKeyHint = 'send'; feld.placeholder = `Sag ${name(k0)} etwas dazu`; feld.setAttribute('aria-label', feld.placeholder); const los = el('button', 'tf-los'); los.type = 'submit'; los.append(ic('pfeil')); los.setAttribute('aria-label', 'Sagen'); f.append(mikro(feld, senden), feld, los); f.onsubmit = e => { e.preventDefault(); V.sfx.start(); senden(feld.value); };
    links.append(rahmen, frage, satz, punkte, taten, an); const geschah = el('h3', '', 'Was bisher geschah'); const unten = el('div', 'tf-unten'); unten.append(f); rechts.append(geschah, log, reden, unten); g.b.append(el('i', 'tf-nadel'), kopf, links, rechts);
    g.neu = () => {
      const x = z.x, l = A.lauf(z.wer), lauf = l?.nr === z.nr && l.phase !== 'fertig' ? l : null, st = lauf ? A.stand(z.wer) : '', neu = x.sp === 'fertig' ? 'fertig' : lauf ? 'lauf' : 'wartet'; txt(wer, `${name(z.wer)}, ${A.von(z.wer).macht}${x.bsp ? ', Beispiel von vorhin' : ''}`); frage.hidden = st !== 'fragt'; if (!frage.hidden) txt(ft, z.r.frag.text); satz.hidden = !frage.hidden; txt(satz, neu === 'fertig' ? x.text : neu === 'wartet' ? `${name(z.wer)} beginnt damit, sobald ${l && l.phase !== 'fertig' ? `„${l.r.titel}“ erledigt ist` : 'Zeit ist'}.` : lauf.du ? 'Du machst das gerade selbst.' : st === 'pause' ? 'Angehalten. Ich mache weiter, sobald du es sagst.' : lauf.satz);
      if (neu !== art) { art = neu; g.b.dataset.art = neu; sch?.weg(); sch = null; if (neu === 'lauf') { sch = A.schirm(z.wer, innerWidth < 700 ? { lupe: 1.8, name: false } : {}); rahmen.replaceChildren(sch.el); } else { const i = el('img'), b = A.bild({ r: z.r, schritt: neu === 'fertig' ? 99 : 0, phase: 'fertig' }).img; i.alt = ''; rahmen.replaceChildren(i); V.bild(b).then(u => { if (u) i.src = u; }); } taten.replaceChildren(...(neu === 'lauf' ? [halt, selbst, geben] : neu === 'wartet' ? [geben, weg] : [macro, nochmal])); if (neu === 'fertig') an.hidden = true; }
      if (lauf && bk !== String(lauf.pause)) { bk = String(lauf.pause); halt.replaceChildren(lauf.pause ? ic('pfeil') : el('i', 'tf-pau'), el('span', '', lauf.pause ? 'Weiter' : 'Anhalten')); } punkte.hidden = !lauf; halt.hidden = st === 'fragt'; if (lauf) { punkte.setAttribute('aria-label', `Schritt ${Math.min(lauf.von, lauf.schritt + 1)} von ${lauf.von}`); if (punkte.dataset.s !== `${lauf.schritt}/${lauf.von}`) { punkte.dataset.s = `${lauf.schritt}/${lauf.von}`; punkte.replaceChildren(...Array.from({ length: lauf.von }, (_, i) => el('i', i < lauf.schritt ? 'da' : i === lauf.schritt ? 'jetzt' : ''))); } }
      const zeilen = lauf ? lauf.log : x.log || [], s = zeilen.map(e => e.t).join('|'); geschah.hidden = log.hidden = !s; if (log.dataset.s !== s) { log.dataset.s = s; log.replaceChildren(...zeilen.map(e => el('li', '', e.t))); log.scrollTop = 1e4; }
    };
    g.weg = () => { sch?.weg(); }; g.neu(); plaudern(); g.b.focus({ preventScroll: true });
  };

  // Alles, was fertig ist, zum Nachlesen
  const alleFertigen = () => { V.sfx.tap(); const g = auf('tf-liste-g', 'Was fertig ist'), l = el('div', 'tf-fertige'); l.append(...D.fertig.map(x => { const b = btn('', 'tf-fz', () => { let z = D.z.get(x.nr); if (!z) { z = neuerZettel(x); z.sp = 'fertig'; fuelle(z, { ...x, sp: 'fertig', i: 9 }); } gross(z); }); b.style.setProperty('--k', A.von(x.wer).farbe); b.append(el('i', 'tf-nadel'), el('b', '', x.r.titel), el('span', '', x.text), el('small', '', name(x.wer) + (x.bsp ? ', Beispiel' : ''))); return b; })); g.b.append(g.x, g.h, l); g.b.focus({ preventScroll: true }); };

  V.sicht.reg({
    id: 'tafel', gruppe: 'ki', name: 'Die Tafel', satz: 'Jeder Auftrag ist ein Zettel. Fleißige Bienen tragen ihn bis „Fertig“.', bild: 'img/sicht/tafel.webp', welt: false,
    start(h) {
      const w = el('div', 'tf'), stange = el('nav', 'tf-stange'), reiter = el('nav', 'tf-reiter'), wand = el('div', 'tf-wand'), brett = el('div', 'tf-brett'); stange.setAttribute('aria-label', 'KI-Kollegen'); reiter.setAttribute('aria-label', 'Spalten der Tafel'); D = { host: h, z: new Map(), b: {}, platz: {}, sp: {}, wand, fertig: [], frueher: [], gezeigt: new Set(), rollt: 0, folge: 0, griff: -1e4, hier: '', her: null, vs: null };
      for (const k of V.kollegen) { const p = btn('', 'tf-platz', () => { const l = A.lauf(k.id), z = l && D.z.get(l.nr); z ? (V.sfx.start(), V.sfx.tap(), gross(z)) : schreiben(k.id); }), t = el('span', 'tf-schild'); p.style.setProperty('--k', k.farbe); p.nest = el('span', 'tf-nest'); p.stand = el('small'); t.append(el('b', '', k.name), p.stand); p.append(p.nest, t); const b = D.b[k.id] = el('span', 'tf-b'); b.append(V.avatar.bau(k.id, { vor: 'biene' })); p.nest.append(b); D.platz[k.id] = p; stange.append(p); }
      for (const s in SP) { const e = el('section', 'tf-sp'), hd = el('h2'), li = el('div', 'tf-liste'), n = el('em'), rn = el('em'), r = btn('', '', () => { V.sfx.tap(); zeig(s); }), leer = el('p', 'tf-nix', SP[s][2]); e.dataset.sp = r.dataset.sp = s; hd.append(el('span', '', SP[s][0]), n); r.append(el('span', '', SP[s][1]), rn); e.append(hd, leer, li); wand.append(e); reiter.append(r); D.sp[s] = { el: e, liste: li, n, rn, reiter: r, leer }; }
      D.alle = btn('', 'tf-alle', alleFertigen); D.sp.fertig.el.append(D.alle); D.stapel = btn('', 'tf-stapel', () => schreiben()); const st = el('span', 'tf-leer'); st.append(el('b', '', 'Neuer Zettel'), el('small', '', 'Tippen oder sagen')); D.stapel.append(el('i'), el('i'), st); D.vor = el('div', 'tf-vor'); D.vor.setAttribute('role', 'group'); D.vor.setAttribute('aria-label', 'Vorschläge zum Aufhängen'); brett.append(D.stapel, ...(V.rede ? [V.rede.knopf({ text: 'Reden' })] : []), D.vor);
      D.luft = el('div', 'tf-luft'); D.luft.setAttribute('aria-hidden', 'true'); D.leise = el('p', 'sr'); D.leise.setAttribute('aria-live', 'polite'); const tafel = el('div', 'tf-tafel'); tafel.append(reiter, wand, brett); w.append(stange, tafel, D.luft, D.leise); h.append(w);
      for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) w.addEventListener(e, () => { if (D) D.griff = performance.now(); }, { passive: true }); wand.addEventListener('scroll', wo, { passive: true });
      // Wird die Fläche breiter oder schmaler (Handy gedreht, Blatt offen), bleibt dieselbe Spalte vorn
      let breit = 0; D.mass = new ResizeObserver(() => { if (!D) return; const b = wand.clientWidth; if (breit && b !== breit && seiten()) { wand.scrollLeft = mitte(D.hier) - b / 2; wo(); } breit = b; const h = D.hoch; D.hoch = wand.clientHeight; if (D.wach && Math.abs(h - D.hoch) > 40) zeichne(); }); D.mass.observe(wand); D.hoch = wand.clientHeight;
      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); } for (const l of A.alle()) dran[l.r.id] ??= 1; nachlegen(); D.frueher = vorhin(); zeichne(); vorschlaege(); wo(); D.wach = true; zeig(A.fragen().length ? 'ja' : 'arbeit'); D.rollt = 0;
      ab = A.auf((was, l) => {
        if (!D || was === 'tipp') return; if (was === 'neu') { dran[l.r.id] = (dran[l.r.id] || 0) + 1; if (raus.has(l.nr)) { A.stopp(l.wer); l.t = 0; return; } } if (was === 'fertig' && l && A.schlange(l.wer).some(x => !raus.has(x.nr))) l.t = Math.min(l.t, 3.5); // Das Ergebnis hängt sicher an der Tafel, die Biene darf gleich weiter
        if (was === 'frage') { V.sfx.pop(); txt(D.leise, `${name(l.wer)} fragt: ${l.r.frag.text}`); } zeichne(); if (was === 'neu' || was === 'fertig') { clearTimeout(sprung); sprung = setTimeout(() => { if (D && !D.zieh) { nachlegen(); vorschlaege(); } }, 900); }
      });
    },
    stopp() { ab?.(); ab = null; clearTimeout(sprung); if (!D) return; D.mass.disconnect(); if (D.gross) { D.gross.weg(); D.gross = null; } for (const z of D.z.values()) z.schirm?.weg(); D = null; V.voice.drop?.(); V.voice.hush(); },
    anfang(neu) { if (neu) V.voice.say([['nova', 'Das ist deine Tafel. Jeder Zettel ist ein Auftrag. Häng einen auf, und eine Biene holt ihn ab.']]); if (!D) return; if (seiten()) zeig(A.fragen().length ? 'ja' : 'arbeit'); let i = 0; for (const z of D.z.values()) if (!z.flug) { z.el.style.animationDelay = i++ * 70 + 'ms'; z.el.classList.add('tf-neu'); setTimeout(() => { z.el.style.animationDelay = ''; z.el.classList.remove('tf-neu'); }, 600 + i * 70); } },
  });
}
