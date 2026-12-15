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
(Settings → Pages → Source: „Deploy from a branch“, Branch `gh-pages`, Ordner `/`). Neben der Wurzel liegen dort die
[Lanes](#lanes) in eigenen Ordnern. Von Hand veröffentlicht man die Wurzel so; die Lanes bleiben dabei erhalten:

```sh
(cd apps/web && bun run demo:pages:build)
node scripts/demo-pages/pack.mjs apps/web/dist /tmp/site --base-path=/macro-offline-demo/
node scripts/demo-pages/publish-gh-pages.mjs --site=/tmp/site --root \
  --remote="$(git remote get-url standalone)" --message="Publish demo root"
```

`publish-gh-pages.mjs` holt `gh-pages` mit Tiefe 1, ersetzt die Wurzel (oder mit `--lane=<lane>` nur den Ordner einer
Lane), schreibt `lanes.json` und `.nojekyll`, prüft die Grenzen (jede Datei unter 100 MB, alles zusammen unter 1 GB)
und schiebt **einen** Commit ohne Vorgänger mit `--force-with-lease`: Der Branch wächst nicht mit jeder
Veröffentlichung um 300 MB. Hat eine andere Veröffentlichung den Branch inzwischen bewegt, beginnt es mit dem neuen
Stand von vorn (`--retries`, Standard 3). `--dry-run=<leerer Ordner>` baut den Baum nur zusammen und zeigt die Größen
je Teil, ohne zu schieben. `git init … && git push -f` von Hand würde die Lanes löschen.

Ohne Handarbeit veröffentlichen zwei Workflows in denselben Branch (beide brauchen eingeschaltete Actions, Settings →
Actions → General):

1. **Demo Pages** (`demo-pages.yml`) baut bei jedem Push auf `main`, der die Demo berührt (`apps/web`, `packages`,
   `static_assets`, die Pack-Skripte, der Workflow selbst, `.github/demo-lanes.json`), und von Hand (Actions → Demo
   Pages → Run workflow, Eingaben siehe [unten](#der-workflow)) und veröffentlicht die Wurzel mit
   `publish-gh-pages.mjs --root`. Bei einem Push gelten die Standardwerte: keine KI-Modelle, Videos enthalten, Quelle =
   dieses Repository.
2. **Demo Lane** (`demo-lane.yml`) hält die Lanes aktuell, siehe [Lanes](#lanes).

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
Browser trennen Speicher (localStorage, sessionStorage, IndexedDB, Cache Storage, BroadcastChannel, Web Locks,
Cookies) nach Ursprung, nicht nach Ordner. „Demo-Daten zurücksetzen“ und jeder Start mit `?demo-reset` oder
`?demo-start=…` löschen den Speicher dieses Ursprungs bis auf die Einträge der Demo selbst und die aller Lanes
(Namen unter `lane:`). Liegt dort eine andere Website, die etwas im Browser speichert, verliert sie es dabei. Eine
eigene Domain oder Subdomain für die Demo (Settings → Pages → Custom domain) vermeidet das. Die Lanes derselben Demo
liegen auf demselben Ursprung. Sie haben eigene Speichernamen (siehe [Lanes](#lanes)): Sie überschreiben einander
nicht, und ihr Zurücksetzen leert nur den eigenen Bereich. Eine Sicherheitsgrenze ist das nicht; Code einer Lane kann
alles lesen, was die Wurzel im Browser hält, auch einen gespeicherten API-Schlüssel (siehe „Vertrauen“ unter
[Lanes](#lanes)).

## Grenzen von GitHub Pages

| Grenze | Wert | Stand der Demo |
| --- | --- | --- |
| Größe einer Datei (Git) | unter 100 MB | größte Datei 20,8 MB (`cache_wasm_bg-….wasm`) |
| Größe der veröffentlichten Website | höchstens 1 GB | 280 MB, ohne Tutorial-Videos 146 MB; Wurzel und alle Lanes zusammen, siehe [Lanes](#lanes) |
| Bandbreite | 100 GB im Monat (weiche Grenze) | ein erster Besuch lädt rund 15 MB, mit 0,5B-Modell weitere 295 MB |
| Veröffentlichungen | 10 je Stunde (weiche Grenze), Zeitlimit 10 Minuten | ein Lauf je Veröffentlichung |
| Server-Logik, eigene Antwort-Header | keine | nicht nötig, siehe unten |

`scripts/demo-pages/pack.mjs` prüft beide Größen einer Website, `publish-gh-pages.mjs` die des ganzen Branches mit
allen Lanes; beide brechen ab, wenn eine überschritten ist. Source-Maps sind im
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
bun run demo:pages:build     # = VITE_DEMO_BASE=./ VITE_DEMO_SOURCEMAP=false vite build --mode demo
cd ../..
node scripts/demo-pages/pack.mjs apps/web/dist site --base-path=/macro-offline-demo/

# Lokal ansehen, wie Pages es ausliefert (nur Dateien, 404.html, keine COOP/COEP-Header):
node scripts/demo-pages/serve.mjs site --base=/macro-offline-demo/ --port=4173
```

| Schalter (nur im Demo-Modus wirksam) | Wirkung |
| --- | --- |
| `VITE_DEMO_BASE=./` | Relative Adressen für Skripte, Styles, Worker, WASM, Schriften, Manifest und Icons. Ohne den Schalter bleibt `/app`. |
| `VITE_DEMO_SOURCEMAP=false` | Keine Source-Maps. |
| `VITE_DEMO_MODELS_URL=./models/` | Ordner der Website mit den Modellen der lokalen KI (siehe unten). `pack.mjs --models` setzt dasselbe nachträglich. |
| `VITE_DEMO_STORAGE_SCOPE=<lane>` | Baut eine [Lane](#lanes): eigener Speicherbereich unter `lane:<lane>:` und die Lane-Zeile in Übersicht und Startdialog. Ohne den Schalter (Wurzel) bleiben alle Speichernamen, wie sie sind. |

`pack.mjs DIST SITE` kopiert den Build ohne Source-Maps, schreibt `.nojekyll`, `404.html`, `LICENSE.txt` und
`<SITE>.report.json` und prüft Größen und relative Adressen. Optionen: `--base-path=/ordner/` (für die `404.html`;
ohne Angabe erkennt sie Projektseiten auf `*.github.io` selbst), `--models=<Ordner>`, `--models-url=./models/`,
`--source-url=<Adresse>`, `--no-videos` (lässt die Tutorial-Videos weg, 134 MB).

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

`.github/workflows/demo-pages.yml`, Auslöser `push` auf `main` (mit Pfadfilter) und `workflow_dispatch`. Der Job
„Build the site“ baut und packt mit einem Token, das nur lesen darf, und lädt die Website als Artefakt hoch. Erst der
Job „Publish“ darf schreiben: Er führt `publish-gh-pages.mjs --root` aus dem Stand des Laufs auf den gepackten Dateien
aus und schiebt nach `gh-pages`. Die Pages-Actions (`configure-pages`, `deploy-pages`) braucht er nicht, weil Pages aus
dem Branch ausliefert.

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
  diese Datei und `demo-lane.yml`. Wer diese Prüfung im eigenen CI laufen lässt, muss den Workflow dort als Modul nachtragen.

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

## Lanes

Eine Lane ist ein eigener Stand der Demo in einem Ordner derselben Website, der immer den neuesten Stand der Arbeit an
einem Branch-Präfix zeigt: `main` plus jeden **offenen** Pull Request dieses Repositorys, dessen Branch mit dem Präfix
beginnt, zusammengeführt. Die Wurzel bleibt, wie sie ist.

| | |
| --- | --- |
| Konfiguration | `.github/demo-lanes.json`: `{"<lane>": {"branchPrefix": "<prefix>/", "videos": false}}`. Der Name ist Ordner und Speicherbereich (a–z, 0–9, `-`), der Präfix endet auf `/`. |
| Adresse | `https://<organisation>.github.io/<repository>/<lane>/` |
| Stand | `<lane>/lane.json`: Lane, `main`-Commit, zusammengeführte und ausgelassene Pull Requests (Nummer, Branch, Commit), Fingerabdruck, Bauzeit. In der Demo-Übersicht und im Startdialog steht „Lane <lane> · main <kurzer Commit> + #12, #13“. |
| Verzeichnis | `lanes.json` an der Wurzel listet die Lane-Ordner; die `404.html` der Wurzel führt Pfade einer Lane in diese Lane zurück. |

**Zusammenführen.** `scripts/demo-pages/lane-merge.mjs merge --lane=<lane>` listet die offenen Pull Requests auf
`main` (`gh api repos/<repository>/pulls`), nimmt nur Branches dieses Repositorys mit dem Präfix (Forks nie), holt je
Pull Request `refs/pull/<n>/head` und führt sie in Nummernreihenfolge mit `--no-ff` auf `main` zusammen. Ein Pull
Request mit Konflikt wird abgebrochen, ausgelassen und in `lane.json` unter `skipped` vermerkt; die Lane enthält dann
die übrigen. `lane-merge.mjs plan` berechnet je Lane den Fingerabdruck (`main`-Commit über `git ls-remote`, Commits
der Pull Requests, Einstellungen der Lane), vergleicht ihn mit dem `lane.json` auf `gh-pages` (über die GitHub-API)
und nennt die Lanes, die neu zu bauen sind. Es braucht dafür keine Historie und kein Auschecken der Lane.

**Workflow `demo-lane.yml`.** Alle 30 Minuten (aus `main`, also auch für Branches ohne diese Datei), bei einem Push
auf `main` oder auf einen Branch einer Lane (Pfadfilter wie Demo Pages) und von Hand (Eingaben `lane`, `force`,
`runner`). Der leichte Job „Plan the lanes“ (Sparse-Checkout von `main` ohne Historie) liest die Konfiguration, wählt
die Lanes des Ereignisses (ein Push auf einen Branch nur die, deren Präfix passt) und behält davon die mit neuem
Fingerabdruck, mit `force` alle. Eine unveränderte Lane kostet also keinen Build-Runner und keinen Klon. Nur für die
übrigen läuft je ein Build-Job (nur Leserechte): vollständiger Checkout von `main`, Zusammenführen, dieselbe Nix-,
Bun- und WASM-Einrichtung wie Demo Pages, Build mit `VITE_DEMO_BASE=./`, `VITE_DEMO_STORAGE_SCOPE=<lane>` und der
Adresse der Lane, `pack.mjs --base-path=/<repository>/<lane>/` (ohne Videos, wenn `"videos": false`), `lane.json`
dazu. Erst der Publish-Job darf schreiben; er führt `publish-gh-pages.mjs --lane=<lane>` aus `main` auf den gepackten
Dateien aus. Kein `pull_request_target`, kein Code aus Forks.

Es läuft immer nur ein Lauf des Workflows, und keiner wird abgebrochen (`concurrency: demo-lane`,
`cancel-in-progress: false`). Ein Lauf, der während eines Builds startet, wartet und plant erst, wenn der frühere
veröffentlicht hat; er findet dann meist nichts zu tun. Ein Abbruch würde dagegen jeden Build verwerfen, den ein
Zeitplan-Lauf oder Push einholt, und ein Build über 30 Minuten käme nie bis zur Veröffentlichung. GitHub hält höchstens
einen wartenden Lauf und ersetzt ihn durch den jeweils neueren; ein wartender Lauf von Hand mit `force` kann so
entfallen und ist dann neu zu starten.

**Getrennter Speicher.** Ein Lane-Build (`VITE_DEMO_STORAGE_SCOPE=<lane>`) bekommt als erstes Skript im `<head>`
`installStorageScope` (`apps/web/src/demo/runtime/storage-scope.ts`). Danach liegt jeder Name, den die Seite verwendet,
unter `lane:<lane>:`: Schlüssel in localStorage und sessionStorage, IndexedDB-Datenbanken, Cache-Storage-Caches (die
Modelldateien der lokalen KI), BroadcastChannel-Kanäle, Web Locks, und Cookies unter `lane_<lane>_`. Die Seite sieht
nur ihre eigenen Namen, ohne Präfix, und Speicher-Ereignisse anderer Bereiche erreichen sie nicht. App und Demo-Code
behalten ihre Namen. „Demo-Daten zurücksetzen“, `?demo-reset` und `?demo-start` leeren in einer Lane nur deren
Bereich. Der Wurzel-Build installiert nichts: Seine Namen bleiben, wie sie waren, und Besucherinnen behalten ihre
Daten; sein Zurücksetzen überspringt alles unter `lane:`. Worker haben eigene, ungeteilte Globale; die Worker der Demo
speichern nichts. Einen Service Worker registriert die Demo nicht.

**Vertrauen.** Eine Lane veröffentlicht den Code offener Pull Requests, ohne dass ihn jemand geprüft oder
zusammengeführt hat: Wer in das Repository schieben darf, öffnet einen Pull Request von `<prefix>/…`, und spätestens
nach dem nächsten geplanten Lauf läuft sein Code unter `…/<lane>/`. Dieser Code hat denselben Ursprung wie die Wurzel
und jede andere Lane. Der Speicherbereich einer Lane ist eine Namenskonvention, an die sich der eigene Code hält, keine
Sicherheitsgrenze: `installStorageScope` schreibt nur die Prototypen des eigenen Fensters um. Ein Skript der Lane
erreicht über ein `about:blank`-iframe oder ein Fenster der Wurzel deren unveränderte Speicher-APIs und kann alles
lesen und ändern, was die Wurzel oder eine andere Lane im Browser hält, etwa den Claude-API-Schlüssel des
Live-Agenten (`macro-demo:live-agent-key` in localStorage). Daraus folgt:

- Lanes genießen dasselbe Vertrauen wie die Wurzel. In einen Lane-Präfix sollte nur schieben dürfen, wer auch die
  Wurzel veröffentlichen dürfte. Pull Requests aus Forks kommen nie in eine Lane.
- Auf einem Ursprung mit Lanes keinen API-Schlüssel im Live-Agenten speichern, oder ihn nach dem Vortrag mit
  „Demo-Daten zurücksetzen“ entfernen.
- Trennen kann nur ein eigener Ursprung je Lane. Eine weitere Pages-Website desselben Kontos reicht nicht (derselbe
  Host `<organisation>.github.io`); nötig ist eine eigene Subdomain, etwa ein eigenes Repository je Lane mit Custom
  Domain, oder ein anderer Hoster. Das richtet dieser Workflow nicht ein.

**Größe.** Pages veröffentlicht höchstens 1 GB für Wurzel und alle Lanes zusammen; `publish-gh-pages.mjs` bricht
vorher ab. Die Wurzel mit Videos braucht rund 305 MB, eine Lane ohne Videos rund 175 MB. Damit passen höchstens
**drei Lanes ohne Videos** (305 + 3 × 175 = 830 MB; mit vier wären es über 1 GB). Eine Lane mit Videos braucht rund
305 MB. Lokale KI-Modelle gibt es nur an der Wurzel.

**Eine Lane hinzufügen.** Eintrag in `.github/demo-lanes.json` auf `main` ergänzen. Der nächste geplante Lauf (oder
Actions → Demo Lane → Run workflow mit `lane`) baut und veröffentlicht sie. **Eine Lane entfernen.** Eintrag löschen;
die nächste Veröffentlichung der Wurzel (Demo Pages, ausgelöst durch die Änderung der Konfiguration, oder von Hand)
lässt ihren Ordner weg. Die Besucherinnen behalten ihren Speicherbereich im Browser, bis sie ihn selbst löschen.

**Eine Lane von Hand bauen** (in einem eigenen Worktree: `merge` setzt den Arbeitsbaum auf einen losgelösten
Commit):

```sh
node scripts/demo-pages/lane-merge.mjs merge --lane=<lane> --repo=<organisation>/<repository> \
  --remote=standalone --out=/tmp/lane.json
(cd apps/web && VITE_DEMO_BASE=./ VITE_DEMO_SOURCEMAP=false VITE_DEMO_STORAGE_SCOPE=<lane> \
  VITE_DEMO_SITE_URL=https://<organisation>.github.io/<repository>/<lane>/ \
  bunx vite build -c vite.config.ts --mode demo)
node scripts/demo-pages/pack.mjs apps/web/dist /tmp/lane-site --base-path=/<repository>/<lane>/ --no-videos
cp /tmp/lane.json /tmp/lane-site/lane.json
node scripts/demo-pages/publish-gh-pages.mjs --site=/tmp/lane-site --lane=<lane> \
  --remote="$(git remote get-url standalone)"
```

Prüfen: `node --test scripts/demo-pages/publish-gh-pages.test.mjs scripts/demo-pages/lane-merge.test.mjs` (gegen ein
lokales Bare-Repository) und `bunx vitest run --project demo src/demo/runtime/storage-scope.test.ts` in `apps/web`.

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
