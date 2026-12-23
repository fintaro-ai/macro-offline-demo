# Sprechen ist der Hauptweg

Der Auftraggeber: Stimme und Echtzeit sind der zentrale Punkt, überall. Man redet, und ein sichtbarer Zeiger der KI arbeitet für einen. Wenig klicken, sehr einfach, für Geschäftsführungen mit wenig Erfahrung am Computer, jede Generation versteht es sofort.

## Das Versprechen
Eine Taste, immer am selben Platz, in jeder Ansicht: **KIRA**. Antippen und reden. KIRA antwortet in einem Satz, und man **sieht**, wie es passiert: Ihr Zeiger fliegt zur richtigen Stelle, drückt, tippt, fertig. Man lernt dabei nebenbei, wo es gewesen wäre. Tippen und Klicken geht immer auch.

## `js/rede.js`
```js
V.rede.knopf({ gross, text })   // die KIRA-Taste als Element. Ansichten setzen sie in ihre Leiste unten in die Mitte (data-rede)
V.rede.an · V.rede.los() · V.rede.aus()      // ein Gespräch, das offen bleibt, bis man auflegt. Dazwischenreden ist erlaubt
V.rede.sag(text)                // derselbe Weg mit Text (Tastatur, Vorschlag, Prüfung)
V.rede.zeig(el, { satz, tun: 'klick'|'text'|'zeig', text }) → Promise   // der Zeiger der KI fliegt zu einem Element der Oberfläche und handelt sichtbar
V.rede.kann(def)                // eine Ansicht meldet eigene Sätze an: { worte: /…/i, tun(m), satz, beispiel }
V.rede.auf(f)                   // 'hoert' | 'denkt' | 'spricht' | 'tut' | 'aus', dazu Mitschrift
V.rede.anbieter(def)            // austauschbare Echtzeitstimme { id, start(host), stopp(), sende(text) }
```
Zeigt eine Ansicht keine eigene Taste mit `data-rede`, schwebt sie im Daumenbereich und weicht Leisten aus. Sie kommt erst, wenn die eigene eine Sekunde lang fehlt oder verdeckt ist, und geht sofort, wenn die eigene wieder zu sehen ist. Über einem Blatt, einem Dialog oder Macro schwebt sie nie.

**Der erste Tipp hört sofort zu.** Es gibt keine Vorführung davor. Beim allerersten Öffnen steht da: „Das ist eine Übungsfirma. Du kannst nichts kaputt machen.“ Die Vorführung ist ein Vorschlag („Zeig mir, wie es geht“). Läuft sie, beendet jeder Tipp sie sofort: „Reden“ hört zu, „Schreiben“ öffnet das Feld.

**„Halt“ liegt immer an derselben Stelle:** unten in der Mitte, auf der KIRA-Taste. Weicht die Tafel nach oben aus, geht nur der Text nach oben. Das Wort ist überall „Halt“, auch solange sie spricht.

**Eigener Weg zurück:** Hat eine Ansicht eine eigene Zurück-Taste, gibt sie bei `V.sicht.reg` die Funktion `zurueck()` mit. „Zurück“ ruft sie, sobald kein Blatt, kein Dialog und kein Macro mehr offen ist. Rückgabe `false`: Hier geht es nicht weiter zurück, KIRA geht dann in die vorige Ansicht. Ein Element: KIRA drückt es sichtbar. Ein Text: KIRA sagt ihn. Alles andere: erledigt.

**Zwei Namen je Ansicht** stehen in `data/rede.js` unter `namen`, der alte und der neue. Beide gehen immer. Wird eine Ansicht umbenannt, kommt der alte Name dort dazu.

