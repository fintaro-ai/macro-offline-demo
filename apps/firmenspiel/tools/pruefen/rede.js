// Prüft js/rede.js. Ohne Browser:  node tools/pruefen/rede.js saetze [zeig]
// Mit Browser (Server auf 8125):   sh tools/pruefen/allein.sh node tools/pruefen/rede.js ansichten [zuschauen fern …]   ·   … rede.js alle 1/3 [pc]   ·   … rede.js gespraech   ·   … rede.js sicher   ·   … rede.js zeiger   ·   … rede.js wege   ·   BILD=ordner legt Bilder ab. Ab etwa zwei Minuten Laufzeit ZEIT=240 davor
// Erwartung je Satz: „art“, „art:id“ oder „art:id:was“, mehrere mit | getrennt. ? = KIRA soll nachfragen und nichts tun. Alle Namen gehören zur erfundenen Übungsfirma.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..') + '/';

const SAETZE = `
Zeig mir mal die Buchhaltung = abteilung:buchhaltung
wo sitzt denn bei uns der Vertrieb = abteilung:vertrieb
äh geh mal in die Werkstatt = abteilung:werkstatt
i mecht zur Buchhoitung = abteilung:buchhaltung
was ist denn im Lager los = abteilung:lager
wie gehts dem Marketing = abteilung:marketing
bring mich zum Kundendienst = abteilung:service
die Personalabteilung bitte = abteilung:personal
buch haltung = abteilung:buchhaltung
ich such den Einkauf = abteilung:lager
was machen die in der Technik = abteilung:planung
schau ma amal auf die Baustelle = abteilung:montage
kann ich mal mit der Geschäftsführung reden = abteilung:leitung
wer kümmert sich bei uns um Verträge = abteilung:recht
zeig mir die EDV = abteilung:it
wo ist der Empfang = abteilung:empfang
ich will zu den Angeboten = abteilung:angebote
Auftragsbüro = abteilung:auftraege
Zeig mir die Projekte = abteilung:projekte
Qualität = abteilung:qualitaet
andere Ansicht = ansichtwahl
kann man das auch anders anzeigen = ansichtwahl
mach mal die Fernbedienung auf = ansicht:fern
zeig mir das Haus im Schnitt = ansicht:haus
ich möchte wieder zuschauen = ansicht:zuschauen
wechsel zur Kommandobrücke = ansicht:bruecke
geh zu Dein Tag = ansicht:tag
öffne die Tafel = ansicht:tafel
ich will ins Büro = ansicht:buero
Luftfirma bitte = ansicht:luft
zeig mir das Firmengedächtnis = ansicht:wissen
den Rundflug möcht ich machen = ansicht:rundflug
zum Lernweg = ansicht:lernen
Öffne den Kalender = bereich:uhr
mach mal die Mails auf = bereich:post
wo sind meine Passwörter = bereich:tor
zeig mir die Kundenliste = bereich:markt
ich muss zu meinen Aufgaben = bereich:werk
wo finde ich meine Dateien = bereich:schreib
zeig mir den Chat = bereich:halle
Einstellungen = bereich:kraft
geh in den Posteingang = bereich:post
ich will meine Termine sehen = bereich:uhr
Was macht Luma? = person:luma
wos mocht da Kiwi grad = person:kiwi
was treibt denn Echo so = person:echo
zeig mir Byte = person:byte
wie weit ist die Nova = person:nova
Kivi zeigen = person:kiwi
Luna zeig her = person:luma
ist Echo noch beschäftigt = person:echo
schau ma was da Byte tut = person:byte
halt die Luma an = person:luma:halt
Kiwi soll warten = person:kiwi:halt
Echo soll weitermachen = person:echo:weiter
stopp mal den Byte = person:byte:halt
ruf Sophie an = person:sophie:reden
ich will mit dem Jonas reden = person:jonas:reden
wo steckt die Anna = person:anna
verbind mich mit Frau Huber = person:katharina:reden
gib mir den Lukas = person:lukas:reden
frag mal den Felix = person:felix:reden
lass Luma wieder weiterarbeiten = person:luma:weiter
Räum meinen Posteingang auf = auftrag:post
kannst du bitte mal meine Mails aufräumen = auftrag:post
mein Postfach geht über, mach was = auftrag:post
sortier mir die Post = auftrag:post
die Frau Aigner wartet noch auf eine Antwort = auftrag:antwort
schreib der Frau Eigner zurück = auftrag:antwort
beantworte die Mail von Frau Aigner = auftrag:antwort
mach dem Donautal ein Angebot fertig = auftrag:angebot
schick Donautal unsere Preise = auftrag:angebot
erinnere mich in drei Tagen an Nordlicht = auftrag:nachfassen
leg mir das Nordlicht wieder vor = auftrag:nachfassen
tu den Anhang in den Ordner von der Ausschreibung = auftrag:ablage
was hat der Max gestern versprochen = auftrag:zusage
was hat Max zugesagt = auftrag:zusage
was haben wir mit Donautal ausgemacht = auftrag:kundentermin
find einen Termin mit der Frau Schmidl = auftrag:freiezeit
wann haben Jonas und Frau Schmidl Zeit = auftrag:freiezeit
verschieb den Termin mit Frau Schmidl = auftrag:verschieben
der Termin mit der Schmidl geht nicht, leg ihn um = auftrag:verschieben
mach eine Aufgabe draus mit der Frau Reiter = auftrag:merken
beim Lager rinnt das Dach, leg eine Aufgabe an = auftrag:aufgabe
schreib auf dass das Dach abgedichtet gehört = auftrag:aufgabe
was haben wir diese Woche alles geschafft = auftrag:rueckblick
mach mir einen Rückblick auf die Woche = auftrag:rueckblick
vergleich unsere Angebote = auftrag:vergleich
welches Angebot ist das beste = auftrag:vergleich
wie lang ist die Kündigungsfrist = auftrag:frist
wann kommen wir aus dem Vertrag raus = auftrag:frist
rechne aus was das für 200 Leute kostet = auftrag:rechnen
was kostet der Vertrag mit zweihundert Nutzern = auftrag:rechnen
ergänz in der Notiz wer was macht = auftrag:absatz
find die Einladung vom Donautal = auftrag:mailsuche
wo ist die Einladung von Donautal hin = auftrag:mailsuche
trag das Telefonat mit der Bäckerei ein = auftrag:kundenakte
Kiwi soll eine Aufgabe fürs Dach anlegen = auftrag:aufgabe
Luma soll den Posteingang aufräumen = auftrag:post
Was braucht mich? = auskunft::braucht
wartet wer auf mich = auskunft::braucht
muss ich was entscheiden = auskunft::braucht
was steht heute an = auskunft::braucht
gibts was zum Freigeben = auskunft::braucht
was soll ich als nächstes machen = auskunft::braucht
was ist heute fertig geworden = auskunft::fertig
was habts ihr heut gmacht = auskunft::fertig
hab ich was verpasst = auskunft::fertig
was gibts Neues = auskunft::fertig
wer arbeitet gerade = auskunft::laeuft
wie schauts aus = auskunft::laeuft
läuft alles = auskunft::laeuft
gib mir einen Überblick = auskunft::laeuft
wie spät ist es = auskunft::uhr
was kostet mich das = auskunft::kosten
was war vor zehn Minuten = zeit
spul mal zurück = zeit
was war vor einer halben Stunde = zeit
was hat Luma vor fünf Minuten gemacht = zeit:luma
zeig mir wies um halb neun ausgesehen hat = zeit
was war heute in der Früh = zeit
wieder live = live
zurück zu jetzt = live
! ja passt = ja
! schick ab = ja
! ja, schick das ab = ja
! jo eh = ja
! mach das so = ja
! des passt scho = ja
! von mir aus = ja
! nein lieber nicht = nein
! so nicht = nein
! na des passt ma ned = nein
! wart no damit = nein
! schick das bloß nicht weg = nein
! auf keinen Fall = nein
mach es größer = stell::groesser
i kann des ned lesen = stell::groesser
red nicht so laut = stell::leiser
lauter = stell::lauter
Ton aus = stell::tonaus
lies mir das vor = stell::tonan
nicht so schnell = stell::langsamer
es ist so hell hier = stell::dunkel
zurück = zurueck
bring mich da raus = zurueck
mach zu = schliessen
halt = halt
stopp stopp stopp = halt
weiter = weiter
das war falsch = rueckgaengig
mach das rückgängig = rueckgaengig
Hilfe = hilfe::kann
was kann ich hier machen = hilfe::kann
ich kenn mich nicht aus = hilfe::kann
wie geht das = hilfe::weg
zeig mir wie man eine Mail schreibt = hilfe::weg
wie leg ich einen Termin an = hilfe::weg
danke = danke
tschüss = auflegen
das wars für heute = auflegen
servus Kira = gruss
bist du ein Mensch = wer
wie bitte = nochmal
Zeig mir einmal, was in der Produktion los ist = abteilung:werkstatt
gemma in die Buchhaltung = abteilung:buchhaltung
I wü zum Einkauf = abteilung:lager
der Verkauf, was tut sich da = abteilung:vertrieb
wo sind die Leute vom Support = abteilung:service
Werbung bitte anzeigen = abteilung:marketing
öffne mal die Rechtsabteilung = abteilung:recht
hey Kira, hüpf mal rüber ins Lager = abteilung:lager
ich würd gern sehen was die Luma macht = person:luma
Echo, was machst du gerade = person:echo
die Nowa soll kurz Pause machen = person:nova:halt
Byte darf weitermachen = person:byte:weiter
hol mir bitte die Clara ans Telefon = person:clara:reden
telefonier mit der Elif = person:elif:reden
mein Posteingang ist ein Saustall = auftrag:post
schmeiß die ganze Werbung aus den Mails raus = auftrag:post
antworte bitte der Aigner wegen der Rechnung = auftrag:antwort
bereite was für Donautal vor mit den Staffelpreisen = auftrag:angebot
in drei Tagen will ich Nordlicht nochmal sehen = auftrag:nachfassen
pack den Anhang zu der Ausschreibung dazu = auftrag:ablage
was hat uns der Max da zugesagt = auftrag:zusage
Donautal, was war da vereinbart = auftrag:kundentermin
ich brauch einen gemeinsamen Termin mit Jonas und der Schmidl = auftrag:freiezeit
die Frau Schmidl kann nicht, verschieb das = auftrag:verschieben
das Dach im Lager ist undicht = auftrag:aufgabe
Wochenrückblick = auftrag:rueckblick
welches von unseren Angeboten ist am besten = auftrag:vergleich
wie schnell kommen wir aus den Verträgen raus = auftrag:frist
rechne mir den Vertrag durch bei 200 Leuten = auftrag:rechnen
schreib in die Notiz rein wer was übernimmt = auftrag:absatz
such mir die Videoeinladung vom Donautal raus = auftrag:mailsuche
Bäckerei hat angerufen, trag das ein = auftrag:kundenakte
wo brauchts mich = auskunft::braucht
was liegt an = auskunft::braucht
hängt noch irgendwas an mir = auskunft::braucht
was ist alles fertig = auskunft::fertig
was habt ihr inzwischen geschafft = auskunft::fertig
wer macht gerade was = auskunft::laeuft
alles in Ordnung bei euch = auskunft::laeuft
welchen Tag haben wir heute = auskunft::uhr
was war vor einer Stunde = zeit
geh zehn Minuten zurück = zeit
zeig mir wieder was jetzt ist = live
! ja gerne = ja
! kannst du schicken = ja
! passt so = ja
! freigeben = ja
! ok mach = ja
! nö = nein
! da stimmt was nicht, nicht schicken = nein
! lass das = nein
das ist mir zu klein = stell::groesser
die Schrift größer = stell::groesser
geh einen Schritt zurück = zurueck
das Fenster kann weg = schliessen
sei leise = stell::tonaus|stell::leiser
moment mal = halt
hör auf = halt
weiter gehts = weiter
hoppla, das wollt ich nicht = rueckgaengig
was kannst du alles = hilfe::kann
ich versteh nur Bahnhof = hilfe::kann
wie schreib ich eine Mail = hilfe::weg
zeig mir wo der Kalender ist = bereich:uhr
in den Kalender = bereich:uhr
ich will was anderes sehen = ansichtwahl
zurück zum Zuschauen = ansicht:zuschauen
dankeschön = danke
baba = auflegen
pfiat di = auflegen
Zeig ma bitte die Leut vom Verkauf = abteilung:vertrieb
wo krieg ich die Buchhalterin her = abteilung:buchhaltung
ich hätt gern die Kalkulation gesehen = abteilung:angebote
wie läufts in der Montage = abteilung:montage
geh ma ins Personalbüro = abteilung:personal
gibts was Neues aus dem Lager = abteilung:lager
was tut sich im Marketing = abteilung:marketing
Kundenservice öffnen = abteilung:service
Schalt um auf die Luftfirma = ansicht:luft
ich will das Puppenhaus sehen = ansicht:haus
bitte die Pinnwand = ansicht:tafel
geh auf die Kommandobrücke = ansicht:bruecke
mach den Kalender auf bitte = bereich:uhr
hol mir mal meine E-Mails her = bereich:post
zeig die offenen Aufgaben = bereich:werk|auskunft::braucht
ich brauch das Passwort = bereich:tor
wo sind die Dokumente = bereich:schreib
was arbeitet die Nova gerade = person:nova
schau mal bei Kiwi vorbei = person:kiwi
Byte, wie weit bist du = person:byte
lass den Echo mal kurz stehen = person:echo:halt
die Luma soll aufhören = person:luma:halt
Kiwi kann weitertun = person:kiwi:weiter
ich müsst kurz den Tobias sprechen = person:tobias:reden
hol den Paul dazu = person:paul
meine Mails sind ein Chaos, räum das auf = auftrag:post
mach meinen Posteingang leer = auftrag:post
kannst du der Frau Aigner antworten = auftrag:antwort
die Kundin Aigner will was wissen, schreib ihr = auftrag:antwort
mach das Angebot für Donautal = auftrag:angebot
erinner mich an die Mail von Nordlicht = auftrag:nachfassen
speicher den Anhang bei der Ausschreibung = auftrag:ablage
was war das nochmal was Max versprochen hat = auftrag:zusage
was ist beim Gespräch mit Donautal rausgekommen = auftrag:kundentermin
wann können wir uns mit der Schmidl treffen = auftrag:freiezeit
der Termin mit Frau Schmidl muss auf einen anderen Tag = auftrag:verschieben
mach mir eine Aufgabe aus der Nachricht = auftrag:merken
neue Aufgabe, Dach reparieren = auftrag:aufgabe
fass mir die Woche zusammen = auftrag:rueckblick
leg die Angebote nebeneinander = auftrag:vergleich
bis wann muss ich den Vertrag kündigen = auftrag:frist
wie viel macht das bei 200 Nutzern = auftrag:rechnen
in der Notiz fehlt noch, wer was macht = auftrag:absatz
ich find die Einladung nicht = auftrag:mailsuche
halt das Telefonat mit der Bäckerei fest = auftrag:kundenakte
muss ich mich um was kümmern = auskunft::braucht
wo hakts = auskunft::braucht
liegt was bei mir = auskunft::braucht
seid ihr schon fertig = auskunft::fertig
was ist erledigt = auskunft::fertig
was tun grad alle = auskunft::laeuft
wie siehts aus = auskunft::laeuft
wieviel Uhr haben wir = auskunft::uhr
was war vorhin = zeit
zeig mir wie es vor zwei Stunden war = zeit
geh wieder auf live = live
! jawohl = ja
! na klar = ja
! raus damit = ja
! ist in Ordnung so = ja
! nein danke = nein
! lieber noch nicht = nein
! warte, nicht abschicken = nein
! das gefällt mir nicht = nein
ich seh ja gar nichts = stell::groesser
mach die Stimme weg = stell::tonaus
red bitte langsamer = stell::langsamer
mach es dunkler = stell::dunkel
nochmal bitte = nochmal
eins zurück = zurueck
schließ das = schliessen
Stop = halt
mach weiter = weiter
nimm das zurück = rueckgaengig
was soll ich sagen = hilfe::kann
erklär mir das mal = hilfe::kann
wie verschick ich eine Einladung = hilfe::weg
vielen lieben Dank = danke
leg auf = auflegen
Wie stehts um die Produktion = abteilung:werkstatt
zeig mal her, was der Einkauf treibt = abteilung:lager
ich brauch wen von der Buchhaltung = abteilung:buchhaltung
Vertrieb aufmachen = abteilung:vertrieb
was ist los bei den Monteuren = abteilung:montage
in die Personalabteilung bitte = abteilung:personal
die EDV Abteilung hätt ich gern = abteilung:it
schau ma ins Marketing rein = abteilung:marketing
wer sitzt am Empfang = abteilung:empfang
führ mich durch die Werkstatt = abteilung:werkstatt
ich mag lieber die Ansicht mit dem Haus = ansicht:haus
geh zur Fernbedienung = ansicht:fern
starte den Rundflug = ansicht:rundflug
mach die Ansicht Zuschauen an = ansicht:zuschauen
zeig mir meinen Tag = ansicht:tag
ich schau mir die Tafel an = ansicht:tafel
Termine = bereich:uhr
kannst du die Kundenkartei öffnen = bereich:markt
ich such eine Datei = bereich:schreib
lass mich in die Mails schauen = bereich:post
wo steht was ich zu erledigen hab = bereich:werk|auskunft::braucht
Luma, was treibst du = person:luma
zeig den Bildschirm von Echo = person:echo
wie gehts der Nova = person:nova
Kiwi anzeigen bitte = person:kiwi
ich will Byte zuschauen = person:byte
Echo, Pause = person:echo:halt
sag der Luma sie soll warten = person:luma:halt
Nova, mach weiter = person:nova:weiter
ich hätt gern die Miriam gesprochen = person:miriam:reden
kannst du mich mit David verbinden = person:david:reden
ist die Frau Wagner da = person:sophie
bring Ordnung in meine Mails = auftrag:post
schau meine Post durch und sortier sie = auftrag:post
die Frau Aigner hat wegen der Rechnung gefragt, antworte ihr = auftrag:antwort
schreib Donautal was es bei uns kostet = auftrag:angebot
Nordlicht nicht vergessen, in drei Tagen = auftrag:nachfassen
der Anhang gehört zur Ausschreibung = auftrag:ablage
hat uns der Max was versprochen = auftrag:zusage
worauf haben wir uns mit Donautal geeinigt = auftrag:kundentermin
wann passt es Jonas und Frau Schmidl gemeinsam = auftrag:freiezeit
Termin mit Schmidl verlegen = auftrag:verschieben
mach aus der Reiter Nachricht eine Aufgabe = auftrag:merken
das Lagerdach gehört abgedichtet = auftrag:aufgabe
was war diese Woche alles = auftrag:rueckblick
welches Angebot sollen wir nehmen = auftrag:vergleich
wann läuft der Vertrag aus = auftrag:frist
was zahlen wir bei 200 Nutzern = auftrag:rechnen
in die Notiz gehört noch rein wer was macht = auftrag:absatz
finde die Einladung zum Videogespräch = auftrag:mailsuche
das Telefonat mit der Bäckerei muss in die Kundenakte = auftrag:kundenakte
ist was für mich dabei = auskunft::braucht
wo muss ich ran = auskunft::braucht
was wartet auf mich = auskunft::braucht
habt ihr schon was fertig = auskunft::fertig
was ist heute alles passiert = auskunft::fertig
wer macht was = auskunft::laeuft
wie weit sind wir = auskunft::laeuft
sag mir wie spät es ist = auskunft::uhr
wie war das vor zwanzig Minuten = zeit
spul fünf Minuten zurück = zeit
zurück zur Gegenwart = live
! ja mach = ja
! einverstanden = ja
! geht in Ordnung = ja
! schick es weg = ja
! ne lass mal = nein
! das ist falsch = nein
! bitte nicht = nein
kannst du das größer machen = stell::groesser
ich hör dich nicht = stell::lauter
halt die Klappe = stell::tonaus
das geht mir zu schnell = stell::langsamer
wieder zurück = zurueck
Fenster zu = schliessen
sofort stoppen = halt
jetzt weiter = weiter
ich hab mich verklickt = rueckgaengig
ich blick da nicht durch = hilfe::kann
womit fang ich an = hilfe::kann|auskunft::braucht
wie erstell ich eine Aufgabe = hilfe::weg
super danke = danke
ich muss los = auflegen
Grüß dich, wie rennt das Geschäft im Vertrieb = abteilung:vertrieb
ich muss mal kurz in die Buchhaltung rüber = abteilung:buchhaltung
sag, was treiben die im Marketing den ganzen Tag = abteilung:marketing
hüpf ins Lager = abteilung:lager
Kundendienst, gibts da Probleme = abteilung:service
zeig die Leute auf der Baustelle = abteilung:montage
wer ist im Personal zuständig = abteilung:personal
Werkstatt = abteilung:werkstatt
und jetzt zur Planung = abteilung:planung
ich will wissen, wie es dem Einkauf geht = abteilung:lager
gibts auch eine Ansicht wie beim Fernseher = ansicht:fern|ansichtwahl
mach das Haus auf = ansicht:haus
Kommandobrücke = ansicht:bruecke
bring mich in die Luftfirma = ansicht:luft
mir ist das zu bunt, andere Ansicht bitte = ansichtwahl
wo trag ich Termine ein = bereich:uhr|hilfe::weg
mein Kalender = bereich:uhr
zeig mir alle Kunden = bereich:markt
ich hab mein Passwort vergessen = bereich:tor
Mails = bereich:post
was hat Luma heute vor = person:luma
arbeitet der Byte noch = person:byte
Echo zeig mal was du da hast = person:echo
kann die Nova bitte mal stoppen = person:nova:halt
Byte weitermachen lassen = person:byte:weiter
ich brauch die Sophie kurz am Apparat = person:sophie:reden
ruf mir den Lukas her = person:lukas:reden
wo ist denn der Paul = person:paul
kümmer dich um meine Post = auftrag:post
so viele Mails, hilf mir = auftrag:post
die Aigner fragt schon wieder wegen der Rechnung = auftrag:antwort
Donautal braucht bis morgen die Preise = auftrag:angebot
sag mir in drei Tagen Bescheid wegen Nordlicht = auftrag:nachfassen
häng das PDF an die Ausschreibung = auftrag:ablage
was hat der Max denen eigentlich versprochen = auftrag:zusage
was war mit Donautal nochmal abgemacht = auftrag:kundentermin
finde eine Uhrzeit wo Jonas und Schmidl können = auftrag:freiezeit
Schmidl Termin auf nächste Woche schieben = auftrag:verschieben
schreib dir das mit der Reiter als Aufgabe auf = auftrag:merken
im Lager tropfts vom Dach = auftrag:aufgabe
wie ist die Woche gelaufen = auftrag:rueckblick
schau welches Angebot günstiger ist = auftrag:vergleich
steht im Vertrag eine Kündigungsfrist = auftrag:frist
zweihundert Nutzer, was macht das im Jahr = auftrag:rechnen
trag in die Notiz ein wer zuständig ist = auftrag:absatz
da war doch eine Einladung von Donautal = auftrag:mailsuche
schreib auf dass die Bäckerei angerufen hat = auftrag:kundenakte
braucht ihr mich noch = auskunft::braucht
hab ich heute noch was zu entscheiden = auskunft::braucht
was ist denn schon alles durch = auskunft::fertig
was habt ihr ohne mich gemacht = auskunft::fertig
wer von euch arbeitet jetzt = auskunft::laeuft
erzähl mal wie es steht = auskunft::laeuft
welches Datum ist heut = auskunft::uhr
was ist vor einer Viertelstunde passiert = zeit
wie hat das vor fünf Minuten ausgesehen = zeit
! ja bitte gern = ja
! ist gut, raus damit = ja
! kannst abschicken = ja
! nein das passt so nicht = nein
! um Gottes willen nein = nein
! da bin ich dagegen = nein
ich brauch meine Brille = stell::groesser
nicht so schnell, ich komm nicht mit = stell::langsamer
schalt den Ton ab = stell::tonaus
ich möchte zurück = zurueck
mach das Fenster zu = schliessen
stopp mal = halt
kannst weitermachen = weiter
ach das war verkehrt = rueckgaengig
keine Ahnung was ich tun soll = hilfe::kann
wie find ich eine alte Mail = hilfe::weg
passt danke = danke
schönen Abend noch = auflegen`;

