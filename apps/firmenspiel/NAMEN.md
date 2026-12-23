# Namen: ein Wort für eine Sache

Prüffrage für jeden Namen: Versteht eine 62-jährige Geschäftsführerin ihn beim ersten Lesen, ohne dass jemand daneben steht? Und heißt die Sache überall gleich, im Knopf, im Blatt, in der Stimme von KIRA?

Die Antworten hier sind eine Einschätzung. Sie sind noch mit keiner echten Person erprobt.

**KIRA in einem Satz:** KIRA ist die KI in deiner Firma. Du sagst ihr, was du brauchst, und siehst zu, wie es passiert.

## 1. Die Wörter

Höchstens zehn Wörter Erklärung. Steht ein Wort zum ersten Mal da, darf die Erklärung daneben stehen. Danach nur noch das Wort.

| Name | Erklärung | Ersetzt | Wo es steht | Verständlich? |
|---|---|---|---|---|
| **KIRA** | Die KI in deiner Firma. Du redest mit ihr. | KI-Server als Anrede, Assistentin, Bot | die gelbe Taste, jede Ansicht, Start | Ja, wenn sie sich einmal vorstellt |
| **KI-Server** | Der Rechner bei euch, auf dem KIRA läuft. | KIRA als Name für das Gerät | nur, wenn jemand nach Daten oder Technik fragt | Nur mit Erklärung |
| **Macro** | Das Programm, in dem deine Firma arbeitet. | Plattform, Client, Second Brain | Leiste, große Bildschirme | Ja, nach der Erklärung |
| **Bereich** | Ein Teil von Macro, zum Beispiel E-Mail. | Abteilung, wenn Macro gemeint ist | Leiste, „Alle Bereiche“ | Ja |
| **Abteilung** | Leute in deiner Firma mit gemeinsamer Arbeit. | Bereich, wenn Menschen gemeint sind | „So ist meine Firma aufgebaut“, Lernweg, Budget | Ja |
| **KI-Kollege** | Erledigt Aufträge in Macro und fragt dich vorher. | Agent, Digitales Personal, KI-Personal, digitaler Mitarbeiter | überall | Ja |
| **Auftrag** | Das gibst du einem KI-Kollegen zu tun. | Aufgabe, Job, Lauf, Prompt | jede Ansicht mit KI-Kollegen | Ja |
| **Kundenauftrag** | Das hat ein Kunde bei euch bestellt. | Auftrag ohne Zusatz, Digitaler Auftrag | Geschichte der fünf Tage | Ja |
| **Entscheidung** | Ein KI-Kollege fragt. Du sagst Ja oder Nein. | Freigabe, Rückfrage, Genehmigung | Morgenrunde, Fragen der KI-Kollegen | Ja |
| **Zusehen lassen** | Jemand darf kurz deinen Bildschirm sehen. | Freigabe des Bildschirms | „Deinen Bildschirm zeigen“ | Ja |
| **Budget für heute** | So viele Aufträge schafft die KI heute noch. | KI-Guthaben, KI-Budget, Guthaben, Quota | Karte beim KI-Kollegen, Blatt „Budget für heute“ | Nur mit der Zahl: „noch 6 Aufträge“ |
| **Rückblick** | Den Tag zurückspulen und noch einmal ansehen. | Zeitkapsel | Leiste unter jedem Bildschirm | Ja |
| **Handgriff** | Eine Sache, die man in Macro tun kann. | Funktion, Klickweg | Lernweg, Suche, Dein Stand | Ja |
| **Welt** | Ein anderer Blick auf dieselbe Firma. | Ansicht, Modus, Stil, Oberfläche | Knopf „Welten“, Auswahl der Welten | Ja |
| **Etappe** | Ein Abschnitt im Levelspiel. | Welt, wenn das Levelspiel gemeint ist | Levelkarte | Ja |
| **Morgenrunde** | Deine Entscheidungen am Morgen, in fünf Minuten. | Runde bei KIRA, Briefing | Dein Tag, Büro | Ja, aber es gibt sie zweimal, siehe 3 |

### Drei Regeln dazu

