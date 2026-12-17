/**
 * Calls: archived call records (transcripts, Markdown summaries, the call's
 * thread in its channel), one live call in #entwicklung, and meetings with
 * share links.
 */
import {
  type CallRow,
  COMMS_KV,
  COMMS_TABLES,
  type MeetingRow,
  type MessageRow,
  type NotificationRow,
} from '../../handlers/channels-calls-notifications/model';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import { DEMO_PEOPLE, demoPerson } from '../world';
import type { SeedText } from './channels';
import {
  DIALPAD_CONNECTED_AT,
  DIALPAD_DEMO_LINE,
  dialpadCallRow,
  dialpadCallsSince,
} from './dialpad';
import { resolveSeedTime } from './shared';

type Line = [speaker: string, de: string, en: string];

type SeedCall = {
  key: string;
  channel: string;
  at: string;
  minutes: number;
  by: string;
  people: string[];
  invited?: string[];
  guests?: string[];
  name?: SeedText;
  summary?: SeedText;
  lines?: Line[];
  replies?: [from: string, de: string, en: string][];
};

/** The running pairing call's dialogue, spoken a line every few seconds. */
const LIVE_PAIRING: Line[] = [
  [
    'max',
    'Okay, ich teile meinen Bildschirm. Siehst du die Karte mit den Testdaten?',
    'Okay, I am sharing my screen. Can you see the map with the test data?',
  ],
  [
    'david',
    'Ja. Das sind die 5.000 Einsätze aus dem Lasttest, oder?',
    'Yes. Those are the 5,000 jobs from the load test, right?',
  ],
  [
    'max',
    'Genau. Schau, beim Rauszoomen ruckelt es richtig.',
    'Exactly. Look, it really stutters when I zoom out.',
  ],
  [
    'david',
    'Wir rendern jeden Marker einzeln. Das hält der Browser nicht lange durch.',
    'We render every marker on its own. The browser cannot keep that up for long.',
  ],
  [
    'max',
    'Das Clustering ist doch eingebaut. Warum greift es nicht?',
    'Clustering is built in, though. Why does it not kick in?',
  ],
  [
    'david',
    'Es greift erst ab Zoomstufe zehn. Darunter sind die Cluster aus.',
    'It only starts at zoom level ten. Below that the clusters are off.',
  ],
  [
    'max',
    'Ah, das ist noch der Standardwert. Den setzen wir auf vierzehn.',
    'Ah, that is still the default. We set it to fourteen.',
  ],
  [
    'david',
    'Und die Clusterberechnung schieben wir in einen Web Worker.',
    'And we move the cluster calculation into a web worker.',
  ],
  [
    'max',
    'Gute Idee. Dann bleibt die Oberfläche flüssig, während er rechnet.',
    'Good idea. Then the interface stays smooth while it calculates.',
  ],
  [
    'david',
    'Ich probiere es gleich aus. Gib mir eine Minute.',
    'Let me try it right away. Give me a minute.',
  ],
  [
    'max',
    'Währenddessen schaue ich mir die Kacheln an. Die laden jedes Mal neu.',
    'Meanwhile I will look at the tiles. They reload every time.',
  ],
  [
    'david',
    'Wir cachen sie nicht, das stimmt. Für den Offline-Modus brauchen wir das sowieso.',
    'We do not cache them, that is true. We need that for offline mode anyway.',
  ],
  [
    'max',
    'Dann nehmen wir das gleich mit. Das spart auch mobil Daten.',
    'Then let us do that now too. It saves mobile data as well.',
  ],
  [
    'david',
    'So, Worker läuft. Zoom mal raus.',
    'Right, the worker is running. Zoom out.',
  ],
  [
    'max',
    'Wow, das ist ein Unterschied. Kein Ruckeln mehr.',
    'Wow, what a difference. No more stutter.',
  ],
  [
    'david',
    'Die Bildrate liegt jetzt bei sechzig, vorher waren es um die zwölf.',
    'The frame rate is at sixty now, before it was around twelve.',
  ],
  [
    'max',
    'Was passiert, wenn ich auf einen Cluster klicke?',
    'What happens when I click a cluster?',
  ],
  [
    'david',
    'Er zoomt rein, bis sich die Einsätze trennen. Bei gleicher Adresse zeigen wir eine Liste.',
    'It zooms in until the jobs separate. For the same address we show a list.',
  ],
  [
    'max',
    'Perfekt, das wollte Lena für die Disposition haben.',
    'Perfect, that is what Lena wanted for dispatch.',
  ],
  [
    'david',
    'Die Farben der Cluster sollten noch zum Status passen. Offen, unterwegs, erledigt.',
    'The cluster colors should still match the status. Open, on the way, done.',
  ],
  [
    'max',
    'Nimmst du die Farben aus dem Design-System? Dann passt es auch im Dunkelmodus.',
    'Will you take the colors from the design system? Then it works in dark mode too.',
  ],
  [
    'david',
    'Mache ich. Ich schreibe noch einen Test mit 10.000 Einsätzen.',
    'Will do. I will also write a test with 10,000 jobs.',
  ],
  [
    'max',
    'Gut. Dann bauen wir den Pull Request heute noch und zeigen es im Review am Donnerstag.',
    'Good. Then we open the pull request today and show it at the review on Thursday.',
  ],
  [
    'david',
    'Ich schreibe die Messwerte ins Ticket, damit Felix sie gegenprüfen kann.',
    'I will put the measurements in the ticket so Felix can double-check them.',
  ],
  [
    'max',
    'Super. Noch fünf Minuten am Kachel-Cache, dann machen wir Schluss.',
    'Great. Five more minutes on the tile cache, then we wrap up.',
  ],
  [
    'david',
    'Passt. Ich übernehme die Tastatur.',
    'Sounds good. I will take the keyboard.',
  ],
];

