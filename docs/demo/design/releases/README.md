# Aufgaben · Releases (Entwurf)

Status: **Mockups, nicht freigegeben.** Noch kein Code. Gebaut wird erst nach der Freigabe, hinter `?demo-tools` (Skill `demo-ui`).

Releases planen im Aufgaben-Backlog: eine Aufgabe gehört zu einem Release (4.2.3, 4.3, 4.4), die Liste lässt sich danach filtern und gruppieren, offene Aufgaben wandern ins nächste Release. Namen und Daten sind Beispiele aus der Demo-Welt.

## Boards

Alle Boards liegen als HTML und PNG unter [`mockups/`](mockups/). `canvas.json` importiert sie in einen Macro-Canvas.

| Board | Inhalt | Phase |
| --- | --- | --- |
| [d1-filter](mockups/png/d1-filter.png) | Filtermenü mit Facette „Release“ | 1 |
| [d2-group](mockups/png/d2-group.png), [EN](mockups/png/d2-group-en.png), [dunkel](mockups/png/d7-group-dark.png) | Gruppieren nach Release, Fortschritt und Termin im Gruppenkopf | 1 |
| [d5-detail](mockups/png/d5-detail.png) | Eigenschaft „Release“ im Aufgabendetail, anlegen im Picker | 1 |
| [p1-filter](mockups/png/p1-filter.png), [p2-group](mockups/png/p2-group.png), [dunkel](mockups/png/p2-group-dark.png) | Handy: Filter-Drawer und gruppierte Liste | 1 |
| [d3a](mockups/png/d3a-release-menu.png), [d3b](mockups/png/d3b-move-dialog.png), [d3c](mockups/png/d3c-after-move-undo.png) | Menü am Gruppenkopf, offene Aufgaben verschieben, Rückgängig | 2 |
| [d4-releases-sidebar](mockups/png/d4-releases-sidebar.png) | Abschnitt „Releases“ in der Seitenleiste, Release als Board | 2 |
| [d6-states](mockups/png/d6-states.png) | Leer, lädt, Betrachter, keine Releases, Ladefehler, Verschieben läuft | 1–2 |
| [n1-notes](mockups/png/n1-notes.png) | Optionen, Phasen, offene Fragen | – |

Grundlage jedes Elements: [GROUNDING.md](GROUNDING.md).

## Review

Zwei Runden nach `macro-ui` (Checkliste G, P, S, T, M, U, V). Runde 2: keine Blocker, keine Major-Punkte.

## Entscheidungen offen

1. Name „Release“ statt „Version“ („Version“ und „Veröffentlicht“ sind für Artefakt-Versionen vergeben, „Backlog“ für das Kürzel G B).
2. Ein oder mehrere Releases pro Aufgabe.
3. Wer Releases anlegt und ausliefert.
4. Seed-Projekt „Release 4.3“ in ein Thema umbenennen.
