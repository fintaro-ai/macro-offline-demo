# Öffentliche Fassung: im Browser, als App auf dem Home-Bildschirm, später im Store

Zweck: Jeder öffnet das Spiel über eine Adresse, legt es als App auf das Gerät und spielt auch ohne Netz weiter. Es sind nur statische Dateien. Alle Adressen sind relativ, darum läuft es in jedem Unterordner, zum Beispiel auf GitHub Pages.

## Bauen

```
QUELLE=https://… ADRESSE=https://…/kira-firmenspiel/ sh tools/web.sh
```

Das Ergebnis liegt in `../game-web/`. Diesen Ordner schreibt nur `tools/web.sh`.

- `QUELLE`: Adresse des vollständigen Quelltexts zu genau dieser Fassung. Die AGPL v3 verlangt ihn, sobald andere das Spiel über das Netz benutzen. Leer lässt den Verweis auf das Ursprungsprojekt stehen. Dort fehlen unsere Änderungen, darum vor dem Veröffentlichen setzen. Die Adresse steht dann im Menü, auf der Lizenzseite und in `LIZENZEN.txt`. Fehlt sie, sagt der Bau „ACHTUNG“.
- `ADRESSE`: wo das Spiel liegt, mit `/` am Ende. Damit zeigen Nachrichten-Apps beim Teilen ein Vorschaubild.
- `SICHTEN`: nur bestimmte Ansichten, zum Beispiel `"zuschauen fern satz"`. Leer nimmt alle.
- `STRENG=0`: Funde nur melden, nicht abbrechen.

Was passiert: `tools/ausgabe.sh` stellt alles in einem Zwischenordner zusammen. `tools/web/bauen.py` macht daraus drei Skript-Bündel und einen Stil, schreibt Kopf, Manifest, Lizenzseite und Service Worker. `tools/web/pruefen.py` sucht in Texten, Dokumenten und übersetzten Programmteilen nach Zugangsdaten, persönlichen Angaben, Pfaden, internen Adressen und zu großen Dateien. Erst wenn das klappt, kommt es ans Ziel. Geschrieben wird nur, was sich geändert hat.

Einmal vorher: `npm install --prefix tools/web`. Damit verkleinert der Bau die Skripte, das spart rund 100 KB beim ersten Laden. Ohne dieses Werkzeug geht es auch, nur etwas langsamer beim Laden.

Geprüfte Funde stehen mit Begründung in `tools/web/bekannt.txt`. Alles, was dort nicht steht, meldet der Lauf als neu. Lies diese Zeilen vor jeder Veröffentlichung.

## Veröffentlichen auf GitHub Pages

1. Neu bauen, Meldungen lesen.
2. Den Inhalt von `../game-web/` in den Zweig legen, aus dem Pages liest. Die Datei `.nojekyll` muss mit.
3. In den Einstellungen des Projekts Pages einschalten und HTTPS erzwingen. Ohne HTTPS gibt es keine App und kein Mikrofon.
4. Die Adresse einmal am Handy öffnen, auf „Als App“ tippen, Flugmodus an, App öffnen.

Ohne GitHub geht jeder Anbieter für statische Dateien. `sw.js` darf er höchstens kurz zwischenspeichern.

## Was die App kann

- **Ältere Handys:** Das Spiel läuft ab iOS 16.4 und Chrome 111. Browser ohne `light-dark()` (iPhone vor iOS 17.5) laden über `start.js` eine zweite, umgewandelte Stildatei. Noch ältere sehen statt einer leeren Seite einen Satz. Prüfen: `node tools/web/aelter-test.js <Web-Ordner>`. Echte alte Geräte sind nicht getestet.
- **Installieren:** Android und Computer über den Browser, iPhone und iPad über eine kurze Anleitung in Bildern. Sie passt sich an: Safari ab Fassung 26 versteckt „Teilen“ hinter drei Punkten. Fragt ein Android-Browser nicht von selbst, zeigt dieselbe Stelle den Weg über sein Menü. Gefragt wird nach dem ersten Erfolg, höchstens dreimal, abschaltbar. Der feste Platz ist im Menü und im Blatt „Ansicht“.
- **Ohne Netz:** Das Grundgerüst (unter 6 MB) liegt nach dem ersten Besuch auf dem Gerät. Bilder, Macro und Stimmen kommen beim Benutzen dazu. Dazu holt die App nach etwa zwölf Sekunden im Hintergrund die Bildschirme der nächsten Aufträge, damit niemand ohne Netz vor leeren Bildschirmen sitzt: im WLAN alle Aufträge der KI-Kollegen (rund 9 MB), ohne Angabe zum Netz nur den ersten je KI-Kollege (rund 3 MB), im Mobilfunk und beim Datensparen nichts. iPhones sagen nicht, welches Netz sie benutzen. Unter „Für unterwegs“ holt man sie ganz, mit Größe, Fortschritt und Abbrechen.
- **Neue Fassung:** Im Hintergrund geladen, dann ein Hinweis mit einem Knopf. Nie ein Neuladen mitten im Spiel. Nur geänderte Dateien werden geholt. Reißt das Netz dabei ab, versucht es die App von selbst noch dreimal.
- **Mehrere Projekte unter einer Adresse:** Auf GitHub Pages teilen sich alle Projekte eines Kontos denselben Browserspeicher. Der Bestand gehört deshalb zum Unterordner, eine zweite Fassung oder ein anderes Projekt daneben bleibt unberührt.
- **Speicher:** Was sich nebenbei ansammelt, bleibt unter 80 MB auf iPhone und iPad, sonst unter 200 MB. Das Älteste geht zuerst. Bewusst geladene Pakete bleiben. Ist das Gerät voll, macht eine neue Fassung sich zuerst selbst Platz. Reicht das nicht, bleibt die alte, und eine Karte sagt es.

