# Finanzen in Macro

Dieser Quellstand ergänzt die Macro-Demo um eine native Ansicht mit Beispieldaten. Die veröffentlichten Downloads enthalten diese Änderung noch nicht.

## Einstieg

Nach dem Build die Datei mit dem Zusatz `?demo-tools&demo-brand=fintaro-workspace&demo-locale=de#/finance` öffnen. Bei einem bereits angepassten Menü findet sich **Finanzen** auch in den Demo-Einstellungen. Der Schalter `?demo-tools=off` blendet das Modul aus.

1. In der Übersicht für Q4 2026 sind 13 von 17 belegpflichtigen Ausgaben zugeordnet. Auf **Mehrere Treffer** klicken und die Hotelbuchung öffnen.
2. Nur der Vorschlag mit übereinstimmendem Betrag lässt sich bestätigen. Das Ergebnis steigt auf 14 von 17. **Zuordnung lösen** öffnet die Buchung wieder.
3. Bei **Formwerk Cloud** die Aufgabe vorbereiten. Erst **Aufgabe erstellen** schreibt eine Aufgabe in Macro. Über die Quelle und den Quartalsbereich lässt sich die offene Aufgabe erneut aufrufen.
4. Eine abgelehnte Quelle bleibt gesperrt. Erneut anfragen, erlauben und abrufen. Eine Zuordnung erfolgt erst nach der Prüfung. Alle Zugangsdaten, Anfragen und Belege sind simuliert. Die Demo nimmt keine Passwörter entgegen und führt keine Zahlungen aus.
5. Die Suche und der Statusfilter bestimmen den Umfang der CSV in **Buchungen**. Der Export in **Quartal** enthält alle Zeilen des ausgewählten Quartals.
6. Das Umschalten des Workspace-Themes bewahrt die Direktnachrichten mit dem digitalen Team lokal auf. Bereits in früheren Fassungen gelöschte Nachrichten kann es nicht wiederherstellen.

## Prüfumfang

| Prüfung | Ergebnis |
| --- | --- |
| Belegprüfung und Aufgaben mit lokalem Demo-Speicher | 6 Vitest-Fälle bestanden, einschließlich Wiederherstellung der Belegvorschläge im ursprünglichen Filter. |
| Workspace einschließlich Agentennachrichten | 44 Vitest-Fälle bestanden. Chromium bestätigte nach zwei Wechseln mit Neuladen identische IDs und Inhalte in IndexedDB. |
| UI-Änderungen | 47 isolierte Tests und 8 Chromium-Prüfungen bestanden. Einige umgebende Dienste waren im Test ersetzt. |
| Finance-Modul ohne Netzwerk | Vier Durchläufe mit 1440, 820, 390 und 320 Pixeln Breite auf Deutsch oder Englisch bestanden. Zwei unabhängige Touch-Tests bei 1024 Pixeln bestätigten außerdem Quartalswechsel, Rücknahme, doppelte Abrufe und erneute Zuordnung. Keine externen Anfragen und keine Seitenfehler in diesen Durchläufen. Der separate Prüfaufbau verwendete dieselbe Finance-Komponente, den DemoStore und die Aufgabenfunktionen mit vereinfachter Navigation und Aufgabendetailansicht. |
| Gesamte Anwendung | Offen. Der Runner hatte keine zehn generierten WebAssembly-Pakete und keine Rust-Buildumgebung. Die Typprüfung des Teilauszugs kann die fehlenden Module nicht auflösen. |

Für die Abnahme des vollständigen Pakets die [Build-Anleitung](../../apps/web/src/demo/README.md#run-it) verwenden. Der Browserlauf erwartet eine frische lokale Datei und nutzt jeweils ein eigenes Profil.

```sh
cd apps/web
bunx vitest run src/demo/finance src/demo/handlers/auth/workspace-agents.test.ts
bun tests/demo-e2e/finance.spec.ts file:///path/to/Macro-Offline.html
```

## UI ports

Snapshot of the public GitHub repositories on 2026-12-11. The demo started at [0bf140d4](https://github.com/fintaro-ai/macro-offline-demo/commit/0bf140d4b8494b8055cfcd1f655d3adb0bbc6372). The public upstream main revision was [8d27174a](https://github.com/macro-inc/macro/commit/8d27174a725df4d697d1ea607f7533f270637d39).

The following are selective web changes. The first four rows identify the public merge revision. The last three identify the public PR head because those PRs closed without merging on GitHub.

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
