/**
 * The Alpenblick chat: channels, DMs and group chats with their messages,
 * threads and reactions, in German and English (same keys, same ids).
 *
 * `at` is `d-<days> HH:MM` (that many days ago, local time) or
 * `m-<minutes>` (minutes ago). Text tokens: `{@person}` mentions a person,
 * `{doc:key}` mentions a demo document.
 */

export type SeedText = { de: string; en: string };

/** The key of the pack's house AI (`houseAi`) as a message's sender. */
export const HOUSE_AI = 'house-ai';

export type SeedMessage = {
  key: string;
  /** A person's seed key, or `HOUSE_AI`. */
  from: string;
  at: string;
  text: SeedText;
  replies?: SeedMessage[];
  reactions?: Record<string, string[]>;
  edited?: boolean;
  /** A file shared with the message (`{doc:key}` style key). */
  attach?: string;
};

export type SeedChannel = {
  key: string;
  name: SeedText | null;
  type: 'public' | 'private' | 'direct_message' | 'team';
  owner: string;
  members: readonly string[] | 'all';
  createdDaysAgo: number;
  /** When Lena last opened it (minutes ago); messages after it are unread. */
  viewedMinutesAgo?: number;
  description?: SeedText;
  messages: readonly SeedMessage[];
};

const ALL = 'all' as const;

