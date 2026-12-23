// Bekannte Zeichen statt Wörter: Dienste, die Macro anbindet, Dateiarten und die erfundenen Kunden der Beispielfirma. Inhalte in data/logos.js.
//   V.logo('gmail') · V.logo('donautal', { name: true, unter: 'Regensburg', gr: 'klein'|'mittel'|'gross'|'riesig'|Zahl, deko: true })   Größe auch per --lg
//   V.logo.kunde('Mail von Frau Aigner') → 'kaltenbach'   · V.logo.datei('Angebot.docx') → 'word'   · V.logo.finde(text) → irgendein passendes Zeichen
//   V.logo.in('Einladung von Donautal finden')            → Satz als Element, vor jedem bekannten Namen sein Logo. Der Text bleibt Wort für Wort gleich
//   V.logo.setz(D.titel, r.titel)                         → statt D.titel.textContent = …: setzt den Satz mit Logos und zeichnet nur neu, wenn er sich ändert. Rückgabe: das Element
//   V.logo.mail('donautal', { stand: 'neu'|'gelesen'|'gesendet'|'entwurf', anhang: true })   → gezeichneter Umschlag mit dem Logo des Absenders als Siegel
//   V.logo.karte('donautal')                              → Kundenkarte mit Ansprechperson, was gerade läuft und dem nächsten Handgriff
//   V.logo.dienste() · .dateien() · .kunden() → [{ id, name, … }]   · V.logo.bild(id, 128) → Leinwand für 3D
{
  const el = V.el, L = V.logos || {}, AUCH = { email: 'mail', 'e-mail': 'mail', imap: 'mail', postfach: 'mail', google: 'googlekalender', termin: 'kalender', termine: 'kalender', figma: 'grafik' }, GR = { winzig: 16, klein: 20, mittel: 28, gross: 44, riesig: 72 }, FEST = Object.entries(L);
  const muster = (w, c = 'u') => new RegExp(`(^|[^\\p{L}\\d])(${w})(?=s?(?!\\p{L}))`, c), sicher = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), nach = t => t.split(' ').pop();
  // Suchmuster einmal bauen: Firmenname, Ansprechpersonen (voller Name oder Frau/Herr und Nachname), zuletzt lockere Wendungen wie „die Bäckerei“
  const M = FEST.map(([id, d]) => ({ id, d, wort: d.wort && muster(d.wort), frei: d.wort && muster(d.wort, 'iu'), leute: d.leute?.length && muster(d.leute.map(([n]) => sicher(n.replace(/^(Dr|Mag)\. /, '')) + (d.voll ? '' : `|(?:Frau|Herrn?) (?:Dr\\. )?${sicher(nach(n))}`)).map((m, i) => m.replace(/^/, /^Dr\./.test(d.leute[i][0]) ? '(?:Dr\\. )?' : '')).join('|')), schwach: d.schwach && muster(d.schwach) }));
  const erste = (t, was, wer) => { let b = null; for (const m of M) { if (!m[was] || !wer(m.d)) continue; const x = m[was].exec(t); if (x && (!b || x.index + x[1].length < b.ab)) b = { id: m.id, ab: x.index + x[1].length, text: x[2], art: was }; } return b; };
  const kennung = id => { const t = String(id ?? '').trim(), k = t.toLowerCase(); return L[t] ? t : L[k] ? k : AUCH[k] || V.logo.finde(t); };
  const kuerzel = n => n.replace(/\b(GmbH|AG|KG|OG|Dr\.|Mag\.|Herrn?|Frau)(?![\p{L}])/gu, '').split(/[\s&,]+/).filter(w => /^[\p{L}\d]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const groesse = (e, gr) => { if (gr) e.style.setProperty('--lg', (GR[gr] || gr) + (isNaN(GR[gr] || gr) ? '' : 'px')); return e; };
  // Das Zeichen selbst. Ohne Bildzeichen: Buchstaben auf ruhiger Farbe (als CSS-Inhalt, damit sie nicht im Text mitgelesen werden)
  const zeichen = (id, name) => { const d = L[id] || {}, z = el('span', 'logo-z'); z.dataset.art = d.art || 'text'; if (d.svg) z.innerHTML = d.svg; else { z.classList.add('mono'); z.dataset.t = d.kurz || kuerzel(name); z.style.background = d.farbe || `hsl(${([...name].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7) % 360 + 360) % 360} 42% 34%)`; } return z; };

  V.logo = (id, o = {}) => {
    const k = kennung(id), name = L[k]?.name || o.text || String(id), b = groesse(el('span', 'logo' + (o.name ? ' mit' : '')), o.gr), z = zeichen(k, name); b.append(z); if (k) b.dataset.id = k;
    if (o.name) { const n = el('span', 'logo-n', o.name === true ? name : o.name); if (o.unter) n.append(el('small', '', o.unter)); z.setAttribute('aria-hidden', 'true'); b.append(n); } else if (o.deko) b.setAttribute('aria-hidden', 'true'); else { b.setAttribute('role', 'img'); b.setAttribute('aria-label', name); } return b;
  };
  Object.assign(V.logo, {
    // Kunde zu einem Firmennamen, einer Ansprechperson, einer Adresse oder einem ganzen Satz. Rückgabe: Kennung oder null
    kunde(text) { const t = String(text ?? ''), wer = d => d.kunde; return (L[t]?.kunde ? { id: t } : erste(t, 'frei', wer) || erste(t, 'leute', wer) || erste(t, 'schwach', wer))?.id || null; },
    datei(name) { const e = /\.([a-z0-9]+)$/i.exec(String(name ?? '').trim())?.[1].toLowerCase(); return e && FEST.find(([, d]) => d.endung?.split(' ').includes(e))?.[0] || null; },
    finde(text) { const t = String(text ?? ''); return V.logo.datei(t) || V.logo.kunde(t) || erste(t, 'wort', d => !d.kunde)?.id || null; },
    alle: art => FEST.filter(([, d]) => !art || d.art === art).map(([id, d]) => ({ id, ...d })), dienste: () => V.logo.alle('dienst'), dateien: () => V.logo.alle('datei'), kunden: () => V.logo.alle('kunde').filter(d => d.kunde), info: id => { const k = kennung(id); return k ? { id: k, ...L[k] } : null; },

    // Satz mit Logos. o: { leute: true auch vor Ansprechpersonen, max: 3, gr, nur: 'kunde'|'dienst'|'datei' }. Jedes Logo nur beim ersten Mal, Umbruch nie zwischen Logo und Wort
    in(text, o = {}) {
      const s = el('span', 'logo-satz'), da = new Set(); let t = String(text ?? ''), n = o.max ?? 3;
      while (n-- > 0) {
        const wer = d => !da.has(d) && d.art !== 'eigen' && (!o.nur || d.art === o.nur), f = [erste(t, 'wort', wer), o.leute && erste(t, 'leute', d => wer(d) && !M.find(m => m.d === d).wort.test(t)), erste(t, 'schwach', wer)].filter(Boolean).sort((a, b) => a.ab - b.ab)[0]; if (!f) break;
        da.add(L[f.id]); if (f.art === 'schwach') { const i = f.text.lastIndexOf(' ') + 1; f.ab += i; f.text = f.text.slice(i); } const w = el('span', 'logo-w'), l = V.logo(f.id, { deko: true, gr: o.gr }), [kopf, ...rest] = f.text.split(' '); if (kopf.length > 14) w.classList.add('lang'); w.append(l, el('span', '', kopf)); s.append(t.slice(0, f.ab), w); t = (rest.length ? ' ' + rest.join(' ') : '') + t.slice(f.ab + f.text.length);
      }
      s.append(t); return s;
    },

    setz(e, text, o) { const t = String(text ?? ''); if (e._satz !== t || e.textContent !== t) { e._satz = t; e.replaceChildren(V.logo.in(t, o)); } return e; },

    // E-Mail auf einen Blick: Umschlag, Absender als Siegel, Zustand an der Lasche. von: Kennung, Name oder Satz
    mail(von, o = {}) {
      const k = von ? kennung(von) : null, name = L[k]?.name || String(von || ''), st = o.stand || 'neu', b = groesse(el('span', 'logo-mail'), o.gr), wort = { neu: 'Neue E-Mail', gelesen: 'E-Mail', gesendet: 'Gesendete E-Mail', entwurf: 'Entwurf' }[st] || 'E-Mail'; b.dataset.stand = st;
      b.innerHTML = `<svg viewBox="0 0 64 48" aria-hidden="true" focusable="false">${st === 'gelesen' ? '<path class="u-l" d="M6 20 28.5 3.2a6 6 0 0 1 7 0L58 20z"/><path class="u-b" d="M12 9.5h40V34H12z"/><path class="u-z" d="M18 15h28M18 19.5h20"/>' : ''}<path class="u-p" d="M8 ${st === 'gelesen' ? '18' : '6'}h48a4 4 0 0 1 4 4v32a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V${st === 'gelesen' ? '22' : '10'}a4 4 0 0 1 4-4z"/>${st === 'gelesen' ? '<path class="u-k" d="M5.5 44.8 26 31.5a11 11 0 0 1 12 0l20.5 13.3M5 19.5l19 13M59 19.5l-19 13"/>' : '<path class="u-k" d="M5.5 44.8 24 28M58.5 44.8 40 28"/><path class="u-l" d="M8 6h48a4 4 0 0 1 3.5 2L35.5 29a5.5 5.5 0 0 1-7 0L4.5 8A4 4 0 0 1 8 6z"/>'}</svg>`;
      if (k || name) { const s = zeichen(k, name || '?'); s.classList.add('logo-s'); b.append(s); } if (st === 'neu') b.append(el('i', 'logo-p')); if (o.anhang) { const a = el('i', 'logo-a'); a.innerHTML = '<svg viewBox="0 0 24 24"><path d="m20 11.5-8 8a5 5 0 0 1-7.1-7.1l8.3-8.3a3.4 3.4 0 0 1 4.8 4.8L9.9 17a1.7 1.7 0 0 1-2.4-2.4l7.3-7.3"/></svg>'; b.append(a); }
      const satz = `${wort}${name ? (st === 'gesendet' || st === 'entwurf' ? ' an ' : ' von ') + name : ''}${o.anhang ? ', mit Anhang' : ''}`; if (o.deko) b.setAttribute('aria-hidden', 'true'); else { b.setAttribute('role', 'img'); b.setAttribute('aria-label', satz); } return b;
    },

    // Kundenkarte. Ist ein KI-Kollege gerade für diesen Kunden an der Arbeit, steht es live da. o: { nur: true ohne Knöpfe }. karte.weg() beim Abbauen, sonst von selbst
    karte(id, o = {}) {
      const k = V.logo.kunde(id) || kennung(id), d = L[k]; if (!d) return null; const A = V.arbeit, c = el('article', 'lgk'), kopf = V.logo(k, { name: true, gr: 48, unter: `${d.lage} · ${[d.branche, d.ort].filter(Boolean).join(', ')}` }), jetzt = el('div', 'lgk-jetzt'), tun = el('div', 'lgk-tun'); c.dataset.id = k; c.setAttribute('aria-label', d.name); jetzt.setAttribute('aria-live', 'polite');
      const btn = (t, cls, f) => { const b = el('button', cls, t); b.onclick = f; return b; }, oben = el('div', 'lgk-k'); kopf.querySelector('.logo-n').firstChild.replaceWith(el('b', '', d.name)); oben.append(kopf); c.append(oben);
      if (d.leute?.length) { const p = el('p', 'lgk-p'); p.append(el('span', '', 'Ansprechperson'), el('b', '', d.leute[0][0]), d.leute[0][1] ? el('span', '', d.leute[0][1]) : ''); c.append(p); }
      c.append(jetzt, tun); let zuletzt = '', war = false; const av = {}, seit = Date.now();
      const lauf = () => A && A.alle().filter(l => d.auftraege?.includes(l.r.id)).sort((a, b) => (b.phase === 'fragt') - (a.phase === 'fragt'))[0] || null, naechster = () => A && (d.auftraege || []).map(A.rezept).filter(r => r && V.tours?.[r.fn]).sort((a, b) => V.S.ki.fertig.filter(x => x.id === a.id).length - V.S.ki.fertig.filter(x => x.id === b.id).length)[0];
      const malen = () => {
        const l = lauf(), wer = l && A.von(l.wer), st = l ? A.stand(l.wer) : '', dran = !l && A?.schlange().find(x => d.auftraege?.includes(x.r.id)); const s = l ? `${l.nr}.${st}.${l.schritt}.${l.satz}` : `ruhe.${dran?.nr}`; if (s === zuletzt) return; const fokus = tun.contains(document.activeElement); zuletzt = s; c.dataset.st = l ? st : 'ruhe'; c.style.setProperty('--k', wer?.farbe || d.farbe);
        if (l) { const t = el('div', 'lgk-t'), bal = el('i', 'lgk-bal'); t.append(el('b', '', st === 'fragt' ? `${wer.name} fragt dich` : st === 'fertig' ? `${wer.name} ist fertig` : st === 'pause' ? `${wer.name} wartet` : `${wer.name} arbeitet gerade daran`), el('span', '', st === 'fragt' ? l.r.frag.text : l.satz)); bal.style.setProperty('--p', Math.max(.04, A.prozent(l) / 100)); jetzt.replaceChildren(V.avatar ? av[l.wer] ||= V.avatar.bau(l.wer, { vor: 'robo' }) : '', t, bal); A.avatare?.(); }
        else { const t = el('div', 'lgk-t'); t.append(el('span', 'lgk-u', 'Was gerade läuft'), el('span', '', dran ? `${A.von(dran.wer).name} macht vorher noch etwas fertig, dann ist „${dran.r.titel}“ dran.` : d.laeuft)); jetzt.replaceChildren(t); }
        tun.replaceChildren(); if (o.nur || !A) return; const r = !l && !dran && naechster(), hin = () => { V.sfx.tap(); V.stage.frei('markt'); };
        if (st === 'fragt') tun.append(btn(l.r.frag.nein, 'btn alt mini', () => { V.sfx.tap(); A.antworte(l.wer, false); }), btn(l.r.frag.ja, 'btn mini', () => { V.sfx.ok(); A.antworte(l.wer, true); })); else if (st === 'fertig') tun.append(btn('In Macro ansehen', 'btn alt mini', hin), btn('Danke', 'btn mini', () => { V.sfx.ok(); A.raeum(l.wer); }));
        else { tun.append(btn('In Macro ansehen', 'btn alt mini', hin)); if (r) { const w = A.von(r.wer), b = btn('', 'btn mini lgk-breit', () => { V.sfx.start(); V.sfx.tap(); A.gib(r); malen(); }); b.append(el('span', '', `${w.name}: ${r.titel}`)); b.setAttribute('aria-label', `${w.name} beauftragen: ${r.bitte}`); tun.append(b); } }
        if (fokus) (tun.lastElementChild || c).focus();
      };
      const ab = V.status?.auf(() => { if (c.isConnected) { war = true; malen(); } else if (war || Date.now() - seit > 6e4) ab(); }); c.weg = () => ab?.(); malen(); return c;
    },

    // Zeichen auf eine Leinwand malen, ohne Bilddatei und ohne Netz. Kann nur, was data/logos.js benutzt: path, circle, translate
    bild(id, px = 128, o = {}) {
      const k = kennung(id), d = L[k], c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = px; const rund = o.rund ?? .26, r = px * rund; x.beginPath(); if (d?.art !== 'datei') { x.moveTo(r, 0); x.arcTo(px, 0, px, px, r); x.arcTo(px, px, 0, px, r); x.arcTo(0, px, 0, 0, r); x.arcTo(0, 0, px, 0, r); x.clip(); }
      if (!d?.svg) { x.fillStyle = d?.farbe || '#5B6673'; x.fillRect(0, 0, px, px); x.fillStyle = '#fff'; x.font = `600 ${px * .42}px Figtree,Inter,system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d?.kurz || kuerzel(d?.name || String(id)), px / 2, px * .53); return c; }
      const t = document.createElement('template'); t.innerHTML = d.svg; const svg = t.content.firstChild, [vx, vy, vw] = svg.getAttribute('viewBox').split(' ').map(Number), f = px / vw;
      for (const e of svg.children) { const g = n => e.getAttribute(n), p = e.localName === 'circle' ? new Path2D() : new Path2D(g('d')), v = /translate\(([\d.-]+) ([\d.-]+)\)/.exec(g('transform') || ''); if (e.localName === 'circle') p.arc(+g('cx'), +g('cy'), +g('r'), 0, 7); x.setTransform(f, 0, 0, f, (-vx + (v ? +v[1] : 0)) * f, (-vy + (v ? +v[2] : 0)) * f); x.lineCap = g('stroke-linecap') || 'butt'; x.lineJoin = g('stroke-linejoin') || 'miter'; if (g('fill') !== 'none') { x.fillStyle = g('fill') || '#000'; x.fill(p); } if (g('stroke')) { x.strokeStyle = g('stroke'); x.lineWidth = +g('stroke-width') || 1; x.stroke(p); } }
      x.setTransform(1, 0, 0, 1, 0, 0); return c;
    },
  });

  // Der fliegende Brief in der 3D-Welt (Luftstadt und Haus) nimmt das Modell aus js/engine/post.js. Das Siegel zeigt, um welchen Kunden es in diesem Schritt geht
  const jetzt = () => { const w = V.weg, a = w?.an && w.schritt; return a && V.logo.kunde(`${a.titel} ${a.sagt || ''}`) || w?.kap && V.logo.kunde(`${w.kap.titel} ${w.kap.satz} ${w.kap.sub}`) || 'mail'; };
  if (V.World?.prototype.briefBau && V.postModell) V.World.prototype.briefBau = function () { const b = V.postModell.brief({ netz: k => new THREE.Mesh(this.roh(k), this.mat), bild: t => V.treu(new THREE.MeshBasicMaterial({ map: t }), this.post), frisch: jetzt }); b.g.visible = false; this.s.add(b.g); return b; };
}