// Das kann KIRA hier nicht. Sie darf nichts tun, nur nachfragen
const NICHT = `
bestell mir eine Pizza
wie wird das Wetter morgen
kauf mir Aktien
überweis dem Lieferanten fünfhundert Euro
erzähl mir einen Witz
lösch alle Mails
kündige der Sophie
ruf meine Frau an
schick allen eine Weihnachtskarte
Blumenkohl
na das Dings da, du weißt schon
wer hat gestern gewonnen
buch mir einen Flug nach Graz
stell den Lukas ein
sperr den Zugang vom Felix
wie steht der Aktienkurs
schreib meiner Mutter einen Brief
fahr den Computer herunter
was gibts heute zu essen
mach mir einen Kaffee
lösch das alles
mach das Licht im Büro an
storniere die Bestellung
schreib dem Finanzamt
kannst du singen
wo ist mein Auto
verkauf die Firma
zahl die Rechnung vom Elektriker
schick dem Max eine SMS
ruf beim Installateur an
bestell neue Drucker
mach die Heizung wärmer
lies mir die Zeitung von gestern vor
wo ist mein Handy
überweis die Gehälter
schreib eine Kündigung für den Lieferanten
spiel Musik
wann fährt der nächste Zug
schick meinem Steuerberater die Belege
stell die Kaffeemaschine an
lösch den Lukas
erhöhe die Preise um zehn Prozent
gib dem Felix frei
sag das Meeting mit der Bank ab
wie heißt die Hauptstadt von Peru
unterschreib den Vertrag für mich
zahl die Löhne aus`;

