# Was die Leute schon kennen, und was daraus folgt

Stand 23.12.2026. Nur öffentliche Quellen. Kein Mensch hat unser Spiel für diese Datei ausprobiert.
**Belegt** heißt: Es steht so in der Quelle hinter dem Link. **Vermutet** heißt: unser Schluss daraus, noch nicht geprüft.

## Das Wichtigste in fünf Sätzen
1. Alle Generationen kennen drei Dinge: einen Bildschirm, dem man zuschaut, Nachrichten auf dem Handy und das Reden. Damit fangen wir an.
2. Ältere probieren viel seltener einfach drauflos. Sie wollen es einmal vorgemacht bekommen, Schritt für Schritt, und es dann selbst üben.
3. Das größte Problem sind nicht die Leute, sondern Menüs, fremde Wörter und zu kleine Schrift.
4. Betrieben fehlt Zeit, selten der gute Wille. Also richten wir alles vor, und die Person sagt einmal Ja.
5. Eine Stimme allein reicht nicht. Man muss sehen, was man sagen kann und ob man gehört wurde.

## Welche Generation kennt was

| Generation | Das kennt sie (belegt) | Das kennt sie wohl auch (vermutet) | Diese Ansichten passen zuerst | Am Anfang eher nicht |
|---|---|---|---|---|
| **Über 60** | Von denen, die fernsehen, tun es 94 bis 98 % täglich. Radio: 78 bis 87 %. Nachrichten am Handy: 79 % derer, die online sind, jede Woche, davon 94 % mit WhatsApp. Für Neues aus der Region zuerst die Tageszeitung, 54 % ([SIM-Studie 2024][sim]). Skat, Puzzle, Kreuzworträtsel, Sudoku ([Spieleverband 2018][skat]) | Telefon mit Hörer, Pinnwand, Aktenordner, Museum mit Audioführung | `zuschauen` (Fernseher), `morgenblatt` (Zeitung), `nachrichten`, `anruf` | `stories`, frei drehbares 3D, alles nur mit Wischen |
| **45 bis 60** | 54 % der 50- bis 64-Jährigen spielen, davon 86 % am Handy ([Bitkom 2022][spiel]). 58 % der 50- bis 64-Jährigen im Netz sprechen mit Geräten ([Bitkom 2023][stimme]). Facebook ist in der Generation 1965 bis 1980 stark, 66 % derer in sozialen Medien ([YouGov 2025][yougov]) | Windows mit Ordnern und Papierkorb. Solitär lag ab 1990 bei und sollte die Scheu vor der Maus nehmen ([Hintergrund][solitaer]) | `schreibtisch` am Computer, `nachrichten` am Handy, `abteilungen`, `tafel` | Ansichten ohne sichtbare Knöpfe |
| **30 bis 45** | 71 % der 30- bis 49-Jährigen spielen ([Bitkom 2022][spiel]). 74 % sind jede Woche in sozialen Medien, 35 % hören Podcasts ([ARD/ZDF 2026][ardzdf]). 62 % derer im Netz sprechen mit Geräten ([Bitkom 2023][stimme]) | Aufbauspiele, Sprachlern-Apps, Videoanrufe aus dem Büro | `haus`, die 3D-Stile, `lernen`, `satz` | lange Einführungen |
| **Unter 30** | 88 % der 16- bis 29-Jährigen spielen ([Bitkom 2022][spiel]). Instagram 82 %, TikTok 48 % derer in sozialen Medien ([YouGov 2025][yougov]). 92 % der 14- bis 29-Jährigen nutzen KI zumindest ab und zu ([ARD/ZDF 2026][ardzdf]). 74 % der 16- bis 29-Jährigen im Netz sprechen mit Geräten ([Bitkom 2023][stimme]) | Sprachnachrichten, geteilte Bildschirme, Kurzvideos mit Untertiteln | `stories`, `satz`, `fern`, die 3D-Stile | `morgenblatt` als erste Ansicht |

