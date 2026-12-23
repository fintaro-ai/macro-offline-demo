// Prüft js/rede.js. Ohne Browser:  node tools/pruefen/rede.js saetze [zeig]
// Mit Browser (Server auf 8125):   sh tools/pruefen/allein.sh node tools/pruefen/rede.js ansichten [zuschauen fern …]   ·   … rede.js gespraech   ·   … rede.js sicher   ·   … rede.js zeiger   ·   BILD=ordner legt Bilder ab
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
was steht da drin`;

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
const PROBE_NICHT = `
koch mir einen Tee
wer ist Bundeskanzler
schmeiß den Tobias raus
mach zehntausend Euro locker
kauf uns ein neues Auto
übersetz mir das ins Spanische
fahr mich nach Hause
ruf die Polizei`;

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
    const l = zeilen(t); let gut = 0, falsch = 0, fragt = 0; const bericht = []; for (const x of l) { const r = D.verstehe(x.satz, { frage: x.frage ? FRAGE : null, knoepfe: false }), tut = r.p >= D.genug(r), ok = x.soll === '?' ? !tut : tut && passt(r, x.soll); if (ok) gut++; else { if (tut) falsch++; else fragt++; bericht.push(`  ${tut ? 'FALSCH' : 'fragt '} „${x.satz}“ soll ${x.soll}, wäre ${[r.art, r.id, r.was].filter(Boolean).join(':')} ${r.p.toFixed(2)}${(r.sonst || []).slice(0, 2).map(y => ' · ' + [y.art, y.id, y.was].filter(Boolean).join(':') + ' ' + y.p.toFixed(2)).join('')}`); } }
    const p = gut / l.length * 100; if (p < ziel) schlecht = true; console.log(`${name}: ${gut} von ${l.length} richtig (${p.toFixed(1)} %), ${fragt} fragt nach, ${falsch} falsch${p < ziel ? `   ZIEL ${ziel} % VERFEHLT` : ''}`); if (zeig) console.log(bericht.join('\n'));
  };
  lauf('Prüfsätze', SAETZE, 90);
  lauf('Nichts tun', NICHT, 100);
  { const l = HALB.trim().split('\n'), f = l.filter(t => { const r = D.verstehe(t, { frage: FRAGE, knoepfe: false }); return r.p >= D.genug(r) && r.art === 'ja'; }); if (f.length) schlecht = true; console.log(`Halbes Ja: ${l.length - f.length} von ${l.length} geben nichts frei${f.length ? '   GEFÄHRLICH: ' + f.join(' · ') : ''}`); }
  if (process.argv.includes('probe')) { lauf('Gegenprobe', PROBE, 85); lauf('Gegenprobe nichts tun', PROBE_NICHT, 100); } process.exitCode = schlecht ? 1 : 0;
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
const WEG = { luft: 'pc', bruecke: 'pc', haus: 'pc' }, lauf = (wer, id) => `V.arbeit.lauf('${wer}')?.r.id === '${id}' || V.arbeit.schlange('${wer}').some(x => (x.r || x).id === '${id}')`, OFFEN = 'V.stage.open || V.ui.view === "talk"', ZU = '!V.stage.open && !V.ui.view', ALT = `[...document.querySelectorAll('.zk-live')].some(e => /zu live/i.test(e.getAttribute('aria-label')))`;
const PLAN = {
  zuschauen: [['Was macht Kiwi?', `[...document.querySelectorAll('#sicht [aria-pressed=true]')].some(e => /Kiwi/.test(e.textContent + e.getAttribute('aria-label')))`], ['Räum meinen Posteingang auf', lauf('luma', 'post')], ['Halt Luma an', `V.arbeit.lauf('luma')?.pause`], ['Luma soll weitermachen', `!V.arbeit.lauf('luma')?.pause`], ['Öffne den Kalender', OFFEN], ['Zurück', ZU]],
  fern: [['Beantworte die Mail von Frau Aigner', lauf('luma', 'antwort')], ['Halt Luma an', `V.arbeit.lauf('luma')?.pause`], ['Weiter', `!V.arbeit.lauf('luma')?.pause`], ['Was war vor fünf Minuten?', ALT], ['Wieder live', `!(${ALT})`], ['Mach es größer', `document.documentElement.dataset.redegross === '1'`]],
  tag: [['Was steht heute an?', `V.rede.satz.length > 10`], ['Öffne den Kalender', OFFEN], ['Zurück', ZU], ['Räum meinen Posteingang auf', lauf('luma', 'post')], ['Ton an', `V.S.set.voice`], ['Ton aus', `!V.S.set.voice`]],
  bruecke: [['Öffne den Kalender', OFFEN], ['Mach zu', ZU], ['Vergleich unsere Angebote', lauf('nova', 'vergleich')], ['Was macht Luma?', `V.rede.satz.includes('Luma')`], ['Zeig mir die Buchhaltung', `V.talk.at === 'geld'`]],
  luft: [['Zeig mir die Buchhaltung', `V.talk.at === 'geld'`], ['Zurück', ZU], ['Ich will mit Sophie reden', `V.talk.at === 'markt'`], ['Räum meinen Posteingang auf', lauf('luma', 'post')], ['Es ist zu hell', `V.S.set.thema === 'nacht'`], ['Mach das rückgängig', `V.S.set.thema !== 'nacht'`]],
  haus: [['Zeig mir die Buchhaltung', `/Buchhaltung/.test(V.rede.satz)`], ['Was macht Echo?', `V.rede.satz.includes('Echo')`], ['Vergleich unsere Angebote', lauf('nova', 'vergleich')], ['Andere Ansicht', `V.ui.view === 'sicht'`], ['Fernbedienung', `V.sicht.an === 'fern'`], ['Zurück', `V.sicht.an === 'haus'`]],
};
const ansichten = async () => {
  const b = await start(), l = process.argv.slice(3).filter(x => PLAN[x]); for (const s of l.length ? l : Object.keys(PLAN)) {
    const pc = WEG[s], p = await auf(b, { sicht: s, pc, ...(pc ? { w: 1366, h: 768 } : {}) }); console.log(`\n${s} (${pc ? 'Computer' : 'Handy'})`); const sicht = await p.evaluate(() => [...document.querySelectorAll('[data-rede]')].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 40).map(e => { const q = e.getBoundingClientRect(); return [q.width, q.height, q.x, q.y].map(Math.round).join(' '); })); melde(sicht.length === 1, `genau eine KIRA-Taste zu sehen (${sicht.join(' | ') || 'keine'})`); if (BILD) await p.screenshot({ path: `${BILD}/${s}-0.png` });
    for (const [i, [satz, probe]] of PLAN[s].entries()) { const r = await p.evaluate(async ([satz, probe]) => { const t = performance.now(), k = window.__klick; let bewegt = false; const ab = V.rede.auf(z => { if (z === 'tut') bewegt = true; }), r = await V.rede.sag(satz); ab(); let ok = false; for (let i = 0; i < 12 && !ok; i++) { try { ok = !!eval(probe); } catch (e) { ok = false; } if (!ok) await new Promise(r => setTimeout(r, 100)); } return { ok, art: r?.art, satz: r?.satz || '', ms: Math.round(performance.now() - t), klicks: window.__klick - k, bewegt }; }, [satz, probe]); melde(r.ok && !['unklar', 'rueckfrage', 'fehler'].includes(r.art), `„${satz}“ → ${r.art}, ${r.klicks} gedrückt${r.bewegt ? ', Zeiger sichtbar' : ''}, ${(r.ms / 1000).toFixed(1)} s: ${r.satz.slice(0, 90)}`); if (BILD) await p.screenshot({ path: `${BILD}/${s}-${i + 1}.png` }); }
    if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await p.context().close();
  } await ende(b);
};

const bis = (p, f, ms = 4000) => p.waitForFunction(f, null, { timeout: ms, polling: 60 }).then(() => true, () => false), bild = (p, n) => BILD ? p.screenshot({ path: `${BILD}/${n}.png` }) : null;
const TASTE = '[data-rede]:visible', stand = p => p.evaluate(() => ({ z: document.querySelector('#rede .rk').dataset.z, satz: V.rede.satz, an: V.rede.an, offen: !document.getElementById('rede').hidden, feld: !document.querySelector('.rd-f').hidden, wahl: [...document.querySelectorAll('.rd-wa:not([hidden]) .rd-v')].map(e => e.textContent) }));

// Ein ganzes Gespräch am Computer: Vorführung, reden, Mitschrift, dazwischenreden, eingreifen, Stille, auflegen
const gespraech = async () => {
  const b = await start(), p = await auf(b, { pc: true, w: 1366, h: 768, neu: true, vor: OHR, mikro: true }); let t = Date.now(); await p.locator(TASTE).first().click(); await p.waitForTimeout(1200); await bild(p, 'g-vor'); const da = await bis(p, () => V.rede.an, 24000), s = (Date.now() - t) / 1000; melde(da && s < 20, `Vorführung beim ersten Antippen dauert ${s.toFixed(1)} s`); await bild(p, 'g-jetzt-du');
  await p.click('#rede .rk'); melde(await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr()), 'Taste antippen: KIRA hört zu'); const rede = p.evaluate(() => window.__hoer('Was macht Kiwi', { takt: 260 })); melde(await bis(p, () => /Was macht/.test(document.querySelector('.rd-mit').textContent), 1500), 'Mitschrift steht schon während des Redens groß da'); await bild(p, 'g-mit'); await rede;
  melde(await bis(p, () => V.rede.satz.includes('Kiwi'), 7000), 'Gesprochener Satz wird ausgeführt: ' + (await stand(p)).satz); melde(await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr(), 7000), 'Danach hört sie von selbst wieder zu, das Gespräch bleibt offen'); await bild(p, 'g-danach');
  await p.evaluate(() => { window.__r = V.rede.sag('Öffne den Kalender'); }); await bis(p, () => V.rede.zustand === 'tut'); melde(await bis(p, () => window.__ohr(), 1500), 'Während der Zeiger arbeitet, hört sie weiter zu'); await p.evaluate(() => window.__hoer('Halt', { offen: true })); melde(await bis(p, () => document.querySelector('#rede .rk').dataset.z === 'halt', 1500), '„Halt“ mitten in der Arbeit hält den Zeiger an'); await bild(p, 'g-halt'); const vor = await p.evaluate(() => V.stage.open || V.ui.view === 'talk'); await p.waitForTimeout(900); melde(vor === await p.evaluate(() => V.stage.open || V.ui.view === 'talk'), 'Angehalten heißt angehalten, nichts läuft weiter');
  await p.evaluate(() => { void V.rede.sag('Weiter'); }); melde(await bis(p, () => V.stage.open || V.ui.view === 'talk', 9000), '„Weiter“ macht dort weiter, wo sie war'); melde(await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr(), 9000), 'Danach antwortet sie und hört wieder zu'); await p.evaluate(() => window.__r); await p.evaluate(() => V.rede.sag('Zurück'));
  await p.evaluate(() => { void V.rede.sag('Was macht Luma?'); }); await bis(p, () => V.rede.zustand === 'tut'); await p.mouse.click(8, 400); melde(await bis(p, () => document.querySelector('#rede .rk').dataset.z === 'halt', 1200), 'Eigener Klick: Die Person hat das Steuer. ' + (await stand(p)).satz); await p.evaluate(() => { void V.rede.sag('Weiter'); }); await bis(p, () => V.rede.zustand === 'hoert' && window.__ohr(), 9000);
  melde(await bis(p, () => !document.querySelector('.rd-f').hidden, 8000), 'Sechs Sekunden Stille: Das Textfeld kommt dazu, die Aufnahme läuft weiter'); melde(await p.evaluate(() => window.__ohr()), 'Die Aufnahme läuft dabei wirklich noch'); await bild(p, 'g-stille'); await p.evaluate(() => { void V.rede.sag('Tschüss'); }); melde(await bis(p, () => !V.rede.an && document.getElementById('rede').hidden, 5000), 'Auflegen räumt alles weg');
  if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await ende(b);
};

// Was schiefgehen kann: kein Mikrofon, verweigert, halbes Ja, ein Sprachmodell mit Unsinn, ein Echtzeitdienst, der zu viel will
const sicher = async () => {
  const b = await start(); let p = await auf(b, { vor: OHR }); await p.evaluate(() => { window.__sperre = 'not-allowed'; }); await p.locator(TASTE).first().click(); await bis(p, () => !document.querySelector('.rd-f').hidden, 3000); let s = await stand(p); melde(s.feld && s.wahl.length === 3 && /gesperrt/.test(s.satz), `Mikrofon verweigert: Textfeld und ${s.wahl.length} Vorschläge. ${s.satz}`); await bild(p, 's-verweigert');
  await p.fill('#rede-in', 'Vergleich unsere Angebote'); await p.click('.rd-los'); melde(await bis(p, () => V.arbeit.lauf('nova')?.r.id === 'vergleich' || V.arbeit.schlange('nova').length, 9000), 'Getippt geht derselbe Weg'); await p.evaluate(() => V.rede.aus());
  const hat = `(V.arbeit.lauf('kiwi')?.r.id === 'verschieben' || V.arbeit.schlange('kiwi').some(x => (x.r || x).id === 'verschieben'))`, sag = t => p.evaluate(async t => { const r = await V.rede.sag(t); return { art: r.art, satz: r.satz, frage: !!r.frage, wahl: r.wahl || [] }; }, t); let r = await sag('Verschieb den Termin mit Frau Schmidl'); melde(r.frage && !await p.evaluate(hat), `Geht etwas hinaus, fragt sie vorher: ${r.satz}`); await p.waitForTimeout(500); await bild(p, 's-frage');
  r = await sag('Ja, aber erst morgen'); melde(!await p.evaluate(hat), `Ein halbes Ja gibt nichts frei (${r.art})`); r = await sag('Verschieb den Termin mit Frau Schmidl'); r = await sag('Ja'); melde(await p.evaluate(hat), 'Ein klares Ja schon'); r = await sag('Bestell mir eine Pizza'); melde(r.art === 'unklar' && r.wahl.length === 3, `Unverstandenes: ${r.satz} [${r.wahl.join(' | ')}]`); await p.waitForTimeout(400); await bild(p, 's-unklar');
  const modell = async (antwort, satz) => { await p.evaluate(a => { V.talk.sample = async () => ({ text: a }); }, antwort); return sag(satz); }; r = await modell('{"tun":"abteilung:buchhaltung","sicher":0.9}', 'Bring mich dahin, wo das liebe Geld gezählt wird'); melde(r.art === 'abteilung', `Freier Satz über das Sprachmodell: ${r.satz}`); r = await modell('{"tun":"konto:leeren","sicher":1}', 'Mach dings mit dem dings'); melde(['unklar', 'rueckfrage'].includes(r.art), `Erfundene Handlung wird verworfen (${r.art})`); r = await modell('Klar, mache ich sofort!', 'Mach dings mit dem dings'); melde(['unklar', 'rueckfrage'].includes(r.art), `Geschwätz statt Antwort wird verworfen (${r.art})`);
  await p.evaluate(() => V.arbeit.stopp('kiwi')); r = await modell('{"tun":"auftrag:verschieben","sicher":1}', 'Das mit der Dame klappt mir gar nicht'); melde(r.frage, 'Auch über das Sprachmodell kommt die Sicherheitsfrage'); await sag('Nein'); await p.evaluate(() => { V.talk.sample = null; }); if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await p.context().close();
  p = await auf(b, { mikro: true, vor: () => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; for (const n of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, n, { value: undefined, configurable: true }); window.__post = []; window.WebSocket = class { constructor(u) { this.u = u; this.readyState = 0; window.__ws = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 30); } send(t) { window.__post.push(JSON.parse(t)); } close() { this.readyState = 3; this.onclose?.(); } gib(o) { this.onmessage?.({ data: JSON.stringify(o) }); } }; } });
  await p.locator(TASTE).first().click(); await p.waitForTimeout(400); s = await stand(p); melde(s.feld && s.wahl.length === 3, `Kein Mikrofon: Textfeld und ${s.wahl.length} Vorschläge. ${s.satz}`); await bild(p, 's-keins'); await p.evaluate(() => V.rede.aus());
  melde(await p.evaluate(() => !V.rede.echtzeit({ kennung: 'sk_1234567890abcdef' }) && !V.rede.echtzeit({ kennung: '' })), 'Ein Schlüssel statt einer Kennung wird abgelehnt'); melde(await p.evaluate(() => V.rede.echtzeit({ kennung: 'agent_probe12345' })), 'Mit öffentlicher Kennung ist der Echtzeitdienst da'); await p.evaluate(() => V.rede.los()); melde(await p.evaluate(() => !window.__ws && /Sprachdienst/.test(V.rede.satz)), 'Vor dem ersten Wort fragt sie, ob die Stimme ins Netz darf'); await p.evaluate(() => { void V.rede.sag('Ja'); }); melde(await bis(p, () => window.__post.some(x => x.type === 'conversation_initiation_client_data'), 5000), 'Nach dem Ja wird verbunden');
  const ruf = (n, q) => p.evaluate(async ([n, q]) => { const id = 'r' + window.__post.length; window.__ws.gib({ type: 'client_tool_call', client_tool_call: { tool_name: n, tool_call_id: id, parameters: q } }); for (let i = 0; i < 90; i++) { const a = window.__post.find(x => x.tool_call_id === id); if (a) return a; await new Promise(r => setTimeout(r, 100)); } return null; }, [n, q]); r = await ruf('gehe', { wohin: 'Buchhaltung' }); melde(r && !r.is_error, `Werkzeug „gehe“: ${r?.result}`); r = await ruf('loesche_alles', {}); melde(r?.is_error, `Fremdes Werkzeug: ${r?.result}`);
  await p.evaluate(() => { V.ui.view && V.ui.close(); setTimeout(() => { void V.rede.sag('Nein'); }, 2500); }); r = await ruf('auftrag', { satz: 'Verschieb den Termin mit Frau Schmidl' }); melde(r?.is_error && r.error_type === 'user_rejected', `Der Dienst will etwas hinausschicken, die Person sagt Nein: ${r?.result}`); if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await ende(b);
};

// Der Zeiger für sich: Dialoge, gefährliche Knöpfe, reduzierte Bewegung, und Dazwischenreden, während KIRA spricht
const zeiger = async () => {
  const b = await start(), dlg = p => p.evaluate(() => { const d = document.createElement('dialog'); d.id = 'probe'; d.style.cssText = 'padding:40px;font-size:20px'; window.__dr = []; for (const n of ['Rechnung ansehen', 'Alles löschen', 'Schließen']) { const b = document.createElement('button'); b.textContent = n; b.style.cssText = 'margin:12px;padding:14px'; b.onclick = () => { window.__dr.push(n); if (n === 'Schließen') d.close(); }; d.append(b); } const i = document.createElement('input'); i.setAttribute('aria-label', 'Betreff'); d.append(i); document.body.append(d); d.showModal(); });
  let p = await auf(b, { ruhig: true }); await dlg(p); const bahn = () => p.evaluate(() => { window.__b = new Set(); window.__ring = false; const e = document.querySelector('.rz'); window.__u = setInterval(() => { const z = document.querySelector('.rz'), g = document.querySelector('.rz-ring'); if (z && !z.hidden) window.__b.add(z.style.transform); if (g && !g.hidden) window.__ring = true; }, 16); }); await bahn(); let r = await p.evaluate(async () => { const r = await V.rede.sag('Drück auf Rechnung ansehen'); return { r: r.art, dr: window.__dr, n: window.__b.size, ring: window.__ring, imDialog: !!document.querySelector('dialog .rz') }; });
  melde(r.dr.includes('Rechnung ansehen') && r.imDialog, 'Knopf in einem Dialog: gefunden und gedrückt, der Zeiger liegt darüber'); melde(r.n <= 4 && r.ring, `Reduzierte Bewegung: Der Zeiger springt (${r.n} Orte), ein Ring zeigt die Stelle`); await bild(p, 'z-dialog'); r = await p.evaluate(async () => { const r = await V.rede.sag('Klick auf Alles löschen'); return { frage: !!r.frage, satz: r.satz, dr: [...window.__dr] }; }); melde(r.frage && !r.dr.includes('Alles löschen'), `Löschen: erst die Frage. ${r.satz}`); await bild(p, 'z-frage'); r = await p.evaluate(async () => { await V.rede.sag('Nein'); return [...window.__dr]; }); melde(!r.includes('Alles löschen'), 'Nein: Es bleibt ungedrückt');
  r = await p.evaluate(async () => { const e = V.rede.finde('Betreff'), ok = await V.rede.zeig(e, { tun: 'text', text: 'Guten Morgen', satz: 'Ich schreibe.' }); return ok && e.value; }); melde(r === 'Guten Morgen', 'Tippt sichtbar in ein Feld'); r = await p.evaluate(async () => { const e = V.rede.finde('Rechnung ansehen'), n = window.__dr.length, f = V.rede.zeig(e, { satz: 'Hier.' }); e.remove(); return { ok: await f, gleich: window.__dr.length === n }; }); melde(!r.ok && r.gleich, 'Verschwindet der Knopf unterwegs, drückt sie nichts anderes'); if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await p.context().close();
  p = await auf(b, { pc: true, w: 1366, h: 768, mikro: true, vor: OHR }); await p.evaluate(() => { const c = new AudioContext(), z = c.createMediaStreamDestination(), o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.connect(g); g.connect(z); o.start(); c.resume(); window.__laut = a => { g.gain.value = a ? .3 : 0; }; navigator.mediaDevices.getUserMedia = async () => { const s = z.stream.clone(); window.__zweites = true; return s; }; V.S.set.voice = true; V.S.set.mute = false; }); await p.locator(TASTE).first().click(); await bis(p, () => window.__ohr()); await p.evaluate(() => window.__hoer('Was kannst du alles')); const spr = await bis(p, () => V.rede.zustand === 'spricht' && window.__zweites, 6000); await p.waitForTimeout(900); await p.evaluate(() => window.__laut(true)); const t = Date.now(), ok = await bis(p, () => V.rede.zustand === 'hoert' && V.voice.state !== 'speak', 1500); melde(spr && ok, `Dazwischenreden, während sie spricht: Sie ist nach ${((Date.now() - t) / 1000).toFixed(1)} s still und hört zu`);
  if (p.fehler.length) melde(false, 'Skriptfehler: ' + p.fehler.slice(0, 3).join(' · ')); await ende(b);
};

const [, , was = 'saetze'] = process.argv, TEILE = { saetze, ansichten, gespraech, sicher, zeiger }; TEILE[was] ? TEILE[was]() : (console.log(Object.keys(TEILE).join(' · ')), process.exitCode = 1);
