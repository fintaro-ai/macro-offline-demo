/**
 * Everything around the important mail: newsletters and notifications
 * (Noise), sent mail, drafts, scheduled sends, archived conversations, spam
 * and trash.
 */
import { emailImageUrl } from '../../assets/email/images';
import { escapeHtml } from '../../handlers/email/model';
import type { T, ThreadSpec } from './build';

type NewsletterItem = { title: string; text: string };

function newsletter(options: {
  banner: string;
  accent: string;
  intro: string;
  items: NewsletterItem[];
  cta: string;
  footer: string;
}): string {
  const items = options.items
    .map(
      (item) =>
        `<tr><td style="padding:14px 28px 0"><h3 style="margin:0 0 6px;font-size:17px;color:#1f2933">${escapeHtml(item.title)}</h3><p style="margin:0;font-size:14px;line-height:1.55;color:#3e4c59">${escapeHtml(item.text)}</p></td></tr>`
    )
    .join('');
  return `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;font-family:Helvetica,Arial,sans-serif"><tr><td align="center" style="padding:20px 0"><table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:6px;overflow:hidden"><tr><td><img src="${emailImageUrl(options.banner)}" width="600" height="86" alt="" style="display:block;width:100%;height:auto"></td></tr><tr><td style="padding:22px 28px 0;font-size:15px;line-height:1.55;color:#1f2933">${escapeHtml(options.intro)}</td></tr>${items}<tr><td style="padding:22px 28px"><a href="https://example.com/" style="display:inline-block;background:${options.accent};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:4px;font-size:14px;font-weight:bold">${escapeHtml(options.cta)}</a></td></tr><tr><td style="padding:16px 28px;background:#f9fafb;font-size:11px;line-height:1.5;color:#7b8794">${escapeHtml(options.footer)}</td></tr></table></td></tr></table>`;
}

function both(build: (locale: 'de' | 'en') => string): T {
  return { de: build('de'), en: build('en') };
}

function notice(lines: string[], accent = '#1f4e5f'): string {
  return `<div style="font-family:Helvetica,Arial,sans-serif;max-width:560px;border-top:4px solid ${accent};padding:16px 20px;color:#1f2933;font-size:14px;line-height:1.55">${lines
    .map((line) => (line.startsWith('**') ? `<p style="font-size:16px;font-weight:bold;margin:0 0 10px">${escapeHtml(line.slice(2))}</p>` : `<p style="margin:0 0 8px">${escapeHtml(line)}</p>`))
    .join('')}</div>`;
}

