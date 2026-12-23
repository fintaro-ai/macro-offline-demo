# Die Demo statisch hosten (GitHub Pages)

Die Demo ist eine Sammlung von Dateien: eine HTML-Seite, JavaScript, CSS, WebAssembly, Schriften, Bilder. Sie braucht
keinen Server, der rechnet. Jeder Webserver, der Dateien ausliefert, reicht aus, auch GitHub Pages. Das Demo-Backend
läuft im Browser, und die lokale KI rechnet auf der Grafikkarte der Besucherin.

Es gibt drei Auslieferungen aus demselben Quellstand:

| Auslieferung | Wofür | Größe | Wo sie liegt |
| --- | --- | --- | --- |
| **Statische Website** (dieses Dokument) | Ein Link, der in jedem Browser sofort läuft | 280 MB, 4 205 Dateien, größte Datei 20,8 MB | GitHub Pages oder ein beliebiger Webserver |
| **Eine HTML-Datei** (`scripts/offline-html`) | Doppelklick ohne Internet und ohne Server | weit über 100 MB in einer Datei | Release-Anhang, siehe [unten](#die-einzelne-html-datei) |
| **Build unter `/app`** (wie macro.com) | Betrieb hinter einem eigenen Webserver unter `/app/` | 269 MB ohne Source-Maps | eigener Server |

## Kurzfassung für die Veröffentlichung

**Aktueller Stand:** Die Demo läuft unter https://fintaro-ai.github.io/macro-offline-demo/ aus dem Branch `gh-pages`
(Settings → Pages → Source: „Deploy from a branch“). Den Branch füllt ein lokaler Build, ohne GitHub Actions:

```sh
cd apps/web && VITE_DEMO_BASE=./ VITE_DEMO_SOURCEMAP=false VITE_DEMO_PAGES=true bunx vite build -c vite.config.ts --mode demo
git fetch --depth 1 <remote> gh-pages && mkdir -p /tmp/mit && git -C ../.. archive FETCH_HEAD:firmenspiel --prefix=firmenspiel/ | tar -x -C /tmp/mit
node ../../scripts/demo-pages/pack.mjs dist /tmp/site --base-path=/macro-offline-demo/ --add=firmenspiel=/tmp/mit/firmenspiel
cd /tmp/site && git init -b gh-pages && git add -A && git commit -m "publish" && git push -f <remote> gh-pages
```

**Das Firmenspiel liegt daneben.** Unter `firmenspiel/` steht auf derselben Website ein eigenes Spiel
(`apps/firmenspiel`, dort `README.md`). Jede Veröffentlichung ersetzt den ganzen Branch. Ohne `--add=firmenspiel=…`
verschwindet das Spiel, deshalb holt die zweite Zeile oben seinen veröffentlichten Stand. Der Workflow unten nimmt den
Ordner noch nicht mit.

Der Weg über den Workflow unten braucht eingeschaltete Actions im Repository (Settings → Actions → General); bisher
lief dort kein einziger Lauf.

1. **Settings → Pages → Build and deployment → Source: „GitHub Actions“** wählen. Mehr ist in den Einstellungen nicht
   nötig. Ohne diesen Schritt bricht der Workflow im Schritt „Configure Pages“ ab.
2. **Actions → Demo Pages → Run workflow** starten (Branch wählen, Eingaben siehe [unten](#der-workflow)).
3. Die Adresse steht danach im Lauf unter „Publish“ und in Settings → Pages. Für dieses Repository lautet sie
   `https://<organisation>.github.io/macro-offline-demo/`.

Der Workflow läuft bei jedem Push auf `main`, der die Demo berührt (`apps/web`, `packages`, `static_assets`, die Pack-Skripte, der Workflow selbst), und zusätzlich von Hand mit eigenen Eingaben. Bei einem Push gelten die Standardwerte: keine KI-Modelle, Videos enthalten, Quelle = dieses Repository. Solange Pages in den Einstellungen nicht eingeschaltet ist, veröffentlicht kein Lauf etwas.

## Was vor der Veröffentlichung zu entscheiden ist

**Die Seite ist öffentlich.** Eine Pages-Website ist für alle erreichbar, die die Adresse kennen, auch wenn das
Repository privat ist. Eine Zugriffsbeschränkung auf Organisationsmitglieder („private Pages“) gibt es nur mit GitHub
Enterprise Cloud. Pages für private Repositories setzt außerdem einen bezahlten Plan voraus (Pro, Team oder
Enterprise). Die Demo enthält nur erfundene Daten (Alpenblick Software GmbH, Domains auf `.example`), aber den
vollständigen Client-Code samt der integrierten, noch unveröffentlichten Upstream-Änderungen.

**AGPL-3.0: Der Quelltext muss angeboten werden.** Das Repository steht unter der AGPL-3.0 (`LICENSE.txt`). Wer die
Demo anderen über ein Netz zugänglich macht, muss ihnen den vollständigen zugehörigen Quelltext anbieten (Abschnitt
13), und zwar den Stand, der tatsächlich läuft, mit allen eigenen Änderungen. Die Besucher erhalten mit der Website
außerdem den ausführbaren Code; auch dafür verlangt die Lizenz den Quelltext (Abschnitt 6). Ein privates Repository
erfüllt das nicht. Möglich sind:

- das Repository öffentlich stellen und im Workflow `source_url` auf den veröffentlichten Stand setzen, oder
- ein Quellarchiv des gebauten Stands an einer öffentlichen Adresse ablegen und diese als `source_url` angeben.

Der Workflow legt `LICENSE.txt` und, mit `source_url`, `SOURCE.txt` in die Website. In der Oberfläche selbst steht der
Hinweis noch nicht: „Über diese Demo“ nennt Version und Upstream-Stand, aber keine Quelladresse. Bis das ergänzt ist,
gehört der Link zum Quelltext dorthin, wo die Adresse der Demo weitergegeben wird.

**Gemeinsamer Ursprung.** Alle Pages-Websites einer Organisation teilen sich `https://<organisation>.github.io`.
Browser trennen Speicher (localStorage, IndexedDB) nach Ursprung, nicht nach Ordner. „Demo-Daten zurücksetzen“ und
jeder Start mit `?demo-reset` oder `?demo-start=…` löschen den gesamten Speicher dieses Ursprungs bis auf die
Einträge der Demo selbst. Liegt dort eine zweite Website, die etwas im Browser speichert, verliert sie es dabei. Eine
eigene Domain oder Subdomain für die Demo (Settings → Pages → Custom domain) vermeidet das. Zwei Demo-Stände unter
verschiedenen Ordnern desselben Ursprungs teilen sich aus demselben Grund eine Demo-Welt.

## Grenzen von GitHub Pages

| Grenze | Wert | Stand der Demo |
| --- | --- | --- |
| Größe einer Datei (Git) | unter 100 MB | größte Datei 20,8 MB (`cache_wasm_bg-….wasm`) |
| Größe der veröffentlichten Website | höchstens 1 GB | 280 MB, ohne Tutorial-Videos 146 MB |
| Bandbreite | 100 GB im Monat (weiche Grenze) | ein erster Besuch lädt rund 15 MB, mit 0,5B-Modell weitere 295 MB |
| Veröffentlichungen | 10 je Stunde (weiche Grenze), Zeitlimit 10 Minuten | ein Lauf je Veröffentlichung |
| Server-Logik, eigene Antwort-Header | keine | nicht nötig, siehe unten |

`scripts/demo-pages/pack.mjs` prüft beide Größen und bricht ab, wenn eine überschritten ist. Source-Maps sind im
Pages-Build nicht enthalten (`VITE_DEMO_SOURCEMAP=false`), und `pack.mjs` lässt `.map`-Dateien in jedem Fall weg.

### Was Pages nicht kann und warum es nicht fehlt

- **Kein COOP/COEP.** Pages sendet keine `Cross-Origin-Opener-Policy`- und `Cross-Origin-Embedder-Policy`-Header. Die
  Seite ist deshalb nicht „cross-origin isolated“, und `SharedArrayBuffer` gibt es nicht. Der Demo-Build braucht
  beides nicht: Kein WASM-Modul verwendet geteilten Speicher, `SharedArrayBuffer` kommt im Build nur in
  Typprüfungen vor (`typeof SharedArrayBuffer`), und `crossOriginIsolated` schaltet allein eine Speichermessung der
  Telemetrie frei, die dann ausbleibt. Das gilt auch für die lokale KI (WebLLM rechnet im Haupt-Thread auf WebGPU).
  Der Browser-Cache für GraphQL (SQLite in einem Worker) ist im Demo-Modus ohnehin abgeschaltet
  (`VITE_DISABLE_BROWSER_TURSO_CACHE=true`). Geprüft auf der gepackten Website: `crossOriginIsolated === false`,
  `typeof SharedArrayBuffer === 'undefined'`, die App startet und alle Routen laden.
- **WebAssembly.** Pages liefert `.wasm` als `application/wasm` aus; damit funktioniert das Kompilieren beim Laden.
  Zwölf WASM-Module gehören zum Build (Loro, Dokument-, Tabellen- und Präsentationsformate, lokale Suche).
- **WebGPU** braucht keine besonderen Header, nur eine sichere Herkunft. Pages liefert über HTTPS.
- **Kein Service Worker.** Die App registriert keinen. `sw.js` im Build meldet nur alte Installationen ab.
- **Keine Umleitungsregeln.** Die Demo routet im Hash (`…/#/mail`), also gibt es auf dem Server nur eine Seite. Für
  Adressen im Stil der Web-App (`…/app/settings/billing`) legt `pack.mjs` eine `404.html` an, die zur Route in der App
  zurückführt. Navigiert die App selbst auf einen solchen Pfad, fängt die Demo das im Browser ab
  (`strayAppUrl` in `src/demo/runtime/app-url.ts`).
- **`.nojekyll`** liegt in der Website, damit Pages keine Dateien aussortiert.

## Der Build für statische Hoster

Der normale Demo-Build erwartet, unter `/app/` zu liegen. Für statische Hoster gibt es einen Schalter, der jede
Adresse relativ zur Seite macht. Ein solcher Build läuft unverändert unter `/<repository>/`, an der Wurzel einer
Domain oder in jedem anderen Ordner.

```sh
cd apps/web
bun run demo:pages:build     # = VITE_DEMO_BASE=./ VITE_DEMO_SOURCEMAP=false VITE_DEMO_PAGES=true vite build --mode demo
cd ../..
node scripts/demo-pages/pack.mjs apps/web/dist site --base-path=/macro-offline-demo/

# Lokal ansehen, wie Pages es ausliefert (nur Dateien, 404.html, keine COOP/COEP-Header):
node scripts/demo-pages/serve.mjs site --base=/macro-offline-demo/ --port=4173
```

| Schalter (nur im Demo-Modus wirksam) | Wirkung |
| --- | --- |
| `VITE_DEMO_BASE=./` | Relative Adressen für Skripte, Styles, Worker, WASM, Schriften, Manifest und Icons. Ohne den Schalter bleibt `/app`. |
| `VITE_DEMO_SOURCEMAP=false` | Keine Source-Maps. |
| `VITE_DEMO_PAGES=true` | Der Demo-Knopf steht unten rechts dauerhaft (nicht nur beim Überfahren der Ecke), auf dem Handy zeigt das Mehr-Menü die Zeile „Demo-Steuerung“ auch ohne `?demo-tools`. Ein Klick öffnet die Demo-Steuerung; dort kopiert „Aktuelle Ansicht teilen“ die Adresse der Seite mit Marke, Themes, Einstellungen und Ansicht, ohne `?demo-tools`. Der Zustand steht dabei gepackt in einem Parameter (`?s=…`, auch eigene Marken-Kits und eigene Themes), sodass der Link in einem frischen Browser dieselbe Ansicht öffnet. Ohne den Schalter bleibt die heiße Ecke (`apps/web/src/demo/README.md`, „Hot corner on the plain page“). |
| `VITE_DEMO_MODELS_URL=./models/` | Ordner der Website mit den Modellen der lokalen KI (siehe unten). `pack.mjs --models` setzt dasselbe nachträglich. |

`pack.mjs DIST SITE` kopiert den Build ohne Source-Maps, schreibt `.nojekyll`, `404.html`, `LICENSE.txt` und
`<SITE>.report.json` und prüft Größen und relative Adressen. Optionen: `--base-path=/ordner/` (für die `404.html`;
ohne Angabe erkennt sie Projektseiten auf `*.github.io` selbst), `--models=<Ordner>`, `--models-url=./models/`,
`--source-url=<Adresse>`, `--no-videos` (lässt die Tutorial-Videos weg, 134 MB), `--add=<Ordner der Website>=<Ordner>`
(legt eine weitere fertige Website daneben, mehrfach möglich).

Die Content-Security-Policy der Demo-Seite erlaubt die eigene Herkunft sowie `data:` und `blob:`. Verbindungen
nach außen erlaubt sie nur zu `https://api.anthropic.com` (Live-Agent mit eigenem API-Schlüssel) und zu
`https://api.fontsource.org` und `https://cdn.jsdelivr.net` (der optionale Schriftkatalog des Branding Studios, den
erst ein Klick auf „Katalog laden“ lädt). Ohne diese Schritte lädt die Seite nichts von fremden Servern. Sie gilt
unabhängig vom Ordner.

## Lokale KI auf der gehosteten Seite

Die lokale KI (WebLLM auf WebGPU) lädt ihr Modell aus einem von zwei Orten:

1. **Von der Website selbst.** Nennt die Seite einen Modellordner
   (`<meta name="macro-demo-models" content="./models/">`), bietet der Abschnitt „Lokale KI (WebGPU)“ in den
   Demo-Steuerungen das Modell direkt an. „Modell laden“ kopiert es einmal in den Speicher des Browsers; danach
   startet es ohne Download. Beim Seitenaufruf wird nur `models/manifest.json` gelesen.
2. **Aus einem lokalen Ordner**, den die Besucherin auswählt, wie bisher. Das funktioniert auf jeder Auslieferung und
   hat Vorrang vor dem Ordner der Website.

Der Ordner muss zur selben Herkunft gehören wie die Seite. Eine Adresse auf einem anderen Host wird ignoriert: Die
Demo lädt keine Modelle von fremden Servern, und die Content-Security-Policy würde es blockieren.

| Modell | Größe | Größte Datei | Auf Pages |
| --- | --- | --- | --- |
| Qwen 2.5 0.5B, q4f32 (jede WebGPU-Grafikkarte) | 295 MB | 68 MB | ja, Website dann 570 MB |
| Qwen 2.5 0.5B, q4f16 und q4f32 | 591 MB | 68 MB | ja, Website dann 866 MB |
| Qwen 2.5 1.5B, q4f16 (Standard im lokalen Ordner) | 886 MB | 117 MB | nein: eine Datei über 100 MB, Website über 1 GB |

Für Pages kommt also das 0.5B-Modell in Frage. Das 1.5B-Modell antwortet besser, vor allem auf Deutsch, und bleibt
dem lokalen Ordner vorbehalten:

```sh
cd apps/web
bun src/demo/ai/scripts/fetch-model.ts ../../models --model=qwen2.5-0.5b --variants=f32   # 295 MB von Hugging Face
cd ../..
node scripts/demo-pages/pack.mjs apps/web/dist site --models=models
```

Modelldateien werden nie eingecheckt. Der Workflow lädt sie beim Bauen herunter, wenn die Eingabe `models` gesetzt
ist. Die Größen der 0.5B-Dateien stammen aus dem Modellkatalog (`src/demo/ai/local/catalog.ts`) und der Größe der
Einbettungstabelle. Geprüft wurde der Weg mit einem Ordner aus Platzhalterdateien im Format von `fetch-model.ts`
(`manifest.json`, `mlc-chat-config.json`, Modellbibliothek): `pack.mjs --models` übernimmt ihn nach `models/`, die
Seite trägt `<meta name="macro-demo-models">`, und `static-hosting.spec.ts --models` (Chromium mit WebGPU) findet das
Modell, liest `models/<id>/mlc-chat-config.json` mit Status 200 und sieht keine Anfrage außerhalb des Ordners. Mit
echten 295-MB-Gewichten und einer Grafikkarte wurde das Laden und Antworten hier nicht ausgeführt.

## Der Workflow

`.github/workflows/demo-pages.yml`, Auslöser `push` auf `main` (mit Pfadfilter) und `workflow_dispatch`. Er verwendet die offiziellen Actions
`actions/configure-pages`, `actions/upload-pages-artifact` und `actions/deploy-pages`, jeweils auf einen Commit
festgelegt.

| Eingabe | Bedeutung |
| --- | --- |
| `prebuilt_release` | Tag eines Releases mit dem Anhang `macro-demo-dist.tar.gz`. Gesetzt: Der Workflow baut nicht, sondern veröffentlicht diesen Build. Leer: Er baut den gewählten Branch. |
| `models` | `none`, `qwen2.5-0.5b-f32` oder `qwen2.5-0.5b-f16-f32`. |
| `videos` | Tutorial-Videos einschließen (Standard: ja). |
| `source_url` | Adresse des Quelltexts für `SOURCE.txt`. |
| `runner` | Runner für den Build (Standard `ubuntu-latest`). |

### Bauen auf dem GitHub-Runner

Der Build-Zweig übernimmt das Rezept von `build_web_app.yml`: Nix-Entwicklungsumgebung (`setup-nix`),
`setup-reqs-web` (mit `bun install --frozen-lockfile`), dann `just build-wasm` mit `WASM_PKG_CACHE_DIR` und
`actions/cache`, dann `bun run demo:pages:build`.

Das ist **auf GitHub-Runnern nicht erprobt** und beim ersten Lauf schwer:

- `just build-wasm` kompiliert zehn Rust-Crates nach WebAssembly im Release-Profil. Ohne Cache dauert das auf einem
  Standard-Runner voraussichtlich deutlich über eine halbe Stunde. Danach greift der Cache, solange sich die Crates
  nicht ändern.
- Die Nix-Umgebung wird ohne den privaten Binär-Cache des Upstream-Projekts aufgebaut.
- Der Vite-Build braucht etwa 8 GB Arbeitsspeicher und dauert mit fertigen WASM-Paketen lokal rund 70 Sekunden. Standard-Runner für private Repositories haben 7 GB; dafür gibt es
  die Eingabe `runner` (größerer Runner).
- `bun install` braucht Zugriff auf alle Pakete aus `bun.lock`.
- Der Workflow ist von Hand geschrieben. Die Prüfung `cargo x workflows` des Upstream-Projekts meldet jede
  Workflow-Datei, die nicht aus dem Generator stammt; das gilt schon für `self-host-images.yml` und nun auch für
  diese Datei. Wer diese Prüfung im eigenen CI laufen lässt, muss den Workflow dort als Modul nachtragen.

### Alternative: einen fertigen Build veröffentlichen

Wenn der Build in CI zu schwer ist, baut man lokal und hängt das Ergebnis an ein Release. Der Workflow packt und
veröffentlicht es dann in wenigen Minuten, ohne Rust und ohne Nix:

```sh
cd apps/web && bun run demo:pages:build && cd ../..
tar -czf macro-demo-dist.tar.gz -C apps/web/dist .
gh release create demo-pages-2026-12-02 macro-demo-dist.tar.gz --title "Demo-Build für Pages" --notes "Relativer Build"
# Actions → Demo Pages → Run workflow → prebuilt_release: demo-pages-2026-12-02
```

Modelle, Videos, `404.html` und die Größenprüfung kommen auch in diesem Fall aus dem Workflow.

## Die einzelne HTML-Datei

`scripts/offline-html/pack.cjs` bettet denselben relativen Build in eine einzige HTML-Datei ein, die per Doppelklick
unter `file://` läuft. Sie ist weit über 100 MB groß und kann deshalb weder im Repository noch in der Pages-Website
liegen. Sie wird als Release-Anhang veröffentlicht (bis 2 GB je Datei), wie die bisherigen
`offline-demo-…`-Releases:

```sh
(cd apps/web && bun run demo:pages:build)                          # derselbe relative Build wie oben
MACRO_DEPS="$PWD" node scripts/offline-html/pack.cjs apps/web/dist Macro-Offline.html
gh release create offline-demo-<datum>-<commit> Macro-Offline.html
```

Geprüft: Aus demselben Build (`demo:pages:build`) entsteht eine Datei von 307 MB (2 046 Module, 28 Worker, 31 Styles,
0 nicht aufgelöste Verweise, rund 35 s). Per `file://` geöffnet, startet sie auf Desktop und Handy bis „Home“, die Routen
`#/mail`, `#/tasks` und `#/settings/account` laden, es gibt 0 Anfragen nach außen, 0 Seitenfehler und 0 fehlgeschlagene
`file:`-Anfragen. `pack.cjs` braucht `es-module-lexer`, `acorn` und `esbuild`; `MACRO_DEPS` zeigt auf den Ordner, dessen
`node_modules` sie enthält (im Repository: das Wurzelverzeichnis). Die esbuild-Warnungen zu `module.exports` in
`pdf.sandbox-*.js` sind harmlos.

Dateien neben der Seite, etwa das Manifest und die Bilder der Galerie (`demo-gallery/`), liest die Datei aus dem Paket:
`boot.js` beantwortet `fetch()` und `file:`-Adressen von Bildern und Medien, die auf eine eingebettete Datei zeigen.
`NODE_PATH=$(npm root -g) node --test scripts/offline-html/pack.test.mjs` prüft das an einem kleinen Paket.

Der Link auf den Release-Anhang gehört in die README oder dorthin, wo die Adresse der Demo weitergegeben wird: Die
Demo-Seite selbst öffnet keine fremden Adressen. Die lokale KI nutzt in der HTML-Datei immer einen
lokalen Modellordner: Eine Seite unter `file://` kann keine Nachbardateien laden.

## Prüfen

```sh
node scripts/demo-pages/serve.mjs site --base=/macro-offline-demo/ --port=4173 &
cd apps/web
bun tests/demo-e2e/static-hosting.spec.ts http://localhost:4173/macro-offline-demo/ --models
bun src/demo/studio/e2e/studio-e2e.ts http://localhost:4173/macro-offline-demo/
bun src/demo/scripts/smoke.ts http://localhost:4173/macro-offline-demo/ --start=onboarding --strict
```

`static-hosting.spec.ts` öffnet jede Route in der laufenden App, als Deep-Link in einem neuen Dokument und nach einem
Neuladen, jeweils am Desktop und am Handy, auf Deutsch und Englisch. Es prüft die `404.html`, Navigationen auf
`/app/…` und, mit `--models`, dass die lokale KI den Modellordner der Website findet. Es schlägt fehl bei einer
Anfrage an einen fremden Host, bei einer Anfrage außerhalb des Ordners der Website, bei einer fehlenden Datei und bei
einem Seitenfehler. `smoke.ts` meldet dieselben Zähler als `strayRequests` und `failedRequests`.
