// Der rote Faden: Ein Kundenauftrag geht durch die ganze Firma. Eine Woche mit fünf Tagen, jeder Schritt ein kurzer Klickweg im echten Macro (data/firma.js, V.kapitel).
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, T = V.talk, Z = V.stage, el = V.el, ic = U.ic, btn = U.btn, body = document.body, vor = id => V.people[id].name.split(' ')[0], wait = ms => new Promise(r => setTimeout(r, ms));
  let film = 0, von = 'empfang', unterwegs = false, ab = 0; const N = () => V.auftrag.length;

  const A = V.weg = {
    get an() { return S.weg < V.auftrag.length; }, get schritt() { return V.auftrag[S.weg]; }, get film() { return film > 0; }, get kap() { return V.kapitel[S.kap] || V.kapitel[0]; }, get kapNeu() { return V.kapitel.findIndex(k => !S.kapFertig[k.id]); }, fn: () => V.byId[V.auftrag[S.weg]?.fn] || null,
    // Erste Minute: Clara erklärt, was man sieht, dann kommt der Auftrag herein. „Los geht es“ oder ein Tipp auf den Satz führt gleich weiter.
    async anfang(say) {
      const W = V.w, nr = ++A.lauf, an = () => film && nr === A.lauf; film = 1; body.classList.add('film'); const skip = btn('Los geht es', 'btn alt', () => A.frei()); $('cap').onclick = () => A.frei(); skip.id = 'skip'; $('over').append(skip); A.karte();
      const satz = async t => { if (an()) await wait(say('clara', t) * 1000 + 500); };
      await wait(700); const g = V.firmen.jetzt.gruss || ['Guten Morgen, ich bin Clara vom Empfang.', 'Das ist deine Firma. In jedem Bereich von Macro arbeitet jemand für dich.', 'Gerade bestellt ein Kunde etwas. Geh mit durch die Firma.']; await satz(g[0]); await satz(g[1]); if (!an()) return; V.sfx.pop(); if (W && !W.calm) W.paket('garten', 'post', '#ffb54a', null, false); await satz(g[2]); if (an()) A.frei();
    },
    lauf: 0, frei() { if (!film) return; film = 0; A.lauf++; body.classList.remove('film'); $('skip')?.remove(); $('cap').hidden = true; $('cap').onclick = null; V.voice.hush(); A.karte(); $('aw-los')?.classList.add('puls'); },

    // Karte unten: Wo steht der Auftrag, was kommt jetzt, ein Knopf
    karte() {
      const k = $('auftrag'), a = A.schritt; k.hidden = !S.intro || film > 0; if (!a) { const nr = `${V.firmen.an}.${S.kap}.fertig.${A.danach}`; if (k.dataset.nr === nr && k.childElementCount) return; k.dataset.nr = nr; const n = V.kapitel[A.danach], b = btn('', 'btn', () => { V.sfx.start(); A.weiter(); }), t = el('div', 'aw-t'); b.id = 'aw-los'; b.append(el('span', '', n.tag), ic('pfeil')); b.setAttribute('aria-label', `Weiter mit ${n.tag}: ${n.titel}`); t.append(el('b', '', `${A.kap.tag} ist geschafft`), el('span', '', `Als Nächstes: ${n.titel}`)); k.style.setProperty('--h', '#1f7a35'); k.replaceChildren(U.face('clara'), t, b); return; } if ( k.dataset.nr === `${V.firmen.an}.${S.kap}.${S.weg}` && k.childElementCount) return; k.dataset.nr = `${V.firmen.an}.${S.kap}.${S.weg}`; const h = G.house(a.haus), kopf = el('div', 'aw-k'), pips = el('span', 'aw-p'), tx = el('div', 'aw-t'), los = btn('', 'btn', () => { V.sfx.start(); A.hin(); });
      kopf.append(el('b', '', S.weg ? `Auftrag ${A.kap.kurz}` : A.kap.titel), el('span', '', `Schritt ${S.weg + 1} von ${N()}`)); pips.setAttribute('aria-hidden', 'true'); pips.append(...V.auftrag.map((x, i) => { const p = el('i', i < S.weg ? 'on' : i === S.weg ? 'jetzt' : ''); p.style.setProperty('--h', G.house(x.haus).color); return p; }));
      tx.append(el('b', '', a.titel), el('span', '', `${h.app} · ${vor(h.head)}, ${h.name}`)); los.id = 'aw-los'; los.append(el('span', '', S.weg ? 'Weiter' : 'Los geht es'), ic('pfeil')); los.setAttribute('aria-label', `${S.weg ? 'Weiter' : 'Los geht es'}: ${a.titel}, ${h.app}`); k.style.setProperty('--h', h.color); k.replaceChildren(kopf, pips, U.face(h.head), tx, los);
    },
    // Zur nächsten Station: der Auftrag fliegt als Brief voraus, die Kamera fliegt mit
    hin() {
      A.frei(); const a = A.schritt, W = V.w; if (!a || unterwegs && V.w) return; Z.close(); if (!W || W.calm || von === a.haus || U.view === 'talk' && T.at === a.haus) { von = a.haus; return T.open(a.haus); }
      U.close(); unterwegs = true; const los = von; von = a.haus; W.paket(los, a.haus, G.house(a.haus).color, () => { unterwegs = false; if (!Z.open && !U.view) T.open(a.haus); }, true); V.Sound?.whoosh?.({ d: 1.4 }); setTimeout(() => { unterwegs = false; }, 4000);
    },
    // Wurde gerade die Aufgabe dieses Schritts erledigt? Dann rückt der Auftrag weiter.
    pruefe(f) {
      const a = A.schritt; if (!a || a.fn !== f.id) return false; von = a.haus; A.letzter = a; S.weg++; S.wegZeit += Math.min(900, Math.round((performance.now() - ab) / 1000)); G.log(`Auftrag: ${a.titel}`); G.earn(5); if (!A.an) S.kapFertig[A.kap.id] = Math.max(1, Math.round(S.wegZeit)); G.schritt(); A.karte(); $('quest').hidden = true; A.fest = !A.an; V.leiste.neu(); return true;
    },
    beginnt() { ab = performance.now(); },
    naechster() { const a = A.schritt; if (!a) return { label: 'Auftrag abschließen', go: () => Z.close() }; const h = G.house(a.haus); return { label: `Weiter zu ${h.app}`, go: () => A.hin() }; },
    vergleich(h) { const d = el('div', 'wandel'), z = (k, t, i) => { const r = el('div', k); r.append(el('b', '', k === 'frueher' ? 'Früher' : 'Jetzt'), el('span', '', t)); return r; }; const a = A.letzter?.haus === h.id && V.stage.open ? A.letzter : V.weg.an && V.weg.schritt.haus === h.id ? V.weg.schritt : V.auftrag.find(a => a.haus === h.id) || h; d.append(z('frueher', a.frueher), z('je', a.jetzt)); return d; },

    // Geschafft: was der Auftrag in jeder Abteilung verändert hat
    fertig() {
      A.fest = false; const W = V.w, kap = A.kap; S.kapFertig[kap.id] = Math.max(1, Math.round(S.wegZeit)); G.save(); V.sfx.big(); if (W) { W.overview(); const B = V.game.leben(); for (const p in B.fig) B.fig[p].hop = 3; } G.quest(); const min = Math.max(1, Math.round(S.wegZeit / 60));
      U.open('fertig', '#1f7a35', b => {
        b.append(el('p', 'quote', `${kap.satz}: ${N()} Schritte, ein Programm. Am Bildschirm warst du dafür ${min === 1 ? 'etwa eine Minute' : `etwa ${min} Minuten`}.`)); const l = el('ol', 'reise'); for (const a of V.auftrag) { const h = G.house(a.haus), i = el('li'), t = el('div'); i.style.setProperty('--h', h.color); t.append(el('b', '', h.app), el('span', 'frueher', a.frueher), el('span', 'je', a.jetzt)); i.append(ic(h.id), t); l.append(i); } b.append(l);
        const naechstes = V.kapitel[A.danach]; b.append(btn(`${naechstes.tag}: ${naechstes.titel}`, 'btn', () => { U.close(); A.weiter(); })); b.append(btn('Was davon will ich für meine Firma?', naechstes ? 'btn alt' : 'btn', () => U.katalog('', 'da')), btn('Weiter durch die Firma', 'btn alt', () => { U.close(); U.hud(); })); if (V.duell && !$('b-duell').hidden) b.append(btn('Gegen Kollegen antreten', 'btn alt', () => { U.close(); $('b-duell').click(); }));
      }, { title: 'Auftrag erledigt', sub: kap.sub, leave: () => U.hud() });
    },
    neu(kap = S.kap) { S.kap = Math.max(0, Math.min(V.kapitel.length - 1, kap)); S.weg = 0; S.wegZeit = 0; von = 'empfang'; $('auftrag').dataset.nr = ''; G.schritt(); U.hud(); }, ende() { S.weg = N(); S.kapFertig[A.kap.id] ||= 1; G.schritt(); U.hud(); },
    // Nächster Tag: der erste, der noch offen ist, sonst einfach der folgende. Auftrag und Morgenrunde gehen gemeinsam weiter
    get danach() { const n = A.kapNeu; return n >= 0 ? n : (S.kap + 1) % V.kapitel.length; },
    weiter() { const n = A.danach; A.neu(n); for (let i = 0; i < V.runden.length && V.runde.tag !== n % V.runden.length; i++) V.runde.naechsterTag(); return true; },
  };
}