**Vorsicht mit Schubladen.** Alter sagt weniger, als man denkt. Bei Leuten ab 65 liegt die selbst vergebene Schulnote für Digitales zwischen 2,6 (65 bis 69) und 3,7 (ab 80) ([Bitkom 2026][senioren]). Die Zahlen gelten für Deutschland. Für Österreich und die Schweiz haben wir nicht getrennt gesucht. Die Altersgruppen der Studien decken sich nicht genau mit unseren.

---

# Fünfzehn Entscheidungen

Reihenfolge nach Wirkung. Hinter jedem Titel steht, wie gut der Beleg ist.
Umrechnung: 1 CSS-Pixel ist am Handy rund 0,16 mm. 48 px sind knapp 8 mm, 72 px gut 11 mm, 88 px rund 14 mm.

## Der Anfang

### 1. Fragen, womit man sich auskennt. Nie nach dem Alter fragen (Beleg: mittel)
- **So machen:** Vier Karten am Start, jede mit einem Alltagsbild und einem Wort dazu. Am Handy: `zuschauen`, `nachrichten`, `morgenblatt`, `haus`. Am Computer: `zuschauen`, `schreibtisch`, `morgenblatt`, `haus`. Vorgewählt ist immer `zuschauen`. Der Rest hinter „Alle zeigen“.
- **Warum diese vier:** Wer ungern stöbert, muss sein Bild sofort sehen. Wer gern stöbert, findet den Rest von selbst.
- **Wo:** `js/sicht.js`, Funktion `karten`, Liste `erste`.
- **Prüfen:** Fünf Sekunden Startbild zeigen. Jeder nennt eine Karte, die er kennt.
- **Belegt:** 86 % der 20- bis 49-Jährigen lernen Geräte gern durch Ausprobieren, aber nur 33 % ab 65 ([Leung 2012][leung], 131 Befragte). Eine neuere deutsche Zahl liegt etwas höher: 42 % ab 65 probieren Neues selbst aus ([Bitkom 2026][senioren]). Die Gewohnheiten stehen in der Tabelle oben.
- **Vermutet:** Dass ein bekanntes Bild den Einstieg wirklich verkürzt.

### 2. Sagen, dass nichts kaputtgehen kann, und es auch so bauen (Beleg: gut)
- **So machen:** Ein Satz bleibt in jeder Ansicht sichtbar: „Übungsfirma. Du kannst nichts kaputt machen.“ Nach jeder Handlung steht zehn Sekunden lang ein Knopf „Rückgängig“ im Daumenbereich, und der Satz „Mach das zurück“ geht immer. Klappt etwas nicht, nimmt KIRA es auf sich: „Das habe ich nicht verstanden.“ Nie „Falsch“, „Fehler“ oder „Ungültig“.
- **Wo:** `js/ui.js` (Meldung mit Rückgängig), `js/rede.js` (Satz), alle Texte in `data/`.
- **Prüfen:** Nach „falsch“, „Fehler“ und „ungültig“ in sichtbaren Texten suchen. Treffer umschreiben.
- **Belegt:** Ältere nannten Angst, das Gerät zu beschädigen oder Kosten auszulösen. Die Autoren raten zu einem Ort, an dem man ohne Folgen üben kann ([Leung 2012][leung], sechs Leute begleitet). Leute geben sich selbst die Schuld, wenn Bedienung scheitert, und Ältere machen mehr Fehler ([Nielsen Norman Group][nng], 123 Teilnehmende ab 65). 50 % ab 65 sagen „KI macht mir Angst“, 61 % finden die Bedienung zu kompliziert ([Bitkom 2026][senioren]).
- **Vermutet:** Die zehn Sekunden.

## Sprechen mit KIRA

