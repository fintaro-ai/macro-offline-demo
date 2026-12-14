# Finanzen in Macro

Dieser Quellstand ergänzt die Macro-Demo um eine native Ansicht mit Beispieldaten. Die öffentlichen Downloads bleiben unverändert.

## Fintaro Finance

Im Startdialog oder in der Demo-Steuerung **Fintaro Finance** als Marke wählen. **Finanzen** in der Seitenleiste oder im mobilen Dock öffnet das Modul. Original Macro und das offizielle Fintaro-Design bleiben als eigene Optionen verfügbar.

| Einstieg im neuen Build | URL ab dem Fragezeichen |
| --- | --- |
| Hell | `?demo-brand=fintaro-finance&demo-theme=light&demo-locale=de&workspace-shell=off#/finance` |
| Dunkel | `?demo-brand=fintaro-finance&demo-theme=dark&demo-locale=de&workspace-shell=off#/finance` |
| Original Macro | `?demo-brand=macro#/finance` |

Der vollständige Quellbuild enthält eine zusätzliche Linkvorlage für Fintaro Finance. Beim regulären Demo-Start bleibt die Markenauswahl unverändert. Die eigens gepackte Finance-Einzeldatei öffnet ohne URL-Optionen direkt die blaue Belegprüfung. Sie lädt die Marke über das Branding Studio des vorgebauten Clients. Die zusätzliche Linkvorlage ist nur im vollständigen Quellbuild enthalten.

Der Preset-Generator verwendet das bereits enthaltene öffentliche Fintaro-Kit mit lokalen Schriften und Logos. Nach Änderungen im Repository-Stamm `bun apps/web/src/demo/studio/scripts/build-presets.ts` ausführen und die erzeugte JSON-Datei sowie die Revisionen prüfen.

## Einstieg

Unter **Start** in der Seitenleiste oder über das mobile Dock **Finanzen** wählen. Der direkte Pfad `#/finance` funktioniert auch ohne Vorführmodus. Die normale Offline-Demo und das Live-Produkt verwenden unterschiedliche Build-Einstellungen. Nur in der Demo ist das Modul verfügbar.

**Belegprüfung** und **Konten & Planung** sind Ansichten derselben Macro-Route. Sie nutzen dieselbe aktive Person und dieselbe lokale Aufgabenablage. Die Zahlen beziehen sich auf getrennte Beispiele. Die Alpenkarte zeigt die Belegabdeckung, Wise und Erste Bank zeigen die Freigabe der Bankumsätze. Der lokale Quartalsabschluss der Bankbeispiele sperrt ausschließlich diese Bankumsätze.

1. In der Übersicht für Q4 2026 sind 13 von 17 belegpflichtigen Ausgaben zugeordnet. Auf **Mehrere Treffer** klicken und die Hotelbuchung öffnen.
2. Nur der Vorschlag mit übereinstimmendem Betrag lässt sich bestätigen. Das Ergebnis steigt auf 14 von 17. **Zuordnung lösen** öffnet die Buchung wieder.
3. Bei **Formwerk Cloud** die Aufgabe vorbereiten. Erst **Aufgabe erstellen** schreibt eine Aufgabe in Macro. Über die Quelle und den Quartalsbereich lässt sich die offene Aufgabe erneut aufrufen.
4. Eine abgelehnte Quelle bleibt gesperrt. Erneut anfragen, erlauben und abrufen. Eine Zuordnung erfolgt erst nach der Prüfung. Alle Zugangsdaten, Anfragen und Belege sind simuliert. Die Demo nimmt keine Passwörter entgegen und führt keine Zahlungen aus.
5. Die Suche und der Statusfilter bestimmen den Umfang der CSV in **Buchungen**. Der Export in **Quartal** enthält alle Zeilen des ausgewählten Quartals.
6. Unter **Konten & Planung** zwischen Buchhaltung und Geschäftsführung wechseln. Den Kontostand mit den offenen Forderungen vergleichen und die Liquiditätsplanung öffnen. Bei **Rechenzentrum Süd** über **Originalbeleg öffnen** in die PDF-Ansicht wechseln. Zurück in **Konten & Planung** führt **Weiterprüfen** zur zuletzt geöffneten Buchung.
7. Unter **Werkzeuge** führen 46 Verweise unter anderem zu Drive, E-Mail, Kalender, Aufgaben und CRM. Die Texte des Kontenbereichs sind deutsch. Alle Beträge sind Beispiele. Für CSV-Importe nur Testdaten verwenden.
8. Das Umschalten des Workspace-Themes bewahrt die Direktnachrichten mit dem digitalen Team lokal auf. Bereits in früheren Fassungen gelöschte Nachrichten kann es nicht wiederherstellen.

