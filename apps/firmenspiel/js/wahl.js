// Auswahl der Ansichten. Die Frage lautet nie „Wie alt bist du?“ oder „Wie viel kannst du?“, sondern „Womit kennst du dich aus?“
// Jede Ansicht nennt mit kennt: '…' etwas aus dem Alltag. Belege dazu stehen in FORSCHUNG.md, Punkt 1.
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, el = V.el, R = V.sicht, body = document.body, klein = () => Math.min(innerWidth, innerHeight) < 600;
  // Kurze Alltagswörter. Fehlt hier eine Ansicht, gilt ihr eigenes kennt
  const WIE = {
    zuschauen: 'Fernsehen', fern: 'Bildschirm teilen', satz: 'Kurznachricht', haus: 'Puppenhaus', anruf: 'Videoanruf', tafel: 'Pinnwand', wissen: 'Lexikon', lernen: 'Sprachlern-App', rundflug: 'Audioführung', einrichten: 'Umzug', abteilungen: 'Wegweiser',
    nachrichten: 'Handy-Chat', schreibtisch: 'Ordner am PC', morgenblatt: 'Zeitung', stories: 'Kurzvideos', level: 'Levelspiel', 'briefing-a': 'Autoradio', 'briefing-b': 'Postmappe', 'briefing-c': 'Schlüssel', fensterraum: 'Kino', miniatur: 'Modellhaus', kloetze: 'Bauklötze', comic: 'Comicheft', brettspiel: 'Brettspiel', modellbahn: 'Eisenbahn', zeittunnel: 'Zeitreise',
    leinwand: 'Riesen-Pinnwand', landkarte: 'Straßenkarte', eintauchen: 'Lupe', sternbild: 'Sterne', tag: 'Kartenstapel', bruecke: 'Büro am PC', buero: 'Aufbauspiel', luft: 'Flugreise',
  };
  // Auf der Karte steht ein Satz für Leute, die KI nicht kennen: höchstens 60 Zeichen, nie abgeschnitten. Fehlt eine Ansicht, gilt ihr eigener satz.
  // Danach, was der Startknopf sagt, wenn „<Name> starten“ holprig klingt
  const KURZ = {
    zuschauen: ['Sieh KI-Kollegen live beim Arbeiten zu.'],
    nachrichten: ['Schreib mit KI-Kollegen wie mit Bekannten.', 'Mit Nachrichten starten'],
    morgenblatt: ['Lies in drei Minuten, was war und was wartet.'],
    haus: ['Sieh, wer in welchem Zimmer woran arbeitet.', 'Mit dem Haus starten'],
    schreibtisch: ['Post, Kalender und Ordner, wie du sie kennst.', 'Am Schreibtisch starten'],
    satz: ['Sag in einem Satz, was du brauchst.', 'Mit einem Satz starten'],
    tag: ['Geh deinen Tag durch, Karte für Karte.', 'Deinen Tag starten'],
    fern: ['Sieh und steuere den Computer deiner KI.'],
    anruf: ['Rede mit deinem KI-Team, während es arbeitet.', 'Gespräch starten'],
    tafel: ['Jeder Auftrag ist ein Zettel, der weiterwandert.', 'Mit der Tafel starten'],
    wissen: ['Frag etwas und sieh, woher die Antwort kommt.', 'Mit einer Frage starten'],
    lernen: ['Lern Macro in kurzen Übungen von zwei Minuten.'],
    rundflug: ['Folge einem Auftrag von der Mail bis zum Vertrag.'],
    einrichten: ['Pack acht Kartons aus, dann ist alles eingerichtet.'],
    abteilungen: ['Geh über den Flur und sieh, wer dich braucht.', 'Auf dem Flur starten'],
    stories: ['Ansehen, entscheiden, weiter. In einer Minute.', 'Mit Kurzvideos starten'],
    level: ['Löse Aufgaben aus dem Alltag, Schritt für Schritt.'],
    'briefing-a': ['Hör kurz zu und entscheide mit einem Wort.'],
    'briefing-b': ['Lies und unterschreib, was hinausgehen soll.', 'Mit der Mappe starten'],
    'briefing-c': ['Sieh, wer was entscheidet, und gib es weiter.', 'Am Schlüsselbrett starten'],
    bruecke: ['Macro groß im Bild, dazu deine nächste Frage.', 'Auf der Brücke starten'],
    buero: ['Schau in jeden Raum und sprich mit deinen Leuten.', 'Im Büro starten'],
    luft: ['Flieg durch deine Firma über den Wolken.'],
    leinwand: ['Alles auf einem Tisch. Zuerst drei Dinge für heute.', 'Auf der Fläche starten'],
    landkarte: ['Deine Firma als Stadtplan mit dem Weg jedes Auftrags.', 'Mit der Karte starten'],
    eintauchen: ['Halte den Daumen, und du tauchst in deine Firma ein.'],
    fensterraum: ['Alle offenen Fenster deiner Firma schweben um dich.', 'Im Fensterraum starten'],
    miniatur: ['Deine Firma als Modell. Gelb leuchtet, was dich braucht.'],
    kloetze: ['Jede erledigte Arbeit setzt einen Stein.'],
    comic: ['Geh durchs Büro und frag, was gerade läuft.', 'Im Comicbüro starten'],
    brettspiel: ['Jeder Auftrag ist eine Karte, jeder Schritt ein Feld.'],
    modellbahn: ['Jede Anfrage ist ein Zug. Bei Rot bist du dran.'],
    zeittunnel: ['Zieh dich durch den Tag und sieh, was wann geschah.'],
    sternbild: ['Frag etwas. Jeder Satz zeigt, wo er steht.', 'Mit einer Frage starten'],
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
  // Vorn steht immer dasselbe, das Einfachste zuerst. Im Blatt folgt auf die vier festen, was man zuletzt offen hatte
  const vorn = () => klein() ? ['zuschauen', 'nachrichten', 'morgenblatt', 'haus', 'satz', 'tag'] : ['zuschauen', 'schreibtisch', 'morgenblatt', 'haus', 'satz', 'bruecke'];
  const erste = (start, gewaehlt) => { const f = vorn(); return [...new Set([...(start ? [gewaehlt, ...f] : [...f.slice(0, 4), ...(S.set.zuletzt || []), ...f]), ...R.alle().map(d => d.id)])].filter(R.kann).slice(0, start ? 4 : 6); };
  // Der Startknopf sagt, was gleich aufgeht
  const GO = document.querySelector('#go-voice span'), startwort = id => { if (GO) GO.textContent = KURZ[id]?.[1] || `${R.alle().find(d => d.id === id)?.name} starten`; };

  const karte = (d, name, gewaehlt, beiWahl) => {
    const l = el('label', 'sk'), i = el('input'), b = el('span', 'sb'), t = el('span', 'st2'), ok = R.kann(d.id), w = R.wie(d.id), da = el('span', 'sda'); i.type = 'radio'; i.name = name; i.value = d.id; i.id = `${name}-${d.id}`; i.checked = d.id === gewaehlt; i.disabled = !ok; l.htmlFor = i.id;
    if (d.bild) { const m = el('img'); m.src = d.bild; m.alt = ''; m.width = 640; m.height = 360; m.loading = 'lazy'; m.decoding = 'async'; m.onerror = () => m.remove(); b.append(m); } if (w) b.append(el('span', 'swie', w)); da.append(U.ic('check'), 'Gewählt'); b.append(da);
    t.append(el('b', '', d.name), el('span', '', ok ? (KURZ[d.id]?.[0] || d.satz).replace(/KI-(?=[KT])/g, 'KI-\u2060') : 'Braucht 3D. Das zeigt dieses Gerät gerade nicht.')); i.onchange = () => { V.sfx.tap(); beiWahl(d.id); }; l.append(i, b, t); return l;
  };
  // Erst wenige Vorschläge, der Rest mit Auswahl nach Art hinter „Mehr zeigen“. 3D steht am Ende. start: Startseite, dort nennt der Startknopf die Wahl
  R.karten = (name, gewaehlt, beiWahl, start) => {
    const w = el('div', 'sichten'), l = R.alle(), vor = erste(start, gewaehlt), platz = d => d.welt || d.gruppe === '3d' ? 2 : vorn().includes(d.id) ? 0 : 1, rest = l.filter(d => !vor.includes(d.id)).sort((a, b) => platz(a) - platz(b)), wahl = start ? id => { startwort(id); beiWahl(id); } : beiWahl;
    const liste = (titel, x) => { const k = el('div', 'skl'); k.setAttribute('role', 'group'); k.setAttribute('aria-label', titel); k.append(...x.map(d => karte(d, name, gewaehlt, wahl))); return k; }, oben = liste('Ansichten', vor.map(id => l.find(d => d.id === id)));
    const alle = () => {
      const da = GRUPPEN.filter(([g]) => !g || rest.some(d => gr(d) === g)), leiste = el('div', 'skf'), kopf = el('p', 'sks'), k = liste('Weitere Ansichten', rest); if (!da.some(g => g[0] === filter)) filter = ''; leiste.setAttribute('role', 'group'); leiste.setAttribute('aria-label', 'Art der Ansicht'); kopf.setAttribute('aria-live', 'polite');
      const zeig = () => { rest.forEach((d, i) => { k.children[i].hidden = !!filter && gr(d) !== filter; }); kopf.textContent = da.find(g => g[0] === filter)[2]; kopf.hidden = !filter; for (const b of leiste.children) b.setAttribute('aria-pressed', b.dataset.g === filter); };
      for (const [g, n] of da) { const b = el('button', 'chip', n); b.type = 'button'; b.dataset.g = g; b.id = `${name}-art-${g || 'alle'}`; b.onclick = () => { V.sfx.tap(); filter = g; zeig(); b.scrollIntoView({ block: 'nearest', inline: 'center' }); }; leiste.append(b); }
      w.replaceChildren(oben, leiste, kopf, k); zeig(); leiste.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
      // Das Neue rückt nach oben ins Bild, sonst sieht es aus, als sei nichts geschehen
      let r = w; while (r && !(r.scrollHeight > r.clientHeight + 4 && getComputedStyle(r).overflowY === 'auto')) r = r.parentElement; r?.scrollTo({ top: r.scrollTop + leiste.getBoundingClientRect().top - r.getBoundingClientRect().top - 12, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    };
    // Im Blatt wandern die Pfeiltasten nur. Sonst spränge die Ansicht schon beim ersten Pfeil um
    if (!start) w.onkeydown = e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], x = [...w.querySelectorAll('.sk:not([hidden]) input:enabled')], n = x.indexOf(e.target); if (n < 0) return; if (d) { e.preventDefault(); x[(n + d + x.length) % x.length].focus(); } else if (e.key === 'Enter') { e.preventDefault(); /* sonst trifft dieselbe Taste noch den Knopf, zu dem das Blatt zurückführt */ e.target.click(); } };
    // Wer im Blatt die gewählte Ansicht antippt, will dorthin zurück: Das Blatt geht zu
    if (!start) w.addEventListener('click', e => { if (e.target.type === 'radio' && e.target.value === gewaehlt) { V.sfx.tap(); beiWahl(gewaehlt); } });
    w.append(oben); if (rest.length) { const m = U.btn('Mehr zeigen', 'btn alt skm', () => { V.sfx.tap(); alle(); }); m.id = name + '-mehr'; w.append(m); } if (start) startwort(gewaehlt); return w;
  };

  // Blatt „Ansicht wechseln“: zuerst der Weg zurück zur Startseite, dann die Ansichten, daneben das Aussehen. Das eigene Macro steht im Menü
  const REITER = [['sicht', 'Ansichten'], ['farbe', 'Aussehen']]; let reiter = 'sicht';
  R.blatt = r => {
    reiter = REITER.some(x => x[0] === r) ? r : 'sicht'; U.open('sicht', '#3b7fd0', b => {
      const n = el('div', 'skr'), i = el('div', 'ski'); n.setAttribute('role', 'tablist'); n.setAttribute('aria-label', 'Einstellungen zur Ansicht'); i.id = 'sicht-inhalt'; i.setAttribute('role', 'tabpanel');
      const zeig = () => {
        for (const x of n.children) { const an = x.dataset.r === reiter; x.setAttribute('aria-selected', an); x.tabIndex = an ? 0 : -1; if (an) i.setAttribute('aria-labelledby', x.id); }
        if (reiter === 'sicht') i.replaceChildren(R.karten('sichtwahl', R.an, id => { U.close(); R.wechsle(id); }));
        else i.replaceChildren(el('h3', '', 'Schriftgröße'), V.schrift.wahl(), el('h3', '', 'Farben'), V.thema.wahl(), el('h3', '', 'So sehen KI-Kollegen aus'), V.avatar.wahl(() => { if (R.def?.gruppe && gr(R.def) !== 'welt') R.frisch(); }));
      };
      for (const [r, t] of REITER) { const x = el('button', '', t); x.type = 'button'; x.id = 'reiter-' + r; x.dataset.r = r; x.setAttribute('role', 'tab'); x.setAttribute('aria-controls', 'sicht-inhalt'); x.onclick = () => { V.sfx.tap(); reiter = r; zeig(); }; n.append(x); }
      n.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const k = (REITER.findIndex(r => r[0] === reiter) + d + REITER.length) % REITER.length; reiter = REITER[k][0]; zeig(); n.children[k].focus(); };
      if (V.start) { const h = U.btn('', 'skh', () => { V.sfx.tap(); U.close(); V.start(); $('go-voice').focus({ preventScroll: true }); }), t = el('span'); h.id = 'zur-startseite'; t.append(el('b', '', 'Zur Startseite'), el('span', '', 'Dein Stand bleibt.')); h.append(U.ic('home'), t); b.append(h); }
      b.append(n, i); zeig();
    }, { title: 'Ansicht wechseln', sub: `Gerade: ${R.def?.name || ''}` });
  };
}