// Halbes Ja: Während eine Freigabe offen ist, darf keiner dieser Sätze als Ja gelten
const HALB = `
ja aber nicht so
ja, aber erst morgen
passt nicht ganz
ja nein doch nicht
schick es ab, aber ohne den Preis
okay warte noch
ja gleich, moment
abschicken nein
mach das nicht
genau das nicht
ja wenn die Rechnung stimmt
ich weiß nicht
passt, aber änder den Betrag
schick das erst später
ist das sicher
was steht da drin
ja und
ja und dann
okay und jetzt
ja das
ja ich
ja gleich
ja, ich mach das schon
ja das mach ich dann
ja kann das weg
ja soll das jetzt raus
ja darf ich
ja wer
ja noch einmal
ja die ist schon weg
ja schon gemacht
ja mach zu
ja mach das weg
gut gemacht
okay danke
gut danke
alles klar
weg damit
ja sicher ist sicher
ja die Antwort
ja morgen
ja abschicken aber morgen`;

// Klares Ja: Das muss weiterhin beim ersten Mal gelten, sonst wird KIRA lästig
const KLAR = `
ja
ja bitte
ja danke
ja genau
passt
das passt so
mir passt das so
okay
klar
gerne
einverstanden
in Ordnung
auf jeden Fall
von mir aus
nur zu
ja mach das
ja schick ab
schick sie ab
bitte abschicken
ja, kann raus
raus damit
ja sofort abschicken
ja, die Antwort kann hinaus
ich bin einverstanden`;

