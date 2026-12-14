# Netzplan

[Netzplan öffnen](https://fintaro-ai.github.io/macro-offline-demo/?demo-map=1)

Der Netzplan zeigt Systeme, ihren Zustand und ihre logischen Verbindungen. Er ist eine Ansicht in Macro selbst: Seitenleiste, Farben und Bedienelemente sind die der App. Ohne geöffnete Datei zeigt er ein Beispielnetz mit zwölf Systemen.

## Öffnen

- Über den Link mit `?demo-map=1`. Die Demo öffnet dann direkt `#/netzplan`, ohne die Demo-Werkzeuge. Der Parameter bleibt in der Adresse: Ein Neuladen öffnet wieder den Netzplan, auch nachdem er geschlossen oder eine andere Seite geöffnet wurde.
- Mit `?demo-tools` über die Karte **Netzplan** in der Demo-Übersicht.

Die normale Adresse zeigt den Netzplan nie. Ohne einen der beiden Wege führt `#/netzplan` zur Startseite.

## Ansichten

Oben wechseln **Karte** und **Liste**. Die Wahl bleibt in diesem Browser gespeichert (`macro-demo:netzplan-view`); das Zurücksetzen der Demo löscht sie. Auf dem Telefon beginnt der Netzplan mit der Liste.

- **Karte**: eine Spalte je Gruppe. Jede Zeile zeigt Name, Zustand, Messwert und einen dünnen Füllbalken. Die Linien sind logische Zusammenhänge, keine beobachteten Netzwerkpakete. Ein Klick hebt das System und seine direkten Nachbarn hervor. Ist das Fenster schmaler als die Karte, lässt sie sich waagrecht scrollen.
- **Liste**: eine Tabelle mit den Spalten System, Gruppe, Status, Messwert und Verbindungen, nach Gruppen geordnet. Auf schmalen Fenstern fallen Gruppe und Verbindungen weg.

Ein ausgewähltes System zeigt seine Details rechts daneben, auf dem Telefon in einem Blatt von unten: Gruppe, Zustand, Messwert und die verbundenen Systeme. Ein Klick auf ein verbundenes System wählt dieses aus.

Unter den Ansichten steht eine Zusammenfassung, zum Beispiel „12 Systeme · 12 Verbindungen · 9 Bereit · 2 Prüfen · 1 Unbekannt“, und darunter die Herkunft der Daten: **Beispieldaten**, **Snapshot · Zeit**, **Import · Zeit** oder **Live · Zeit**.

## Eigene Daten

- **JSON öffnen** liest eine lokale Snapshot-Datei. Der Dateidialog muss vom Nutzer ausgelöst werden. Die Datei verlässt den Browser nicht.
- **Muster** lädt eine vollständige Beispieldatei herunter, die alle Felder zeigt.
- **Verwerfen** kehrt zum Beispielnetz zurück. **Schließen** verlässt den Netzplan und verwirft die geöffnete Datei ebenfalls.

Chrome und Edge geben eine Datei als Handle heraus. Der Netzplan liest sie dann alle fünf Sekunden erneut, solange der Tab sichtbar ist. **Live** erscheint nur, wenn die Datei aus einer Kubernetes-Abfrage stammt (`"source": "kubectl-query"`), eine neuere Messung als zuvor brachte und diese jünger als 30 Sekunden ist. Danach heißt der Stand wieder Snapshot. In anderen Browsern dieselbe Datei erneut auswählen.

Eine ungültige, unlesbare oder zu große Datei ändert nichts am angezeigten Stand. Eine Zeile unter der Zusammenfassung nennt den Grund.

Keine Bestandsdatei im Webverzeichnis ablegen.

## Snapshot-Format

```json
{
  "version": 1,
  "title": "Kubernetes · Ausgewählte Ressourcen",
  "source": "snapshot",
  "observedAt": "2026-12-14T10:30:00Z",
  "nodes": [
    {
      "id": "gateway",
      "group": "Zugriff",
      "label": "Gateway",
      "col": 0,
      "row": 0,
      "state": "ok",
      "value": 42,
      "max": 100,
      "unit": "%"
    },
    {
      "id": "router",
      "group": "Routing",
      "label": "Router",
      "col": 1,
      "row": 0,
      "state": "warn",
      "value": null,
      "max": null,
      "unit": ""
    }
  ],
  "links": [["gateway", "router"]]
}
```

| Feld | Regel |
| --- | --- |
| `version` | immer `1` |
| `title` | 1 bis 48 Zeichen |
| `source` | `snapshot`, `import` oder `kubectl-query`; jeder andere Wert gilt als `snapshot` |
| `observedAt` | Zeitpunkt der Messung mit Zeitzone (`Z` oder `+01:00`), höchstens 35 Zeichen, nicht in der Zukunft |
| `nodes` | 1 bis 80 Systeme |
| `nodes[].id` | 1 bis 48 Zeichen, eindeutig |
| `nodes[].group` | 1 bis 30 Zeichen; jede Gruppe wird eine Spalte der Karte |
| `nodes[].label` | 1 bis 36 Zeichen |
| `nodes[].col`, `nodes[].row` | ganze Zahlen von 0 bis 19, je System eine eigene Position; sie ordnen Gruppen und Zeilen |
| `nodes[].state` | `ok` (Bereit), `warn` (Prüfen), `off` (Ausfall) oder `unknown` (Unbekannt) |
| `nodes[].value` | Zahl ab 0 oder `null` für keine Messung |
| `nodes[].max` | Zahl über 0 oder `null`; mit `value` ergibt sie den Füllbalken |
| `nodes[].unit` | höchstens 20 Zeichen, auch leer |
| `links` | höchstens 220 Paare `[id, id]` zweier verschiedener, bekannter Systeme |

Die Datei darf höchstens 250 KB groß sein. Unbekannte Felder werden ignoriert.

## Messwerte aus einem freigegebenen Kubernetes-Kontext

Der Exporter speichert nur aggregierte Zahlen, keine Namen, Adressen oder Umgebungsvariablen. Eine Datei aus einer eingelesenen kubectl-Ausgabe ist als Import gekennzeichnet:

```sh
kubectl get pods,services,deployments,statefulsets,daemonsets,pvc,ingress -o json \
  | node scripts/demo-pages/live-snapshot.mjs "$HOME/demo-snapshot.json"
```

Mit `--current-namespace` fragt der Exporter kubectl selbst einmal lesend im aktuell freigegebenen Namespace ab:

```sh
node scripts/demo-pages/live-snapshot.mjs "$HOME/demo-snapshot.json" --current-namespace
```

Mit `--watch` misst er fortlaufend, alle 15 Sekunden, bis Strg+C. Die Ausgabedatei einmal über **JSON öffnen** wählen; in Chrome und Edge zeigt der Netzplan dann **Live**:

```sh
node scripts/demo-pages/live-snapshot.mjs "$HOME/demo-snapshot.json" --current-namespace --watch
```

Der Prozess behält Kontext und Namespace vom Start bei. Bei einem Fehler stoppt er, die zuletzt gültige Datei bleibt erhalten, und der Netzplan verlässt die Live-Anzeige, sobald die Daten älter als 30 Sekunden sind. Die Datei bleibt privat außerhalb des Webordners. Es werden keine Rollen, Zugänge oder Jobs angelegt.

## Code und Tests

Der Netzplan liegt in `apps/web/src/demo/netzplan/`: Datenmodell und Prüfung (`model.ts`), Lesen und Beobachten der Datei (`session.ts`), gespeicherte Ansicht (`view-state.ts`), Link und Freigabe (`request.ts`, `route.ts`) und die Oberfläche (`netzplan-view.tsx`, `map-view.tsx`, `list-view.tsx`, `details.tsx`, `status.tsx`). Texte stehen unter `demoNetzplan` in `apps/web/src/lib/i18n/locales/de/` und `en/`.

```sh
cd apps/web
bunx vitest run src/demo/netzplan
```