export const OTHER_THREADS: ThreadSpec[] = [
  // --- Noise: newsletters and notifications ------------------------------------------
  {
    key: 'news-logistik-47',
    mailbox: 'lena',
    noise: true,
    unread: true,
    subject: {
      de: 'Logistik Digital – Ausgabe 47: KI in der Tourenplanung',
      en: 'Logistik Digital – issue 47: AI in route planning',
    },
    messages: [
      {
        from: 'news.logistik',
        to: ['lena'],
        at: { d: 0, t: '06:00' },
        html: both((l) =>
          newsletter({
            banner: l === 'de' ? 'banner-logistik' : 'banner-logistik-en',
            accent: '#f5a623',
            intro:
              l === 'de'
                ? 'Guten Morgen! Diese Woche: wie Speditionen mit KI Leerkilometer sparen, was die Maut-Erhöhung 2027 bedeutet und warum Lagerroboter jetzt auch im Mittelstand ankommen.'
                : 'Good morning! This week: how hauliers save empty kilometres with AI, what the 2027 toll increase means, and why warehouse robots are now reaching mid-sized companies.',
            items:
              l === 'de'
                ? [
                    { title: 'KI-Tourenplanung: 14 % weniger Leerkilometer', text: 'Eine Studie mit 60 Speditionen aus Bayern und Oberösterreich zeigt, wie dynamische Planung Kosten senkt – und wo Disponenten unverzichtbar bleiben.' },
                    { title: 'Maut 2027: Was auf Flotten zukommt', text: 'Die neuen CO₂-Klassen verteuern ältere Fahrzeuge deutlich. Wir rechnen drei typische Flotten durch.' },
                    { title: 'Termin: Logistik-Forum Linz am 4. Februar', text: 'Praxisberichte zu Telematik, Nachhaltigkeit und Fachkräftemangel.' },
                  ]
                : [
                    { title: 'AI route planning: 14% fewer empty kilometres', text: 'A study of 60 hauliers from Bavaria and Upper Austria shows how dynamic planning cuts costs – and where dispatchers remain indispensable.' },
                    { title: 'Tolls 2027: what fleets can expect', text: 'The new CO₂ classes make older vehicles significantly more expensive. We run the numbers for three typical fleets.' },
                    { title: 'Event: Logistics Forum Linz on 4 February', text: 'Case studies on telematics, sustainability and the skills shortage.' },
                  ],
            cta: l === 'de' ? 'Ganze Ausgabe lesen' : 'Read the full issue',
            footer:
              l === 'de'
                ? 'Sie erhalten diesen Newsletter, weil Sie sich auf logistik-digital.example angemeldet haben. Abmelden · Impressum'
                : 'You receive this newsletter because you signed up at logistik-digital.example. Unsubscribe · Imprint',
          })
        ),
      },
    ],
  },
  {
    key: 'news-saas-q4',
    mailbox: 'lena',
    noise: true,
    unread: true,
    subject: {
      de: 'SaaS-Monitor DACH: Die Zahlen des Quartals',
      en: 'SaaS-Monitor DACH: the numbers of the quarter',
    },
    messages: [
      {
        from: 'news.saas',
        to: ['lena'],
        at: { d: 1, t: '07:30' },
        html: both((l) =>
          newsletter({
            banner: l === 'de' ? 'banner-saas' : 'banner-saas-en',
            accent: '#ff6f61',
            intro:
              l === 'de'
                ? 'Das dritte Quartal in Zahlen: Finanzierungsrunden, Preiserhöhungen und warum vertikale Software im Mittelstand weiter wächst.'
                : 'The third quarter in numbers: funding rounds, price increases and why vertical software keeps growing in the Mittelstand.',
            items:
              l === 'de'
                ? [
                    { title: '1,9 Mrd. € Wagniskapital in DACH', text: 'Software für Industrie und Handwerk liegt erstmals vor Fintech.' },
                    { title: 'Preiserhöhungen: Was Kunden akzeptieren', text: 'Im Schnitt 7 % – wer Mehrwert erklärt, verliert kaum Kunden.' },
                    { title: 'Interview: Datensouveränität als Verkaufsargument', text: 'Warum Hosting in der EU in Ausschreibungen den Ausschlag gibt.' },
                  ]
                : [
                    { title: '€1.9bn of venture capital in DACH', text: 'Software for industry and trades overtakes fintech for the first time.' },
                    { title: 'Price increases: what customers accept', text: 'On average 7% – those who explain the value hardly lose customers.' },
                    { title: 'Interview: data sovereignty as a selling point', text: 'Why EU hosting tips the balance in public tenders.' },
                  ],
            cta: l === 'de' ? 'Zum Quartalsbericht' : 'Read the quarterly report',
            footer: l === 'de' ? 'SaaS-Monitor DACH · Abmelden' : 'SaaS-Monitor DACH · Unsubscribe',
          })
        ),
      },
    ],
  },
  {
    key: 'news-security-nis2',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'NIS2: Was Geschäftsführer jetzt wissen müssen',
      en: 'NIS2: what managing directors need to know now',
    },
    messages: [
      {
        from: 'news.security',
        to: ['lena'],
        at: { d: 2, t: '08:00' },
        html: both((l) =>
          newsletter({
            banner: 'banner-security',
            accent: '#27ae60',
            intro:
              l === 'de'
                ? 'Mit der Umsetzung von NIS2 haften Geschäftsführungen persönlich für das Risikomanagement. Unser Überblick für Software-Anbieter.'
                : 'With NIS2, management is personally liable for risk management. Our overview for software vendors.',
            items:
              l === 'de'
                ? [
                    { title: 'Wer ist betroffen?', text: 'Auch Zulieferer kritischer Einrichtungen – etwa Software für Stadtwerke – fallen indirekt unter die Pflichten.' },
                    { title: 'Meldepflichten in 24 Stunden', text: 'Frühwarnung innerhalb von 24 Stunden, Folgemeldung nach 72 Stunden. Unsere Checkliste hilft.' },
                    { title: 'ISO 27001 als Abkürzung', text: 'Ein bestehendes ISMS deckt einen Großteil der Anforderungen ab.' },
                  ]
                : [
                    { title: 'Who is affected?', text: 'Suppliers of critical entities – such as software for utilities – are also indirectly in scope.' },
                    { title: 'Reporting within 24 hours', text: 'Early warning within 24 hours, follow-up after 72 hours. Our checklist helps.' },
                    { title: 'ISO 27001 as a shortcut', text: 'An existing ISMS covers most of the requirements.' },
                  ],
            cta: l === 'de' ? 'Checkliste herunterladen' : 'Download the checklist',
            footer: l === 'de' ? 'IT-Sicherheit kompakt · Abmelden' : 'IT-Sicherheit kompakt · Unsubscribe',
          })
        ),
      },
    ],
  },
  {
    key: 'rzsued-rechnung',
    mailbox: 'lena',
    noise: true,
    labels: ['rechnungen'],
    subject: {
      de: 'Ihre Rechnung 2026-11-4471 – Rechenzentrum Süd',
      en: 'Your invoice 2026-11-4471 – Rechenzentrum Süd',
    },
    messages: [
      {
        from: 'rzsued.billing',
        to: ['lena'],
        at: { d: 3, t: '05:12' },
        noSignature: true,
        attachments: [{ pdf: 'rechnung-rzsued' }],
        body: {
          de: `Sehr geehrte Kundin, sehr geehrter Kunde,

anbei erhalten Sie Ihre Rechnung für November 2026 über 6.126,00 € (netto, Reverse Charge). Der Betrag wird am 15.12. per SEPA-Lastschrift eingezogen.

Ihre Buchhaltung der Rechenzentrum Süd GmbH`,
          en: `Dear customer,

please find attached your invoice for November 2026 for €6,126.00 (net, reverse charge). The amount will be collected by SEPA direct debit on 15 December.

Accounts team, Rechenzentrum Süd GmbH`,
        },
      },
    ],
  },
  {
    key: 'monitoring-kw48',
    mailbox: 'lena',
    noise: true,
    unread: true,
    subject: {
      de: 'Wochenbericht KW 48: Verfügbarkeit 99,98 %',
      en: 'Weekly report week 48: availability 99.98%',
    },
    messages: [
      {
        from: 'monitoring',
        to: ['lena'],
        at: { d: 0, t: '07:00' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Alpenblick Cloud – Wochenbericht', 'Verfügbarkeit: 99,98 % (Ziel 99,9 %)', 'Mittlere Antwortzeit API: 182 ms', 'Vorfälle: 1 (Kartenansicht verzögert, 12 Minuten)', 'Aktive Mandanten: 214 · Neue Mandanten: 6']
              : ['**Alpenblick Cloud – weekly report', 'Availability: 99.98% (target 99.9%)', 'Mean API response time: 182 ms', 'Incidents: 1 (map view delayed, 12 minutes)', 'Active tenants: 214 · New tenants: 6']
          )
        ),
      },
    ],
  },
  {
    key: 'buero-versand',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Ihre Bestellung 88214 wurde versendet',
      en: 'Your order 88214 has shipped',
    },
    messages: [
      {
        from: 'buero',
        to: ['lena'],
        at: { d: 2, t: '14:44' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Ihre Bestellung ist unterwegs', 'Bestellung 88214: 10 × Druckerpapier A4, 4 × Whiteboard-Marker, 2 × Moderationskoffer', 'Voraussichtliche Zustellung: morgen zwischen 9 und 12 Uhr', 'Lieferadresse: Alpenblick Software GmbH, Mariahilfer Straße 47, 1060 Wien']
              : ['**Your order is on its way', 'Order 88214: 10 × A4 printer paper, 4 × whiteboard markers, 2 × facilitation kits', 'Expected delivery: tomorrow between 9 and 12', 'Delivery address: Alpenblick Software GmbH, Mariahilfer Straße 47, 1060 Vienna'],
            '#2f855a'
          )
        ),
      },
    ],
  },
  {
    key: 'bahn-ticket',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Buchungsbestätigung: Wien Hbf → Stuttgart Hbf',
      en: 'Booking confirmation: Vienna Hbf → Stuttgart Hbf',
    },
    messages: [
      {
        from: 'bahn',
        to: ['lena'],
        at: { d: 1, t: '20:10' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Ihre Reise ist gebucht', 'Hinfahrt: Wien Hbf 06:30 → Stuttgart Hbf 13:02 (umsteigen in München)', 'Rückfahrt: Stuttgart Hbf 16:58 → Wien Hbf 23:30', 'Sitzplatz: Wagen 7, Platz 64 (Fenster)', 'Buchungsnummer: AB7K-2Q9M']
              : ['**Your trip is booked', 'Outbound: Vienna Hbf 06:30 → Stuttgart Hbf 13:02 (change in Munich)', 'Return: Stuttgart Hbf 16:58 → Vienna Hbf 23:30', 'Seat: coach 7, seat 64 (window)', 'Booking number: AB7K-2Q9M'],
            '#c53030'
          )
        ),
      },
    ],
  },
  {
    key: 'hotel-reservierung',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Reservierungsbestätigung Hotel Isarblick München',
      en: 'Reservation confirmation Hotel Isarblick Munich',
    },
    messages: [
      {
        from: 'hotel',
        to: ['lena'],
        at: { d: 4, t: '20:31' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Vielen Dank für Ihre Reservierung', 'Gast: Lena Hofer · 1 Einzelzimmer Business', 'Anreise: 8. Dezember · Abreise: 9. Dezember', 'Preis: 142,00 € inkl. Frühstück', 'Kostenlose Stornierung bis 7. Dezember, 18:00 Uhr']
              : ['**Thank you for your reservation', 'Guest: Lena Hofer · 1 single room, business', 'Arrival: 8 December · Departure: 9 December', 'Rate: €142.00 including breakfast', 'Free cancellation until 7 December, 18:00'],
            '#2b6cb0'
          )
        ),
      },
    ],
  },
  {
    key: 'bank-kontoauszug',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Ihr Kontoauszug November ist verfügbar',
      en: 'Your November statement is available',
    },
    messages: [
      {
        from: 'bank',
        to: ['lena'],
        at: { d: 1, t: '04:00' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Neuer Kontoauszug', 'Für Ihr Geschäftskonto AT61 5500 … 4567 steht der Kontoauszug November im Online-Banking bereit.', 'Aus Sicherheitsgründen versenden wir keine Kontodaten per E-Mail.']
              : ['**New statement', 'The November statement for your business account AT61 5500 … 4567 is available in online banking.', 'For security reasons we never send account data by email.'],
            '#2c5282'
          )
        ),
      },
    ],
  },
  {
    key: 'domain-verlaengerung',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Verlängerung Ihrer Domain alpenblick.example',
      en: 'Renewal of your domain alpenblick.example',
    },
    messages: [
      {
        from: 'alpenhost',
        to: ['lena'],
        at: { d: 5, t: '09:00' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Ihre Domain wird automatisch verlängert', 'Domain: alpenblick.example · Laufzeit bis 14.01.2028', 'Betrag: 18,90 € (wird von Ihrer hinterlegten Karte abgebucht)']
              : ['**Your domain renews automatically', 'Domain: alpenblick.example · valid until 14 Jan 2028', 'Amount: €18.90 (charged to your card on file)'],
            '#6b46c1'
          )
        ),
      },
    ],
  },
  {
    key: 'druck-korrektur',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Korrekturabzug Visitenkarten Clara Neumann',
      en: 'Proof: business cards for Clara Neumann',
    },
    messages: [
      {
        from: 'druck',
        to: ['lena'],
        cc: ['miriam'],
        at: { d: 3, t: '12:00' },
        noSignature: true,
        body: {
          de: `Sehr geehrte Frau Hofer,

der Korrekturabzug für die Visitenkarten von Frau Clara Neumann (Vertrieb) liegt zur Freigabe bereit. Bitte prüfen Sie Titel, Telefonnummer und Schreibweise. Nach Freigabe liefern wir innerhalb von drei Werktagen.

Ihre Druckerei Wienerwald`,
          en: `Dear Ms Hofer,

the proof of the business cards for Ms Clara Neumann (Sales) is ready for approval. Please check the title, phone number and spelling. After approval we deliver within three working days.

Druckerei Wienerwald`,
        },
      },
    ],
  },
  {
    key: 'paket-zustellung',
    mailbox: 'lena',
    noise: true,
    unread: true,
    subject: {
      de: 'Ihr Paket wird heute zugestellt',
      en: 'Your parcel arrives today',
    },
    messages: [
      {
        from: 'paket',
        to: ['lena'],
        at: { d: 0, t: '08:30' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Zustellung heute zwischen 10:15 und 12:15 Uhr', 'Absender: Bürobedarf Alpen · Sendungsnummer 4471 9902 1183', 'Nicht da? Ablageort oder Nachbarn festlegen.']
              : ['**Delivery today between 10:15 and 12:15', 'Sender: Bürobedarf Alpen · tracking number 4471 9902 1183', 'Not at home? Choose a safe place or a neighbour.'],
            '#dd6b20'
          )
        ),
      },
    ],
  },
  {
    key: 'webinar-fsm',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Einladung: Field Service Management Trends 2027',
      en: 'Invitation: field service management trends 2027',
    },
    messages: [
      {
        from: 'webinar',
        to: ['lena'],
        at: { d: 2, t: '10:00' },
        noSignature: true,
        body: {
          de: `Sehr geehrte Frau Hofer,

in unserem Webinar am 12. Jänner diskutieren Fachleute aus Industrie und Versorgung die wichtigsten Trends: KI-gestützte Disposition, Fernwartung und digitale Prüfprotokolle.

Sichern Sie sich jetzt Ihren kostenlosen Platz.

Ihr Field Service Forum`,
          en: `Dear Ms Hofer,

in our webinar on 12 January, experts from industry and utilities discuss the key trends: AI-assisted dispatch, remote maintenance and digital inspection logs.

Reserve your free seat now.

Field Service Forum`,
        },
      },
    ],
  },
  {
    key: 'netzwerk-digest',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Ihre Woche im Branchentreff: 12 neue Kontakte',
      en: 'Your week at Branchentreff: 12 new contacts',
    },
    messages: [
      {
        from: 'netzwerk',
        to: ['lena'],
        at: { d: 1, t: '18:00' },
        html: both((l) =>
          notice(
            l === 'de'
              ? ['**Ihre Woche im Überblick', '12 neue Kontaktanfragen, 3 Profilbesuche aus der Energiewirtschaft', 'Beliebtester Beitrag: „Warum Stadtwerke jetzt digitalisieren“']
              : ['**Your week at a glance', '12 new connection requests, 3 profile views from the energy sector', 'Most popular post: "Why municipal utilities are digitising now"'],
            '#0f766e'
          )
        ),
      },
    ],
  },
  {
    key: 'spesen-genehmigt',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Reisekostenabrechnung RK-2026-311 genehmigt',
      en: 'Expense report RK-2026-311 approved',
    },
    messages: [
      {
        from: 'spesen',
        to: ['lena'],
        cc: ['sophie'],
        at: { d: 3, t: '16:45' },
        noSignature: true,
        attachments: [{ pdf: 'reisekosten-muenchen' }],
        body: {
          de: 'Die Reisekostenabrechnung RK-2026-311 von Sophie Wagner (München, 358,20 €) wurde genehmigt und an die Buchhaltung übergeben.',
          en: 'Expense report RK-2026-311 from Sophie Wagner (Munich, €358.20) has been approved and passed to accounting.',
        },
      },
    ],
  },
  {
    key: 'karriere-bewerbung',
    mailbox: 'lena',
    noise: true,
    labels: ['recruiting'],
    subject: {
      de: 'Neue Bewerbung: Senior Frontend Developer',
      en: 'New application: Senior Frontend Developer',
    },
    messages: [
      {
        from: 'karriere',
        to: ['lena'],
        cc: ['miriam'],
        at: { d: 4, t: '11:12' },
        noSignature: true,
        body: {
          de: 'Für die Stelle „Senior Frontend Developer (Wien/remote)“ ist eine neue Bewerbung eingegangen: Nina Hammerl, Linz. Bewertung durch Miriam Kovač: sehr passend, Zweitgespräch empfohlen.',
          en: 'A new application has arrived for "Senior Frontend Developer (Vienna/remote)": Nina Hammerl, Linz. Rating by Miriam Kovač: strong fit, second interview recommended.',
        },
      },
    ],
  },
  {
    key: 'news-moser-steuer',
    mailbox: 'lena',
    noise: true,
    subject: {
      de: 'Steuer-Update Dezember: Fristen zum Jahresende',
      en: 'Tax update December: year-end deadlines',
    },
    messages: [
      {
        from: 'news.moser',
        to: ['lena'],
        at: { d: 6, t: '09:00' },
        noSignature: true,
        body: {
          de: `Sehr geehrte Mandantinnen und Mandanten,

zum Jahresende die wichtigsten Termine: Investitionsfreibetrag nutzen, Forschungsprämie beantragen, Belege bis 15.01. übermitteln. Details finden Sie in unserem Steuer-Update.

Ihr Team der Moser Steuerberatung`,
          en: `Dear clients,

the key dates at year end: use the investment allowance, apply for the research premium, submit receipts by 15 January. You'll find the details in our tax update.

Your Moser Steuerberatung team`,
        },
      },
    ],
  },
  {
    key: 'messe-ausweis',
    mailbox: 'lena',
    noise: true,
    labels: ['messe'],
    subject: {
      de: 'Ihr Ausstellerausweis für Digital Business Wien',
      en: 'Your exhibitor badge for Digital Business Wien',
    },
    messages: [
      {
        from: 'messe',
        to: ['lena'],
        at: { d: 5, t: '13:00' },
        html: both((l) =>
          newsletter({
            banner: l === 'de' ? 'banner-messe' : 'banner-messe-en',
            accent: '#7a1f3d',
            intro:
              l === 'de'
                ? 'Sehr geehrte Frau Hofer, Ihre Ausstellerausweise für Stand 214 in Halle B sind bereit. Bitte drucken Sie den QR-Code aus oder zeigen Sie ihn am Eingang auf dem Handy.'
                : 'Dear Ms Hofer, your exhibitor badges for booth 214 in hall B are ready. Please print the QR code or show it on your phone at the entrance.',
            items:
              l === 'de'
                ? [{ title: 'Aufbau', text: 'Zwei Tage vor Messebeginn ab 07:00 Uhr, Anlieferung über Tor 5.' }, { title: 'Ausstellerabend', text: 'Am ersten Messetag ab 19:00 Uhr im Foyer D.' }]
                : [{ title: 'Set-up', text: 'Two days before opening from 07:00, deliveries via gate 5.' }, { title: 'Exhibitor evening', text: 'On the first day from 19:00 in foyer D.' }],
            cta: l === 'de' ? 'Ausweise anzeigen' : 'Show badges',
            footer: 'Digital Business Wien · Messezentrum · 1020 Wien',
          })
        ),
      },
    ],
  },

  // --- Sent ----------------------------------------------------------------------------
  {
    key: 'sent-zirbenholz',
    mailbox: 'lena',
    subject: {
      de: 'Danke für Ihre Rückmeldung – gerne wieder 2027',
      en: 'Thank you for your feedback – let us talk again in 2027',
    },
    messages: [
      {
        from: 'lena',
        to: ['zirbenholz.zangerl'],
        at: { d: 7, t: '15:20' },
        opens: 1,
        body: {
          de: `Sehr geehrter Herr Zangerl,

vielen Dank für Ihre offene Rückmeldung. Wir verstehen gut, dass das Budget für die Digitalisierung der Werkstatt erst 2027 zur Verfügung steht.

Ich melde mich im Frühjahr wieder bei Ihnen – bis dahin wünsche ich Ihnen und Ihrem Team eine erfolgreiche Wintersaison.

Mit freundlichen Grüßen
Lena Hofer`,
          en: `Dear Mr Zangerl,

thank you for your candid feedback. We fully understand that the budget for digitising the workshop will only be available in 2027.

I'll get back to you in spring – until then I wish you and your team a successful winter season.

Kind regards
Lena Hofer`,
        },
      },
    ],
  },
  {
    key: 'sent-feldkirch-fink',
    mailbox: 'lena',
    labels: ['kunden-feldkirch'],
    subject: {
      de: 'Kurzer Austausch zur Einsatzplanung in den Netzen?',
      en: 'A short chat about scheduling in your grid operations?',
    },
    messages: [
      {
        from: 'lena',
        to: ['feldkirch.fink'],
        at: { d: 2, t: '13:15' },
        opens: 3,
        body: {
          de: `Sehr geehrter Herr Fink,

unabhängig vom laufenden Vergabeverfahren würde ich mich freuen, Ihnen bei Gelegenheit einen Einblick zu geben, wie andere Versorger ihre Störungseinsätze mit Alpenblick koordinieren – selbstverständlich im Rahmen der Vergaberegeln.

Mit freundlichen Grüßen
Lena Hofer`,
          en: `Dear Mr Fink,

independently of the ongoing tender, I would be glad to show you at some point how other utilities coordinate their fault call-outs with Alpenblick – within the tender rules, of course.

Kind regards
Lena Hofer`,
        },
      },
    ],
  },

  // --- Drafts ----------------------------------------------------------------------------
  {
    key: 'draft-kundenbeirat',
    mailbox: 'lena',
    subject: {
      de: 'Einladung zum Alpenblick-Kundenbeirat 2027',
      en: 'Invitation to the Alpenblick customer advisory board 2027',
    },
    messages: [
      {
        from: 'lena',
        to: ['kaltenbach.kaltenbach', 'steinbauer.steinbauer', 'feldkirch.fink'],
        at: { ago: 55 },
        draft: true,
        body: {
          de: `Sehr geehrte Damen und Herren,

wir möchten 2027 einen Kundenbeirat ins Leben rufen: Zweimal im Jahr treffen sich sechs Kundinnen und Kunden mit unserem Produktteam, um die Roadmap mitzugestalten.

Das erste Treffen planen wir für März in Wien. Hätten Sie Interesse, dabei zu sein?`,
          en: `Dear all,

in 2027 we would like to set up a customer advisory board: twice a year, six customers meet our product team to help shape the roadmap.

We are planning the first meeting for March in Vienna. Would you be interested in joining?`,
        },
      },
    ],
  },
  {
    key: 'draft-preisstrategie',
    mailbox: 'lena',
    subject: {
      de: 'Gedanken zur Preisstrategie 2027',
      en: 'Thoughts on our 2027 pricing strategy',
    },
    messages: [
      {
        from: 'lena',
        to: ['max'],
        cc: ['sophie'],
        at: { ago: 180 },
        draft: true,
        attachments: [{ pdf: 'preisliste-2027' }],
        body: {
          de: `Hallo Max,

anbei die Preisliste 2027 als Diskussionsgrundlage. Ich überlege, für Stadtwerke ein eigenes Paket „Versorger“ mit SAP-Schnittstelle anzubieten. Lass uns das im Jour fixe besprechen.`,
          en: `Hi Max,

attached is the 2027 price list as a starting point. I'm considering a dedicated "Utilities" package with the SAP interface for municipal utilities. Let's discuss it at the weekly meeting.`,
        },
      },
    ],
  },

  // --- Scheduled -------------------------------------------------------------------------
  {
    key: 'scheduled-donautal-zusammenfassung',
    mailbox: 'lena',
    labels: ['kunden-donautal'],
    subject: {
      de: 'Zusammenfassung: Lizenzmodell und nächste Schritte',
      en: 'Summary: licensing model and next steps',
    },
    messages: [
      {
        from: 'lena',
        to: ['donautal.ebner'],
        cc: ['donautal.reiter', 'sophie'],
        at: { ago: 30 },
        draft: true,
        scheduled: { inDays: 1, t: '08:00' },
        body: {
          de: `Sehr geehrter Herr Ebner,

wie angekündigt fasse ich die nächsten Schritte zusammen:

- Angepasstes Angebot mit quartalsweiser Abrechnung bis Freitag
- Entwurf Rahmenvertrag (3 Jahre) über unsere Kanzlei bis 8.12.
- Technischer Termin zur Telematik-Schnittstelle mit Herrn Lindner

Mit freundlichen Grüßen
Lena Hofer`,
          en: `Dear Mr Ebner,

as promised, here is a summary of the next steps:

- Updated proposal with quarterly billing by Friday
- Draft framework agreement (3 years) via our law firm by 8 December
- Technical session on the telematics interface with Mr Lindner

Kind regards
Lena Hofer`,
        },
      },
    ],
  },
  {
    key: 'scheduled-monatsupdate',
    mailbox: 'lena',
    labels: ['intern'],
    subject: {
      de: 'Monatsupdate Dezember an das Team',
      en: 'December monthly update for the team',
    },
    messages: [
      {
        from: 'lena',
        to: ['max', 'sophie', 'jonas', 'anna', 'lukas', 'katharina', 'david', 'elif', 'tobias', 'miriam', 'felix'],
        at: { ago: 240 },
        draft: true,
        scheduled: { inDays: 2, t: '07:30' },
        body: {
          de: `Liebes Team,

ein kurzer Rückblick auf den November: 6 neue Kunden, Umsatz +4 % über Plan, Support-Zufriedenheit 4,6. Im Dezember stehen Release 4.3, die Ausschreibung Feldkirch und die Weihnachtsfeier an.

Danke für euren Einsatz!
Lena`,
          en: `Dear team,

a short look back at November: 6 new customers, revenue 4% above plan, support satisfaction 4.6. December brings release 4.3, the Feldkirch tender and our holiday party.

Thank you for all your work!
Lena`,
        },
      },
    ],
  },

  // --- Archived (Done) ---------------------------------------------------------------------
  {
    key: 'archiv-kaltenbach-vertrag',
    mailbox: 'lena',
    done: true,
    labels: ['kunden-kaltenbach', 'vertraege'],
    subject: {
      de: 'Vertrag unterzeichnet – willkommen bei Alpenblick!',
      en: 'Contract signed – welcome to Alpenblick!',
    },
    messages: [
      {
        from: 'kaltenbach.kaltenbach',
        to: ['lena'],
        at: { d: 40, t: '11:00' },
        body: {
          de: 'Sehr geehrte Frau Hofer,\n\nanbei der unterzeichnete Vertrag für 45 Business-Lizenzen. Wir freuen uns auf die Zusammenarbeit!\n\nGeorg Kaltenbach',
          en: 'Dear Ms Hofer,\n\nplease find the signed contract for 45 Business licences attached. We look forward to working together!\n\nGeorg Kaltenbach',
        },
      },
      {
        from: 'lena',
        to: ['kaltenbach.kaltenbach'],
        cc: ['jonas'],
        at: { d: 40, t: '13:30' },
        body: {
          de: 'Sehr geehrter Herr Kaltenbach,\n\nherzlich willkommen bei Alpenblick! Jonas Berger begleitet Sie durch die Einführung und meldet sich morgen mit einem Terminvorschlag.\n\nMit freundlichen Grüßen\nLena Hofer',
          en: 'Dear Mr Kaltenbach,\n\na warm welcome to Alpenblick! Jonas Berger will guide you through the rollout and will be in touch tomorrow with a proposed date.\n\nKind regards\nLena Hofer',
        },
      },
    ],
  },
  {
    key: 'archiv-zirbenholz-absage',
    mailbox: 'lena',
    done: true,
    subject: {
      de: 'Absage: Budget erst 2027',
      en: 'Decision: budget only in 2027',
    },
    messages: [
      {
        from: 'zirbenholz.zangerl',
        to: ['lena'],
        at: { d: 8, t: '10:10' },
        body: {
          de: 'Sehr geehrte Frau Hofer,\n\nleider müssen wir das Projekt verschieben – das Budget für die Werkstatt-Digitalisierung wurde ins Jahr 2027 verlegt. Ihr Angebot hat uns aber überzeugt.\n\nFlorian Zangerl',
          en: 'Dear Ms Hofer,\n\nunfortunately we have to postpone the project – the budget for digitising the workshop has moved to 2027. Your proposal did convince us, though.\n\nFlorian Zangerl',
        },
      },
    ],
  },
  {
    key: 'archiv-donautal-erstgespraech',
    mailbox: 'lena',
    done: true,
    labels: ['kunden-donautal'],
    subject: {
      de: 'Erstgespräch Flottenmodul – Zusammenfassung',
      en: 'First meeting on the fleet module – summary',
    },
    messages: [
      {
        from: 'sophie',
        to: ['lena'],
        at: { d: 30, t: '17:00' },
        body: {
          de: 'Hallo Lena,\n\nkurze Zusammenfassung vom Erstgespräch in Regensburg: 120 Fahrzeuge, drei Standorte, Entscheidung im Dezember, Budget vorhanden. Herr Ebner ist der Treiber, der Einkauf (Frau Reiter) achtet stark auf Zahlungsbedingungen.\n\nSophie',
          en: 'Hi Lena,\n\na short summary of the first meeting in Regensburg: 120 vehicles, three sites, decision in December, budget available. Mr Ebner is the driver; procurement (Ms Reiter) is focused on payment terms.\n\nSophie',
        },
      },
    ],
  },
  {
    key: 'archiv-hofmann-messe',
    mailbox: 'lena',
    done: true,
    labels: ['kunden-hofmann'],
    subject: {
      de: 'Unterlagen nach unserem Gespräch auf der Messe Stuttgart',
      en: 'Documents after our talk at the Stuttgart trade fair',
    },
    messages: [
      {
        from: 'hofmann.hofmann',
        to: ['lena'],
        at: { d: 25, t: '09:20' },
        body: {
          de: 'Sehr geehrte Frau Hofer,\n\nvielen Dank für das Gespräch am Stand. Wie besprochen würden wir uns über Unterlagen zum Wartungsportal freuen.\n\nRalf Hofmann',
          en: 'Dear Ms Hofer,\n\nthank you for the conversation at your booth. As discussed, we would appreciate documentation on the maintenance portal.\n\nRalf Hofmann',
        },
      },
      {
        from: 'lena',
        to: ['hofmann.hofmann'],
        at: { d: 25, t: '14:05' },
        attachments: [{ pdf: 'preisliste-2027' }],
        body: {
          de: 'Sehr geehrter Herr Hofmann,\n\nanbei unsere Preisliste und eine Übersicht zum Wartungsportal. Ich melde mich nächste Woche wegen eines Workshops bei Ihnen.\n\nMit freundlichen Grüßen\nLena Hofer',
          en: 'Dear Mr Hofmann,\n\nplease find attached our price list and an overview of the maintenance portal. I will contact you next week about a workshop.\n\nKind regards\nLena Hofer',
        },
      },
    ],
  },
  {
    key: 'archiv-steinbauer-zahlung',
    mailbox: 'lena',
    done: true,
    labels: ['rechnungen'],
    subject: {
      de: 'Rechnung 2026-0981 bezahlt – vielen Dank',
      en: 'Invoice 2026-0981 paid – thank you',
    },
    messages: [
      {
        from: 'anna',
        to: ['lena'],
        at: { d: 18, t: '10:40' },
        body: {
          de: 'Zur Info: Die Bäckerei Steinbauer hat die Rechnung 2026-0981 heute beglichen. Damit sind alle Starter-Kunden für Q4 bezahlt.\n\nAnna',
          en: 'FYI: Bäckerei Steinbauer paid invoice 2026-0981 today. All Starter customers are now paid up for Q4.\n\nAnna',
        },
      },
    ],
  },
  {
    key: 'archiv-ticket-export',
    mailbox: 'lena',
    done: true,
    subject: {
      de: 'Ticket #4471 gelöst: Export der Wartungsprotokolle',
      en: 'Ticket #4471 resolved: maintenance log export',
    },
    messages: [
      {
        from: 'tobias',
        to: ['lena'],
        at: { d: 15, t: '15:30' },
        body: {
          de: 'Hallo Lena,\n\ndas Problem beim PDF-Export der Wartungsprotokolle (Stadtwerke-Pilot) ist behoben. Ursache war ein Zeichensatzfehler bei Umlauten. Der Kunde hat die Lösung bestätigt.\n\nTobias',
          en: 'Hi Lena,\n\nthe problem with the PDF export of maintenance logs (utility pilot) is fixed. The cause was a character-set bug with umlauts. The customer has confirmed the fix.\n\nTobias',
        },
      },
    ],
  },
  {
    key: 'archiv-rzsued-vertrag',
    mailbox: 'lena',
    done: true,
    labels: ['partner', 'vertraege'],
    subject: {
      de: 'Vertragsverlängerung Managed Hosting 2027',
      en: 'Managed hosting contract renewal 2027',
    },
    messages: [
      {
        from: 'rzsued.wolf',
        to: ['lena'],
        cc: ['max'],
        at: { d: 28, t: '11:15' },
        body: {
          de: 'Sehr geehrte Frau Hofer,\n\nanbei das Angebot zur Verlängerung Ihres Managed-Hosting-Vertrags für 2027. Die Konditionen bleiben unverändert, zusätzlich erhalten Sie georedundante Backups ohne Aufpreis.\n\nAndreas Wolf',
          en: 'Dear Ms Hofer,\n\nattached is our offer to renew your managed hosting contract for 2027. The terms stay the same, and you also get geo-redundant backups at no extra cost.\n\nAndreas Wolf',
        },
      },
      {
        from: 'lena',
        to: ['rzsued.wolf'],
        cc: ['max'],
        at: { d: 27, t: '09:00' },
        body: {
          de: 'Sehr geehrter Herr Wolf,\n\nvielen Dank – wir nehmen das Angebot gerne an. Die unterschriebene Fassung kommt heute per Post.\n\nMit freundlichen Grüßen\nLena Hofer',
          en: 'Dear Mr Wolf,\n\nthank you – we are happy to accept. The signed copy goes out by post today.\n\nKind regards\nLena Hofer',
        },
      },
    ],
  },
  {
    key: 'archiv-nda-hofmann',
    mailbox: 'lena',
    done: true,
    labels: ['vertraege'],
    subject: {
      de: 'NDA Hofmann Maschinenbau – unterschriebene Fassung',
      en: 'NDA Hofmann Maschinenbau – signed copy',
    },
    messages: [
      {
        from: 'pichler.pichler',
        to: ['lena'],
        at: { d: 22, t: '16:10' },
        body: {
          de: 'Sehr geehrte Frau Hofer,\n\nanbei die von beiden Seiten unterschriebene Vertraulichkeitsvereinbarung mit der Hofmann Maschinenbau GmbH für Ihre Unterlagen.\n\nMit freundlichen Grüßen\nMag. Bernhard Pichler',
          en: 'Dear Ms Hofer,\n\nattached for your records is the confidentiality agreement with Hofmann Maschinenbau GmbH, signed by both parties.\n\nKind regards\nBernhard Pichler',
        },
      },
    ],
  },
  {
    key: 'archiv-teamevent',
    mailbox: 'lena',
    done: true,
    labels: ['intern'],
    subject: {
      de: 'Teamevent im Oktober – Danke an alle!',
      en: 'October team event – thank you all!',
    },
    messages: [
      {
        from: 'katharina',
        to: ['lena'],
        at: { d: 35, t: '09:15' },
        body: {
          de: 'Hallo Lena,\n\ndie Fotos vom Teamevent am Traunsee sind im Drive unter „Team / Events 2026“. Danke fürs Organisieren der Schifffahrt – das kam super an!\n\nKatharina',
          en: 'Hi Lena,\n\nthe photos from the team event at Lake Traun are in Drive under "Team / Events 2026". Thanks for organising the boat trip – everyone loved it!\n\nKatharina',
        },
      },
    ],
  },

  // --- Spam --------------------------------------------------------------------------------
  {
    key: 'spam-gewinn',
    mailbox: 'lena',
    junk: true,
    noise: true,
    subject: {
      de: 'Herzlichen Glückwunsch! Ihr Gutschein über 500 € wartet',
      en: 'Congratulations! Your €500 voucher is waiting',
    },
    messages: [
      {
        from: 'spam.gewinn',
        to: ['lena'],
        at: { d: 1, t: '03:12' },
        noSignature: true,
        body: {
          de: 'Sie wurden als Gewinnerin unserer Jahresaktion ausgewählt! Bestätigen Sie jetzt Ihre Daten, um den Gutschein zu erhalten. Das Angebot verfällt in 24 Stunden.',
          en: 'You have been selected as a winner of our annual draw! Confirm your details now to receive the voucher. The offer expires in 24 hours.',
        },
      },
    ],
  },
  {
    key: 'spam-postfach',
    mailbox: 'lena',
    junk: true,
    noise: true,
    subject: {
      de: 'Dringend: Ihr Postfach ist zu 98 % voll',
      en: 'Urgent: your mailbox is 98% full',
    },
    messages: [
      {
        from: 'spam.postfach',
        to: ['lena'],
        at: { d: 2, t: '02:40' },
        noSignature: true,
        body: {
          de: 'Ihr Postfach hat das Speicherlimit fast erreicht. Melden Sie sich innerhalb von 12 Stunden an, um eingehende Nachrichten nicht zu verlieren.',
          en: 'Your mailbox has almost reached its storage limit. Sign in within 12 hours so you do not lose incoming messages.',
        },
      },
    ],
  },
  {
    key: 'spam-krypto',
    mailbox: 'lena',
    junk: true,
    noise: true,
    subject: {
      de: 'Exklusive Anlagechance: 12 % Rendite garantiert',
      en: 'Exclusive investment opportunity: 12% return guaranteed',
    },
    messages: [
      {
        from: 'spam.krypto',
        to: ['lena'],
        at: { d: 3, t: '23:05' },
        noSignature: true,
        body: {
          de: 'Nur für ausgewählte Unternehmerinnen: Sichern Sie sich jetzt Ihren Platz in unserem Anlagepool. Garantierte Rendite, keine Risiken.',
          en: 'Only for selected entrepreneurs: secure your place in our investment pool now. Guaranteed return, no risk.',
        },
      },
    ],
  },
  {
    key: 'spam-seo',
    mailbox: 'lena',
    junk: true,
    noise: true,
    subject: {
      de: 'Platz 1 in den Suchergebnissen in 30 Tagen',
      en: 'Number one in search results within 30 days',
    },
    messages: [
      {
        from: 'spam.seo',
        to: ['lena'],
        at: { d: 4, t: '06:15' },
        noSignature: true,
        body: {
          de: 'Wir haben Ihre Website analysiert und 47 Fehler gefunden. Mit unserem Paket stehen Sie in 30 Tagen auf Platz 1 – sonst Geld zurück!',
          en: 'We analysed your website and found 47 errors. With our package you will be number one within 30 days – or your money back!',
        },
      },
    ],
  },
  {
    key: 'spam-job',
    mailbox: 'lena',
    junk: true,
    noise: true,
    subject: {
      de: 'Verdienen Sie 3.000 € pro Woche von zu Hause',
      en: 'Earn €3,000 a week from home',
    },
    messages: [
      {
        from: 'spam.job',
        to: ['lena'],
        at: { d: 6, t: '01:50' },
        noSignature: true,
        body: {
          de: 'Keine Erfahrung nötig! Nur 2 Stunden täglich. Antworten Sie mit „JA“ und wir senden Ihnen alle Details.',
          en: 'No experience needed! Only 2 hours a day. Reply "YES" and we will send you all the details.',
        },
      },
    ],
  },

  // --- Trash -------------------------------------------------------------------------------
  {
    key: 'trash-netzwerk',
    mailbox: 'lena',
    trash: true,
    noise: true,
    subject: {
      de: 'Ihre Woche im Branchentreff (KW 46)',
      en: 'Your week at Branchentreff (week 46)',
    },
    messages: [
      {
        from: 'netzwerk',
        to: ['lena'],
        at: { d: 13, t: '18:00' },
        noSignature: true,
        body: {
          de: '8 neue Kontaktanfragen und 2 Einladungen zu Veranstaltungen in Wien.',
          en: '8 new connection requests and 2 invitations to events in Vienna.',
        },
      },
    ],
  },
  {
    key: 'trash-abwesend',
    mailbox: 'lena',
    trash: true,
    subject: {
      de: 'Automatische Antwort: Abwesend bis 20.11.',
      en: 'Automatic reply: out of office until 20 Nov',
    },
    messages: [
      {
        from: 'lukas',
        to: ['lena'],
        at: { d: 12, t: '09:01' },
        noSignature: true,
        body: {
          de: 'Ich bin bis 20.11. im Urlaub und lese meine E-Mails nur eingeschränkt. In dringenden Fällen wenden Sie sich bitte an Elif Yılmaz.',
          en: 'I am on holiday until 20 November with limited access to email. For urgent matters please contact Elif Yılmaz.',
        },
      },
    ],
  },
  {
    key: 'trash-buero-angebot',
    mailbox: 'lena',
    trash: true,
    noise: true,
    subject: {
      de: 'Angebot der Woche: Druckerpapier −20 %',
      en: 'Deal of the week: printer paper −20%',
    },
    messages: [
      {
        from: 'buero',
        to: ['lena'],
        at: { d: 9, t: '07:00' },
        noSignature: true,
        body: {
          de: 'Nur diese Woche: 20 % auf Druckerpapier und Ordner. Lieferung frei ab 50 € Bestellwert.',
          en: 'This week only: 20% off printer paper and binders. Free delivery from €50.',
        },
      },
    ],
  },
  {
    key: 'trash-webinar-erinnerung',
    mailbox: 'lena',
    trash: true,
    noise: true,
    subject: {
      de: 'Erinnerung: Webinar morgen um 11:00 Uhr',
      en: 'Reminder: webinar tomorrow at 11:00',
    },
    messages: [
      {
        from: 'webinar',
        to: ['lena'],
        at: { d: 11, t: '15:00' },
        noSignature: true,
        body: {
          de: 'Morgen geht es los: „Digitale Prüfprotokolle in der Praxis“. Den Zugangslink erhalten Sie eine Stunde vor Beginn.',
          en: 'Tomorrow is the day: "Digital inspection logs in practice". You will get the access link an hour before the start.',
        },
      },
    ],
  },
];