**Was sie versteht, ohne Netz und ohne KI-Dienst:** wohin („Zeig mir die Buchhaltung“, „Was macht Luma?“, „Mach es größer“, „Zurück“, „Andere Ansicht“), Aufträge (`V.arbeit.sag`), Entscheidungen („Ja, schick ab“, „So nicht“), Zeit („Was war vor zehn Minuten?“, „Wieder live“), Auskunft („Was braucht mich?“, „Was ist heute fertig geworden?“), Hilfe („Wie geht das?“ öffnet den Klickweg). Jeden sichtbaren Knopf kann man beim Namen nennen. Mit Sprachmodell (`V.talk.sample`) auch freie Sätze, die auf dieselben Handlungen abgebildet werden.

**Sicherheit:** Was etwas nach außen schickt, löscht oder Geld kostet, wird vorgelesen und braucht ein klares Ja. Nur im Spiel und mit Beispieldaten, echte Aufgaben weiterhin nur über `V.echt` nach einem Tipp. Heikles (risiko 3 in `data/runde.js`, dazu jeder Knopf mit der Klasse `halten`) verlangt mit dem Finger langes Halten. Gesprochen und getippt reicht dort ein „Ja“ nicht: KIRA liest vor und bittet um den ganzen Satz mit dem Wort vom Knopf („Sag bitte: Ja, Liste senden“). Erst der gilt. Im Zweifel gilt nichts als Ja: „Ja, ich mach das schon“, „Ja und dann“, „Gut gemacht“ oder „Ja, morgen“ geben nichts frei, KIRA fragt noch einmal. Wer auflegt, bekommt jede Frage vor dem nächsten Ja neu vorgelesen. Geht eine Frage von selbst auf, zählt ein Tipp in den ersten 0,8 Sekunden nicht. Die Fangsätze stehen in `tools/pruefen/rede.js` (HALB), die klaren Jas daneben (KLAR).

**Muster ohne Rückblick:** `(?<=` und `(?<!` versteht ein iPhone vor iOS 16.4 nicht, es lädt dann die ganze Datei nicht. `node tools/pruefen/rede.js` schlägt an, wenn eines in den Sprachdateien steht.

**Anbieter der Reihe nach:** 1. Spracheingabe und Vorlesen der Umgebung (Claude-Seite), 2. Spracherkennung und Stimmen des Browsers (öffentliche App), eigene Tonaufnahmen aus `V.stimme`, 3. wahlweise ein Echtzeitdienst, der nur eingeschaltet wird, wenn eine öffentliche Agentenkennung eingetragen ist. Niemals ein Schlüssel in der Seite. Fehlt das Mikrofon, wird aus der Taste ein Textfeld mit drei Vorschlägen.

## Belege
Stand 23.12.2026, nur aus öffentlichen Quellen gelesen. Nichts davon wurde auf einem echten iPhone oder Android ausprobiert, kein Dienst wurde aufgerufen. **[D]** offizielle Doku, **[B]** Presse oder Fachseite, **[N]** Berichte einzelner Nutzer, **[E]** eigener Schluss daraus. Die Nummern stehen unten.

### 1. Das Vorbild: reden, und der Zeiger arbeitet
Seit dem 14.12.2026 gibt es mit **Skydive** von OpenAI genau dieses Gefühl als fertiges Produkt für den Computer [1]. Man spricht, ein eigener Zeiger klickt und tippt, und man redet dabei weiter. In Europa kennen es vermutlich noch wenige: Die Pro-Tarife sind im EWR, in Großbritannien und der Schweiz ausgenommen [2 D].