export const SEED_CHANNELS: readonly SeedChannel[] = [
  {
    key: 'allgemein',
    name: { de: 'allgemein', en: 'general' },
    type: 'team',
    owner: 'lena',
    members: ALL,
    createdDaysAgo: 2900,
    viewedMinutesAgo: 95,
    messages: [
      {
        key: 'a1',
        from: 'miriam',
        at: 'd-6 08:41',
        text: {
          de: 'Guten Morgen zusammen! Kurze Erinnerung: Die Zeiterfassung für November bitte bis Freitag abschließen, damit Anna die Abrechnung vorbereiten kann. 🙏',
          en: 'Good morning, everyone! Quick reminder: please close your November time sheets by Friday so Anna can prepare payroll. 🙏',
        },
        reactions: { '👍': ['anna', 'max', 'jonas', 'tobias'] },
      },
      {
        key: 'a2',
        from: 'katharina',
        at: 'd-6 10:12',
        text: {
          de: 'Die neuen Visitenkarten sind da – liegen in Wien an der Rezeption. München bekommt seine Box Donnerstag per Post.',
          en: 'The new business cards have arrived – they are at reception in Vienna. Munich gets its box by post on Thursday.',
        },
        reactions: { '🎉': ['sophie', 'lukas'] },
      },
      {
        key: 'a3',
        from: 'max',
        at: 'd-5 09:03',
        text: {
          de: 'Heads-up: Heute 18:00–18:30 Wartungsfenster im Rechenzentrum Süd (Nürnberg). Die Kundensysteme laufen über den Failover weiter, intern kann das VPN kurz hängen.',
          en: 'Heads-up: maintenance window at Rechenzentrum Süd (Nuremberg) today 6:00–6:30 pm. Customer systems stay up on the failover; the internal VPN may hiccup briefly.',
        },
        replies: [
          {
            key: 'a3r1',
            from: 'tobias',
            at: 'd-5 09:20',
            text: {
              de: 'Danke! Ich gebe dem Support in Graz Bescheid und lege eine Textvorlage für Rückfragen bereit.',
              en: 'Thanks! I will let the support team in Graz know and prepare a canned reply for questions.',
            },
          },
          {
            key: 'a3r2',
            from: 'max',
            at: 'd-5 18:41',
            text: {
              de: 'Wartung abgeschlossen, alles grün. ✅',
              en: 'Maintenance done, everything green. ✅',
            },
            reactions: { '🙌': ['tobias', 'lena'] },
          },
        ],
      },
      {
        key: 'a4',
        from: 'lena',
        at: 'd-4 08:15',
        text: {
          de: 'Danke an alle für die starke Woche – wir haben im November 6 neue Kunden gewonnen, darunter die Brauerei Kaltenbach mit 45 Lizenzen. Details im {doc:okr-q1-2027}.',
          en: 'Thank you all for a strong week – we won 6 new customers in November, including Brauerei Kaltenbach with 45 licenses. Details in the {doc:okr-q1-2027}.',
        },
        reactions: { '🎉': ['max', 'sophie', 'jonas', 'anna', 'katharina', 'elif'], '💪': ['lukas', 'david'] },
      },
      {
        key: 'a5',
        from: 'elif',
        at: 'd-4 11:30',
        text: {
          de: 'Wer hat Lust auf eine kurze Usability-Session zum neuen Kundenportal? 20 Minuten, Donnerstag oder Freitag. Ich brauche noch zwei Testpersonen ohne Vorwissen.',
          en: 'Anyone up for a short usability session on the new customer portal? 20 minutes, Thursday or Friday. I still need two testers without prior knowledge.',
        },
        replies: [
          {
            key: 'a5r1',
            from: 'anna',
            at: 'd-4 11:42',
            text: { de: 'Ich mache mit – Freitag 10:00 passt.', en: 'Count me in – Friday 10:00 works.' },
          },
          {
            key: 'a5r2',
            from: 'felix',
            at: 'd-4 12:05',
            text: { de: 'Ich auch, Donnerstag nachmittag?', en: 'Me too, Thursday afternoon?' },
          },
          {
            key: 'a5r3',
            from: 'elif',
            at: 'd-4 12:10',
            text: { de: 'Perfekt, Einladungen kommen gleich. Danke euch beiden! 💜', en: 'Perfect, invites are on their way. Thanks, both of you! 💜' },
          },
        ],
      },
      {
        key: 'a6',
        from: 'sophie',
        at: 'd-3 16:48',
        text: {
          de: 'Aus München: Hofmann Maschinenbau hat das Wartungsportal intern präsentiert – positives Feedback vom Leiter Service. Nächster Schritt ist ein Workshop in Stuttgart.',
          en: 'From Munich: Hofmann Maschinenbau presented the maintenance portal internally – positive feedback from their head of service. Next step is a workshop in Stuttgart.',
        },
        reactions: { '🚀': ['lena', 'max'], '👏': ['jonas'] },
      },
      {
        key: 'a7',
        from: 'miriam',
        at: 'd-2 09:05',
        text: {
          de: 'Wir begrüßen ab Montag Clara Neumann im Vertrieb in Wien! Bitte nehmt sie gut auf – die {doc:onboarding-checkliste} ist vorbereitet.',
          en: 'Please welcome Clara Neumann, who joins Sales in Vienna on Monday! The {doc:onboarding-checkliste} is ready.',
        },
        reactions: { '👋': ['lena', 'sophie', 'jonas', 'katharina', 'tobias', 'max', 'elif'] },
      },
      {
        key: 'a8',
        from: 'tobias',
        at: 'd-2 14:22',
        text: {
          de: 'Kleine Statistik aus dem Support: 94 % der Tickets im November innerhalb von 4 Stunden beantwortet. Danke an alle, die mit angepackt haben!',
          en: 'A little support stat: 94% of November tickets answered within 4 hours. Thanks to everyone who helped out!',
        },
        reactions: { '🔥': ['lena', 'max', 'jonas'] },
      },
      {
        key: 'a9',
        from: 'katharina',
        at: 'd-1 10:31',
        text: {
          de: 'Die Weihnachtsfeier findet am 18.12. im Heurigen Mayer am Pfarrplatz statt. Bitte bis Mittwoch zu- oder absagen – Umfrage folgt im Kanal.',
          en: 'The holiday party is on Dec 18 at Heuriger Mayer am Pfarrplatz. Please RSVP by Wednesday – a poll follows in the channel.',
        },
        replies: [
          {
            key: 'a9r1',
            from: 'david',
            at: 'd-1 10:44',
            text: { de: 'Gibt es auch eine Online-Option für uns Remote-Leute? 😄', en: 'Is there an online option for us remote folks? 😄' },
          },
          {
            key: 'a9r2',
            from: 'katharina',
            at: 'd-1 10:52',
            text: {
              de: 'Wir übernehmen Anreise und Hotel für alle aus Berlin, Brno und Linz – Miriam koordiniert das.',
              en: 'We cover travel and hotel for everyone from Berlin, Brno and Linz – Miriam is coordinating.',
            },
            reactions: { '❤️': ['david', 'lukas', 'felix'] },
          },
        ],
      },
      {
        key: 'a10',
        from: 'max',
        at: 'm-140',
        text: {
          de: 'Release 4.3 „Gletscher“ geht nächste Woche in die QA-Runde. {@lena} kannst du am Donnerstag kurz in die Demo im Sprint-Review schauen?',
          en: 'Release 4.3 “Gletscher” enters the QA round next week. {@lena} could you join the demo in Thursday’s sprint review?',
        },
      },
      {
        key: 'a11',
        from: 'jonas',
        at: 'm-52',
        text: {
          de: 'Kurzer Hinweis: Die Bäckerei Steinbauer steigt von Starter auf Business um – 12 Filialen ab Jänner. 🥨',
          en: 'Quick note: Bäckerei Steinbauer is upgrading from Starter to Business – 12 branches from January. 🥨',
        },
        reactions: { '🥨': ['sophie', 'anna'] },
      },
    ],
  },
  {
    key: 'vertrieb',
    name: { de: 'vertrieb', en: 'sales' },
    type: 'team',
    owner: 'sophie',
    members: ['lena', 'sophie', 'jonas', 'max', 'katharina', 'anna', 'miriam'],
    createdDaysAgo: 1400,
    viewedMinutesAgo: 600,
    messages: [
      {
        key: 'v1',
        from: 'sophie',
        at: 'd-6 08:30',
        text: {
          de: 'Pipeline-Update KW 48: Angebot Donautal (113.760 €/Jahr) liegt beim Einkauf, Feldkirch in der Verhandlung, Hofmann qualifiziert. Gesamtpipeline jetzt 368.220 €.',
          en: 'Pipeline update week 48: the Donautal proposal (€113,760/year) is with procurement, Feldkirch in negotiation, Hofmann qualified. Total pipeline now €368,220.',
        },
        reactions: { '📈': ['lena', 'max', 'anna'] },
      },
      {
        key: 'v2',
        from: 'jonas',
        at: 'd-6 11:15',
        text: {
          de: 'Brauerei Kaltenbach hat die Verlängerung unterschrieben – Business-Plan, 45 Nutzer, 42.660 € pro Jahr. Rechnung geht heute raus.',
          en: 'Brauerei Kaltenbach signed the renewal – Business plan, 45 users, €42,660 per year. The invoice goes out today.',
        },
        reactions: { '🍺': ['sophie', 'lena', 'max', 'katharina'] },
        replies: [
          {
            key: 'v2r1',
            from: 'anna',
            at: 'd-6 11:40',
            text: { de: 'Rechnung RE-2026-1184 ist raus, Zahlungsziel 30 Tage.', en: 'Invoice RE-2026-1184 is out, payment due in 30 days.' },
          },
        ],
      },
      {
        key: 'v3',
        from: 'sophie',
        at: 'd-5 09:50',
        text: {
          de: 'Donautal fragt nach einem Mengenrabatt ab 100 Lizenzen. Ich würde 8 % anbieten, wenn sie drei Jahre Laufzeit nehmen. Meinungen?',
          en: 'Donautal is asking for a volume discount from 100 licenses. I would offer 8% if they commit to three years. Opinions?',
        },
        replies: [
          {
            key: 'v3r1',
            from: 'anna',
            at: 'd-5 10:05',
            text: {
              de: 'Rechnerisch geht 8 % bei 36 Monaten, Deckungsbeitrag bleibt über 70 %. Bei 24 Monaten maximal 5 %.',
              en: '8% works with 36 months, contribution margin stays above 70%. With 24 months at most 5%.',
            },
          },
          {
            key: 'v3r2',
            from: 'lena',
            at: 'd-5 10:20',
            text: {
              de: 'Einverstanden mit 8 % bei 36 Monaten. Bitte zusätzlich das Onboarding-Paket pauschal anbieten statt nach Aufwand.',
              en: 'Agreed: 8% for 36 months. Please also offer the onboarding package as a flat fee instead of time and materials.',
            },
            reactions: { '👍': ['sophie', 'anna'] },
          },
          {
            key: 'v3r3',
            from: 'sophie',
            at: 'd-5 10:31',
            text: {
              de: 'Super, ich passe das {doc:angebot-donautal} an und schicke es Herrn Ebner bis morgen.',
              en: 'Great, I will update the {doc:angebot-donautal} and send it to Mr Ebner by tomorrow.',
            },
          },
        ],
      },
      {
        key: 'v4',
        from: 'katharina',
        at: 'd-4 14:10',
        text: {
          de: 'Leads von der Messe in Hamburg sind im CRM: 23 Kontakte, davon 5 heiß – u. a. Nordlicht Energie (Herr Petersen). Wer übernimmt Norddeutschland?',
          en: 'Leads from the Hamburg trade fair are in the CRM: 23 contacts, 5 of them hot – including Nordlicht Energie (Mr Petersen). Who takes northern Germany?',
        },
        replies: [
          {
            key: 'v4r1',
            from: 'sophie',
            at: 'd-4 14:25',
            text: { de: 'Übernehme ich bis Clara eingearbeitet ist.', en: 'I will take it until Clara is up to speed.' },
          },
        ],
      },
      {
        key: 'v5',
        from: 'sophie',
        at: 'd-3 08:55',
        text: {
          de: 'Stadtwerke Feldkirch: Die Ausschreibungsunterlagen sind da, Abgabe am 12.12. um 12:00. {@lena} wir brauchen deine Unterschrift auf der Eigenerklärung.',
          en: 'Stadtwerke Feldkirch: the tender documents arrived, submission on Dec 12 at noon. {@lena} we need your signature on the self-declaration.',
        },
        replies: [
          {
            key: 'v5r1',
            from: 'lena',
            at: 'd-3 09:30',
            text: { de: 'Mache ich heute Nachmittag, leg sie mir bitte in den Ordner.', en: 'I will do it this afternoon, please put it in the folder.' },
          },
          {
            key: 'v5r2',
            from: 'max',
            at: 'd-3 11:02',
            text: {
              de: 'Technischer Teil (Hosting in Österreich, ISO 27001) ist zu 80 % fertig. Fehlt nur noch das Datenschutzkonzept.',
              en: 'The technical part (hosting in Austria, ISO 27001) is 80% done. Only the data protection concept is missing.',
            },
          },
        ],
      },
      {
        key: 'v6',
        from: 'jonas',
        at: 'd-2 15:35',
        text: {
          de: 'Praxisgemeinschaft Dr. Weber in Graz hat DSGVO-Fragen (Auftragsverarbeitung, Serverstandort). Ich schicke ihnen das {doc:dsgvo-verzeichnis} und die AVV-Vorlage.',
          en: 'Praxisgemeinschaft Dr. Weber in Graz has GDPR questions (data processing, server location). I am sending them the {doc:dsgvo-verzeichnis} and the DPA template.',
        },
        reactions: { '👍': ['sophie'] },
      },
      {
        key: 'v7',
        from: 'anna',
        at: 'd-1 09:10',
        text: {
          de: 'Kurzer Stand Forecast Q4: Wir liegen bei 103 % vom Plan. Wenn Donautal noch im Dezember unterschreibt, landen wir bei 118 %.',
          en: 'Quick Q4 forecast update: we are at 103% of plan. If Donautal signs in December, we land at 118%.',
        },
        reactions: { '🎯': ['lena', 'sophie', 'max'] },
      },
      {
        key: 'v8',
        from: 'sophie',
        at: 'm-210',
        text: {
          de: 'Herr Ebner von Donautal hat gerade angerufen: Sie wollen am Dienstag eine Video-Demo des Flottenmoduls mit ihrem IT-Leiter. Passt 10:00?',
          en: 'Mr Ebner from Donautal just called: they want a video demo of the fleet module with their head of IT on Tuesday. Does 10:00 work?',
        },
        replies: [
          {
            key: 'v8r1',
            from: 'max',
            at: 'm-195',
            text: { de: 'Ich kann 10:00. Ich bereite die Telematik-Schnittstelle vor.', en: 'I can do 10:00. I will prepare the telematics interface.' },
          },
          {
            key: 'v8r2',
            from: 'jonas',
            at: 'm-180',
            text: { de: 'Bin auch dabei, ich übernehme den Teil Kundenportal.', en: 'I am in too, I will cover the customer portal part.' },
          },
        ],
      },
      {
        key: 'v9',
        from: 'sophie',
        at: 'm-35',
        text: {
          de: '{@lena} kurze Frage: Darf ich Donautal für die ersten drei Monate einen dedizierten Ansprechpartner zusagen? Das würde den Deal deutlich beschleunigen.',
          en: '{@lena} quick question: may I promise Donautal a dedicated contact for the first three months? That would speed up the deal considerably.',
        },
      },
    ],
  },
  {
    key: 'produkt',
    name: { de: 'produkt', en: 'product' },
    type: 'team',
    owner: 'lukas',
    members: ['lena', 'max', 'lukas', 'elif', 'david', 'felix', 'tobias', 'jonas'],
    createdDaysAgo: 1200,
    viewedMinutesAgo: 240,
    messages: [
      {
        key: 'p1',
        from: 'lukas',
        at: 'd-6 09:12',
        text: {
          de: 'Die {doc:roadmap-2027} ist aktualisiert: Offline-Modus für die Techniker-App rückt in Q1, SSO mit Entra ID bleibt in 4.3.',
          en: 'The {doc:roadmap-2027} is updated: offline mode for the technician app moves to Q1, SSO with Entra ID stays in 4.3.',
        },
        reactions: { '👀': ['max', 'elif', 'david'] },
      },
      {
        key: 'p2',
        from: 'elif',
        at: 'd-5 13:40',
        text: {
          de: 'Neue Entwürfe fürs Kundenportal sind im Canvas. Größte Änderung: Störungsmeldung in drei statt sieben Schritten, inkl. Foto-Upload.',
          en: 'New customer portal designs are in the canvas. Biggest change: reporting a fault takes three steps instead of seven, including photo upload.',
        },
        replies: [
          {
            key: 'p2r1',
            from: 'jonas',
            at: 'd-5 14:02',
            text: {
              de: 'Das wird die Stadtwerke freuen – genau darüber haben sie sich beim letzten Termin beschwert.',
              en: 'The utilities will love that – exactly what they complained about in the last meeting.',
            },
          },
          {
            key: 'p2r2',
            from: 'lukas',
            at: 'd-5 14:30',
            text: {
              de: 'Lass uns die Barrierefreiheit (BFSG) gleich mitprüfen, bevor wir in die Umsetzung gehen.',
              en: 'Let us check accessibility (BFSG) right away before we start building.',
            },
            reactions: { '✅': ['elif'] },
          },
        ],
      },
      {
        key: 'p3',
        from: 'tobias',
        at: 'd-4 10:05',
        text: {
          de: 'Top-3-Wünsche aus dem Support im November: 1) Export der Einsatzberichte als PDF, 2) Mehrsprachigkeit im Portal, 3) Benachrichtigung bei Terminverschiebung per SMS.',
          en: 'Top 3 requests from support in November: 1) export of job reports as PDF, 2) multilingual portal, 3) SMS notification when appointments move.',
        },
        reactions: { '📝': ['lukas'] },
      },
      {
        key: 'p4',
        from: 'lukas',
        at: 'd-3 11:20',
        text: {
          de: 'Priorisierung für 4.4 steht zur Abstimmung. {@lena} {@max} bitte bis Freitag Feedback, dann frieren wir den Scope ein.',
          en: 'Prioritization for 4.4 is up for review. {@lena} {@max} please send feedback by Friday, then we freeze the scope.',
        },
        replies: [
          {
            key: 'p4r1',
            from: 'max',
            at: 'd-3 13:10',
            text: {
              de: 'Von meiner Seite passt es, aber Audit-Log-Export bitte vor den PDF-Export ziehen – das braucht Feldkirch für die Ausschreibung.',
              en: 'Fine from my side, but please put audit log export before PDF export – Feldkirch needs it for the tender.',
            },
          },
          {
            key: 'p4r2',
            from: 'lena',
            at: 'd-3 16:45',
            text: { de: 'Zustimmung zu Max. Rest passt so. 👍', en: 'Agree with Max. The rest is fine. 👍' },
          },
        ],
      },
      {
        key: 'p5',
        from: 'felix',
        at: 'd-2 15:12',
        text: {
          de: 'Auswertung Nutzungsdaten: Die Einsatzplanung wird im Schnitt 41 Minuten pro Tag genutzt, die mobile App 2,7-mal öfter als letztes Jahr. Dashboard folgt.',
          en: 'Usage analysis: field scheduling is used 41 minutes a day on average, the mobile app 2.7 times more often than last year. Dashboard to follow.',
        },
        reactions: { '📊': ['lukas', 'lena', 'max'] },
      },
      {
        key: 'p6',
        from: 'david',
        at: 'd-1 09:40',
        text: {
          de: 'Spike zum Offline-Modus ist durch: Sync-Konflikte lösen wir mit CRDTs, Speicherbedarf pro Gerät ca. 40 MB für 500 Aufträge.',
          en: 'The offline mode spike is done: we resolve sync conflicts with CRDTs, storage per device about 40 MB for 500 jobs.',
        },
        replies: [
          {
            key: 'p6r1',
            from: 'lukas',
            at: 'd-1 10:02',
            text: { de: 'Stark! Können wir das im Sprint-Review zeigen?', en: 'Great! Can we show it in the sprint review?' },
          },
          {
            key: 'p6r2',
            from: 'david',
            at: 'd-1 10:15',
            text: { de: 'Klar, ich bereite eine kurze Demo auf dem Tablet vor.', en: 'Sure, I will prepare a short demo on the tablet.' },
          },
        ],
      },
      {
        key: 'p7',
        from: 'elif',
        at: 'm-75',
        text: {
          de: 'Kurzer Teaser: So sieht die neue Störungsmeldung auf dem Handy aus. Feedback gerne im Thread! 📱',
          en: 'Quick teaser: this is what the new fault report looks like on a phone. Feedback welcome in the thread! 📱',
        },
        attach: 'img-dashboard',
        reactions: { '😍': ['lukas', 'jonas'] },
      },
    ],
  },
  {
    key: 'entwicklung',
    name: { de: 'entwicklung', en: 'engineering' },
    type: 'team',
    owner: 'max',
    members: ['lena', 'max', 'david', 'lukas', 'felix', 'elif', 'tobias'],
    createdDaysAgo: 1300,
    viewedMinutesAgo: 30,
    messages: [
      {
        key: 'e1',
        from: 'david',
        at: 'd-6 08:05',
        text: {
          de: 'PR für SSO mit Entra ID ist offen. Tests grün, fehlt noch ein Review. Achtung: neue Umgebungsvariable `ENTRA_TENANT_ID`.',
          en: 'The PR for SSO with Entra ID is open. Tests green, one review missing. Note: new environment variable `ENTRA_TENANT_ID`.',
        },
        replies: [
          {
            key: 'e1r1',
            from: 'max',
            at: 'd-6 09:30',
            text: { de: 'Schau ich mir nach dem Daily an.', en: 'I will look at it after the daily.' },
          },
          {
            key: 'e1r2',
            from: 'max',
            at: 'd-6 11:12',
            text: { de: 'Approved, zwei kleine Anmerkungen im Code. 👍', en: 'Approved, two small notes in the code. 👍' },
          },
        ],
      },
      {
        key: 'e2',
        from: 'felix',
        at: 'd-5 10:22',
        text: {
          de: 'Die nächtlichen Backups dauern seit dem Datenbank-Upgrade 40 % kürzer. Messwerte hänge ich ans Ticket.',
          en: 'Since the database upgrade the nightly backups take 40% less time. I am attaching the measurements to the ticket.',
        },
        reactions: { '⚡': ['max', 'david'] },
      },
      {
        key: 'e3',
        from: 'tobias',
        at: 'd-4 07:58',
        text: {
          de: '⚠️ Zwei Kunden melden Verzögerungen beim Login (Brauerei Kaltenbach, Bergwerk Outdoor). Kann sich das jemand anschauen?',
          en: '⚠️ Two customers report slow logins (Brauerei Kaltenbach, Bergwerk Outdoor). Can someone take a look?',
        },
        replies: [
          {
            key: 'e3r1',
            from: 'david',
            at: 'd-4 08:06',
            text: { de: 'Bin dran. Sieht nach dem Token-Cache aus.', en: 'On it. Looks like the token cache.' },
          },
          {
            key: 'e3r2',
            from: 'david',
            at: 'd-4 08:41',
            text: {
              de: 'Behoben – Cache-TTL war nach dem Deployment zu kurz. Login wieder unter 300 ms. Postmortem folgt.',
              en: 'Fixed – the cache TTL was too short after the deployment. Login is back under 300 ms. Postmortem to follow.',
            },
            reactions: { '🙏': ['tobias', 'max', 'lena'] },
          },
          {
            key: 'e3r3',
            from: 'max',
            at: 'd-4 09:15',
            text: {
              de: 'Danke David! Bitte im {doc:postmortem-login} auch den Alarm für die Login-Latenz ergänzen.',
              en: 'Thanks David! Please add the alert for login latency to the {doc:postmortem-login} as well.',
            },
          },
        ],
      },
      {
        key: 'e4',
        from: 'lukas',
        at: 'd-3 14:00',
        text: {
          de: 'Sprint 48 Review am Donnerstag 14:00: Audit-Log-Export, SSO, neue Kartenansicht. Wer demonstriert was?',
          en: 'Sprint 48 review on Thursday at 2 pm: audit log export, SSO, new map view. Who demos what?',
        },
        replies: [
          {
            key: 'e4r1',
            from: 'david',
            at: 'd-3 14:12',
            text: { de: 'SSO übernehme ich.', en: 'I will take SSO.' },
          },
          {
            key: 'e4r2',
            from: 'felix',
            at: 'd-3 14:20',
            text: { de: 'Audit-Log-Export mache ich, zusammen mit Max.', en: 'I will do the audit log export, together with Max.' },
          },
        ],
      },
      {
        key: 'e5',
        from: 'max',
        at: 'd-2 09:30',
        text: {
          de: 'Architektur-Entscheidung: Wir bleiben für die Techniker-App bei SQLite + CRDT-Sync. Begründung und Diagramm im Canvas {doc:canvas-architektur}.',
          en: 'Architecture decision: we stay with SQLite + CRDT sync for the technician app. Rationale and diagram in the canvas {doc:canvas-architektur}.',
        },
        reactions: { '👍': ['david', 'lukas', 'felix'] },
      },
      {
        key: 'e6',
        from: 'david',
        at: 'd-1 16:20',
        text: {
          de: 'Release-Kandidat 4.3.0-rc1 ist auf Staging. Bitte bis Montag durchtesten, Testplan im Ticket.',
          en: 'Release candidate 4.3.0-rc1 is on staging. Please test by Monday, test plan in the ticket.',
        },
        edited: true,
      },
      {
        key: 'e7',
        from: 'felix',
        at: 'm-65',
        text: {
          de: 'Kleiner Fund beim Testen: Die Kartenansicht lädt bei mehr als 2.000 Einsätzen spürbar langsamer. Ich mache ein Ticket mit Messwerten.',
          en: 'Small finding while testing: the map view gets noticeably slower with more than 2,000 jobs. I am opening a ticket with measurements.',
        },
      },
      {
        key: 'e8',
        from: 'max',
        at: 'm-18',
        text: {
          de: 'Danke Felix – bitte mit Clustering ab 500 Markern probieren. {@david} hast du Zeit für ein kurzes Pairing?',
          en: 'Thanks Felix – please try clustering from 500 markers. {@david} do you have time for a quick pairing session?',
        },
      },
    ],
  },
  {
    key: 'support',
    name: { de: 'support', en: 'support' },
    type: 'team',
    owner: 'tobias',
    members: ['lena', 'tobias', 'jonas', 'david', 'max', 'felix'],
    createdDaysAgo: 1000,
    viewedMinutesAgo: 1500,
    messages: [
      {
        key: 's1',
        from: 'tobias',
        at: 'd-6 08:10',
        text: {
          de: 'Wochenstart im Support: 37 offene Tickets, davon 3 mit Priorität hoch. Bereitschaft diese Woche: Jonas.',
          en: 'Support week kickoff: 37 open tickets, 3 of them high priority. On call this week: Jonas.',
        },
      },
      {
        key: 's2',
        from: 'jonas',
        at: 'd-5 13:20',
        text: {
          de: 'Stadtwerke Feldkirch können keine Wartungsprotokolle mehr exportieren (Fehler 500). Ticket #4821, betrifft auch die Ausschreibungsdemo!',
          en: 'Stadtwerke Feldkirch can no longer export maintenance reports (error 500). Ticket #4821, also affects the tender demo!',
        },
        replies: [
          {
            key: 's2r1',
            from: 'david',
            at: 'd-5 13:45',
            text: { de: 'Reproduziert. Sonderzeichen im Anlagennamen („Umspannwerk Nord/Süd“). Fix kommt heute.', en: 'Reproduced. Special characters in the asset name (“Umspannwerk Nord/Süd”). Fix comes today.' },
          },
          {
            key: 's2r2',
            from: 'jonas',
            at: 'd-5 17:02',
            text: { de: 'Kunde bestätigt: Export funktioniert wieder. Danke! 🙌', en: 'Customer confirms: export works again. Thanks! 🙌' },
            reactions: { '🎉': ['tobias', 'david'] },
          },
        ],
      },
      {
        key: 's3',
        from: 'tobias',
        at: 'd-4 11:00',
        text: {
          de: 'Neue Textbausteine für häufige Fragen (Passwort zurücksetzen, Rollen & Rechte, CSV-Import) sind im Support-Ordner.',
          en: 'New canned replies for common questions (reset password, roles & permissions, CSV import) are in the support folder.',
        },
      },
      {
        key: 's4',
        from: 'felix',
        at: 'd-3 10:40',
        text: {
          de: 'Die Ticketzahlen nach Kategorie für November sind ausgewertet: 31 % Bedienfragen, 22 % Import, 14 % Rechnungen, Rest gemischt.',
          en: 'November tickets by category are analyzed: 31% usage questions, 22% import, 14% invoices, the rest mixed.',
        },
        reactions: { '👍': ['tobias'] },
      },
      {
        key: 's5',
        from: 'jonas',
        at: 'd-2 09:25',
        text: {
          de: 'Hofmann Maschinenbau fragt, ob wir Wartungsintervalle aus SAP PM importieren können. {@max} gibt es dafür schon eine Schnittstelle?',
          en: 'Hofmann Maschinenbau asks whether we can import maintenance intervals from SAP PM. {@max} is there an interface for that yet?',
        },
        replies: [
          {
            key: 's5r1',
            from: 'max',
            at: 'd-2 10:05',
            text: {
              de: 'Noch nicht nativ, aber über den CSV-Import mit Mapping-Vorlage. Ich schicke dir die Doku.',
              en: 'Not natively yet, but through the CSV import with a mapping template. I will send you the docs.',
            },
          },
        ],
      },
      {
        key: 's6',
        from: 'tobias',
        at: 'd-1 15:50',
        text: {
          de: 'Zufriedenheit im Support-Chat diese Woche: 4,8 von 5 ⭐ bei 112 Bewertungen.',
          en: 'Support chat satisfaction this week: 4.8 out of 5 ⭐ from 112 ratings.',
        },
        reactions: { '⭐': ['lena', 'jonas', 'max'] },
      },
      {
        key: 's7',
        from: 'jonas',
        at: 'm-95',
        text: {
          de: 'Bergwerk Outdoor meldet doppelte Einsätze nach dem CSV-Import. Ich schaue mir die Datei gerade an.',
          en: 'Bergwerk Outdoor reports duplicate jobs after the CSV import. I am looking at the file right now.',
        },
      },
    ],
  },
  {
    key: 'kaffeekueche',
    name: { de: 'kaffeeküche', en: 'coffee-corner' },
    type: 'public',
    owner: 'katharina',
    members: ALL,
    createdDaysAgo: 2500,
    viewedMinutesAgo: 2000,
    messages: [
      {
        key: 'k1',
        from: 'felix',
        at: 'd-5 12:15',
        text: { de: 'Wer kommt mit zum Mittagessen? Neuer Vietnamese am Naschmarkt 🍜', en: 'Who is coming for lunch? New Vietnamese place at Naschmarkt 🍜' },
        reactions: { '🙋': ['katharina', 'miriam', 'anna'] },
      },
      {
        key: 'k2',
        from: 'miriam',
        at: 'd-4 15:30',
        text: { de: 'Es gibt Kuchen in der Küche – Geburtstag von Anna! 🎂', en: 'There is cake in the kitchen – it is Anna’s birthday! 🎂' },
        reactions: { '🎂': ['lena', 'max', 'jonas', 'katharina', 'felix', 'tobias'], '🎉': ['sophie', 'elif'] },
        replies: [
          {
            key: 'k2r1',
            from: 'anna',
            at: 'd-4 15:41',
            text: { de: 'Danke euch allen! 🥰', en: 'Thank you all! 🥰' },
          },
        ],
      },
      {
        key: 'k3',
        from: 'david',
        at: 'd-3 08:20',
        text: { de: 'Grüße aus Brno – heute der erste Schnee! ❄️', en: 'Greetings from Brno – first snow today! ❄️' },
        reactions: { '❄️': ['lukas', 'elif'] },
      },
      {
        key: 'k4',
        from: 'katharina',
        at: 'd-2 16:00',
        text: { de: 'Laufgruppe am Donnerstag 17:30 im Prater – wer ist dabei? 🏃‍♀️', en: 'Running group on Thursday 5:30 pm in the Prater – who is in? 🏃‍♀️' },
        replies: [
          { key: 'k4r1', from: 'jonas', at: 'd-2 16:10', text: { de: 'Bin dabei!', en: 'I am in!' } },
          { key: 'k4r2', from: 'lena', at: 'd-2 16:40', text: { de: 'Diesmal schaffe ich es auch 😄', en: 'I will make it this time 😄' } },
        ],
      },
      {
        key: 'k5',
        from: 'tobias',
        at: 'd-1 12:05',
        text: { de: 'Der Kaffeevollautomat in Graz ist repariert. Die Welt ist wieder in Ordnung ☕', en: 'The coffee machine in Graz is fixed. All is well with the world again ☕' },
        reactions: { '☕': ['felix', 'jonas', 'katharina'] },
      },
    ],
  },
  {
    key: 'ankuendigungen',
    name: { de: 'ankündigungen', en: 'announcements' },
    type: 'team',
    owner: 'lena',
    members: ALL,
    createdDaysAgo: 2800,
    viewedMinutesAgo: 3000,
    messages: [
      {
        key: 'n1',
        from: 'lena',
        at: 'd-6 08:00',
        text: {
          de: '📣 Ab 1. Jänner gilt die neue Homeoffice-Regelung: bis zu drei Tage pro Woche remote, Kernzeit 10–15 Uhr. Details im People-Handbuch.',
          en: '📣 From January 1 the new remote work policy applies: up to three days per week remote, core hours 10 am–3 pm. Details in the People handbook.',
        },
        reactions: { '👍': ['max', 'sophie', 'jonas', 'anna', 'lukas', 'katharina', 'david', 'elif', 'tobias', 'miriam', 'felix'] },
      },
      {
        key: 'n2',
        from: 'max',
        at: 'd-4 09:00',
        text: {
          de: '🔐 Ab sofort ist die Zwei-Faktor-Anmeldung für alle internen Systeme Pflicht. Bitte bis Freitag einrichten – Anleitung im Wiki.',
          en: '🔐 Two-factor sign-in is now mandatory for all internal systems. Please set it up by Friday – instructions in the wiki.',
        },
        reactions: { '✅': ['david', 'felix', 'tobias', 'anna'] },
      },
      {
        key: 'n3',
        from: 'miriam',
        at: 'd-2 11:00',
        text: {
          de: '🎄 Der {doc:urlaubsplan} für die Weihnachtszeit ist online. Bitte Vertretungen bis 10.12. eintragen.',
          en: '🎄 The {doc:urlaubsplan} for the holidays is online. Please add your cover by Dec 10.',
        },
      },
      {
        key: 'n4',
        from: 'lena',
        at: 'm-300',
        text: {
          de: '📣 Wir eröffnen im Frühjahr offiziell das Büro in München! Sophie übernimmt die Standortleitung. Mehr dazu beim All-Hands am Freitag.',
          en: '📣 We are officially opening the Munich office in spring! Sophie takes over as site lead. More at Friday’s all-hands.',
        },
        reactions: { '🎉': ['max', 'jonas', 'anna', 'katharina', 'elif', 'tobias', 'miriam'], '🥨': ['sophie', 'lukas'] },
      },
    ],
  },
  {
    key: 'kunde-donautal',
    name: { de: 'kunde-donautal', en: 'customer-donautal' },
    type: 'private',
    owner: 'sophie',
    members: ['lena', 'sophie', 'jonas', 'max'],
    createdDaysAgo: 45,
    viewedMinutesAgo: 400,
    messages: [
      {
        key: 'dt1',
        from: 'sophie',
        at: 'd-5 16:20',
        text: {
          de: 'Zusammenfassung Termin mit Herrn Ebner (Leiter Fuhrpark): 120 Fahrzeuge, Telematik von zwei Anbietern, Start Pilot in Regensburg im März.',
          en: 'Summary of the meeting with Mr Ebner (head of fleet): 120 vehicles, telematics from two vendors, pilot start in Regensburg in March.',
        },
      },
      {
        key: 'dt2',
        from: 'max',
        at: 'd-4 10:00',
        text: {
          de: 'Telematik-Schnittstelle ist machbar, beide Anbieter haben REST-APIs. Aufwand ca. 15 Personentage.',
          en: 'The telematics interface is feasible, both vendors have REST APIs. Effort about 15 person days.',
        },
      },
      {
        key: 'dt3',
        from: 'jonas',
        at: 'd-2 11:30',
        text: {
          de: 'Frau Reiter aus dem Einkauf möchte die Referenz der Brauerei Kaltenbach sprechen. Ich frage Herrn Kaltenbach.',
          en: 'Ms Reiter from procurement would like to speak to the Brauerei Kaltenbach reference. I will ask Mr Kaltenbach.',
        },
      },
      {
        key: 'dt4',
        from: 'sophie',
        at: 'm-150',
        text: {
          de: 'Angebot v3 ist raus: 120 Lizenzen, 36 Monate, 8 % Rabatt, Onboarding pauschal 6.900 €. Jetzt heißt es Daumen drücken 🤞',
          en: 'Proposal v3 is out: 120 licenses, 36 months, 8% discount, flat onboarding €6,900. Fingers crossed now 🤞',
        },
        reactions: { '🤞': ['lena', 'max', 'jonas'] },
      },
    ],
  },
  {
    key: 'release-43',
    name: { de: 'release-4-3-gletscher', en: 'release-4-3-gletscher' },
    type: 'team',
    owner: 'lukas',
    members: ['lena', 'max', 'lukas', 'david', 'elif', 'felix', 'tobias'],
    createdDaysAgo: 30,
    viewedMinutesAgo: 1300,
    messages: [
      {
        key: 'r1',
        from: 'lukas',
        at: 'd-6 10:00',
        text: {
          de: 'Kanal für Release 4.3 „Gletscher“ (Ziel: 15.01.2027). Scope: Offline-Modus Beta, SSO mit Entra ID, Audit-Log-Export, Kartenansicht.',
          en: 'Channel for release 4.3 “Gletscher” (target: Jan 15, 2027). Scope: offline mode beta, SSO with Entra ID, audit log export, map view.',
        },
      },
      {
        key: 'r2',
        from: 'tobias',
        at: 'd-3 09:15',
        text: {
          de: 'Support braucht die Release Notes spätestens eine Woche vor dem Rollout für die Kundeninfo.',
          en: 'Support needs the release notes at least one week before rollout for the customer newsletter.',
        },
      },
      {
        key: 'r3',
        from: 'david',
        at: 'd-1 17:05',
        text: { de: 'rc1 ist auf Staging, Changelog im Ticket.', en: 'rc1 is on staging, changelog in the ticket.' },
        reactions: { '🚢': ['lukas', 'max'] },
      },
    ],
  },
  {
    key: 'iso-27001',
    name: { de: 'iso-27001-nis2', en: 'iso-27001-nis2' },
    type: 'private',
    owner: 'max',
    members: ['lena', 'max', 'anna', 'miriam'],
    createdDaysAgo: 60,
    viewedMinutesAgo: 2500,
    messages: [
      {
        key: 'i1',
        from: 'max',
        at: 'd-5 09:00',
        text: {
          de: 'Gap-Analyse ISO 27001 ist fertig: 14 von 93 Maßnahmen offen, davon 4 kritisch (u. a. Lieferantenmanagement, Notfallübung).',
          en: 'The ISO 27001 gap analysis is done: 14 of 93 controls open, 4 of them critical (including supplier management and a disaster drill).',
        },
      },
      {
        key: 'i2',
        from: 'anna',
        at: 'd-3 14:30',
        text: {
          de: 'Lieferantenliste mit AVV-Status ist aktualisiert. Rechenzentrum Süd hat das neue Zertifikat geschickt.',
          en: 'The supplier list with DPA status is updated. Rechenzentrum Süd sent the new certificate.',
        },
      },
      {
        key: 'i3',
        from: 'miriam',
        at: 'd-1 10:10',
        text: {
          de: 'Die Awareness-Schulung für alle ist für den 14.01. gebucht (online, 90 Minuten).',
          en: 'Awareness training for everyone is booked for Jan 14 (online, 90 minutes).',
        },
      },
    ],
  },
  {
    key: 'marketing',
    name: { de: 'marketing', en: 'marketing' },
    type: 'public',
    owner: 'katharina',
    members: ['lena', 'katharina', 'sophie', 'elif'],
    createdDaysAgo: 700,
    viewedMinutesAgo: 3000,
    messages: [
      {
        key: 'mk1',
        from: 'katharina',
        at: 'd-4 13:00',
        text: {
          de: 'Case Study Brauerei Kaltenbach ist freigegeben 🍺 Veröffentlichung nächste Woche auf der Website und LinkedIn.',
          en: 'The Brauerei Kaltenbach case study is approved 🍺 Publishing next week on the website and LinkedIn.',
        },
        reactions: { '🍺': ['sophie', 'lena'] },
      },
      {
        key: 'mk2',
        from: 'elif',
        at: 'd-2 10:30',
        text: {
          de: 'Neue Screenshots für die Messe sind in den {doc:brand-guidelines}-Farben fertig.',
          en: 'New screenshots for the trade fair are ready in the {doc:brand-guidelines} colors.',
        },
      },
      {
        key: 'mk3',
        from: 'katharina',
        at: 'm-400',
        text: {
          de: 'Newsletter Dezember: 2.140 Empfänger, Öffnungsrate 41 %. Bestwert dieses Jahr!',
          en: 'December newsletter: 2,140 recipients, 41% open rate. Best this year!',
        },
      },
    ],
  },
  {
    key: 'buero-muenchen',
    name: { de: 'büro-münchen', en: 'munich-office' },
    type: 'team',
    owner: 'sophie',
    members: ['lena', 'sophie', 'miriam', 'lukas', 'katharina'],
    createdDaysAgo: 90,
    viewedMinutesAgo: 4000,
    messages: [
      {
        key: 'bm1',
        from: 'sophie',
        at: 'd-5 11:00',
        text: {
          de: 'Mietvertrag für die Fläche in der Maxvorstadt ist unterschrieben: 180 m², 14 Arbeitsplätze, Bezug 1. März.',
          en: 'The lease for the space in Maxvorstadt is signed: 180 m², 14 desks, move-in March 1.',
        },
        reactions: { '🎉': ['lena', 'miriam', 'katharina'] },
      },
      {
        key: 'bm2',
        from: 'miriam',
        at: 'd-2 14:00',
        text: {
          de: 'Zwei Stellen für München sind ausgeschrieben: Account Executive und Customer Success Manager.',
          en: 'Two Munich roles are posted: Account Executive and Customer Success Manager.',
        },
      },
    ],
  },
  {
    key: 'people',
    name: { de: 'people-recruiting', en: 'people-recruiting' },
    type: 'private',
    owner: 'miriam',
    members: ['lena', 'miriam', 'max'],
    createdDaysAgo: 400,
    viewedMinutesAgo: 1000,
    messages: [
      {
        key: 'pe1',
        from: 'miriam',
        at: 'd-3 10:00',
        text: {
          de: 'Drei Finalisten für die Stelle Senior Frontend: zwei aus Wien, eine aus Linz. Zweitgespräche nächste Woche.',
          en: 'Three finalists for the senior frontend role: two from Vienna, one from Linz. Second interviews next week.',
        },
      },
      {
        key: 'pe2',
        from: 'max',
        at: 'd-3 11:30',
        text: {
          de: 'Ich übernehme die Technik-Interviews, Mittwoch und Donnerstag vormittags.',
          en: 'I will do the technical interviews, Wednesday and Thursday mornings.',
        },
      },
    ],
  },
  {
    key: 'design-reviews',
    name: { de: 'design-reviews', en: 'design-reviews' },
    type: 'team',
    owner: 'elif',
    members: ['elif', 'lukas', 'david'],
    createdDaysAgo: 200,
    messages: [
      {
        key: 'dr1',
        from: 'elif',
        at: 'd-2 09:30',
        text: {
          de: 'Review-Runde Kundenportal am Mittwoch – Figma-Link folgt.',
          en: 'Customer portal review round on Wednesday – Figma link to follow.',
        },
      },
    ],
  },
  /* -------------------------------------------------- DMs and groups */
  {
    key: 'dm-max',
    name: null,
    type: 'direct_message',
    owner: 'lena',
    members: ['lena', 'max'],
    createdDaysAgo: 2800,
    viewedMinutesAgo: 20,
    messages: [
      {
        key: 'dmx1',
        from: 'max',
        at: 'd-3 18:10',
        text: {
          de: 'Hast du kurz Zeit wegen Budget 2027? Ich würde gerne zwei zusätzliche Entwickler einplanen.',
          en: 'Do you have a minute about the 2027 budget? I would like to plan for two additional developers.',
        },
      },
      {
        key: 'dmx2',
        from: 'lena',
        at: 'd-3 18:25',
        text: {
          de: 'Grundsätzlich ja – lass uns das morgen im Jour fixe mit Anna durchrechnen. Kannst du eine Variante mit einem Senior + einem Junior vorbereiten?',
          en: 'In principle yes – let us run the numbers with Anna in tomorrow’s jour fixe. Can you prepare an option with one senior + one junior?',
        },
      },
      {
        key: 'dmx3',
        from: 'max',
        at: 'd-3 18:31',
        text: { de: 'Mache ich 👍', en: 'Will do 👍' },
      },
      {
        key: 'dmx4',
        from: 'max',
        at: 'd-1 08:47',
        text: {
          de: 'Kurzes Update: Das Pen-Test-Ergebnis ist da – keine kritischen Findings, zwei mittlere. Bericht liegt im ISO-Ordner.',
          en: 'Quick update: the pen test results are in – no critical findings, two medium. The report is in the ISO folder.',
        },
        reactions: { '🙌': ['lena'] },
      },
      {
        key: 'dmx5',
        from: 'lena',
        at: 'd-1 09:02',
        text: { de: 'Sehr gut, danke! Bitte die zwei bis Jahresende schließen.', en: 'Very good, thanks! Please close those two by year end.' },
      },
      {
        key: 'dmx6',
        from: 'max',
        at: 'm-12',
        text: {
          de: 'Hast du 5 Minuten für einen kurzen Call wegen der Hosting-Kosten 2027? Rechenzentrum Süd hat ein neues Angebot geschickt.',
          en: 'Do you have 5 minutes for a quick call about the 2027 hosting costs? Rechenzentrum Süd sent a new offer.',
        },
      },
    ],
  },
  {
    key: 'dm-sophie',
    name: null,
    type: 'direct_message',
    owner: 'sophie',
    members: ['lena', 'sophie'],
    createdDaysAgo: 1400,
    viewedMinutesAgo: 300,
    messages: [
      {
        key: 'dms1',
        from: 'sophie',
        at: 'd-2 17:30',
        text: {
          de: 'Ich habe mit Frau Moosbrugger von der Vergabestelle Feldkirch gesprochen – sie haben eine Rückfrage zur Datenhaltung in Österreich.',
          en: 'I spoke with Ms Moosbrugger from the Feldkirch tender office – they have a question about data residency in Austria.',
        },
      },
      {
        key: 'dms2',
        from: 'lena',
        at: 'd-2 17:45',
        text: {
          de: 'Bitte Max einbinden, der kann das mit dem Rechenzentrum-Zertifikat belegen.',
          en: 'Please loop in Max, he can back it up with the data center certificate.',
        },
      },
      {
        key: 'dms3',
        from: 'sophie',
        at: 'd-1 08:20',
        text: {
          de: 'Erledigt, Antwort ist raus. Außerdem: Ich wäre im Jänner gerne eine Woche in Wien, um Clara einzuarbeiten. Passt das?',
          en: 'Done, the answer is out. Also: I would like to spend a week in Vienna in January to onboard Clara. Does that work?',
        },
      },
      {
        key: 'dms4',
        from: 'lena',
        at: 'd-1 08:35',
        text: { de: 'Sehr gerne, KW 2 wäre ideal.', en: 'Absolutely, week 2 would be ideal.' },
        reactions: { '🙏': ['sophie'] },
      },
      {
        key: 'dms5',
        from: 'sophie',
        at: 'm-28',
        text: {
          de: 'Kleiner Vorgeschmack: Donautal hat das Angebot v3 positiv aufgenommen. Entscheidung fällt im Vorstand am 9.12. 🤞',
          en: 'A little preview: Donautal received proposal v3 positively. Their board decides on Dec 9. 🤞',
        },
      },
    ],
  },
  {
    key: 'dm-jonas',
    name: null,
    type: 'direct_message',
    owner: 'jonas',
    members: ['lena', 'jonas'],
    createdDaysAgo: 1100,
    viewedMinutesAgo: 2000,
    messages: [
      {
        key: 'dmj1',
        from: 'jonas',
        at: 'd-4 13:15',
        text: {
          de: 'Die Bäckerei Steinbauer möchte gern einen Termin mit dir, Frau Steinbauer will persönlich über den Ausbau auf alle Filialen sprechen.',
          en: 'Bäckerei Steinbauer would like a meeting with you, Ms Steinbauer wants to talk about rolling out to all branches in person.',
        },
      },
      {
        key: 'dmj2',
        from: 'lena',
        at: 'd-4 13:40',
        text: {
          de: 'Gerne! Ich bin am 11.12. ohnehin in Linz – Vormittag würde passen.',
          en: 'Happy to! I am in Linz on Dec 11 anyway – the morning would work.',
        },
      },
      {
        key: 'dmj3',
        from: 'jonas',
        at: 'd-4 14:05',
        text: { de: 'Perfekt, ich trage es ein und schicke dir die Unterlagen vorab.', en: 'Perfect, I will book it and send you the materials in advance.' },
        reactions: { '👍': ['lena'] },
      },
      {
        key: 'dmj4',
        from: 'jonas',
        at: 'd-1 16:30',
        text: {
          de: 'Unterlagen für Linz: Nutzungsstatistik der 4 Pilotfilialen + Angebot für 12 Filialen (Business, 9.480 €/Jahr).',
          en: 'Materials for Linz: usage stats of the 4 pilot branches + proposal for 12 branches (Business, €9,480/year).',
        },
      },
    ],
  },
  {
    key: 'dm-anna',
    name: null,
    type: 'direct_message',
    owner: 'anna',
    members: ['lena', 'anna'],
    createdDaysAgo: 1700,
    viewedMinutesAgo: 900,
    messages: [
      {
        key: 'dma1',
        from: 'anna',
        at: 'd-2 10:00',
        text: {
          de: 'Termin mit Frau Moser (Steuerberatung) für den Jahresabschluss: 15.01., 9:00 in ihrer Kanzlei. Passt dir das?',
          en: 'Meeting with Ms Moser (tax advisor) about the annual accounts: Jan 15, 9 am at her office. Does that suit you?',
        },
      },
      {
        key: 'dma2',
        from: 'lena',
        at: 'd-2 10:20',
        text: { de: 'Passt, danke Anna!', en: 'Works, thanks Anna!' },
      },
      {
        key: 'dma3',
        from: 'anna',
        at: 'm-480',
        text: {
          de: 'Die Rückstellungen für Q4 sind gebucht. Kannst du die Freigabe für die Bonuszahlungen im Dezember noch bestätigen?',
          en: 'The Q4 provisions are booked. Can you still confirm the approval for the December bonus payments?',
        },
      },
    ],
  },
  {
    key: 'dm-elif',
    name: null,
    type: 'direct_message',
    owner: 'elif',
    members: ['lena', 'elif'],
    createdDaysAgo: 600,
    viewedMinutesAgo: 3000,
    messages: [
      {
        key: 'dme1',
        from: 'elif',
        at: 'd-3 12:00',
        text: {
          de: 'Danke für dein Feedback zum Portal! Ich habe die Navigation vereinfacht – magst du nochmal drüberschauen?',
          en: 'Thanks for your feedback on the portal! I simplified the navigation – would you take another look?',
        },
      },
      {
        key: 'dme2',
        from: 'lena',
        at: 'd-3 12:30',
        text: { de: 'Sieht viel klarer aus. Gute Arbeit! 👏', en: 'Looks much clearer. Great work! 👏' },
        reactions: { '💜': ['elif'] },
      },
    ],
  },
  {
    key: 'dm-tobias',
    name: null,
    type: 'direct_message',
    owner: 'tobias',
    members: ['lena', 'tobias'],
    createdDaysAgo: 1000,
    viewedMinutesAgo: 4000,
    messages: [
      {
        key: 'dmt1',
        from: 'tobias',
        at: 'd-5 16:00',
        text: {
          de: 'Kurze Info: Ich bin am 19. und 20.12. auf Urlaub, Jonas vertritt mich im Support.',
          en: 'Quick info: I am on vacation on Dec 19 and 20, Jonas covers support for me.',
        },
      },
      {
        key: 'dmt2',
        from: 'lena',
        at: 'd-5 16:12',
        text: { de: 'Danke für die Info, erhol dich gut!', en: 'Thanks for letting me know, enjoy your time off!' },
      },
    ],
  },
  {
    key: 'dm-miriam',
    name: null,
    type: 'direct_message',
    owner: 'miriam',
    members: ['lena', 'miriam'],
    createdDaysAgo: 800,
    viewedMinutesAgo: 600,
    messages: [
      {
        key: 'dmm1',
        from: 'miriam',
        at: 'd-1 11:20',
        text: {
          de: 'Claras Laptop und Zugänge sind vorbereitet. Magst du sie am Montag um 9:30 kurz begrüßen?',
          en: 'Clara’s laptop and accounts are ready. Would you welcome her briefly on Monday at 9:30?',
        },
      },
      {
        key: 'dmm2',
        from: 'lena',
        at: 'd-1 11:35',
        text: { de: 'Sehr gerne, ich blocke mir die Zeit.', en: 'Gladly, I will block the time.' },
      },
    ],
  },
  {
    key: 'gf-runde',
    name: { de: 'GF-Runde', en: 'Leadership circle' },
    type: 'private',
    owner: 'lena',
    members: ['lena', 'max', 'anna', 'sophie'],
    createdDaysAgo: 700,
    viewedMinutesAgo: 180,
    messages: [
      {
        key: 'gf1',
        from: 'lena',
        at: 'd-4 07:45',
        text: {
          de: 'Agenda Jour fixe Montag: 1) Budget 2027, 2) Büro München, 3) Ausschreibung Feldkirch, 4) ISO-Zertifizierung. Protokoll wie immer im {doc:protokoll-jour-fixe}.',
          en: 'Jour fixe agenda for Monday: 1) budget 2027, 2) Munich office, 3) Feldkirch tender, 4) ISO certification. Minutes as always in the {doc:protokoll-jour-fixe}.',
        },
        reactions: { '👍': ['max', 'anna', 'sophie'] },
      },
      {
        key: 'gf2',
        from: 'anna',
        at: 'd-3 16:00',
        text: {
          de: 'Budgetentwurf 2027 ist fertig: Umsatzziel 4,2 Mio. €, Personal +9 FTE, Liquidität für 18 Monate gesichert. Details in der {doc:sheet-umsatzplanung}.',
          en: 'The 2027 budget draft is ready: revenue target €4.2m, headcount +9 FTE, liquidity secured for 18 months. Details in the {doc:sheet-umsatzplanung}.',
        },
        replies: [
          {
            key: 'gf2r1',
            from: 'max',
            at: 'd-3 16:30',
            text: { de: 'Danke Anna – die Hosting-Kosten müssen wir nochmal anschauen, da kommt ein neues Angebot.', en: 'Thanks Anna – we need to revisit hosting costs, a new offer is coming.' },
          },
          {
            key: 'gf2r2',
            from: 'sophie',
            at: 'd-3 17:05',
            text: { de: 'Vertriebsziel DACH passt für mich, ambitioniert aber machbar.', en: 'The DACH sales target works for me, ambitious but doable.' },
          },
        ],
      },
      {
        key: 'gf3',
        from: 'max',
        at: 'd-1 18:00',
        text: {
          de: 'Investor-Update Q4 ist im Entwurf fertig ({doc:pptx-investor-update}). Bitte bis Mittwoch Feedback.',
          en: 'The Q4 investor update draft is ready ({doc:pptx-investor-update}). Please send feedback by Wednesday.',
        },
      },
      {
        key: 'gf4',
        from: 'anna',
        at: 'm-170',
        text: {
          de: '{@lena} die Bank braucht für die Kreditlinie noch die unterschriebene Bilanz 2025. Kannst du die bis Freitag freigeben?',
          en: '{@lena} the bank still needs the signed 2025 balance sheet for the credit line. Can you approve it by Friday?',
        },
      },
    ],
  },
  {
    key: 'grp-portal',
    name: null,
    type: 'private',
    owner: 'elif',
    members: ['lena', 'elif', 'lukas'],
    createdDaysAgo: 30,
    viewedMinutesAgo: 1500,
    messages: [
      {
        key: 'gp1',
        from: 'lukas',
        at: 'd-2 13:00',
        text: {
          de: 'Kurz zu dritt: Sollen wir für das Portal-Relaunch eine Beta mit Bergwerk Outdoor starten? Die haben aktiv nachgefragt.',
          en: 'Quick one among us three: should we start a portal relaunch beta with Bergwerk Outdoor? They actively asked for it.',
        },
      },
      {
        key: 'gp2',
        from: 'elif',
        at: 'd-2 13:20',
        text: { de: 'Fände ich super, deren Filialleitungen sind ideale Testpersonen.', en: 'I would love that, their store managers are ideal testers.' },
      },
      {
        key: 'gp3',
        from: 'lena',
        at: 'd-2 14:00',
        text: { de: 'Go! Bitte mit Jonas abstimmen, er betreut den Kunden.', en: 'Go! Please align with Jonas, he manages the account.' },
        reactions: { '🚀': ['lukas', 'elif'] },
      },
    ],
  },
];