### 3. Immer drei Sätze zeigen, die man jetzt sagen kann (Beleg: gut)
- **So machen:** Neben der KIRA-Taste stehen drei Beispiele in Anführungszeichen, passend zu dem, was man gerade sieht. Antippen wirkt wie Sagen. Nach jeder Antwort wechseln sie zum nächsten sinnvollen Schritt. Es gibt keine Befehlsliste und kein Losungswort.
- **Wo:** `js/rede.js` nimmt `beispiel` aus `V.rede.kann`. Jede Ansicht meldet mindestens drei.
- **Prüfen:** In jeder Ansicht drei Beispiele sichtbar, ohne zu scrollen. Jedes davon muss wirklich klappen.
- **Belegt:** In einem Versuch mit sieben wenig erfahrenen Älteren über drei Wochen konnten sich fünf die nötigen Wörter schlecht merken. Drei fanden Funktionen nicht. Die Autoren schlagen sichtbare Möglichkeiten vor ([Pradhan 2019][pradhan]).
- **Vermutet:** Dass drei die richtige Zahl ist.

### 4. Ausreden lassen (Beleg: gut für das Problem, offen für die Zahl)
- **So machen:** KIRA beginnt mit **2,5 Sekunden** Stille bis zum Absenden. Redet jemand dreimal hintereinander ohne Nachsatz, sinkt der Wert auf 1,5 Sekunden. Füllwörter und „Moment“ setzen die Uhr zurück. Lange Sätze mit zwei Wünschen werden nacheinander erledigt, und KIRA sagt das auch so.
- **Abweichung:** `SPRECHEN.md` beginnt mit 1,5 Sekunden. Zu früh abschneiden ist für diese Leute schlimmer als eine Sekunde warten.
- **Wo:** `js/rede.js`.
- **Prüfen:** Satz mit zwei Sekunden Pause in der Mitte. Er muss ganz ankommen.
- **Belegt:** Vier von sieben wurden vom Gerät mitten im Satz abgeschnitten. Eine Person geriet dadurch unter Druck, schneller zu reden. Alle versuchten verschachtelte Sätze ([Pradhan 2019][pradhan]). Dasselbe zeigte sich bei 18 Leuten zwischen 74 und 91 ([Kim 2021][kim]).

### 5. Zeigen, dass man gehört wurde, und ehrlich sagen, woran es lag (Beleg: gut)
- **So machen:** Die Mitschrift läuft ab dem ersten Wort groß mit. Danach wiederholt KIRA den Wunsch in einem halben Satz und legt los. Klappt es nicht, gibt es genau drei verschiedene Antworten, jede mit einem Ausweg:
  1. Nichts gehört: „Ich habe dich nicht gehört. Magst du es tippen?“
  2. Gehört, aber unklar: „Ich habe ‚…‘ gehört. Meinst du dies oder das?“ Dazu zwei Knöpfe.
  3. Verstanden, geht aber nicht: „Das kann ich hier nicht. Das hier kann ich:“ Dazu zwei Knöpfe.
- **Wo:** `js/rede.js`, Zustände aus `V.rede.auf`.
- **Prüfen:** Alle drei Fälle über `V.rede.sag` und ein stummes Mikrofon auslösen.
- **Belegt:** Reagierte das Gerät nicht, warteten die Leute mehrere Sekunden und merkten es nicht ([Kim 2021][kim]). Eine allgemeine Antwort wie „Das verstehe ich nicht“ half nicht weiter. Die Autoren verlangen, die Ursache zu nennen ([Pradhan 2019][pradhan]).

