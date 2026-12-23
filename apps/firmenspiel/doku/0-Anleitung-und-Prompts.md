# NotebookLM: Anleitung und Prompts

## Welche Dateien für welche Länge
| Länge | Folgen | Quelldateien |
|---|---|---|
| 10 Minuten | 1 | Teil 1 |
| 20 Minuten | 2 | Teil 1, 2 |
| 30 Minuten | 3 | Teil 1, 2, 3 |
| 40 Minuten | 4 | Teil 1, 2, 3, 4 |

Die Minuten sind Richtwerte. NotebookLM hält keine Länge genau ein. Sicherster Weg: **je Teil ein eigenes Notizbuch** mit nur dieser einen Datei, je eine Audio-Zusammenfassung, dann nacheinander hören.

## Schritte
1. notebooklm.google.com öffnen, neues Notizbuch.
2. Die Teil-Datei als Quelle hochladen (Markdown wird unterstützt).
3. Rechts bei „Studio“ die Audio-Zusammenfassung anpassen: Format „Deep Dive“ (ausführliches Gespräch), Sprache Deutsch.
4. Den passenden Prompt unten einfügen und erzeugen.

Beim Hochladen geht der Inhalt an Google. Die Dateien enthalten keine Kunden, keine echten Personen und nichts aus Besprechungen.

## Prompt Teil 1 (auch allein als 10-Minuten-Folge)
```
Sprecht Deutsch, locker und klar, für Geschäftsführende ohne Technikwissen. Etwa 10 Minuten, nur aus der Quelle. Beginnt mit einer kurzen Alltagsszene, dann: Was ist das Firmenspiel, warum ein Theme für Macro und SyncLogin, die fünf wichtigsten Punkte, wo es steht. Sagt deutlich, dass heute nur Beispieldaten laufen und noch nichts Echtes angeschlossen ist. Erfindet keine Zahlen, Kunden oder Funktionen. Kein Werbeton. Am Ende drei Dinge zum Merken. Aussprache: KIRA wie „Kira“, Macro wie „Makro“, SyncLogin wie „Sink-Login“.
```
Wenn weitere Folgen kommen, ergänze: `Das ist Folge 1 einer Reihe. Verabschiedet euch mit einem Ausblick auf die Welten.`

## Prompt Teil 2
```
Folge 2 einer Reihe, Deutsch, etwa 10 Minuten, nur aus der Quelle. Keine neue Begrüßung der Grundidee, steigt direkt ein. Macht eine Reise durch die Welten, Gruppe für Gruppe, mit Bildern im Kopf statt Aufzählung. Streitet am Ende darüber, welche Welt zu wem passt und ob es so viele braucht. Aussprache: KIRA „Kira“, Macro „Makro“.
```

## Prompt Teil 3
```
Folge 3 einer Reihe, Deutsch, etwa 10 Minuten, nur aus der Quelle. Steigt direkt ein. Thema: Wie bedienen das Menschen jedes Alters? Erzählt die Geschichte mit „Gut gemacht“ als Ja spannend und genau. Diskutiert ehrlich die Grenze zwischen Hilfe und Überwachung. Aussprache: KIRA „Kira“, Macro „Makro“.
```

## Prompt Teil 4
```
Letzte Folge einer Reihe, Deutsch, etwa 10 Minuten, nur aus der Quelle. Steigt direkt ein. Erklärt die Technik mit Vergleichen aus dem Alltag, dann wie viele KI-Helfer bauen und prüfen. Nennt klar, was nicht geprüft ist. Schließt mit den nächsten drei Schritten und einer offenen Frage an die Hörer. Aussprache: KIRA „Kira“, Macro „Makro“, SyncLogin „Sink-Login“.
```

## Alles in einem Durchgang (Alternative, Länge weniger verlässlich)
Alle Teile der gewünschten Länge in ein Notizbuch laden und:
```
Deutsch, ein zusammenhängendes, ausführliches Gespräch von etwa [20/30/40] Minuten für Geschäftsführende ohne Technikwissen. Behandelt alle Quellen in der Reihenfolge Teil 1, 2, 3, 4, ohne Wiederholungen. Nehmt euch für jeden Teil gleich viel Zeit. Nur Inhalte aus den Quellen, keine erfundenen Zahlen. Sagt klar, was Beispiel ist und was noch nicht geht. Aussprache: KIRA „Kira“, Macro „Makro“, SyncLogin „Sink-Login“.
```