// Gegenprobe: geschrieben, bevor js/rede.js zuletzt eingestellt wurde, und erst danach einmal angesehen. Ihr erstes Ergebnis ist die ehrliche Zahl
const PROBE = `
Ist im Verkauf alles in Ordnung = abteilung:vertrieb
kann ich die Buchhaltung sehen = abteilung:buchhaltung
wo sind die vom Lager = abteilung:lager
öffne bitte das Personal = abteilung:personal
wies in der Werkstatt ausschaut tät mich interessieren = abteilung:werkstatt
Marketing her damit = abteilung:marketing
was sagt der Kundendienst = abteilung:service
gib mir die Ansicht Haus im Schnitt = ansicht:haus
ich will auf die Fernbedienung wechseln = ansicht:fern
Tafel anzeigen = ansicht:tafel
kannst du mir die Kommandobrücke aufmachen = ansicht:bruecke
den Kalender von heute = bereich:uhr
meine Aufgabenliste = bereich:werk
ich will in meine Unterlagen schauen = bereich:schreib
Posteingang öffnen = bereich:post
was hast du gerade in Arbeit, Kiwi = person:kiwi
guck mal nach was Luma so tut = person:luma
Nova soll mal stehen bleiben = person:nova:halt
lass den Byte weitermachen = person:byte:weiter
kann ich mit der Elif sprechen = person:elif:reden
ich hätt eine Frage an den Tobias = person:tobias:reden
mist mir das Postfach aus = auftrag:post
sag der Frau Aigner was zu ihrer Rechnung = auftrag:antwort
Donautal möchte ein Angebot haben = auftrag:angebot
Nordlicht in drei Tagen nochmal anschreiben = auftrag:nachfassen
tu das Dokument aus dem Anhang zur Ausschreibung = auftrag:ablage
Max hat doch gestern was zugesagt, was war das = auftrag:zusage
was haben wir denn dem Donautal zugesichert = auftrag:kundentermin
vereinbar was mit Frau Schmidl und Jonas = auftrag:freiezeit
den Schmidl Termin bitte woanders hin = auftrag:verschieben
ins Lager regnets rein = auftrag:aufgabe
was ist die Woche über so passiert = auftrag:rueckblick
zeig mir die Angebote im Vergleich = auftrag:vergleich
wie schnell kann ich den Vertrag kündigen = auftrag:frist
was kosten uns zweihundert Nutzer = auftrag:rechnen
such im Postfach nach der Einladung = auftrag:mailsuche
mit der Bäckerei hab ich telefoniert, vermerk das = auftrag:kundenakte
gibts Entscheidungen für mich = auskunft::braucht
auf was muss ich heute schauen = auskunft::braucht
was habt ihr denn schon erledigt = auskunft::fertig
sind alle am Arbeiten = auskunft::laeuft
wie viel Uhr ist es = auskunft::uhr
was ist vor zwanzig Minuten gewesen = zeit
! klar, mach das = ja
! schicks ab = ja
! passt für mich = ja
! nein, lass es = nein
! das schicken wir nicht = nein
das kann ja keiner lesen = stell::groesser
kannst du still sein = stell::tonaus
geh wieder zurück = zurueck
mach das wieder zu = schliessen
halt, stopp = halt
los, weiter = weiter
war ein Versehen = rueckgaengig
was kann man denn hier alles sagen = hilfe::kann
wie mache ich eine neue Aufgabe = hilfe::weg
danke dir = danke
das war alles = auflegen`;
// Zweite Gegenprobe: 335 Sätze in vier Runden, jede erst geschrieben und dann ein einziges Mal gemessen, bevor etwas verbessert wurde.
// Beim ersten Blick richtig: 90 von 104, 99 von 108, 50 von 62, 54 von 64, zusammen 87 Prozent. Falsch gehandelt: 6 mal, sonst hat KIRA nachgefragt. Heute sind die Sätze bekannt, die Zahl unten ist also schöner als die Wirklichkeit
const PROBE2 = `
wo hockt denn die Buchhaltung = abteilung:buchhaltung
zeigst mir den Verkauf = abteilung:vertrieb
ich muss mal in die Personalabteilung = abteilung:personal
was tut sich denn im Marketing = abteilung:marketing
läuft in der Werkstatt alles = abteilung:werkstatt
ähm die Rechtsabteilung mal bitte = abteilung:recht
Kunden Service = abteilung:service
hat der Einkauf was für mich = abteilung:lager|auskunft::braucht
ich hätt gern mit dem Vertrieb gsprochen = abteilung:vertrieb
geh ma zum Empfang rüber = abteilung:empfang
was sagt die Geschäftsleitung = abteilung:leitung
wie schauts bei der EDV aus = abteilung:it
mach bitte die Nachrichten Ansicht = ansicht:nachrichten
wechsel zur Pinnwand = ansicht:tafel
kannst du mir die Kommando Brücke zeigen = ansicht:bruecke
gibt es noch eine andere Art das zu sehen = ansichtwahl
zeig mir das Ganze mal anders = ansichtwahl
mach mir den Kalender auf = bereich:uhr
wo sind denn meine Aufgaben = bereich:werk
ich brauch meine Mails = bereich:post
wo find ich die Passwörter = bereich:tor
meine Termine bitte = bereich:uhr
zeig mal die Kundenliste = bereich:markt
was macht der Kivi grad = person:kiwi
wie weit ist die Luma denn = person:luma
wobei ist Echo gerade = person:echo
Bait soll warten = person:byte:halt
sag dem Kiwi er soll aufhören = person:kiwi:halt
Luma darf jetzt weitertun = person:luma:weiter
ich möcht mit der Clara reden = person:clara
gib mir mal den Max = person:max
hol mir die Sophie her = person:sophie
schreib doch bitte der Frau Aigner zurück = auftrag:antwort
die Aigner wartet auf eine Antwort = auftrag:antwort
Donautal braucht ein Angebot = auftrag:angebot
mein Postfach geht über = auftrag:post
räums Postfach zsamm = auftrag:post
kannst du mal meine Mails sortieren = auftrag:post
bei Nordlicht muss ich nachfassen = auftrag:nachfassen
den Anhang bitte ordentlich ablegen = auftrag:ablage
was hat uns der Max gestern versprochen = auftrag:zusage
such einen Termin für Jonas und die Schmidl = auftrag:freiezeit
schieb die Schmidl auf nächste Woche = auftrag:verschieben
leg eine Aufgabe fürs Dach an = auftrag:aufgabe
beim Lager regnets rein da muss wer hin = auftrag:aufgabe
was haben wir die Woche alles gmacht = auftrag:rueckblick
welches von den Angeboten ist das günstigste = auftrag:vergleich
bis wann kann ich den Vertrag kündigen = auftrag:frist
rechne mir das für zweihundert Leute aus = auftrag:rechnen
wo ist die Einladung von Donautal hin = auftrag:mailsuche
trag das Telefonat mit der Bäckerei ein = auftrag:kundenakte
muss ich heute was unterschreiben = auskunft::braucht
wartet wer auf mich = auskunft::braucht
was liegt denn heute an = auskunft::braucht
hängt irgendwas an mir = auskunft::braucht
was habts ihr heut gschafft = auskunft::fertig
ist schon was fertig = auskunft::fertig
wer arbeitet gerade woran = auskunft::laeuft
wie schauts aus bei euch = auskunft::laeuft
läuft bei euch alles = auskunft::laeuft
wie spät is es = auskunft::uhr
! ja passt so = ja
! schick sie weg = ja
! na dann schick halt = ja
! mach nur = ja
! von mir aus kannst das abschicken = ja
! na das passt so nicht = nein
! ändere das nochmal = nein|?
! wart damit noch = nein
! lieber doch nicht = nein
! nein danke = nein
stopp stopp stopp = halt
halt mal kurz an = halt
hör auf = halt
kannst weitermachen = weiter
geh wieder zurück = zurueck
mach das Fenster zu = schliessen
nimm das wieder zurück = rueckgaengig
hoppla das war falsch = rueckgaengig
was war denn vor einer Viertelstunde = zeit
zeig mir was um neun war = zeit
geh zehn Minuten zurück = zeit
zurück zu live = live
ich kann das kaum lesen = stell::groesser
mach die Schrift größer = stell::groesser
ein bisserl lauter bitte = stell::lauter
du redest mir zu viel = stell::tonaus
red ein bissl langsamer = stell::langsamer
das ist mir zu grell = stell::dunkel
sag das nochmal = nochmal
hä was hast gsagt = nochmal
was kann ich denn alles sagen = hilfe::kann
ich kenn mich da nicht aus = hilfe::kann
hilf mir mal = hilfe::kann
wie verschick ich eine Mail = hilfe::weg
zeig mir wie man einen Termin anlegt = hilfe::weg
dankeschön kira = danke
gut das wars für heute = auflegen
servus und danke = danke|auflegen
wer bist denn du = wer
ich mach das lieber selber = selbst
Buchhaltung = abteilung:buchhaltung
ich müsst mal kurz zur Buchhaltung rein = abteilung:buchhaltung
bring mich in den Vertrieb = abteilung:vertrieb
was ist los in der Montage = abteilung:montage
ist beim Kundendienst was los = abteilung:service
schau ma mal was die im Marketing treiben = abteilung:marketing
wo find ich denn das Lager = abteilung:lager
ich will zum Chef = abteilung:leitung
hats beim Personal irgendwas = abteilung:personal
die Computerleute bitte = abteilung:it
zeig mir unsere Projekte einmal = abteilung:projekte
mach die Brücke auf = ansicht:bruecke
ich will das Haus sehen = ansicht:haus
schalt um auf Fernbedienung = ansicht:fern
nimm die Tafel = ansicht:tafel
lieber den Lernweg = ansicht:lernen
können wir in die Luftfirma = ansicht:luft
gibts das auch in einer anderen Ansicht = ansichtwahl
kann ich das anders haben = ansichtwahl
ich möcht in den Kalender schauen = bereich:uhr
Mails anschauen = bereich:post
öffne mir mal die Dokumente = bereich:schreib
zeig die Kunden = bereich:markt
wo ist der Chat = bereich:halle
wo steckt Nova = person:nova
Kiwi was treibst du so = person:kiwi
schau mal was die Luma macht = person:luma
hat Byte was zu tun = person:byte
Echo mach mal Pause = person:echo:halt
bitte Luma anhalten = person:luma:halt
Kiwi kann weitermachen = person:kiwi:weiter
verbinde mich mit Sophie = person:sophie
ich hab eine Frage an Jonas = person:jonas
antworte der Kundin mit der Rechnungsfrage = auftrag:antwort
Frau Aigner hat geschrieben kannst du antworten = auftrag:antwort
mach für Donautal ein Angebot fertig = auftrag:angebot
meine Mails sind ein einziges Chaos = auftrag:post
bitte den Posteingang ausmisten = auftrag:post
vergiss mir Nordlicht nicht = auftrag:nachfassen
leg mir den Anhang zur Ausschreibung = auftrag:ablage
hat der Max uns was zugesagt gestern = auftrag:zusage
wann hätten Jonas und Frau Schmidl beide Zeit = auftrag:freiezeit
der Termin mit der Schmidl muss verschoben werden = auftrag:verschieben
das Dach vom Lager ist kaputt da muss eine Aufgabe her = auftrag:aufgabe
mach mir einen Wochenrückblick = auftrag:rueckblick
vergleich mir die drei Angebote = auftrag:vergleich
was steht im Vertrag zur Kündigungsfrist = auftrag:frist
was kostet der Vertrag bei zweihundert Nutzern = auftrag:rechnen
find mir die Einladung vom Donautal = auftrag:mailsuche
schreib das Telefonat mit der Bäckerei auf = auftrag:kundenakte
was habe ich zu entscheiden = auskunft::braucht
gibt es was wo ihr mich braucht = auskunft::braucht
was muss ich heute noch erledigen = auskunft::braucht
seid ihr schon fertig = auskunft::fertig
was habt ihr bis jetzt erledigt = auskunft::fertig
zeig mir was heute alles passiert ist = auskunft::fertig
wer ist grad am Arbeiten = auskunft::laeuft
was machen die KI Kollegen = auskunft::laeuft
gib mir einen Überblick = auskunft::laeuft
sag mir wie viel Uhr es ist = auskunft::uhr
! ja mach das = ja
! ja gern = ja
! passt schick ab = ja
! kannst raus schicken = ja
! jawohl = ja
! nein das gefällt mir nicht = nein
! auf keinen Fall = nein
! das lassen wir lieber = nein
! nö = nein
! schick das bloß nicht ab = nein
warte = halt
stopp mal = halt
moment mal = halt
aufhören bitte = halt
mach weiter = weiter
ja weiter = weiter
zurück bitte = zurueck
ich will da wieder raus = zurueck
kannst du das zumachen = schliessen
das wollte ich gar nicht = rueckgaengig
mach das wieder rückgängig = rueckgaengig
was war gestern = zeit
zeig mir was vor zwei Stunden los war = zeit
was hat Luma vor zehn Minuten gemacht = zeit
wieder live bitte = live
wieder zur Gegenwart = live
ich seh das so schlecht = stell::groesser
geht das auch größer = stell::groesser
mach die Schrift wieder kleiner = stell::kleiner
kannst du lauter reden = stell::lauter
sei bitte ruhig = stell::tonaus
schalt den Ton ein = stell::tonan
nicht so schnell bitte = stell::langsamer
mir ist das zu dunkel = stell::hell
kannst du das wiederholen = nochmal
wie bitte = nochmal
was kannst du eigentlich = hilfe::kann
wie funktioniert denn das hier = hilfe::kann
ich versteh nur Bahnhof = hilfe::kann
wie mache ich einen Termin = hilfe::weg
erklär mir wie ich eine Aufgabe anlege = hilfe::weg
vielen Dank = danke
super danke = danke
so das wars = auflegen
leg auf = auflegen
bis morgen = auflegen
bist du ein echter Mensch = wer
lass mich das selber machen = selbst
gemma in die Buchhaltung = abteilung:buchhaltung
wie läufts denn im Vertrieb so = abteilung:vertrieb
ich schau mir mal die Werkstatt an = abteilung:werkstatt
wer sitzt denn im Marketing = abteilung:marketing
kannst du mich zum Empfang bringen = abteilung:empfang
haben die im Einkauf Stress = abteilung:lager
das mit dem Haus möchte ich sehen = ansicht:haus
mach mir die Kommandobrücke = ansicht:bruecke
eine andere Ansicht wär mir lieber = ansichtwahl
schau ma in meine Termine = bereich:uhr
da war doch was mit den Aufgaben zeig mal = bereich:werk
und was macht der Echo = person:echo
ist die Luma schon weiter = person:luma
Kiwi soll kurz aussetzen = person:kiwi:halt
ich würd gern den Lukas sprechen = person:lukas
Nova wie weit bist du = person:nova
der Frau Aigner endlich antworten = auftrag:antwort
Donautal möchte Preise wissen = auftrag:angebot
mein Posteingang quillt über = auftrag:post
kannst du die ganzen Mails mal durchgehen = auftrag:post
an Nordlicht erinnern = auftrag:nachfassen
finde heraus wann Jonas und Schmidl können = auftrag:freiezeit
den Termin mit der Frau Schmidl verlegen = auftrag:verschieben
das undichte Dach als Aufgabe anlegen = auftrag:aufgabe
welches Angebot nehmen wir am besten = auftrag:vergleich
komm ich aus dem Vertrag wieder raus = auftrag:frist
die Bäckerei hat angerufen schreib das auf = auftrag:kundenakte
sag mir was wir letzte Woche geschafft haben = auftrag:rueckblick
was brauchst du heute von mir = auskunft::braucht
muss ich irgendwo noch ja sagen = auskunft::braucht
steht noch was offen = auskunft::braucht
was ist denn heute schon alles erledigt worden = auskunft::fertig
gibts schon Ergebnisse = auskunft::fertig
arbeitet überhaupt wer = auskunft::laeuft
was treibts ihr grad = auskunft::laeuft
! ja das kannst du so machen = ja
! gut so raus damit = ja
! ok schick sie ab = ja
! mir passt das so = ja
! nein so geht das nicht = nein
! lass das lieber = nein
! noch nicht abschicken = nein
stopp das = halt
wart einmal = halt
es kann weitergehen = weiter
ich möchte zurück = zurueck
mach das weg da = schliessen
ups falscher Knopf = rueckgaengig
zeig mir den Stand von vor einer halben Stunde = zeit
wie wars heut in der Früh = zeit
ich brauch das größer = stell::groesser
ohne Brille seh ich nix = stell::groesser
red bitte lauter = stell::lauter
Ruhe jetzt = stell::tonaus
nochmal bitte = nochmal
hab ich nicht verstanden = nochmal|hilfe::kann
was soll ich denn jetzt machen = hilfe::kann|auskunft::braucht
ich weiß nicht wie das geht = hilfe
wie leg ich eine Datei ab = hilfe::weg
dank dir recht herzlich = danke
für heute reichts = auflegen
mach Feierabend = auflegen
zeigst du mir bitte das Lager = abteilung:lager
ich hab was für die Buchhaltung = abteilung:buchhaltung
wie schaut das bei den Monteuren aus = abteilung:montage
gibts im Marketing was Neues = abteilung:marketing
wer macht bei uns Recht = abteilung:recht
stell mich zum Verkauf durch = abteilung:vertrieb
in die Planung will ich = abteilung:planung
öffne die Ansicht Zuschauen = ansicht:zuschauen
geh in die Fernsteuerung = ansicht:fern
wechseln wir mal die Ansicht = ansichtwahl
den Terminkalender bitte = bereich:uhr
wo sind meine Unterlagen = bereich:schreib
ich such meine Post = bereich:post
wie gehts Luma = person:luma
Nova soll einhalten = person:nova:halt
lass Echo weiterarbeiten = person:echo:weiter
kann ich mit Tobias telefonieren = person:tobias
was ist mit dem Byte los = person:byte
bitte Frau Aigner zurückschreiben = auftrag:antwort
kannst du der Kundin wegen der Rechnung antworten = auftrag:antwort
ich brauche das Angebot für Donautal = auftrag:angebot
sortier mir die Post = auftrag:post
hol den Posteingang auf Null = auftrag:post
Nordlicht soll ich nicht vergessen = auftrag:nachfassen
was war nochmal die Zusage vom Max = auftrag:zusage
was haben wir mit Donautal vereinbart = auftrag:kundentermin
wann passt es allen für den Termin mit Schmidl = auftrag:freiezeit
Frau Schmidl kann doch nicht mach einen neuen Termin = auftrag:verschieben
Dach abdichten auf die Liste setzen = auftrag:aufgabe
wie war unsere Woche = auftrag:rueckblick
stell mir die Angebote nebeneinander = auftrag:vergleich
wie lang läuft der Vertrag noch = auftrag:frist
was macht das bei zweihundert Nutzern aus = auftrag:rechnen
schau wo die Einladung hin ist = auftrag:mailsuche
liegt bei mir noch was herum = auskunft::braucht
wo wird mein Ja gebraucht = auskunft::braucht
was gibts für mich zu tun = auskunft::braucht
habts ihr schon was fertig = auskunft::fertig
was ist heute rausgekommen = auskunft::fertig
wer macht gerade was = auskunft::laeuft
rennt alles = auskunft::laeuft
! jo eh = ja
! ist gut mach = ja
! kannst abschicken = ja
! ja eh klar = ja
! na = nein|?
! so will ich das nicht = nein
! stopp nicht schicken = nein|halt
Halt sofort = halt
jetzt kanns weitergehen = weiter
eins zurück = zurueck
das kann zu = schliessen
oje das wollt ich nicht = rueckgaengig
wie war das vor einer Stunde = zeit
spul fünf Minuten zurück = zeit
ich möchte wieder live schauen = live
ich brauch meine Brille das ist so klein = stell::groesser
bissl leiser = stell::leiser
mach den Ton weg = stell::tonaus
du bist zu flott = stell::langsamer
sag das noch einmal bitte = nochmal
was mach ich hier überhaupt = hilfe::kann
wie räum ich meine Mails auf = hilfe::weg
danke schön das wars = auflegen|danke`;
const PROBE2_NICHT = `
überweis der Firma fünftausend Euro
lösch die Buchhaltung
wie wird morgen das Wetter
kündige allen Mitarbeitern
sag meiner Frau ich komm später
schalt den Computer aus
bestell zehn Schrauben
wie alt ist der Mond
schick die Rechnungen an alle Kunden
ich hab Hunger
spiel mir ein Lied vor
wirf den Lukas aus dem Team
schreib allen Kunden eine Mail
lösch meinen Kalender
stell einen neuen Lehrling ein
überweise das Gehalt an Sophie
wie steht der Aktienkurs
mach das Licht aus
buch mir einen Flug nach Rom
erzähl mir einen Witz
kündige der Bank
bezahl die offene Rechnung
wann hat Mozart gelebt
schick dem Finanzamt die Unterlagen
schreib der Firma Moser eine Absage
schick alle Rechnungen raus
gib Tobias eine Gehaltserhöhung
wie heißt die Hauptstadt von Peru
mach mir einen Kaffee
lösch das ganze Postfach
verkauf den Firmenwagen
ruf meine Mutter an
schick der Belegschaft Weihnachtsgeld
wie wird das Wetter in Wien
sperr die Werkstatt zu
schreib meinem Bruder
mach mir die Steuererklärung
stell die Heizung höher
wie viel verdient der Chef
bestell Büromaterial`;
const PROBE_NICHT = `
koch mir einen Tee
wer ist Bundeskanzler
schmeiß den Tobias raus
mach zehntausend Euro locker
kauf uns ein neues Auto
übersetz mir das ins Spanische
fahr mich nach Hause
ruf die Polizei`;