/** Channels muted by Lena (notification service `/unsubscribe`). */
export const SEED_MUTES: readonly { channel: string; mentionsOnly?: boolean; snoozeHours?: number }[] = [
  { channel: 'kaffeekueche', mentionsOnly: true },
  { channel: 'marketing' },
  { channel: 'buero-muenchen', snoozeHours: 20 },
];

/** Lena's sidebar sections. */
export const SEED_SECTIONS: readonly {
  key: string;
  name: SeedText;
  scope: 'personal' | 'team';
  channels: readonly string[];
  rule?: string;
}[] = [
  { key: 'kunden', name: { de: 'Kunden & Deals', en: 'Customers & deals' }, scope: 'personal', channels: ['kunde-donautal', 'vertrieb'] },
  { key: 'gf', name: { de: 'Geschäftsführung', en: 'Leadership' }, scope: 'personal', channels: ['gf-runde'] },
  { key: 'projekte', name: { de: 'Projekte', en: 'Projects' }, scope: 'personal', channels: ['release-43', 'iso-27001', 'design-reviews'] },
  { key: 'standorte', name: { de: 'Standorte', en: 'Offices' }, scope: 'personal', channels: ['buero-muenchen'] },
  { key: 'teams', name: { de: 'Abteilungen', en: 'Departments' }, scope: 'team', channels: ['entwicklung', 'vertrieb', 'support'] },
  { key: 'team-projekte', name: { de: 'Projekte', en: 'Projects' }, scope: 'team', channels: ['release-43', 'produkt', 'design-reviews'] },
  { key: 'team-standorte', name: { de: 'Standorte', en: 'Offices' }, scope: 'team', channels: ['buero-muenchen', 'allgemein'] },
];
