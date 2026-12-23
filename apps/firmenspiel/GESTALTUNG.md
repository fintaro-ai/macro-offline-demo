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
Strichstärken: 400 Lesetext, 500 Beschriftung, Namen, Beispiele und Leisten, 600 nur für Überschrift, Frage und Hauptknopf. Höchstens ein Drittel der Texte einer Ansicht ist halbfett. Zeilenhöhe im Text mindestens 1.4.

## Ruhe
- Eine Hauptsache je Bildschirm. Genau **ein** gefüllter Hauptknopf, alles andere ist heller.
- Genau **ein** Knopf zum Reden je Bildschirm, immer an derselben Stelle im Daumenbereich, nie über Text oder Knöpfen.
- Rundungen: 8, 12, 16, 20, darüber nur Pillen. Abstände in Schritten von 4.
- Nichts überdeckt etwas anderes, das man lesen oder antippen will.
- Farbe trägt Bedeutung: Gelb ist KIRA, Grün ist erledigt, Rot ist live oder Achtung. Jeder KI-Kollege hat eine Farbe.
- Zeichen haben immer ein Wort dabei.

## Treffen
`--tipp` 48, `--tipp-haupt` 72. Zwischen Ja und Nein mindestens 20 Abstand. Jeder Knopf gibt beim Drücken sofort sichtbar nach (steht einmal in `css/style.css`).

## Sprache
Kurze Sätze, höchstens zwölf Wörter. Bekannte Wörter, siehe `NAMEN.md` und `FORSCHUNG.md`, Punkt 12.

## Freigabe: Ja und Nein
Der wichtigste Augenblick im Spiel. Er sieht überall gleich aus. Baustein: `A.frage(wen, { wenn })` aus `js/arbeit.js`, gibt `{ el, neu(), art }` zurück und hält sich selbst aktuell.
- Frage in `--t-gross`, darunter als lesbarer Text (`.wortlaut`), worum es geht. Der verkleinerte Bildschirm allein zählt nicht.
- `.janein`: Nein links und hell, Ja rechts und dunkel (`--key`), gleich breit, 20 Abstand, 72 hoch, unter 700 Schirmhöhe 60. Auf den Knöpfen steht, was passiert („Abschicken“, „Noch nicht“).
- Nach jedem Ja oder Nein steht zehn Sekunden „Rückgängig“ in derselben Karte. Nach einem Nein geht es weiter: „Doch abschicken“ oder ein Gegenvorschlag.
- Eine offene Frage verschwindet nie von selbst. Wer etwas anderes schreibt, bekommt die Antwort in der Karte, und die Frage bleibt stehen.
- Im Zweifel nie Ja: `A.jaNein(text)` liefert `true`, `false` oder `null`. Kein anderes Muster verwenden.
- Eine Karte, die wartet, hat einen gelben Rand. Ja-Knopf und Absende-Pfeil sind nie gelb, Gelb gehört KIRA.
- Fragt jemand anders als der gezeigte Kollege, steht das als Zeile da: `A.wartet(() => an, hin)`.

## KIRA
Unten in der Mitte, 72 groß, das Wort „Reden“ darunter, in jeder Ansicht. Baustein: `<div class="fuss-kira">` mit `V.rede.knopf({ text: 'Reden' })` in der Mitte, links und rechts je höchstens ein `.fuss-b` (mit der Klasse `links` oder `rechts`) mit Zeichen und Wort.
Das Textfeld steht darüber über die ganze Breite. Kein zweites Mikrofon, keine zweite Kugel. KIRA schwebt nie über einem offenen Blatt oder über Macro.

## Eingabe
- Jeder Pfeil neben einem Feld ist `type="submit"` und tut dasselbe wie die Eingabetaste. Ist das Feld leer, ist er ausgeblendet. (`V.el` macht jeden Knopf zu `type="button"`, deshalb ausdrücklich setzen.)
- Beispiele stehen in einer `.reihe`, höchstens 28 Zeichen (`A.kurz(auftrag)`), nie abgeschnitten.
- Karten höchstens 60 Zeichen. Texte werden gekürzt geschrieben, nicht mit drei Punkten abgeschnitten.

## Große Schrift
Jede Ansicht muss bei „Sehr groß“ (`data-schrift="riesig"`) auf 390 mal 844 und 360 mal 640 ohne Überlauf und Überlappung auskommen. Zwei Spalten werden dann eine, Knopfreihen brechen um. Überschriften mit `clamp()` werden mit `var(--lupe)` malgenommen.

## Lob
Abzeichen und Punkte liegen nie über Frage, Ergebnis oder Bildschirm und kommen nie nach einem Nein. Ein Zähler mit 0 wird ausgeblendet.

## Ein Wort je Handlung
„Selbst machen“ (nicht Übernehmen, Steuern), „An Luma zurückgeben“, „Rückblick“ (nicht Zeitkapsel), „Jetzt“ (nicht Live), „Schließen“ (nicht Auflegen, außer man telefoniert wirklich).

## Vorsilben
Jede Regel in `css/sicht/<ansicht>.css` beginnt mit der Vorsilbe der Ansicht (`.zs-…`) oder mit `body[data-sicht=…]`. Sonst trifft sie andere Ansichten. Prüfen mit `python3 tools/pruefen/klassen.py`. Muss eine Regel einen gemeinsamen Baustein ändern, steht `:where(body[data-sicht=…])` davor.
