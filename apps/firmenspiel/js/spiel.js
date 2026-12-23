// Spielfreude: Punkte mit Grund, drei Tagesziele, Serie, Stufen, Abzeichen, eine gemeinsame Wabe und kurze Feiern. Inhalte in data/spiel.js.
// Nichts davon ist Pflicht, nichts sperrt etwas, niemand wird verglichen. Mit einem Schalter ist alles aus (S.set.spiel === false), dann wird auch nichts gezählt.
// Gezählt wird nur, was wirklich geschehen ist: Alles hängt an Ereignissen, die es schon gibt (V.G.on, V.arbeit.auf, V.zeit.auf). Deshalb machen alle Ansichten mit, ohne etwas dafür zu tun.
{
  const S = V.S, G = V.G, A = V.arbeit, U = V.ui, el = V.el, DAT = V.spieldaten, on = new Set(), $ = id => document.getElementById(id), body = document.body;
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)'), KEY = () => V.firmen.schluessel('kira-spiel'), WAHL = 'kira-spiel-schalter', TAG = 864e5, einmal = f => { let da = false; return () => { if (da) return; da = true; queueMicrotask(() => { da = false; f(); }); }; };
  const btn = (t, c, f) => U.btn(t, c, () => { V.sfx.start(); f(); }), sagt = t => t.replace(/\u00ad/g, ''), vor = id => A.von(id)?.name || '', gemerkt = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, merk = (k, x) => { try { localStorage.setItem(k, x); } catch (e) { /* ohne Speicher gilt es bis zum Schließen */ } };

  // ---------- Kalender: echte Arbeitstage ----------
  const heute = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / TAG); }, wochentag = t => (t + 4) % 7; // 0 = Sonntag
  const ostern = j => { const a = j % 19, b = j / 100 | 0, c = j % 100, d = b >> 2, e = b % 4, g = (8 * b + 13) / 25 | 0, h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114; return Date.UTC(j, (n / 31 | 0) - 1, n % 31 + 1) / TAG; };
  // Frei ist, was in den meisten Betrieben frei ist: Wochenende, große Feiertage, Heiligabend und Silvester
  const frei = t => { const w = wochentag(t); if (!w || w === 6) return true; const d = new Date(t * TAG), md = `${d.getUTCMonth() + 1}.${d.getUTCDate()}`, o = ostern(d.getUTCFullYear()); return ['1.1', '1.6', '5.1', '12.24', '12.25', '12.26', '12.31'].includes(md) || [-2, 1, 39, 50].includes(t - o); };
  const dazwischen = (a, b) => { let n = 0; for (let t = a + 1; t < b && n < 9; t++) if (!frei(t)) n++; return n; };

  // ---------- Merkzettel dieser Ansicht auf die Dinge. Der Spielstand selbst (S) bleibt, wie er ist ----------
  const zahlen = (o, n = 80) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, x]) => /^[a-z0-9-]{1,40}$/.test(k) && Number.isFinite(x)).slice(0, n)), zahl = (x, a) => Number.isFinite(x) && x >= 0 ? x : a;
  let D = null, letzt = 0, gesagt = 0, stat = 0, klicks = {}, selbstBei = new Set(), bekannt = true, bereit = false;
  const laden = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY())); } catch (e) { d = null; } if (!d || typeof d !== 'object' || d.era !== S.era) d = {};
    const w = d.wabe || {}; D = { era: S.era, ab: zahl(d.ab, heute()), tag: zahl(d.tag, 0), ziel: zahlen(d.ziel), voll: d.voll ? 1 : 0, zahl: zahlen(d.zahl), wer: zahlen(d.wer), tage: (Array.isArray(d.tage) ? d.tage : []).filter(Number.isFinite).slice(-60), abz: zahlen(d.abz), verdient: zahl(d.verdient, 0), beste: zahl(d.beste, 0), stufe: zahl(d.stufe, 0), gesehen: zahl(d.gesehen, -1), neu: (Array.isArray(d.neu) ? d.neu : []).filter(x => x && typeof x.t === 'string').map(x => ({ t: x.t.slice(0, 60), s: String(x.s || '').slice(0, 120), a: String(x.a || '').slice(0, 40) })).slice(-12), wabe: { nr: zahl(w.nr, 1) || 1, seit: zahl(w.seit, Date.now()), du: (Array.isArray(w.du) ? w.du : []).filter(x => typeof x === 'string').slice(0, 40) } };
  };
  const sichern = () => merk(KEY(), JSON.stringify(D)), neuerTag = () => { const h = heute(); if (D.tag === h) return; D.tag = h; D.ziel = {}; D.voll = 0; sichern(); };
  const klickzahl = () => Object.fromEntries(Object.entries(S.learned).map(([k, l]) => [k, l.n])), statzahl = () => S.stat.yes + S.stat.wrong, stand = () => { letzt = S.punkte; gesagt = S.ki.gesagt; stat = statzahl(); klicks = klickzahl(); };

  // ---------- Was gezählt wird. Vieles steht schon im Spielstand, der Rest auf dem Merkzettel ----------
  const Z = n => D.zahl[n] || 0, gelernt = l => l.filter(id => S.learned[id]).length;
  const WERT = {
    auftrag: () => Math.max(Z('auftrag'), S.ki.fertig.length), kollegen: () => Object.keys(D.wer).length, zwei: () => Z('zwei'), fertig: () => Math.max(Z('fertig'), S.ki.fertig.length), frage: () => Z('frage') + Z('budget'), nein: () => Z('nein'), runde: () => S.runde.fertig, rueckblick: () => Z('rueckblick') + gelernt(['halle-activity-recap']),
    hand: () => G.count(), uebernommen: () => Z('uebernommen'), post: () => gelernt(V.fns.filter(f => f.house === 'post').map(f => f.id)), haeuser: () => new Set(V.fns.filter(f => S.learned[f.id]).map(f => f.house)).size, platz: () => gelernt(DAT.einrichten) + Z('eingerichtet') + Z('einrichten'), verstaerkung: () => Math.max(S.agents.length, Z('eingestellt')), budget: () => Z('budget') + gelernt(['kraft-budgets']), wunsch: () => S.wish.length,
    gezeigt: () => Z('freigabe') + gelernt(['tor-sharing', 'post-neu-mail-teilen']), gefragt: () => S.stat.talks, tage: () => Z('tage'), wabe: () => Z('wabe'),
  };

  // ---------- Bilder: eine Wabe als Rahmen, darin eine Zeichnung ----------
  const sechs = (x, y, r, rund = .16) => { const p = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i - Math.PI / 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), z = (a, b, t) => `${(a[0] + (b[0] - a[0]) * t).toFixed(1)} ${(a[1] + (b[1] - a[1]) * t).toFixed(1)}`; return p.map((a, i) => { const v = p[(i + 5) % 6], n = p[(i + 1) % 6]; return `${i ? 'L' : 'M'}${z(a, v, rund)}Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${z(a, n, rund)}`; }).join('') + 'z'; };
  const svg = (inhalt, cls, feld = '0 0 96 96') => { const s = el('span', cls); s.innerHTML = `<svg viewBox="${feld}" aria-hidden="true" focusable="false">${inhalt}</svg>`; return s; }; let nr = 0;
  const R1 = sechs(48, 48, 45), R2 = sechs(48, 48, 37.500), RAND = sechs(48, 48, 42.500);
  // Abzeichen: geschafft in Farbe, sonst blass. Der gelbe Rand füllt sich mit dem Fortschritt, so sieht man ohne Zahl, wie weit es ist
  const marke = (b, da, teil = 0) => { const f = DAT.gruppen.find(g => g.id === b.gruppe)?.farbe || '#4757b8'; return svg(`<path class="r0" d="${R1}"/>${da ? '' : `<path class="r1" d="${RAND}" pathLength="100" stroke-dasharray="${Math.round(teil * 100)} 100"/>`}<path class="r2" d="${R2}" fill="${f}"/><path class="r3" d="M48 11 80 29 48 48 16 29z"/><path class="r4" d="M80 29v38L48 85V48z"/><g class="r5">${DAT.zeichen[b.zeichen]}</g>`, 'sp-bild' + (da ? ' da' : '')); };
  // Zelle, die sich mit Honig füllt
  const zelle = (zeichen, voll) => { const n = 'sph' + ++nr, z = svg(`<defs><clipPath id="${n}"><path d="${R2}"/></clipPath></defs><path class="z0" d="${R1}"/><path class="z1" d="${R2}"/><g clip-path="url(#${n})"><g class="z2"><path d="M-10 20q14-9 29 0t29 0 29 0 29 0V110H-10z"/></g></g><g class="z3">${DAT.zeichen[zeichen]}</g><g class="z4"><circle cx="77" cy="19" r="13"/><path d="M71 19.500l4.300 4.500 7.700-9"/></g>`, 'sp-zelle'); z.toggleAttribute('data-voll', !!voll); return z; };

  // ---------- Kern ----------
  const P = V.spiel = {
    get an() { return S.set.spiel !== false; }, auf(f) { on.add(f); return () => on.delete(f); },
    // Ein- und ausschalten. Aus heißt aus: keine Meldung, keine Feier, kein Mitzählen
    // Warum: Manche wollen nur arbeiten. Wer das Drumherum mit einem Tipp los wird, bleibt bei Macro. Deshalb steht der Schalter offen auf dem Blatt und nichts fragt nach.
    schalte(an) { S.set.spiel = bekannt = !!an; merk(WAHL, an ? 'an' : 'aus'); body.classList.toggle('ohne-spiel', !an); if (an) stand(); else { warten.length = 0; schluss?.(); D.neu = []; } G.save(); P.melde({ n: 0, grund: an ? 'Spielfreude ist an' : '', art: 'schalter' }); },
    // Punkte immer mit einem Grund in Alltagssprache: V.spiel.gib(5, 'Erste Mail beantwortet'). o.still: ohne Meldung
    // Warum Punkte: Sie sagen im richtigen Moment „das war nützlich“. Darum steht nie nur eine Zahl da, immer auch der Grund. Und es gibt sie erst, wenn etwas geschafft ist, nie im Voraus.
    gib(n, grund, o = {}) { if (!P.an || !D) return false; G.earn(n); G.save(); V.zeit?.merk({ art: 'punkte', titel: grund, n }); P.melde({ n, grund, ...o }); if (!o.still) korb({ n, grund, ziel: o.ziel, rang: o.ziel ? 3 : 2 }); return true; },
    // Ruhe: Ab jetzt so viele Millisekunden keine Meldung. Was in dieser Zeit dazukommt, steht unter „Neu“ in „Mein Weg“
    ruhe(ms = 2500) { ruheBis = Math.max(ruheBis, Date.now() + ms); schluss?.(); },
    melde(x) { for (const f of [...on]) try { f(x); } catch (e) { console.error(e); } },
    // Etwas Nützliches zählen. Namen, die ein Tagesziel erfüllen, stehen in data/spiel.js (ziele[].zaehlt), andere zählen nur mit. Rückgabe: wie oft schon
    zaehl(was, n = 1, haus = '') {
      if (!P.an || !D || !(n > 0)) return D ? Z(was) : 0; neuerTag(); if (was === 'frage' || was === 'nein' || was === 'budget') P.ruhe(); // Wer gerade entschieden hat, will lesen, was daraus wird D.zahl[was] = Z(was) + n;
      const z = DAT.ziele.find(z => z.zaehlt.includes(was)); if (z) { arbeitstag(); if (!D.ziel[z.id]) { D.ziel[z.id] = 1; const alle = DAT.ziele.every(x => D.ziel[x.id]); P.gib(alle ? 10 : 5, z.fertig, { art: 'ziel', id: z.id, ziel: true, still: alle }); if (alle && !D.voll) { D.voll = 1; tagVoll(); } } }
      if (z || was === 'fertig') zellen(haus, was === 'auftrag' ? 0 : 1); sichern(); pruefe(); return D.zahl[was];
    },
    // Drei Tagesziele. Warum: Ein Tag mit Macro besteht aus drei Handgriffen: abgeben, entscheiden, selbst machen. Wer jeden einmal getan hat, kann das Programm.
    // Drei sind mit Absicht wenig: In einer Minute zu schaffen, danach sagt das Spiel selbst, dass es genug ist.
    ziele() { if (D) neuerTag(); return DAT.ziele.map(z => ({ id: z.id, text: z.text, fertig: !!D?.ziel[z.id], n: D?.ziel[z.id] ? 1 : 0, von: 1, bild: () => zelle(z.zeichen, D?.ziel[z.id]), tu: () => P.blatt(z.id) })); },
    // Stufe aus allem, was je verdient wurde. Punkte ausgeben (Möbel, KI-Kollegen) macht niemanden kleiner
    stufe() { const p = Math.max(D?.verdient || 0, S.punkte), n = Math.floor(Math.sqrt(p / 25)), x = DAT.stufen[Math.min(DAT.stufen.length - 1, n)], ab = n * n * 25, bis = (n + 1) * (n + 1) * 25; return { n: n + 1, ab, bis, name: x.name, punkte: p, prozent: Math.round((p - ab) / (bis - ab) * 100), naechste: DAT.stufen[n + 1]?.name || '', tipp: x.tipp || '', fn: x.fn || '' }; },
    abzeichen() { return DAT.abzeichen.map(b => { const da = D?.abz[b.id] || 0, n = D ? Math.min(b.von, WERT[b.wert]()) : 0; return { id: b.id, name: b.name, gruppe: b.gruppe, satz: da ? b.satz : b.tun, warum: b.warum, da, n: da ? b.von : n, von: b.von, bild: () => marke(b, !!da, n / b.von) }; }); },
    // Serie: { n, beste, heute (heute schon etwas geschafft), frei (heute ist frei), woche: [{ name, stand: da|pause|heute|kommt|frei|vorher }] }
    serie() { const h = heute(), s = S.serie, da = !!D?.tage.includes(h), laeuft = s.n > 0 && (s.tag === h || dazwischen(s.tag, h) <= 1), mo = h - (wochentag(h) + 6) % 7; return { n: laeuft ? s.n : 0, beste: Math.max(D?.beste || 0, s.n), heute: da || s.tag === h, frei: frei(h), woche: ['Mo', 'Di', 'Mi', 'Do', 'Fr'].map((name, i) => { const t = mo + i; return { name, stand: D?.tage.includes(t) || s.tag === t ? 'da' : frei(t) ? 'frei' : t === h ? 'heute' : t > h ? 'kommt' : t < (D?.ab ?? h) ? 'vorher' : 'pause' }; }) }; },
    // Gemeinsame Wabe: { nr, von, voll, du, andere: [Abteilung je Zelle] }
    wabe() { const a = andere(); return { nr: D.wabe.nr, von: ZELLEN, voll: Math.min(ZELLEN, D.wabe.du.length + a.length), du: D.wabe.du.length, andere: a }; },
    wabeBild: () => wabenbild(), bild: id => { const b = DAT.abzeichen.find(b => b.id === id); return b ? marke(b, true) : null; },
    // Der nächste sinnvolle Schritt: { art, kopf, text, knopf, tu() }. Auch für Ansichten, die ihn selbst zeigen wollen
    naechster() { const s = schritt(); return { art: s.art, wer: s.wer || '', kopf: s.kopf, text: s.text, knopf: s.ja?.[0] || '', tu: () => s.ja?.[1](), nein: s.nein || null }; },
    // Kurze Feier, nur für ein Ende: { titel, satz, punkte, bild }. bild: Kennung eines Abzeichens, ein Element oder eine Bildadresse. Höchstens 1,5 Sekunden, jeder Tipp beendet sie. Rückgabe false, wenn alles aus ist
    feier(o) { if (!P.an || !D) return false; neu(o.titel, o.satz); if (!belegt()) { warten.unshift({ art: 'feier', o }); zeig(); } return true; },
    blatt: ziel => blatt(ziel),
  };

  // ---------- Serie ----------
  // Warum: Macro hilft erst, wenn man es wieder aufmacht. Die Serie erinnert freundlich daran, dass es gestern gut lief.
  // Großzügig, weil Druck das Gegenteil bewirkt: Freie Tage zählen nie, ein Ruhetag dazwischen ist erlaubt, am Wochenende gibt es nichts zu verpassen. Eine beendete Serie wird nie erwähnt.
  const arbeitstag = () => { const h = heute(); if (D.tage.includes(h)) return; D.tage.push(h); if (frei(h)) return; D.zahl.tage = Z('tage') + 1; const s = S.serie; if (s.tag < h) { S.serie = { n: s.n > 0 && dazwischen(s.tag, h) <= 1 ? s.n + 1 : 1, tag: h }; G.save(); } D.beste = Math.max(D.beste, S.serie.n); };

  // ---------- Gemeinsame Wabe statt Rangliste ----------
  // Warum: Macro nützt am meisten, wenn alle darin arbeiten. Die Wabe zeigt, dass die anderen auch da sind, nach Abteilung und nie nach Person. So gibt es nichts zu verlieren und nichts zu überholen.
  // Sie läuft nicht ab und wird nie geleert, bevor sie voll ist. Die erfundenen Kolleginnen und Kollegen füllen während der Arbeitszeit mit, höchstens 24 Zellen. Den Rest braucht es von dir.
  const ZELLEN = 37, ANDERE = 24, stunden = (a, b) => { let n = 0; for (let t = Math.max(a, b - 30 * TAG); t < b && n < 60; t += 36e5) { const d = new Date(t), h = d.getHours(); if (h >= 8 && h < 17 && !frei(Math.floor((t - d.getTimezoneOffset() * 6e4) / TAG))) n++; } return n; };
  const andere = () => { const w = D.wabe, n = Math.min(ANDERE, 9 + Math.floor(stunden(w.seit, Date.now()) * .5)), r = V.abteilungen?.alle().map(a => a.id) || V.reihe; return Array.from({ length: n }, (_, i) => r[(i * 5 + w.nr * 3) % r.length]); };
  const zellen = (haus, n) => { for (; n > 0; n--) D.wabe.du.push(haus || 'du'); if (D.wabe.du.length + andere().length < ZELLEN) return; const alt = D.wabe.nr; D.wabe = { nr: alt + 1, seit: Date.now(), du: [] }; D.zahl.wabe = Z('wabe') + 1; P.gib(10, 'Die Wabe ist voll', { art: 'wabe', still: true }); neu('Die Wabe ist voll', `Wabe ${alt} ist geschafft, die nächste beginnt.`, 'wabe'); korb({ n: 10, grund: 'Die Wabe ist voll', rang: 9, feier: { titel: 'Die Wabe ist voll', satz: `${ZELLEN} Sachen erledigt, alle zusammen.`, bild: 'wabe' } }); };
  // Alle Plätze der Wabe, von innen nach außen. Du füllst von der Mitte, die anderen von außen. Voll ist sie, wenn ihr euch trefft
  const PLATZ = (() => { const l = []; for (let q = -3; q <= 3; q++) for (let r = Math.max(-3, -q - 3); r <= Math.min(3, -q + 3); r++) l.push([q, r, Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), Math.atan2(r * 1.5, (q + r / 2) * 1.732)]); return l.sort((a, b) => a[2] - b[2] || a[3] - b[3]); })();
  const wabenbild = () => { const w = P.wabe(), n = PLATZ.length, r = 13, z = PLATZ.map(([q, k], i) => { const du = i < w.du, a = n - 1 - i < w.andere.length ? w.andere[n - 1 - i] : '', x = 80 + (q + k / 2) * r * 1.732, y = 74 + k * r * 1.5; return `<path class="${du ? 'du' : a ? 'an' : 'le'}" d="${sechs(x, y, r - 1.1, .2)}"${a && !du ? ` style="fill:${V.abteilungen?.von(a)?.farbe || G.house(a)?.color || '#888'}"` : ''}/>`; }).join(''), e = svg(z, 'sp-wabenbild', '0 0 160 148'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', `${w.voll} von ${w.von} Zellen sind voll. ${w.du} davon sind von dir und deinen KI-Kollegen.`); return e; };

  // ---------- Stufen und Abzeichen ----------
  // Warum Stufen: Sie dosieren. Statt 300 Funktionen auf einmal zeigt jede neue Stufe eine einzige, die jetzt Zeit spart. Gesperrt ist nie etwas.
  const stufenAuf = () => { const s = P.stufe(); if (!D.stufe) D.stufe = s.n; if (s.n <= D.stufe) return; D.stufe = s.n; sichern(); if (s.n > DAT.stufen.length) return; P.melde({ n: 0, grund: s.name, art: 'stufe', id: s.n }); neu(`Stufe ${s.n}: ${s.name}`, s.tipp, 'stufe'); korb({ n: 0, grund: `Neue Stufe: ${s.name}`, rang: 6, feier: { titel: s.name, satz: s.tipp, stufe: s.n } }); };
  // Warum Abzeichen: Sie sind eine Landkarte. Jedes steht für einen Handgriff, der im Alltag hilft, und jedes hat einen Knopf, der genau dorthin führt. Wer nicht weiß, was es alles gibt, sieht es hier.
  const pruefe = () => { if (!P.an || !D || !bereit) return; for (const b of DAT.abzeichen) if (!D.abz[b.id] && WERT[b.wert]() >= b.von) { D.abz[b.id] = Date.now(); sichern(); P.gib(10, `Abzeichen „${sagt(b.name)}“`, { art: 'abzeichen', id: b.id, still: true }); neu(`Abzeichen „${sagt(b.name)}“`, b.satz, 'abz-' + b.id); korb({ n: 10, grund: `Abzeichen „${sagt(b.name)}“`, rang: 7, bild: b.id }); } stufenAuf(); };
  // Alle drei Ziele geschafft. Warum: Ein klares Ende. Wer weiß, dass es für heute genug ist, kommt morgen gern wieder
  const tagVoll = () => { const r = P.serie(), satz = r.n > 1 && !r.frei ? `${r.n} Arbeitstage in Folge. Der Rest ist Zugabe.` : 'Für heute genug. Der Rest ist Zugabe.'; neu('Alle drei Ziele geschafft', satz, 'heute'); korb({ n: 10, grund: 'Alle drei Ziele geschafft', rang: 8, ziel: true, feier: { titel: 'Drei von drei', satz, tag: true } }); };

  // ---------- Meldungen: selten, klein, nie im Weg ----------
  // Warum so still: Wer gerade eine Frage beantwortet oder ein Ergebnis bekommen hat, will genau das lesen. Solange eine Frage oder ein Ergebnis dasteht, kommt deshalb gar nichts.
  // Verloren geht dabei nichts: Alles Besondere steht mit den Punkten unter „Neu“ in „Mein Weg“, bis man es dort gesehen hat.
  let sammel = null, zeigt = null, schluss = null, uhr = 0, letzteFeier = 0, getippt = 0, ruheBis = 0; const warten = [], leser = document.createRange();
  const neu = (t, s = '', a = '') => { if (!D || !P.an) return; D.neu = [...D.neu.filter(x => x.t !== t), { t: sagt(t), s: sagt(s || ''), a }].slice(-12); sichern(); };
  const belegt = () => Date.now() < ruheBis || A.alle().some(l => l.vonDir && (l.phase === 'fragt' || l.phase === 'fertig') || A.kannZurueck(l.wer)) || [...document.querySelectorAll('.fk[data-art]:not([data-art=""]),.tg-karte.folge,.bo-frage')].some(e => e.checkVisibility());
  // Was im selben Augenblick geschieht, wird eine Meldung. Groß gefeiert wird nur ein neuer Rang oder ein Ende: der Tag, die Wabe, ein Auftrag. Abzeichen bleiben klein
  const korb = x => { if (!sammel) { sammel = []; setTimeout(() => { const l = sammel; sammel = null; if (belegt()) return; const n = l.reduce((s, y) => s + y.n, 0), b = [...l].sort((a, b) => b.rang - a.rang)[0]; b.feier ? warten.unshift({ art: 'feier', o: { ...b.feier, punkte: n } }) : warten.push({ art: 'rand', n, grund: b.grund, bild: b.bild, ziel: l.some(y => y.ziel) }); zeig(); }, 30); } sammel.push(x); };
  // Gewartet wird, solange Macro groß offen ist, ein Level läuft, jemand tippt oder spricht. So stört eine Feier nie bei der Arbeit
  const darf = art => bereit && !document.hidden && !['staged', 'title', 'lv-offen'].some(c => body.classList.contains(c)) && !V.weg?.film && !V.rede?.offen && (art === 'rand' || !V.rede?.an && V.voice?.state !== 'listen' && Date.now() - getippt > 1200);
  const zeig = () => {
    clearTimeout(uhr); if (zeigt || !warten.length) return; if (!P.an || belegt()) return void (warten.length = 0); if (!darf(warten[0].art)) return void (uhr = setTimeout(zeig, 350)); const x = warten.shift();
    if (x.art === 'feier') return Date.now() - letzteFeier < 7000 ? zeig() : grosse(x.o); // zwei Feiern kurz hintereinander wären Lärm
    const r = [x, ...warten.splice(0).filter(y => y.art === 'rand' || void warten.push(y))]; rand(r.length < 2 ? x : { n: r.reduce((s, y) => s + y.n, 0), grund: `${r.length} Sachen geschafft`, ziel: r.some(y => y.ziel) });
  };
  // Platz der kleinen Meldung: am Handy schmal in der Kopfzeile links neben „Ansicht“, am Computer unter den Knöpfen oben rechts. Steht dort schon etwas zum Lesen oder Antippen, bleibt sie weg
  const klein = () => innerWidth < 761 || innerHeight < 521, DING = 'button,a,input,textarea,select,[role=button],video,.ks,.fk,.wortlaut';
  const legen = h => { const r = $('tat')?.getBoundingClientRect(), k = klein(); if (!r?.width || k && U.view || $('toasts')?.childElementCount) return false; h.classList.toggle('schmal', k); h.style.right = innerWidth - (k ? r.left - 8 : r.right) + 'px'; h.style.top = (k ? r.top + r.height / 2 - 22 : r.bottom + 10) + 'px'; return luft(h.getBoundingClientRect()); };
  const luft = q => { if (q.left < 0) return false; for (let i = 0; i < 7; i++) for (const t of [.12, .5, .88]) { const e = document.elementsFromPoint(q.left + 2 + (q.width - 4) * i / 6, q.top + q.height * t).find(e => !e.closest('.sp-ort')); if (e?.closest(DING)) return false; for (const z of e?.childNodes || []) if (z.nodeType === 3 && z.data.trim()) { leser.selectNodeContents(z); if ([...leser.getClientRects()].some(r => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top)) return false; } } return true; };
  // Warum klein: Wer zum ersten Mal klickt, fragt sich „War das richtig?“. Die Meldung sagt ja, im selben Augenblick und mit Grund, ohne die Arbeit zu unterbrechen. Ein Tipp öffnet „Mein Weg“
  const rand = x => {
    let h = $('sp-meldung'); if (!h) { h = el('div', 'sp-ort'); h.id = 'sp-meldung'; h.setAttribute('role', 'status'); body.append(h); } const e = btn('', 'sp-m', () => { weg(); P.blatt(); }); e.tabIndex = -1; e.append(x.bild ? P.bild(x.bild) : svg(`<path class="z1" d="${R2}"/>${DAT.zeichen.stufe}`, 'sp-jz')); if (x.n) e.append(el('b', 'sp-mp', `+${x.n} Punkte`)); e.append(el('span', 'sp-mt', x.grund));
    if (x.ziel) { const z = el('span', 'sp-mz'); z.setAttribute('aria-label', `${DAT.ziele.filter(z => D.ziel[z.id]).length} von 3 Zielen`); z.append(...DAT.ziele.map(z => el('i', D.ziel[z.id] ? 'da' : ''))); e.append(z); } h.replaceChildren(e); if (!legen(h)) { h.replaceChildren(); return zeig(); } zeigt = e;
    const mit = new MutationObserver(() => { if (body.classList.contains('staged') || !legen(h)) weg(); }), weg = () => { mit.disconnect(); clearTimeout(ende); if (zeigt === e) zeigt = schluss = null; e.remove(); zeig(); }, ende = setTimeout(() => { e.classList.add('geht'); setTimeout(weg, 200); }, klein() ? 1600 : 2500); mit.observe(body, { attributes: true, attributeFilter: ['class'] }); schluss = weg;
  };
  // Warum gefeiert wird: Nur am Ende und bei einem neuen Rang, also genau dort, wo jemand etwas geschafft hat. Der Schirm dahinter bleibt bedienbar: Jeder Tipp daneben tut, was er soll, und beendet die Feier
  const grosse = o => {
    letzteFeier = Date.now(); const w = el('div', 'sp-f'), k = el('div', 'sp-fk'), b = o.bild instanceof Node ? o.bild : o.stufe ? stufenbild(o.stufe, 100) : o.tag ? trio(true) : P.bild(o.bild) || (typeof o.bild === 'string' && /\.(webp|png|jpe?g|gif)$/i.test(o.bild) ? Object.assign(el('img'), { src: o.bild, alt: '' }) : marke({ gruppe: 'alle', zeichen: 'glas' }, true)), t = el('div', 'sp-ft'); b.classList.add('sp-fb');
    t.append(el('b', '', o.titel)); if (o.satz) t.append(el('span', '', o.satz)); if (o.punkte) t.append(el('em', '', `+${o.punkte} Punkte`)); k.append(b, t); w.append(k); if (!ruhig.matches) k.before(konfetti()); w.setAttribute('role', 'status'); body.append(w); zeigt = w; V.sfx.win(3);
    const ab = [], weg = () => { if (zeigt !== w) return; zeigt = schluss = null; clearTimeout(ende); for (const f of ab) f(); w.remove(); zeig(); }, ende = setTimeout(weg, 1400), hoer = (n, f) => { addEventListener(n, f, true); ab.push(() => removeEventListener(n, f, true)); };
    setTimeout(() => { if (zeigt !== w) return; hoer('pointerdown', e => { if (!k.contains(e.target)) weg(); }); hoer('keydown', weg); }, 60); w.onclick = weg; schluss = weg;
  };
  // Konfetti in KIRA-Gelb: kleine Waben und Streifen. Nur Verschieben, Drehen und Durchsicht, auf schwachen Geräten die Hälfte
  const konfetti = () => { const w = el('div', 'sp-ko'), n = body.classList.contains('plain') ? 14 : 30, f = ['#ffae00', '#ffc648', '#ffd873', '#ff8f00', '#fff3d1']; for (let i = 0; i < n; i++) { const o = el('i'), k = el('b'), a = i / n * Math.PI * 2 + Math.random() * .5, r = 90 + Math.random() * 130; o.style.setProperty('--x', `${Math.cos(a) * r * 1.25 | 0}px`); k.style.cssText = `--y:${-60 - Math.random() * 120 | 0}px;--z:${90 + Math.random() * 160 | 0}px;--d:${Math.random() * 720 - 360 | 0}deg;background:${f[i % f.length]};${i % 3 ? '' : 'clip-path:none;width:6px;height:15px;border-radius:3px'}`; o.append(k); w.append(o); } return w; };

  // ---------- Zuhören ----------
  const laufend = x => x.vonDir && x.phase !== 'fertig';
  A.auf((was, l) => {
    if (was === 'tipp' || !D || !P.an) return;
    if (was === 'neu' || was === 'schlange') { if (S.ki.gesagt > gesagt && l) { gesagt = S.ki.gesagt; D.wer[l.wer] = 1; P.zaehl('auftrag'); } if (was === 'neu' && A.alle().filter(laufend).length > 1) P.zaehl('zwei'); }
    // Ja und Nein zählen gleich viel und still. Warum: Sonst würde das Spiel zum Durchwinken erziehen, und genau das darf bei Freigaben nie passieren
    else if (was === 'antwort') { stat = statzahl(); if (!l.ja) P.zaehl('nein'); P.zaehl('frage', 1, V.byId[l.r.fn]?.house); /* Punkte gibt es dafür keine */ }
    else if (was === 'frage' && l.vonDir) schluss?.(); // eine Frage geht vor
    else if (was === 'pause' && l.du) selbstBei.add(l.r.fn);
    else if (was === 'fertig' && l && l.vonDir && !l.ohne) { stand4(); P.zaehl('fertig', 1, V.byId[l.r.fn]?.house); }
  });
  A.grund = (A.grund || 0) + 1; // zählt nicht als Zuschauer, sonst liefe die Arbeit ungesehen weiter
  const stand4 = () => { if (S.punkte > letzt) D.verdient += S.punkte - letzt; letzt = S.punkte; };
  // Selbst Geklicktes steht in S.learned: Wo die Zahl gestiegen ist, wurde gerade etwas geschafft
  const nachsehen = einmal(() => {
    if (!D || !P.an) return stand(); stand4(); const neu = Object.keys(S.learned).filter(k => S.learned[k].n > (klicks[k] || 0)); klicks = klickzahl();
    for (const id of neu) { P.zaehl('selbst', 1, V.byId[id]?.house); if (selbstBei.delete(id)) P.zaehl('uebernommen'); } if (statzahl() > stat) { stat = statzahl(); P.zaehl('frage'); } else stat = statzahl(); pruefe();
  });
  G.on('punkte', nachsehen).on('learned', nachsehen).on('hired', () => D && P.zaehl('eingestellt')).on('entschieden', (e, was) => { stat = statzahl(); if (D && e && was) P.zaehl('frage', 1, V.people[e.von] ? V.houses.find(h => h.head === e.von)?.id : ''); })
    .on('saved', () => { if (S.set.spiel !== bekannt) P.schalte(S.set.spiel); nachsehen(); }).on('reload', () => { vorgabe(); laden(); stand(); stillNach(); malen(); });
  V.zeit?.auf(x => { if (x.art === 'budget' && x.titel === 'Budget' && D) P.zaehl('budget'); });
  // Zurückgespult: Die Leiste der Zeitkapsel trägt ihre Lage am Element, das genügt
  for (const n of ['click', 'input']) document.addEventListener(n, e => { const z = e.target.closest?.('[data-lage]'); if (z) setTimeout(() => { if (z.dataset.lage === 'rueckblick' && D && P.an && !D.ziel.rueckblick) { D.ziel.rueckblick = 1; P.zaehl('rueckblick'); } }, 60); }, true);
  addEventListener('input', e => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/^(range|radio|checkbox)$/.test(e.target.type)) getippt = Date.now(); }, true);

  // ---------- Der nächste sinnvolle Schritt ----------
  // Warum: Wer vor einem neuen Programm sitzt, scheitert selten am Klicken, sondern an der Frage „Und jetzt?“. Hier steht immer genau eine Antwort, mit einem Knopf, der sie gleich erledigt.
  // Reihenfolge: Wer wartet, kommt zuerst. Dann abgeben, entscheiden, selbst machen. Danach ist Schluss.
  let wahl = null, weiter = 0;
  const offen = id => !D?.ziel[id], leichte = l => { const x = (l || DAT.leicht).map(id => V.byId[id]).filter(f => f && V.isReal(f)), n = x.filter(f => !S.learned[f.id]); return n.length ? n : l ? x : V.fns.filter(f => V.isReal(f) && f.status === 'da' && !S.learned[f.id]).concat(x); };
  const schritt = () => {
    const g = [].concat(V.budget?.offen?.() || [])[0]; if (g) return { key: `b${g.l.nr}${g.art}`, art: 'budget', wer: g.wer, kopf: `${vor(g.wer)} hat angehalten`, text: g.text, ja: ['Entscheiden', () => V.budget.blatt(g.wer)] };
    // Eine beantwortete Frage bleibt stehen, solange sie sich zurücknehmen lässt oder ein Gegenvorschlag dasteht. „Weiter“ geht sofort
    const alt = F?.fk?.art && F.fk.art !== 'fragt' && A.lauf(F.wer), q = alt || A.fragen()[0]; if (q) return { key: 'q' + q.nr, art: 'frage', wer: q.wer, kopf: '', text: q.r.frag.text, nein: [q.r.frag.nein, () => A.antworte(q.wer, false)], ja: [q.r.frag.ja, () => A.antworte(q.wer, true)] };
    const z = wahl?.art || (offen('auftrag') ? 'auftrag' : offen('frage') ? 'frage' : offen('selbst') ? 'selbst' : ''), anders = () => { weiter++; V.sfx.tap(); fuss(true); };
    // Beim Warten geht zweierlei: noch etwas abgeben oder selbst etwas machen. Warum: Wer sieht, dass er nicht warten muss, hat verstanden, wozu KI-Kollegen da sind
    if (z === 'frage') { const l = A.alle().find(l => l.r.frag && !l.gefragt && l.phase !== 'fertig' && !l.pause); if (l) return { key: 'w' + l.nr, art: 'warte', wer: l.wer, kopf: `${vor(l.wer)} fragt dich gleich`, text: l.satz, prozent: l.schritt / Math.max(1, l.r.frag.bei), nein: ['Noch etwas auftragen', () => { V.sfx.tap(); nimm({ art: 'auftrag' })(); }], ja: ['Selbst etwas machen', () => { V.sfx.tap(); nimm({ art: 'selbst' })(); }] }; }
    if (z === 'auftrag' || z === 'frage') { const l = A.vorschlaege(null, 18).filter(r => (z !== 'frage' || r.frag) && (!wahl?.wer || wahl.wer.includes(r.wer)) && !A.alle().some(x => x.r === r && x.phase !== 'fertig')).sort((a, b) => !!b.frag - !!a.frag), r = l[weiter % Math.max(1, l.length)]; if (r) return { key: `a${z}${r.id}`, art: 'auftrag', wer: r.wer, kopf: z === 'frage' ? `${vor(r.wer)} macht das und fragt dich dann` : `Ein Auftrag für ${vor(r.wer)}, ${A.von(r.wer).macht}`, text: r.bitte, nein: l.length > 1 ? ['Etwas anderes', anders] : null, ja: ['Auftragen', () => { V.sfx.tap(); wahl = null; weiter = 0; A.gib(r); }] }; }
    if (z === 'selbst') { const l = leichte(wahl?.liste), f = l[weiter % Math.max(1, l.length)]; if (f) { const n = V.tours[f.id].steps.length; return { key: 's' + f.id, art: 'selbst', kopf: `Selbst in ${G.house(f.house).app}, ${n} kurze Schritte`, text: f.name, nein: l.length > 1 ? ['Etwas anderes', anders] : null, ja: ['Selbst machen', () => { V.sfx.tap(); wahl = null; weiter = 0; V.game.play(f); }] }; } }
    return { key: 'ende', art: 'ende', kopf: 'Für heute ist alles geschafft', text: 'Alles Weitere ist Zugabe.', nein: ['Noch etwas', () => { V.sfx.tap(); wahl = { art: 'auftrag' }; fuss(true); }], ja: ['Fertig', () => { V.sfx.tap(); U.close(); }] };
  };
  // Wohin ein Abzeichen führt. Rückgabe [Text am Knopf, Handlung] oder null, wenn es von allein kommt
  const nimm = w => () => { if (!offenes()) return blatt(w.art); wahl = w; weiter = 0; fuss(true); }, zuAnsicht = (...l) => { const id = l.find(x => V.sicht.kann(x)); if (!id) return; U.close(); V.sicht.wechsle(id); };
  const WOHIN = {
    auftrag: () => ['Vorschlag zeigen', nimm({ art: 'auftrag' })], kollege: () => ['Vorschlag zeigen', nimm({ art: 'auftrag', wer: V.kollegen.map(k => k.id).filter(id => !D.wer[id]) })], frage: () => ['Frage holen', nimm({ art: 'frage' })], selbst: () => ['Vorschlag zeigen', nimm({ art: 'selbst' })], post: () => ['Vorschlag zeigen', nimm({ art: 'selbst', liste: V.fns.filter(f => f.house === 'post' && f.status === 'da' && !S.learned[f.id]).map(f => f.id) })], platz: () => ['Vorschlag zeigen', nimm({ art: 'selbst', liste: DAT.einrichten })],
    haus: () => ['Vorschlag zeigen', nimm({ art: 'selbst', liste: V.reihe.filter(h => !V.fns.some(f => f.house === h && S.learned[f.id])).map(h => V.fns.filter(f => f.house === h && f.status === 'da' && V.isReal(f)).sort((a, b) => V.tours[a.id].steps.length - V.tours[b.id].steps.length)[0]?.id).filter(Boolean) })],
    uebernimm: () => { const l = A.alle().find(l => l.phase !== 'fertig'); return l ? [`${vor(l.wer)} ablösen`, () => A.uebernimm(l.wer)] : ['Vorschlag zeigen', nimm({ art: 'auftrag' })]; }, runde: () => V.sicht.kann('tag') ? ['Zur Morgenrunde', () => zuAnsicht('tag')] : null, rueckblick: () => ['Zum Zuschauen', () => zuAnsicht('fern', 'zuschauen')], einstellen: () => ['Einstellen', () => U.hire()], budget: () => ['Budget ansehen', () => V.budget ? V.budget.blatt() : V.game.play(V.byId['kraft-budgets'])], wunsch: () => ['Liste öffnen', () => U.katalog('', 'da')], zeigen: () => ['Bildschirm zeigen', () => V.freigabe?.blatt ? V.freigabe.blatt('du') : V.game.play(V.byId['tor-sharing'])], reden: () => ['Etwas fragen', () => V.talk.open('empfang')],
  };

  // ---------- Das Blatt „Mein Weg“ ----------
  let B = null, F = null, ab = null; const stufenbild = (n, p) => { const s = svg(`<path class="r0" d="${R1}"/><path class="r1" d="${RAND}" pathLength="100" stroke-dasharray="${p} 100"/><path class="s2" d="${R2}"/>`, 'sp-stufe'); s.append(el('b', '', String(n))); return s; };
  const trio = klein => { const w = el('div', klein ? 'sp-trio3' : 'sp-trio'); w.append(...DAT.ziele.map(z => { const c = zelle(z.zeichen, D.ziel[z.id]); if (klein) return c; const b = btn('', 'sp-z', () => { V.sfx.tap(); nimm({ art: z.id })(); }); const t = el('span'); z.text.split(/(KI-Kollegen)/).forEach(x => t.append(x === 'KI-Kollegen' ? el('span', 'nw', x) : x)); b.append(c, t); b.dataset.id = z.id; return b; })); return w; };
  const offenes = () => U.view === 'weg' && B?.wurzel.isConnected;
  const malen = () => {
    if (!offenes()) return; const n = DAT.ziele.filter(z => D.ziel[z.id]).length, s = P.stufe(), r = P.serie(), w = P.wabe();
    B.heute.textContent = n === 3 ? 'Alles geschafft' : `${n} von 3`; for (const b of B.trio.children) { const da = !!D.ziel[b.dataset.id], x = DAT.ziele.find(z => z.id === b.dataset.id); b.firstChild.toggleAttribute('data-voll', da); b.setAttribute('aria-label', `${x.text}. ${da ? 'Geschafft' : 'Noch offen'}`); }
    if (B.stufe !== s.n + '.' + s.prozent) { B.stufe = s.n + '.' + s.prozent; const h = $('sheet').querySelector('header'); h.querySelector('.sp-stufe')?.remove(); h.prepend(stufenbild(s.n, s.prozent)); h.querySelector('.ht p').textContent = s.naechste ? `${s.name}. Noch ${s.bis - s.punkte} Punkte bis „${s.naechste}“` : `${s.name}. Mehr geht nicht`; }
    const tk = s.tipp && V.byId[s.fn] && !S.learned[s.fn] ? s.fn : ''; if (B.tipp.dataset.fn !== tk) { B.tipp.dataset.fn = tk; B.tipp.hidden = !tk; if (tk) { const p = btn('', 'sp-n', () => { V.sfx.tap(); V.game.play(V.byId[tk]); }), x = el('span'); x.append(el('b', '', `Tipp zur Stufe ${s.n}`), el('span', '', s.tipp)); p.append(svg(`<path class="z1" d="${R2}"/>${DAT.zeichen.stufe}`, 'sp-jz'), x, U.ic('pfeil')); B.tipp.replaceChildren(p); } }
    const wk = r.woche.map(t => t.stand).join(), wz = `${w.nr}.${w.du}.${w.andere.length}`; if (B.wk !== wk) B.serie.replaceChildren(...r.woche.map(t => { const e = el('span', 'sp-tag'), x = svg(`<path class="z1" d="${R2}"/>${t.stand === 'da' ? '<path class="h" d="M36 49l8 8.500 16-18"/>' : t.stand === 'pause' ? `<g transform="translate(7 5) scale(.86)">${DAT.zeichen.tasse}</g>` : ''}`, 'sp-tb'); e.dataset.stand = t.stand; e.append(x, el('small', '', t.name)); e.setAttribute('role', 'img'); e.setAttribute('aria-label', `${t.name}: ${{ da: 'etwas geschafft', pause: 'Pause', heute: 'heute', kommt: 'kommt noch', frei: 'frei', vorher: 'da warst du noch nicht hier' }[t.stand]}`); return e; })); B.wk = wk;
    B.st.textContent = r.n > 1 ? `${r.n} Arbeitstage in Folge` : r.heute ? 'Ein guter Anfang' : 'Deine Woche'; B.ss.textContent = r.frei ? 'Heute ist frei. Deine Serie wartet.' : 'Wochenenden zählen nicht, ein Ruhetag ist frei.';
    if (B.wz !== wz) { B.wz = wz; B.wb.replaceChildren(wabenbild()); } B.wt.textContent = `${w.voll} von ${w.von} Zellen`; B.w1.textContent = `Von dir: ${w.du}`; B.w2.textContent = `Von den anderen: ${w.andere.length}`;
    const l = P.abzeichen(), da = l.filter(b => b.da).length; B.az.textContent = `${da} von ${l.length}`; for (const b of l) { const k = B.k[b.id], key = `${!!b.da}.${b.n}`; if (k.dataset.key === key) continue; k.dataset.key = key; k.firstChild.replaceWith(b.bild()); k.setAttribute('aria-label', `${sagt(b.name)}. ${b.da ? 'Geschafft' : b.von > 1 ? `${b.n} von ${b.von}` : 'Noch offen'}`); }
    // Bald geschafft: was schon angefangen ist zuerst, sonst das Erste, das einen Knopf hat
    const nah = l.filter(b => !b.da && WOHIN[DAT.abzeichen.find(x => x.id === b.id).geh]).map((b, i) => [b, b.n / b.von, i]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).slice(0, 2).map(x => x[0]), key = nah.map(b => b.id + b.n).join(); if (B.nah.dataset.key !== key) { B.nah.dataset.key = key; B.nah.replaceChildren(...nah.map(b => { const z = btn('', 'sp-n', () => { V.sfx.tap(); zeigAbz(b.id); }), t = el('span'); t.append(el('b', '', sagt(b.name)), el('span', '', b.satz)); z.append(b.bild(), t); if (b.von > 1) z.append(el('em', '', `${b.n} von ${b.von}`)); return z; })); }
    fuss();
  };
  const fussNeu = () => { if (!F.fk) return; const f = F.fk.art === 'fragt'; F.weiter.hidden = f; F.kopf.textContent = f ? `${vor(F.wer)} wartet auf dich` : vor(F.wer); };
  // Unten, wo der Daumen ist: wer, was, zwei Antworten
  const fuss = neu => {
    if (!F?.isConnected) return; const s = schritt(); if (F.dataset.key === s.key && !neu) { fussNeu(); if (s.art === 'warte') { F.tx.textContent = s.text; F.bal.style.transform = `scaleX(${Math.min(1, .08 + s.prozent * .92)})`; } return; }
    const hatte = F.contains(document.activeElement), k = el('div', 'sp-jk'), t = el('div', 'sp-jt'), b = el('div', 'janein sp-jb'), bf = s.art === 'budget' ? V.budget.frage(s.wer) : null; F.fk = null; F.wer = s.wer; F.dataset.key = s.key; F.dataset.art = s.art; F.tx = el('p', '', s.art === 'auftrag' ? `„${s.text}“` : s.text); t.append(F.kopf = el('small', '', s.kopf), ...(s.art === 'frage' ? [] : [bf?.querySelector('p') || F.tx])); k.append(s.wer ? V.avatar.bau(s.wer, { vor: 'robo' }) : svg(`<path class="z1" d="${R2}"/>${DAT.zeichen[s.art === 'ende' ? 'tasse' : 'zeiger']}`, 'sp-jz'), t);
    if (s.art === 'warte') { const bal = el('i', 'sp-bal'); F.bal = el('b'); F.bal.style.transform = `scaleX(${Math.min(1, .08 + s.prozent * .92)})`; bal.append(F.bal); t.append(bal); }
    if (s.art === 'frage') { wahl = null; F.fk = A.frage(s.wer); F.weiter = btn('', 'btn weiter', () => { V.sfx.tap(); F.fk = null; F.dataset.key = ''; fuss(); }); F.weiter.append(el('span', '', 'Weiter'), U.ic('pfeil')); b.append(F.weiter); } else b.append(...(s.nein ? [btn(s.nein[0], 'btn nein', s.nein[1])] : []), btn(s.ja[0], 'btn ' + (s.art === 'warte' ? 'nein' : 'ja'), s.ja[1])); F.replaceChildren(k, ...(F.fk ? [F.fk.el] : []), bf || b); fussNeu(); // die Frage zum Budget kommt fertig aus js/budget.js, samt Knöpfen
    F.classList.remove('neu'); void F.offsetWidth; F.classList.add('neu'); if (hatte) F.querySelector('.ja,.btn')?.focus({ preventScroll: true });
    for (const z of B?.trio.children || []) { const dran = { warte: 'frage', budget: 'frage', auftrag: wahl?.art || (offen('auftrag') ? 'auftrag' : 'frage'), frage: 'frage', selbst: 'selbst' }[s.art] === z.dataset.id; z.toggleAttribute('data-dran', dran); z.setAttribute('aria-pressed', dran); } F.setAttribute('aria-live', s.art === 'warte' ? 'off' : 'polite');
  };
  const zeigAbz = id => {
    if (!offenes()) return; const b = P.abzeichen().find(x => x.id === id), k = B.k[id]; if (!b) return; const zu = k.getAttribute('aria-expanded') === 'true'; B.wurzel.querySelector('.sp-d')?.remove(); for (const x of Object.values(B.k)) x.setAttribute('aria-expanded', false); if (zu) return; k.setAttribute('aria-expanded', true);
    const d = el('div', 'sp-d'), t = el('div'), w = b.da ? null : WOHIN[DAT.abzeichen.find(x => x.id === id).geh]?.(); t.append(el('b', '', sagt(b.name)), el('p', '', b.satz), el('p', 'sp-w', b.warum)); if (b.da) t.append(el('small', '', `Seit ${new Date(b.da).toLocaleDateString('de-AT', { day: 'numeric', month: 'long' })}`)); else if (b.von > 1) t.append(el('small', '', `${b.n} von ${b.von}`)); d.append(b.bild(), t); if (w) d.append(btn(w[0], 'btn alt', () => { V.sfx.tap(); w[1](); }));
    k.parentElement.append(d); d.scrollIntoView({ block: 'nearest', behavior: ruhig.matches ? 'auto' : 'smooth' });
  };
  const schalter = () => { const r = el('div', 'set sp-s'), t = el('span', '', 'Punkte, Ziele und Feiern'), s = btn('', 'sw', () => { V.sfx.tap(); P.schalte(!P.an); blatt(); $('sheet').querySelector('.sp-s .sw')?.focus({ preventScroll: true }); }); t.append(el('span', 'small', P.an ? 'Nur du siehst sie. Ausgeschaltet wird nichts mitgezählt.' : 'Ist aus. Es wird nichts gezählt und nichts gefeiert.')); s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', P.an); s.setAttribute('aria-label', 'Punkte, Ziele und Feiern'); r.append(t, s); return r; };
  const teil = (cls, titel, mehr) => { const s = el('section', 'sp-t ' + cls), h = el('h3', '', titel); if (mehr) h.append(mehr); s.append(h); return s; };
  // Was hier zu sehen war, ist gelesen
  const gelesen = () => { D.neu = []; D.gesehen = D.verdient; sichern(); };
  const blatt = ziel => {
    ab?.(); ab = null; B = F = null; if (!D) return; neuerTag(); weiter = 0; const zu = () => { ab?.(); ab = null; B = F = null; wahl = null; };
    if (!P.an) return U.open('weg', '#ffae00', b => { b.classList.add('sp'); b.append(el('p', 'quote', 'Macro und deine KI-Kollegen arbeiten wie immer. Hier zählt gerade nichts mit.'), schalter()); }, { title: 'Mein Weg', sub: 'Punkte, Ziele und Feiern sind aus', leave: zu });
    U.open('weg', '#ffae00', b => {
      b.classList.add('sp'); B = { wurzel: b, k: {} }; const h = teil('sp-heute', 'Heute', B.heute = el('em')); B.trio = trio(); h.append(B.trio);
      const s = teil('sp-serie', ''); B.st = s.firstChild; B.serie = el('div', 'sp-woche'); B.ss = el('p'); s.append(B.serie, B.ss);
      const w = teil('sp-wabe', 'Die Wabe der Firma'), wt = el('div'), z = (c, k) => { const p = el('p', 'sp-l ' + c), x = el('i'); p.append(x, B[k] = el('span')); return p; }; B.wb = el('div', 'sp-wb'); B.wt = el('b'); wt.append(B.wt, el('p', '', 'Jede erledigte Sache füllt eine Zelle, egal von wem.'), z('du', 'w1'), z('an', 'w2')); w.append(B.wb, wt);
      const a = teil('sp-abz', 'Abzeichen', B.az = el('em')); B.nah = el('div', 'sp-nah'); a.append(B.nah); for (const g of DAT.gruppen) { const r = el('div', 'sp-r'), n = el('h4', '', g.name); r.append(n, ...DAT.abzeichen.filter(x => x.gruppe === g.id).map(x => { const k = btn('', 'sp-k', () => { V.sfx.tap(); zeigAbz(x.id); }); k.append(el('i'), el('span', '', x.name)); k.setAttribute('aria-expanded', false); B.k[x.id] = k; return k; })); a.append(r); }
      B.tipp = el('div', 'sp-tipp'); h.append(B.tipp); const plus = D.verdient - D.gesehen, n = teil('sp-neu', 'Neu', plus > 0 ? el('em', '', `+${plus} Punkte`) : null); n.append(...D.neu.slice(-3).reverse().map(x => { const z = el('div', 'sp-n'), t = el('span'); t.append(el('b', '', x.t), el('span', '', x.s)); z.append(x.a === 'stufe' ? stufenbild(P.stufe().n, 100) : P.bild(x.a.replace('abz-', '')) || svg(`<path class="z1" d="${R2}"/>${DAT.zeichen[x.a === 'heute' ? 'tasse' : 'glas']}`, 'sp-jz'), t); return z; })); b.append(...(D.neu.length ? [n] : []), h, s, w, a, schalter()); gelesen();
    }, { title: 'Mein Weg', sub: ' ', foot: f => { F = f; f.classList.add('sp-j'); f.setAttribute('aria-label', 'Dein nächster Schritt'); f.setAttribute('aria-live', 'polite'); }, leave: zu });
    // Solange das Blatt offen ist, läuft die Arbeit weiter: Die Frage, auf die man wartet, kommt hier an
    wahl = DAT.ziele.some(z => z.id === ziel) ? { art: ziel } : null; const x = A.auf(was => { if (was === 'tipp') return; A.avatare(); malen(); }), y = P.auf(() => queueMicrotask(malen)), u = setInterval(() => { if (F?.fk && !F.fk.art) fuss(); }, 500); ab = () => { x(); y(); clearInterval(u); }; malen(); A.avatare();
    if (/^abz-/.test(ziel || '')) zeigAbz(ziel.slice(4)); else if (ziel === 'wabe') B.wb.scrollIntoView({ block: 'center' });
  };

  // ---------- Türen: Punkte oben, Blatt „Ansicht“ ----------
  const tueren = () => {
    const p = $('p-punkte'); if (p) { p.setAttribute('role', 'button'); p.tabIndex = 0; p.setAttribute('aria-label', 'Punkte. Mein Weg öffnen'); p.classList.add('sp-tuer'); const auf = () => { V.sfx.start(); V.sfx.tap(); U.view === 'weg' ? U.close() : P.blatt(); }; p.addEventListener('click', auf); p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); auf(); } }); }
    const alt = U.menu; if (alt) U.menu = (...x) => { const r = alt(...x), b = U.body, heim = b?.querySelector('#menu-start'); if (heim && !b.querySelector('.sp-tuer')) { const n = DAT.ziele.filter(z => D.ziel[z.id]).length, k = btn('', 'sp-n sp-tuer', () => { V.sfx.tap(); P.blatt(); }), t = el('span'), s = P.stufe(); t.append(el('b', '', 'Mein Weg'), el('span', '', !P.an ? 'Punkte und Ziele sind aus' : D.neu.length ? `Neu: ${D.neu.at(-1).t}` : n === 3 ? 'Für heute ist alles geschafft' : `Heute ${n} von 3 geschafft`)); k.append(stufenbild(s.n, s.prozent), t, U.ic('pfeil')); heim.after(k); } return r; };
  };
  // Dasselbe mit der Stimme. Warum: Reden ist in Macro mit KIRA der kürzeste Weg, also muss auch „Und jetzt?“ damit gehen
  const reden = () => {
    const R = V.rede; if (!R?.kann) return; const da = () => U.view === 'weg', stand = () => { const n = DAT.ziele.filter(z => D.ziel[z.id]).length; return !P.an ? 'Punkte und Ziele sind gerade aus.' : n === 3 ? 'Für heute hast du alles geschafft.' : n ? `Heute hast du ${n} von 3 Zielen geschafft.` : 'Drei kleine Ziele hat dein Tag. Eines davon zeige ich dir hier.'; };
    R.kann({ worte: /\b(mein(en|em)? weg|meine (tages)?(ziele|punkte|abzeichen|stufe)|wie ?viele? punkte)\b/i, tun: () => { P.blatt(); }, satz: stand });
    R.kann({ worte: /\b(und jetzt|was (jetzt|nun)|was (soll|kann|mach|mache|tu) ich (jetzt|nun|als nächstes)|(mein|der) nächster? schritt|was kommt (jetzt|als nächstes))\b/i, tun: () => { if (!da()) P.blatt(); }, satz: () => { if (!P.an) return stand(); const s = schritt(); return `${s.kopf}: ${s.text}`; } });
    R.kann({ worte: /\b(gib mir etwas anderes|etwas anderes)\b/i, wenn: da, tun: () => { const b = F?.querySelector('.sp-jb .btn.alt'); if (F?.dataset.art === 'auftrag' || F?.dataset.art === 'selbst') b?.click(); }, satz: () => { const s = schritt(); return `${s.kopf}: ${s.text}`; }, beispiel: 'Etwas anderes' });
  };
  // Was schon vor dem Merkzettel geschafft war, wird still eingetragen. Niemand bekommt beim Öffnen zehn Feiern auf einmal
  const stillNach = () => { neuerTag(); D.verdient = Math.max(D.verdient, S.punkte); for (const b of DAT.abzeichen) if (!D.abz[b.id] && WERT[b.wert]() >= b.von) D.abz[b.id] = Date.now(); D.stufe = Math.max(D.stufe, P.stufe().n); D.beste = Math.max(D.beste, S.serie.n); if (D.gesehen < 0) D.gesehen = D.verdient; bekannt = S.set.spiel; body.classList.toggle('ohne-spiel', !P.an); sichern(); };
  // Ältere Spielstände kennen den Schalter noch nicht und kommen als „aus“ an. Aus ist es nur, wenn jemand ihn wirklich umgelegt hat
  const vorgabe = () => { if (S.set.spiel === false && gemerkt(WAHL) !== 'aus') S.set.spiel = true; };
  // Erst wenn alle Skripte da sind und der Spielstand geladen ist
  const los = () => {
    if (bereit) return; vorgabe();
    laden(); stand(); stillNach(); bereit = true; tueren(); reden(); setInterval(() => { if (!document.hidden && D.tag !== heute()) { neuerTag(); malen(); } }, 6e4);
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', los) : los();
}