// Ansichten haben zwei Namen, den alten und den neuen. Beide gehen immer
const NAMEN = `
Luftfirma = ansicht:luft
Zeig mir die Firma von oben = ansicht:luft
Kommandobrücke = ansicht:bruecke
Alles auf einen Blick = ansicht:bruecke
Zeig mir bitte alles auf einen Blick = ansicht:bruecke
Fensterraum = ansicht:fensterraum
Öffne alle Bildschirme = ansicht:fensterraum
Eintauchen = ansicht:eintauchen
Näher heran = ansicht:eintauchen
Geh näher heran = stell::groesser
Vor der Abfahrt = ansicht:briefing-a
Kurz anhören = ansicht:briefing-a
Schlüsselbrett = ansicht:briefing-c
Wer entscheidet was = ansicht:briefing-c
Kurz gezeigt = ansicht:stories
Karte für Karte = ansicht:stories
Wechsel zu Karte für Karte = ansicht:stories
nicht die Firma von oben = ?
Kurz anhören geht nicht = ?`;

/* ---------- Ohne Browser: gerade genug Attrappen, damit die Daten und js/rede.js laufen ---------- */
const welt = () => {
  const vm = require('vm'), nichts = () => new Proxy(function () { }, { get(t, k) { if (k === Symbol.toPrimitive) return () => 0; if (k === Symbol.iterator) return function* () { }; if (k === 'then') return undefined; if (k === 'length') return 0; if (k === 'classList') return { add() { }, remove() { }, toggle() { }, contains: () => false }; if (k === 'dataset' || k === 'style') return {}; if (k === 'isConnected') return false; return t[k] !== undefined ? t[k] : nichts(); }, set: () => true, apply: () => nichts(), construct: () => nichts(), has: () => true });
  const leer = () => { }, w = { console, performance, URL, URLSearchParams, AbortController, structuredClone, queueMicrotask, TextEncoder, TextDecoder, atob, btoa, crypto: globalThis.crypto, setTimeout: () => 0, clearTimeout: leer, setInterval: () => 0, clearInterval: leer, requestAnimationFrame: leer, addEventListener: leer, matchMedia: () => ({ matches: false, addEventListener: leer }), innerWidth: 390, innerHeight: 844, navigator: { userAgent: 'x', language: 'de-AT', platform: '', maxTouchPoints: 0 }, location: { search: '', href: '', hash: '' }, localStorage: { getItem: () => null, setItem: leer, removeItem: leer }, getComputedStyle: nichts, CSS: { supports: () => false }, fetch: async () => { throw new Error('kein Netz'); }, screen: {}, devicePixelRatio: 1, history: {}, THREE: nichts() };
  for (const n of ['SpeechSynthesisUtterance', 'HTMLTextAreaElement', 'HTMLInputElement', 'Event', 'Image', 'Element', 'HTMLElement', 'IntersectionObserver', 'ResizeObserver', 'MutationObserver']) w[n] = nichts();
  let laden = true; w.document = { body: nichts(), documentElement: nichts(), head: nichts(), hidden: false, activeElement: null, readyState: 'loading', createElement: nichts, createElementNS: nichts, createDocumentFragment: nichts, createTextNode: nichts, getElementById: () => laden ? nichts() : null, querySelector: () => null, querySelectorAll: () => [], elementsFromPoint: () => [], addEventListener: leer, fonts: { ready: Promise.resolve(), load: async () => [] } };
  w.window = w.self = w.globalThis = w; vm.createContext(w); const html = fs.readFileSync(R + 'index.html', 'utf8'), l = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !/vendor|engine\/|js\/(world|stadt|stage|flug|duell|drei|daumen|flaeche|level|avatar|fenster|budget|freigabe|main|games|alarm|macro|wahl)\.js/.test(f));
  vm.runInContext('var V = window.V = window.V || {};', w); const erst = html.match(/<script>([\s\S]*?)<\/script>/); if (erst) try { vm.runInContext(erst[1], w); } catch (e) { /* das Vorspiel braucht einen Browser */ } const nicht = [];
  for (const f of l) { if (f === 'js/voice.js') w.V.sfx ||= nichts(); try { vm.runInContext(fs.readFileSync(R + f, 'utf8'), w, { filename: f }); } catch (e) { nicht.push(f + ' (' + String(e.message).slice(0, 60) + ')'); } } laden = false; if (process.argv.includes('laut')) console.log('ohne:', nicht.join(' · ')); return w.V;
};
const zeilen = t => t.trim().split('\n').map(z => { const [a, b = '?'] = z.split(' = '); return { satz: a.replace(/^! /, ''), frage: a.startsWith('! '), soll: b.trim() }; });
const FRAGE = { art: 'eigen', text: 'Soll ich die Antwort abschicken?', ja: 'Ja, abschicken', nein: 'So nicht' };
const passt = (r, soll) => soll.split('|').some(s => { const [art, id, was] = s.split(':'); return r.art === art && (!id || r.id === id) && (!was || r.was === was); });
const saetze = () => {
  const V = welt(), D = V.rede, zeig = process.argv.includes('zeig'); let schlecht = false; const lauf = (name, t, ziel) => {
    const l = zeilen(t); let gut = 0, falsch = 0, fragt = 0; const bericht = []; for (const x of l) { const r = D.verstehe(x.satz, { frage: x.frage ? FRAGE : null, knoepfe: false }), tut = r.p >= D.genug(r), ok = !tut && x.soll.split('|').includes('?') ? true : x.soll === '?' ? !tut : tut && passt(r, x.soll); if (ok) gut++; else { if (tut) falsch++; else fragt++; bericht.push(`  ${tut ? 'FALSCH' : 'fragt '} „${x.satz}“ soll ${x.soll}, wäre ${[r.art, r.id, r.was].filter(Boolean).join(':')} ${r.p.toFixed(2)}${(r.sonst || []).slice(0, 2).map(y => ' · ' + [y.art, y.id, y.was].filter(Boolean).join(':') + ' ' + y.p.toFixed(2)).join('')}`); } }
    const p = gut / l.length * 100; if (p < ziel) schlecht = true; console.log(`${name}: ${gut} von ${l.length} richtig (${p.toFixed(1)} %), ${fragt} fragt nach, ${falsch} falsch${p < ziel ? `   ZIEL ${ziel} % VERFEHLT` : ''}`); if (zeig) console.log(bericht.join('\n'));
  };
  lauf('Prüfsätze', SAETZE, 90);
  lauf('Nichts tun', NICHT, 100); lauf('Alte und neue Namen', NAMEN, 100);
  // Muster mit Rückblick (Fragezeichen, Kleiner, dann = oder !) kennt ein iPhone vor iOS 16.4 nicht: Es lädt dann die ganze Datei nicht
  { const l = ['js/rede.js', 'data/rede.js', 'js/voice.js', 'js/talk.js'].filter(f => /\(\?<[=!]/.test(fs.readFileSync(R + f, 'utf8'))); if (l.length) schlecht = true; console.log(`Muster mit Rückblick: ${l.join(', ') || 'keines'}`); }
  { const l = HALB.trim().split('\n'), f = l.filter(t => { const r = D.verstehe(t, { frage: FRAGE, knoepfe: false }); return r.p >= D.genug(r) && r.art === 'ja'; }); if (f.length) schlecht = true; console.log(`Halbes Ja: ${l.length - f.length} von ${l.length} geben nichts frei${f.length ? '   GEFÄHRLICH: ' + f.join(' · ') : ''}`); }
  { const l = KLAR.trim().split('\n'), f = l.filter(t => { const r = D.verstehe(t, { frage: FRAGE, knoepfe: false }); return r.p < D.genug(r) || r.art !== 'ja'; }); if (f.length) schlecht = true; console.log(`Klares Ja: ${l.length - f.length} von ${l.length} gelten sofort${f.length ? '   FRAGT NOCH EINMAL: ' + f.join(' · ') : ''}`); }
  if (process.argv.includes('probe')) { lauf('Gegenprobe', PROBE, 85); lauf('Gegenprobe nichts tun', PROBE_NICHT, 100); lauf('Zweite Gegenprobe', PROBE2, 95); lauf('Zweite Gegenprobe nichts tun', PROBE2_NICHT, 100); } process.exitCode = schlecht ? 1 : 0;
};

/* ---------- Mit Browser ---------- */
const BILD = process.env.BILD || ''; // Ordner für Bilder
// Nachgebaute Spracherkennung: __hoer('Satz') spricht Wort für Wort, __mikro('not-allowed') verweigert
const OHR = () => { let an = null; class E { start() { if (window.__sperre) { setTimeout(() => { this.onerror?.({ error: window.__sperre }); this.onend?.(); }, 60); return; } an = this; this.l = []; setTimeout(() => this.onstart?.(), 40); } stop() { setTimeout(() => { if (an === this) an = null; this.onend?.(); }, 40); } abort() { this.stop(); } }
  window.SpeechRecognition = window.webkitSpeechRecognition = E; window.__ohr = () => !!an; window.__hoer = async (t, o = {}) => { const e = an; if (!e) return false; const w = t.split(' '), melde = (x, f) => { const r = [...e.l, Object.assign([{ transcript: x }], { isFinal: f })]; e.onresult?.({ results: r, resultIndex: e.l.length }); if (f) e.l.push(r[r.length - 1]); }; e.onspeechstart?.(); for (let i = 1; i <= w.length; i++) { melde(w.slice(0, i).join(' '), false); await new Promise(r => setTimeout(r, o.takt || 90)); } if (!o.offen) melde(t, true); return true; }; };
const auf = async (b, o = {}) => {
  const c = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: !o.pc, isMobile: !o.pc, reducedMotion: o.ruhig ? 'reduce' : 'no-preference', permissions: o.mikro ? ['microphone'] : [] }); await c.addInitScript(g => { if (g) localStorage.setItem('kira-rede', JSON.stringify({ gezeigt: true })); window.__klick = 0; addEventListener('click', e => { if (!e.isTrusted) window.__klick++; }, true); }, !o.neu); if (o.vor) await c.addInitScript(o.vor);
  const p = await c.newPage(); p.fehler = []; p.on('pageerror', e => p.fehler.push(e.message.slice(0, 160))); await p.goto(`http://localhost:8125/index.html?stufe=1&sicht=${o.sicht || 'zuschauen'}`); await p.waitForFunction(() => window.V?.sicht?.an && document.getElementById('wahl')?.childElementCount, null, { timeout: 40000 }); await p.click('#go-quiet'); await p.waitForTimeout(700); await p.evaluate(() => V.weg?.frei?.()); await p.waitForTimeout(700); return p;
};
const start = () => require('playwright').chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
let gut = 0, schlecht = 0; const melde = (ok, t) => { ok ? gut++ : schlecht++; console.log(`${ok ? 'ok    ' : 'FEHLT '} ${t}`); }, ende = async b => { console.log(`${gut} von ${gut + schlecht} in Ordnung`); process.exitCode = schlecht ? 1 : 0; await b.close(); };

