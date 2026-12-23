# 3D-Stile: mehrere Spiele, eine Firma

Der Auftraggeber will **mehrere wirklich verschiedene 3D-Spielstile**, die auf dem iPhone genauso flüssig laufen wie am Computer. Überall gilt die Idee **Simulation in der Simulation**: Man sieht eine kleine 3D-Welt, darin arbeiten Menschen und KI-Kollegen an Computern, und auf jedem dieser Computer läuft sichtbar echte Arbeit in Fenstern. Man geht näher heran, bis das Fenster den Bildschirm füllt, sieht live zu, spult zurück (Zeitkapsel), redet, entscheidet oder übernimmt.

`QUALITAET.md` gilt ganz. 3D ist nie Selbstzweck: Der Stil muss etwas **leichter verständlich** machen als eine flache Liste. Der Satz dazu steht oben in jeder Datei.

## Vier Stufen der Nähe (in jedem Stil gleich, damit man es nur einmal lernt)
1. **Welt:** alles auf einen Blick. Wer arbeitet, wer wartet auf mich, wer ist fertig, sieht man an Haltung und Licht.
2. **Platz:** Tipp auf eine Person oder eine Abteilung. Kamera fährt hin (höchstens 0,9 s, abbrechbar). Man sieht Gesicht, Haltung und Bildschirm.
3. **Bildschirm:** Tipp auf das Fenster. Es füllt den Schirm, gestochen scharf als DOM (`V.arbeit.schirm` oder `V.fenster`), nicht als Textur. Zeitkapsel, Reden, Ja und So nicht im Daumenbereich.
4. **Selbst:** `V.arbeit.uebernimm(id)` öffnet den Klickweg im laufenden Macro.
Zurück geht es immer mit einem Knopf unten links, mit Escape und mit Zusammenziehen zweier Finger. Nie mehr als zwei Tipps bis zum Bildschirm.

## `js/drei.js`: die gemeinsame kleine 3D-Bühne
Probeseite mit allen Stilen und Bausteinen: `tools/pruefen/drei.html?stil=comic&licht=tag&szene=firma&stufe=1`. Einheit ist der Meter, der Boden liegt bei y 0, Vorderseiten zeigen nach +z, `r` dreht um die Hochachse.

```js
start(host) {
  const b = V.drei.auf(host, { stil: 'comic', licht: 'tag', kamera: { art: 'schraeg', auf: [[-8, 0, -6], [8, 0, 6], [-8, 0, 6], [8, 0, -6]], nah: 4 } });
  if (!b) return flach(host);                              // kein WebGL2 oder Stufe 0: dieselben Inhalte flach
  b.raender({ oben: 64, unten: 96 });                      // Platz für deine Leisten, in Bildpunkten. Kamera und Schilder halten ihn frei
  b.netz(b.form('kasten', 16, .4, 12, .2), b.stoff({ farbe: '#e8e0d2' }), [{ p: [0, -.4, 0] }]);
  for (const [i, k] of V.kollegen.entries()) {
    const p = b.platz(k.id, { x: i * 3 - 6, z: 0, r: Math.PI + .4 });   // Tisch, Stuhl, Bildschirm mit laufender Arbeit, Figur mit Haltung aus V.status
    const s = b.schild(V.el('span', 'dr-n', k.name), p.figur, { vorrang: 1 }); s.e.style.setProperty('--k', k.farbe);
    b.tipp(p, () => b.fahr(p), { name: k.name });                       // Stufe 2: Platz
    b.tipp(p.schirm, () => b.stufe < 2 ? b.fahr(p) : b.nah(p.schirm), { name: `Bildschirm von ${k.name}` }); // Stufe 3: Bildschirm
  }
  return { zu: () => b.zu() };
}
```

