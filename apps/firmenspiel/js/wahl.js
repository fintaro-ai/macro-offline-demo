// Titelbild und Auswahl der Welten. Die Frage lautet nie „Wie alt bist du?“ oder „Wie viel kannst du?“, sondern „Womit kennst du dich aus?“
// Fünf Regale, zwei Tipps: Welten, Kachel. Die Kennung im Programm heißt überall noch „sicht“. Belege stehen in FORSCHUNG.md, Punkt 1.
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, el = V.el, R = V.sicht, body = document.body, wurzel = document.documentElement, breit = matchMedia('(min-width:1000px) and (min-height:600px)'), titel = () => body.classList.contains('title');
  // Je Welt: Zeichen (steht da, wenn das Bild fehlt), Alltagswort, ein Satz (höchstens 60 Zeichen), „Gut, wenn …“, Suchwörter mit den alten Namen.
  // Fehlt hier eine Welt, gelten ihr eigenes kennt und ihr eigener satz
  const KARTE = {
    zuschauen: ['screen', 'Fernsehen', 'Sieh KI-Kollegen live beim Arbeiten zu.', 'du erst mal nur schauen willst', 'tv bildschirm live zusehen'],
    nachrichten: ['halle', 'Handy-Chat', 'Schreib mit KI-Kollegen wie mit Bekannten.', 'du gern Nachrichten schreibst', 'schreiben messenger sms'],
    morgenblatt: ['book', 'Zeitung', 'Lies in drei Minuten, was war und was wartet.', 'du morgens gern liest', 'lesen nachrichten papier'],
    haus: ['home', 'Puppenhaus', 'Sieh, wer in welchem Zimmer woran arbeitet.', 'du sehen willst, wer was macht', 'zimmer raum'],
    schreibtisch: ['schreib', 'Ordner am PC', 'Post, Kalender und Ordner, wie du sie kennst.', 'du Ordner am Computer magst', 'computer windows ordner papierkorb'],
    satz: ['chat', 'Kurz\u00ADnachricht', 'Sag in einem Satz, was du brauchst.', 'du wenig Zeit hast', 'sms schnell'],
    tag: ['sonne', 'Karten\u00ADstapel', 'Geh deinen Tag durch, Karte für Karte.', 'du einen klaren Plan willst', 'karten morgen'],
    fern: ['hand', 'Bildschirm teilen', 'Sieh und steuere den Computer deiner KI.', 'du unterwegs bist', 'computer am handy steuern'],
    anruf: ['funk', 'Videoanruf', 'Rede mit deinem KI-Team, während es arbeitet.', 'du lieber redest als tippst', 'telefon besprechung ki-team anrufen'],
    tafel: ['werk', 'Zettel\u00ADwand', 'Jeder Auftrag ist ein Zettel, der weiterwandert.', 'du gern Ordnung hast', 'zettel tafel pinnwand'],
    wissen: ['wurzel', 'Lexikon', 'Frag etwas und sieh, woher die Antwort kommt.', 'du eine Antwort brauchst', 'frag deine firma buch'],
    lernen: ['pfeil', 'Sprachlern-App', 'Lern Macro in kurzen Übungen von zwei Minuten.', 'du Macro lernen willst', 'kurs üben schule'],
    rundflug: ['sound', 'Audio\u00ADführung', 'Folge einem Auftrag von der Mail bis zum Vertrag.', 'du zum ersten Mal hier bist', 'museum ein auftrag von a bis z'],
    einrichten: ['karton', 'Umzug', 'Pack acht Kartons aus, dann ist alles eingerichtet.', 'du Macro einrichten willst', 'macro einrichten kartons'],
    abteilungen: ['team', 'Wegweiser', 'Geh über den Flur und sieh, wer dich braucht.', 'du mehrere Teams führst', 'flur türen büroflur'],
    stories: ['weiter', 'Kurzvideos', 'Ansehen, entscheiden, weiter.', 'du nur eine Minute hast', 'kurz gezeigt video'],
    level: ['star', 'Levelspiel', 'Löse Aufgaben aus dem Alltag, Schritt für Schritt.', 'du beim Spielen lernst', 'üben mit aufgaben sterne etappe'],
    'briefing-a': ['mic', 'Autoradio', 'Hör kurz zu und entscheide mit einem Wort.', 'du lieber zuhörst', 'vor der abfahrt auto hören radio'],
    'briefing-b': ['post', 'Postmappe', 'Lies und unterschreib, was hinausgehen soll.', 'du vor dem Ja alles lesen willst', 'brief stift unterschreiben'],
    'briefing-c': ['tor', 'Schlüssel', 'Sieh, wer was entscheidet, und gib es weiter.', 'du Entscheidungen abgeben willst', 'schlüsselbrett synclogin anmeldung konten freigabe freigaben rechte'],
    bruecke: ['screen', 'Büro am PC', 'Macro groß im Bild, dazu deine nächste Frage.', 'du alles vor dir haben willst', 'kommandobrücke überblick'],
    buero: ['firma', 'Aufbau\u00ADspiel', 'Schau in jeden Raum und sprich mit deinen Leuten.', 'du durch die Firma gehen willst', 'raum haus 3d'],
    luft: ['flug', 'Flugreise', 'Flieg durch deine Firma über den Wolken.', 'du alles von oben sehen willst', 'luftfirma fliegen 3d'],
    leinwand: ['alle', 'Riesen-Pinnwand', 'Alles auf einem Tisch. Zuerst drei Dinge für heute.', 'du alles ausbreiten willst', 'große fläche unendlich leinwand'],
    landkarte: ['markt', 'Straßen\u00ADkarte', 'Deine Firma als Stadtplan mit dem Weg jedes Auftrags.', 'du einen Auftrag suchst', 'karte stadtplan'],
    eintauchen: ['suche', 'Lupe', 'Halte den Daumen, und du kommst immer näher.', 'du mit einem Daumen suchst', 'eintauchen zoom'],
    fensterraum: ['screen', 'Kino', 'Sieh, wer an welchem Bildschirm woran arbeitet.', 'du alle gleichzeitig sehen willst', 'fensterraum 3d'],
    miniatur: ['home', 'Modellhaus', 'Deine Firma als Modell. Gelb leuchtet, was dich braucht.', 'du sehen willst, wo es hakt', '3d modell'],
    kloetze: ['karton', 'Bauklötze', 'Jede erledigte Arbeit setzt einen Stein.', 'du sehen willst, was geschafft ist', '3d steine bauen'],
    comic: ['halle', 'Comicheft', 'Geh durchs Büro und frag, was gerade läuft.', 'du mit Leuten reden willst', 'zeichnung heft 3d'],
    brettspiel: ['star', 'Spieleabend', 'Jeder Auftrag ist eine Karte, jeder Schritt ein Feld.', 'du Zug um Zug vorgehen willst', '3d spiel würfel'],
    modellbahn: ['stand', 'Eisenbahn', 'Jede Anfrage ist ein Zug. Bei Rot bist du dran.', 'du einem Auftrag folgen willst', '3d zug bahn'],
    zeittunnel: ['uhr', 'Zeitreise', 'Zieh dich durch den Tag und sieh, was wann geschah.', 'du etwas verpasst hast', 'was heute war uhr rückblick'],
    sternbild: ['spark', 'Sterne', 'Frag etwas. Jeder Satz zeigt, wo er steht.', 'du einen Beleg brauchst', 'quelle beweis'],
  };
  const REGALE = [
    ['Zusehen und reden', 'zuschauen nachrichten anruf satz schreibtisch tafel wissen fern'],
    ['Der Morgen in fünf Minuten', 'tag morgenblatt stories briefing-a briefing-b briefing-c'],
    ['Deine Firma als kleine Welt', 'haus miniatur modellbahn kloetze brettspiel buero luft comic fensterraum'],
    ['Der große Überblick', 'bruecke abteilungen landkarte leinwand eintauchen sternbild zeittunnel'],
    ['Lernen und einrichten', 'lernen level rundflug einrichten'],
  ].map(([name, ids]) => ({ name, ids: ids.split(' ') }));
  const def = id => R.alle().find(d => d.id === id), regalVon = d => { const i = REGALE.findIndex(r => r.ids.includes(d.id)); return i >= 0 ? i : d.welt || d.gruppe === '3d' ? 2 : 0; };
  // Nur Welten, die im Paket sind. Neue, die hier niemand kennt, stehen am Ende ihres Regals
  const regale = () => REGALE.map((r, i) => ({ name: r.name, l: R.alle().filter(d => regalVon(d) === i).sort((a, b) => (r.ids.indexOf(a.id) + 1 || 99) - (r.ids.indexOf(b.id) + 1 || 99)) })).filter(r => r.l.length);
  const satzVon = d => (KARTE[d.id]?.[2] || d.satz).replace(/KI-(?=[KT])/g, 'KI-\u2060');
  R.satz = id => { const d = def(id); return d ? satzVon(d) : ''; };
  R.wie = id => KARTE[id]?.[1] || def(id)?.kennt || '';
  // Bild einer Welt: '' quadratisch, 'hoch' 600 × 1300, 'quer' 1280 × 800. Unbekannte Welten haben nur ihr eigenes
  R.bild = (id, form = '') => KARTE[id] ? `img/sicht/${id}${form ? '-' + form : ''}.webp` : def(id)?.bild || '';
  R.kachel = id => { const b = U.view === 'sicht' && document.querySelector(`#sheet label[for="sichtwahl-${id}"] img`), q = b && b.getBoundingClientRect(); return q && q.width > 2 && q.bottom > 0 && q.top < innerHeight && q.right > 0 && q.left < innerWidth ? b : null; };
  // Was jemand zuletzt offen hatte
  const merke = id => { S.set.zuletzt = [id, ...(S.set.zuletzt || []).filter(x => x !== id)].slice(0, 4); };
  const wechsle = R.wechsle; R.wechsle = (id, still, von) => { merke(id); return wechsle(id, still, von); };

  /* ---------- Titelbild ---------- */
  // Beim ersten Mal „Los geht es“, danach „Weiterspielen“ und klein darunter, wo man war
  const GO = document.querySelector('#go-voice span'), startwort = () => {
    if (!GO) return; const neu = !S.intro, z = $('ti-zuletzt') || el('small'); z.id = 'ti-zuletzt'; GO.textContent = neu ? 'Los geht es' : 'Weiterspielen'; if (neu || !R.def) z.remove(); else { z.textContent = `Zuletzt: ${R.def.name}`; GO.after(z); }
  };
  { const b = document.querySelector('.ti-bild img'), p = b?.parentElement; if (b) {
    const da = () => p.toggleAttribute('data-da', true); b.complete && b.naturalWidth ? da() : b.addEventListener('load', da, { once: true });
    // Wer Hell oder Dunkel fest gewählt hat, bekommt auch das passende Bild
    const licht = () => { const t = wurzel.dataset.theme; for (const s of p.querySelectorAll('source')) { const n = s.dataset.licht === 'nacht', quer = s.dataset.form === 'quer'; s.media = `${quer ? '(min-aspect-ratio:1/1)' : 'all'}${t ? n === (t === 'dark') ? '' : ' and (max-width:0px)' : n ? ' and (prefers-color-scheme:dark)' : ''}`; } };
    if (wurzel.dataset.theme) licht(); new MutationObserver(licht).observe(wurzel, { attributes: true, attributeFilter: ['data-theme'] }); } }
  // KIRA auf dem Titelbild: startet das Spiel mit Ton und drückt dann die Redetaste der Welt. Hat die Welt keine, bleibt es beim Start
  const redeLos = async () => {
    const go = $('go-voice'); if (go.disabled) return; if (U.view) U.close(); go.click();
    for (let i = 0; i < 40 && titel(); i++) await new Promise(r => setTimeout(r, 100)); await R.bereit;
    for (let i = 0; i < 20; i++) { const k = [...document.querySelectorAll('.rk')].find(e => !e.closest('#intro,#sheet') && !e.disabled && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 3); if (k && !titel()) return k.click(); await new Promise(r => setTimeout(r, 100)); }
  };
  const abfangen = e => { if (!titel() || !e.target.closest('.rk')) return; e.preventDefault(); e.stopImmediatePropagation(); redeLos(); };
  { const f = document.querySelector('.ti-fuss'); if (f) { const k = V.rede?.knopf?.({ text: 'Reden' }); if (k) f.append(k); f.addEventListener('click', abfangen, true); $('sheet').addEventListener('click', abfangen, true); } }
  // js/main.js setzt in #wahl die Taste „Schrift größer“ und daneben, was hier zurückkommt: die linke Taste im Fuß
  R.karten = () => {
    startwort(); const b = U.btn('', 'fuss-b links', () => { V.sfx.start(); V.sfx.tap(); R.blatt(); }); b.id = 'ti-welten'; b.append(U.ic('sicht'), el('span', '', 'Welten'));
    queueMicrotask(() => $('start-schrift')?.classList.add('fuss-b', 'rechts')); return b;
  };

  /* ---------- Weltenauswahl ---------- */
  const waehle = async (id, von) => {
    const start = titel(), da = await R.wechsle(id, false, von); if (U.view === 'sicht') U.close();
    if (da && start && titel()) $('go-quiet').click(); // Ohne „Los geht es“ startet nie Ton
  };
  const kachel = (d, hier) => {
    const l = el('label', 'wt-k'), i = el('input'), b = el('span', 'wt-b'), ok = R.kann(d.id), an = d.id === hier; i.type = 'radio'; i.name = 'sichtwahl'; i.value = d.id; i.id = `sichtwahl-${d.id}`; i.checked = an; i.disabled = !ok; l.htmlFor = i.id; if (an) l.dataset.hier = '';
    b.append(U.ic(KARTE[d.id]?.[0] || 'sicht')); const m = el('img'); m.alt = ''; m.width = m.height = 520; m.loading = 'lazy'; m.decoding = 'async'; m.onerror = () => m.remove(); m.src = R.bild(d.id); b.append(m);
    l.append(i, b, el('b', '', d.name), el('small', '', !ok ? 'Braucht 3D' : an ? 'Hier bist du' : R.wie(d.id))); return l;
  };
  const falte = t => t.toLowerCase().replace(/\u00AD/g, '').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Alle Wörter müssen vorkommen. Zuerst Welten, deren Name oder Alltagswort so beginnt
  const suche = q => {
    const w = falte(q).split(/[^a-z0-9]+/).filter(Boolean); if (!w.length) return null;
    return R.alle().map(d => { const k = KARTE[d.id], vorn = falte(`${d.name} ${R.wie(d.id)}`), alles = `${vorn} ${falte([d.satz, k?.[2], k?.[4], ...(V.redesaetze?.namen?.[d.id] || []), REGALE[regalVon(d)].name].filter(Boolean).join(' '))}`; return { d, p: !w.every(x => alles.includes(x)) ? 0 : w.every(x => (' ' + vorn).includes(' ' + x)) ? 3 : w.every(x => vorn.includes(x)) ? 2 : 1 }; }).filter(x => x.p).sort((a, b) => b.p - a.p).map(x => x.d);
  };
  const auswahl = () => {
    const hier = titel() && !S.intro ? '' : R.an, sheet = $('sheet'), schau = el('div', 'wt-schau'), text = el('div', 'wt-text'), h = el('p', 'wt-name'), s = el('p', 'wt-satz'), g = el('p', 'wt-gut'), bilder = [el('img'), el('img')]; let gezeigt = '', uhr = 0;
    for (const b of bilder) b.alt = ''; text.append(h, s, g); schau.append(...bilder, text);
    // Am Computer zeigt oben ein großes Bild, worauf man gerade zeigt. Nur eine Anzeige, keine Taste
    const zeig = id => {
      const d = def(id); if (!d || id === gezeigt || !breit.matches) return; gezeigt = id; h.textContent = d.name; s.textContent = satzVon(d); g.textContent = KARTE[id] ? `Gut, wenn ${KARTE[id][3]}.` : '';
      const neu = bilder.find(b => !b.hasAttribute('data-an')) || bilder[0], alt = bilder.find(b => b !== neu); neu.onload = () => { if (gezeigt !== id) return; neu.toggleAttribute('data-an', true); alt.removeAttribute('data-an'); }; neu.onerror = () => { neu.onerror = null; neu.src = R.bild(id); }; neu.src = R.bild(id, 'quer');
    };
    const bald = e => { const l = e.target.closest?.('.wt-k'); if (!l) return; clearTimeout(uhr); uhr = setTimeout(() => zeig(l.htmlFor.slice(10)), 110); };
    U.open('sicht', '#3b7fd0', b => {
      const such = el('div', 'wt-such'), feld = el('input'), reihen = el('div', 'wt-regale'), treffer = el('div', 'wt-treffer'), leer = el('p', 'wt-leer', 'Dazu gibt es noch keine Welt. Versuch ein anderes Wort, oder frag KIRA.');
      feld.type = 'search'; feld.id = 'wt-suche'; feld.placeholder = 'Zeitung, Karte, Chat'; feld.setAttribute('aria-label', 'Welt suchen'); feld.autocomplete = 'off'; feld.enterKeyHint = 'search'; such.append(U.ic('suche'), feld); treffer.hidden = leer.hidden = true; leer.setAttribute('role', 'status');
      treffer.setAttribute('role', 'group'); treffer.setAttribute('aria-label', 'Gefundene Welten');
      const lege = () => reihen.replaceChildren(...regale().map((r, n) => {
        const a = el('section', 'wt-r'), k = el('div', 'wt-rk'), t = el('h3', '', r.name), alle = U.btn(`Alle ${r.l.length}`, 'wt-alle', () => { V.sfx.tap(); const auf = a.toggleAttribute('data-auf'); alle.textContent = auf ? 'Weniger' : `Alle ${r.l.length}`; alle.setAttribute('aria-expanded', auf); }), q = el('div', 'wt-q');
        t.id = `regal-${n + 1}`; alle.id = `regal-${n + 1}-alle`; alle.setAttribute('aria-expanded', 'false'); alle.setAttribute('aria-describedby', t.id); q.setAttribute('role', 'group'); q.setAttribute('aria-labelledby', t.id); q.append(...r.l.map(d => kachel(d, hier))); k.append(t, alle); a.append(k, q); return a;
      }));
      feld.oninput = () => { const l = suche(feld.value); /* Jede Welt steht nur einmal da, sonst träfe KIRA die falsche Kachel */ if (l) { reihen.replaceChildren(); treffer.replaceChildren(...l.map(d => kachel(d, hier))); } else { treffer.replaceChildren(); lege(); } reihen.hidden = !!l; treffer.hidden = !l?.length; leer.hidden = !l || !!l.length; if (l?.length) zeig(l[0].id); };
      feld.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const e1 = treffer.querySelector('input:enabled'); if (e1 && !treffer.hidden) e1.click(); else feld.blur(); } else if (e.key === 'Escape' && feld.value) { e.preventDefault(); e.stopPropagation(); feld.value = ''; feld.oninput(); } };
      lege(); b.append(such, reihen, treffer, leer);
      b.addEventListener('change', e => { if (e.target.type === 'radio') { V.sfx.tap(); waehle(e.target.value, e.target.parentElement.querySelector('img')); } });
      // Wer die Welt antippt, in der er ist, will dorthin zurück
      b.addEventListener('click', e => { if (e.target.type === 'radio' && e.target.value === hier) { V.sfx.tap(); waehle(hier, e.target.parentElement.querySelector('img')); } });
      b.addEventListener('pointerover', e => e.pointerType === 'mouse' && bald(e)); b.addEventListener('focusin', bald);
      // Pfeiltasten wandern nur, die Eingabetaste öffnet. Links und rechts im Regal, hoch und runter zum nächsten
      b.addEventListener('keydown', e => {
        if (e.target.type !== 'radio') return; if (e.key === 'Enter') { e.preventDefault(); return e.target.click(); } const da = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key]; if (!da) return; e.preventDefault();
        const reihe = e.target.closest('.wt-q,.wt-treffer'), alle = x => [...x.querySelectorAll('input:enabled')], l = alle(reihe), i = l.indexOf(e.target); let ziel = l[i + da];
        if (Math.abs(da) === 2) { const m = e.target.parentElement.getBoundingClientRect(), mitte = q => q.left + q.width / 2, nah = alle(b).map(x => [x, x.parentElement.getBoundingClientRect()]).filter(([, q]) => da > 0 ? q.top > m.top + 20 : q.top < m.top - 20); const zeile = nah.length && (da > 0 ? Math.min : Math.max)(...nah.map(([, q]) => q.top)); ziel = nah.filter(([, q]) => Math.abs(q.top - zeile) < 40).sort((x, y) => Math.abs(mitte(x[1]) - mitte(m)) - Math.abs(mitte(y[1]) - mitte(m)))[0]?.[0]; }
        if (ziel) { ziel.focus({ preventScroll: true }); ziel.parentElement.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      });
    }, { title: 'Welten', sub: 'Womit kennst du dich aus?', leave: () => { clearTimeout(uhr); breit.removeEventListener('change', platz); } });
    // Am Computer bleibt der Kopf stehen und liegt auf dem großen Bild. Am Handy rollt er mit, sonst bliebe für die Regale zu wenig Platz
    const kopf = sheet.querySelector('header'), inhalt = sheet.querySelector('.body'), such = sheet.querySelector('.wt-such'); function platz() { if (breit.matches) { sheet.prepend(schau, kopf); kopf.append(such); zeig(gezeigt || hier || 'zuschauen'); } else { schau.remove(); inhalt.prepend(kopf, such); } }
    platz(); breit.addEventListener('change', platz);
    // Das Regal mit „Hier bist du“ steht beim Öffnen im Bild
    const k = hier && sheet.querySelector(`label[for="sichtwahl-${hier}"]`); if (k) { const r = k.closest('.wt-r'), q = k.parentElement; q.scrollLeft = k.offsetLeft - q.offsetLeft - (q.clientWidth - k.offsetWidth) / 2; const y = r.getBoundingClientRect(), f = inhalt.getBoundingClientRect(); if (y.bottom > f.bottom - 8) inhalt.scrollTop = y.top - f.top - Math.max(8, (f.height - y.height) / 2); }
  };
  const aussehen = () => U.open('aussehen', '#3b7fd0', b => b.append(el('h3', '', 'Schriftgröße'), V.schrift.wahl(), el('h3', '', 'Farben'), V.thema.wahl(), el('h3', '', 'So sehen KI-Kollegen aus'), V.avatar.wahl(() => { if (R.def?.gruppe && R.def.gruppe !== 'welt') R.frisch(); })), { title: 'Aussehen', sub: 'Schrift, Farben und Figuren' });
  R.blatt = r => r === 'farbe' ? aussehen() : auswahl();
}