1. **Abteilung sind Menschen, Bereich ist Macro.** „Buchhaltung“ ist eine Abteilung. „Finanzen“ ist ein Bereich. Eine Abteilung benutzt mehrere Bereiche, und ein Bereich gehört mehreren Abteilungen. Die Abteilungen kommen immer aus `V.abteilungen.alle()`, dann stimmen auch die eigenen Namen der Firma.
2. **KI-Kollegen beim ersten Mal immer mit Aufgabe.** Nicht „Luma“, sondern „Luma, E-Mail“. Die Aufgabe steht in `V.kollegen` unter `macht`: Nova, Überblick. Luma, E-Mail. Echo, Gespräche. Kiwi, Termine und Aufgaben. Byte, Dokumente und Wissen. Beim ersten Mal heißt: je Ansicht und je Blatt.
3. **Ein Knopf sagt, was passiert.** Auf Ja und Nein steht die Handlung: „Abschicken“ und „Noch nicht“, „Freischalten“ und „Sperren“. Bei der Morgenrunde kommen beide aus `data/runde.js` (`ja`, `nein`) über `V.runde.wort(e, was)`, bei KI-Kollegen aus `V.arbeit.jaNein(text)`. „Passt“ und „So nicht“ stehen nur da, wo eine Firma keine eigenen Wörter mitbringt. Was wirklich hinausgeht, steht vorher im Wortlaut da. Selbst weitermachen heißt überall „Selbst machen“, anhalten heißt „Anhalten“, danach steht dort „Weiter“.

## 2. Die Welten

**Erledigt am 23. Dezember 2026:** Alles auf einen Blick, Alle Bildschirme, Näher heran, Kurz anhören, Karte für Karte, Firma von oben und Wer entscheidet was. Die alten Namen findet weiter die Suche in den Welten, und KIRA versteht sie auch.

Die Kennung im Programm bleibt. Es ändert sich nur `name`. KIRA hört auf die alten Namen weiter, denn sie stehen in `data/rede.js`.

| Wo | Heißt jetzt | Verständlich? | Vorschlag | Warum |
|---|---|---|---|---|
| `js/sicht/zuschauen.js:40` | „Zuschauen“ | Ja | bleibt | |
| `js/sicht/satz.js:133` | „Ein Satz genügt“ | Ja | bleibt | |
| `js/sicht/tag.js:260` | „Dein Tag“ | Ja | bleibt | |
| `js/sicht/buero.js:126` | „Das Büro“ | Ja | bleibt | |
| `js/sicht/lernen.js:313` | „Lernweg“ | Ja | bleibt | |
| `js/sicht/anruf.js:124` | „Im Gespräch“ | Halb | KI-Team anrufen | Sagt nicht, mit wem. „Anrufen“ kennt jeder |
| `js/sicht/wissen.js:335` | „Firmengedächtnis“ | Halb | Frag deine Firma | Der Bereich heißt schon Wissen. Der neue Name sagt, was man tut |
| `js/sicht/fern.js:93` | „Fernbedienung“ | Halb | Computer am Handy | Klingt nach Fernseher |
| `js/sicht/einrichten.js:225` | „Einziehen“ | Nein | Macro einrichten | Ohne das Bild mit den Kartons versteht es niemand |
| `js/sicht/rundflug.js:282` | „Rundflug“ | Nein | Ein Auftrag von A bis Z | Man lernt den Weg eines Auftrags, nicht das Fliegen |
| `js/sicht/bruecke.js:199` | „Kommandobrücke“ | Nein | Alles auf einen Blick (erledigt) | Kommt vom Schiff. Hier liegt Macro in der Mitte und das Team darum |
| `js/sicht.js:64` | „Luftfirma“ | Nein | Firma von oben (erledigt) | Ein erfundenes Wort. „Luftschloss“ klingt mit |

**Seither dazugekommen.** Nachrichten, Schreibtisch, Morgenblatt, Unterschriftenmappe, Landkarte, Comicbüro, Klötzchenstadt, Miniaturwelt, Brettspiel, Modellbahn und „Antwort mit Beleg“ versteht man beim ersten Lesen. Schwierig sind:

