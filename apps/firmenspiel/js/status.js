// Wer tut gerade was? Eine Wahrheit für alle Ansichten: Menschen der Firma, KI-Kollegen und echte Mitspielende.
// Jede Tätigkeit hat genau eine Haltung und ein Symbol, damit man ohne Text sieht, was los ist.
//   KI-Kollegen      aus V.arbeit, also aus dem laufenden Auftrag
//   Menschen         aus data/status.js. Der Stand hängt nur an der Uhrzeit: überall gleich, und man kann ihn für jeden früheren Zeitpunkt nachsehen
//   echte Personen   aus dem Live-Raum (V.duell). Was sie tun, stellt jede Person selbst ein, gemessen wird nichts
{
  const on = new Set(), S = V.S, G = V.G, el = V.el, A = () => V.arbeit, ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  // Tätigkeit → Wort, Haltung der Figur (auch der Name in V.Crowd), Symbol aus dem Sprite
  const TUN = V.tun = {
    tippt: { wort: 'schreibt', pose: 'tippen', i: 'pen' }, liest: { wort: 'liest', pose: 'lesen', i: 'book' }, klickt: { wort: 'arbeitet in Macro', pose: 'tippen', i: 'pfeil' }, telefon: { wort: 'telefoniert', pose: 'telefon', i: 'phone' }, redet: { wort: 'spricht', pose: 'reden', i: 'chat' },
    zeigt: { wort: 'zeigt den Bildschirm', pose: 'zeigen', i: 'screen' }, wartet: { wort: 'wartet auf dich', pose: 'melden', i: 'hand' }, pause: { wort: 'macht Pause', pose: 'trinken', i: 'cup' }, frei: { wort: 'hat Zeit', pose: 'stehen', i: 'check' }, fertig: { wort: 'ist fertig', pose: 'jubeln', i: 'check' }, weg: { wort: 'ist nicht da', pose: 'weg', i: 'moon' },
  };
  // Symbole, die im Sprite noch fehlen
  const ZEICHEN = { pen: 'M4 20l1-4.200L16.200 4.600a2 2 0 0 1 2.800 0l.4.4a2 2 0 0 1 0 2.800L8.200 19zM14 6.800l3.200 3.200', phone: 'M8 3.500H4.500A1.500 1.500 0 0 0 3 5c0 8.800 7.200 16 16 16a1.500 1.500 0 0 0 1.500-1.500V16L16 14l-2 2a12 12 0 0 1-6-6l2-2ZM14 3.500a7 7 0 0 1 6.500 6.500', chat: 'M5 4.500h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-7l-4.500 3.500V17H5a2 2 0 0 1-2-2V6.500a2 2 0 0 1 2-2zM8 10.800h.01M12 10.800h.01M16 10.800h.01', cup: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h2a2 2 0 0 1 0 5h-2M8 3v3M12 3v3', moon: 'M20 14.500A8.500 8.500 0 1 1 9.500 4 7 7 0 0 0 20 14.500z',
    hand: 'M7.500 13V6.800a1.500 1.500 0 0 1 3 0V11M10.500 11V4.700a1.500 1.500 0 0 1 3 0V11M13.500 11V6a1.500 1.500 0 0 1 3 0v6.500M16.500 9.500a1.500 1.500 0 0 1 3 0V14c0 4-2.300 6.500-6 6.500-3 0-4.700-1.300-6.200-3.900L4.400 13.500c-.9-1.600 1.100-2.900 2.300-1.500L7.500 13' };
  { const n = 'http://www.w3.org/2000/svg', ort = document.querySelector('symbol')?.parentNode; if (ort) for (const [id, d] of Object.entries(ZEICHEN)) if (!document.getElementById('i-' + id)) { const s = document.createElementNS(n, 'symbol'), p = document.createElementNS(n, 'path'); s.id = 'i-' + id; s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); ort.append(s); } }

  /* ---------- KI-Kollegen: der laufende Auftrag. Eine Haltung bleibt mindestens gut zwei Sekunden, sonst flackert sie bei jedem Klick ---------- */
  const EILIG = { wartet: 1, fertig: 1, pause: 1, frei: 1, redet: 1, weg: 1 }, HALT = 2400, haelt = {}; let nachher = 0;
  const roh = (l, st, id) => st === 'idle' ? V.avatar?.spricht?.(id) ? 'redet' : 'frei' : st === 'fragt' ? 'wartet' : st === 'fertig' ? l?.ohne ? 'frei' : 'fertig' /* nach einem Nein jubelt niemand */ : st === 'pause' ? 'pause' : l.schritt === 0 && l.phase === 'schaut' ? 'liest' : V.tours?.[l.r.fn]?.steps[l.schritt]?.do === 'type' ? 'tippt' : 'klickt';
  const kiTut = id => {
    const l = A().lauf(id), w = roh(l, A().stand(id), id), t = Date.now(), h = haelt[id] ||= { tut: w, seit: t }; if (w === h.tut) return h;
    if (EILIG[w] || EILIG[h.tut] || t - h.seit >= HALT) { h.tut = w; h.seit = t; } else if (!nachher) nachher = setTimeout(() => { nachher = 0; pruefe(); }, HALT - t + h.seit + 20); return h;
  };
  const ki = k => {
    const l = A().lauf(k.id), h = kiTut(k.id), x = { id: k.id, art: 'ki', name: k.name, macht: k.macht, haus: l ? V.byId[l.r.fn].house : k.haus, heim: k.haus, farbe: k.farbe, tut: h.tut, satz: l ? l.satz : 'Hat gerade Zeit', titel: l?.r.titel || '', fn: l?.r.fn || '', seit: h.seit, schirm: teilt(k.id), mikro: true, hinweis: '' };
    if (h.tut === 'pause') x.wort = l?.du ? 'schaut dir zu' : 'ist angehalten'; if (!x.schirm) x.hinweis = 'Nur du siehst den Bildschirm'; return x;
  };

  /* ---------- Menschen der Firma: gemeinsamer Ablauf nach der Uhr ---------- */
  const AKTIV = { tippt: 1, klickt: 1, liest: 1, zeigt: 1 }, takt = () => V.alltag?.takt || 480, wer = id => V.people[id], bereich = id => V.houses.find(h => h.head === id), firma = () => [...V.houses.map(h => h.head).filter(p => wer(p) && !wer(p).robot), ...(wer('clara') ? ['clara'] : [])];
  const farbe = id => A().von(id)?.farbe || bereich(id)?.color || wer(id)?.look?.hair || '#3b7fd0'; // Clara hat keinen Bereich, ihr weißer Pulli taugt nicht als Farbe
  const plan = id => { const l = V.alltag?.leute?.[id]; if (l?.length) return l; const h = bereich(id)?.id, f = V.fns.find(x => x.house === h && V.tours?.[x.id]); return [[0, 'klickt', f?.id || '', f?.name || 'Arbeitet']]; };
  // Welche Zeile gilt zum Zeitpunkt t, und seit wann
  const zeile = (id, t) => { const l = plan(id), T = takt(), p = ((t / 1000) % T + T) % T; let i = l.length - 1; if (p >= l[0][0]) while (l[i][0] > p) i--; const z = l[i], ab = z[0], da = p < ab ? p + T - ab : p - ab, lang = (l[i + 1]?.[0] ?? T + l[0][0]) - ab; return { i, tut: z[1], fn: z[2], satz: z[3], mit: (z[4] || '').split(' ').filter(Boolean), ende: z[5] === 'ende', von: t - da * 1000, bis: t + (lang - da) * 1000 }; };
  // Bildschirm sichtbar? KI-Kollegen nach ihrer Regel, Menschen nur, wenn sie ihn selbst freigegeben haben (js/freigabe.js). Ohne Freigabe-Baustein: ja
  const FR = () => V.freigabe, teilt = id => A().von(id) ? FR()?.schirm?.(id)?.an !== false : FR()?.darf ? !!FR().darf(id) : true;
  const mensch = (id, t = 0) => {
    const p = wer(id), h = bereich(id), heim = h?.id || 'empfang', jetzt = !t, z = zeile(id, t || Date.now()), f = V.byId[z.fn], x = { id, art: 'mensch', name: p.name, macht: p.role || h?.name || '', haus: h?.id || 'halle', heim, farbe: farbe(id), tut: z.tut, satz: z.satz, titel: f?.name || '', fn: z.fn, seit: Math.round(z.von), bis: Math.round(z.bis), mit: z.mit, schirm: true, mikro: true, hinweis: '' };
    if (!jetzt) return x; x.schirm = teilt(id); let fehlt = false; const o = V.game?.orders?.[heim]; for (const a of V.alarm?.offen?.() || []) if (!a.live && a.haus === heim) { if (a.art === 'stumm') x.mikro = false; if (a.art === 'schirm') { x.schirm = false; fehlt = true; } }
    x.hinweis = !x.mikro ? 'Ist stumm' : fehlt ? 'Teilt den Bildschirm nicht' : x.schirm ? 'Zeigt dir den Bildschirm' : ''; // nicht zu teilen ist bei Menschen normal und kein Hinweis wert
    if (o) { x.bitte = { text: o.text, fn: o.f.id }; if (!V.sicht?.ruhig) { x.tut = 'wartet'; x.satz = 'Hat eine Bitte an dich'; } } return x; // in ruhigen Ansichten bleibt es beim Feld „bitte“
  };

  /* ---------- Echte Personen mit offener Seite ---------- */
  const stand = new Map(), echt = p => {
    const da = p.tut === 'arbeitet', k = p.tut + p.ort + p.mikro + p.schirm; let s = stand.get(p.id); if (s?.k !== k) stand.set(p.id, s = { k, t: Date.now() }); const h = G.house(p.ort);
    return { id: p.id, art: 'echt', name: p.name, macht: 'Gerade auf dieser Seite', haus: h?.id || 'halle', heim: h?.id || '', farbe: p.farbe, tut: da ? 'klickt' : 'liest', wort: da ? 'arbeitet' : 'schaut zu', satz: da ? h ? `Arbeitet gerade in „${h.name}“` : 'Arbeitet gerade' : 'Schaut sich die Firma an', titel: '', fn: '', seit: s.t, schirm: p.schirm !== false, mikro: p.mikro !== false, hinweis: !da ? '' : p.mikro === false ? 'Ist stumm' : p.schirm === false ? 'Teilt den Bildschirm nicht' : '' };
  };
  const DU = { tippt: 'schreibst', klickt: 'arbeitest in Macro', redet: 'sprichst', frei: 'schaust zu' };

  const kurz = n => /^Gast /.test(n) ? n : n.split(/[ ,]/)[0];
  const API = {
    TUN, farbe, auf(f) { on.add(f); return () => on.delete(f); }, ki: () => V.kollegen.map(ki), menschen: () => firma().map(id => mensch(id)), echte: () => (V.duell?.leute?.() || []).map(echt),
    alle: () => [...Q.menschen(), ...Q.ki(), ...Q.echte()], wort: x => `${kurz(x.name)} ${x.wort || TUN[x.tut].wort}`,
    wer(id) { const k = A().von(id); return k ? ki(k) : wer(id)?.look ? mensch(id) : Q.echte().find(x => x.id === id) || null; },
    // Alle, die gerade in einem Bereich zu tun haben. Ist niemand da, die Leute, die dort daheim sind
    haus(h) { const l = Q.alle(), da = l.filter(x => x.haus === h); return da.length ? da : l.filter(x => x.heim === h); },
    // Du selbst, nur für die eigene Anzeige. Andere sehen das nicht
    ich() { const e = document.activeElement, tut = V.voice?.state === 'listen' ? 'redet' : V.stage?.open ? 'klickt' : e?.matches?.('input:not([type=range],[type=radio],[type=checkbox]),textarea') ? 'tippt' : 'frei', o = V.alarm?.status?.() || {}; return { id: 'ich', art: 'echt', name: 'Du', macht: '', haus: '', heim: '', farbe: '#ffae00', tut, wort: DU[tut], satz: `Du ${DU[tut]}`, titel: '', fn: '', seit: 0, schirm: o.schirm !== false, mikro: o.mikro !== false, hinweis: '' }; },

    // Zurückblicken: wie es zum Zeitpunkt t war. Für KI-Kollegen aus der Zeitkapsel, für Menschen aus dem Ablauf. null, wenn nichts aufgezeichnet ist
    um(id, t) {
      const k = A().von(id); if (!k) return wer(id)?.look ? mensch(id, t) : null; const e = (V.zeit?.von(id) || []).filter(x => x.t <= t).pop(), l = e && V.zeit.lauf(e); if (!l) return null; const st = e.phase === 'fertig' ? t - e.t > 20e3 ? 'idle' : 'fertig' : e.phase === 'fragt' ? 'fragt' : 'arbeitet', tut = roh(l, st, '');
      return { id, art: 'ki', name: k.name, macht: k.macht, haus: st === 'idle' ? k.haus : e.haus, heim: k.haus, farbe: k.farbe, tut, satz: st === 'idle' ? 'Hatte gerade Zeit' : e.satz, titel: st === 'idle' ? '' : e.titel, fn: st === 'idle' ? '' : e.fn, seit: e.t, schirm: true, mikro: true, hinweis: '' };
    },
    // Was ein Mensch zwischen zwei Zeitpunkten getan hat, älteste Zeile zuerst: [{ t, bis, tut, satz, fn, titel, mit }]
    verlauf(id, von = Date.now() - 9e5, bis = Date.now()) { const l = []; if (!wer(id)?.look) return l; for (let t = von, n = 0; t < bis && n < 200; n++) { const z = zeile(id, t); l.push({ t: Math.round(z.von), bis: Math.round(z.bis), tut: z.tut, satz: z.satz, fn: z.fn, titel: V.byId[z.fn]?.name || '', mit: z.mit }); t = z.bis + 1; } return l; },
    // Mit der Person reden: das Gespräch ihrer Abteilung. Für KI-Kollegen redet jede Ansicht selbst (A.sag)
    hin(id) { const h = wer(id)?.look && !A().von(id) ? bereich(id)?.id || 'empfang' : ''; if (h) V.talk.open(h); return !!h; },

    // Der Klickweg eines Menschen als „Lauf“, wie ihn A.schirm kennt. In Gesprächen und Pausen steht das Bild still
    lauf(id, t = Date.now()) {
      if (!wer(id)?.look) return null; const z = zeile(id, t), l = plan(id), w = V.tours?.[z.fn]; if (!w) return null; const T = takt(), n = l.length, dauer = i => (l[i + 1]?.[0] ?? T + l[0][0]) - l[i][0]; let vor = 0, ganz = 0, da = false; const an = i => AKTIV[l[i][1]] && l[i][5] !== 'ende', wo = i => (i % n + n) % n;
      let a = z.i, b = z.i; while (b - a < n - 1 && l[wo(a - 1)][2] === z.fn) a--; while (b - a < n - 1 && l[wo(b + 1)][2] === z.fn) b++; // zusammenhängende Zeilen mit demselben Klickweg sind ein Stück Arbeit
      for (let j = a; j <= b; j++) { const i = wo(j), d = an(i) ? dauer(i) : 0; ganz += d; if (i === z.i) { vor += d ? Math.min(d, (t - z.von) / 1000) : 0; da = true; } else if (!da) vor += d; }
      const von = w.steps.length, p = z.ende || !ganz ? von : vor / ganz * von, s = Math.min(von, Math.floor(p + 1e-6)), r = p - s, st = w.steps[s], phase = s >= von ? 'fertig' : !AKTIV[z.tut] || r < .42 ? 'schaut' : r < .58 ? 'geht' : 'tut';
      return { wer: id, r: { id: '', titel: V.byId[z.fn]?.name || '', fn: z.fn }, schritt: s, von, phase, satz: z.satz, tut: z.tut, getippt: phase === 'tut' && st?.do === 'type' ? Math.ceil((st.text || '').trim().length * Math.min(1, (r - .58) / .34)) : 0, log: [], alt: 0 };
    },
    // Bildschirm zum Zuschauen, gleiche Form wie V.arbeit.schirm: { el, neu(), weg(), da }. Dazu o.wann: () => Zeitpunkt für den Rückblick bei Menschen
    schirm(id, o = {}) { return A().von(id) ? A().schirm(id, o) : schirm(id, o); },
    pruefe: () => pruefe(), // meldet nur, wenn sich wirklich etwas geändert hat
    melde() { const neu = anders(); for (const f of [...on]) try { f(neu); } catch (e) { console.error(e); } },
  };
  // data/firma.js nutzt V.status schon für die Wörter „gibt es schon, geplant …“ (Katalog). Beides bleibt: Die Wörter sind aufzählbar, die Funktionen nicht
  const Q = V.status = Object.defineProperties({ ...V.status }, Object.fromEntries(Object.entries(API).map(([k, v]) => [k, { value: v, writable: true, configurable: true }])));

  /* ---------- Bildschirm eines Menschen ---------- */
  const schirme = new Set(); let uhr = 0; const lauft = () => { if (schirme.size && !uhr) uhr = setInterval(() => { if (!schirme.size) { clearInterval(uhr); uhr = 0; return; } if (document.hidden) return; for (const s of schirme) if (s.da) { s.war = true; s.neu(); } else if (s.war) s.weg(); }, 110); };
  const schirm = (id, o) => {
    const p = wer(id)?.look ? wer(id) : null, name = p ? p.name.split(' ')[0] : Q.wer(id)?.name || '', box = el('div', 'ks'), pane = el('div', 'ks-b'), im = el('img'), z = el('div', 'ks-z'), tipp = el('div', 'ks-t'), ring = el('i', 'ks-r'), leer = el('p', 'ks-l'), marke = el('p', 'ks-m'), mt = el('span'), lt = el('span'), frag = el('button', 'btn ks-f', `${name} fragen`); box.style.setProperty('--k', `color-mix(in srgb,${p ? farbe(id) : Q.wer(id)?.farbe || '#3b7fd0'} 84%,#000)`);
    im.alt = ''; im.draggable = false; im.decoding = 'async'; z.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.500 20 11l-7 2.200L9.400 20z"/></svg>'; if (o.name !== false) z.append(el('span', '', name)); tipp.hidden = ring.hidden = marke.hidden = z.hidden = true; marke.append(mt); frag.type = 'button'; frag.onclick = () => { V.sfx.tap(); FR()?.frag?.(id); s.neu(); }; leer.append(lt, frag); pane.append(im, ring, tipp, z); box.append(pane, leer, marke); let bild = '', nr = 0, sig = '', zeichen = '', dabei = false;
    // Zusehen ist nie heimlich: Wer hinschaut, steht bei der Person in der Liste
    const schau = an => { if (dabei === an || !p || !FR()?.schau) return; dabei = an; if (an || ![...schirme].some(x => x !== s && x.id === id && x.dabei())) FR().schau(id, an); };
    const s = { el: box, id, dabei: () => dabei, get da() { return box.isConnected; }, async neu() {
      const alt = !!(o.quelle || o.wann), t = o.wann ? o.wann() : Date.now(), x = p ? alt ? mensch(id, t) : mensch(id) : Q.wer(id), l = !p ? null : o.quelle ? o.quelle() : Q.lauf(id, t), zu = !x || !x.schirm || !l, gefragt = !!FR()?.gefragt?.(id), jetzt = o.quelle ? l?.tut : x?.tut, k = zu ? `zu${x?.schirm}${x?.tut}${gefragt}${x?.hinweis}` : [l.r.fn, l.schritt, l.phase, l.getippt, jetzt].join(); if (k === sig) return; sig = k; box.dataset.st = x ? { wartet: 'fragt', pause: 'pause', fertig: 'fertig', frei: 'idle', weg: 'pause' }[x.tut] || 'arbeitet' : 'idle'; box.classList.toggle('alt', !!o.wann || !!l?.alt);
      leer.hidden = !zu && !!bild; pane.hidden = zu; schau(!zu && !alt); if (zu) { marke.hidden = true; frag.hidden = !(x?.art === 'mensch' && !x.schirm && FR()?.frag) || gefragt; lt.textContent = gefragt ? `${name} ist gefragt. Gleich kommt eine Antwort.` : !x ? 'Diese Person ist nicht mehr da.' : x.art === 'echt' ? `${x.name} ist wirklich hier. Echte Bildschirme zeigt das Spiel nicht, nur ob sie geteilt sind: ${x.schirm ? 'ja' : 'nein'}.` : x.schirm ? `${name} arbeitet gerade ohne Bildschirm.` : `${name} zeigt den Bildschirm gerade nicht. Das entscheidet jeder Mensch selbst.`; return; }
      frag.hidden = true; if (!bild) lt.textContent = 'Einen Moment'; const w = V.tours[l.r.fn], st = l.schritt < w.steps.length ? w.steps[l.schritt] : w.end, [bx, by, bw, bh] = l.phase !== 'fertig' && st.box || [.5, .5, 0, 0], tippt = st.do === 'type', m = tippt ? [Math.min(.97, bx + bw * .96), Math.min(.97, by + bh * .9)] : [Math.min(.985, bx + bw * .5), Math.min(.97, by + bh * .55)];
      const tut = o.quelle ? l.tut || 'klickt' : x.tut, still = !AKTIV[tut]; marke.hidden = !still; if (still) { const n = TUN[tut]; if (zeichen !== n.i) { zeichen = n.i; marke.querySelector('svg')?.remove(); marke.prepend(V.ui.ic(n.i)); } mt.textContent = n.wort[0].toUpperCase() + n.wort.slice(1); }
      if (st.img !== bild) { const mein = ++nr, vor = bild; bild = st.img; const u = await V.bild(st.img); if (mein !== nr) return; if (u) { im.src = u; leer.hidden = true; z.hidden = false; pane.classList.remove('wechsel'); void pane.offsetWidth; if (vor && !ruhig.matches) pane.classList.add('wechsel'); } }
      if ((l.phase === 'geht' || l.phase === 'tut') && st.box) { z.style.left = m[0] * 100 + '%'; z.style.top = m[1] * 100 + '%'; } z.classList.toggle('still', still || !st.box); z.classList.toggle('links', m[0] > (o.lupe ? .86 : .7));
      const klick = l.phase === 'tut' && !tippt; if (ring.hidden === klick) ring.hidden = !klick; if (klick) { ring.style.left = m[0] * 100 + '%'; ring.style.top = m[1] * 100 + '%'; }
      tipp.hidden = !(l.phase === 'tut' && tippt); if (!tipp.hidden) { Object.assign(tipp.style, { left: bx * 100 + '%', top: by * 100 + '%', width: bw * 100 + '%', minHeight: bh * 100 + '%' }); tipp.textContent = (st.text || '').trim().slice(0, l.getippt); }
      if (o.lupe) { const f = l.phase === 'fertig' || !st.box ? 1 : o.lupe === true ? 1.7 : o.lupe, q = a => (Math.min(1 - .5 / f, Math.max(.5 / f, a)) - .5) * -100; pane.style.transform = f === 1 ? '' : `scale(${f}) translate(${q(m[0])}%, ${q(m[1])}%)`; }
    }, weg() { schirme.delete(s); schau(false); } }; schirme.add(s); lauft(); s.neu(); return s;
  };

  /* ---------- Änderungen melden: f(ids) mit allen, bei denen sich etwas geändert hat ---------- */
  let zuletzt = new Map(); const anders = () => { const neu = new Map(Q.alle().map(x => [x.id, [x.tut, x.satz, x.haus, x.schirm, x.mikro, x.wort, x.hinweis, x.bitte?.text].join('|')])), l = []; for (const [id, k] of neu) if (zuletzt.get(id) !== k) l.push(id); for (const id of zuletzt.keys()) if (!neu.has(id)) l.push(id); zuletzt = neu; return l; };
  const pruefe = () => { if (!on.size || document.hidden) return; const neu = anders(); if (neu.length) for (const f of [...on]) try { f(neu); } catch (e) { console.error(e); } };
  setInterval(pruefe, 1000); V.duell?.on?.('leute', pruefe);
  V.arbeit.auf(w => { if (w !== 'tipp') Q.melde(); }); V.arbeit.grund = (V.arbeit.grund || 0) + 1; // zählt nicht als Zuschauer, sonst liefe die Arbeit ungesehen weiter
}