| Aufruf | Was er tut |
|---|---|
| `V.drei.auf(host, o)` | Bühne öffnen, eine offene wird vorher geschlossen. `null`, wenn es nicht geht. `o`: `stil`, `licht`, `kamera`, `himmel` (`'#farbe'`, `['oben', 'unten']`, `'durchsichtig'`, sonst aus Licht und Thema), `nebel: [nah, fern]`, `rand`, `leute` (höchstens so viele Figuren, 48), `knopf: false` (eigener Zurück-Knopf), `schatten: false`, `frei: false` (nichts versenken, siehe unten), `dreiecke` (eigene Obergrenze), `name`, `flach()` (Kontext kam nicht wieder) |
| `V.drei.kann` | `false` ohne WebGL2 oder bei Stufe 0 |
| `V.drei.vorab()` `V.drei.misch(a, b, t)` | Figuren schon laden, solange die Auswahl offen ist · zwei Farben mischen → `'#rrggbb'`, zum Beispiel Wände `misch('#ffffff', abteilung.farbe, .5)` |
| `b.fertig` | Versprechen: alles übersetzt, erstes Bild steht |
| `b.szene` `b.kamera` `b.T` `b.w` `b.h` `b.farben` | Three-Szene, Kamera, THREE, Größe in Bildpunkten, Farben des Themas (`grund flaeche papier schrift leise linie taste akzent gelb gruen dunkel`) |
| `b.stoff({ farbe, rau, glanz, leuchtet, klar, ecken, beide })` | Material im Stil, geteilt. `ecken: true` für Formen mit eingebauten Farben |
| `b.form(name, …maße)` | Form einmal bauen und teilen: `kasten(b, h, t, rundung, feinheit)`, `scheibe(r, h, ecken)`, `rohr`, `kugel`, `ebene(b, t)`, `klotz(nx, nz, h)`, Möbel: `tisch stuhl monitor tasten tasse buch pflanze baum lampe regal sofa runder` |
| `V.drei.form.bau(k => k.box(…).cyl(…))` | eigenes Stück aus vielen Teilen und Farben mit `V.Kit`. Teile in reinem Weiß nehmen die Farbe des Stücks an |
| `n = b.netz(geo, stoff, liste, { schatten, linie, platz, bleibt })` | viele gleiche Dinge in **einem** Zeichenaufruf. `liste`: `[{ p: [x, y, z], r: Drehung, s: Größe, c: Farbe }]`. `n.dazu(x)` → Nummer, `n.setz(i, x)`, `n.nimm(i)`, `n.weg()` |
| `b.stell('pflanze', { p, r, s, c })` | Möbel aus dem Vorrat, gleiche teilen sich einen Aufruf → `setz`, `weg`. Eigene Möbel: `V.drei.moebel.theke = k => k.box(…)` |
| `b.noppen(x, z, b, t, { y, c, f })` | Steckfelder auf einer Fläche für den Stil `klotz` |
| `b.fleck(x, z, b, t, { r, y, weich, kraft })` | weicher Schatten am Boden, alle zusammen ein Aufruf |
| `f = b.wer(id, { x, z, r, y, sitz, haltung, folgt })` | Figur. Folgt von selbst `V.status`, außer du gibst `haltung` oder `folgt: false`. Haltungen: `tippen klicken lesen telefon reden zeigen melden winken trinken stehen sitzen jubeln weg`, dazu jede Tätigkeit aus `V.tun`. `f.hin(x, z)` oder `f.hin([[x, z], …])` → Versprechen, `f.heim()` zurück an den Platz, `f.haltung(tut)`, `f.redet(an)`, `f.schau([x, y, z])`, `f.kopf()`, `f.weg()` |
| `s = b.schirm(id, { b, h, x, y, z, r })` | Bildschirm mit der laufenden Arbeit aus `V.fenster.maler`. Statt `id` geht `{ mal(ctx, b, h), marke() }`. `s.zeitpunkt({ quelle })` für den Rückblick, `s.warnt(an)` gelber Rand |
| `p = b.platz(id, { x, z, r })` | ganzer Arbeitsplatz → `figur`, `schirm`, `blick({ neig, seite })`, `weg()`. `spiegel: true`, wenn die Kamera von der anderen Seite kommt. Dazu `farbe`, `kram: false`, `schirm: false`, `figur: false` |
| `b.schild(el, ort, { vorrang, hoch, ab, amRand, immer })` | DOM-Schild. `ort`: Punkt, Figur oder Funktion. Hoher Vorrang gewinnt, wenn es eng wird. `amRand` bleibt am Bildrand sichtbar, `ab` nur bis zu dieser Entfernung. Fertige Klasse `dr-n`, gelb mit `data-st="wartet"` |
| `b.tipp(ding, f, { name, vorrang })` | antippbar, mindestens 44 px, dazu ein Knopf für Tastatur und Vorlesen. `ding`: Figur, Bildschirm, Platz, Netz-Stück `{ netz, i }`, Three-Objekt oder Kasten `[[x, y, z], [x, y, z]]` |
| `b.fahr(ziel, dauer)` | Kamerafahrt → Versprechen (`false`, wenn abgebrochen). `ziel`: Platz oder `{ ziel, weit, dreh, neig, auf: [Punkte], stufe, frei: [Punkte] }`. Steht am Platz jemand auf, rückt die Kamera nach, bis man sie selbst bewegt |
| Freie Sicht | Ab Stufe 2 sinkt in den Boden, was zwischen Kamera und Ziel steht (Wände, Regale, Pflanzen), und kommt beim Zurückgehen wieder. Wer davor steht, wird so lange ausgeblendet, vor dem Bildschirm (Stufe 3) auch die Person selbst. Schreibtische bleiben. Einzelne Netze nehmen mit `{ bleibt: true }` nicht teil, eigene Ziele nennen mit `frei` die Punkte, die man sehen soll |
| `b.nah(s)` | vor den Bildschirm fahren und dann denselben Schreibtisch scharf als Fenster zeigen, mit Zeitkapsel, Ja und Nein, Selbst machen |
| `b.zurueck()` `b.heim()` `b.stufe` `b.kannZurueck` | eine Stufe zurück, zur Übersicht, wo man ist. Knopf unten links, Escape und zwei Finger zusammen sind schon angeschlossen |
| `b.raste([{ p, r, weit, f }])` | nach dem Schieben rastet die Kamera bei nahen Zielen ein |
| `b.hoert('stufe' \| 'stand' \| 'farben' \| 'groesse' \| 'leer' \| 'ueber' \| 'nah' \| 'weg' \| 'wieder' \| 'flach', f)` | Ereignisse → Abmelden. `nah` kommt, wenn der scharfe Bildschirm offen ist, `leer` beim Tipp daneben, `ueber` unter dem Mauszeiger. `stand` kommt mit jeder Änderung aus `V.status` |
| `b.takt(f)` `b.neu()` `b.ruhe(an)` | `f(d, zeit)` je Bild, gib `false` zurück, wenn nichts mehr läuft, sonst zeichnet die Bühne ständig. Ein Bild anfordern. Figuren anhalten |
| `b.ins([x, y, z])` `b.boden(px, py)` | Ort in der Welt → Bildpunkte und zurück auf den Boden |
| `b.mass()` | Zeichenaufrufe, Dreiecke, Texturen, MB, Rechenzeit |
| `b.zu()` | räumt alles auf: Formen, Texturen, Zuhörer, Grafikkontext |