const person = (key: string) => demoPerson(key) ?? DEMO_PEOPLE[0]!;

const CALLS: SeedCall[] = [
  {
    key: 'jour-fixe',
    channel: 'gf-runde',
    at: 'd-1 09:30',
    minutes: 52,
    by: 'lena',
    people: ['lena', 'max', 'anna', 'sophie'],
    name: { de: 'Jour fixe Geschäftsführung', en: 'Management jour fixe' },
    summary: {
      de: 'Budget 2027 bestätigt, Büro München startet am 1. März, Feldkirch-Abgabe am 12.12. vorbereitet.\n\n## Zusammenfassung\n\n**Budget 2027:** Umsatzziel 4,2 Mio. € bestätigt, zwei zusätzliche Entwickler (1 Senior, 1 Junior) ab Q2.\n\n**Büro München:** Bezug 1. März, Sophie übernimmt die Standortleitung, zwei Stellen sind ausgeschrieben.\n\n**Ausschreibung Feldkirch:** Abgabe 12.12., Datenschutzkonzept fehlt noch (Max).\n\n### Aufgaben\n- [ ] Max: Hosting-Angebot Rechenzentrum Süd prüfen (bis Freitag)\n- [ ] Anna: Liquiditätsplanung mit neuen Stellen aktualisieren\n- [ ] Sophie: Eigenerklärung Feldkirch zur Unterschrift vorlegen\n- [x] Lena: Investor-Update freigeben',
      en: 'Budget 2027 confirmed, the Munich office opens on March 1, the Feldkirch submission on Dec 12 is on track.\n\n## Summary\n\n**Budget 2027:** revenue target €4.2m confirmed, two additional developers (1 senior, 1 junior) from Q2.\n\n**Munich office:** move-in March 1, Sophie takes over as site lead, two roles are posted.\n\n**Feldkirch tender:** submission Dec 12, the data protection concept is still missing (Max).\n\n### Action items\n- [ ] Max: review the Rechenzentrum Süd hosting offer (by Friday)\n- [ ] Anna: update the cash flow plan with the new roles\n- [ ] Sophie: bring the Feldkirch self-declaration for signature\n- [x] Lena: approve the investor update',
    },
    lines: [
      [
        'lena',
        'Guten Morgen! Wir haben heute vier Punkte: Budget, München, Feldkirch und ISO. Anna, magst du mit dem Budget starten?',
        'Good morning! We have four items today: budget, Munich, Feldkirch and ISO. Anna, would you start with the budget?',
      ],
      [
        'anna',
        'Gerne. Der Entwurf geht von 4,2 Millionen Umsatz aus, das sind plus 38 Prozent. Personal wächst um neun Vollzeitstellen.',
        'Sure. The draft assumes €4.2 million revenue, that is plus 38 percent. Headcount grows by nine full-time roles.',
      ],
      [
        'max',
        'Für die Entwicklung brauche ich davon zwei – einen Senior für den Offline-Modus und einen Junior für die Integrationen.',
        'Engineering needs two of those – a senior for offline mode and a junior for integrations.',
      ],
      [
        'anna',
        'Das ist eingeplant, ab Q2. Die Liquidität reicht damit für 18 Monate.',
        'That is planned, from Q2. Cash covers 18 months with that.',
      ],
      [
        'lena',
        'Gut, dann bestätigen wir das so. Sophie, wie steht München?',
        'Good, then we confirm that. Sophie, how is Munich going?',
      ],
      [
        'sophie',
        'Der Mietvertrag ist unterschrieben, Bezug am ersten März. Zwei Stellen sind ausgeschrieben, die ersten Bewerbungen sind schon da.',
        'The lease is signed, move-in on March first. Two roles are posted and the first applications are in.',
      ],
      ['lena', 'Super. Und Feldkirch?', 'Great. And Feldkirch?'],
      [
        'max',
        'Der technische Teil ist fast fertig, mir fehlt noch das Datenschutzkonzept. Das schaffe ich bis Mittwoch.',
        'The technical part is nearly done, I still need the data protection concept. I will have it by Wednesday.',
      ],
      [
        'sophie',
        'Und Lena, ich brauche deine Unterschrift auf der Eigenerklärung, die lege ich dir heute hin.',
        'And Lena, I need your signature on the self-declaration, I will put it on your desk today.',
      ],
      [
        'lena',
        'Passt. Dann noch kurz ISO: Max, gibt es Neuigkeiten aus dem Pen-Test?',
        'Fine. Then quickly ISO: Max, any news from the pen test?',
      ],
      [
        'max',
        'Keine kritischen Findings, zwei mittlere. Die schließen wir bis Jahresende.',
        'No critical findings, two medium ones. We will close them by year end.',
      ],
      [
        'lena',
        'Sehr gut. Danke euch, das war effizient!',
        'Very good. Thanks, everyone, that was efficient!',
      ],
    ],
    replies: [
      [
        'anna',
        'Danke für die Runde! Liquiditätsplan kommt bis Donnerstag.',
        'Thanks for the meeting! The cash flow plan comes by Thursday.',
      ],
      [
        'max',
        'Hosting-Angebot schaue ich mir heute noch an.',
        'I will look at the hosting offer today.',
      ],
    ],
  },
  {
    key: 'donautal-demo',
    channel: 'kunde-donautal',
    at: 'd-5 14:00',
    minutes: 47,
    by: 'sophie',
    people: ['sophie', 'max', 'lena'],
    guests: [
      'Markus Ebner (Donautal Logistik)',
      'Stefan Lindner (Donautal Logistik)',
    ],
    name: {
      de: 'Kundentermin Donautal – Demo Flottenmodul',
      en: 'Donautal customer meeting – fleet module demo',
    },
    summary: {
      de: 'Donautal will mit 120 Fahrzeugen im März in Regensburg starten; Angebot v3 mit 36 Monaten folgt.\n\n## Kundentermin Donautal Logistik AG\n\n**Teilnehmende:** Markus Ebner (Leiter Fuhrpark), Stefan Lindner (IT-Leiter), Sophie, Max, Lena\n\n### Anforderungen\n| Thema | Stand |\n| --- | --- |\n| 120 Fahrzeuge, zwei Telematik-Anbieter | Schnittstelle machbar (ca. 15 PT) |\n| Pilot Regensburg ab März | zugesagt |\n| Hosting in Deutschland | Rechenzentrum Süd, Nürnberg |\n| SSO mit Entra ID | in Release 4.3 |\n\n### Nächste Schritte\n- Angebot v3 mit 36 Monaten Laufzeit und 8 % Rabatt (Sophie)\n- Referenzgespräch mit Brauerei Kaltenbach (Jonas)\n- Technisches Datenblatt Telematik an Herrn Lindner (Max)',
      en: 'Donautal wants to start with 120 vehicles in Regensburg in March; proposal v3 with 36 months follows.\n\n## Customer meeting Donautal Logistik AG\n\n**Attendees:** Markus Ebner (head of fleet), Stefan Lindner (head of IT), Sophie, Max, Lena\n\n### Requirements\n| Topic | Status |\n| --- | --- |\n| 120 vehicles, two telematics vendors | interface feasible (about 15 person days) |\n| Pilot in Regensburg from March | agreed |\n| Hosting in Germany | Rechenzentrum Süd, Nuremberg |\n| SSO with Entra ID | in release 4.3 |\n\n### Next steps\n- Proposal v3 with a 36-month term and 8% discount (Sophie)\n- Reference call with Brauerei Kaltenbach (Jonas)\n- Telematics data sheet to Mr Lindner (Max)',
    },
    lines: [
      [
        'sophie',
        'Herzlich willkommen, Herr Ebner, Herr Lindner! Schön, dass Sie sich die Zeit nehmen.',
        'A warm welcome, Mr Ebner, Mr Lindner! Thank you for taking the time.',
      ],
      [
        'guest:Markus Ebner (Donautal Logistik)',
        'Danke für die Einladung. Uns interessiert vor allem, wie die Einsatzplanung mit unseren Telematikdaten zusammenspielt.',
        'Thank you for the invitation. We are mainly interested in how scheduling works with our telematics data.',
      ],
      [
        'max',
        'Wir binden beide Ihrer Anbieter über deren REST-Schnittstellen an. Position und Kilometerstand fließen dann direkt in die Disposition.',
        'We connect both of your vendors through their REST APIs. Position and mileage then flow straight into dispatching.',
      ],
      [
        'guest:Stefan Lindner (Donautal Logistik)',
        'Wo werden die Daten gehostet? Für uns ist ein Rechenzentrum in Deutschland Pflicht.',
        'Where is the data hosted? A data center in Germany is a must for us.',
      ],
      [
        'max',
        'Bei unserem Partner Rechenzentrum Süd in Nürnberg, ISO-27001-zertifiziert. Den Auftragsverarbeitungsvertrag schicken wir Ihnen mit.',
        'With our partner Rechenzentrum Süd in Nuremberg, ISO 27001 certified. We will send you the data processing agreement.',
      ],
      [
        'lena',
        'Und für den Pilot in Regensburg stellen wir Ihnen ein festes Onboarding-Team zur Seite.',
        'And for the pilot in Regensburg we will give you a dedicated onboarding team.',
      ],
      [
        'guest:Markus Ebner (Donautal Logistik)',
        'Das klingt gut. Wenn das Angebot passt, können wir im März starten.',
        'That sounds good. If the proposal fits, we can start in March.',
      ],
      [
        'sophie',
        'Dann schicke ich Ihnen bis Ende der Woche die überarbeitete Version.',
        'Then I will send you the revised version by the end of the week.',
      ],
    ],
    replies: [
      [
        'sophie',
        'Sehr gutes Gespräch! Angebot v3 ist in Arbeit.',
        'Very good meeting! Proposal v3 is in progress.',
      ],
    ],
  },
  {
    key: 'sprint-review',
    channel: 'entwicklung',
    at: 'd-6 14:00',
    minutes: 58,
    by: 'lukas',
    people: ['lukas', 'max', 'david', 'felix', 'elif', 'lena'],
    name: { de: 'Sprint-Review 47', en: 'Sprint review 47' },
    summary: {
      de: 'SSO mit Entra ID überzeugt, Audit-Log-Export als CSV fertig, PDF folgt.\n\n## Sprint-Review 47\n\n- **SSO mit Entra ID:** Demo erfolgreich, Rollout mit 4.3\n- **Kartenansicht:** neue Cluster-Darstellung, Performance-Tests ausstehend\n- **Audit-Log-Export:** CSV fertig, PDF folgt im nächsten Sprint\n\n**Velocity:** 42 Story Points (Ziel 40)',
      en: 'SSO with Entra ID impressed, audit log export as CSV is done, PDF follows.\n\n## Sprint review 47\n\n- **SSO with Entra ID:** successful demo, rollout with 4.3\n- **Map view:** new clustering, performance tests pending\n- **Audit log export:** CSV done, PDF follows next sprint\n\n**Velocity:** 42 story points (target 40)',
    },
    lines: [
      [
        'lukas',
        'Willkommen zum Sprint-Review! Wir starten mit SSO, David.',
        'Welcome to the sprint review! We start with SSO, David.',
      ],
      [
        'david',
        'Hier sehen Sie die Anmeldung über Entra ID. Ein Klick, und die Rollen kommen direkt aus den Gruppen des Kunden.',
        'Here you see the sign-in through Entra ID. One click, and the roles come straight from the customer’s groups.',
      ],
      [
        'lena',
        'Sehr schön. Das wird die Stadtwerke überzeugen.',
        'Very nice. That will convince the utilities.',
      ],
      [
        'felix',
        'Beim Audit-Log-Export ist CSV fertig. Filter nach Zeitraum, Nutzer und Aktion.',
        'For the audit log export, CSV is done. Filters by period, user and action.',
      ],
      [
        'max',
        'PDF ziehen wir in den nächsten Sprint, das braucht Feldkirch für die Ausschreibung.',
        'We move PDF into the next sprint, Feldkirch needs it for the tender.',
      ],
    ],
  },
  {
    key: 'login-incident',
    channel: 'support',
    at: 'd-4 08:10',
    minutes: 22,
    by: 'tobias',
    people: ['tobias', 'david', 'max'],
    invited: ['lena', 'jonas'],
    name: { de: 'Eskalation Login-Störung', en: 'Login incident escalation' },
    summary: {
      de: 'Login-Störung nach 31 Minuten behoben, Ursache war eine zu kurze Cache-TTL.\n\n## Login-Störung\n\nUrsache: zu kurze Cache-TTL nach dem Deployment 4.2.3. Behoben um 08:41, Login wieder unter 300 ms.\n\n**Folgeaufgaben:** Alarm für Login-Latenz, Postmortem schreiben (David).',
      en: 'Login incident fixed after 31 minutes, caused by a cache TTL that was too short.\n\n## Login incident\n\nCause: cache TTL too short after deployment 4.2.3. Fixed at 08:41, login back under 300 ms.\n\n**Follow-ups:** login latency alert, write the postmortem (David).',
    },
    lines: [
      [
        'tobias',
        'Zwei Kunden melden langsame Logins, Kaltenbach und Bergwerk.',
        'Two customers report slow logins, Kaltenbach and Bergwerk.',
      ],
      [
        'david',
        'Ich sehe es in den Metriken – der Token-Cache läuft ständig leer.',
        'I see it in the metrics – the token cache keeps running empty.',
      ],
      [
        'max',
        'Die TTL ist seit dem Deployment auf 30 Sekunden. Bitte zurück auf 15 Minuten.',
        'The TTL has been 30 seconds since the deployment. Please set it back to 15 minutes.',
      ],
      [
        'david',
        'Ist deployed. Latenz fällt schon.',
        'It is deployed. Latency is already dropping.',
      ],
    ],
  },
  {
    key: 'max-budget',
    channel: 'dm-max',
    at: 'd-3 18:40',
    minutes: 9,
    by: 'max',
    people: ['max', 'lena'],
    summary: {
      de: 'Kurze Abstimmung zum Budget 2027: Variante mit einem Senior und einem Junior wird für den Jour fixe vorbereitet.',
      en: 'Short alignment on the 2027 budget: an option with one senior and one junior is prepared for the jour fixe.',
    },
    lines: [
      [
        'max',
        'Ich habe zwei Varianten gerechnet, die günstigere ist Senior plus Junior.',
        'I calculated two options, the cheaper one is senior plus junior.',
      ],
      [
        'lena',
        'Nehmen wir die in den Jour fixe mit, dann entscheiden wir mit Anna.',
        'Let us take that to the jour fixe and decide with Anna.',
      ],
    ],
  },
  {
    key: 'portal-review',
    channel: 'grp-portal',
    at: 'd-2 15:00',
    minutes: 35,
    by: 'elif',
    people: ['elif', 'lukas', 'lena'],
    name: {
      de: 'Kundenportal – Design-Review',
      en: 'Customer portal – design review',
    },
    summary: {
      de: 'Neue Störungsmeldung in drei Schritten bestätigt, Beta mit Bergwerk Outdoor ab Jänner.\n\n## Design-Review Kundenportal\n\n- Störungsmeldung in drei Schritten bestätigt\n- Barrierefreiheit (BFSG) prüfen: Kontraste, Tastaturbedienung\n- Beta mit Bergwerk Outdoor ab Jänner',
      en: 'New three-step fault report confirmed, beta with Bergwerk Outdoor from January.\n\n## Customer portal design review\n\n- Fault report in three steps confirmed\n- Check accessibility (BFSG): contrast, keyboard navigation\n- Beta with Bergwerk Outdoor from January',
    },
    lines: [
      [
        'elif',
        'Ich zeige euch die neue Störungsmeldung, jetzt in drei Schritten mit Foto.',
        'I will show you the new fault report, now in three steps with a photo.',
      ],
      [
        'lukas',
        'Können wir den Standort automatisch vorschlagen?',
        'Can we suggest the location automatically?',
      ],
      [
        'elif',
        'Ja, über die Anlagennummer auf dem QR-Code.',
        'Yes, through the asset number on the QR code.',
      ],
      [
        'lena',
        'Das ist genau das, was die Kunden wollen. Lasst uns mit Bergwerk eine Beta starten.',
        'That is exactly what customers want. Let us start a beta with Bergwerk.',
      ],
    ],
  },
  {
    key: 'feldkirch-tender',
    channel: 'vertrieb',
    at: 'd-3 13:00',
    minutes: 41,
    by: 'sophie',
    people: ['sophie', 'max', 'anna', 'lena'],
    name: {
      de: 'Ausschreibung Stadtwerke Feldkirch',
      en: 'Stadtwerke Feldkirch tender',
    },
    summary: {
      de: 'Angebot für Feldkirch steht bei 84.000 € pro Jahr, Abgabe am 12.12. um 12:00.\n\n## Ausschreibung Stadtwerke Feldkirch\n\nAbgabe: **12.12., 12:00 Uhr**. Preis: 84.000 € pro Jahr (Business, 60 Nutzer + Schnittstellen).\n\n- Technischer Teil: Max\n- Preisblatt und Eigenerklärung: Sophie, Unterschrift Lena\n- Referenzen: Brauerei Kaltenbach, Bäckerei Steinbauer',
      en: 'The Feldkirch bid stands at €84,000 per year, submission on Dec 12 at noon.\n\n## Stadtwerke Feldkirch tender\n\nSubmission: **Dec 12, noon**. Price: €84,000 per year (Business, 60 users + interfaces).\n\n- Technical part: Max\n- Price sheet and self-declaration: Sophie, signed by Lena\n- References: Brauerei Kaltenbach, Bäckerei Steinbauer',
    },
    lines: [
      [
        'sophie',
        'Die Unterlagen sind vollständig, wir haben bis zum 12. Dezember Zeit.',
        'The documents are complete, we have until December 12.',
      ],
      [
        'anna',
        'Beim Preisblatt bin ich bei 84.000 Euro pro Jahr, inklusive Schnittstellen.',
        'On the price sheet I am at 84,000 euros per year, interfaces included.',
      ],
      [
        'max',
        'Der Audit-Log-Export als PDF ist Muss-Kriterium. Den ziehen wir vor.',
        'The PDF audit log export is a must-have. We are moving it up.',
      ],
      [
        'lena',
        'Gut, dann sind wir auf Kurs. Sophie, sag Bescheid, wenn ich unterschreiben soll.',
        'Good, then we are on track. Sophie, let me know when I should sign.',
      ],
    ],
  },
  {
    key: 'messe-planung',
    channel: 'marketing',
    at: 'd-4 10:00',
    minutes: 30,
    by: 'katharina',
    people: ['katharina', 'sophie'],
    name: { de: 'Messeplanung 2027', en: 'Trade fair planning 2027' },
    summary: {
      de: 'Standgröße 24 m², zwei Demo-Stationen, Budget 18.500 €. Ziel: 60 qualifizierte Leads.',
      en: 'Booth size 24 m², two demo stations, budget €18,500. Goal: 60 qualified leads.',
    },
    lines: [
      [
        'katharina',
        'Für die Messe planen wir 24 Quadratmeter mit zwei Demo-Stationen.',
        'For the fair we are planning 24 square meters with two demo stations.',
      ],
      [
        'sophie',
        'Ziel sind 60 qualifizierte Leads, das schaffen wir mit Terminen vorab.',
        'The goal is 60 qualified leads, we can do that with meetings booked in advance.',
      ],
    ],
  },
  {
    key: 'sophie-quick',
    channel: 'dm-sophie',
    at: 'd-1 08:40',
    minutes: 0,
    by: 'sophie',
    people: ['sophie'],
    invited: ['lena'],
  },
  {
    key: 'jonas-1on1',
    channel: 'dm-jonas',
    at: 'd-2 11:00',
    minutes: 18,
    by: 'lena',
    people: ['lena', 'jonas'],
    name: { de: '1:1 Jonas', en: '1:1 Jonas' },
    summary: {
      de: 'Kundenstatus Steinbauer und Kaltenbach besprochen, Jonas übernimmt die Beta mit Bergwerk Outdoor.',
      en: 'Discussed the Steinbauer and Kaltenbach accounts, Jonas takes over the beta with Bergwerk Outdoor.',
    },
    lines: [
      ['lena', 'Wie läuft es bei Steinbauer?', 'How are things at Steinbauer?'],
      [
        'jonas',
        'Sehr gut, sie wollen auf alle zwölf Filialen ausrollen.',
        'Very well, they want to roll out to all twelve branches.',
      ],
    ],
  },
  {
    key: 'daily',
    channel: 'entwicklung',
    at: 'd-1 09:15',
    minutes: 14,
    by: 'max',
    people: ['max', 'david', 'lukas', 'felix'],
    name: { de: 'Daily Entwicklung', en: 'Engineering daily' },
    summary: {
      de: 'rc1 auf Staging, Kartenansicht in Arbeit, keine Blocker.',
      en: 'rc1 on staging, map view in progress, no blockers.',
    },
    lines: [
      [
        'max',
        'Kurze Runde: Was steht heute an?',
        'Quick round: what is on today?',
      ],
      [
        'david',
        'Ich bringe rc1 auf Staging.',
        'I am getting rc1 onto staging.',
      ],
      [
        'felix',
        'Ich teste die Kartenansicht mit großen Datenmengen.',
        'I am testing the map view with large data sets.',
      ],
    ],
  },
];