`js/app.js` und `css/app.css` gehören dazu und kommen nur in dieser Fassung vor.

## Prüfen

```
node tools/web/server.js                                        # http://localhost:8140/kira-firmenspiel/
sh tools/pruefen/allein.sh node tools/web/test.js tempo         # Ladezeit bei 4G, Größen
sh tools/pruefen/allein.sh node tools/web/test.js ohne          # Manifest, zweiter Besuch, ohne Netz
sh tools/pruefen/allein.sh node tools/web/test.js macro         # Paket laden, Macro ohne Netz
sh tools/pruefen/allein.sh node tools/web/test.js fassung       # Wechsel auf eine neue Fassung, Umzug alter Bestände
BILDER=/tmp/bilder sh tools/pruefen/allein.sh node tools/web/test.js bilder
```

Dazu Playwright, zum Beispiel mit `NODE_PATH=$(npm root -g)`. App-Zeichen und Startbilder neu machen: `tools/web/zeichen.js`, dann `tools/web/zeichen.py`. Bildschirmfotos fürs Manifest: `tools/web/bilder.js`. Danach neu bauen.

## Als echte App für iPhone, iPad und Android

`mobil/` ist eine **Vorbereitung** mit Capacitor 9. Geprüft ist nur das Anlegen: Mit Node 24 entstehen beide Projekte, App-Zeichen, Startbild und Mikrofon stehen darin. Gebaut und auf einem Gerät ausprobiert wurde nichts.

Einmal: im Projekt `sh tools/web.sh` laufen lassen, in `mobil/capacitor.config.json` die `appId` auf die eigene Kennung setzen. Sie lässt sich nach der ersten Veröffentlichung nicht mehr ändern.

```
cd mobil
npm install
npm run ios        # nur auf einem Mac mit Xcode: legt das Projekt an und öffnet es
npm run android    # überall mit Android Studio: legt das Projekt an und öffnet es
npm run neu        # nach jedem neuen Bau der Web-Fassung
```

Du brauchst Node 24 oder neuer. Die App läuft ab iOS 16.4 und auf Android mit aktuellem Browserbaustein (Chrome 111 oder neuer). In der App liegt alles von Anfang an auf dem Gerät, darum gibt es dort keinen Service Worker und kein „Für unterwegs“. `anpassen.mjs` trägt App-Zeichen, Startbild und die Begründung für das Mikrofon ein.

Vor dem Einreichen klären:

- **Lizenz:** Der Macro-Client steht unter der AGPL v3. Die Bedingungen des App Store gelten als schwer damit vereinbar. Hol dir vorher die Zustimmung aller, die Rechte daran haben, oder rechtlichen Rat. Die Web-Fassung ist davon nicht betroffen.
- **Inhalt:** Apple lehnt Apps ab, die nur eine Internetseite zeigen. Das Spiel liegt ganz auf dem Gerät und geht ohne Netz, sag das in der Einreichung.
- **Diktat:** Die Spracherkennung des Browsers fehlt in dieser Hülle womöglich. Tippen geht immer. Für echtes Diktat braucht es ein Zusatzmodul.
- **Ausprobieren:** Das laufende Macro im Rahmen, Ton, Tastatur, Zurück-Taste und Speicher auf echten Geräten.