## Rechnung 2026-1187 prüfen

Der fertige Link **Fintaro · Rechnung prüfen** öffnet im Postfach die Kundenmail mit einem bearbeitbaren Antwortentwurf. Auf der Rechnung stehen 45 Lizenzen, die Kundin nutzt 52. Mail, Drive und die Belegvorschau unter **Konten & Planung** zeigen dieselbe Rechnung. Sie entsteht aus `seed/email/invoice.ts` über `assets/email/documents.ts`. In den Bankbeispielen steht die Rechnung als offene Forderung über 51.192 €.

In **Konten & Planung** die Buchung B-1024 öffnen. **Lizenzen abgleichen** vergleicht Rahmenvertrag, Bestellung BK-4471 und Kundenmail und verlinkt Ansprechpartnerin, Firmenakte und die zugehörige Macro-Aufgabe. **Morgen um 9 Uhr erinnern** legt über die Erinnerungsfunktion von Macro eine Wiedervorlage für die Mail an. Ein zweiter Klick entfernt sie wieder.

Im Design `fintaro-workspace` speichert die Demo ihre Beispielwelt getrennt (`finance/invoice-workspace.ts`). Ein älterer Stand im selben Browser bleibt erhalten. Er wird nur übernommen, wenn seine Rechnungsmail bereits mit Drive verknüpft ist.

## Prüfung im Kontenbereich

Im Bereich **Konten & Planung** eine Buchung öffnen. **Vorschau** zeigt die erste Seite eines verfügbaren Beispielbelegs. Ein Klick auf die Seite vergrößert sie. **Originalbeleg öffnen** wechselt zum PDF in Macro. Über Zurück und **Weiterprüfen** gelangt man wieder zum Fall.

Bei breiten Ansichten bleibt links die Prüfliste sichtbar. Mit J und K wechselt man die Buchung. Die Leertaste öffnet in der Prüfliste die Vorschau. Escape schließt sie. Aufgabenentwürfe bleiben beim Wechsel zwischen Buchungen im geöffneten Kontenbereich erhalten. Ein Neuladen verwirft die Entwürfe. Nach einem Zurücksetzen des Kontenbeispiels werden bestehende Aufgaben wieder aus Macro gelesen.

**Prüfung starten** in der Übersicht öffnet den ersten ungeklärten Bankumsatz. Rahmen, Kopfzeile und Bildlauf des Kontenbereichs sind `Panel` und `Scroll` aus Macro. Kennzahlen, Buchungen und Prüfliste nutzen `Card`, `Item` und `NavRow`, dazu `Badge`, `CountBadge`, `ProgressRing`, `Hotkey`, `Button`, `Tabs` und `Input` aus `@ui`.