export function seedCalls(
  world: DemoWorld,
  ctx: DemoSeedContext,
  helpers: { channelId: (key: string) => string }
): void {
  const lena = ctx.people[0]!;
  const calls: Record<string, CallRow> = {};
  const messages = world.tables[COMMS_TABLES.messages] as Record<
    string,
    MessageRow
  >;
  const notifications = world.tables[COMMS_TABLES.notifications] as Record<
    string,
    NotificationRow
  >;

  for (const spec of CALLS) {
    const id = ctx.ids.uuid(`call:${spec.key}`);
    const channelId = helpers.channelId(spec.channel);
    const startedAt = resolveSeedTime(spec.at, ctx);
    const start = Date.parse(startedAt);
    const endedAt = new Date(
      start + Math.max(spec.minutes, 1) * 60_000
    ).toISOString();
    const lines = spec.lines ?? [];
    const step =
      (Math.max(spec.minutes, 1) * 60_000) / Math.max(lines.length, 1);
    calls[id] = {
      id,
      channelId,
      customName: spec.name ? ctx.text(spec.name) : null,
      createdBy: person(spec.by).userId,
      startedAt,
      endedAt,
      isActive: false,
      participants: spec.people.map((key, index) => ({
        userId: person(key).userId,
        joinedAt: new Date(start + index * 20_000).toISOString(),
        leftAt: endedAt,
      })),
      guests: (spec.guests ?? []).map((name, index) => ({
        id: ctx.ids.uuid(`guest:${spec.key}:${index}`),
        displayName: name,
        joinedAt: new Date(start + 60_000).toISOString(),
        leftAt: endedAt,
      })),
      invitees: [...spec.people, ...(spec.invited ?? [])].map(
        (key) => person(key).userId
      ),
      declinedBy: [],
      summary: spec.summary ? ctx.text(spec.summary) : null,
      transcript: lines.map(([speaker, de, en], index) => ({
        transcriptId: ctx.ids.uuid(`transcript:${spec.key}:${index}`),
        sequenceNum: index,
        speakerId: speaker.startsWith('guest:')
          ? `guest|${speaker.slice(6)}`
          : person(speaker).userId,
        content: ctx.locale === 'de' ? de : en,
        startedAt: new Date(start + index * step).toISOString(),
        endedAt: new Date(start + (index + 1) * step - 2000).toISOString(),
      })),
      shareWithTeam: true,
      discussion: 'channel_thread',
      meetingId: null,
      recording: false,
    };
    messages[id] = {
      id,
      parentType: 'channel',
      parentId: channelId,
      threadId: null,
      kind: 'call_root',
      senderId: person(spec.by).userId,
      content: '',
      mentions: [],
      attachments: [],
      reactions: [],
      createdAt: startedAt,
      updatedAt: endedAt,
      editedAt: null,
      deletedAt: null,
    };
    (spec.replies ?? []).forEach(([from, de, en], index) => {
      const replyId = ctx.ids.uuid(`call-reply:${spec.key}:${index}`);
      const at = new Date(
        start + (spec.minutes + 3 + index * 4) * 60_000
      ).toISOString();
      messages[replyId] = {
        id: replyId,
        parentType: 'channel',
        parentId: channelId,
        threadId: id,
        kind: 'message',
        senderId: person(from).userId,
        content: ctx.locale === 'de' ? de : en,
        mentions: [],
        attachments: [],
        reactions: [],
        createdAt: at,
        updatedAt: at,
        editedAt: null,
        deletedAt: null,
      };
    });
    if (spec.invited?.includes('lena')) {
      const notificationId = ctx.ids.uuid(`notification:call:${spec.key}`);
      const caller = person(spec.by);
      notifications[notificationId] = {
        id: notificationId,
        userId: lena.userId,
        eventType: 'call_started',
        entityType: 'CHANNEL',
        targetEntityType: 'CHANNEL',
        entityId: channelId,
        state: ctx.now.getTime() - start < 2 * 86_400_000 ? 'UNSEEN' : 'SEEN',
        createdAt: startedAt,
        updatedAt: startedAt,
        viewedAt: null,
        senderId: caller.userId,
        sent: true,
        metadata: {
          __typename: 'GraphqlCallStartedMetadata',
          channelName: calls[id]!.customName,
          senderProfilePictureUrl: caller.avatarUrl,
        },
        threadId: null,
        messageId: id,
      };
    }
  }

  // A pairing call is running in #entwicklung right now. Its dialogue
  // appears line by line in the call record's transcript while it runs.
  const liveId = ctx.ids.uuid('call:live-pairing');
  const liveChannel = helpers.channelId('entwicklung');
  const liveStart = ctx.at({ minutes: -8 });
  calls[liveId] = {
    id: liveId,
    channelId: liveChannel,
    customName: ctx.text({
      de: 'Pairing Kartenansicht',
      en: 'Map view pairing',
    }),
    createdBy: person('max').userId,
    startedAt: liveStart,
    endedAt: null,
    isActive: true,
    participants: [
      { userId: person('max').userId, joinedAt: liveStart, leftAt: null },
      {
        userId: person('david').userId,
        joinedAt: ctx.at({ minutes: -7 }),
        leftAt: null,
      },
    ],
    guests: [],
    invitees: [person('max').userId, person('david').userId],
    declinedBy: [],
    summary: null,
    transcript: [],
    shareWithTeam: true,
    discussion: 'channel_thread',
    meetingId: null,
    recording: false,
    liveColleagues: [person('max').userId, person('david').userId],
    liveScript: LIVE_PAIRING.map(([speaker, de, en]) => ({
      speakerId: person(speaker).userId,
      content: ctx.locale === 'de' ? de : en,
    })),
  };
  messages[liveId] = {
    id: liveId,
    parentType: 'channel',
    parentId: liveChannel,
    threadId: null,
    kind: 'call_root',
    senderId: person('max').userId,
    content: '',
    mentions: [],
    attachments: [],
    reactions: [],
    createdAt: liveStart,
    updatedAt: liveStart,
    editedAt: null,
    deletedAt: null,
  };

  // A second room is open in #kaffeeküche, so a channel list shows more than
  // one place people are sitting in. Nobody started it as a meeting: three
  // colleagues are simply in there, which is what a channel row reports
  // before the viewer joins (`Call/core/room-presence.ts`).
  const cornerId = ctx.ids.uuid('call:live-corner');
  const cornerChannel = helpers.channelId('kaffeekueche');
  const cornerStart = ctx.at({ minutes: -26 });
  const cornerPeople = ['katharina', 'elif', 'tobias'] as const;
  calls[cornerId] = {
    id: cornerId,
    channelId: cornerChannel,
    customName: null,
    createdBy: person(cornerPeople[0]).userId,
    startedAt: cornerStart,
    endedAt: null,
    isActive: true,
    // Only the person who opened the room joined through the API; the other
    // two are in the room, which is what the record has to answer for.
    participants: [
      {
        userId: person(cornerPeople[0]).userId,
        joinedAt: cornerStart,
        leftAt: null,
      },
    ],
    guests: [],
    invitees: cornerPeople.map((key) => person(key).userId),
    declinedBy: [],
    summary: null,
    transcript: [],
    shareWithTeam: true,
    discussion: 'channel_thread',
    meetingId: null,
    recording: false,
    liveColleagues: cornerPeople.map((key) => person(key).userId),
  };
  messages[cornerId] = {
    id: cornerId,
    parentType: 'channel',
    parentId: cornerChannel,
    threadId: null,
    kind: 'call_root',
    senderId: person(cornerPeople[0]).userId,
    content: '',
    mentions: [],
    attachments: [],
    reactions: [],
    createdAt: cornerStart,
    updatedAt: cornerStart,
    editedAt: null,
    deletedAt: null,
  };

  const meetings: Record<string, MeetingRow> = {};
  const meetingSpecs: {
    key: string;
    title: SeedText;
    startHours: number | null;
    minutes: number;
    invitees: string[];
  }[] = [
    {
      key: 'nordlicht',
      title: {
        de: 'Erstgespräch Nordlicht Energie',
        en: 'Intro call Nordlicht Energie',
      },
      startHours: 20,
      minutes: 30,
      invitees: ['sophie'],
    },
    {
      key: 'release-planung',
      title: { de: 'Release-Planung 4.4', en: 'Release planning 4.4' },
      startHours: 44,
      minutes: 60,
      invitees: ['max', 'lukas', 'david'],
    },
    {
      key: 'kaltenbach-qbr',
      title: {
        de: 'Quartalsgespräch Brauerei Kaltenbach',
        en: 'Quarterly review Brauerei Kaltenbach',
      },
      startHours: 70,
      minutes: 45,
      invitees: ['jonas'],
    },
    {
      key: 'schnell',
      title: { de: 'Schnelle Abstimmung', en: 'Quick sync' },
      startHours: null,
      minutes: 0,
      invitees: [],
    },
  ];
  for (const spec of meetingSpecs) {
    const id = ctx.ids.uuid(`meeting:${spec.key}`);
    const start =
      spec.startHours === null ? null : ctx.at({ hours: spec.startHours });
    meetings[id] = {
      id,
      title: ctx.text(spec.title),
      shareToken: ctx.ids
        .uuid(`meeting-token:${spec.key}`)
        .replace(/-/g, '')
        .slice(0, 16),
      callId: null,
      createdBy: lena.userId,
      createdAt: ctx.at({ days: -2 }),
      scheduledStart: start,
      scheduledEnd: start
        ? new Date(Date.parse(start) + spec.minutes * 60_000).toISOString()
        : null,
      invitees: spec.invitees.map((key) => person(key).userId),
    };
  }

  // The business line is connected through Dialpad ("new calls only"):
  // the phone calls made since then are imported into Calls.
  const connectedAt = resolveSeedTime(DIALPAD_CONNECTED_AT, ctx);
  for (const spec of dialpadCallsSince(connectedAt, ctx.now)) {
    const row = dialpadCallRow(spec, {
      ids: ctx.ids,
      locale: ctx.locale,
      now: ctx.now,
      viewer: lena.userId,
      line: DIALPAD_DEMO_LINE,
    });
    calls[row.id] = row;
  }
  world.kv[COMMS_KV.dialpad] = {
    state: 'connected',
    line: DIALPAD_DEMO_LINE,
    connectedAt,
    lastSyncedAt: ctx.at({ minutes: -140 }),
    enrollmentId: null,
    backfill: null,
  };

  world.tables[COMMS_TABLES.calls] = calls;
  world.tables[COMMS_TABLES.meetings] = meetings;
}