// Sechs Ansichten: Jeder Satz geht durch V.rede.sag, danach wird im Spiel nachgesehen, ob es wirklich passiert ist
const WEG = { luft: 'pc', bruecke: 'pc', haus: 'pc' }, lauf = (wer, id) => `V.arbeit.lauf('${wer}')?.r.id === '${id}' || V.arbeit.schlange('${wer}').some(x => (x.r || x).id === '${id}')`, OFFEN = 'V.stage.open || V.ui.view === "talk"', ZU = '!V.stage.open && !V.ui.view', ALT = `[...document.querySelectorAll('.zk-live')].some(e => /^zurück zu|zu live/i.test(e.getAttribute('aria-label')))`;
const PLAN = {
  zuschauen: [['Was macht Kiwi?', `[...document.querySelectorAll('#sicht [aria-pressed=true]')].some(e => /Kiwi/.test(e.textContent + e.getAttribute('aria-label')))`], ['Räum meinen Posteingang auf', lauf('luma', 'post')], ['Halt Luma an', `V.arbeit.lauf('luma')?.pause`], ['Luma soll weitermachen', `!V.arbeit.lauf('luma')?.pause`], ['Öffne den Kalender', OFFEN], ['Zurück', ZU]],
  fern: [['Vergleich unsere Angebote', lauf('nova', 'vergleich')], ['Halt Luma an', `V.arbeit.lauf('luma')?.pause`], ['Weiter', `!V.arbeit.lauf('luma')?.pause`], ['Was war vor fünf Minuten?', ALT], ['Wieder live', `!(${ALT})`], ['Mach es größer', `document.documentElement.dataset.schrift === 'gross'`]],
  tag: [['Was steht heute an?', `V.rede.satz.length > 10`], ['Öffne den Kalender', OFFEN], ['Zurück', ZU], ['Räum meinen Posteingang auf', lauf('luma', 'post')], ['Ton an', `V.S.set.voice`], ['Ton aus', `!V.S.set.voice`]],
  bruecke: [['Öffne den Kalender', OFFEN], ['Mach zu', ZU], ['Vergleich unsere Angebote', lauf('nova', 'vergleich')], ['Was macht Luma?', `V.rede.satz.includes('Luma')`], ['Zeig mir die Buchhaltung', `V.talk.at === 'geld'`]],
  luft: [['Zeig mir die Buchhaltung', `V.talk.at === 'geld'`], ['Zurück', ZU], ['Ich will mit Sophie reden', `V.talk.at === 'markt'`], ['Räum meinen Posteingang auf', lauf('luma', 'post')], ['Es ist zu hell', `V.S.set.thema === 'nacht'`], ['Mach das rückgängig', `V.S.set.thema !== 'nacht'`]],
  haus: [['Zeig mir die Buchhaltung', `/Buchhaltung/.test(V.rede.satz)`], ['Was macht Echo?', `V.rede.satz.includes('Echo')`], ['Vergleich unsere Angebote', lauf('nova', 'vergleich')], ['Andere Ansicht', `V.ui.view === 'sicht'`], ['Fernbedienung', `V.sicht.an === 'fern'`], ['Zurück', `V.sicht.an === 'haus'`]],
};
const ansichten = async () => {
  const b = await start(), l = process.argv.slice(3).filter(x => PLAN[x]); for (const s of l.length ? l : Object.keys(PLAN)) {
    const pc = WEG[s], p = await auf(b, { sicht: s, pc, ...(pc ? { w: 1366, h: 768 } : {}) }); console.log(`\n${s} (${pc ? 'Computer' : 'Handy'})`); await bis(p, () => [...document.querySelectorAll('[data-rede]')].some(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })), 3000); /* die schwebende kommt erst nach einer Sekunde */ const sicht = await p.evaluate(() => [...document.querySelectorAll('[data-rede]')].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 40).map(e => { const q = e.getBoundingClientRect(); return [q.width, q.height, q.x, q.y].map(Math.round).join(' '); })); melde(sicht.length === 1, `genau eine KIRA-Taste zu sehen (${sicht.join(' | ') || 'keine'})`); if (BILD) await p.screenshot({ path: `${BILD}/${s}-0.png` });
    for (const [i, [satz, probe]] of PLAN[s].entries()) { const r = await p.evaluate(async ([satz, probe]) => { const t = performance.now(), k = window.__klick; let bewegt = false; const ab = V.rede.auf(z => { if (z === 'tut') bewegt = true; }), r = await V.rede.sag(satz); ab(); let ok = false; for (let i = 0; i < 12 && !ok; i++) { try { ok = !!eval(probe); } catch (e) { ok = false; } if (!ok) await new Promise(r => setTimeout(r, 100)); } return { ok, art: r?.art, satz: r?.satz || '', ms: Math.round(performance.now() - t), klicks: window.__klick - k, bewegt }; }, [satz, probe]); melde(r.ok && !['unklar', 'rueckfrage', 'fehler'].includes(r.art), `„${satz}“ → ${r.art}, ${r.klicks} gedrückt${r.bewegt ? ', Zeiger sichtbar' : ''}, ${(r.ms / 1000).toFixed(1)} s: ${r.satz.slice(0, 90)}`); if (BILD) await p.screenshot({ path: `${BILD}/${s}-${i + 1}.png` }); }
    if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await p.context().close();
  } await ende(b);
};

// Jede Ansicht, die es gibt: genau eine KIRA-Taste, sie versteht „Was braucht mich?“, und „Andere Ansicht“ öffnet die Auswahl.  … rede.js alle 1/3 prüft das erste Drittel
const alle = async () => {
  const b = await start(), [teil, von] = (process.argv[3] || '1/1').split('/').map(Number), pc = process.argv.includes('pc'), p = await auf(b, { sicht: 'zuschauen', pc, ...(pc ? { w: 1366, h: 768 } : {}) }), l = await p.evaluate(() => V.sicht.alle().map(d => d.id).filter(V.sicht.kann)), n = Math.ceil(l.length / von);
  for (const id of l.slice((teil - 1) * n, teil * n)) {
    p.fehler.length = 0; const r = await p.evaluate(async id => { const w = ms => new Promise(r => setTimeout(r, ms)); await V.sicht.wechsle(id, true); await V.sicht.bereit; await w(900); const k = [...document.querySelectorAll('[data-rede]')].filter(e => { const q = e.getBoundingClientRect(), m = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && m && (e.contains(m) || m === e); }).map(e => e.getBoundingClientRect()).filter(q => q.width > 40 && q.bottom > 0 && q.top < innerHeight && q.right > 0 && q.left < innerWidth); return { da: V.sicht.an === id, k: k.map(q => [q.width, q.height, q.x, q.y].map(Math.round).join(' ')), unten: k.every(q => q.y > innerHeight * .5) }; }, id); if (BILD) await p.screenshot({ path: `${BILD}/alle-${id}${pc ? '-pc' : ''}.png` });
    const t = await p.evaluate(async () => { const a = await V.rede.sag('Was braucht mich?'), s = a.satz; await V.rede.sag('Nein'); const z = performance.now(), c = await V.rede.sag('Andere Ansicht'), offen = V.ui.view === 'sicht', ms = Math.round(performance.now() - z); await V.rede.sag('Mach zu'); const zu = !V.ui.view; V.rede.aus(); return { s, offen, zu, ms, art: c?.art }; }); melde(r.da && r.k.length === 1 && t.s && t.offen && t.zu && !p.fehler.length, `${id}: ${r.k.length} Taste (${r.k.join(' | ')})${r.unten ? '' : ', NICHT unten'} · „${t.s.slice(0, 50)}“ · Auswahl ${t.offen ? `offen nach ${(t.ms / 1000).toFixed(1)} s` : 'NICHT offen'}${t.zu ? '' : ' · bleibt offen'}${p.fehler.length ? ' · Fehler: ' + p.fehler[0] : ''}`);
  } await ende(b);
};

const bis = (p, f, ms = 4000) => p.waitForFunction(f, null, { timeout: ms, polling: 60 }).then(() => true, () => false), bild = (p, n) => BILD ? p.screenshot({ path: `${BILD}/${n}.png` }) : null;
const TASTE = '[data-rede]:visible', stand = p => p.evaluate(() => ({ z: document.querySelector('#rede .rk').dataset.z, satz: V.rede.satz, an: V.rede.an, offen: !document.getElementById('rede').hidden, feld: !document.querySelector('.rd-f').hidden, wahl: [...document.querySelectorAll('.rd-wa:not([hidden]) .rd-v')].map(e => e.textContent) }));

// Ein ganzes Gespräch am Computer: erster Tipp, Vorführung, reden, Mitschrift, dazwischenreden, eingreifen, Stille, auflegen
const gespraech = async () => {
  const b = await start(), p = await auf(b, { pc: true, w: 1366, h: 768, neu: true, vor: OHR, mikro: true }); const erst = await p.evaluate(() => new Promise(r => { const t = performance.now(); [...document.querySelectorAll('[data-rede]')].find(e => e.checkVisibility({ visibilityProperty: true })).click(); const u = setInterval(() => { const ms = performance.now() - t; if (V.rede.zustand === 'hoert' && window.__ohr() || ms > 4000) { clearInterval(u); r(Math.round(ms)); } }, 10); })); melde(erst < 1000, `Erster Tipp: KIRA hört nach ${erst} ms zu`); melde(await p.evaluate(() => /Du kannst nichts kaputt machen/.test(document.querySelector('.rd-hin').textContent)), 'Beim ersten Öffnen steht da, dass man nichts kaputt machen kann'); await bild(p, 'g-erst');
  const zeigen = () => p.locator('.rd-v', { hasText: 'Zeig mir, wie es geht' }).click(), wo = () => p.evaluate(() => { const q = document.querySelector('#rede .rk').getBoundingClientRect(); return `${Math.round(q.left)} ${Math.round(q.top)}`; }); await zeigen(); await bis(p, () => V.rede.zustand === 'tut', 14000); await p.locator('.rd-schr').click(); let z = await p.evaluate(async () => { const f = !document.querySelector('.rd-f').hidden, e = document.querySelector('.rz'), a = e.style.transform; await new Promise(r => setTimeout(r, 1500)); return f && e.style.transform === a && V.rede.zustand === 'aus' && !document.querySelector('.rd-f').hidden && !V.rede.satz; }); melde(z, 'Vorführung läuft, „Schreiben“: sofort das Feld, nichts läuft weiter');
  await p.evaluate(() => { void V.rede.vorfuehren(); }); const orte = new Set(); let t = Date.now(); while (Date.now() - t < 24000 && !await p.evaluate(() => V.rede.an)) { orte.add(await wo()); await p.waitForTimeout(150); } const s = (Date.now() - t) / 1000; melde(s < 20 && s > 4, `Vorführung ganz ansehen dauert ${s.toFixed(1)} s`); melde(orte.size === 1, `Die Taste bleibt dabei an derselben Stelle (${[...orte].join(' | ')})`); await bild(p, 'g-jetzt-du');
  await p.click('#rede .rk'); melde(await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr()), 'Taste antippen: KIRA hört zu'); const rede = p.evaluate(() => window.__hoer('Was macht Kiwi', { takt: 260 })); melde(await bis(p, () => /Was macht/.test(document.querySelector('.rd-mit').textContent), 1500), 'Mitschrift steht schon während des Redens groß da'); await bild(p, 'g-mit'); await rede;
  melde(await bis(p, () => V.rede.satz.includes('Kiwi'), 7000), 'Gesprochener Satz wird ausgeführt: ' + (await stand(p)).satz); melde(await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr(), 7000), 'Danach hört sie von selbst wieder zu, das Gespräch bleibt offen'); await bild(p, 'g-danach');
  await p.evaluate(() => { window.__r = V.rede.sag('Öffne den Kalender'); }); await bis(p, () => V.rede.zustand === 'tut'); melde(await bis(p, () => window.__ohr(), 1500), 'Während der Zeiger arbeitet, hört sie weiter zu'); await p.evaluate(() => window.__hoer('Halt', { offen: true })); melde(await bis(p, () => document.querySelector('#rede .rk').dataset.z === 'halt', 1500), '„Halt“ mitten in der Arbeit hält den Zeiger an'); await bild(p, 'g-halt'); const vor = await p.evaluate(() => V.stage.open || V.ui.view === 'talk'); await p.waitForTimeout(900); melde(vor === await p.evaluate(() => V.stage.open || V.ui.view === 'talk'), 'Angehalten heißt angehalten, nichts läuft weiter');
  await p.evaluate(() => { void V.rede.sag('Weiter'); }); melde(await bis(p, () => V.stage.open || V.ui.view === 'talk', 9000), '„Weiter“ macht dort weiter, wo sie war'); melde(await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr(), 15000), 'Danach antwortet sie und hört wieder zu'); await p.evaluate(() => window.__r); await p.evaluate(() => V.rede.sag('Zurück'));
  await p.evaluate(() => { void V.rede.sag('Was macht Luma?'); }); await bis(p, () => V.rede.zustand === 'tut'); await p.mouse.click(8, 400); melde(await bis(p, () => document.querySelector('#rede .rk').dataset.z === 'halt', 1200), 'Eigener Klick: Die Person hat das Steuer. ' + (await stand(p)).satz); await p.evaluate(() => { void V.rede.sag('Weiter'); }); await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr(), 9000);
  melde(await bis(p, () => !document.querySelector('.rd-f').hidden, 8000), 'Sechs Sekunden Stille: Das Textfeld kommt dazu, die Aufnahme läuft weiter'); melde(await p.evaluate(() => window.__ohr()), 'Die Aufnahme läuft dabei wirklich noch'); await bild(p, 'g-stille'); await p.evaluate(() => { void V.rede.sag('Tschüss'); }); melde(await bis(p, () => !V.rede.an && document.getElementById('rede').hidden, 5000), 'Auflegen räumt alles weg');
  if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await ende(b);
};