Kamera: `schraeg` schiebt mit einem Finger, `frei` kreist um das Ziel, `ich` steht drin und schaut (`ziel` ist dort der Ort der Augen, ein Tipp auf den Boden geht hin). Zwei Finger zoomen und drehen, Rad zoomt zum Zeiger, rechte Maustaste dreht, Pfeile schieben, Plus und Minus, Q und E, Pos1.

Höchstens **ein** WebGL-Kontext gleichzeitig. Die große Welt ruht, solange eine Bühne offen ist: Steht sie gerade da, zeichnet sie nicht. Schläft sie im Hintergrund (Ansichten mit `welt: false`), gibt sie ihren Kontext frei und baut sich beim nächsten Besuch neu auf. Neue Ansichten melden sich mit `welt: false` an und prüfen selbst `V.drei.kann`.

### So wird eine Ansicht gut
```js
// Räume aus den Daten, 6 bis 24 Stück: eine Bodenform, eine Wandform, alles andere macht die Bühne
const l = V.abteilungen.alle(), n = Math.ceil(Math.sqrt(l.length * b.w / b.h)), ort = i => [(i % n) * 5.2, Math.floor(i / n) * 5.2];
b.netz(b.form('kasten', 4.8, .3, 4.8, .14), b.stoff({}), l.map((a, i) => ({ p: [ort(i)[0], -.3, ort(i)[1]], c: V.drei.misch('#fff6ea', a.farbe, .3) })));
b.netz(b.form('kasten', 4.8, 1.4, .16, .06), b.stoff({}), l.map((a, i) => ({ p: [ort(i)[0], 0, ort(i)[1] - 2.3], c: V.drei.misch('#ffffff', a.farbe, .6) })));

// Jemand geht zu einem Kollegen, redet und geht zurück. Unterbricht man es, löst das Versprechen mit false
if (await f.hin([[2, 0], [2, 4]])) { f.redet(true); setTimeout(() => { f.redet(false); f.heim(); }, 2500); }

// Wer auf dich wartet, bekommt ein gelbes Schild, das auch am Bildrand sichtbar bleibt
b.hoert('stand', m => { for (const { id, schild } of plaetze) { const x = m.get(id); schild.e.dataset.st = x?.tut || ''; schild.e.textContent = x ? V.status.wort(x) : ''; } });
const s = b.schild(V.el('button', 'dr-n', 'Luma wartet auf dich'), p.figur, { vorrang: 9, amRand: true }); s.e.dataset.st = 'wartet'; s.e.onclick = () => b.fahr(p);

// Eigene Bewegung: solange etwas läuft true, danach false. Sonst zeichnet das Handy ohne Grund
let t = 0; const ab = b.takt(d => { t += d; wagen.setz(0, { p: [Math.min(t, 4), 0, 0] }); return t < 4; });
```
- Gleiche Dinge immer als **ein** `b.netz` mit vielen Stücken und eigener Farbe je Stück, nie als viele einzelne Netze. Das hält die Zahl der Zeichenaufrufe klein.
- `kamera.auf` mit den Ecken der Szene angeben, dann passt die Übersicht in jedes Format, auch nach dem Drehen des Handys. Im Hochformat lieber mehr Reihen als Spalten bauen, dann sind die Räume größer.
- Mehr als acht Schilder auf dem Handy werden von selbst kleiner. Wichtiges trotzdem mit `vorrang` nach oben nehmen und den Rest weglassen.
- Leisten der Ansicht liegen über der Bühne und werden mit `b.raender` gemeldet. Der Knopf „Zurück“ richtet sich nach der CSS-Variable `--dr-unten` (Abstand vom unteren Rand).
- Drehrichtung: Wer mit `r: Math.PI + .4` sitzt, zeigt der Übersicht den Rücken und den Bildschirm. Wer mit `r: .4` sitzt, zeigt das Gesicht.
- Ob es gerade ruckelt, steht in `b.mass()`. Für den Vergleich auf echten Geräten: `tools/pruefen/drei.html` ohne `nackt` zeigt die Werte unten rechts.

