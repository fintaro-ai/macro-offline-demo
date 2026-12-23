# Gestaltung: ruhig, groß, vertraut

Gilt für jede Ansicht. Die Regeln stehen einmal in `css/style.css`, `tools/ordnen.js` zieht jede Stildatei darauf. Macro selbst (im Bildschirm) behält seine Originalschrift.

## Schrift
Eine Schrift für alles: **Figtree** (SIL OFL 1.1). Offene, runde Formen, gut unterscheidbare Buchstaben, auch groß noch ruhig. Keine Zweitschrift.

| Stufe | Größe | Wofür |
|---|---|---|
| `--t-klein` | 15 | Beiwerk, Beschriftung unter Zeichen |
| `--t-text` | 17 | Lesetext, Knöpfe, Listen |
| `--t-gross` | 20 | der eine Satz, um den es gerade geht |
| `--t-titel` | 24 | Titel einer Karte |
| `--t-kopf` | 28 | Titel einer Ansicht |
| `--t-riesig` | 34 | Startfrage |

Die Leiter folgt der, die Leute vom iPhone kennen (15, 17, 20, 28, 34). „Schrift größer“ setzt `data-schrift="gross"` oder `"riesig"` an `<html>`, dann wächst alles mit.
Strichstärken: 400 Text, 500 Beschriftung, 600 Knopf und Titel, 700 nur das Wichtigste. Zeilenhöhe im Text mindestens 1.4.

## Ruhe
- Eine Hauptsache je Bildschirm. Genau **ein** gefüllter Hauptknopf, alles andere ist heller.
- Genau **ein** Knopf zum Reden je Bildschirm, immer an derselben Stelle im Daumenbereich, nie über Text oder Knöpfen.
- Rundungen: 8, 12, 16, 20, darüber nur Pillen. Abstände in Schritten von 4.
- Nichts überdeckt etwas anderes, das man lesen oder antippen will.
- Farbe trägt Bedeutung: Gelb ist KIRA, Grün ist erledigt, Rot ist live oder Achtung. Jeder KI-Kollege hat eine Farbe.
- Zeichen haben immer ein Wort dabei.

## Treffen
`--tipp` 48, `--tipp-haupt` 72, `--tipp-gross` 88. Zwischen Ja und Nein mindestens 20 Abstand.

## Sprache
Kurze Sätze, höchstens zwölf Wörter. Bekannte Wörter, siehe `NAMEN.md` und `FORSCHUNG.md`, Punkt 12.