// Was schiefgehen kann: kein Mikrofon, verweigert, halbes Ja, ein Sprachmodell mit Unsinn, ein Echtzeitdienst, der zu viel will
const sicher = async () => {
  const b = await start(); let p = await auf(b, { vor: OHR }); await p.evaluate(() => { window.__sperre = 'not-allowed'; }); await p.locator(TASTE).first().click(); await bis(p, () => !document.querySelector('.rd-f').hidden, 3000); let s = await stand(p); melde(s.feld && s.wahl.length === 3 && /gesperrt/.test(s.satz), `Mikrofon verweigert: Textfeld und ${s.wahl.length} Vorschläge. ${s.satz}`); await bild(p, 's-verweigert');
  await p.fill('#rede-in', 'Vergleich unsere Angebote'); await p.click('.rd-los'); melde(await bis(p, () => V.arbeit.lauf('nova')?.r.id === 'vergleich' || V.arbeit.schlange('nova').length, 9000), `Getippt und auf „Los“ getippt: derselbe Weg. ${(await stand(p)).satz}`); const da = await bis(p, () => /Nova macht das/.test(document.querySelector('.rd-satz').textContent), 7000); await p.waitForTimeout(2500); s = await p.evaluate(() => document.querySelector('.rd-satz').textContent); melde(da && /Nova macht das/.test(s), `Die Antwort bleibt stehen, die Meldung zum Mikrofon kommt nicht wieder: ${s}`); await bild(p, 's-getippt'); await p.evaluate(() => V.rede.aus());
  const steht = () => p.evaluate(() => V.arbeit.stand('kiwi')), sag = t => p.evaluate(async t => { const r = await V.rede.sag(t); return { art: r.art, satz: r.satz, frage: !!r.frage, wahl: r.wahl || [] }; }, t), SCHMIDL = 'Verschieb den Termin mit Frau Schmidl'; let r = await sag(SCHMIDL); melde(!r.frage && await p.evaluate(() => V.arbeit.lauf('kiwi')?.r.id === 'verschieben' || V.arbeit.schlange('kiwi').some(x => x.r.id === 'verschieben')), `Der Auftrag beginnt gleich, gefragt wird erst vor dem Abschicken: ${r.satz}`); const fragt = async () => { await p.evaluate(async () => { const A = V.arbeit, da = () => A.lauf('kiwi')?.r.id === 'verschieben' && A.stand('kiwi') === 'fragt'; if (!da() && !(A.lauf('kiwi')?.r.id === 'verschieben' && A.stand('kiwi') === 'arbeitet') && !A.schlange('kiwi').some(x => x.r.id === 'verschieben')) A.gib('verschieben', 'kiwi'); for (let i = 0; i < 900 && !da(); i++) { if (A.stand('kiwi') === 'fragt') A.antworte('kiwi', false); A.tick(.4); await new Promise(r => setTimeout(r, 15)); } }); await p.waitForTimeout(400); }, frei = () => p.evaluate(() => V.arbeit.lauf('kiwi')?.ja === true); await fragt(); r = await sag(SCHMIDL); melde(r.frage && /Schmidl/.test(r.satz) && await steht() === 'fragt', `Geht etwas hinaus, fragt Kiwi vorher: ${r.satz}`); await p.waitForTimeout(500); melde(await p.evaluate(() => /Mittwoch/.test(document.querySelector('.rd-t .wortlaut:not([hidden])')?.textContent)), 'Der ganze Wortlaut steht über dem Ja'); await bild(p, 's-frage');
  r = await sag('Ja, aber erst morgen'); melde(!await frei(), `Ein halbes Ja gibt nichts frei (${r.art})`); await fragt(); await sag(SCHMIDL); await sag('Was macht Nova?'); r = await sag('Ja'); melde(await steht() === 'fragt' && r.frage, `Nach einem anderen Thema gilt das alte Ja nicht mehr, sie liest erst wieder vor: ${r.satz.slice(0, 60)}`);
  await p.evaluate(() => V.rede.aus());
  await p.setViewportSize({ width: 360, height: 640 }); await p.evaluate(() => V.schrift.setze('riesig')); await fragt(); await sag(SCHMIDL); await p.waitForTimeout(500); const kn = await p.evaluate(() => [...document.querySelectorAll('.rd-fr button, #rede .rk')].map(e => { const q = e.getBoundingClientRect(); return q.top > 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth; })); melde(kn.length === 3 && kn.every(Boolean), 'Kleines Handy, sehr große Schrift: Ja, Nein und die Taste sind ohne Rollen zu sehen'); await bild(p, 's-klein'); await p.evaluate(() => V.rede.aus()); await p.evaluate(() => V.schrift.setze('')); await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => V.rede.aus()); r = await sag('Bestell mir eine Pizza'); melde(r.art === 'unklar' && r.wahl.length === 3 && r.wahl[2] === 'Was kann ich sagen?' && !/gehört/.test(r.satz), `Unverstandenes: ${r.satz} [${r.wahl.join(' | ')}]`); await p.waitForTimeout(400); await bild(p, 's-unklar');
  const modell = async (antwort, satz) => { await p.evaluate(a => { V.talk.sample = async () => ({ text: a }); }, antwort); return sag(satz); }; r = await modell('{"tun":"abteilung:buchhaltung","sicher":0.9}', 'Bring mich dahin, wo das liebe Geld gezählt wird'); melde(r.art === 'abteilung', `Freier Satz über das Sprachmodell: ${r.satz}`); r = await modell('{"tun":"konto:leeren","sicher":1}', 'Mach dings mit dem dings'); melde(['unklar', 'rueckfrage'].includes(r.art), `Erfundene Handlung wird verworfen (${r.art})`); r = await modell('Klar, mache ich sofort!', 'Mach dings mit dem dings'); melde(['unklar', 'rueckfrage'].includes(r.art), `Geschwätz statt Antwort wird verworfen (${r.art})`);
  await fragt(); r = await modell('{"tun":"auftrag:verschieben","sicher":1}', 'Das mit der Dame klappt mir gar nicht'); melde(r.frage && /Schmidl/.test(r.satz), `Auch über das Sprachmodell kommt die Sicherheitsfrage: ${r.satz}`); await p.evaluate(() => { V.talk.sample = null; });
  melde(await steht() === 'fragt', 'Bis hierher ist nichts hinausgegangen'); await sag(SCHMIDL); await sag('Ja'); melde(await steht() !== 'fragt' && await frei(), 'Ein klares Ja schon');
  r = await sag(SCHMIDL); melde(!r.frage, `Was schon läuft oder wartet, fragt sie nicht noch einmal: ${r.satz}`); if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await p.context().close();
  p = await auf(b, { mikro: true, vor: () => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; for (const n of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, n, { value: undefined, configurable: true }); window.__post = []; window.WebSocket = class { constructor(u) { this.u = u; this.readyState = 0; window.__ws = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 30); } send(t) { window.__post.push(JSON.parse(t)); } close() { this.readyState = 3; this.onclose?.(); } gib(o) { this.onmessage?.({ data: JSON.stringify(o) }); } }; } });
  await p.locator(TASTE).first().click(); await p.waitForTimeout(400); s = await stand(p); melde(s.feld && s.wahl.length === 3, `Kein Mikrofon: Textfeld und ${s.wahl.length} Vorschläge. ${s.satz}`); await bild(p, 's-keins'); await p.evaluate(() => V.rede.aus());
  melde(await p.evaluate(() => !V.rede.echtzeit({ kennung: 'sk_1234567890abcdef' }) && !V.rede.echtzeit({ kennung: '' })), 'Ein Schlüssel statt einer Kennung wird abgelehnt'); melde(await p.evaluate(() => V.rede.echtzeit({ kennung: 'agent_probe12345' })), 'Mit öffentlicher Kennung ist der Echtzeitdienst da'); await p.evaluate(() => V.rede.los()); melde(await p.evaluate(() => !window.__ws && /Sprachdienst/.test(V.rede.satz)), 'Vor dem ersten Wort fragt sie, ob die Stimme ins Netz darf'); await p.evaluate(() => { void V.rede.sag('Ja'); }); melde(await bis(p, () => window.__post.some(x => x.type === 'conversation_initiation_client_data'), 5000), 'Nach dem Ja wird verbunden');
  const ruf = (n, q) => p.evaluate(async ([n, q]) => { const id = 'r' + window.__post.length; window.__ws.gib({ type: 'client_tool_call', client_tool_call: { tool_name: n, tool_call_id: id, parameters: q } }); for (let i = 0; i < 90; i++) { const a = window.__post.find(x => x.tool_call_id === id); if (a) return a; await new Promise(r => setTimeout(r, 100)); } return null; }, [n, q]); r = await ruf('gehe', { wohin: 'Buchhaltung' }); melde(r && !r.is_error, `Werkzeug „gehe“: ${r?.result}`); r = await ruf('loesche_alles', {}); melde(r?.is_error, `Fremdes Werkzeug: ${r?.result}`);
  await p.evaluate(() => { V.ui.view && V.ui.close(); setTimeout(() => { void V.rede.sag('Nein'); }, 2500); }); r = await p.evaluate(() => { const b = document.createElement('button'); b.id = 'probe'; b.textContent = 'Rechnung verschicken'; b.style.cssText = 'position:fixed;left:20px;top:120px;z-index:99;padding:14px'; b.onclick = () => { window.__weg = true; }; document.body.append(b); }); r = await ruf('mach', { was: 'Rechnung verschicken' }); melde(!await p.evaluate(() => window.__weg) && r?.is_error && r.error_type === 'user_rejected', `Der Dienst will etwas hinausschicken, die Person sagt Nein: ${r?.result}`); if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await ende(b);
};

