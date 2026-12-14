# Zusammen live und ein privater Netzplan

[Zusammen live](https://fintaro-ai.github.io/macro-offline-demo/?demo-connect=1) · [Netzplan öffnen](https://fintaro-ai.github.io/macro-offline-demo/?demo-map=1)

Die Demo funktioniert weiterhin allein. **Zusammen live** teilt nur den eingeschalteten Zeiger und bewusst gesendete Notizen mit höchstens 600 Zeichen. Beide Geräte öffnen dieselbe Ansicht selbst. Dateien, Messwerte, Anmeldungen, Mail und Änderungen im Workspace bleiben auf dem jeweiligen Gerät.

Einstieg: die Karte **Zusammen live** in der Demo-Übersicht (Funktionen), **Live starten** in den Demo-Einstellungen, am Handy **Mehr → Zusammen live**, auf dem Desktop jederzeit ⌥⇧L (Alt+Umschalt+L). Während einer Sitzung zeigt die Seitenleiste am Desktop eine grüne Live-Marke mit Zeiger, Notizen und **Sitzung beenden**; am Handy steht dieselbe Steuerung als Leiste über der Navigation.

## Direkt koppeln

1. Gerät A: **Live starten**. Es erscheinen ein QR-Code, der Einladungslink und ein Feld für die Antwort. Die Einladung gilt drei Minuten.
2. Gerät B: den QR-Code mit der Kamera scannen oder den Link öffnen und **Beitreten** tippen. Ohne Klick verbindet nichts. Wer nur den Code hat, wählt **Einladung erhalten? Beitreten** und fügt ihn ein.
3. Gerät B zeigt die Antwort als QR-Code und zum Teilen oder Kopieren. Auf Gerät A die Antwort ins Feld einfügen: die Verbindung startet sofort. Jede Antwort gehört zu genau einer Einladung: eine Antwort auf eine ältere Einladung lehnt Gerät A mit einem Hinweis ab, die Einladung wartet weiter. Kommt nach dem Einfügen binnen 20 Sekunden keine Verbindung zustande, meldet Gerät A „Kein direkter Weg gefunden“ und bietet **Neue Einladung** an.
4. Verbunden meldet sich mit „Verbunden mit Gerät B“. **Zeiger teilen** einschalten, Notizen schreiben, über **Sitzung beenden** trennen. Für eine neue Sitzung **Neue Einladung**.

Die Codes enthalten Netzwerkdetails (kurz als `ML2.…`, älter als `ML1.…`). Ausschließlich mit der vorgesehenen Gegenstelle austauschen. Die direkte Verbindung verwendet einen WebRTC-Datenkanal ohne externe Vermittlung oder STUN-/TURN-Dienste. Sie kann an Netztrennung, mDNS oder Browserregeln scheitern. Die Kandidatenauswahl ist keine Firewall. Für einen festen privaten Netzwerkweg den eigenen Host benutzen.

## Eigener Host

Ein öffentlicher Pages-Link allein betreibt keinen privaten Server. Ein Gerät mit Node.js 22 oder neuer und dem Paket aus `gh-pages` kann die Demo bereitstellen. Die Befehle laufen auf dem vorgesehenen privaten Host. Bei vorhandenem Release nur das passende Site-Verzeichnis verwenden.

```sh
git clone --depth=1 --single-branch --branch gh-pages https://github.com/fintaro-ai/macro-offline-demo.git site
node scripts/demo-pages/live-host.mjs --root=site --bind=100.80.20.10
```

Die Beispieladresse durch die eigene Tailscale-IPv4 ersetzen. Eine falsche Adresse nennt die privaten Adressen dieses Rechners. Für WLAN eine Adresse der eigenen Netzwerkschnittstelle und ein dafür gültiges Zertifikat verwenden.

```sh
node scripts/demo-pages/live-host.mjs --root=site --bind=192.168.1.30 --cert=/etc/demo/tls.crt --key=/etc/demo/tls.key
```

Der Prozess gibt zwei Zeilen aus:

```text
Open on this computer: http://100.80.20.10:8787/?demo-connect=host#pair=<host>.<gast>
Guest link (also shown as a QR code on the host page): http://100.80.20.10:8787/?demo-connect=join#pair=<gast>
```

Den ersten Link auf Gerät A öffnen: sobald der Host antwortet, zeigt er den Gastlink als QR-Code. Weist der Host den Link ab (schon in einem anderen Tab offen, Sitzung vorbei), erscheint nur die Meldung dazu, nie die Einladung. Gerät B scannt ihn und verbindet sofort; „Verbunden mit Gerät A“ erscheint, sobald seine App zu sehen ist. Je Link nur einen Tab öffnen. Einen Link wie einen Schlüssel behandeln. Keine Freigabe über öffentliche Weiterleitungen. Bei HTTP im privaten Netz ist die Übertragung auf die Verschlüsselung des Transportwegs angewiesen. Für WLAN HTTPS verwenden. Kurze Aussetzer (ein verlorener Abruf, ein beschäftigtes Handy) überbrückt die Seite mit neuen Versuchen; eine doppelt angekommene Notiz verwirft der Host. Solange ein Tab offen ist, aber noch die App lädt, meldet er sich bis zu 30 Sekunden lang weiter über einen kleinen Hintergrund-Worker. Nach dem Trennen oder zehn Sekunden ohne Rückmeldung eines Tabs verfallen beide Links; beide Geräte melden das Ende dann gleichzeitig. Für eine neue Sitzung den Prozess neu starten und frische Links verwenden. Endet der Host-Prozess (Strg+C) mitten in der Sitzung, bleiben beide Geräte in der App und melden binnen etwa zehn Sekunden „Verbindung zu Gerät … verloren.“. Braucht die App danach einen Teil, den nur der Host lieferte, lädt sie nicht neu, sondern meldet ruhig „Host nicht mehr erreichbar“; Bereiche, die schon offen sind, funktionieren weiter.

| Option | Bedeutung |
| --- | --- |
| `--root=DIR` | Gebaute Demo (ihre `index.html` lädt `demo-live/client.js`) |
| `--bind=IP` | Private IPv4 dieses Rechners: 10/8, 172.16/12, 192.168/16 oder Tailscale 100.64/10 |
| `--port=N` | Port, Standard 8787 |
| `--cert=FILE --key=FILE` | TLS für WLAN; beide Dateien außerhalb der Site |
| `--trusted-lan` | Klartext-HTTP nur in einem vertrauenswürdigen WLAN |
| `--loopback-test` | Erlaubt `--bind=127.0.0.1`, um beide Rollen auf einem Rechner zu probieren |
| `--help` | Hilfe |

Fehler enden mit `live-host: <Grund>` und Exit-Code 2.

## Meldungen

| Code | Meldung |
| --- | --- |
| `peer-left` | Gerät B hat die Sitzung beendet. |
| `lost` | Verbindung zu Gerät B verloren. |
| `self` | Sie haben die Sitzung beendet. |
| `expired` | Die Einladung ist abgelaufen. |
| `in-use` | Dieser Link ist schon in einem anderen Tab offen. |
| `invalid` | Dieser Link ist ungültig. |
| `over` | Diese Sitzung ist beendet. |
| `unreachable` | Host nicht erreichbar. Sind beide Geräte im selben Netz? |
| `not-private` | Live-Links funktionieren nur in einem privaten Netz. |
| `no-path` | Kein direkter Weg gefunden. Beide Geräte müssen im selben WLAN sein. |
| `no-webrtc` | Dieser Browser kann nicht direkt verbinden. |
| `interrupted` | Verbindung unterbrochen. |
| `bad-code` | Kein gültiger Code. Bitte vollständig kopieren. |
| `not-reply` / `not-invite` | Das ist eine Einladung, keine Antwort (und umgekehrt). |
| `stale-reply` | Diese Antwort gehört zu einer anderen Einladung. Bitte die Antwort auf diese Einladung einfügen. |

Beim eigenen Host fügt die Meldung hinzu: „Für eine neue Sitzung braucht es neue Links vom Host.“

## In English

**Live together** shares a pointer and short notes (600 characters at most) between two devices; nothing else leaves either device. Start it from the demo controls (**Go live**), the phone's **More → Live together**, or Alt+Shift+L. Device A shows a QR code; device B scans it and taps **Join**, then shows its reply as a QR code to share; pasting the reply on device A connects. For a fixed private path, run `node scripts/demo-pages/live-host.mjs --root=<site> --bind=<private IPv4>` and open the first link it prints; the host page shows the guest link as a QR code. Try both roles on one computer with `--loopback-test --bind=127.0.0.1`. Links and codes work like keys: share them only with the other device. Spans record route, network, role, reason, code length and counts, never codes, tokens or notes.

## Infrastrukturkarte

**Netzplan** öffnet die Karte. Durch Ziehen verschieben, mit Mausrad oder zwei Fingern zoomen. Mit **Einpassen** zurück zur Übersicht. Ein Klick hebt alle direkten Nachbarn hervor. **Muster** lädt das vollständige Format. Die Linien zeigen logische Zusammenhänge. Sie sind keine beobachteten Netzwerkpakete.

**JSON öffnen** lädt einen lokalen Snapshot. Der Dateidialog muss vom Nutzer ausgelöst werden. Browser mit Datei-Handles prüfen eine offen gehaltene Datei alle fünf Sekunden. Erst ein neuerer Zeitstempel unter 30 Sekunden aktiviert die Live-Anzeige. Ohne diese Browserfunktion dieselbe Datei erneut auswählen. Schließen verwirft den eingelesenen Stand. Keine Bestandsdatei im Webverzeichnis ablegen.

## Messwerte aus einem freigegebenen Kubernetes-Kontext

Der Exporter speichert nur aggregierte Zahlen, keine Namen, Adressen oder Umgebungsvariablen. Eingelesene Dateien bleiben als Import gekennzeichnet. Die Abfrage mit kubectl verwendet den bereits autorisierten Kontext und den ausgewählten Namespace.

```sh
kubectl get pods,services,deployments,statefulsets,daemonsets,pvc,ingress -o json \
  | node scripts/demo-pages/live-snapshot.mjs "$HOME/demo-snapshot.json"
```

Für einen messbaren Abruf im aktuell freigegebenen Namespace dient `node scripts/demo-pages/live-snapshot.mjs "$HOME/demo-snapshot.json" --current-namespace`. Das fragt kubectl einmal lesend ab. Für fortlaufende Messungen auf dem autorisierten Rechner die folgende Variante starten und die Ausgabedatei einmal im Netzplan öffnen.

```sh
node scripts/demo-pages/live-snapshot.mjs "$HOME/demo-snapshot.json" --current-namespace --watch
```

Der Prozess behält Kontextname und Namespace vom Start bei und wartet nach jedem Abruf 15 Sekunden. Strg+C beendet ihn. Bei Fehlern stoppt er, die zuletzt gültige Datei bleibt erhalten und der Netzplan verlässt den Live-Modus, sobald die Daten veraltet sind. Die Datei bleibt privat außerhalb des Webordners. Das andere Gerät erhält keine Messwerte über die Kopplung.

 Der Zeitstempel des Direktabrufs steht für den Beginn der Abfrage. Die Angaben sind auf die abgefragte Auswahl beschränkt. Es werden keine Rollen, Zugänge oder Jobs angelegt.

## Test

```sh
node --test scripts/demo-pages/live-*.test.mjs
(cd apps/web && bunx vitest run --project demo src/demo/live-together)
node scripts/demo-pages/live-e2e.mjs --site=<gebaute Site> --out=<Ordner für Bilder>
```

`live-e2e.mjs` startet Gerät A (Desktop) und Gerät B (iPhone 13) parallel in zwei Browserkontexten: über den eigenen Host im Loopback-Test, direkt über die gebaute Site und ohne Live-Link (dann lädt nichts davon). Im Host-Lauf antwortet der Host Gerät A absichtlich spät (S5 nennt dabei nie den direkten Weg), Gerät B muss „Verbunden mit Gerät A“ sehen, und ein dritter Tab mit dem Link von A wird abgewiesen, ohne je die Einladung zu zeigen. Ein eigener Lauf (`hoststop`) beendet den Host mitten in der Sitzung: beide Geräte bleiben in der App und melden den Verbindungsverlust, Gerät A meldet einen nicht mehr ladbaren Teil ruhig statt neu zu laden. Nach dem Ende des direkten Laufs beginnt die nächste Einladung von Gerät A mit leerem Antwortfeld, und auf dem Handy sind Startschirm und Netzplan-Knöpfe mindestens 44 px hoch; die Insel nennt Gerät und Weg ungekürzt. Mit `--dev=<URL>` läuft die direkte Kopplung auch gegen einen Dev-Server; Seitenaufrufe warten dort bis zu drei Minuten. Die Bilder für hell und dunkel landen im angegebenen Ordner; schlägt ein Schritt fehl, hält `<szenario>-fail.A.png`/`.B.png` fest, was beide Geräte gerade zeigten.

Zusätzlich auf zwei physischen Geräten je Netzwerk prüfen, ob der Zeiger auf der Gegenseite erscheint, Notizen in beide Richtungen ankommen, der dritte Tab abgewiesen wird, Trennen funktioniert und die Demo ohne Netz weiterhin öffnet. Keine privaten Bestandsdaten für diese Probe verwenden.