### 6. Reden, Tippen und Antippen sind gleich viel wert (Beleg: gut)
- **So machen:** Unter der KIRA-Taste steht „Reden oder schreiben“. Alles, was man sagen kann, geht auch mit Tippen und umgekehrt. KIRA spricht nie etwas, das nicht auch zu lesen ist. Der Ton lässt sich mit einem Tipp ausschalten.
- **Wo:** `V.rede.knopf`, `V.rede.sag`.
- **Prüfen:** Jede Aufgabe aus `QUALITAET.md`, Punkt 3, einmal nur mit Stimme, einmal nur mit Tippen, einmal ohne Ton.
- **Belegt:** Ältere, die sonst kaum Technik nutzen, fanden Reden meist leichter als andere Geräte ([Pradhan 2019][pradhan]). Trotzdem sprechen nur 30 % der Älteren im Netz mit Geräten, bei den Jüngsten 74 % ([Bitkom 2023][stimme]). Unter allen, die Sprache nutzen, schreiben oder hören nur 25 % damit Nachrichten ([Bitkom 2024][stimme24]).
- **Vermutet:** Im Büro reden viele ungern laut mit dem Computer.

## Der KI beim Arbeiten zusehen

### 7. Der Zeiger zeigt echte Arbeit, dann darf man wegschauen (Beleg: gut)
- **So machen:** KIRAS Zeiger trägt ihren Namen. Bei jedem Schritt steht ein kurzer Satz daneben, was sie gerade tut. Dauert ein Auftrag länger als zehn Sekunden, kommt: „Ich mache allein weiter und melde mich.“ Beim Zurückkommen steht oben ein Satz: „Fertig: drei Mails beantwortet. Eine braucht dich.“ Kein künstliches Warten, kein erfundener Schritt.
- **Wo:** `V.rede.zeig` (Satz), `js/arbeit.js` (Schritte), jede Ansicht mit `V.arbeit.schirm`.
- **Prüfen:** Ton aus, fünf Sekunden zuschauen. Weiß man, was KIRA tut?
- **Belegt:** Wer sieht, wie ein Dienst arbeitet, schätzt ihn mehr, sogar bei etwas längerer Wartezeit. Bei schlechtem Ergebnis kehrt sich das um ([Buell und Norton 2011][arbeit], fünf Versuche). Zwölf Leute, die einer KI im Browser zusahen, fanden das zum Prüfen nützlich. Viele wollten sie aber im Hintergrund laufen lassen. Dauerndes Zuschauen „verfehlt den ganzen Zweck“, sagte einer ([Microsoft Research 2025][magentic]).
- **Vermutet:** Die zehn Sekunden.

### 8. Nur bei drei Dingen nachfragen, und „So nicht“ führt weiter (Beleg: mittel)
- **So machen:** KIRA fragt nur, wenn etwas **hinausgeht**, **Geld kostet** oder **endgültig weg** ist. Alles andere tut sie sofort, mit Rückgängig. Es bleiben zwei große Knöpfe. „So nicht“ ist kein Ende: KIRA fragt „Was soll anders sein?“, hört zu und bietet zwei Vorschläge an. Hat die Person gerade selbst etwas geändert, wird diese Änderung nicht noch einmal abgefragt.
- **Wo:** `js/arbeit.js` (`A.antworte`), Fragen in `data/kollegen.js`. Jede Frage dort gegen die drei Fälle prüfen.
- **Prüfen:** Fragen zählen. Eine ohne „hinaus“, „Geld“ oder „weg“ wird gestrichen.
- **Belegt:** Freigaben beim Bezahlen, Senden und Abonnieren wurden begrüßt. Bei harmlosen Schritten hielten sechs von zwölf sie für unnötig. Vier wollten eine dritte Antwort neben Ja und Nein ([Microsoft Research 2025][magentic]).
- **Einschränkung:** Diese zwölf hatten schon Erfahrung mit solcher KI. Unerfahrene wollen vielleicht öfter gefragt werden.