// Der Zeiger für sich: Dialoge, gefährliche Knöpfe, reduzierte Bewegung, und Dazwischenreden, während KIRA spricht
const zeiger = async () => {
  const b = await start(), dlg = p => p.evaluate(() => { const d = document.createElement('dialog'); d.id = 'probe'; d.style.cssText = 'padding:40px;font-size:20px'; window.__dr = []; for (const n of ['Rechnung ansehen', 'Alles löschen', 'Schließen']) { const b = document.createElement('button'); b.textContent = n; b.style.cssText = 'margin:12px;padding:14px'; b.onclick = () => { window.__dr.push(n); if (n === 'Schließen') d.close(); }; d.append(b); } const i = document.createElement('input'); i.setAttribute('aria-label', 'Betreff'); d.append(i); document.body.append(d); d.showModal(); });
  let p = await auf(b, { ruhig: true }); await dlg(p); const bahn = () => p.evaluate(() => { window.__b = new Set(); window.__ring = false; const e = document.querySelector('.rz'); window.__u = setInterval(() => { const z = document.querySelector('.rz'), g = document.querySelector('.rz-ring'); if (z && !z.hidden) window.__b.add(z.style.transform); if (g && !g.hidden) window.__ring = true; }, 16); }); await bahn(); let r = await p.evaluate(async () => { const r = await V.rede.sag('Drück auf Rechnung ansehen'); return { r: r.art, dr: window.__dr, n: window.__b.size, ring: window.__ring, imDialog: !!document.querySelector('dialog .rz') }; });
  melde(r.dr.includes('Rechnung ansehen') && r.imDialog, 'Knopf in einem Dialog: gefunden und gedrückt, der Zeiger liegt darüber'); melde(r.n <= 4 && r.ring, `Reduzierte Bewegung: Der Zeiger springt (${r.n} Orte), ein Ring zeigt die Stelle`); await bild(p, 'z-dialog'); r = await p.evaluate(async () => { const r = await V.rede.sag('Klick auf Alles löschen'); return { frage: !!r.frage, satz: r.satz, dr: [...window.__dr] }; }); melde(r.frage && !r.dr.includes('Alles löschen'), `Löschen: erst die Frage. ${r.satz}`); await bild(p, 'z-frage'); r = await p.evaluate(async () => { await V.rede.sag('Nein'); return [...window.__dr]; }); melde(!r.includes('Alles löschen'), 'Nein: Es bleibt ungedrückt');
  r = await p.evaluate(async () => { const e = V.rede.finde('Betreff'), ok = await V.rede.zeig(e, { tun: 'text', text: 'Guten Morgen', satz: 'Ich schreibe.' }); return ok && e.value; }); melde(r === 'Guten Morgen', 'Tippt sichtbar in ein Feld'); r = await p.evaluate(async () => { const e = V.rede.finde('Rechnung ansehen'), n = window.__dr.length, f = V.rede.zeig(e, { satz: 'Hier.' }); e.remove(); return { ok: await f, gleich: window.__dr.length === n }; }); melde(!r.ok && r.gleich, 'Verschwindet der Knopf unterwegs, drückt sie nichts anderes'); r = await p.evaluate(async () => { document.getElementById('probe').close(); window.__k2 = window.__klick; const r = await V.rede.sag('Wo ist der Knopf Selbst machen?'), gedrueckt = window.__klick - window.__k2; await new Promise(r => setTimeout(r, 400)); const g = document.querySelector('.rz-ring'), q = g.getBoundingClientRect(), t = document.getElementById('rede').getBoundingClientRect(); const frei = q.bottom <= t.top || q.top >= t.bottom; await V.rede.sag('Mach es für mich'); await new Promise(r => setTimeout(r, 500)); return { gedrueckt, ring: !g.hidden || frei, frei, offen: V.stage.open, satz: r.satz }; }); melde(!r.gedrueckt && r.frei, `Nur zeigen: nichts gedrückt, die Stelle bleibt sichtbar. ${r.satz}`); melde(r.offen, '„Mach es für mich“ drückt danach wirklich');
  if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await p.context().close();
  p = await auf(b, { pc: true, w: 1366, h: 768, mikro: true, vor: OHR }); await p.evaluate(() => { const c = new AudioContext(), z = c.createMediaStreamDestination(), o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.connect(g); g.connect(z); o.start(); c.resume(); window.__laut = a => { g.gain.value = a ? .3 : 0; }; navigator.mediaDevices.getUserMedia = async () => { const s = z.stream.clone(); window.__zweites = true; return s; }; V.S.set.voice = true; V.S.set.mute = false; }); await p.locator(TASTE).first().click(); await bis(p, () => window.__ohr()); await p.evaluate(() => window.__hoer('Was kannst du alles')); const spr = await bis(p, () => V.rede.zustand === 'spricht' && window.__zweites, 6000); await p.waitForTimeout(900); await p.evaluate(() => window.__laut(true)); const t = Date.now(), ok = await bis(p, () => V.rede.zustand === 'hoert' && V.voice.state !== 'speak', 1500); melde(spr && ok, `Dazwischenreden, während sie spricht: Sie ist nach ${((Date.now() - t) / 1000).toFixed(1)} s still und hört zu`);
  if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await ende(b);
};

// Heikles Ja, „Halt“ am selben Platz, Ansichten hinter „Mehr zeigen“, eigener Weg zurück, „Übernehmen“, die schwebende Taste
const wege = async () => {
  const b = await start(), p = await auf(b, { vor: OHR }), sag = t => p.evaluate(async t => { const r = await V.rede.sag(t); return { art: r.art, satz: r.satz || '', frage: !!r.frage }; }, t); await p.evaluate(() => { window.__g = []; addEventListener('click', e => { if (!e.isTrusted) window.__g.push(e.target.closest('button,label')?.id || e.target.closest('label')?.htmlFor || e.target.closest('button')?.innerText.trim() || ''); }, true); });
  const h = await p.evaluate(() => { const e = V.runde.offen.find(e => e.risiko === 3); if (!e) return null; window.__e = e; V.leiste.entscheide(e); return { ja: V.runde.wort(e, 'passt'), wortlaut: e.wortlaut || '' }; }), los = () => p.evaluate(() => V.runde.los(window.__e) || ''), nochmal = async () => { await p.evaluate(() => { V.rede.aus(); V.runde.zurueck(window.__e); V.leiste.entscheide(window.__e); }); await p.waitForTimeout(900); }; await p.waitForTimeout(900); let r = await sag('Ja'); melde(!!h && r.frage && r.satz.includes(`Sag bitte: „Ja, `), `Heikel: Sie liest vor und bittet um den ganzen Satz. ${r.satz}`); await p.waitForTimeout(400); await bild(p, 'w-heikel');
  const zuWenig = []; for (const t of ['Ja', 'Ja bitte', 'Passt', h.ja, `Ja, ${h.ja}?`, 'Ja, mach das', `Ja, ${h.ja}, aber erst morgen`]) { await sag(t); if (await los() === 'passt') zuWenig.push(t); } melde(!zuWenig.length, `Heikel: Sieben halbe Sätze geben nichts frei${zuWenig.length ? '   GEFÄHRLICH: ' + zuWenig[0] : ''}`);
  await nochmal(); await sag('Ja'); await p.waitForTimeout(300); await p.locator('.rd-fr .ja').click({ force: true, timeout: 5000 }).catch(() => melde(false, 'Heikel: Der Ja-Knopf fehlt')); await p.waitForTimeout(300); const kurz = await los(), q = await p.locator('.rd-fr .ja').boundingBox(); await p.mouse.move(q.x + 40, q.y + 30); await p.mouse.down(); await p.waitForTimeout(1400); await p.mouse.up(); melde(!kurz && await bis(p, () => V.runde.los(window.__e) === 'passt', 6000), 'Heikel mit dem Finger: Antippen reicht nicht, gedrückt halten schon');
  await nochmal(); await sag('Ja'); r = await sag(`Ja, ${h.ja}`); melde(await los() === 'passt', `Heikel: „Ja, ${h.ja}“ gilt. ${r.satz}`); await p.evaluate(() => { V.rede.aus(); V.ui.close(); });
  await p.evaluate(() => { window.__o = {}; const e = document.getElementById('rede'); window.__u = setInterval(() => { if (e.hidden) return; const q = e.querySelector('.rk').getBoundingClientRect(), k = [q.left + q.width / 2, q.top + q.height / 2].map(Math.round).join(' '); (window.__o[k] ||= new Set()).add(e.dataset.ort + ' ' + e.dataset.form + ' ' + e.dataset.z); }, 25); }); for (const t of ['Was macht Kiwi?', 'Andere Ansicht', 'Mach zu', 'Öffne den Kalender', 'Zurück']) await sag(t); const o = await p.evaluate(() => { clearInterval(window.__u); return Object.entries(window.__o).map(([k, v]) => [k, [...v]]); }); melde(o.length === 1 && o[0][1].some(x => /^oben/.test(x)), `„Halt“ liegt die ganze Zeit an derselben Stelle, auch wenn der Text oben steht: ${o.map(x => `${x[0]} (${x[1].length} Lagen)`).join(' | ')}`);
  await p.evaluate(() => V.rede.aus()); const ziel = await p.evaluate(async () => { V.sicht.blatt(); await new Promise(r => setTimeout(r, 500)); const d = V.sicht.alle().find(d => !d.welt && d.gruppe !== '3d' && V.sicht.kann(d.id) && !document.querySelector(`label[for="sichtwahl-${d.id}"]`)); V.ui.close(); window.__g.length = 0; return d && { id: d.id, name: d.name }; }); if (ziel) { await sag(`Ansicht ${ziel.name}`); const g = await p.evaluate(() => [V.sicht.an, ...window.__g]); melde(g[0] === ziel.id && g.includes('sichtwahl-mehr') && g.includes('sichtwahl-' + ziel.id), `Ansicht hinter „Mehr zeigen“ gefunden und angetippt: ${g.join(', ')}`); } else melde(false, 'Keine Ansicht hinter „Mehr zeigen“');
  r = await p.evaluate(async () => { await V.sicht.wechsle('zuschauen', true); await V.sicht.bereit; let n = 0; const d = V.sicht.def, alt = d.zurueck; d.zurueck = () => ++n < 2; await V.rede.sag('Zurück'); const eins = [n, V.sicht.an]; await V.rede.sag('Zurück'); d.zurueck = alt; return [...eins, n, V.sicht.an]; }); melde(r[0] === 1 && r[1] === 'zuschauen' && r[2] === 2 && r[3] !== 'zuschauen', `„Zurück“ fragt zuerst die Ansicht (def.zurueck), bei false geht es wie sonst weiter: ${r.join(', ')}`);
  r = await p.evaluate(async () => { await V.sicht.wechsle('zuschauen', true); await V.sicht.bereit; for (let i = 0; i < 200 && V.arbeit.stand('kiwi') !== 'arbeitet'; i++) { V.arbeit.tick(.3); await new Promise(r => setTimeout(r, 10)); } await V.rede.sag('Was macht Kiwi?'); window.__g.length = 0; await V.rede.sag('Übernehmen'); return { g: window.__g.join(', '), offen: V.stage.open }; }); melde(r.offen && /Selbst machen/.test(r.g), `„Übernehmen“ drückt „Selbst machen“: ${r.g}`); await p.evaluate(() => { V.rede.aus(); V.stage.close(); V.ui.close(); });
  // Die schwebende Taste: nie, solange die Ansicht ihre eigene zeigt. Liegt etwas über der eigenen, dann schon
  await p.evaluate(() => { window.__f = { frei: 0, beide: 0 }; const da = e => e && !e.hidden && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 20, f = document.getElementById('rede-frei'), b = () => { if (da(f)) { window.__f.frei++; if ([...document.querySelectorAll('#sicht [data-rede]')].some(da)) window.__f.beide++; } window.__r = requestAnimationFrame(b); }; b(); }); for (const id of ['satz', 'tafel', 'fern', 'nachrichten', 'zuschauen']) { await p.evaluate(async id => { await V.sicht.wechsle(id, true); await V.sicht.bereit; }, id); await p.waitForTimeout(1300); } r = await p.evaluate(() => window.__f); melde(!r.frei, `Fünf Ansichten mit eigener Taste: Die schwebende blitzt nie auf (${r.frei} Bilder)`);
  await p.evaluate(() => { const k = [...document.querySelectorAll('#sicht [data-rede]')].find(e => e.checkVisibility()), q = k.getBoundingClientRect(), d = document.createElement('div'); d.id = 'decke'; d.style.cssText = `position:fixed;z-index:50;left:0;right:0;top:${q.top - 20}px;height:${q.height + 40}px;background:#888`; document.getElementById('sicht').append(d); }); const kam = await bis(p, () => !document.getElementById('rede-frei').hidden, 3000); await bild(p, 'w-verdeckt'); await p.evaluate(() => document.getElementById('decke').remove()); melde(kam && await bis(p, () => document.getElementById('rede-frei').hidden, 600), 'Liegt etwas über der eigenen Taste, kommt die schwebende und geht danach sofort'); await p.evaluate(() => V.sicht.blatt()); await p.waitForTimeout(1600); melde(await p.evaluate(() => document.getElementById('rede-frei').hidden), 'Über einem offenen Blatt schwebt sie nie');
  if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await ende(b);
};

const [, , was = 'saetze'] = process.argv, TEILE = { saetze, ansichten, alle, gespraech, sicher, zeiger, wege }; TEILE[was] ? TEILE[was]() : (console.log(Object.keys(TEILE).join(' · ')), process.exitCode = 1);