| Wo | Heißt jetzt | Verständlich? | Vorschlag | Warum |
|---|---|---|---|---|
| `js/sicht/fensterraum.js:241` | „Fensterraum“ | Nein | Alle Bildschirme (erledigt) | Klingt nach Schaufenster. Man sieht, wer an welchem Bildschirm woran arbeitet |
| `js/sicht/briefing-a.js:353` | „Vor der Abfahrt“ | Nein | Kurz anhören (erledigt) | Welche Abfahrt? Man hört zu und sagt ein Wort |
| `js/sicht/briefing-c.js:344` | „Schlüsselbrett“ | Halb | Wer entscheidet was (erledigt) | Sonst sucht man dort Schlüssel |
| `js/sicht/eintauchen.js:178` | „Eintauchen“ | Nein | Näher heran (erledigt) | Sagt nicht, wo hinein |
| `js/sicht/leinwand.js:251` | „Große Fläche“ | Halb | Alles auf einem Tisch | Eine Fläche ist noch kein Ort |
| `js/sicht/zeittunnel.js:262` | „Zeittunnel“ | Halb | Was heute war | Man sieht den Tag, keine Zeitreise |
| `js/sicht/stories.js:237` | „Kurz gezeigt“ | Halb | Karte für Karte (erledigt) | Was wird gezeigt, und von wem? |
| `js/sicht/level.js:182` | „Level“ | Halb | Üben mit Aufgaben | Kennt, wer Spiele spielt. Die anderen nicht |
| `js/sicht/abteilungen.js:212` | „Abteilungen“ | Ja | Unsere Abteilungen | Nur, damit es wärmer klingt |

### Die fünf schwächsten Namen

Laut vorgelesen, ohne Bild und ohne Erklärung. Bei diesen fünf wusste niemand, was kommt. Alle fünf sind geändert:

1. **Luftfirma.** Neu: Firma von oben.
2. **Fensterraum.** Neu: Alle Bildschirme.
3. **Kommandobrücke.** Neu: Alles auf einen Blick.
4. **Eintauchen.** Neu: Näher heran.
5. **Vor der Abfahrt.** Neu: Kurz anhören.

Bei den Abteilungen waren es diese, sie sind schon geändert: „Computer und Zugänge“ heißt „Computer und Passwörter“. „Planung und Technik“ heißt „Planung und Zeichnung“, denn bei Technik denken viele an den Computer. „Verkauf im Büro“ und „Verkauf beim Kunden“ heißen im Handel „Bestellungen“ und „Außendienst“. „Umsetzung“ heißt je nach Betrieb Entwicklung, Gestaltung oder Beratung, sobald jemand sagt, was er macht. „Eigene Buchhaltung“ in der Kanzlei heißt „Eigene Rechnungen“, denn Buchhaltung ist dort die Arbeit für die Mandanten.

## 3. Knöpfe und Texte, die verwirren

Zeilen vom 23. Dezember 2026. Sie wandern, darum steht der Text dabei. `node tools/pruefen/abteilungen.js namen` zeigt, wo er jetzt steht und was schon geändert ist. Mit `schreib` dahinter trägt es die neuen Zeilen ein.

### Zuerst: Abteilung oder Bereich

| Wo | Steht da | Besser |
|---|---|---|
| `js/auftrag.js:12` | „Jede Abteilung ist ein Bereich von Macro.“ | Links siehst du die Bereiche von Macro. In jedem arbeitet jemand für dich. |
| `js/talk.js:27` | „Jede Abteilung ist ein Bereich von Macro.“ | derselbe neue Satz |
| `firmen/_vorlage.js:6` | „Jede Abteilung ist ein Bereich von Macro.“ | derselbe neue Satz |
| `js/ui.js:116` | „und du stehst in der Abteilung“ | und du bist dort |
| `js/ui.js:100` | „Nach Abteilung“ | Nach Bereich |
| `js/ui.js:78` | „In welcher Abteilung?“ | In welchem Bereich von Macro? |
| `js/ui.js:86` | „Abteilung wechseln“ | Bereich wechseln |
| `js/state.js:89` | „Probier in jeder Abteilung etwas aus“ | Probier in jedem Bereich etwas aus |
| `js/talk.js:98` | „Funktionen in 13 Abteilungen“ | Handgriffe in 13 Bereichen |
| `index.tpl.html:24` | „Schwebende Firma mit 13 Abteilungen rund um den KI-Server“ | Deine Firma von oben, mit den 13 Bereichen von Macro |

