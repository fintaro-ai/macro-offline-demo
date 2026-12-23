// Leben im Büro: Bedürfnisse, Stimmung, eigene Entscheidungen, Gespräche, Tagesablauf, Gedankenblasen. Nur Rechnen, keine Grafik.
// Klassisches Skript, legt V.Life an. Selbsttest: node sims-leben.js
// Grundsatz: Eine Funktion wirkt hier nur, wenn sie im Katalog den Stand "da" hat UND gelernt ist. Alles andere wirkt mit null.
// Alle Zahlen sind Spielregeln und keine Messwerte. Es gibt absichtlich keine Ausgabe in Stunden, Euro oder Prozent Leistung.
(function (G) {
  const V = G.V = G.V || {};
  const N = ['blick', 'ruhe', 'tempo', 'wir'];
  const NAME = { blick: 'Überblick', ruhe: 'Ruhe', tempo: 'Vorankommen', wir: 'Miteinander' };
  const FRAGE = { blick: 'Weiß ich, was anliegt und wo es steht?', ruhe: 'Kann ich am Stück arbeiten?', tempo: 'Geht es weiter, oder hänge ich fest?', wir: 'Habe ich heute mit jemandem geredet?' };

  // Alle Stellschrauben. Zeit in Spielminuten (kurz Min). Bei Tempo 1 vergehen 2 Min je echter Sekunde, der Tag dauert also 5 echte Minuten.
  const R = {
    rate: 2, tick: .5, auf: 480, zu: 1080, nacht: 12, laufen: 4.6,
    zerfall: { blick: .13, ruhe: .16, tempo: .15, wir: .12 },   // Punkte je Min, bevor Funktionen und Eigenart greifen
    papier: 1.15,                                               // Abteilung ohne Macro: alles zerrinnt schneller
    bremse: .6,                                                 // volle Abdeckung bremst den Zerfall um höchstens 60 %
    grund: { blick: 52, ruhe: 60, tempo: 55, wir: 78 },         // so weit kommt man ohne jede Funktion (der Deckel)
    satt: 11, fern: .35,                                        // Abdeckung = 1 - e^(-Summe/satt); Funktionen anderer Abteilungen zählen zu 35 %
    kurve: [[0, 1], [20, .86], [40, .52], [60, .22], [80, .06], [100, 0]], // Dringlichkeit eines Bedürfnisses
    not: 25, nah: 60, kante: .65, beste: 3, bunt: .2,           // Notfach, Wegabzug, was neben dem Besten mitspielt, Anteil bunter Entscheidungen
    satz: .7, sitz: .5, vergiss: 60,                            // Wiederholung wird um 70 % unattraktiver (Schreibtisch 50 %) und erholt sich über 60 Min
    vorfall: 150, vorfallPause: 70, mild: .25, wunsch: 300, dank: 18,
    stufen: [['fluss', 82], ['gut', 64], ['geht', 46], ['zaeh', 30], ['fest', 0]], traege: 16, halt: 3,
    blasen: 3, blasePause: 14,                                  // sichtbare Blasen im ganzen Haus, Pause je Person in echten Sekunden
  };
  const STUFE = { fluss: ['im Fluss', '#5df2d6'], gut: ['gut gelaunt', '#9be86f'], geht: ['geht so', '#ffd35c'], zaeh: ['zäh', '#ff9f50'], fest: ['festgefahren', '#ff6a5c'] };

  // Was man tun kann. d = Dauer in Min, je = Punkte je Min, lust = Grundwert, damit auch zufriedene Leute arbeiten, plaudern und Kaffee holen
  const TUN = {
    tisch:    { d: [40, 70], je: { tempo: .46, blick: .1, ruhe: .12, wir: -.04 }, lust: .34, pose: 'tippen', name: 'arbeitet am Platz' },
    tafel:    { d: [22, 36], je: { blick: .75, tempo: .34 }, lust: .16, pose: 'zeigen', macro: 1, name: 'arbeitet in Macro' },
    kaffee:   { d: [12, 20], je: { ruhe: .95, wir: .35 }, lust: .13, pose: 'trinken', name: 'holt Kaffee' },
    terrasse: { d: [22, 34], je: { ruhe: 1.05, wir: .2 }, lust: .06, pose: 'sitzen', name: 'sitzt auf der Terrasse' },
    kollege:  { d: [14, 24], je: { wir: 1.35, blick: .55 }, lust: .1, pose: 'reden', name: 'spricht mit jemandem' },
    server:   { d: [10, 16], je: { blick: 1.3, tempo: .5 }, lust: .07, pose: 'fragen', name: 'fragt KIRA' },
  };
  // Tagesablauf: ab wann (Min seit Mitternacht), Name, Vorlieben zu dieser Zeit
  const PHASEN = [
    [480, 'ankommen', { kaffee: 1.7, kollege: 1.2, tisch: .8, terrasse: .3 }], [540, 'vormittag', { tisch: 1.3, tafel: 1.3, kaffee: .8, terrasse: .4 }], [720, 'mittag', { terrasse: 2.4, kaffee: 1.2, tisch: .45, tafel: .5 }],
    [780, 'nachmittag', { tisch: 1.15, tafel: 1.15, kaffee: 1.1, terrasse: .8 }], [990, 'ausklang', { kollege: 1.4, server: 1.2, tisch: .9, terrasse: 1.1 }],
  ];
  // Eigenart je Person: hoch = dieses Bedürfnis ist ihr wichtiger und lässt schneller nach. mag = Lieblingsorte
  const ART = {
    clara: { wir: 1.3, mag: { kollege: 1.3 } }, jonas: { wir: 1.4, ruhe: .8, mag: { kaffee: 1.3, kollege: 1.2 } }, tobias: { ruhe: .8, tempo: .9 }, sophie: { tempo: 1.35, mag: { kaffee: 1.2 } }, miriam: { blick: 1.15, wir: 1.15 },
    lukas: { blick: 1.3, mag: { tafel: 1.3 } }, anna: { ruhe: 1.2, blick: 1.2, wir: .75 }, elif: { wir: 1.25, mag: { kollege: 1.2 } }, katharina: { ruhe: 1.2, mag: { terrasse: 1.4 } }, felix: { blick: 1.2, mag: { server: 1.6 } },
    paul: { ruhe: 1.1, wir: .8, mag: { terrasse: 1.3 } }, david: { ruhe: 1.35, mag: { kaffee: 1.2 } }, max: { ruhe: 1.15, tempo: .9, mag: { server: 1.4 } },
  };

  // Welche Funktion welchem Bedürfnis hilft (id:Gewicht 1 bis 3). Genau eines je Funktion, damit man es erklären kann.
  const HILFT = {
    blick: 'markt-finance-dashboard:2 halle-neu-threads:1 funk-neu-kundenanrufe:1 schreib-neu-dateifilter:1 wurzel-neu-schnellsuche:2 geld-neu-beleg:1 geld-neu-forderungen:2 geld-neu-liquiditaet:2 werk-task-board-timeline:1 halla-winstream:1 halle-smart-tags:1 halle-activity-recap:2 halle-favorites-pins:1 post-mailboxes:1 post-mail-attachment-doc:1 post-mail-followup:2 post-mail-read-receipts:1 post-crm-mail-privacy:1 markt-databases:2 markt-crm-records:2 markt-crm-pipelines:2 markt-crm-merge:1 markt-imports:1 uhr-calendar-events:2 uhr-day-list:2 uhr-time-reports:1 uhr-calendar-call-layer:1 werk-tasks:3 werk-initiatives:2 werk-task-dependencies:2 werk-saved-views:2 werk-task-standard:1 werk-inbox:2 werk-queue:1 werk-module-overview:1 funk-call-transcript:2 schreib-drive-folders:2 schreib-pdf-search:1 schreib-doc-versions:2 schreib-tags-properties:1 schreib-live-queries:2 wurzel-trampolin-navigation:2 wurzel-search-operators:2 wurzel-schluessel-katalog:1 wurzel-fundstellen:2 wurzel-schichten-modell:1 wurzel-semantisches-erinnern:2 wurzel-backlinks:1 wurzel-entscheidungs-ledger:2 werft-github-prs:1 werft-task-short-id:1 kraft-agent-laeufe:2 kraft-credit-alarm:1 wurzel-brain-update-hint:1',
    ruhe: 'halle-neu-macro-fragen:2 funk-neu-freigabe:1 uhr-neu-abwesend:2 uhr-neu-arbeitszeiten:1 tor-neu-linkstandard:1 tor-neu-einladeregeln:1 werft-neu-dunkelmodus:1 werft-oberflaeche-theme:1 halle-notifications-ping:2 halle-mute-snooze:3 halle-web-push:1 post-mail-triage:3 post-mail-schedule:1 post-draft-review:1 uhr-booking-manage:1 funk-mic-setup:1 funk-open-room:1 wurzel-brain-faq:2 wurzel-fehlerbilder:1 wurzel-review-verfall:1 wurzel-brain-check:1 wurzel-brain-doctor:1 halla-agent-approvals:2 tor-password-vault:2 tor-secret-maskierung:1 tor-privater-bereich:1 tor-vertrauliche-workspaces:1 tor-perspektive-je-login:1 tor-einreichen-sichtbarkeit:1 schreib-trash-restore:1 kraft-default-model:1',
    tempo: 'halle-neu-aufgabe:2 post-neu-macro-fragen:2 post-neu-mail-aufgabe:2 markt-neu-vertrag:2 halla-neu-dokument:1 kraft-neu-guthaben:1 halle-ai-chat:2 halle-suggestions:1 halle-live-dictation:2 halle-snippets:1 post-mail-drafts-ai:2 post-mail-forward:1 markt-forms:1 uhr-team-free-time:2 uhr-time-timer:1 uhr-booking-links:2 uhr-routines:3 uhr-planned-sessions:1 uhr-ablaeufe-rhythmus:2 werk-duplicate-detection:2 werk-agent-assignment:3 werk-templates:2 werk-receipts:1 werk-pipelines:1 funk-call-shortcuts:1 funk-call-zoom:1 schreib-documents:2 schreib-ai-editing:2 schreib-spreadsheets:1 schreib-presentations:1 schreib-word-editor:1 schreib-mermaid-diagrams:1 schreib-artifacts:1 schreib-image-generation:1 schreib-zip-folder-upload:1 schreib-design-files:1 wurzel-brain-sync:1 wurzel-brain-setup-link:1 wurzel-lernpflicht:1 halla-agent-personas:2 halla-skills:2 halla-memory:1 halla-session-queue:1 halla-schreibtisch:1 tor-access-requests:2 werft-connected-apps:2 werft-bots-webhooks:1 werft-coding-sessions:2 werft-brain-integration:1 werft-desktop-app:1 kraft-agent-hosts:1 kraft-first-word-time:1 werft-offline-demo:1',
    wir: 'post-neu-mail-teilen:1 funk-neu-rueckruf:1 funk-neu-mitlesen:1 halle-channels:3 halle-direct-messages:2 halle-threads-reactions:2 halle-polls:1 halle-feedback-channel:1 post-whatsapp-chats:1 funk-video-calls:2 funk-screen-share:2 funk-meeting-links:1 funk-call-recording:1 funk-call-stack:1 funk-call-chat:1 schreib-doc-comments:2 schreib-canvas:2 schreib-doc-approvals:1 werk-tasks-external:1 halla-agent-teammates:1 halla-agent-voice:1 tor-sharing:2 tor-team-members:1 markt-referral-link:1 markt-white-label:1 werft-appearance:1',
  };
  const VORGABE = { halle: 'wir', post: 'ruhe', markt: 'blick', geld: 'blick', uhr: 'tempo', werk: 'blick', funk: 'wir', schreib: 'tempo', wurzel: 'blick', halla: 'tempo', tor: 'ruhe', werft: 'tempo', kraft: 'tempo' };
  const WIRKT = {}; for (const n of N) for (const s of HILFT[n].split(' ')) { const [id, w] = s.split(':'); WIRKT[id] = [n, +w]; }
  const hilft = f => WIRKT[f.id] || [VORGABE[f.house] || 'tempo', 1]; // neue Funktionen im Katalog zählen mit Gewicht 1 beim Bedürfnis ihrer Abteilung

  const STAND = { da: 'vorhanden', bau: 'in Arbeit', plan: 'geplant', idee: 'nur eine Idee' };
  // Kleine Alltagsvorfälle. n = welches Bedürfnis leidet, p = wie viel, hilft = Funktionen, die genau das abfangen.
  // ohne = Gedanke, wenn keine davon gelernt ist. mit = Gedanke, wenn eine davon es abfängt.
  const VORFALL = [
    { id: 'fassung',  n: 'blick', p: 14, i: 'schreib', hilft: ['schreib-doc-versions', 'schreib-documents', 'schreib-doc-approvals'], ohne: 'Welche Fassung gilt denn jetzt?', mit: 'Steht im Verlauf. Es gilt die von heute.' },
    { id: 'wer',      n: 'blick', p: 13, i: 'werk',    hilft: ['werk-tasks', 'werk-task-standard', 'werk-initiatives'], ohne: 'Wer macht das eigentlich?', mit: 'Aufgabe hat einen Namen. Sogar meinen.' },
    { id: 'ping',     n: 'ruhe',  p: 14, i: 'halle',   hilft: ['halle-mute-snooze', 'halle-notifications-ping'], ohne: 'Es piept schon wieder.', mit: 'Stumm bis Mittag. Herrlich.' },
    { id: 'wieder',   n: 'ruhe',  p: 13, i: 'ask',     hilft: ['wurzel-brain-faq', 'halle-threads-reactions'], ohne: 'Dieselbe Frage. Zum dritten Mal.', mit: 'Die Antwort steht schon in der FAQ.' },
    { id: 'freigabe', n: 'tempo', p: 14, i: 'halla',   hilft: ['post-draft-review', 'halla-agent-approvals'], ohne: 'Liegt fertig da und wartet auf ein Ja.', mit: 'Alle Entwürfe auf einmal freigegeben.' },
    { id: 'termin',   n: 'tempo', p: 12, i: 'uhr',     hilft: ['uhr-team-free-time', 'uhr-booking-links'], ohne: 'Vier Leute, kein gemeinsamer Termin.', mit: 'Donnerstag um zehn können alle.' },
    { id: 'post',     n: 'ruhe',  p: 13, i: 'post',    hilft: ['post-mail-triage'], ohne: 'Der Posteingang vermehrt sich.', mit: 'Wichtiges oben, Werbung weg.' },
    { id: 'nachhak',  n: 'blick', p: 12, i: 'post',    hilft: ['post-mail-followup'], ohne: 'Da wollte ich doch nachhaken.', mit: 'Die Mail meldet sich am Freitag selbst.' },
    { id: 'doppelt',  n: 'tempo', p: 13, i: 'werk',    hilft: ['werk-duplicate-detection'], ohne: 'Das hat gestern schon jemand gemacht.', mit: 'Gibt es schon. Ich hänge mich dran.' },
    { id: 'kennwort', n: 'tempo', p: 12, i: 'tor',     hilft: ['tor-password-vault'], ohne: 'Wo steht nur dieses Passwort?', mit: 'Liegt im Tresor, nicht am Monitor.' },
    { id: 'zugriff',  n: 'tempo', p: 13, i: 'tor',     hilft: ['tor-access-requests', 'tor-sharing'], ohne: 'Kein Zugriff. Und wen frage ich jetzt?', mit: 'Zugriff angefragt, direkt an der Datei.' },
    { id: 'gestern',  n: 'blick', p: 13, i: 'funk',    hilft: ['funk-call-transcript', 'halle-activity-recap'], ohne: 'Was haben wir gestern beschlossen?', mit: 'Steht in der Zusammenfassung vom Call.' },
    { id: 'suche',    n: 'blick', p: 13, i: 'wurzel',  hilft: ['wurzel-search-operators', 'wurzel-trampolin-navigation', 'wurzel-semantisches-erinnern'], ohne: 'Ich weiß, dass es das gibt. Nur wo?', mit: 'Gefunden, samt Quelle.' },
    { id: 'allein',   n: 'wir',   p: 13, i: 'team',    hilft: ['funk-open-room', 'halle-direct-messages', 'funk-video-calls'], ohne: 'Heute noch mit niemandem geredet.', mit: 'Im offenen Raum ist gerade jemand.' },
    { id: 'antwort',  n: 'tempo', p: 12, i: 'halle',   hilft: ['halle-channels', 'halle-direct-messages'], ohne: 'Ich warte seit gestern auf Antwort.', mit: 'Im Kanal gefragt. Zwei haben geantwortet.' },
    { id: 'ton',      n: 'wir',   p: 10, i: 'funk',    hilft: ['funk-mic-setup'], ohne: 'Hört ihr mich? Hört ihr mich jetzt?', mit: 'Mikrofon vorher geprüft. Man hört mich.' },
    { id: 'tabelle',  n: 'blick', p: 12, i: 'markt',   hilft: ['schreib-live-queries', 'markt-databases'], ohne: 'Drei Tabellen, drei verschiedene Zahlen.', mit: 'Eine Zahl, eine Quelle.' },
    { id: 'montag',   n: 'tempo', p: 12, i: 'uhr',     hilft: ['uhr-routines', 'uhr-ablaeufe-rhythmus'], ohne: 'Jeden Montag dieselbe Liste.', mit: 'Die Liste schreibt jetzt eine Routine.' },
    { id: 'warum',    n: 'blick', p: 11, i: 'wurzel',  hilft: ['wurzel-entscheidungs-ledger'], ohne: 'Warum haben wir das damals so gemacht?', mit: 'Entscheidung samt Grund. Von uns selbst.' },
    { id: 'kunde',    n: 'wir',   p: 11, i: 'markt',   hilft: ['markt-crm-records', 'post-mailboxes'], ohne: 'Wer hat zuletzt mit dem Kunden geredet?', mit: 'Der Verlauf zum Kunden liegt offen da.' },
    // Dafür gibt es heute noch nichts Fertiges. Der Vorfall trifft voll, die Blase sagt ehrlich "in Arbeit" oder "geplant". Wird die Funktion fertig, reicht der Stand im Katalog.
    { id: 'urlaub',   n: 'blick', p: 10, i: 'uhr',     hilft: ['post-out-of-office'], ohne: 'Im Urlaub. Hätte man wissen können.', mit: 'Abwesend bis Montag. Steht dran.' },
    { id: 'netz',     n: 'tempo', p: 10, i: 'funk',    hilft: ['funk-call-net-loss'], ohne: 'Bin ich weg oder seid ihr weg?', mit: 'Netz ist weg. Wenigstens sagt es einer.' },
    { id: 'beleg',    n: 'blick', p: 10, i: 'geld',    hilft: ['markt-finance-receipt-sources'], ohne: 'Der Beleg war eben noch da.', mit: 'Beleg hängt an der Buchung.' },
    { id: 'handy',    n: 'ruhe',  p: 10, i: 'uhr',     hilft: ['uhr-kalender-caldav'], ohne: 'Zwei Kalender, eine Meinung zu wenig.', mit: 'Beide Kalender in einer Ansicht.' },
  ];
  // Gedanken ohne Vorfall. Sie erscheinen nur, wenn die Bedingung im selben Moment stimmt.
  const DENKT = [
    ['kaffee', p => p.tut === 'kaffee' && !p.mitWem, 'Erst Kaffee, dann Meinung.'], ['kaffee', p => p.tut === 'kaffee' && p.v.ruhe < 45, 'Nur kurz. Wirklich nur kurz.'], ['kaffee', p => p.tut === 'kaffee' && p.nachbarn > 0, 'Hier erfährt man alles zuerst.'],
    ['sonne', p => p.tut === 'terrasse', 'Der See hat keine Tagesordnung.'], ['sonne', p => p.tut === 'terrasse' && p.v.ruhe > 50, 'So klingt also Ruhe.'], ['sonne', (p, L) => p.tut === 'terrasse' && L.phase === 'mittag', 'Mittag. Ganz ohne Bildschirm.'],
    ['kraft', p => p.tut === 'server', 'KIRA weiß es. Und sagt, woher.'], ['kraft', (p, L) => p.tut === 'server' && L.zahl < 20, 'Da sind noch viele Lichter aus.'],
    ['werk', p => p.tut === 'tisch' && p.v.tempo > 60, 'Läuft.'], ['werk', p => p.tut === 'tisch' && p.v.ruhe > 58, 'Eine Stunde am Stück. Wo ist der Haken?'], ['werk', (p, L) => p.tut === 'tisch' && !L.istMacro(p.haus), 'Unter dem Stapel war mal ein Tisch.'], ['check', p => p.tut === 'tafel' && p.v.blick > 58, 'Alles an einem Platz. Ungewohnt.'],
    ['check', p => p.tut === 'tafel', 'Haken dran. Schönes Geräusch.'], ['team', p => p.tut === 'kollege', 'Das war jetzt schneller als eine Mail.'], ['uhr', (p, L) => L.phase === 'ausklang' && p.stufe !== 'zaeh' && p.stufe !== 'fest', 'Heute gehe ich pünktlich.'],
    ['uhr', (p, L) => L.phase === 'ankommen', 'Guten Morgen. Ich bin fast da.'], ['star', p => p.stufe === 'fluss', 'Von mir aus kann es so bleiben.'], ['ask', p => p.stufe === 'fest', 'Ich hänge. Hast du kurz Zeit?'], ['ask', p => p.stufe === 'zaeh', 'Viel getan. Was war es noch gleich?'], ['team', p => p.v.wir < 30, 'Wie heißt noch mal der im Nebenraum?'],
  ].map(([i, wenn, t]) => ({ i, wenn, t }));
  // Digitale Kollegen haben keine Bedürfnisse. Sie sagen nur, was sie tun.
  const MELDET = [['werk', p => p.tut === 'tisch' || p.tut === 'tafel', 'Ich melde jeden Schritt. Auch die öden.'], ['ask', p => p.warte, 'Ich warte auf deine Freigabe.'], ['team', p => p.tut === 'kollege', 'Ich hole keinen Kaffee, aber ich höre zu.'], ['kraft', p => p.tut === 'server', 'Kurz nachgeschlagen. Quelle liegt bei.']].map(([i, wenn, t]) => ({ i, wenn, t }));

  const zufall = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const kurve = (v, k = R.kurve) => { if (v <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (v <= k[i][0]) { const [a, y] = k[i - 1], [b, z] = k[i]; return y + (z - y) * (v - a) / (b - a); } return k[k.length - 1][1]; };
  const nimm = (l, r) => { let s = 0; for (const x of l) s += x.w; let q = r() * s; for (const x of l) if ((q -= x.w) <= 0) return x; return l[l.length - 1]; };

  // Laufziele in Weltkoordinaten, passend zu js/build.js und js/world.js (Raster 10,4). Jeder Platz fasst eine Person. y nur, wo der Boden tiefer liegt.
  const orte = houses => {
    const P = 10.4, PI = Math.PI, o = { tisch: {}, tafel: {}, tuer: { x: 0, z: 17.4, r: PI } }, at = Object.fromEntries(houses.map((h, i) => [h.id, (h.at || [i % 4 - 2, (i >> 2) + 2]).map(v => v * P)])); at.empfang = [0, P];
    const S = { halle: [-3.3, .9, PI / 2, 'sitzen'], post: [-1.4, .1, PI], markt: [-3.1, .5, PI / 2], geld: [-1.8, .7, PI], uhr: [-2, .4, PI], werk: [-2.6, 1.6, PI], funk: [-1.5, 1, PI], schreib: [-1.9, .8, PI], wurzel: [-2.4, 3.1, PI, 'sitzen'], halla: [-2, 1.55, PI, 'stehen'], tor: [-3, 2.1, 0, 'stehen'], werft: [-2.3, .1, PI], kraft: [-2, .6, PI], empfang: [.5, -1.65, 0, 'stehen'] };
    for (const h in at) { const [x, z] = at[h], s = S[h] || [0, 0, 0]; o.tisch[h] = [{ haus: h, x: x + s[0], z: z + s[1], r: s[2], pose: s[3] || 'tippen' }]; if (h !== 'empfang') for (const [a, b] of [[2.7, -2.1], [2.7, .3]]) o.tisch[h].push({ haus: h, x: x + a - 1.02, z: z + b, r: PI / 2, pose: 'tippen' }); // Platz 0 Leitung, 1 und 2 wie V.desks
      o.tafel[h] = [{ haus: h, x: x + .3, z: z + 1.9, r: PI }]; }
    const [hx, hz] = at.halle || [0, 0], HZ = P * 1.5 + .6; o.kaffee = [[.25, -2.75, PI], [1.25, -2.75, PI], [-2.7, -.75, 0, 1], [-1.7, -.75, 0, 1], [.3, -1.5, PI]].map(([x, z, r, s]) => ({ haus: 'halle', x: hx + x, z: hz + z, r, pose: s ? 'sitzen' : 'trinken' })); // zwei an der Bar, zwei auf dem Sofa, einer wartet dahinter;
    o.terrasse = []; for (const [x, z] of [[-16, HZ + 6], [-20, HZ + 4], [-12.4, HZ + 3.8]]) for (const a of [.6, 2.6, 4.6]) o.terrasse.push({ x: x + Math.cos(a) * 1.15, z: z + Math.sin(a) * 1.15, y: -.26, r: Math.atan2(-Math.cos(a), -Math.sin(a)), pose: 'sitzen' });
    o.server = [[2.35, -.9], [-.9, 2.35], [2.15, -2.1], [-2.1, 2.15]].map(([x, z]) => ({ x, z, r: Math.atan2(-.8 - x, -.8 - z) })); return o;
  };
  const weit0 = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) + (a.haus !== b.haus ? 5 : 0); // Gänge laufen im rechten Winkel

  // o: leute [{id, haus, robot, platz}] (platz 0 Leitung, 1 und 2 für weitere Leute der Abteilung), houses, fns, gelernt(id), gebaut(id), sichtbar(id), extern (Grafik meldet Ankunft mit L.da(id)), seed,
  // weit(a, b) (eigene Wege, etwa Stockwerke), komfort(haus) => { ruhe: 9, … } (Einrichtung: hebt, wie weit ein Bedürfnis steigen kann, und lässt es langsamer nachlassen)
  const neu = (o = {}) => {
    const weit = o.weit || weit0, kom = {};
    const houses = o.houses || V.houses || [], fns = o.fns || V.fns || [], r = zufall(o.seed || 1), hoer = {}, plaetze = o.orte || orte(houses), leute = [], per = {}, bez = {}, zuletztText = [];
    const gelernt = o.gelernt || (id => !!V.S?.learned?.[id]), gebaut = o.gebaut || (id => id === 'empfang' || !!V.S?.built?.[id]), kat = Object.fromEntries(fns.map(f => [f.id, f]));
    const sag = (n, d) => { const l = hoer[n]; if (l) for (const f of l) f(d); }, abd = {}, L = { t: o.start ?? 570, jetzt: 0, tag: 1, tempo: 1, echt: 0, phase: 'ankommen', leute, per, orte: plaetze, zahl: 0, regeln: R };
    let rest = 0, nacht = 0, offen = []; const zaehl = {};
    L.on = (n, f) => ((hoer[n] ||= []).push(f), L); L.istMacro = h => h === 'empfang' || gebaut(h);
    const da = id => kat[id]?.status === 'da', kann = id => da(id) && gelernt(id);

    // Abdeckung je Abteilung und Bedürfnis, 0 bis 1. Nur vorhandene und gelernte Funktionen zählen, und nur in umgestellten Abteilungen.
    L.neu = () => {
      const eig = {}, alle = { blick: 0, ruhe: 0, tempo: 0, wir: 0 }; L.zahl = 0; for (const f of fns) if (kann(f.id) && gebaut(f.house)) { const [n, w] = hilft(f); (eig[f.house] ||= {})[n] = (eig[f.house][n] || 0) + w; alle[n] += w; L.zahl++; }
      for (const h of [...houses.map(h => h.id), 'empfang']) { abd[h] = {}; for (const n of N) { const e = eig[h]?.[n] || 0, s = L.istMacro(h) ? e + (alle[n] - e) * R.fern : 0; abd[h][n] = 1 - Math.exp(-s / R.satt); } }
      for (const h in abd) kom[h] = o.komfort?.(h) || {}; for (const p of leute) if (p.v) for (const n of N) p.deckel[n] = Math.min(100, R.grund[n] + (100 - R.grund[n]) * abd[p.haus][n] + (kom[p.haus][n] || 0)); return L;
    };
    L.abdeckung = h => abd[h];

    L.dazu = q => { const a = ART[q.id] || {}, p = { id: q.id, name: q.name || q.id, haus: q.haus, robot: !!q.robot, nr: q.platz || 0, art: a, v: q.robot ? null : {}, deckel: {}, laune: 50, stufe: 'geht', zu: 'weg', tut: null, ort: { ...plaetze.tuer }, bis: 0, zuletzt: {}, soll: null, mit: null, mitWem: null, nachbarn: 0, wunsch: null, still: 0, letzterVorfall: 0, buch: [], kommt: R.auf + r() * 45, geht: R.zu - 30 + r() * 28, blase: null };
      leute.push(p); per[p.id] = p; if (p.v) { L.neu(); for (const n of N) p.v[n] = Math.min(p.deckel[n], 46 + r() * 16); p.laune = laune(p); p.stufe = R.stufen.find(s => p.laune >= s[1])[0]; }
      if (L.t >= p.kommt && L.t < p.geht) { p.zu = 'frei'; p.erst = true; p.ort = { ...plaetze.tisch[p.haus][p.nr] }; if (r() < .55) p.zuletzt.tisch = L.jetzt; } return p; }; // wer schon da ist, steht gleich an seinem Platz
    L.weg = id => { const p = per[id]; if (!p) return; loese(p); frei(p); leute.splice(leute.indexOf(p), 1); delete per[id]; };

    const laune = p => { let s = 0, m = 100; for (const n of N) { s += p.v[n]; m = Math.min(m, p.v[n]); } return .6 * s / 4 + .4 * m; }; // das schwächste Bedürfnis zieht mit
    const notiz = (p, was, n, w) => { p.buch.push({ was, n, w: Math.round(w), t: L.t, tag: L.tag }); if (p.buch.length > 6) p.buch.shift(); };
    const plus = (p, n, w) => { const a = p.v[n]; p.v[n] = w > 0 ? Math.max(a, Math.min(p.deckel[n], a + w)) : Math.max(0, a + w); return p.v[n] - a; };
    const paar = (a, b) => a < b ? a + '|' + b : b + '|' + a; L.naehe = (a, b) => bez[paar(a, b)] ?? 40;
    const frei = p => { if (p.platz) { p.platz.wer = null; p.platz = null; } };

    // Blasen: knapp halten. Rang 3 = Wunsch, den man antippen kann, 2 = Freude, 1 = Gedanke. Ist kein Platz, fällt sie weg und wird nicht nachgeholt.
    const blase = (p, t, i, rang, grund, fn, kommt) => {
      if (o.sichtbar && !o.sichtbar(p.id)) return false; offen = offen.filter(b => b.bis > L.echt); if (rang < 3 && L.echt < p.still) return false; const eigen = offen.find(b => b.p === p.id); if (eigen && eigen.rang >= rang) return false; if (eigen) offen.splice(offen.indexOf(eigen), 1);
      if (offen.length >= R.blasen) { const k = offen.reduce((a, b) => b.rang < a.rang ? b : a); if (k.rang >= rang) { eigen && offen.push(eigen); return false; } offen.splice(offen.indexOf(k), 1); per[k.p] && (per[k.p].blase = null); sag('blaseWeg', k); }
      const d = 3 + t.length * .055 + (rang === 3 ? 2 : 0), b = { p: p.id, t, i, rang, grund, fn: fn || null, kommt: kommt || null, bis: L.echt + d, dauer: d }; offen.push(b); p.blase = b; p.still = L.echt + d + R.blasePause; zuletztText.push(t); if (zuletztText.length > 12) zuletztText.shift(); sag('blase', b); return true;
    };
    L.blasen = () => offen.filter(b => b.bis > L.echt);
    const denke = p => { const l = (p.robot ? MELDET : DENKT).filter(d => !zuletztText.includes(d.t) && d.wenn(p, L)); if (l.length) { const d = l[r() * l.length | 0]; blase(p, d.t, d.i, 1, p.tut ? TUN[p.tut].name : 'Stimmung: ' + STUFE[p.stufe][0]); } };

    // Was lohnt sich? Gewinn = Dringlichkeit jetzt minus Dringlichkeit danach, je Bedürfnis mit der Eigenart gewichtet.
    const punkte = (p, a, platz) => {
      const T = TUN[a], d = (T.d[0] + T.d[1]) / 2; let s = T.lust; if (p.v) for (const n in T.je) { const v = p.v[n], w = v + T.je[n] * d, z = T.je[n] > 0 ? Math.max(v, Math.min(p.deckel[n], w)) : Math.max(0, w), g = kurve(v) - kurve(z); s += g * (p.art[n] || 1); }
      const her = L.jetzt - (p.zuletzt[a] ?? -1e9); s *= (vorliebe[a] ?? 1) * (p.art.mag?.[a] ?? 1) * (1 - (a === 'tisch' ? R.sitz : R.satz) * Math.exp(-her / R.vergiss)) / (1 + weit(p.ort, platz) / R.nah); return s;
    };
    let vorliebe = PHASEN[0][2];
    const partner = p => { const l = []; for (const q of leute) if (q !== p && q.zu === 'tut' && !q.mit && !q.gast && !q.fest && q.tut !== 'kollege' && q.bis - L.jetzt > 4) l.push({ q, w: .3 + L.naehe(p.id, q.id) / 100 + (q.tut === 'kaffee' || q.tut === 'terrasse' ? .35 : 0) + Math.max(0, .5 - weit(p.ort, q.ort) / 60) }); return l.length ? nimm(l, r).q : null; };
    const freierPlatz = (p, a) => { const l = a === 'tisch' ? [plaetze.tisch[p.haus][p.nr]] : a === 'tafel' ? plaetze.tafel[p.haus] : plaetze[a]; if (!l) return null; let b = null, bd = 1e9; for (const s of l) if (!s.wer || s.wer === p.id) { const d = weit(p.ort, s) + l.indexOf(s) * .3; if (d < bd) { bd = d; b = s; } } return b; };
    const waehle = p => { // die vier Schritte: Unmögliches raus, dringendstes Fach, deutlich Schlechteres raus, gewichteter Zufall
      let l = []; for (const a in TUN) { if (p.robot && (a === 'kaffee' || a === 'terrasse')) continue; if (TUN[a].macro && !L.istMacro(p.haus)) continue; let s, q = null; if (a === 'kollege') { q = partner(p); if (!q) continue; s = neben(q, p); } else s = freierPlatz(p, a); if (!s) continue; const w = punkte(p, a, s); if (w > 0) l.push({ a, s, q, w }); }
      if (!l.length) return null; if (p.v) { let not = null, mv = R.not; for (const n of N) if (p.v[n] < mv && p.v[n] < p.deckel[n] - 5) { mv = p.v[n]; not = n; } if (not) { const e = l.filter(x => (TUN[x.a].je[not] || 0) > .3); if (e.length) { l = e; p.not = not; } } else p.not = null; }
      l.sort((a, b) => b.w - a.w); if (p.v && !p.not && r() < R.bunt) return nimm(l, r); l = l.filter(x => x.w >= l[0].w * R.kante).slice(0, R.beste); for (const x of l) x.w *= x.w; return nimm(l, r);
    };
    const neben = q => { const s = q.ort, x = s.x + 1.15, z = s.z + .35; return { x, z, y: s.y, haus: s.haus, r: Math.atan2(s.x - x, s.z - z) }; };

    const geh = (p, w) => { frei(p); if (w.a !== 'kollege') { w.s.wer = p.id; p.platz = w.s; } else { w.q.gast = p.id; p.ziel = w.q.id; const kommt = weit(p.ort, w.s) / R.laufen * R.rate + 6; w.q.bis = Math.max(w.q.bis, L.jetzt + kommt); } const eta = weit(p.ort, w.s) / R.laufen * R.rate; p.zu = 'geht'; p.tut = w.a; p.ort = { x: w.s.x, z: w.s.z, y: w.s.y || 0, r: w.s.r, haus: w.s.haus }; p.bis = L.jetzt + (o.extern ? eta * 3 + 12 : eta); p.nachbarn = 0; sag('geh', { p: p.id, tut: w.a, ort: p.ort, eta: eta / R.rate, mit: w.q?.id || null }); };
    const an = p => { // angekommen
      if (p.tut === 'heim') { p.zu = 'weg'; p.tut = null; sag('weg', { p: p.id }); return; } if (p.tut === 'her') { p.zu = 'halt'; p.tut = null; sag('steht', { p: p.id }); return; }
      const T = TUN[p.tut], d = (T.d[0] + r() * (T.d[1] - T.d[0])) * (p.erst ? .15 + .6 * r() : 1); p.erst = false; p.zu = 'tut'; p.bis = L.jetzt + d; p.zuletzt[p.tut] = L.jetzt;
      if (p.tut === 'kollege') { const q = per[p.ziel]; if (!q || q.gast !== p.id || q.zu !== 'tut') { if (q && q.gast === p.id) q.gast = null; p.zu = 'frei'; p.tut = null; return; } p.mit = q.id; q.mit = p.id; p.mitWem = q.id; q.mitWem = p.id; q.rest = q.bis - L.jetzt; q.bis = p.bis; p.redeAb = L.jetzt; p.dran = 0; sag('rede', { a: p.id, b: q.id, naehe: L.naehe(p.id, q.id) }); }
      sag('tut', { p: p.id, tut: p.tut, pose: p.platz?.pose || T.pose, r: p.ort.r }); if (r() < .3) denke(p);
    };
    const loese = p => { // Gespräch beenden, beide bekommen Nähe
      if (p.gast) { const g = per[p.gast]; p.gast = null; if (g && !p.mit) { g.zu = 'frei'; g.tut = null; } } if (p.tut === 'kollege' && p.ziel) { const q = per[p.ziel]; if (q && q.gast === p.id) q.gast = null; p.ziel = null; } if (!p.mit) return; const q = per[p.mit]; p.mit = p.mitWem = null; p.gast = null;
      if (q) { q.mit = q.mitWem = null; q.gast = null; bez[paar(p.id, q.id)] = Math.min(100, L.naehe(p.id, q.id) + 4); if (q.tut === 'kollege') { q.zu = 'frei'; q.tut = null; } else q.bis = L.jetzt + Math.max(6, q.rest || 6); sag('redeEnde', { a: p.id, b: q.id }); }
    };

    const vorfall = (p, e) => {
      const f = e.hilft.find(kann); if (f && L.istMacro(p.haus)) { const w = plus(p, e.n, -e.p * R.mild); notiz(p, kat[f].name + ' fängt es ab', e.n, w); blase(p, e.mit, e.i, 2, 'Funktion: ' + kat[f].name, f); }
      else { const w = plus(p, e.n, -e.p); notiz(p, e.ohne, e.n, w); const neuL = e.hilft.filter(id => da(id) && !gelernt(id)), fn = neuL.find(id => gebaut(kat[id].house)) || neuL[0] || null, spaeter = fn ? null : e.hilft.find(id => kat[id] && !da(id)); if (fn) { p.wunsch = { e: e.id, fn, umbau: gebaut(kat[fn].house) ? null : kat[fn].house, bis: L.jetzt + R.wunsch }; zaehl[e.id] = (zaehl[e.id] || 0) + 1; sag('wunsch', { p: p.id, fn, e: e.id, umbau: p.wunsch.umbau }); } blase(p, e.ohne, e.i, fn ? 3 : 2, spaeter ? kat[spaeter].name + ': ' + (STAND[kat[spaeter].status] || kat[spaeter].status) : NAME[e.n] + ' leidet', fn, spaeter); }
      p.letzterVorfall = L.jetzt;
    };
    L.vorfall = (id, eid) => { const p = per[id], e = VORFALL.find(e => e.id === eid); if (p?.v && e) vorfall(p, e); };

    const tick = () => {
      const m = R.tick;
      if (nacht > 0) { if ((nacht -= m) <= 0) { L.tag++; L.t = R.auf - 5; for (const k in bez) bez[k] += (40 - bez[k]) * .04; for (const p of leute) { p.kommt = R.auf + r() * 45; p.geht = R.zu - 30 + r() * 28; if (p.v) { plus(p, 'ruhe', 26); for (const n of ['blick', 'tempo', 'wir']) plus(p, n, 8); } } sag('morgen', { tag: L.tag }); } return; }
      L.t += m; L.jetzt += m; let ph = PHASEN[0]; for (const q of PHASEN) if (L.t >= q[0]) ph = q; if (ph[1] !== L.phase) { L.phase = ph[1]; vorliebe = ph[2]; sag('phase', { name: ph[1], t: L.t }); }
      if (L.t >= R.zu && leute.some(p => p.fest)) L.t = R.zu; // im Gespräch wird es nicht Nacht
      else if (L.t >= R.zu) { for (const p of leute) if (p.zu !== 'weg' && !p.robot) { loese(p); frei(p); p.zu = 'weg'; p.tut = null; p.ort = { ...plaetze.tuer }; sag('weg', { p: p.id }); } nacht = R.nacht; sag('nacht', { sekunden: R.nacht / R.rate }); return; }
      const viele = Math.max(1, leute.length / 14); let wahl = 2; // höchstens zwei Entscheidungen je Tick, damit nie alle auf einmal loslaufen
      for (const p of leute) {
        if (p.zu === 'weg') { if (L.t >= p.kommt && L.t < p.geht) { p.zu = 'frei'; p.ort = { ...plaetze.tuer }; sag('kommt', { p: p.id, ort: p.ort }); } continue; }
        if (p.v) {
          const macro = L.istMacro(p.haus) ? 1 : R.papier, ab = abd[p.haus]; for (const n of N) p.v[n] = Math.max(0, p.v[n] - m * R.zerfall[n] * (p.art[n] || 1) * macro * (1 - R.bremse * ab[n]) * (1 - Math.min(.3, (kom[p.haus][n] || 0) * .012)));
          if (p.zu === 'tut') { const T = TUN[p.tut]; for (const n in T.je) plus(p, n, T.je[n] * m * (n === 'ruhe' && p.mit && p.tut === 'tisch' ? 0 : 1)); if (p.tut === 'kaffee' || p.tut === 'terrasse') { if (p.nachbarn) plus(p, 'wir', .3 * Math.min(2, p.nachbarn) * m); } if (p.mit && p.tut !== 'kollege') { plus(p, 'wir', .9 * m); plus(p, 'blick', .2 * m); plus(p, 'ruhe', -.45 * m * (1 - .7 * ab.ruhe)); } }
          p.laune += (laune(p) - p.laune) * (1 - Math.exp(-m / R.traege)); const i = R.stufen.findIndex(s => s[0] === p.stufe), j = R.stufen.findIndex(s => p.laune >= s[1]); if (j < i && p.laune >= R.stufen[j][1] + R.halt || j > i && p.laune < R.stufen[i][1] - R.halt) { const alt = p.stufe; p.stufe = R.stufen[j][0]; sag('stufe', { p: p.id, stufe: p.stufe, alt }); }
          if (p.wunsch && L.jetzt > p.wunsch.bis) p.wunsch = null;
        }
        if (p.zu === 'halt') continue;
        if (p.zu === 'geht') { if (L.jetzt >= p.bis) an(p); continue; }
        if (p.zu === 'tut') {
          if (p.tut === 'kaffee' || p.tut === 'terrasse') { let c = 0; for (const q of leute) if (q !== p && q.zu === 'tut' && q.tut === p.tut) c++; p.nachbarn = c; }
          if (p.tut === 'kollege' && p.mit && L.jetzt - p.redeAb >= p.dran * 4) { const s = p.dran++ % 2 ? p.mit : p.id; sag('spricht', { p: s, an: s === p.id ? p.mit : p.id }); }
          if (p.v && !p.mit && (p.tut === 'tisch' || p.tut === 'tafel') && L.jetzt - p.letzterVorfall > R.vorfallPause && r() < m / R.vorfall / viele) vorfall(p, VORFALL[r() * VORFALL.length | 0]); else if (r() < m / 110 / viele) denke(p);
          if (L.jetzt < p.bis) continue; if (p.mit) { if (p.tut === 'kollege') loese(p); else { p.bis = L.jetzt + 2; continue; } } if (p.gast) { p.bis = L.jetzt + 2; if (per[p.gast]?.ziel !== p.id || per[p.gast]?.zu !== 'geht') p.gast = null; continue; } p.zuletzt[p.tut] = L.jetzt; p.zu = 'frei'; p.tut = null; frei(p); sag('fertig', { p: p.id });
        }
        if (p.zu === 'frei') { if (L.t >= p.geht && !p.robot && !p.soll) { frei(p); p.zu = 'geht'; p.tut = 'heim'; const w = { ...plaetze.tuer }, eta = weit(p.ort, w) / R.laufen * R.rate; p.ort = w; p.bis = L.jetzt + (o.extern ? eta * 3 + 12 : eta); sag('geh', { p: p.id, tut: 'heim', ort: w, eta: eta / R.rate }); continue; }
          if (wahl-- <= 0) continue; let w = null; if (p.soll) { const a = p.soll; p.soll = null; if (a === 'kollege') { const q = partner(p); w = q && { a, q, s: neben(q) }; } else { const s = freierPlatz(p, a); w = s && { a, s }; } } w = w || waehle(p); if (w) geh(p, w); }
      }
    };

    // Echte Sekunden hinein. Nach einer langen Pause (Tab im Hintergrund) wird nicht nachgerechnet, sondern weitergemacht.
    L.schritt = s => { if (!(s > 0)) return; s = Math.min(s, 1); L.echt += s; if (!L.tempo) return; rest += s * L.tempo * R.rate; while (rest >= R.tick) { rest -= R.tick; tick(); } if (offen.length) { const n = offen.filter(b => b.bis > L.echt); if (n.length < offen.length) { for (const b of offen) if (b.bis <= L.echt) { if (per[b.p]?.blase === b) per[b.p].blase = null; sag('blaseWeg', b); } offen = n; } } };
    L.da = id => { const p = per[id]; if (p && p.zu === 'geht') an(p); };                                   // Grafik: Figur ist angekommen
    L.halt = (id, ort) => { const p = per[id]; if (!p || p.zu === 'weg') return false; loese(p); frei(p); p.fest = true; if (ort) { const eta = weit(p.ort, ort) / R.laufen * R.rate; p.ort = { ...ort }; p.zu = 'geht'; p.tut = 'her'; p.bis = L.jetzt + (o.extern ? eta * 3 + 12 : eta); sag('geh', { p: id, tut: 'her', ort: p.ort, eta: eta / R.rate }); } else { p.zu = 'halt'; p.tut = null; sag('steht', { p: id }); } return true; };
    L.los = id => { const p = per[id]; if (p) { p.fest = false; if (p.zu === 'halt' || p.tut === 'her') { p.zu = 'frei'; p.tut = null; } } };
    L.geredet = id => { const p = per[id]; if (!p?.v) return; notiz(p, 'Gespräch mit dir', 'wir', plus(p, 'wir', 12)); plus(p, 'blick', 6); };   // nach einem Gespräch mit der Geschäftsführung
    L.bitte = (id, a) => { const p = per[id]; if (!p || !TUN[a] || p.zu === 'weg' || p.robot && (a === 'kaffee' || a === 'terrasse')) return false; loese(p); frei(p); p.fest = false; p.soll = a; p.zu = 'frei'; p.tut = null; return true; }; // Anweisung geht vor eigenem Willen
    L.gelernt = fid => { L.neu(); const f = kat[fid]; if (!f || !da(fid)) return []; const wer = []; for (const p of leute) if (p.wunsch) { const e = VORFALL.find(e => e.id === p.wunsch.e); if (e.hilft.includes(fid)) { p.wunsch = null; notiz(p, f.name + ' gelernt', e.n, plus(p, e.n, R.dank)); blase(p, e.mit, e.i, 2, 'Funktion: ' + f.name, fid); sag('freude', { p: p.id, fn: fid }); wer.push(p.id); } } return wer; };
    L.eingerichtet = (haus, was, n) => { L.neu(); const wer = leute.filter(p => p.v && p.haus === haus); for (const p of wer) { notiz(p, was + ' ist da', n, plus(p, n, 16)); plus(p, 'wir', 6); p.laune = Math.min(100, p.laune + 6); blase(p, ['Oh, schön. Danke.', 'So arbeite ich gern.', 'Das macht richtig was her.', 'Genau das hat gefehlt.'][r() * 4 | 0], 'herz', 2, was); if (p.zu !== 'weg') sag('freude', { p: p.id }); } return wer.map(p => p.id); };   // neues Möbelstück im Raum
    L.runde = () => { for (const p of leute) if (p.v && p.zu !== 'weg') { plus(p, 'wir', 10); plus(p, 'blick', 8); notiz(p, 'Morgenrunde', 'blick', 8); } };

    // Ausgaben für Anzeige
    L.kristall = id => { const p = per[id]; if (!p) return null; if (p.robot) return { farbe: p.warte ? '#ffd35c' : '#7f9cff', fuell: 1, name: p.warte ? 'wartet auf deine Freigabe' : p.zu === 'tut' ? 'arbeitet' : 'bereit', robot: true }; const s = STUFE[p.stufe]; return { farbe: s[1], fuell: Math.round(p.laune) / 100, name: s[0], stufe: p.stufe, wunsch: !!p.wunsch }; };
    L.karte = id => { const p = per[id]; if (!p) return null; return { name: p.name, robot: p.robot, stimmung: p.robot ? 'Software. Hat keine Laune, aber einen Status.' : STUFE[p.stufe][0], tut: p.zu === 'weg' ? 'hat Feierabend' : p.zu === 'geht' ? 'ist unterwegs' : p.tut ? TUN[p.tut].name : 'hat kurz Zeit', werte: p.v ? N.map(n => ({ id: n, name: NAME[n], frage: FRAGE[n], wert: Math.round(p.v[n]), deckel: Math.round(p.deckel[n]) })) : [], warum: p.buch.slice().reverse(), wunsch: p.wunsch && { fn: p.wunsch.fn, umbau: p.wunsch.umbau, name: kat[p.wunsch.fn].name, text: VORFALL.find(e => e.id === p.wunsch.e).ohne } }; };
    L.menue = id => { const p = per[id]; if (!p) return []; const weg = p.zu === 'weg', m = [{ id: 'reden', t: 'Reden', i: 'halle' }]; if (p.robot) return [...m, { id: 'tisch', t: 'Weiterarbeiten', i: 'werk' }, { id: 'server', t: 'Zum Server', i: 'kraft' }, { id: 'info', t: 'Status', i: 'ask' }].map(x => ({ ...x, geht: true }));
      m.push(p.wunsch ? { id: 'helfen', t: 'Zeig ich dir', i: 'check', fn: p.wunsch.fn, geht: !p.wunsch.umbau, grund: p.wunsch.umbau && 'Dafür muss erst ' + (houses.find(h => h.id === p.wunsch.umbau)?.name || 'die Abteilung') + ' auf Macro umsteigen.' } : { id: 'tafel', t: 'An die Tafel', i: 'werk', geht: L.istMacro(p.haus), grund: 'Diese Abteilung arbeitet noch mit Papier.' }, { id: 'kaffee', t: 'Kaffee', i: 'kaffee' }, { id: 'terrasse', t: 'Frische Luft', i: 'sonne' }, { id: 'kollege', t: 'Red mit wem', i: 'team' }, { id: 'info', t: 'Was ist los?', i: 'ask' }); return m.map(x => ({ geht: true, ...x, ...(weg ? { geht: false, grund: 'Hat Feierabend.' } : {}) })); };
    L.wuensche = () => leute.filter(p => p.wunsch).map(p => ({ p: p.id, haus: p.haus, fn: p.wunsch.fn, umbau: p.wunsch.umbau, text: VORFALL.find(e => e.id === p.wunsch.e).ohne }));
    L.bericht = () => { const l = leute.filter(p => p.v), m = n => Math.round(l.reduce((a, p) => a + p.v[n], 0) / Math.max(1, l.length)), top = Object.entries(zaehl).map(([k, c]) => ({ e: VORFALL.find(e => e.id === k), c })).filter(x => x.e.hilft.some(da) && !x.e.hilft.some(kann)).sort((a, b) => b.c - a.c)[0]; return { werte: N.map(n => ({ id: n, name: NAME[n], wert: m(n) })), laune: Math.round(l.reduce((a, p) => a + p.laune, 0) / Math.max(1, l.length)), offen: L.wuensche().length, bremse: top ? { text: top.e.ohne, mal: top.c, fn: top.e.hilft.find(da) } : null }; };
    L.uhr = () => { const m = Math.floor(L.t); return String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
    L.sichern = () => ({ v: 1, tag: L.tag, t: Math.round(L.t), p: Object.fromEntries(leute.filter(p => p.v).map(p => [p.id, N.map(n => Math.round(p.v[n]))])), n: Object.fromEntries(Object.entries(bez).map(([k, w]) => [k, Math.round(w)]).filter(x => x[1] !== 40)) });
    L.laden = d => { if (!d || d.v !== 1) return false; const z = (x, a, b, c) => Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : c; L.tag = z(d.tag, 1, 1e6, 1); L.t = z(d.t, R.auf, R.zu - 60, 570); for (const p of leute) if (p.v && Array.isArray(d.p?.[p.id])) { N.forEach((n, i) => { p.v[n] = z(d.p[p.id][i], 0, 100, 50); }); p.laune = laune(p); p.stufe = R.stufen.find(s => p.laune >= s[1])[0]; } for (const k in d.n || {}) if (k.split('|').every(x => per[x])) bez[k] = z(d.n[k], 0, 100, 40); return true; };

    L.neu(); for (const q of o.leute || houses.filter(h => h.head).map(h => ({ id: h.head, haus: h.id, name: V.people?.[h.head]?.name, robot: !!V.people?.[h.head]?.robot })).concat(V.people?.clara ? [{ id: 'clara', haus: 'empfang', name: V.people.clara.name }] : [])) L.dazu(q); return L;
  };
  const ANIM = { tippen: 'type', zeigen: 'tap', trinken: 'coffee', sitzen: 'sit', reden: 'talk', fragen: 'tap', stehen: 'idle' }; // Haltung zu Bewegung in figuren-crowd.js
  V.Life = { anim: ANIM, neu, orte, regeln: R, tun: TUN, vorfaelle: VORFALL, gedanken: DENKT, meldet: MELDET, namen: NAME, fragen: FRAGE, stufen: STUFE, kurve, hilft, wirkt: WIRKT, vorgabe: VORGABE, arten: ART };
})(typeof globalThis !== 'undefined' ? globalThis : window);

// Selbsttest: node sims-leben.js (im Browser läuft das nie, weil es dort kein module gibt)
if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
  const V = globalThis.V, F = V.Life, R = F.regeln, N = ['blick', 'ruhe', 'tempo', 'wir'], fs = require('fs'), vm = require('vm'), D = require('path').join(__dirname, '..', '..', 'data') + '/';
  const c = vm.createContext({ V: {} }), lies = f => vm.runInContext(fs.readFileSync(D + f, 'utf8'), c); lies('firma.js'); vm.runInContext('V.fns=[];V.add=(h,l)=>l.forEach(f=>{f.house=V.move[f.id]||h;V.fns.push(f)})', c); for (const f of fs.readdirSync(D)) if (f.endsWith('.js') && f !== 'firma.js') try { lies(f); } catch (e) { console.log('Hinweis:', f, e.message); }
  const { houses, people, fns } = c.V, da = fns.filter(f => f.status === 'da').map(f => f.id), alle = houses.map(h => h.id), start = ['halle', 'post', 'markt'];
  const leute = houses.map(h => ({ id: h.head, haus: h.id, robot: !!people[h.head].robot })).concat([{ id: 'clara', haus: 'empfang' }]); let ok = 0, nein = 0;
  const ist = (t, b, x = '') => { b ? ok++ : nein++; console.log((b ? 'ok    ' : 'FEHLER') + ' ' + t + (x === '' ? '' : ' (' + x + ')')); };
  const welt = (g = [], b = start, seed = 1, o = {}) => { const G = new Set(g), B = new Set(b), L = F.neu({ houses, fns, leute, seed, gelernt: i => G.has(i), gebaut: h => h === 'empfang' || B.has(h), ...o }); L.G = G; L.B = B; return L; };
  const lauf = (L, tage, je) => { const z = L.tag + tage; let n = 0; while (L.tag < z && n < 1e6) { L.schritt(.25); n++; je && je(L); } return L; };
  const mittel = (g, b, s, tage = 3) => { let a = 0, n = 0; for (const seed of s) lauf(welt(g, b, seed), tage, L => { for (const p of L.leute) if (p.v && p.zu !== 'weg') { a += p.laune; n++; } }); return a / n; };

  { const e = F.vorfaelle.flatMap(e => e.hilft), t = fns.map(f => f.id); ist('jede Funktion der Vorfälle steht im Katalog', e.every(i => t.includes(i)), e.filter(i => !t.includes(i)).join(' ')); const f = da.filter(i => !F.wirkt[i]); ist('jede vorhandene Funktion hat ein Bedürfnis', f.length === 0, f.length ? 'nur Vorgabe: ' + f.join(' ') : da.length + ' Funktionen'); }
  { const l = [...F.vorfaelle.map(e => e.ohne), ...F.gedanken.map(d => d.t)], m = [...l, ...F.vorfaelle.map(e => e.mit), ...F.meldet.map(d => d.t)]; ist('mindestens 40 Gedanken', l.length >= 40, l.length + ' Gedanken, ' + m.length + ' Texte'); const x = m.filter(t => t.length > 46 || /[!–—%€]|\d/.test(t)); ist('kurz, ohne Zahlen, Versprechen, Ausrufe und Gedankenstriche', x.length === 0, x.join(' | ') || 'längster ' + Math.max(...m.map(t => t.length)) + ' Zeichen'); ist('keine doppelten Texte', new Set(m).size === m.length); }
  { let s = true; for (let v = 1; v <= 100; v++) s &&= F.kurve(v) <= F.kurve(v - 1); ist('Dringlichkeit fällt, je voller das Bedürfnis', s); }
  { const A = lauf(welt([], start, 7), 2), B = lauf(welt([], start, 7), 2), C = lauf(welt([], start, 8), 2); ist('gleicher Startwert, gleicher Verlauf', JSON.stringify(A.sichern()) === JSON.stringify(B.sichern()) && JSON.stringify(A.sichern()) !== JSON.stringify(C.sichern())); }
  { let g = true, d = true, pl = true, paar = true, bl = 0, steht = 0; const seit = {}; for (const seed of [1, 2, 3, 4, 5]) for (const gel of [[], da]) lauf(welt(gel, gel.length ? alle : start, seed), 6, L => {
      const w = {}; bl = Math.max(bl, L.blasen().length); for (const p of L.leute) { if (p.v) for (const n of N) { const v = p.v[n]; if (!(v >= 0 && v <= 100)) g = false; if (v > p.deckel[n] + 1e-6) d = false; } if (p.platz) { if (p.platz.wer !== p.id) pl = false; const k = p.platz.x + '|' + p.platz.z; if (w[k]) pl = false; w[k] = 1; } if (p.mit && L.per[p.mit].mit !== p.id) paar = false; const k = p.id, q = p.zu + p.tut; if (seit[k]?.q !== q) seit[k] = { q, t: L.jetzt }; else if (p.zu !== 'weg') steht = Math.max(steht, L.jetzt - seit[k].t); } });
    ist('Werte bleiben zwischen 0 und 100', g); ist('niemand kommt über den Deckel', d); ist('jeder Platz nur einmal besetzt', pl); ist('Gespräche immer zu zweit', paar); ist('nie mehr Blasen als erlaubt', bl <= R.blasen, 'höchstens ' + bl); ist('niemand bleibt hängen', steht < 190, 'längste gleiche Tätigkeit ' + steht + ' Min'); }
  { const mix = n => { const by = {}, r = []; fns.filter(f => f.status === 'da').forEach(f => (by[f.house] ||= []).push(f.id)); for (let i = 0; r.length < n; i++) for (const h in by) if (by[h][i] && r.length < n) r.push(by[h][i]); return r; }, s = [1, 2, 3, 4], a = mittel([], start, s), b = mittel(mix(10), start, s), x = mittel(mix(30), alle, s), y = mittel(da, alle, s); ist('mehr gelernte Funktionen, bessere Stimmung', a < b && b < x && x < y, [a, b, x, y].map(v => v.toFixed(0)).join(' < ')); ist('auch mit allem nicht perfekt', y < 90);
    const plan = fns.filter(f => f.status !== 'da').map(f => f.id); ist('geplante Funktionen wirken mit null', Math.abs(mittel(plan, start, [1]) - mittel([], start, [1])) < 1e-9, plan.length + ' geprüft'); }
  { const z = {}; let n = 0; for (const seed of [1, 2, 3]) for (const g of [[], da]) lauf(welt(g, g.length ? alle : start, seed), 3, L => { for (const p of L.leute) if (p.v && p.zu !== 'weg') { const a = p.zu === 'geht' ? 'gehen' : p.mit ? 'reden' : p.tut || 'warten'; z[a] = (z[a] || 0) + 1; n++; } }); const q = k => (z[k] || 0) / n; ist('Arbeit überwiegt, aber es ist Leben im Haus', q('tisch') + q('tafel') > .45 && q('tisch') + q('tafel') < .72 && q('reden') > .06 && q('kaffee') > .03 && q('terrasse') > .03 && q('server') > .005, Object.entries(z).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + (v / n * 100).toFixed(0) + ' %').join(', ')); }
  { let gut = true, k = 0; for (let seed = 1; seed <= 60; seed++) { const L = welt([], alle, seed), p = L.per.tobias; for (const n of N) p.v[n] = 50; p.v.ruhe = 8; L.on('geh', e => { if (e.p === 'tobias' && !k0) { k0 = 1; k++; if ((F.tun[e.tut].je.ruhe || 0) <= .3) gut = false; } }); let k0 = 0; lauf(L, 0); for (let i = 0; i < 20; i++) L.schritt(.25); } ist('wer keine Ruhe mehr hat, sucht Ruhe', gut && k > 50, k + ' Entscheidungen'); }
  { const L = welt(), p = L.per.tobias; p.v.ruhe = 50; L.vorfall('tobias', 'ping'); const a = 50 - p.v.ruhe, w = p.wunsch?.fn; const v = p.v.ruhe, bl = L.blasen()[0]; L.G.add(w); const d = L.gelernt(w), dank = p.v.ruhe - v; p.v.ruhe = 50; L.vorfall('tobias', 'ping'); const b = 50 - p.v.ruhe; { const M = welt([], ['halle']); M.vorfall('jonas', 'montag'); const w = M.wuensche()[0]; ist('fehlt die Abteilung noch, wird sie genannt', w?.umbau === 'uhr' && M.menue('jonas')[1].geht === false && /umsteigen/.test(M.menue('jonas')[1].grund), M.menue('jonas')[1].grund); } ist('Vorfall weckt Wunsch, Lernen löst ihn, danach trifft es milder', w === 'halle-mute-snooze' && bl.fn === w && d.includes('tobias') && dank > 0 && b < a / 3, a.toFixed(1) + ' gegen ' + b.toFixed(1)); L.tempo = 0; for (let i = 0; i < 40; i++) L.schritt(1); L.vorfall('tobias', 'urlaub'); const x = L.per.tobias.blase; ist('was es noch nicht gibt, wird so genannt', !p.wunsch && x?.kommt === 'post-out-of-office' && /geplant|Arbeit/.test(x.grund), x?.grund); }
  { const L = welt(); L.schritt(1); ist('Anhalten und Loslassen', L.halt('jonas') && L.per.jonas.zu === 'halt' && (() => { for (let i = 0; i < 200; i++) L.schritt(.5); return L.per.jonas.zu === 'halt'; })() && (L.los('jonas'), L.schritt(1), L.per.jonas.zu !== 'halt')); { const M = welt(), q = M.leute.find(p => p.v && p.zu !== 'weg').id; let n = 0; M.on('steht', () => n++); M.halt(q); ist('Anhalten meldet sich bei der Grafik', n === 1); } L.per.anna.zu === 'weg' || ist('Bitte geht vor eigenem Willen', L.bitte('anna', 'kaffee') && (L.schritt(1), L.per.anna.tut === 'kaffee')); }
  { const L = welt(); L.halt('jonas'); let n = 0; L.on('nacht', () => n++); for (let i = 0; i < 1600; i++) L.schritt(.25); const v = n; L.los('jonas'); for (let i = 0; i < 40; i++) L.schritt(.25); ist('während du mit jemandem redest, wird es nicht Nacht', v === 0 && n === 1); }
  { const L = welt(); let leer = 0, morgen = 0; L.on('nacht', () => leer = L.leute.filter(p => !p.robot && p.zu !== 'weg').length); lauf(L, 1); for (let i = 0; i < 400; i++) L.schritt(.25); morgen = L.leute.filter(p => p.zu !== 'weg').length; ist('Feierabend ist Feierabend, am Morgen sind alle wieder da', leer === 0 && morgen === L.leute.length, morgen + ' Leute'); }
  { const L = lauf(welt([], start, 3), 2), d = JSON.parse(JSON.stringify(L.sichern())), M = welt([], start, 9); ist('Speichern und Laden', M.laden(d) && M.tag === L.tag && Math.round(M.per.anna.v.ruhe) === Math.round(L.per.anna.v.ruhe) && !M.laden({ v: 9 }), JSON.stringify(d).length + ' Zeichen'); }
  { const L = welt(), n = L.per.nova; ist('digitale Kollegen haben keine Laune', n.v === null && L.kristall('nova').robot && L.karte('nova').werte.length === 0 && L.menue('nova').length === 4); L.vorfall('anna', 'suche'); ist('Kreismenü gerade und höchstens sechs', L.menue('anna').length === 6 && L.menue('anna')[1].id === 'helfen' && L.menue('jonas').length === 6); }
  { const L = welt([], start, 2, { extern: true }), auf = []; L.on('geh', e => auf.push([e.p, L.echt + e.eta])); let hang = 0; for (let i = 0; i < 4000; i++) { L.schritt(.05); for (const a of auf.splice(0)) a[1] <= L.echt ? L.da(a[0]) : auf.push(a); } const M = welt([], start, 2, { extern: true }); for (let i = 0; i < 1000; i++) M.schritt(.25); for (const p of M.leute) if (p.zu === 'geht') hang++; ist('läuft mit Ankunft von außen, und ohne Meldung bleibt niemand stecken', hang < 13); }
  { const mehr = leute.concat(Array.from({ length: 26 }, (_, i) => ({ id: 'a' + i, haus: alle[i % 13], platz: 1 + (i / 13 | 0), robot: i % 3 === 0 }))), t = (l, L = welt(da, alle, 1, { leute: l })) => { for (let i = 0; i < 400; i++) L.schritt(1 / 60); const a = process.hrtime.bigint(), n = 30000; for (let i = 0; i < n; i++) L.schritt(1 / 60); return Number(process.hrtime.bigint() - a) / n / 1e3; }, a = t(leute), b = t(mehr); { const L = welt(da, alle, 4, { leute: mehr }); let pl = true; lauf(L, 2, L => { const w = new Set(); for (const p of L.leute) if (p.platz) { const k = p.platz.x + '|' + p.platz.z; if (w.has(k)) pl = false; w.add(k); } }); ist('auch mit 40 Leuten sitzt niemand auf dem Schoß', pl); } ist('kostet je Bild fast nichts', b < 100, leute.length + ' Leute ' + a.toFixed(1) + ' µs, ' + mehr.length + ' Leute ' + b.toFixed(1) + ' µs'); }
  console.log(`\n${ok} bestanden, ${nein} fehlgeschlagen`); process.exitCode = nein ? 1 : 0;
}