| Frage | So machen es die Besten | Was wir daraus machen [E] |
|---|---|---|
| Was sieht man? | Eine blaue Kugel ist der Zeiger [3 B]. Dazu Text, Kreise und Zeichnungen über dem Bildschirm, wegklickbar [2, 4 D] | KIRA hat **einen** Zeiger, überall gleich, mit Namen daran. Er kreist ein, bevor er drückt |
| Wie schnell? | Beginnt oft, bevor der Satz zu Ende ist [3 B]. Drei Tempos: bedacht, ausgewogen, schnell [2 D] | Der Zeiger darf früh **losfliegen**, **drückt aber erst nach dem Satz**. Unser Normaltempo ist das bedachte |
| Dazwischenreden? | Jederzeit, mit Stimme oder Maus [3 B] | Jedes Wort und jeder Tipp hält KIRA an. Sie hört mitten im Wort auf |
| Eingreifen? | Maus bewegen oder tippen macht Pause, „einige Handlungen laufen vielleicht weiter“, und wer die Maus loslässt, verliert sie womöglich wieder [2 D] | Wer eingreift, behält das Steuer, **bis er „Weiter“ sagt oder antippt**. Kein heimliches Zurückholen |
| Anhalten? | Stopp-Knopf oder zweimal Esc in einer Sekunde [2 D] | Ein großer Knopf „Halt“, einmal Esc, oder das Wort „Halt“ |
| Freigeben? | Vor Senden und endgültigem Löschen hält es einige Sekunden an und bittet um Prüfung [2, 4 D] | Wir warten **ohne Uhr**. Vorlesen, dann zwei Knöpfe: Ja und So nicht |
| Nur zeigen? | Copilot Vision hebt Stellen hervor, klickt aber nie selbst [5 D] | Zwei Wünsche überall: „Zeig es mir“ und „Mach es für mich“ |

**Was Leute verwirrt oder stört**
- Es handelt, bevor man ausgeredet hat [6 N]. Der Hersteller rät dann, das Mikrofon auszuschalten und zu tippen.
- Ein Knopf tauscht seinen Platz, und die KI drückt den falschen [6 N]. Bei uns zielt der Zeiger auf das Element, nie auf eine Stelle im Bild, und schaut vor dem Drücken noch einmal nach.
- „Freihändig“ versprochen, aber man soll genau aufpassen: ein Widerspruch [7 B]. Also sagt KIRA selbst, wann man hinsehen muss, und sonst nicht.
- Eine Dauererlaubnis per Geste („ab jetzt bei jedem Schnipsen senden“) gilt als der heikelste Punkt [8 B]. Bei uns gilt ein Ja immer nur für **eine** Sache.
- Zu schnell zum Mitlesen. Der Rat einer Fachseite: erst langsam stellen, erst das Anhalten üben [8 B]. Darum kommt „Halt“ in der Vorführung vor und liegt immer an derselben Stelle.

### 2. Zeiten, die sich richtig anfühlen
- Zwischen Menschen liegen beim Sprecherwechsel rund **0,2 Sekunden** [9 B, nach Stivers u. a. 2009].
- In einem Versuch mit 54 Leuten wurde schon der Schritt von 1,5 auf 4 Sekunden als langsamer empfunden. Die Autoren raten zu **unter 4 Sekunden**. Eine Denkgeste mit kurzem Satz half ab 4 Sekunden Wartezeit. **Ein Kreisel mit Ton half nicht** [10]. Teilnehmende: Studierende, im Schnitt 22 Jahre.
- Zu älteren Leuten haben wir **keine** belastbare Studie gefunden. Das muss man mit echten Leuten ausprobieren.

Unsere Werte [E]: Taste reagiert unter 0,1 s. Mitschrift ab dem ersten Wort. Zeiger bewegt sich höchstens 0,8 s nach dem Satzende. Dauert es länger als 1,5 s, sagt KIRA etwas Echtes („Moment, ich schaue in die Mails“), kein Kreisel. Stille bis zum Absenden: 1,5 s, bei Leuten mit langen Pausen 2,5 s. Hält jemand die Taste gedrückt, endet der Satz erst beim Loslassen.

### 3. Spracherkennung im Browser
| | iPhone, Safari | iPhone, App auf dem Home-Bildschirm | Android, Chrome | Computer |
|---|---|---|---|---|
| Gibt es sie? | ja, mit Vorsilbe `webkit` [11 D] | Apple 2021: nein [12 D]. Berichte 2026: läuft, aber wacklig [13 N] | ja | Chrome und Safari ja, Firefox erst seit etwa 160 [11 D] |
| Dauerhaft zuhören (`continuous`) | ja [11 D] | ungeklärt | **wirkt nicht**, nach jedem Satz neu starten [11 D] | ja |
| Eigene Tonspur hineingeben | nein | nein | nein | Chrome ab 135 [11 D] |
| Auf dem Gerät statt im Netz (`processLocally`) | nein | nein | nein | Chrome ab 139, Sprachpaket einmal laden [11, 14 D] |
| Dazwischenreden, während KIRA spricht | mit der Vorlesestimme **nicht** [13 N], mit eigenen Tondateien über Web Audio ungeklärt | wie Safari | ungeprüft | möglich, Echo filtern [E] |