In `data/firma.js` tragen die Bereiche Namen von Abteilungen: E-Mail heißt „Kundenservice“, Finanzen heißt „Buchhaltung“, Kunden heißt „Vertrieb“. Das ist die Wurzel. Vorschlag: Sichtbar ist nur noch `app`. Welche Abteilung den Bereich benutzt, kommt aus `V.abteilungen`.

| Wo | Steht da | Besser |
|---|---|---|
| `data/firma.js:22` | „Agenten“ | KI-Kollegen |
| `data/firma.js:22` | „Digitales Personal“ | KI-Kollegen |
| `data/firma.js:18` | „Drive“ | Dateien |
| `data/firma.js:83` | „KI-Kollegin, digitales Personal“ | KI-Kollegin, Überblick |
| `data/firma.js:80` | „Besprechungen und UX“ | Besprechungen |

„Agenten“ und „Drive“ heißen im echten Macro wohl so. Dann bleibt das Wort im Bildschirm stehen, und unsere Leiste sagt es auf Deutsch.

### Wer ist KIRA?

| Wo | Steht da | Besser |
|---|---|---|
| `index.tpl.html:5` | „Chefsache Macro“ | KIRA: Deine Firma als Spiel |
| `index.tpl.html:73` | „Frag KIRA, deinen KI-Server“ | Sag KIRA, was du brauchst |
| `js/leiste.js:26` | „Dein KI-Server“ | Hilft dir weiter |
| `js/main.js:106` | „Dein KI-Server“ | Hilft dir weiter |
| `js/talk.js:25` | „Hallo, ich bin KIRA, der KI-Server in deinem Haus.“ | Hallo, ich bin KIRA. Sag mir, was du brauchst. |
| `js/talk.js:54` | „Zum KI-Server“ | Zu KIRA |
| `js/state.js:91` | „Bring alle Lichter am KI-Server zum Leuchten“ | Probier jeden Handgriff einmal aus |

### Freigabe, Entscheidung, Zusehen

„Freigeben“ heißt im Spiel zweierlei: einem KI-Kollegen Ja sagen und den Bildschirm zeigen. Im Blatt zum Bildschirm ist das schon gut gelöst („Deinen Bildschirm zeigen“, „Wer darf bei wem zusehen?“). Bei den Fragen steht auf dem Knopf, was dann passiert (Regel 3). Eine Stelle fehlt noch.

| Wo | Steht da | Besser |
|---|---|---|
| `js/ui.js`, `desk()` | „Freigeben“ | die Handlung, etwa „Machen lassen“ |
| `js/ui.js`, `desk()` | „Ablehnen“ | „Nicht machen“ |
| `js/arbeit.js:90` | „wartet auf Freigabe“ | wartet auf dich |

### Selbst machen

„Übernehmen“ kann auch heißen: Ich nehme den Vorschlag an. Bei einer offenen Frage steht es gleich neben Ja und Nein. Das ist gefährlich. In sechs Ansichten und beim Bildschirm heißt es inzwischen „Selbst machen“. Eine Stelle fehlt noch.

| Wo | Steht da | Besser |
|---|---|---|
| `js/flaeche.js:616` | „Selbst weitermachen“ | Selbst machen |

Wer einen Knopf umbenennt, schaut auch in `js/rede.js` nach (`knopfFuer`), sonst findet KIRA ihn nicht mehr. Im Rückblick bleibt „Selbst probieren“, denn dort ist es eine Kopie.

### Budget und Rückblick

| Wo | Steht da | Besser |
|---|---|---|
| `js/ui.js:70` | „KI-Guthaben:“ | Budget für heute: noch 6 Aufträge |
| `js/ui.js:85` | „Das KI-Guthaben ist leer.“ | Mein Budget für heute ist leer. |
| `js/ui.js:98` | „Das KI-Guthaben ist wieder voll.“ | Das Budget für heute ist wieder voll. |

Die Leiste unter den Bildschirmen heißt schon „Rückblick“. In `js/flaeche.js` steht noch einmal „Zeitkapsel“ im Hinweis.

Es gibt heute zwei Zähler, die nichts voneinander wissen: Prozent im alten Teil (`js/ui.js`), Aufträge im neuen (`js/budget.js`). Neue Wörter allein helfen da nicht. Einer muss weg.