### Gemessen (Probeszene: 13 Räume, 30 Figuren, 13 Bildschirme, alle Möbel und Schilder)
| | Grenze | Welt, ohne Linie | Welt, `comic` | iPhone-Kennung, Dichte 3, Stufe 3, `comic`, schlechtester Ausschnitt |
|---|---|---|---|---|
| Zeichenaufrufe | 90 | 19 | 33 | 37 |
| Dreiecke | 120 000 | 47 452 (`klotz` 31 908) | 94 694 | 109 034 |
| Texturen | 48 MB | 5 MB | 5 MB | 6 MB, mit großer Schattenkarte auf echter Grafik gerechnet 22 MB |
| Bildschirme | 4 große, 1 je Bild neu | erfüllt, dazu bis 32 kleine | erfüllt | erfüllt |
| Rechenzeit in JS je Bild, ohne Zeichnen (Mittelwert, nicht gedrosselt) | | 0,7 ms | 0,4 bis 0,6 ms | |

Einzelne Bilder, in denen ein Bildschirm neu gemalt wird, brauchten auf dem stark ausgelasteten Prüfrechner bis zu 15 ms, deshalb höchstens einer je Bild. Ein Wächter hält die Dreiecke ein: Wird es zu viel, nehmen entferntere Figuren früher das gröbere Netz. Zehnmal öffnen: Zuhörer (155), Knoten (395) und Speicher (8 MB) bleiben gleich, es lebt immer genau ein Grafikkontext der Bühne. Alles auf dem Prüfrechner mit Software-Grafik gemessen. Bildrate, Wärme und Akku auf echten iPhones und Android-Handys sind **nicht geprüft**.