**Offener Fehler auf dem iPhone** [13 N], gemeldet 10.08.2026, zuletzt geändert 03.12.2026, noch nicht behoben, keine Antwort von Apple: Die erste Aufnahme klappt, danach hört die Erkennung oft **nichts mehr und meldet auch keinen Fehler**. Berichte von iOS 26.6 bis 27.3 Beta, in Safari und als App. Neu laden hilft nicht. Was half oder schadete:
- `audioSession.type = 'play-and-record'` machte in einem Bericht jedes Diktat taub. Also beim Zuhören `'auto'` lassen.
- Zwei Leute kamen so durch: einen kurzen Satz mit der Vorlesestimme sagen, **sofort danach** `start()`, `continuous = false`, die Aufnahme nie selbst abbrechen.
- Ein anderer rief vor dem Vorlesen `abort()` und baute danach ein neues Objekt, über 21 Runden. Bei anderen half genau das nicht. Es gibt also keinen sicheren Weg, nur einen Wächter.
- Bei einem ging es nach 45 bis 90 Sekunden Warten wieder, sonst erst nach dem Schließen von Safari.
- Während die Vorlesestimme spricht, wird nichts erkannt. Eine offene Mikrofonspur wird stumm, sobald die Erkennung startet.

**Pflicht für `V.rede` im Browser** [E]
1. **Wächter:** Kommt 6 Sekunden nach dem Start weder `speechstart` noch Text, das Textfeld mit drei Vorschlägen **dazu** zeigen: „Ich höre dich gerade nicht. Du kannst es auch tippen.“ Die Aufnahme dabei laufen lassen, nicht abbrechen. Passiert es zweimal hintereinander, beginnt die Taste für 90 Sekunden gleich mit dem Textfeld. Viele Handytastaturen haben ein eigenes Mikrofon, das reicht dann auch.
2. **iPhone ist Wechselrede:** ein Tipp, ein Satz, eine Antwort. KIRA wird dort per Tipp angehalten, nicht per Stimme. Auf der Taste steht das: „Reden“, beim Antworten „Halt“.
3. **Android** nach jedem Ende selbst neu starten, solange das Gespräch offen ist.
4. **Computer:** Mikrofon mit `echoCancellation: 'all'` anfragen, sonst `true` [15 D]. Wörter verwerfen, die KIRA gerade selbst sagt.
5. Vorhandensein ist kein Beweis. Erst wenn einmal Text kam, gilt das Zuhören auf diesem Gerät als geprüft (in `localStorage`, mit try/catch).
6. Erkennung läuft in manchen Browsern über einen Server [14 D]. Das steht in einem Satz am ersten Mikrofonknopf.

### 4. Ton und Mikrofon
- Ton und Vorlesestimme immer erst aus einem Tipp heraus starten. `V.voice` macht das schon.
- **App auf dem Home-Bildschirm fragt bei jedem Start neu nach dem Mikrofon.** Offener Fehler, Bericht von iOS 26.6.2 [16 N]. Also erst fragen, wenn jemand die Taste drückt, und vorher einen Satz zeigen, warum.
- **Offenes Mikrofon mit Echounterdrückung knistert** auf iOS 27.0 und 27.0.1. Ein Nutzer fand es in 27.2 behoben [17 N]. Ohne Echounterdrückung ist es sauber, aber sehr leise aus der Hörmuschel. Also Echounterdrückung an lassen.
- `navigator.audioSession` ist noch ein Versuch und fehlt in vielen Browsern [18 D]. Immer abfragen, nie voraussetzen.
- **Als echte iPhone-App gebaut** ist es anders: In der eingebetteten Webansicht wurde die Browser-Erkennung 2022 als nicht verfügbar gemeldet [19 N]. Die Erkennung von Apple (`SFSpeechRecognizer`) lief daneben zuverlässig [13 N]. Dafür ist `V.rede.anbieter` die richtige Stelle.

