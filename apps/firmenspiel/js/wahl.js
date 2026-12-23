// Auswahl der Ansichten. Die Frage lautet nie „Wie alt bist du?“ oder „Wie viel kannst du?“, sondern „Womit kennst du dich aus?“
// Jede Ansicht nennt mit kennt: '…' etwas aus dem Alltag. Belege dazu stehen in FORSCHUNG.md, Punkt 1.
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, el = V.el, R = V.sicht, body = document.body, klein = () => Math.min(innerWidth, innerHeight) < 600;
  // Kurze Alltagswörter. Fehlt hier eine Ansicht, gilt ihr eigenes kennt
  const WIE = {
    zuschauen: 'Fernsehen', fern: 'Bildschirm teilen', satz: 'Kurznachricht', haus: 'Puppenhaus', anruf: 'Videoanruf', tafel: 'Pinnwand', wissen: 'Nachschlagen', lernen: 'Sprachlern-App', rundflug: 'Audioführung', einrichten: 'Umzug', abteilungen: 'Wegweiser',
    nachrichten: 'Chat am Handy', schreibtisch: 'Ordner am PC', morgenblatt: 'Zeitung', stories: 'Kurzvideos', level: 'Levelspiel', fensterraum: 'Kino', miniatur: 'Modellhaus', kloetze: 'Bauklötze', comic: 'Comicheft', brettspiel: 'Brettspiel', modellbahn: 'Modelleisenbahn', zeittunnel: 'Zeitreise',
    leinwand: 'Riesen-Pinnwand', landkarte: 'Straßenkarte', eintauchen: 'Lupe', sternbild: 'Sternenhimmel', tag: 'Kartenstapel', bruecke: 'Büro am PC', buero: 'Aufbauspiel', luft: 'Flugreise',
  };
  const GRUPPEN = [
    ['', 'Alle', ''],
    ['ki', 'Zuschauen und reden', 'KI-Kollegen arbeiten, du schaust zu, sagst etwas und entscheidest.'],
    ['morgen', 'Morgenrunde', 'Was ist wichtig, was wartet auf dein Ja? Fertig in fünf Minuten.'],
    ['flaeche', 'Große Fläche', 'Alles liegt vor dir. Rein, raus und mit dem Daumen weiter.'],
    ['3d', '3D-Welten', 'Deine Firma als kleine Welt, in die du hineinschaust.'],
    ['welt', 'Firma als Spiel', 'Alle Abteilungen, Aufträge und Menschen.'],
  ];
  const gr = d => GRUPPEN.some(g => g[0] === d.gruppe) ? d.gruppe : 'welt'; let filter = '';
  R.wie = id => WIE[id] || R.alle().find(d => d.id === id)?.kennt || '';
  // Was jemand zuletzt offen hatte, steht beim nächsten Mal vorn
  const merke = id => { S.set.zuletzt = [id, ...(S.set.zuletzt || []).filter(x => x !== id)].slice(0, 4); };
  const wechsle = R.wechsle; R.wechsle = (id, still) => { merke(id); return wechsle(id, still); };
  const erste = gewaehlt => { const l = [...new Set([gewaehlt, ...(klein() ? ['zuschauen', 'nachrichten', 'morgenblatt', 'haus', 'satz', 'tag'] : ['zuschauen', 'schreibtisch', 'morgenblatt', 'haus', 'buero', 'luft']), ...R.alle().map(d => d.id)])]; return l.filter(R.kann).slice(0, 4); };

  const karte = (d, name, gewaehlt, beiWahl) => {
    const l = el('label', 'sk'), i = el('input'), b = el('span', 'sb'), t = el('span', 'st2'), ok = R.kann(d.id), w = R.wie(d.id); i.type = 'radio'; i.name = name; i.value = d.id; i.id = `${name}-${d.id}`; i.checked = d.id === gewaehlt; i.disabled = !ok; l.htmlFor = i.id;
    if (d.bild) { const m = el('img'); m.src = d.bild; m.alt = ''; m.width = 640; m.height = 360; m.loading = 'lazy'; m.decoding = 'async'; m.onerror = () => m.remove(); b.append(m); } if (w) b.append(el('span', 'swie', w));
    t.append(el('b', '', d.name), el('span', '', ok ? d.satz.replace(/KI-K/g, 'KI-\u2060K') : 'Braucht 3D. Das zeigt dieses Gerät gerade nicht.')); i.onchange = () => { V.sfx.tap(); beiWahl(d.id); }; l.append(i, b, t); return l;
  };
  // kurz: erst vier Vorschläge, der Rest hinter einem Knopf. Sonst alle, mit Auswahl nach Art
  R.karten = (name, gewaehlt, beiWahl, kurz) => {
    const w = el('div', 'sichten'), l = R.alle(), da = GRUPPEN.filter(([g]) => !g || l.some(d => gr(d) === g));
    const liste = () => { const k = el('div', 'skl'); k.setAttribute('role', 'radiogroup'); k.setAttribute('aria-label', 'Ansichten'); return k; };
    const alle = () => {
      if (!da.some(g => g[0] === filter)) filter = ''; const k = liste(), leiste = el('div', 'skf'), kopf = el('p', 'sks'); leiste.setAttribute('role', 'group'); leiste.setAttribute('aria-label', 'Art der Ansicht'); kopf.setAttribute('aria-live', 'polite');
      const zeig = () => { const x = l.filter(d => !filter || gr(d) === filter); k.replaceChildren(...x.map(d => karte(d, name, gewaehlt, beiWahl))); const g = da.find(g => g[0] === filter); kopf.textContent = g[2] || `${l.length} Ansichten, eine Firma. Dein Stand bleibt beim Wechseln erhalten.`; for (const b of leiste.children) b.setAttribute('aria-pressed', b.dataset.g === filter); };
      for (const [g, n] of da) { const b = el('button', 'chip', n); b.type = 'button'; b.dataset.g = g; b.id = `${name}-art-${g || 'alle'}`; b.onclick = () => { V.sfx.tap(); filter = g; zeig(); b.scrollIntoView({ block: 'nearest', inline: 'center' }); }; leiste.append(b); }
      w.replaceChildren(leiste, kopf, k); zeig();
    };
    if (!kurz || l.length <= 4) alle(); else { const k = liste(); k.append(...erste(gewaehlt).map(id => karte(l.find(d => d.id === id), name, gewaehlt, beiWahl))); const m = U.btn(`Alle ${l.length} Ansichten zeigen`, 'btn alt', () => { V.sfx.tap(); alle(); w.querySelector('.chip')?.focus({ preventScroll: true }); w.scrollIntoView({ block: 'start' }); }); m.id = 'mehr-sichten'; m.classList.add('skm'); w.append(k, m); }
    return w;
  };

  // Blatt „Ansicht“: erst die Ansichten, daneben Aussehen und eigenes Macro
  const REITER = [['sicht', 'Ansichten'], ['farbe', 'Aussehen'], ['macro', 'Eigenes Macro']]; let reiter = 'sicht';
  R.blatt = r => {
    reiter = r || 'sicht'; U.open('sicht', '#3b7fd0', b => {
      const n = el('div', 'skr'), i = el('div', 'ski'); n.setAttribute('role', 'tablist'); n.setAttribute('aria-label', 'Einstellungen zur Ansicht'); i.id = 'sicht-inhalt'; i.setAttribute('role', 'tabpanel');
      const zeig = () => {
        for (const x of n.children) { const an = x.dataset.r === reiter; x.setAttribute('aria-selected', an); x.tabIndex = an ? 0 : -1; if (an) i.setAttribute('aria-labelledby', x.id); }
        if (reiter === 'sicht') { const z = (S.set.zuletzt || []).filter(id => id !== R.an && R.kann(id)).slice(0, 3), l = R.alle(); i.replaceChildren(); if (z.length) { const zl = el('div', 'skz'); zl.append(el('p', '', 'Zuletzt benutzt'), ...z.map(id => { const k = U.btn(l.find(d => d.id === id).name, 'btn alt', () => { V.sfx.tap(); U.close(); R.wechsle(id); }); k.id = 'zuletzt-' + id; return k; })); i.append(zl); } i.append(R.karten('sichtwahl', R.an, id => { U.close(); R.wechsle(id); })); }
        else if (reiter === 'farbe') i.replaceChildren(el('h3', '', 'Schriftgröße'), V.schrift.wahl(), el('h3', '', 'Farben'), V.thema.wahl(), el('h3', '', 'So sehen KI-Kollegen aus'), V.avatar.wahl(() => { if (R.def?.gruppe && gr(R.def) !== 'welt') R.frisch(); }));
        else i.replaceChildren(V.echt.teil());
      };
      for (const [r, t] of REITER) { const x = el('button', '', t); x.type = 'button'; x.id = 'reiter-' + r; x.dataset.r = r; x.setAttribute('role', 'tab'); x.setAttribute('aria-controls', 'sicht-inhalt'); x.onclick = () => { V.sfx.tap(); reiter = r; zeig(); }; n.append(x); }
      n.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const k = (REITER.findIndex(r => r[0] === reiter) + d + REITER.length) % REITER.length; reiter = REITER[k][0]; zeig(); n.children[k].focus(); };
      b.append(n, i); zeig();
    }, { title: 'Ansicht wechseln', sub: `Gerade: ${R.def?.name || ''}` });
  };
}