## `js/fenster.js`: alle Arten von Fenstern
```js
f = V.fenster.bau(art, inhalt)   // DOM, Seitenverhältnis 1.6, scharf in jeder Größe. f.el · f.stand(schritt) · f.mal(ctx, b, h) für die 3D-Textur
// art: 'macro' (Klickweg-Bild) · 'browser' (Webseite mit Adresszeile) · 'tabelle' · 'text' · 'pdf' · 'folien' · 'ordner' · 'terminal' · 'code' · 'chat' (Handy) · 'video' (Anruf) · 'kalender' · 'karte'
V.fenster.von(id)                // alle Fenster, die ein Mensch oder KI-Kollege gerade offen hat: [{ art, titel, vorn, schritt, seit }]
V.fenster.stapel(id, { quelle }) // kleiner Schreibtisch mit überlappenden Fenstern, das vordere arbeitet, Taskleiste zum Umschalten. quelle aus V.zeit
V.fenster.thema(name)            // 'hell' | 'dunkel' | 'kira' | 'warm' | 'nacht': das Aussehen von Macro auf alle Fenster
```
Fenster fremder Programme sind **eigene, neutrale Zeichnungen** („Tabelle“, „Webseite“), keine nachgebauten Marken. Inhalte passen zum laufenden Auftrag und sind erfunden. Macro-Fenster zeigen die echten Aufnahmen.

## Grenzen für das iPhone (und jedes Mittelklasse-Handy)
- (Räume, Häuser, Bahnhöfe: aus `V.abteilungen.alle()`, 6 bis 24 Stück, siehe ANSICHTEN.md, nicht fest 13.)
- Höchstens 90 Zeichenaufrufe, 120 000 Dreiecke, 48 MB Texturen, vier Bildschirm-Texturen à 512 × 320, davon höchstens eine je Bild erneuert (`createImageBitmap` nur mit Ausweichweg).
- Pixelverhältnis aus `V.Quality`, nie über 2. Keine Nachbearbeitung unter Stufe 3: Tiefenunschärfe dort mit CSS (`backdrop-filter` auf Rändern) oder vorgerechnet.
- Keine Echtzeitschatten unter Stufe 2, dort weiche Schattenflecken. Keine Shader mit Schleifen über 8, `mediump` wo es reicht, keine `gl_FragDepth`.
- Steht die Szene, wird nicht gezeichnet. Im Hintergrund ganz aus. `webglcontextlost` abfangen und wieder aufbauen.
- `100dvh`, sichere Ränder (`env(safe-area-inset-*)`), `touch-action: none` nur auf der Bühne, kein Doppeltipp-Zoom, kein Gummiband. Ton erst nach einem Tipp.
- Kein Handy-Browser außer Chromium ist hier vorhanden: Ob es auf echten iPhones stimmt, wird ehrlich als „nicht geprüft“ gemeldet.

## Farben und Themen
Jeder Stil liest die Farbwelt aus `V.thema` und hell oder dunkel. Dazu kommt „Macro“ als Thema: Flächen, Schrift, Rundungen und Akzent wie im Programm. KIRA-Gelb ist die Farbe für „du bist dran“.