### 5. Echtzeitstimme ohne Schlüssel, am Beispiel ElevenLabs Agents
**Weg:** Ein öffentlicher Agent braucht nur seine Kennung, die Verbindung geht direkt aus der Seite [20, 21 D]. Mit Anmeldung bräuchte es einen eigenen Server, der eine signierte Adresse holt (15 Minuten gültig) [22 D]. Den haben wir nicht. Ihre Bibliothek nimmt für Stimme WebRTC. Wir laden nichts nach, also WebSocket:

```js
// wss://api.elevenlabs.io/v1/convai/conversation?agent_id=KENNUNG      EU: wss://api.eu.residency.elevenlabs.io/… (Tarif vorher klären)
// Seite → Dienst
{ type: 'conversation_initiation_client_data', dynamic_variables: { ansicht: 'abteilungen' } }   // als Erstes. Overrides sind ab Werk gesperrt [23]
{ user_audio_chunk: '<base64>' }                    // OHNE type. Vorgabe pcm_16000, das echte Format steht in der Antwort user_input_audio_format
{ type: 'user_message', text }                      // getippt, wirkt wie gesprochen
{ type: 'contextual_update', text }                 // „Die Person ist jetzt in der Buchhaltung“. Unterbricht nicht
{ type: 'user_activity' }                           // Person tippt gerade. Laut Bibliothek schweigt der Agent mindestens 2 s
{ type: 'client_tool_result', tool_call_id, result: 'fertig', is_error: false }   // error_type: 'user_rejected' bei „So nicht“
{ type: 'pong', event_id }                          // sofort auf ping antworten
// Dienst → Seite
conversation_initiation_metadata  { conversation_initiation_metadata_event: { conversation_id, agent_output_audio_format, user_input_audio_format } }
user_transcript                   { user_transcription_event: { user_transcript } }           // Mitschrift der Person
agent_response                    { agent_response_event: { agent_response } }                // was KIRA sagt
audio                             { audio_event: { audio_base_64, event_id } }                // in die Schlange
interruption                      { interruption_event: { event_id } }                        // Schlange SOFORT leeren, ältere Stücke verwerfen
agent_response_correction         { agent_response_correction_event: { corrected_agent_response } }   // Text auf das wirklich Gesagte kürzen
client_tool_call                  { client_tool_call: { tool_name, tool_call_id, parameters, expects_response } }
ping                              { ping_event: { event_id, ping_ms } }
```

**Eigene Werkzeuge** sind Funktionen auf unserer Seite, die der Agent aufruft [24 D]. Namen müssen buchstabengenau stimmen. „Auf Antwort warten“ einschalten, dann redet KIRA erst weiter, wenn der Zeiger fertig ist. Vorschlag, bewusst nur fünf [E]:
| Werkzeug | Handlung |
|---|---|
| `zeige` { was } | `V.rede.zeig(el, { tun: 'zeig' })` |
| `mach` { was, text } | `V.rede.zeig(el, { tun: 'klick' oder 'text' })` |
| `gehe` { wohin } | Ansicht, Abteilung oder KI-Kollege öffnen |
| `auftrag` { satz } | `V.arbeit.sag` |
| `frage` { satz } | liest vor, zeigt Ja und So nicht, antwortet erst nach der Entscheidung |

Die Doku warnt: Was vom Gerät kommt, ist nicht vertrauenswürdig, Zahlung und Rechte nie so prüfen [24 D]. Umgekehrt gilt für uns: **Der Agent darf bitten, die Seite entscheidet.** Alles, was hinausgeht, löscht oder Geld kostet, sperrt die Seite selbst, egal was der Agent aufruft.

