# Die eigenen Kritiker

Wer etwas gebaut hat, beurteilt es nie selbst. Zwei getrennte Gruppen sehen jede Ansicht an: **UI** fragt „Sieht es richtig aus?“, **UX** fragt „Kommt ein Mensch damit ans Ziel?“. Beide müssen zustimmen. Die Rollen stehen in `.claude/agents/`, damit man sie jederzeit wieder rufen kann.

| Kritiker | Gruppe | Fragt |
|---|---|---|
| `ui-bild` | UI | Ordnung im Bild, Blickführung, Abstände, Farbe, Einheitlichkeit über alle Ansichten |
| `ui-handwerk` | UI | Zeichen, Knöpfe und ihre Zustände, Bewegung, Tiefe, dunkle Darstellung, Figuren und 3D |
| `ux-geschichten` | UX | geht ganze Abläufe wirklich durch, zählt Tipps, misst Zeit, sucht Sackgassen |
| `ux-verstehen` | UX | Worte, Vertrauen, Rückmeldung, Fehler und Rückweg, wer entscheidet was |

## Noten
Je Ansicht und Punkt eine Note von 1 bis 5. **5** so gut wie die besten Apps, die die Leute kennen · **4** fertig, nur Feinheiten · **3** brauchbar, fällt aber auf · **2** stört · **1** hält auf. Jede Note unter 4 braucht einen Beleg (Bild und Stelle oder Messwert) und eine Lösung, die man ohne Rückfrage bauen kann.

**UI-Punkte:** Blickführung · Ordnung und Abstand · Einheitlichkeit · Zeichen und Bilder · Zustände und Bewegung · Eigener Charakter (erkennt man KIRA, ohne das Logo zu lesen?)
**UX-Punkte:** Sofort klar · Weg zum Ziel · Rückmeldung · Sicherheit und Rückweg · Daumen · Freude, die etwas bringt

## Bestehen
Eine Ansicht ist **bestanden**, wenn kein Punkt unter 4 liegt, keine Geschichte abbricht und kein Fund mit „hoch“ offen ist. Nach einer Überarbeitung prüft jemand Neues, der die alten Noten nicht kennt. Eine Ansicht, die zweimal durchfällt, wird vereinfacht oder gestrichen.

## Die acht Geschichten
Immer aus Sicht einer Chefin oder eines Chefs mit wenig Erfahrung, am Handy (390 × 844), danach die wichtigsten am Computer. Ziel in Klammern: höchstens so viele Tipps.
1. **Erste Minute.** Noch nie gesehen. Verstehen, was das ist, eine Ansicht wählen, sehen, wie ein KI-Kollege arbeitet. (3)
2. **Etwas abgeben.** „Bereite die Antwort an Donautal mit unseren Preisen vor.“ Zusehen, die Rückfrage beantworten, das Ergebnis ansehen. (4)
3. **Nein sagen.** Eine Entscheidung wartet, sie passt nicht. „So nicht“ sagen, verstehen, was jetzt passiert, es sich anders überlegen. (3)
4. **Was war los?** Zurück aus einem Termin. Was ist passiert, was wartet, eine Sache im Rückblick ansehen, zurück zu live. (4)
5. **Selbst ans Steuer.** Beim Zuschauen übernehmen, im laufenden Macro etwas anklicken, wieder abgeben. (3)
6. **Morgen wieder.** Seite neu laden. Stand, Ansicht und Schriftgröße sind noch da. Ansicht wechseln, ohne etwas zu verlieren. (2)
7. **Nachschlagen.** „Was haben wir mit Donautal vereinbart?“ Antwort und Beleg finden. (3)
8. **Es geht schief.** Mikrofon verweigert, Satz nicht verstanden, falscher Knopf, doppelt getippt, Netz weg. Immer ein freundlicher Satz und genau ein nächster Schritt.