Diese Funktionen stammen aus dem öffentlichen [Finance-Workspace](https://github.com/fintaro-ai/macro-offline-demo/commit/6a0349f71423a2b8dd85a873672bbfa8fbc58fc1). Die gemeinsame Finance-Route und die Speicherung der unveränderten Buchungsdaten bleiben erhalten. Die Einzeldatei-Skripte und das Funktionsverzeichnis dieses Zweigs sind nicht übernommen: `macro-finance.cjs`, `finance-accounts.test.ts` und `finance.spec.ts` ersetzen sie.

## Integrierte Einzeldatei

Der reguläre Weg ist ein vollständiger Demo-Build aus diesem Quellzweig. `MACRO_FINANCE_DEMO=1 node scripts/offline-html/pack.cjs apps/web/dist Fintaro-Offline.html` öffnet die gepackte Datei ohne URL-Optionen wie der Link **Fintaro · Rechnung prüfen** in der Kundenmail zur Rechnung 2026-1187. `pack.cjs` bündelt den PDF-Worker dabei als klassisches Skript, damit die Belegvorschau auch aus einer lokalen Datei lädt. Alternativ kann das Finanzmodul in den vorgebauten Macro-Client aus [269f4e62](https://github.com/fintaro-ai/macro-offline-demo/tree/269f4e62e18ed525833f3eba821991c8a747249f/apps/web/src/demo/finance) eingebunden werden. Als Eingabe dient die dort nach Anleitung gepackte HTML-Datei mit den Finanzrouten auf dem öffentlichen Webclient [7e9d863c](https://github.com/fintaro-ai/macro-offline-demo/commit/7e9d863c7cebb2f4215040256ba1f912a2232e73). Die verwendete Eingabe hatte den SHA-256-Wert `8a0bef473eeffde88fa64c0fb1b0b1fbd1f92ce86c267dc924db6f35bd6cdaaf`.

Die ergänzende Tastatursteuerung, verwandte Belege und die Wiederaufnahme einer Buchung stammen aus [6f4ae0bc](https://github.com/fintaro-ai/macro-offline-demo/commit/6f4ae0bc361264eeee02e22d24bb27848ae65677). Der Browser merkt sich für die Wiederaufnahme nur die Referenz der Buchung.

Das Skript kompiliert `route-view.tsx` samt beiden Ansichten neu. Die Komponenten verwenden die Solid-Instanz des Clients, seine Split-Navigation, den DemoStore und die Aufgabenfunktionen. Der bestehende Client enthält bereits den PDF-Worker sowie die Katalog- und Seed-Anpassungen aus dem Kontenbereich. Die übrigen Änderungen im Quellzweig, darunter die sieben UI-Portierungen und der Fix zum Workspace-Wechsel, benötigen für die Paketabnahme einen vollständigen Neubau.

Im Repository-Stamm mit Node 24, einem leeren Ausgabeziel und den oben beschriebenen Eingabedaten ausführen.

```sh
export MACRO_DEPS="$(mktemp -d)"
npm install --prefix "$MACRO_DEPS" --legacy-peer-deps vite-plugin-solid@2.11.10 @babel/core@7.29.19 \
  babel-preset-solid@1.9.19 esbuild@0.28.2 acorn@8.19.2 solid-js@1.9.9 \
  zod@4.6.7 @phosphor-icons/core@2.1.1
node scripts/offline-html/macro-finance.cjs Fintaro-Offline.html Macro-Offline.html
node --experimental-strip-types --test apps/web/src/demo/scripts/finance-accounts.test.ts
```

## Prüfung des Finance-Themes

52 Vitest-Fälle für Marken, Links, Persona und Beleglogik sowie 13 Node-Tests für den Kontenbereich bestanden. Die kompakte HTML-Datei lief offline in Chromium mit 390 × 844 Pixeln im Dunkelmodus und 1440 × 900 Pixeln im hellen Modus. Der Test prüft die Farben beider Bereiche, drei Neuladungen pro Profil, Zuordnung und Rücknahme, Macro-Aufgaben, Quellenfreigabe, CSV, PDF-Vorschau, Vergrößerung und Rückkehr vom Originalbeleg.

Der Test benötigt Playwright mit Chromium und eine neu gepackte Einzeldatei. Im Repository-Stamm ausführen.

```sh
node --experimental-strip-types apps/web/tests/demo-e2e/finance.spec.ts "file://$PWD/Macro-Offline.html"
```

Diese Prüfung deckt das neu gebaute Finanzmodul im vorgebauten Client ab. Der vollständige Rust-, WebAssembly- und Vite-Neubau bleibt offen.

## Frühere Prüfungen vor dem neuen Theme

| Prüfung | Ergebnis |
| --- | --- |
| Navigation und Bankbeispiele | 18 Tests für Navigation und Aktivierung sowie 13 Tests für Konten und Planung bestanden. |
| Belegprüfung und Aufgaben mit lokalem Demo-Speicher | 6 Vitest-Fälle bestanden, einschließlich Wiederherstellung der Belegvorschläge im ursprünglichen Filter. |
| Workspace einschließlich Agentennachrichten | 44 Vitest-Fälle bestanden. Chromium bestätigte nach zwei Wechseln mit Neuladen identische IDs und Inhalte in IndexedDB. |
| UI-Änderungen | 47 isolierte Tests und 8 Chromium-Prüfungen bestanden. Einige umgebende Dienste waren im Test ersetzt. |
| Finance-Modul ohne Netzwerk | Vier Durchläufe mit 1440, 820, 390 und 320 Pixeln Breite auf Deutsch oder Englisch bestanden. Zwei unabhängige Touch-Tests bei 1024 Pixeln bestätigten außerdem Quartalswechsel, Rücknahme, doppelte Abrufe und erneute Zuordnung. Keine externen Anfragen und keine Seitenfehler in diesen Durchläufen. Der separate Prüfaufbau verwendete dieselbe Finance-Komponente, den DemoStore und die Aufgabenfunktionen mit vereinfachter Navigation und Aufgabendetailansicht. |
| Integrierte Macro-Einzeldatei vom 12.12.2026 | Der vollständige Finanzablauf in `finance.spec.ts` bestand in Chromium 143 mit 390 × 844 (Touch-Emulation) und 1440 × 900. Pro Profil drei Neuladungen. Die Prüfung umfasst Chat bzw. Aufgaben → Finanzen, Belegvergleich und Rücknahme, den nativen Aufgaben-Editor samt Rückweg, Freigabe und Abruf, gefilterte CSV und Buchung B-1041 → PDF mit Rechnungstext → Weiterprüfen. Keine externen HTTP- oder WebSocket-Anfragen, keine unbehandelten JavaScript-Ausnahmen im Abschlusslauf. |
| Vollständiger Neubau des Quellzweigs | Offen. Der Runner hatte keine zehn generierten WebAssembly-Pakete und keine Rust-Buildumgebung. Die Typprüfung des Teilauszugs kann die fehlenden Module nicht auflösen. |

Die geprüfte HTML-Datei umfasst 157.740.456 Byte. SHA-256 `ea5c4be2ef04db57f85d93a7924fb6be8e823ea31454eed6f55983e454d7a2d7`. Auf dem speicherbeschränkten Runner stürzte Chromium bei früheren Start- und Neuladeversuchen ab. Der abschließende Lauf nutzte `LOW_MEMORY=1` und ein eigenes Browserprofil pro Auflösung. Der Client meldete in der Diagnose Hinweise zu WebGPU, ungelesenen Benachrichtigungen und mobilen Tastenkürzeln. Physische Geräte, weitere Funktionen des Clients und die Freigabe des Gesamtpakets sind separat zu prüfen.

Für die Abnahme des vollständigen Pakets die [Build-Anleitung](../../apps/web/src/demo/README.md#run-it) verwenden. Der Browserlauf erwartet eine frische lokale Datei und nutzt jeweils ein eigenes Profil.

```sh
cd apps/web
bunx vitest run src/demo/finance src/demo/handlers/auth/workspace-agents.test.ts
node --experimental-strip-types tests/demo-e2e/finance.spec.ts file:///path/to/Macro-Offline.html
```

Für den Browserlauf kann `CHROMIUM_PATH` auf die lokale Browserdatei verweisen. `LOW_MEMORY=1` verwendet einen einzelnen Chromium-Prozess für isolierte Testdaten und schaltet die Grafikbeschleunigung aus. Die Testdatei öffnet die native Navigation mit ausgeschalteten Demo-Werkzeugen und prüft beide Bildschirmgrößen in separaten Browsern.

## UI ports

Snapshot of the public GitHub repositories on 2026-12-11. The demo started at [0bf140d4](https://github.com/fintaro-ai/macro-offline-demo/commit/0bf140d4b8494b8055cfcd1f655d3adb0bbc6372). The public upstream main revision was [8d27174a](https://github.com/macro-inc/macro/commit/8d27174a725df4d697d1ea607f7533f270637d39).

The following are selective web changes. The first four rows identify the public merge revision. The last three identify the public PR head because those PRs closed without merging on GitHub. Those three show only with `?demo-tools`: they sit behind the feature flag `enable-upstream-preview-ports`, which the demo ties to its tools, so the plain URL keeps main's behaviour.

| Source | Revision | Scope |
| --- | --- | --- |
| [#14918](https://github.com/macro-inc/macro/pull/14918) | `6c393faa1c31032effdeda7dcdbeef7803b7448e` | Named chips for multiple entity values and inline contact search without replacing surrounding text. Includes grid regressions. The upstream standalone database browser fixture relies on a newer test runner. |
| [#14940](https://github.com/macro-inc/macro/pull/14940) | `e59c18fc48753029c5e0ee477b23fa9142b4b251` | Rounded outer button segments and visible keyboard focus. The demo uses native `:focus-visible`. The newer global `keyboard:` selector is absent here. Includes a functional browser fixture. |
| [#14941](https://github.com/macro-inc/macro/pull/14941) | `6794e403833200bb2929544ebab3b9e6df934d09` | Single-row Agents creation choices. Existing shortcuts and translated labels are preserved. Includes a keyboard-navigation regression. |
| [#14949](https://github.com/macro-inc/macro/pull/14949) | `13b9c79d3d7b05bb8221f44fadd6feb9324389f1` | Current sharing option, explicit switch to all mail and admin-only grouping of archived company domains. Retains this branch’s existing mailbox lifecycle. Includes mode, mutation and grouping tests. |
| [#14986](https://github.com/macro-inc/macro/pull/14986) | `9d29055261ffcbe792303d32058cf5079d6f9cc1` | Compact Drive creation list for the existing redesigned menu. The shared `CreateMenuItem` comes from upstream main, blob `c01e91e3c16892605f2e951b9e69f751df38ddfb`. No new backend objects. |
| [#14992](https://github.com/macro-inc/macro/pull/14992) | `77c5b376a63c7d40baf36c0e063d629bd93ced6d` | Keep navigation available when a conversation sits alongside a wide touch list. The narrow session still suppresses the dock. |
| [#14993](https://github.com/macro-inc/macro/pull/14993) | `d1c2b805bc12f74182018f2fbdbb9338f08d4124` | Use E on the highlighted hovered mail beside the reader. Retain normal shortcuts in views without Mark done. Includes the native mail browser regression AL-921. |

### Existing demo changes

Demo PRs [1](https://github.com/fintaro-ai/macro-offline-demo/pull/1), [2](https://github.com/fintaro-ai/macro-offline-demo/pull/2), [3](https://github.com/fintaro-ai/macro-offline-demo/pull/3) and [5](https://github.com/fintaro-ai/macro-offline-demo/pull/5) were already merged. [4](https://github.com/fintaro-ai/macro-offline-demo/pull/4) remains open. Its sole change to `crates/contracts/Cargo.toml` is already present. The file matches PR head `cd891f9d567f881f3e9d26d43aef6dd788024b8a` byte for byte. At the snapshot, `feat/fintaro-finance-workspace` pointed at the same commit as `main`. Both `exp/port2-all` and `merge/ports-wave2` were ancestors of main. [941498c8](https://github.com/fintaro-ai/macro-offline-demo/commit/941498c870494191325af466ed8d8af314b44601) reverted the earlier property-popover and database-picker ports ([#14413](https://github.com/macro-inc/macro/pull/14413), [#14425](https://github.com/macro-inc/macro/pull/14425)) because their prerequisites were missing.

### Remaining gaps in this selection

- [#14991](https://github.com/macro-inc/macro/pull/14991) relies on a PDF export service for annotations. A raw stored file would lose markup.
- [#14989](https://github.com/macro-inc/macro/pull/14989) adds analytics to onboarding. Offline sessions should stay local.
- [#14981](https://github.com/macro-inc/macro/pull/14981) and [#14718](https://github.com/macro-inc/macro/pull/14718) need a compatible CRM API and data model for linked mail and uploaded company logos.
- [#14948](https://github.com/macro-inc/macro/pull/14948) and [#14976](https://github.com/macro-inc/macro/pull/14976) depend on a newer phone picker and phone data module missing from this baseline.
- [#14980](https://github.com/macro-inc/macro/pull/14980) relies on calendar viewer capabilities absent from the demo's event interaction layer.
- [#14950](https://github.com/macro-inc/macro/pull/14950) changes backend validation for pipeline stages. No server release is included.

This inventory covers selected UI changes only. Tests listed above are source additions. In particular, the native mail suite requires its own test mailbox harness. It does not establish that the exported offline file passed a cold start or a full end-to-end run.
