# Zwei Geräte und ein privater Netzplan

[Netzplan öffnen](https://fintaro-ai.github.io/macro-offline-demo/?demo-map=1) · [Live-Verbindung](https://fintaro-ai.github.io/macro-offline-demo/?demo-connect=1)

Die Demo funktioniert weiterhin allein. Die Verbindung teilt nur den aktivierten Zeiger und eine bewusst gesendete Notiz mit maximal 600 Zeichen. Beide Seiten öffnen dieselbe Ansicht selbst. Dateien, Messwerte, Anmeldungen, Mail und Änderungen im Workspace bleiben auf dem jeweiligen Gerät.

## Direkt koppeln

1. Auf beiden Geräten **Live** öffnen. Am ersten Gerät die Einladung erstellen.
2. Den vollständigen Code über einen vertraulichen Weg an das zweite Gerät geben. Dort einfügen und die Antwort erzeugen.
3. Am ersten Gerät die Antwort übernehmen. Erst wenn beide Geräte verbunden sind, die Live-Notiz oder den Zeiger verwenden.
4. Über **Trennen** die Verbindung schließen. Neue Sitzung nur mit neuen Codes.

Die Codes enthalten Netzwerkdetails. Ausschließlich mit der vorgesehenen Gegenstelle austauschen. Die direkte Verbindung verwendet einen WebRTC-Datenkanal ohne externe Vermittlung oder STUN-/TURN-Dienste. Sie kann an Netztrennung, mDNS oder Browserregeln scheitern. Die Kandidatenauswahl ist keine Firewall. Für einen festen privaten Netzwerkweg den eigenen Host benutzen.

## Eigener Host

Ein öffentlicher Pages-Link allein betreibt keinen privaten Server. Ein Gerät mit Node.js 22 oder neuer und dem Paket aus `gh-pages` kann die Demo bereitstellen. Die Befehle laufen auf dem vorgesehenen privaten Host. Bei vorhandenem Release nur das passende Site-Verzeichnis verwenden.

```sh
git clone --depth=1 --single-branch --branch gh-pages https://github.com/fintaro-ai/macro-offline-demo.git site
node scripts/demo-pages/live-host.mjs --root=site --bind=100.80.20.10
```

Die Beispieladresse durch die eigene Tailscale-IPv4 ersetzen. Für WLAN eine Adresse der eigenen Netzwerkschnittstelle und ein dafür gültiges Zertifikat verwenden.

```sh
node scripts/demo-pages/live-host.mjs --root=site --bind=192.168.1.30 --cert=/etc/demo/tls.crt --key=/etc/demo/tls.key
```

Host- und Gastlink unterscheiden sich. Je Link nur einen Tab öffnen. Einen Link wie einen Schlüssel behandeln. Keine Freigabe über öffentliche Weiterleitungen. Bei HTTP im privaten Netz ist die Übertragung auf die Verschlüsselung des Transportwegs angewiesen. Für WLAN HTTPS verwenden. Nach dem Trennen oder zehn Sekunden ohne Rückmeldung eines bereits verbundenen Tabs verfallen beide Links. Den Prozess nach der Demo beenden. Für eine neue Sitzung den Prozess neu starten und frische Links verwenden.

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
```

Zusätzlich auf zwei physischen Geräten je Netzwerk prüfen, ob der Zeiger auf der Gegenseite erscheint, Notizen in beide Richtungen ankommen, der dritte Tab abgewiesen wird, Trennen funktioniert und die Demo ohne Netz weiterhin öffnet. Keine privaten Bestandsdaten für diese Probe verwenden.