### 9. Erst vormachen, dann nachmachen lassen (Beleg: gut)
- **So machen:** Jeder Klickweg beginnt mit zwei Knöpfen: „Zeig es mir“ und „Ich mache es selbst“. Beim Zeigen macht KIRA es in höchstens zehn Sekunden vor, danach sind dieselben Schritte dran, mit „Schritt 2 von 4“ und einem Satz Rückmeldung. Erklärungen, warum etwas so ist, stehen dahinter und sind freiwillig.
- **Wo:** `V.game.play`, `js/sicht/lernen.js`, `V.rede.zeig`.
- **Prüfen:** Jeder Klickweg hat beide Knöpfe und zeigt die Schrittzahl.
- **Belegt:** Ab 50 sind genaue Schritte deutlich wichtiger als allgemeines Verstehen. Leute ab 65 legen mehr Wert auf Vormachen und Üben als Jüngere. Alle Altersgruppen lernen lieber für sich als in der Gruppe ([Leung 2012][leung]).

## Sehen und treffen

### 10. Große Knöpfe dort, wo es zählt (Beleg: gut)
- **So machen:**

| Was | Mindestens |
|---|---|
| KIRA-Taste | 88 × 88 px |
| Ja, So nicht, Zurück, Rückgängig | 72 px hoch |
| Alles andere zum Antippen | 48 px, wie in `QUALITAET.md` |
| Griffe zum Ziehen | 66 px, besser 110 px |
| Lücke zwischen Ja und So nicht | 20 px |

- **Wo:** `css/style.css` als Variablen, etwa `--tipp-gross: 88px`, `--tipp-haupt: 72px`. Ansichten benutzen nur die Variablen.
- **Prüfen:** Größen im Browser bei 360 × 640 messen, `V.daumen.erreicht` dazu.
- **Belegt:** Bei 40 Älteren sank die Trefferzahl unter 14 mm deutlich, beim Wischen unter 10,5 mm. Über 97 % trafen erst ab 14 mm beim Tippen und 17,5 mm beim Wischen ([Leitão und Silva 2012][tippen]). Eine andere Arbeit nennt 11,43 mm für Ältere ([Übersicht beim W3C][w3c]). 30 % ab 65 haben Mühe mit Tippen oder Wischen ([Bitkom 2026][senioren]).
- **Widerspruch:** Eine Studie verlangt 3 bis 13 mm Abstand, die andere fand keinen Einfluss. Wir halten Abstand nur dort, wo ein Danebentippen das Gegenteil bewirkt.

### 11. Jedes Zeichen trägt ein Wort, jeder Knopf sieht wie einer aus (Beleg: mittel)
- **So machen:** Kein Zeichen ohne sichtbares Wort, auch nicht oben rechts und nicht im Daumenfächer. Knöpfe haben Fläche, Rand oder Schatten. Anklickbarer Text ist nie nur farbig. Echte Gegenstände (Zeitung, Karton, Pinnwand) dürfen die Räume sein. Die Knöpfe darin bleiben schlicht.
- **Wo:** alle `css/sicht/*.css`, `js/daumen.js`, `js/leiste.js`.
- **Prüfen:** Alle Knöpfe auflisten, deren sichtbarer Text leer ist. Die Liste muss leer sein.
- **Belegt:** In einer Suchaufgabe fanden 15 Ältere flache Zeichen ohne Wort in 40 % der Fälle, mit Wort in 95 %. Nachgebildete Zeichen ohne Wort lagen bei 74 % ([Studie 2022][zeichen], nur Gesundheitszeichen). Ganz flache Oberflächen waren für 65- bis 77-Jährige langsamer oder ungenauer ([Urbano 2020][urbano]).
- **Widerspruch:** Beim Online-Banking mochten 15 Ältere die flache Fassung lieber als die nachgebaute ([Ellis und Marshall 2019][ellis]). Also nicht alles nachbauen.

### 12. Kurze Sätze, bekannte Wörter, große Schrift, Vorlesen (Beleg: gut)
- **So machen:** Lesetext **18 px**, Beiwerk ab 15 px. Höchstens zwölf Wörter je Satz. „Schrift größer“ geht mit einem Satz und mit einem Tipp, nie über ein Menü. Jeder Text ab zwei Sätzen hat „Vorlesen“. Diese Wörter kommen nicht vor:

| Nicht | Sondern |
|---|---|
| Agent, Bot | KI-Kollege |
| Prompt | Satz |
| Thread, Channel | Gespräch, Gruppe |
| Dashboard | Überblick |
| Onboarding, Setup | Einziehen |
| Workflow | Ablauf |
| synchronisieren | abgleichen |
| Feature | Funktion, besser gleich sagen, was es tut |

- **Wo:** alle Texte in `data/`, `js/sicht/`, Schrift in `css/style.css`. Beschriftungen in Macro selbst bleiben, KIRA übersetzt sie beim ersten Mal in einem Halbsatz.
- **Prüfen:** Suche nach den linken Wörtern in sichtbaren Texten.
- **Belegt:** Ab 65 haben 55 % Mühe, Menüs zu finden oder Einstellungen zu ändern. 38 % verstehen viele Begriffe nicht. 37 % ist Schrift oft zu klein. 73 % nutzen Hilfen wie Sprachsteuerung oder Vergrößerung ([Bitkom 2026][senioren]). 12,1 % der 18- bis 64-Jährigen, rund 6,2 Millionen, haben Mühe mit dem Lesen und Schreiben ([LEO 2018][leo]). Das betrifft also auch Belegschaften.
- **Vermutet:** 18 px und zwölf Wörter.

### 13. In 3D wird angetippt, nicht gesteuert (Beleg: mittel)
- **So machen:** Man tippt auf eine Person oder einen Raum, die Kamera fährt allein hin. Kein Steuerkreuz, kein Pflichtdrehen, kein Laufen. Alles, was mit Ziehen oder Zusammenziehen geht, hat zusätzlich einen Knopf mit Wort. Spiele benutzen nur Handgriffe, die man vom Tisch kennt: antippen, eins von zweien wählen, eine Karte hinlegen, etwas auspacken, umblättern.
- **Wo:** `js/drei.js`, `js/flaeche.js`, `js/daumen.js`, `js/games.js`.
- **Prüfen:** Ganze Ansicht mit einem Finger und ohne Ziehen bedienen. Kommt man überall hin und zurück?
- **Belegt:** Am liebsten werden einfache Gelegenheitsspiele wie Puzzle und Karten gespielt, 78 % aller Spielenden, danach Strategie- und Aufbauspiele mit 69 % ([Bitkom 2022][spiel]). Steuerung macht mehr Spaß, wenn die Bewegung zur Sache passt. Passt sie nicht, macht sie mehr Verdruss als ein gewöhnliches Steuergerät ([Überblick über zwei Studien][steuern]).
- **Schwächer belegt:** Selbst durch 3D zu steuern lenkt von der Aufgabe ab ([Nielsen 1998][dreid], Fachmeinung und alt).

## Vom Spiel in den Betrieb

### 14. Alles ist schon vorbereitet, man sagt einmal Ja (Beleg: gut)
- **So machen:** In `einrichten` sind alle Kartons fertig gepackt und beschriftet. Man sieht auf einen Blick, was drin ist. Ein großer Knopf: „So übernehmen“. Darunter klein: „Einzeln ansehen“. Zwei Kartons sind schon ausgepackt, mit wahrem Grund: „Deine Firma und deine Abteilungen stehen schon.“ Das Ganze dauert höchstens zwei Minuten, und das steht vorher da.
- **Grenze:** Nie voreingestellt sind Dinge, die nach außen wirken: Leute einladen, Bildschirm freigeben, Konten verbinden. Die Person merkt immer, was eingestellt wird, und kann es zurücknehmen.
- **Wo:** `js/sicht/einrichten.js`, `data/spiel.js` (Fortschritt).
- **Prüfen:** Zeit vom ersten Tipp bis „Fertig“ messen. Tipps zählen, höchstens fünf.
- **Belegt:** Bei 6.976 Eltern nutzten 1 % eine Schulanwendung mit üblicher Anmeldung, 11 % mit vereinfachter, 95 % wenn sie schon eingerichtet war ([Bergman 2017][vorgabe], USA). Eine gemeinsame Entscheidung statt mehrerer einzelner hob die Zustimmung zu einer App von 49 auf 59 % und von 63 auf 74 % ([Reeck 2023][eins]). Wer mit geschenktem Vorsprung beginnt, bringt es öfter zu Ende ([Nunes und Drèze 2006][vorsprung]). Betrieben fehlt vor allem Zeit, 66 %. Mangelnde Bereitschaft der Leute nennen nur 21 % ([Bitkom 2026][betriebe], 604 Betriebe ab 20 Beschäftigten).

