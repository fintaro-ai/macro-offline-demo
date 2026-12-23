// Spielfreude: nur Inhalte. Tagesziele, Stufen, 20 Abzeichen mit Bild, leichte Handgriffe zum Anfangen. Das Verhalten steht in js/spiel.js.
// Grundsatz: Gezählt wird, was bei der Arbeit hilft. Nie Anwesenheit, nie Tempo, nie ein Vergleich mit anderen Menschen.
{
  // Farben der Zeichnungen: ein Weiß, eine Tinte, KIRA-Gelb, helles Gelb. Dieselbe Strichstärke überall, damit alle Bilder zusammengehören
  const W = '#fff', T = '#272f3c', G = '#ffae00', H = '#ffd873', strich = `stroke="${T}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`, linie = (d, f = T, b = 3.2) => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${b}" stroke-linecap="round" stroke-linejoin="round"/>`, form = (d, f = W) => `<path d="${d}" fill="${f}" ${strich}/>`, kreis = (x, y, r, f = W) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${strich}/>`, punkt = (x, y, r = 2.4, f = T) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`, kasten = (x, y, b, h, r = 4, f = W) => `<rect x="${x}" y="${y}" width="${b}" height="${h}" rx="${r}" fill="${f}" ${strich}/>`;
  const robo = (x, y, k = 1, f = W) => `<g transform="translate(${x} ${y}) scale(${k})">${linie('M0-15v-6')}${punkt(0, -22.5, 3.4, G)}${kasten(-15, -15, 30, 25, 9, f)}<rect x="-10" y="-9" width="20" height="12" rx="6" fill="${T}"/>${punkt(-4.5, -3, 2.2, H)}${punkt(4.5, -3, 2.2, H)}</g>`;
  const haken = (x, y, k = 1, f = T) => linie(`M${x - 5 * k} ${y}l${3.6 * k} ${3.8 * k} ${6.6 * k}-${7.6 * k}`, f, 3.6), stern = (x, y, r, f = G) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .48 : r; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; } return form(d + 'z', f); };

  V.spieldaten = {
    // ---------- Zeichnungen, alle in einem Feld von 96 × 96, der Inhalt liegt in einer Wabe um die Mitte ----------
    zeichen: {
      flieger: form('M22 49 73 27 61 70 46 58z') + linie('M73 27 46 58v14l8-8'),
      fuenf: [[48, 31, '#4757b8'], [30, 44, '#d08a12'], [66, 44, '#2f72c4'], [37, 64, '#1f8a5b'], [59, 64, '#b0468a']].map(([x, y, f]) => `<circle cx="${x}" cy="${y}" r="9.6" fill="${f}" stroke="${W}" stroke-width="3"/>${punkt(x - 3.4, y - .5, 1.8, W)}${punkt(x + 3.4, y - .5, 1.8, W)}`).join(''),
      zwei: robo(60, 45, .86, H) + robo(37, 57, .98),
      stapel: kasten(27, 56, 36, 12, 3, H) + kasten(30, 45, 36, 12, 3) + kasten(27, 34, 36, 12, 3) + kreis(64, 34, 10.5, G) + haken(64, 34.6, .95),
      frage: form('M33 26h30q9 0 9 9v16q0 9-9 9H51L40 71V60h-7q-9 0-9-9V35q0-9 9-9z') + linie('M42 38.500q0-6 6-6t6 5.500q0 3.500-3.500 5T48 48', T, 4) + punkt(48, 54, 2.7),
      hand: `<g stroke-linecap="round" stroke-linejoin="round" fill="none"><g stroke="${T}" stroke-width="12.500"><path d="M37 54V38M45 52V31M53 52V31M61 54V38M61 62l9-9"/><path d="M40 60h18v6H42z" stroke-width="16"/></g><g stroke="${W}" stroke-width="6"><path d="M37 54V38M45 52V31M53 52V31M61 54V38M61 62l9-9"/><path d="M40 60h18v6H42z" stroke-width="10" fill="${W}"/></g></g>`,
      aufgang: linie('M48 22v8M27 31l5.500 5.500M69 31l-5.500 5.500M20 50h8M68 50h8', G, 4.4) + form('M31 60a17 17 0 0 1 34 0z', G) + linie('M22 60h52M32 69h32'),
      zurueck: `<path d="M31 38a21 21 0 1 1-3 15" fill="none" stroke="${T}" stroke-width="12" stroke-linecap="round"/><path d="M31 38a21 21 0 1 1-3 15" fill="none" stroke="${W}" stroke-width="5.600" stroke-linecap="round"/>` + form('M24 25l2 18 16-6z', G) + linie('M49 39v11l8 5', T, 4.6),
      zeiger: linie('M32 32l-5-5M41 27v-7M28 41h-6.500', G, 4.4) + form('M37 36 70 50 56 55.500 50 70z') + linie('M57.500 57.500l9 9.500', T, 8) + linie('M57 57l9.500 10', W, 2.4),
      lenkrad: `<circle cx="48" cy="49" r="20" fill="none" stroke="${T}" stroke-width="12"/><circle cx="48" cy="49" r="20" fill="none" stroke="${W}" stroke-width="5.600"/>` + linie('M30 46l12 2M66 46l-12 2M48 55v12', T, 9) + linie('M31 46.200l11 1.800M65 46.200 54 48M48 55v12', W, 3) + kreis(48, 49, 7, G),
      brief: kasten(24, 33, 48, 33, 5) + linie('M26 37l22 16 22-16') + kreis(66, 63, 9.5, G) + haken(66, 63.6, .85),
      haus: form('M30 48v20h36V48') + form('M23 49 48 27l25 22z', G) + kasten(43, 55, 10, 13, 2, H) + linie('M36 55v5M60 55v5', T, 4),
      platz: kasten(31, 28, 34, 24, 4) + linie('M48 52v7M40 59h16M22 64h52M29 64v9M67 64v9') + haken(48, 40.500, 1.15, G),
      dazu: robo(43, 56, 1.18) + kreis(67, 36, 10.5, G) + linie('M67 31v10M62 36h10', T, 3.6),
      messer: `<path d="M27 61a21 21 0 1 1 42 0" fill="none" stroke="${T}" stroke-width="13" stroke-linecap="round"/><path d="M27 61a21 21 0 1 1 42 0" fill="none" stroke="${W}" stroke-width="6.600" stroke-linecap="round"/><path d="M27 61a21 21 0 0 1 31.500-18.200" fill="none" stroke="${G}" stroke-width="6.600" stroke-linecap="round"/>` + linie('M48 61l9-13', T, 4.4) + kreis(48, 61, 4.6),
      liste: kasten(28, 25, 34, 46, 5) + linie('M36 36h18M36 45h18M36 54h9', T, 3.4) + stern(62, 60, 12.5),
      zeigen: kasten(24, 28, 46, 31, 5) + linie('M47 59v8M37 68h20') + form('M41 37l14 6.500-14 6.500z', G),
      reden: form('M31 27h24q8 0 8 8v9q0 8-8 8H41l-9 8v-8h-1q-8 0-8-8v-9q0-8 8-8z') + form('M50 45h15q8 0 8 8v6q0 8-8 8h-1v7l-8-7h-6q-8 0-8-8v-6q0-8 8-8z', G) + punkt(35, 40) + punkt(43, 40) + punkt(51, 40),
      pflanze: linie('M48 58V40', T, 4) + form('M48 44q-17 1-18-14 17-1 18 14z') + form('M48 38q0-14 17-15 0 15-17 15z', H) + form('M35 57h26l-3.500 14h-19z', G),
      glas: form('M33 40q-6 4-6 12v10q0 9 9 9h24q9 0 9-9V52q0-8-6-12z') + `<path d="M29.500 52.500q9 5 18.500 0t18.500 0V62q0 6.500-6.500 6.500H36q-6.500 0-6.500-6.500z" fill="${G}"/>` + kasten(32, 29, 32, 10, 4, H) + form('M48 51.500l6.200 3.600v7.200L48 65.900l-6.200-3.600v-7.200z', W),
      tasse: form('M30 38h30v18q0 11-11 11h-8q-11 0-11-11z') + linie('M60 43h4q6 0 6 6.500T64 56h-4') + linie('M39 31q-3-4 0-8M50 31q-3-4 0-8', T, 3),
      stufe: form('M26 68V56h15V45h15V34h15v34z') + linie('M30 46 50 26M50 26h-9M50 26v9', G, 4.6),
    },

    // ---------- Drei Tagesziele. Immer dieselben drei, weil sie die drei Handgriffe sind, aus denen ein Tag mit Macro besteht: entscheiden, abgeben, selbst machen ----------
    ziele: [
      { id: 'auftrag', text: 'Einem KI-Kollegen etwas auftragen', fertig: 'Auftrag gegeben', zeichen: 'flieger', zaehlt: ['auftrag'] },
      { id: 'frage', text: 'Eine Frage beantworten', fertig: 'Frage beantwortet', zeichen: 'frage', zaehlt: ['frage', 'budget'] },
      { id: 'selbst', text: 'Eine Sache in Macro selbst machen', fertig: 'Selbst gemacht', zeichen: 'zeiger', zaehlt: ['selbst', 'mail', 'aufgabe', 'termin', 'lektion', 'eingerichtet', 'einrichten'] },
    ],

    // ---------- Stufen mit Namen, wie man sie im Betrieb sagt. Sie sperren nichts. Jede neue Stufe zeigt genau eine Sache, die jetzt Zeit spart ----------
    stufen: [
      { name: 'Neu hier' },
      { name: 'Kennt den Kaffee', tipp: 'Eine Suche findet Kunden, Chats und Dateien.', fn: 'wurzel-neu-schnellsuche' },
      { name: 'Eingearbeitet', tipp: 'Offene Mails kommen von selbst wieder nach oben.', fn: 'post-mail-followup' },
      { name: 'Findet alles', tipp: 'Aus einer Chatnachricht wird mit einem Klick eine Aufgabe.', fn: 'halle-neu-aufgabe' },
      { name: 'Packt mit an', tipp: 'Kunden suchen sich ihren Termin selbst aus.', fn: 'uhr-booking-links' },
      { name: 'Hat den Überblick', tipp: 'Die KI fasst zusammen, was du verpasst hast.', fn: 'halle-activity-recap' },
      { name: 'Kennt alle Wege', tipp: 'Deine eigene Liste ist mit einem Klick offen.', fn: 'werk-saved-views' },
      { name: 'Zeigt es anderen', tipp: 'Schreib einmal auf, wie etwas geht. Die KI hält sich daran.', fn: 'halla-skills' },
      { name: 'Rechte Hand', tipp: 'Was jede Woche gleich ist, läuft von allein.', fn: 'uhr-routines' },
      { name: 'Gute Seele', tipp: 'Bau dir einen KI-Kollegen, der genau zu dir passt.', fn: 'halla-agent-personas' },
    ],

    // ---------- 20 Abzeichen in fünf Reihen. Jedes steht für etwas, das im Alltag hilft: tun (so geht es), satz (geschafft), warum (was es bringt) ----------
    // wert: was gezählt wird (js/spiel.js, WERT), von: wie oft, geh: wohin der Knopf führt
    gruppen: [
      { id: 'ki', name: 'Abgeben', farbe: '#3f6fd1' }, { id: 'kopf', name: 'Entscheiden und nachsehen', farbe: '#cf5230' }, { id: 'selbst', name: 'Selbst machen', farbe: '#1f8a5b' }, { id: 'platz', name: 'Einrichten', farbe: '#7a57c2' }, { id: 'alle', name: 'Gemeinsam', farbe: '#b0468a' },
    ],
    abzeichen: [
      { id: 'erster', gruppe: 'ki', name: 'Erster Auftrag', zeichen: 'flieger', wert: 'auftrag', von: 1, geh: 'auftrag', tun: 'Trag einem KI-Kollegen etwas auf. Ein Satz genügt.', satz: 'Du hast zum ersten Mal etwas abgegeben.', warum: 'Wer einmal abgegeben hat, weiß, wie leicht es geht.' },
      { id: 'alle', gruppe: 'ki', name: 'Alle fünf kennen', zeichen: 'fuenf', wert: 'kollegen', von: 5, geh: 'kollege', tun: 'Gib jedem der fünf KI-Kollegen einmal etwas zu tun.', satz: 'Jeder der fünf hatte schon Arbeit von dir.', warum: 'Dann weißt du, wer was am besten kann.' },
      { id: 'zwei', gruppe: 'ki', name: 'Zwei auf einmal', zeichen: 'zwei', wert: 'zwei', von: 1, geh: 'auftrag', tun: 'Gib zwei KI-Kollegen etwas, während beide arbeiten.', satz: 'Zwei haben gleichzeitig für dich gearbeitet.', warum: 'Du musst nicht warten, bis einer fertig ist.' },
      { id: 'zehn', gruppe: 'ki', name: 'Zehn vom Tisch', zeichen: 'stapel', wert: 'fertig', von: 10, geh: 'auftrag', tun: 'Lass zehn Aufträge fertig werden.', satz: 'Zehn deiner Aufträge sind erledigt.', warum: 'Abgeben ist jetzt Gewohnheit.' },
      { id: 'frage', gruppe: 'kopf', name: 'Dein Wort zählt', zeichen: 'frage', wert: 'frage', von: 1, geh: 'frage', tun: 'Beantworte die Frage eines KI-Kollegen.', satz: 'Du hast eine Frage beantwortet.', warum: 'Bei wichtigen Schritten wartet er auf dein Ja.' },
      { id: 'nein', gruppe: 'kopf', name: 'Nein ist auch gut', zeichen: 'hand', wert: 'nein', von: 1, geh: 'frage', tun: 'Sag einmal Nein, wenn dir etwas nicht passt.', satz: 'Du hast Nein gesagt, und es blieb, wie es war.', warum: 'Ein Nein kostet nichts. Du behältst die Hand darauf.' },
      { id: 'runde', gruppe: 'kopf', name: 'Morgen\u00adrunde', zeichen: 'aufgang', wert: 'runde', von: 1, geh: 'runde', tun: 'Entscheide alle Punkte einer Morgenrunde.', satz: 'Alle Punkte eines Morgens sind entschieden.', warum: 'Ein paar kurze Antworten, und alle können loslegen.' },
      { id: 'rueckblick', gruppe: 'kopf', name: 'Zurück\u00adgespult', zeichen: 'zurueck', wert: 'rueckblick', von: 1, geh: 'rueckblick', tun: 'Spul beim Zuschauen einmal zurück.', satz: 'Du hast nachgesehen, was vorher war.', warum: 'Du musst nicht dabei sein. Alles lässt sich nachsehen.' },
      { id: 'hand', gruppe: 'selbst', name: 'Erster Handgriff', zeichen: 'zeiger', wert: 'hand', von: 1, geh: 'selbst', tun: 'Mach eine Sache in Macro selbst.', satz: 'Du hast etwas in Macro selbst gemacht.', warum: 'Was du einmal selbst geklickt hast, findest du wieder.' },
      { id: 'uebernommen', gruppe: 'selbst', name: 'Selbst ans Steuer', zeichen: 'lenkrad', wert: 'uebernommen', von: 1, geh: 'uebernimm', tun: 'Übernimm die Arbeit eines KI-Kollegen und mach sie fertig.', satz: 'Du hast übernommen und es selbst fertig gemacht.', warum: 'Du kannst jederzeit eingreifen.' },
      { id: 'post', gruppe: 'selbst', name: 'Post im Griff', zeichen: 'brief', wert: 'post', von: 3, geh: 'post', tun: 'Mach drei verschiedene Handgriffe im Postfach.', satz: 'Drei Handgriffe im Postfach sitzen.', warum: 'Im Postfach sparst du jeden Tag Zeit.' },
      { id: 'haus', gruppe: 'selbst', name: 'Einmal durchs Haus', zeichen: 'haus', wert: 'haeuser', von: 5, geh: 'haus', tun: 'Probier in fünf Bereichen von Macro etwas aus.', satz: 'Du warst in fünf Bereichen von Macro.', warum: 'Dann weißt du, wo was liegt.' },
      { id: 'platz', gruppe: 'platz', name: 'Mein Platz', zeichen: 'platz', wert: 'platz', von: 3, geh: 'platz', tun: 'Stell drei Dinge so ein, wie du sie magst.', satz: 'Dein Platz ist so, wie du ihn magst.', warum: 'Einmal eingerichtet, sparst du dir jeden Tag Wege.' },
      { id: 'verstaerkung', gruppe: 'platz', name: 'Ver\u00adstärkung', zeichen: 'dazu', wert: 'verstaerkung', von: 1, geh: 'einstellen', tun: 'Stell einen eigenen KI-Kollegen ein.', satz: 'Dein Team hat Verstärkung.', warum: 'Er übernimmt, was du schon einmal selbst gemacht hast.' },
      { id: 'budget', gruppe: 'platz', name: 'Budget im Blick', zeichen: 'messer', wert: 'budget', von: 1, geh: 'budget', tun: 'Entscheide einmal, wie viel ein KI-Kollege heute schaffen darf.', satz: 'Du hast über ein Budget entschieden.', warum: 'So weißt du immer, was die KI verbraucht.' },
      { id: 'wunsch', gruppe: 'platz', name: 'Das wollen wir', zeichen: 'liste', wert: 'wunsch', von: 3, geh: 'wunsch', tun: 'Merk drei Funktionen für deine eigene Firma vor.', satz: 'Drei Wünsche für deine Firma stehen fest.', warum: 'So wird aus Probieren ein Plan.' },
      { id: 'gezeigt', gruppe: 'alle', name: 'Etwas gezeigt', zeichen: 'zeigen', wert: 'gezeigt', von: 1, geh: 'zeigen', tun: 'Zeig jemandem deinen Bildschirm oder teil etwas.', satz: 'Jemand konnte dir über die Schulter schauen.', warum: 'Zeigen geht schneller als erklären.' },
      { id: 'gefragt', gruppe: 'alle', name: 'Gut gefragt', zeichen: 'reden', wert: 'gefragt', von: 3, geh: 'reden', tun: 'Stell drei Fragen, getippt oder gesprochen.', satz: 'Du hast drei Fragen gestellt.', warum: 'Fragen geht schneller als suchen.' },
      { id: 'tage', gruppe: 'alle', name: 'Gute Gewohn\u00adheit', zeichen: 'pflanze', wert: 'tage', von: 5, tun: 'Schaff an fünf Arbeitstagen etwas. Pausen sind erlaubt.', satz: 'An fünf Arbeitstagen hast du etwas geschafft.', warum: 'Nach ein paar Tagen geht es von allein.' },
      { id: 'wabe', gruppe: 'alle', name: 'Volle Wabe', zeichen: 'glas', wert: 'wabe', von: 1, tun: 'Füllt gemeinsam eine ganze Wabe.', satz: 'Die ganze Firma hat eine Wabe gefüllt.', warum: 'Macro hilft am meisten, wenn alle mitmachen.' },
    ],

    // Handgriffe zum Anfangen, die kürzesten zuerst. Alle gibt es schon in Macro
    leicht: ['schreib-pdf-search', 'halle-neu-macro-fragen', 'funk-neu-kundenanrufe', 'wurzel-neu-schnellsuche', 'post-mail-schedule', 'funk-call-transcript', 'halle-neu-aufgabe', 'uhr-neu-abwesend', 'post-mail-followup', 'funk-neu-rueckruf', 'post-neu-mail-aufgabe', 'halle-activity-recap', 'schreib-trash-restore', 'uhr-calendar-events', 'markt-crm-records', 'werk-tasks', 'schreib-spreadsheets', 'tor-sharing'],
    // Was als „eingerichtet“ zählt: einmal einstellen, jeden Tag etwas davon haben
    einrichten: ['uhr-neu-abwesend', 'werft-neu-dunkelmodus', 'halle-mute-snooze', 'halle-favorites-pins', 'uhr-neu-arbeitszeiten', 'post-mailboxes', 'kraft-default-model', 'werft-appearance', 'halle-smart-tags', 'halle-snippets', 'uhr-booking-links', 'werk-saved-views', 'werft-connected-apps', 'tor-team-members', 'tor-neu-linkstandard', 'tor-neu-einladeregeln', 'post-crm-mail-privacy', 'halla-memory'],
  };
}