### Auftrag, Handgriff, Morgenrunde

| Wo | Steht da | Besser |
|---|---|---|
| `js/ui.js:115` | „Auftrag überspringen“ | Kundenauftrag überspringen |
| `js/talk.js:27` | „Gerade kommt ein Auftrag herein.“ | Gerade bestellt ein Kunde etwas. |
| `js/auftrag.js:12` | „Gerade kommt ein Auftrag herein.“ | Gerade bestellt ein Kunde etwas. |
| `data/firma.js:54` | „Digitaler Auftrag“ | Erster KI-Kollege |
| `js/ui.js:57` | „Funktionen durchsuchen“ | Handgriffe suchen |
| `js/ui.js:99` | „Funktionen ausprobiert“ | Handgriffe ausprobiert |
| `js/state.js:90` | „Merk dir drei Funktionen für deine eigene Firma vor“ | Merk dir drei Handgriffe für deine eigene Firma vor |
| `js/app.js:90` | „Klickwege in Bildern“ | Handgriffe in Bildern |
| `js/state.js:87` | „Ruf alle Abteilungen zur Morgenrunde bei KIRA“ | Hör dir von allen an, was heute ansteht |

In `js/talk.js` ist die Morgenrunde ein Gespräch, bei dem alle berichten. In „Dein Tag“ sind es Karten zum Entscheiden. Vorschlag: Das Wort gehört den Karten. Das Gespräch heißt „Alle berichten“.

### Fachwörter

| Wo | Steht da | Besser |
|---|---|---|
| `js/talk.js:99` | „Mails, Chat, Calls, Aufgaben“ | Mails, Chat, Anrufe, Aufgaben |
| `js/echt.js:46` | „In deinem Claude ist kein Macro-Connector verbunden.“ | Dein Macro ist noch nicht verbunden. |

## 4. Wo die Aufgabe der KI-Kollegen fehlt

In diesen Dateien kommt `macht` nicht vor. Sehr wahrscheinlich steht dort nur der Name. Bitte beim ersten Zeigen „Name, Aufgabe“ schreiben:

`js/sicht/buero.js`, `js/sicht/tag.js`, `js/flaeche.js`

## 5. Abteilungen

Namen, Kurznamen und die üblichen Wörter je Branche stehen in `data/abteilungen.js`. Dort ist auch notiert, was eine kleine Firma zusammenlegt. Wer es anders nennt, ändert es im Blatt „So ist meine Firma aufgebaut“ oder sagt es: „Bei uns heißt die Werkstatt Halle.“ Der eigene Name gilt dann überall, wo das Spiel `V.abteilungen` fragt.

Es gibt 16 Branchen, von der Baufirma bis zur Gemeinde. Wer sich nicht findet, tippt auf „Etwas anderes“. Sagt jemand genauer, was er macht, passt der Name gleich: Aus „Wir sind eine Bäckerei“ wird die Abteilung „Backstube“, aus „Onlinehandel“ der „Onlineshop“.

Jede Abteilung hört auch auf die Wörter, die man dort sagt: Housekeeping und Etage, Dispo, Retouren, Bürgerbüro, Touren. Meint ein Wort zwei Abteilungen, gilt: zuerst der eigene Name der Firma, dann das Schild, dann die Branche, dann der allgemeine Sprachgebrauch. „Service“ ist im Restaurant die Bedienung und im Autohaus die Annahme. Alle Wörter einer Abteilung stehen in `V.abteilungen.von(id).auch`, jedes nur bei einer. Daraus lernt auch KIRA (`js/rede.js`).

## 6. Das entscheidet der Auftraggeber

1. **Name des Spiels.** Oben im Browser steht „Chefsache Macro“, auf dem Startbild steht KIRA. Ein Name sollte vorn stehen.
2. **Wer KIRA ist.** Stimme und Helferin oder das Gerät im Büro? Beides zugleich verwirrt. Vorschlag oben: die Stimme zuerst, das Gerät nur auf Nachfrage.
3. **Zeitkapsel oder Rückblick.** „Zeitkapsel“ ist das schönere Bild, „Rückblick“ versteht man sofort. In den Leisten steht schon „Rückblick“, in den Papieren noch „Zeitkapsel“.