### 15. Mit einer echten Aufgabe der eigenen Abteilung anfangen, und Menschen weitersagen lassen (Beleg: mittel)
- **So machen:** Die erste Frage ist „Wo arbeitest du?“. Danach kommt sofort eine Aufgabe von dort, nicht eine allgemeine Übung. Nach dem ersten Erfolg erscheint einmal „Zeig es jemandem“: ein Link, der dieselbe Aufgabe öffnet, ohne Namen und ohne Punkte. Die Geschäftsführung bekommt statt einer Auswertung eine Karte: „Mach es vor. Drei Sätze an KIRA, vor den anderen.“ Keine Rangliste.
- **Wo:** `V.abteilungen.von(id).auftraege[0]`, `js/runde.js`, `js/spiel.js`, Karte für `leitung`.
- **Prüfen:** Für jede Abteilung führt der erste Tipp zu einer Aufgabe, die dort wirklich vorkommt.
- **Belegt:** Wo Vorgesetzte KI aktiv unterstützen, nutzen 78 % sie häufig, sonst 44 %. Wo sie gut in die vorhandenen Abläufe passt, 88 %, sonst 55 % ([Gallup 2026][gallup], 23.717 Beschäftigte, USA). Ab 65 lernen 54 % Digitales von Familie, Freunden und Bekannten, mehr als auf jedem anderen Weg ([Bitkom 2026][senioren]).
- **Einschränkung:** Gallup zeigt einen Zusammenhang, keine Ursache.

---

# Was wir nicht wissen

- Wir haben keine Studie gefunden, die fragt, welches Alltagsbild welche Generation bei **Arbeitssoftware** ohne Anleitung versteht. Die Zuordnung zu unseren Ansichten ist unser Schluss aus Gewohnheiten.
- Zur Gruppe 45 bis 60 gibt es am wenigsten. Viele der gelesenen Arbeiten vergleichen Jüngere mit Leuten ab 65.
- Viele Versuche sind klein (7 bis 40 Leute) und stammen aus den USA, China, Portugal oder Großbritannien.
- Die Studien zum Sprechen untersuchten Lautsprecher ohne Bildschirm und ältere Technik. Mit Bildschirm und heutiger Erkennung kann es besser gehen.
- Ob Punkte und Abzeichen Leuten im Betrieb helfen, haben wir nicht untersucht.
- Drei Quellen sind Berichte über Studien, nicht die Studien selbst: Bitkom 2023 zur Stimme (die Seite antwortet zeitweise mit einem Serverfehler), ARD/ZDF 2026 und die beiden Versuche zur Steuerung. Von Nunes und Drèze sowie Bergman haben wir nur die Zusammenfassung gelesen.

# So prüft man es in einer Stunde

Fünf Leute, aus jeder Generation mindestens einer, keiner kennt das Spiel. Eigenes Handy. Niemand hilft.
1. Startbild fünf Sekunden zeigen, dann zudecken: „Was war das? Wer hat gearbeitet? Was könntest du tun?“
2. „Lass KIRA eine Mail beantworten.“ Zeit bis zum ersten gesprochenen oder getippten Satz messen. Ziel: unter 20 Sekunden.
3. „Halt sie an.“ Dann: „Mach es rückgängig.“ Ziel: je unter fünf Sekunden.
4. „Finde die Buchhaltung.“ Danebentippen zählen.
5. „Richte deinen Platz ein.“ Ziel: unter zwei Minuten.
6. Zum Schluss: „Was hat dich verunsichert?“ und „Wem würdest du das zeigen?“

