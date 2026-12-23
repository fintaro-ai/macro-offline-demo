/** The mail of the Kira world's example day (see `index.ts`). */
import type { ThreadSpec } from '../email/build';
import { DAY_APPROVAL_OPEN, DAY_TABLETS } from './approval';

export const DAY_THREADS: readonly ThreadSpec[] = [
  {
    // Replaces the default world's thread with the same customer.
    key: 'steinbauer-upgrade',
    mailbox: 'lena',
    subject: {
      de: 'Drei Fragen zum Umstieg unserer acht Filialen',
      en: 'Three questions about moving our eight branches',
    },
    labels: ['kunden'],
    unread: true,
    messages: [
      {
        from: 'steinbauer.steinbauer',
        to: ['lena'],
        at: { d: 3, t: '07:12' },
        body: {
          de: `Guten Morgen,

der Workshop mit unseren Filialleitungen war sehr hilfreich, danke. Wir möchten mit allen acht Filialen umsteigen, samt Assistent für Anleitungen und Übergaben.

Wie gehen wir am besten vor?

Freundliche Grüße
Monika Steinbauer`,
          en: `Good morning,

the workshop with our branch managers was very helpful, thank you. We would like to move all eight branches, including the assistant for instructions and handovers.

What is the best way to proceed?

Kind regards
Monika Steinbauer`,
        },
      },
      {
        from: 'betreuung',
        to: ['steinbauer.steinbauer'],
        cc: ['lena'],
        at: { d: 2, t: '16:22' },
        body: {
          de: `Guten Tag Frau Steinbauer,

das freut uns. So würden wir vorgehen:

- Zuerst übernehmen wir Ihre Unterlagen.
- Nächste Woche richten wir die Filialen ein.
- Danach schulen wir die Filialleitungen, 60 Minuten online.

Freundliche Grüße
Ihr Team von KIRA`,
          en: `Hello Ms Steinbauer,

we are glad to hear that. This is how we would proceed:

- First we take over your documents.
- Next week we set up the branches.
- After that we train the branch managers, 60 minutes online.

Kind regards
Your team at KIRA`,
        },
      },
      {
        from: 'steinbauer.steinbauer',
        to: ['lena'],
        cc: ['betreuung'],
        at: { d: 0, t: '08:20' },
        body: {
          de: `Guten Morgen,

danke für das nette Gespräch. Der Ablauf passt für uns. Drei Fragen sind noch offen:

1. Zugang: Wie melden sich unsere Leute an? Es soll einfach sein.

2. Tablets: Läuft der Assistent auch auf unseren Tablets? Ein paar davon sind schon älter.

3. Start: Können wir mit drei Filialen anfangen statt mit allen acht?

Am Freitag sitzen wir mit den Filialleitungen zusammen. Geht sich eine Antwort bis dahin aus?

Liebe Grüße
Monika Steinbauer`,
          en: `Good morning,

thank you for the nice conversation. The plan works for us. Three questions are still open:

1. Access: How do our people sign in? It should be easy.

2. Tablets: Does the assistant also run on our tablets? A few of them are already a bit older.

3. Start: Can we start with three branches instead of all eight?

On Friday we are sitting down with the branch managers. Could you get back to us by then?

Best wishes
Monika Steinbauer`,
        },
      },
      {
        // The assistant's draft: what it knows is answered, the rest is open.
        from: 'lena',
        to: ['steinbauer.steinbauer'],
        at: { ago: 3 },
        draft: true,
        noQuote: true,
        noSignature: true,
        body: {
          de: `Hallo Monika,

danke für deine Nachricht. Kurz zu deinen drei Fragen:

1. Zugang: Mit ihrer Mailadresse. Eine kurze Anleitung schicken wir mit.

2. Tablets: ${DAY_TABLETS.open.de}

3. Start: ${DAY_APPROVAL_OPEN.de}

Wenn noch etwas unklar ist, ruf mich gern an.

Liebe Grüße
Lena`,
          en: `Hi Monika,

Thank you for your message. Here are the short answers to your three questions:

1. Access: With their email address. We will send short instructions along.

2. Tablets: ${DAY_TABLETS.open.en}

3. Start: ${DAY_APPROVAL_OPEN.en}

If anything is still unclear, just give me a call.

Best
Lena`,
        },
      },
    ],
  },
  {
    // The mail a tutorial's viewer answers alone (`own-try.ts`). It replaces
    // the default world's thread with the same customer.
    key: 'nordlicht-demo',
    mailbox: 'lena',
    subject: {
      de: 'Zwei Fragen zur Vorführung am Dienstag',
      en: 'Two questions about the demo on Tuesday',
    },
    labels: ['kunden'],
    messages: [
      {
        from: 'nordlicht.carstens',
        to: ['lena'],
        at: { ago: 21 * 60 },
        body: {
          de: `Guten Tag,

wir freuen uns auf die Vorführung am Dienstag um 14:00. Zwei Fragen vorab:

1. Dauer: Wie viel Zeit sollen wir einplanen?

2. Vorbereitung: Sollen wir etwas mitbringen?

Freundliche Grüße
Insa Carstens`,
          en: `Hello,

we are looking forward to the demo on Tuesday at 14:00. Two questions beforehand:

1. Length: How much time should we plan?

2. Preparation: Should we bring anything along?

Kind regards
Insa Carstens`,
        },
      },
      {
        from: 'lena',
        to: ['nordlicht.carstens'],
        at: { ago: 4 },
        draft: true,
        noQuote: true,
        noSignature: true,
        body: {
          de: `Guten Tag Frau Carstens,

danke für Ihre Nachricht. Kurz zu Ihren zwei Fragen:

1. Dauer: 30 Minuten. Danach bleibt Zeit für Fragen.

2. Vorbereitung: Nur eine Frage, die Sie oft bekommen.

Beste Grüße
Lena`,
          en: `Hello Ms Carstens,

Thank you for your message. Here are the short answers to your two questions:

1. Length: 30 minutes. After that there is time for questions.

2. Preparation: Just one question you often get.

Best regards
Lena`,
        },
      },
    ],
  },
  {
    // The one mail whose answer is still missing.
    key: 'sent-talbach-gespraech',
    mailbox: 'lena',
    subject: {
      de: 'Kurzes Gespräch zur Einführung?',
      en: 'A short call about the introduction?',
    },
    labels: ['kunden'],
    messages: [
      {
        from: 'lena',
        to: ['talbach'],
        at: { d: 6, t: '13:15' },
        body: {
          de: `Guten Tag,

können wir kurz telefonieren? Es geht um den nächsten Schritt, 15 Minuten reichen.

Passt Dienstag um 10:00 oder Donnerstag um 10:00?

Beste Grüße
Lena Hofer`,
          en: `Hello,

could we have a quick call? It is about the next step, and 15 minutes are enough.

Would Tuesday at 10 am or Thursday at 10 am work for you?

Best regards
Lena Hofer`,
        },
      },
      {
        // The assistant's follow-up, ready to be sent.
        from: 'lena',
        to: ['talbach'],
        at: { ago: 6 },
        draft: true,
        noQuote: true,
        noSignature: true,
        body: {
          de: `Guten Tag,

eine kurze Nachfrage: Geht sich ein Gespräch diese Woche aus? 15 Minuten reichen.

Beste Grüße
Lena Hofer`,
          en: `Hello,

a short follow-up: would a call this week work for you? 15 minutes are enough.

Best regards
Lena Hofer`,
        },
      },
    ],
  },
  {
    // An invoice with its PDF, between the customers' mail.
    key: 'papier-rechnung',
    mailbox: 'lena',
    subject: {
      de: 'Ihre Rechnung R-4-870 vom Papierhaus Westufer',
      en: 'Your invoice R-4-870 from Papierhaus Westufer',
    },
    labels: ['rechnungen'],
    unread: true,
    messages: [
      {
        from: 'westufer',
        to: ['lena'],
        at: { ago: 95 },
        attachments: [
          {
            file: { de: 'Rechnung R-4-870.pdf', en: 'Invoice R-4-870.pdf' },
            mime: 'application/pdf',
            size: 84_000,
          },
        ],
        body: {
          de: `Guten Tag,

im Anhang finden Sie die Rechnung zu Ihrem Einkauf für den Workshop.

- Flipchartpapier, Stifte und Karten
- Gesamt: 248,50 € inkl. USt
- Bereits mit Karte bezahlt

Vielen Dank für Ihren Einkauf!

Papierhaus Westufer`,
          en: `Hello,

please find attached the invoice for your workshop supplies.

- Flip chart paper, pens and cards
- Total: €248.50 incl. VAT
- Already paid by card

Thank you for your purchase!

Papierhaus Westufer`,
        },
      },
    ],
  },
];