**Vor dem Einschalten einstellen** (Werk → wir) [22, 25, 26 D]
| Einstellung | Werk | Wir |
|---|---|---|
| Erlaubte Adressen, höchstens 10, buchstabengenau | nicht genannt | nur die Adresse der App |
| `require_origin_header` | aus | an |
| `daily_limit` | 100 000 | klein anfangen, etwa 100 |
| `agent_concurrency_limit` | ohne Grenze | 3 bis 5 |
| `bursting_enabled`, kostet doppelt | an | aus |
| `max_duration_seconds` | 600 | 300 |
| `record_voice` | **an** | **aus** |
| `retention_days` | ohne Grenze | so kurz wie möglich |
| `turn_eagerness` | nicht genannt | `patient`, die Leute brauchen Zeit zum Denken |
| `soft_timeout`, Füllsatz bei langem Nachdenken | aus | 3 s (Rat der Doku), eigener deutscher Satz |

Die Adressliste schützt vor fremden Webseiten, nicht vor eigenen Programmen, die eine Adresse vortäuschen [E]. Vor den Kosten schützen nur die Grenzen. Liegt die App auf einer geteilten Adresse, gilt die Freigabe für alles auf dieser Adresse [E]. Und vor dem ersten Wort ein klarer Satz mit Ja: „Deine Stimme geht an einen Sprachdienst im Internet.“ Ohne Ja bleibt es bei der Browserstimme.

### 6. Was offen ist
- Auf echten iPhones mit iOS 26 und 27 prüfen: zweites Diktat, App auf dem Home-Bildschirm, Lautstärke bei offenem Mikrofon.
- Ob ein WebSocket-Gespräch auf dem iPhone den Erkennungsfehler umgeht. Wahrscheinlich, weil die Erkennung dann beim Dienst liegt [E]. Nicht geprüft.
- Mit fünf Leuten über 55 prüfen: Reichen 1,5 Sekunden Stille? Verstehen sie „Halt“, während KIRA spricht?

### Quellen
1 techcrunch.com/2026/12/14/openais-skydive-offers-high-speed-voice-controlled-computer-use · 2 help.openai.com/en/articles/20001745-using-skydive-on-mac-and-windows · 3 macstories.net/stories/openais-skydive-redefines-computer-use-again · 4 openai.com/index/meet-skydive · 5 support.microsoft.com, „Using Copilot Vision with Microsoft Copilot“ · 6 community.openai.com/t/skydive-feels-magical-but-it-still-has-problems/1442215 · 7 engadget.com/2348384/risks-giving-chatgpt-computer-access · 8 vanja.io/chatgpt-skydive (nicht selbst getestet, sammelt Quellen) · 9 picovoice.ai/guide/voice-agents/voice-ux-latency-turn-taking · 10 arxiv.org/html/2507.22352v1 · 11 github.com/mdn/browser-compat-data, api/SpeechRecognition.json · 12 bugs.webkit.org 225298 · 13 bugs.webkit.org 321436 · 14 developer.mozilla.org, „Using the Web Speech API“ · 15 developer.mozilla.org, MediaTrackConstraints/echoCancellation · 16 bugs.webkit.org 327237 · 17 bugs.webkit.org 326286 · 18 developer.mozilla.org, AudioSession · 19 bugs.webkit.org 239816 · 20 elevenlabs.io/docs/eleven-agents/api-reference/eleven-agents/websocket · 21 elevenlabs.io/docs/eleven-agents/libraries/java-script · 22 elevenlabs.io/docs/eleven-agents/customization/authentication · 23 elevenlabs.io/docs/eleven-agents/customization/personalization/overrides · 24 elevenlabs.io/docs/eleven-agents/customization/tools/client-tools · 25 elevenlabs.io/docs/api-reference/agents/create · 26 elevenlabs.io/docs/eleven-agents/customization/conversation-flow