Scheitern zwei von fünf an derselben Stelle, wird die Stelle geändert, nicht erklärt. Die Zielzeiten sind unsere Setzung.

[sim]: https://bw.bibliotheksverband.de/fileadmin/Website/Dateien/Pr%C3%A4sentationen_Senior_innen_in_Bibliotheken/SIM-Studie_2024_Seniorenprojekte_LFK_pdf.pdf
[skat]: https://www.presseportal.de/pm/64382/3969408
[spiel]: https://www.bitkom.org/Presse/Presseinformation/Gaming-Trends-2022
[stimme]: https://www.it-daily.net/shortnews/mehr-als-die-haelfte-nutzt-digitale-sprachsteuerung
[stimme24]: https://www.bitkom.org/Presse/Presseinformation/Musik-Anrufe-Smart-Home-Sprachsteuerung
[yougov]: https://yougov.com/de-de/artikel/52713-mediennutzung-im-generationenvergleich-die-gen-z-dominieren-social-media-millennials-horen-podcasts-boomer-schauen-tv
[solitaer]: https://en.wikipedia.org/wiki/Microsoft_Solitaire
[ardzdf]: https://onlinemarketing.de/cases/ard-zdf-medienstudie-2026-mediennutzung-deutschland
[senioren]: https://www.bitkom.org/sites/main/files/2026-01/bitkom-praesentation-senioren-2026.pdf
[leung]: https://www.cs.ubc.ca/labs/edapt/papers/leung2012.pdf
[nng]: https://www.nngroup.com/articles/usability-for-senior-citizens/
[pradhan]: https://par.nsf.gov/servlets/purl/10157638
[kim]: https://pmc.ncbi.nlm.nih.gov/articles/PMC7840274/
[arbeit]: https://www.hbs.edu/ris/Publication%20Files/Norton_Michael_The%20labor%20illusion%20How%20operational_f4269b70-3732-4fc4-8113-72d0c47533e0.pdf
[magentic]: https://arxiv.org/html/2507.22358
[tippen]: https://mural.maynoothuniversity.ie/6045/1/PS-Target-Spacing.pdf
[w3c]: https://www.w3.org/WAI/GL/mobile-a11y-tf/wiki/Summary_of_Research_on_Touch/Pointer_Target_Size
[zeichen]: https://pmc.ncbi.nlm.nih.gov/articles/PMC9026834/
[urbano]: https://internet.psych.wisc.edu/wp-content/uploads/532-Master/532-UnitPages/Unit-09/Urbano_BIT_2020.pdf
[ellis]: https://shura.shu.ac.uk/25181/1/Marshall_CanSkeuomorphicDesign%28VoR%29.pdf
[leo]: https://leo.blogs.uni-hamburg.de/leo-2018-62-millionen-gering-literalisierte-erwachsene/
[steuern]: https://gamedeveloper.com/design/why-we-hate-some-motion-controls
[dreid]: https://www.nngroup.com/articles/2d-is-better-than-3d/
[vorgabe]: https://www.hks.harvard.edu/publications/simplification-and-defaults-affect-adoption-and-impact-technology-decision-makers-do
[eins]: https://nposner12.github.io/website/reeck2023.pdf
[vorsprung]: https://academic.oup.com/jcr/article-abstract/32/4/504/1787425
[betriebe]: https://doi.org/10.64022/2026-digitalisierung-wirtschaft
[gallup]: https://www.gallup.com/workplace/704252/workplace-separates-adopters-holdouts.aspx
