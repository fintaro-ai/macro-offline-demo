/**
 * The PDF attachments of the demo mail, written on request from these
 * definitions (nothing large is kept in the saved world). Each document has
 * a German and an English version with the same file key.
 */
import { gross, invoice, net, vat } from '../../seed/email/invoice.ts';
import { runtimeWorldData } from '../../seed/world/rewrite.ts';
import type { DemoLocale } from '../../store/types';
import { businessPdf, type PdfDocument } from './pdf.ts';

type Doc = { filename: string; pdf: PdfDocument };

const ALPENBLICK_FOOTER = {
  de: 'Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Wien · FN 512345a · UID ATU12345678 · IBAN AT61 5500 0000 0123 4567',
  en: 'Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Vienna, Austria · FN 512345a · VAT ATU12345678 · IBAN AT61 5500 0000 0123 4567',
};
const TEAL: [number, number, number] = [0.122, 0.306, 0.373];

function eur(locale: DemoLocale, value: number): string {
  return new Intl.NumberFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

const issueDate = new Date(invoice.date);

const DOCUMENTS: Record<string, (locale: DemoLocale) => Doc> = {
  'angebot-donautal': (l) => ({
    filename:
      l === 'de'
        ? 'Angebot_AB-2026-118_Donautal_Flottenmodul.pdf'
        : 'Proposal_AB-2026-118_Donautal_Fleet_Module.pdf',
    pdf: {
      issuer: 'Alpenblick Software GmbH',
      issuerLine:
        l === 'de'
          ? 'Einsatzplanung · Wartung · Kundenportal'
          : 'Scheduling · Maintenance · Customer portal',
      accent: TEAL,
      title:
        l === 'de'
          ? 'Angebot AB-2026-118 – Flottenmodul'
          : 'Proposal AB-2026-118 – Fleet module',
      meta:
        l === 'de'
          ? [
              'Angebotsnummer: AB-2026-118',
              'Datum: 18.11.2026',
              'Gültig bis: 31.12.2026',
              'Ansprechpartnerin: Lena Hofer',
            ]
          : [
              'Proposal no.: AB-2026-118',
              'Date: 18 Nov 2026',
              'Valid until: 31 Dec 2026',
              'Contact: Lena Hofer',
            ],
      recipient: [
        'Donautal Logistik AG',
        l === 'de' ? 'z. Hd. Herrn Markus Ebner' : 'Attn. Mr Markus Ebner',
        'Hafenstraße 12',
        l === 'de'
          ? '93055 Regensburg, Deutschland'
          : '93055 Regensburg, Germany',
      ],
      intro:
        l === 'de'
          ? [
              'Sehr geehrter Herr Ebner,',
              'vielen Dank für Ihr Interesse an Alpenblick Cloud. Gerne bieten wir Ihnen das Flottenmodul',
              'für 120 Nutzerinnen und Nutzer inklusive Einrichtung und Schulung an:',
            ]
          : [
              'Dear Mr Ebner,',
              'thank you for your interest in Alpenblick Cloud. We are pleased to offer the fleet module',
              'for 120 users, including setup and training:',
            ],
      table: {
        columns:
          l === 'de'
            ? ['Pos.', 'Leistung', 'Menge', 'Preis', 'Summe']
            : ['Item', 'Service', 'Qty', 'Price', 'Total'],
        widths: [36, 250, 50, 70, 70],
        rows: [
          [
            '1',
            l === 'de'
              ? 'Alpenblick Cloud Business – Flottenmodul (12 Monate)'
              : 'Alpenblick Cloud Business – fleet module (12 months)',
            '120',
            eur(l, 948),
            eur(l, 113_760),
          ],
          [
            '2',
            l === 'de'
              ? 'Einrichtung & Datenübernahme (pauschal)'
              : 'Setup & data migration (flat fee)',
            '1',
            eur(l, 6_500),
            eur(l, 6_500),
          ],
          [
            '3',
            l === 'de'
              ? 'Schulung Disposition, 2 Tage vor Ort'
              : 'Dispatcher training, 2 days on site',
            '2',
            eur(l, 1_450),
            eur(l, 2_900),
          ],
          [
            '4',
            l === 'de'
              ? 'Schnittstelle Telematik (REST)'
              : 'Telematics interface (REST)',
            '1',
            eur(l, 3_200),
            eur(l, 3_200),
          ],
        ],
        total: [
          '',
          l === 'de'
            ? 'Gesamt netto (zzgl. 19 % USt.)'
            : 'Total net (plus 19% VAT)',
          '',
          '',
          eur(l, 126_360),
        ],
      },
      outro:
        l === 'de'
          ? [
              'Zahlungsbedingungen: 14 Tage netto, jährliche Vorauszahlung der Lizenzen.',
              'Hosting in Deutschland (Rechenzentrum Süd, Nürnberg), AVV gemäß Art. 28 DSGVO inklusive.',
              '',
              'Mit freundlichen Grüßen',
              'Lena Hofer, Geschäftsführerin',
            ]
          : [
              'Payment terms: net 14 days, licences invoiced annually in advance.',
              'Hosted in Germany (Rechenzentrum Süd, Nuremberg); GDPR Art. 28 DPA included.',
              '',
              'Kind regards',
              'Lena Hofer, Managing Director',
            ],
      footer: ALPENBLICK_FOOTER[l],
    },
  }),
  [invoice.attachment]: (l) => ({
    filename:
      l === 'de'
        ? `Rechnung_${invoice.number}_Brauerei_Kaltenbach.pdf`
        : `Invoice_${invoice.number}_Brauerei_Kaltenbach.pdf`,
    pdf: {
      issuer: 'Alpenblick Software GmbH',
      issuerLine:
        l === 'de'
          ? 'Buchhaltung · rechnung@alpenblick.example'
          : 'Accounting · rechnung@alpenblick.example',
      accent: TEAL,
      title:
        l === 'de' ? `Rechnung ${invoice.number}` : `Invoice ${invoice.number}`,
      meta:
        l === 'de'
          ? [
              `Rechnungsnummer: ${invoice.number}`,
              `Rechnungsdatum: ${issueDate.toLocaleDateString('de-DE', { timeZone: 'UTC', dateStyle: 'medium' })}`,
              'Leistungszeitraum: 12/2026 – 11/2027',
              'Kundennummer: K-10442',
            ]
          : [
              `Invoice no.: ${invoice.number}`,
              `Invoice date: ${issueDate.toLocaleDateString('en-GB', { timeZone: 'UTC', dateStyle: 'medium' })}`,
              'Service period: 12/2026 – 11/2027',
              'Customer no.: K-10442',
            ],
      recipient: [
        'Brauerei Kaltenbach KG',
        l === 'de'
          ? 'Buchhaltung, z. Hd. Frau Theresa Aigner'
          : 'Accounting, attn. Ms Theresa Aigner',
        'Brauhausgasse 3',
        '5020 Salzburg',
      ],
      intro:
        l === 'de'
          ? ['Wir erlauben uns, folgende Leistungen in Rechnung zu stellen:']
          : ['We are pleased to invoice the following services:'],
      table: {
        columns:
          l === 'de'
            ? ['Pos.', 'Leistung', 'Menge', 'Einzelpreis', 'Betrag']
            : ['Item', 'Service', 'Qty', 'Unit price', 'Amount'],
        widths: [36, 250, 50, 70, 70],
        rows: [
          [
            '1',
            l === 'de'
              ? 'Alpenblick Cloud Business, 12 Monate'
              : 'Alpenblick Cloud Business, 12 months',
            String(invoice.seats),
            eur(l, invoice.price),
            eur(l, net),
          ],
          [
            '',
            l === 'de' ? 'Zwischensumme netto' : 'Subtotal (net)',
            '',
            '',
            eur(l, net),
          ],
          [
            '',
            l === 'de'
              ? `zzgl. ${invoice.vatPercent} % USt.`
              : `plus ${invoice.vatPercent}% VAT`,
            '',
            '',
            eur(l, vat),
          ],
        ],
        total: [
          '',
          l === 'de' ? 'Rechnungsbetrag' : 'Amount due',
          '',
          '',
          eur(l, gross),
        ],
      },
      outro:
        l === 'de'
          ? [
              `Zahlbar innerhalb von ${invoice.termDays} Tagen ohne Abzug auf das unten angegebene Konto.`,
              'Bitte geben Sie bei der Überweisung die Rechnungsnummer an.',
              '',
              'Vielen Dank für Ihr Vertrauen!',
            ]
          : [
              `Payable within ${invoice.termDays} days without deduction to the account below.`,
              'Please quote the invoice number with your payment.',
              '',
              'Thank you for your business!',
            ],
      footer: ALPENBLICK_FOOTER[l],
    },
  }),
  'leistungsverzeichnis-feldkirch': (l) => ({
    filename:
      l === 'de'
        ? 'SWF-2026-031_Leistungsverzeichnis.pdf'
        : 'SWF-2026-031_Specification.pdf',
    pdf: {
      issuer: 'Stadtwerke Feldkirch',
      issuerLine:
        l === 'de'
          ? 'Vergabestelle · Leusbündtweg 49 · 6800 Feldkirch'
          : 'Tender office · Leusbündtweg 49 · 6800 Feldkirch, Austria',
      accent: [0.114, 0.369, 0.227],
      title:
        l === 'de'
          ? 'Leistungsverzeichnis SWF-2026-031: Einsatzplanung'
          : 'Specification SWF-2026-031: field scheduling',
      meta:
        l === 'de'
          ? [
              'Verfahren: offenes Verfahren (Unterschwelle)',
              'Ende der Fragefrist: 08.12.2026',
              'Angebotsfrist: 18.12.2026, 12:00 Uhr',
              'Zuschlagskriterien: Preis 40 %, Qualität 60 %',
            ]
          : [
              'Procedure: open procedure (below threshold)',
              'Questions until: 8 Dec 2026',
              'Bids due: 18 Dec 2026, 12:00',
              'Award criteria: price 40%, quality 60%',
            ],
      recipient:
        l === 'de'
          ? ['An alle Bieterinnen und Bieter', 'über das Vergabeportal']
          : ['To all bidders', 'via the tender portal'],
      intro:
        l === 'de'
          ? [
              'Gegenstand ist eine cloudbasierte Lösung für die Einsatz- und Wartungsplanung',
              'der Sparten Strom, Wasser und Fernwärme (ca. 85 Technikerinnen und Techniker).',
            ]
          : [
              'The subject is a cloud solution for field and maintenance scheduling',
              'across electricity, water and district heating (about 85 technicians).',
            ],
      table: {
        columns:
          l === 'de'
            ? ['Los', 'Anforderung', 'Muss/Kann', '', 'Gewicht']
            : ['Lot', 'Requirement', 'Must/Can', '', 'Weight'],
        widths: [36, 260, 70, 30, 60],
        rows: [
          [
            '1',
            l === 'de'
              ? 'Einsatzplanung mit Kartenansicht'
              : 'Scheduling with map view',
            l === 'de' ? 'Muss' : 'Must',
            '',
            '20 %',
          ],
          [
            '1',
            l === 'de'
              ? 'Offline-Fähigkeit der Techniker-App'
              : 'Offline technician app',
            l === 'de' ? 'Muss' : 'Must',
            '',
            '15 %',
          ],
          [
            '1',
            l === 'de'
              ? 'Hosting in der EU, AVV nach DSGVO'
              : 'EU hosting, GDPR DPA',
            l === 'de' ? 'Muss' : 'Must',
            '',
            '10 %',
          ],
          [
            '2',
            l === 'de'
              ? 'Kundenportal für Störungsmeldungen'
              : 'Customer portal for fault reports',
            l === 'de' ? 'Kann' : 'Can',
            '',
            '10 %',
          ],
          [
            '2',
            l === 'de' ? 'Schnittstelle zu SAP PM' : 'Interface to SAP PM',
            l === 'de' ? 'Kann' : 'Can',
            '',
            '5 %',
          ],
        ],
      },
      outro:
        l === 'de'
          ? [
              'Fragen sind ausschließlich schriftlich über das Vergabeportal zu stellen.',
              'Eine Präsentation der Lösung (60 Minuten) ist für die Bestgereihten vorgesehen.',
            ]
          : [
              'Questions must be submitted in writing via the tender portal only.',
              'The highest-ranked bidders will be invited to a 60-minute presentation.',
            ],
      footer:
        l === 'de'
          ? 'Stadtwerke Feldkirch · Vergabestelle · vergabe@stadtwerke-feldkirch.example'
          : 'Stadtwerke Feldkirch · Tender office · vergabe@stadtwerke-feldkirch.example',
    },
  }),
  'avv-pichler': (l) => ({
    filename:
      l === 'de'
        ? 'AVV_Alpenblick_v3_Anmerkungen.pdf'
        : 'DPA_Alpenblick_v3_comments.pdf',
    pdf: {
      issuer: 'Kanzlei Pichler & Partner',
      issuerLine:
        l === 'de'
          ? 'Rechtsanwälte · Schottenring 14 · 1010 Wien'
          : 'Attorneys at law · Schottenring 14 · 1010 Vienna',
      accent: [0.22, 0.24, 0.35],
      title:
        l === 'de'
          ? 'Auftragsverarbeitungsvertrag v3 – Anmerkungen'
          : 'Data processing agreement v3 – comments',
      meta:
        l === 'de'
          ? ['Unser Zeichen: PP/HA 2026-417', 'Stand: 24.11.2026']
          : ['Our ref.: PP/HA 2026-417', 'As of: 24 Nov 2026'],
      recipient: [
        'Alpenblick Software GmbH',
        l === 'de' ? 'z. Hd. Frau Lena Hofer' : 'Attn. Ms Lena Hofer',
        'Mariahilfer Straße 47',
        '1060 Wien',
      ],
      intro:
        l === 'de'
          ? ['Zusammenfassung unserer Anmerkungen zur Vorlage:']
          : ['Summary of our comments on the template:'],
      table: {
        columns:
          l === 'de'
            ? ['Nr.', 'Klausel', 'Anmerkung', '', '']
            : ['No.', 'Clause', 'Comment', '', ''],
        widths: [36, 120, 300, 0, 0],
        rows: [
          [
            '1',
            '§ 4 Abs. 2',
            l === 'de'
              ? 'Unterauftragsverarbeiter: Liste als Anhang 3 aufnehmen'
              : 'Sub-processors: add the list as annex 3',
          ],
          [
            '2',
            '§ 7',
            l === 'de'
              ? 'Meldefrist bei Datenpannen auf 24 Stunden präzisieren'
              : 'Specify a 24-hour breach notification period',
          ],
          [
            '3',
            '§ 9',
            l === 'de'
              ? 'TOMs: Verweis auf ISO/IEC 27001-Zertifikat ergänzen'
              : 'TOMs: reference the ISO/IEC 27001 certificate',
          ],
          [
            '4',
            '§ 12',
            l === 'de'
              ? 'Löschfrist nach Vertragsende: 30 Tage statt 90 Tage'
              : 'Deletion after termination: 30 days instead of 90',
          ],
        ],
      },
      outro:
        l === 'de'
          ? ['Mit freundlichen Grüßen', 'Dr. Eva Hartl']
          : ['Kind regards', 'Dr. Eva Hartl'],
      footer:
        'Kanzlei Pichler & Partner · office@pichler-partner.example · +43 1 555 2210',
    },
  }),
  'checkliste-moser': (l) => ({
    filename:
      l === 'de'
        ? 'Unterlagenliste_Jahresabschluss_2026.pdf'
        : 'Document_checklist_annual_accounts_2026.pdf',
    pdf: {
      issuer: 'Moser Steuerberatung',
      issuerLine:
        l === 'de'
          ? 'Steuerberatung · Wirtschaftsprüfung · 1080 Wien'
          : 'Tax advisory · Audit · 1080 Vienna',
      accent: [0.35, 0.18, 0.3],
      title:
        l === 'de'
          ? 'Unterlagenliste Jahresabschluss 2026'
          : 'Checklist: annual accounts 2026',
      meta:
        l === 'de'
          ? ['Mandant: Alpenblick Software GmbH', 'Abgabe bis: 15.01.2027']
          : ['Client: Alpenblick Software GmbH', 'Due: 15 Jan 2027'],
      recipient: [
        'Alpenblick Software GmbH',
        l === 'de' ? 'Finanzen & Buchhaltung' : 'Finance & Accounting',
      ],
      intro:
        l === 'de'
          ? ['Bitte stellen Sie uns folgende Unterlagen bereit:']
          : ['Please provide the following documents:'],
      table: {
        columns:
          l === 'de'
            ? ['', 'Unterlage', 'Status', '', '']
            : ['', 'Document', 'Status', '', ''],
        widths: [24, 320, 100, 0, 0],
        rows: [
          [
            '•',
            l === 'de'
              ? 'Saldenliste Debitoren/Kreditoren zum 31.12.'
              : 'Receivables/payables balances at 31 Dec',
            l === 'de' ? 'offen' : 'open',
          ],
          [
            '•',
            l === 'de'
              ? 'Inventurliste Hardware und Lizenzen'
              : 'Inventory of hardware and licences',
            l === 'de' ? 'offen' : 'open',
          ],
          [
            '•',
            l === 'de'
              ? 'Rückstellungen (Urlaub, Prämien, Rechtsberatung)'
              : 'Provisions (leave, bonuses, legal)',
            l === 'de' ? 'in Arbeit' : 'in progress',
          ],
          [
            '•',
            l === 'de'
              ? 'Verträge > 10.000 € (neu 2026)'
              : 'Contracts > €10,000 (new in 2026)',
            l === 'de' ? 'offen' : 'open',
          ],
          [
            '•',
            l === 'de'
              ? 'Forschungsprämie: Projektbeschreibung'
              : 'Research premium: project description',
            l === 'de' ? 'offen' : 'open',
          ],
        ],
      },
      outro:
        l === 'de'
          ? [
              'Gerne besprechen wir offene Punkte beim Termin im Jänner.',
              'Christine Moser',
            ]
          : [
              'Happy to go through open items at our January meeting.',
              'Christine Moser',
            ],
      footer:
        'Moser Steuerberatung · Josefstädter Straße 21 · 1080 Wien · kanzlei@moser-steuerberatung.example',
    },
  }),
  'rechnung-rzsued': (l) => ({
    filename:
      l === 'de'
        ? 'RZS-Rechnung_2026-11-4471.pdf'
        : 'RZS-Invoice_2026-11-4471.pdf',
    pdf: {
      issuer: 'Rechenzentrum Süd GmbH',
      issuerLine:
        l === 'de'
          ? 'Colocation · Managed Hosting · Nürnberg'
          : 'Colocation · Managed hosting · Nuremberg',
      accent: [0.133, 0.192, 0.247],
      title: l === 'de' ? 'Rechnung 2026-11-4471' : 'Invoice 2026-11-4471',
      meta:
        l === 'de'
          ? [
              'Rechnungsdatum: 01.11.2026',
              'Kundennummer: 7781',
              'Zeitraum: November 2026',
            ]
          : [
              'Invoice date: 1 Nov 2026',
              'Customer no.: 7781',
              'Period: November 2026',
            ],
      recipient: [
        'Alpenblick Software GmbH',
        'Mariahilfer Straße 47',
        '1060 Wien, Österreich',
      ],
      intro:
        l === 'de'
          ? ['Leistungen im Abrechnungszeitraum:']
          : ['Services in this billing period:'],
      table: {
        columns:
          l === 'de'
            ? ['Pos.', 'Leistung', 'Menge', 'Preis', 'Betrag']
            : ['Item', 'Service', 'Qty', 'Price', 'Amount'],
        widths: [36, 250, 50, 70, 70],
        rows: [
          [
            '1',
            l === 'de'
              ? 'Managed Kubernetes, Produktionscluster'
              : 'Managed Kubernetes, production cluster',
            '1',
            eur(l, 3_840),
            eur(l, 3_840),
          ],
          [
            '2',
            l === 'de' ? 'Block Storage (TB)' : 'Block storage (TB)',
            '12',
            eur(l, 85),
            eur(l, 1_020),
          ],
          [
            '3',
            l === 'de'
              ? 'Backup Georedundanz (TB)'
              : 'Geo-redundant backup (TB)',
            '18',
            eur(l, 32),
            eur(l, 576),
          ],
          [
            '4',
            l === 'de' ? 'Support Premium 24/7' : 'Premium support 24/7',
            '1',
            eur(l, 690),
            eur(l, 690),
          ],
        ],
        total: [
          '',
          l === 'de'
            ? 'Summe netto (Reverse Charge)'
            : 'Total net (reverse charge)',
          '',
          '',
          eur(l, 6_126),
        ],
      },
      outro:
        l === 'de'
          ? [
              'Steuerschuldnerschaft des Leistungsempfängers.',
              'Der Betrag wird per SEPA-Lastschrift eingezogen.',
            ]
          : [
              'Reverse charge: VAT payable by the recipient.',
              'The amount will be collected by SEPA direct debit.',
            ],
      footer:
        'Rechenzentrum Süd GmbH · Am Tullnaupark 8 · 90402 Nürnberg · HRB 33 210 · rechnung@rechenzentrum-sued.example',
    },
  }),
  'angebot-bergwerk': (l) => ({
    filename:
      l === 'de'
        ? 'Angebot_AB-2026-124_Bergwerk_Pilot.pdf'
        : 'Proposal_AB-2026-124_Bergwerk_pilot.pdf',
    pdf: {
      issuer: 'Alpenblick Software GmbH',
      issuerLine:
        l === 'de'
          ? 'Einsatzplanung · Wartung · Kundenportal'
          : 'Scheduling · Maintenance · Customer portal',
      accent: TEAL,
      title:
        l === 'de'
          ? 'Angebot AB-2026-124 – Pilot für 4 Filialen'
          : 'Proposal AB-2026-124 – pilot for 4 stores',
      meta:
        l === 'de'
          ? [
              'Angebotsnummer: AB-2026-124',
              'Datum: 26.11.2026',
              'Gültig bis: 15.01.2027',
            ]
          : [
              'Proposal no.: AB-2026-124',
              'Date: 26 Nov 2026',
              'Valid until: 15 Jan 2027',
            ],
      recipient: [
        'Bergwerk Outdoor GmbH',
        l === 'de' ? 'z. Hd. Frau Lisa Rainer' : 'Attn. Ms Lisa Rainer',
        'Maria-Theresien-Straße 22',
        '6020 Innsbruck',
      ],
      intro:
        l === 'de'
          ? [
              'Pilotbetrieb über drei Monate in Innsbruck, Kufstein, Lienz und Bludenz:',
            ]
          : ['A three-month pilot in Innsbruck, Kufstein, Lienz and Bludenz:'],
      table: {
        columns:
          l === 'de'
            ? ['Pos.', 'Leistung', 'Menge', 'Preis', 'Summe']
            : ['Item', 'Service', 'Qty', 'Price', 'Total'],
        widths: [36, 250, 50, 70, 70],
        rows: [
          [
            '1',
            l === 'de'
              ? 'Business-Lizenz, 3 Monate'
              : 'Business licence, 3 months',
            '20',
            eur(l, 237),
            eur(l, 4_740),
          ],
          [
            '2',
            l === 'de'
              ? 'Onboarding-Workshop (remote)'
              : 'Onboarding workshop (remote)',
            '1',
            eur(l, 900),
            eur(l, 900),
          ],
        ],
        total: [
          '',
          l === 'de' ? 'Gesamt netto' : 'Total net',
          '',
          '',
          eur(l, 5_640),
        ],
      },
      outro:
        l === 'de'
          ? [
              'Bei Übernahme in den Regelbetrieb rechnen wir die Pilotlizenzen voll an.',
              'Lena Hofer',
            ]
          : [
              'Pilot licences are fully credited when you move to production.',
              'Lena Hofer',
            ],
      footer: ALPENBLICK_FOOTER[l],
    },
  }),
  'agenda-hofmann': (l) => ({
    filename:
      l === 'de'
        ? 'Agenda_Workshop_Wartungsportal_Hofmann.pdf'
        : 'Agenda_Workshop_Maintenance_Portal_Hofmann.pdf',
    pdf: {
      issuer: 'Hofmann Maschinenbau GmbH',
      issuerLine:
        l === 'de'
          ? 'Service & Instandhaltung · Stuttgart-Feuerbach'
          : 'Service & maintenance · Stuttgart-Feuerbach',
      accent: [0.2, 0.2, 0.2],
      title:
        l === 'de'
          ? 'Agenda Workshop Wartungsportal'
          : 'Agenda: maintenance portal workshop',
      meta:
        l === 'de'
          ? ['Ort: Hofmann, Werk 2, Raum Neckar', 'Dauer: 09:30 – 15:00 Uhr']
          : ['Location: Hofmann, plant 2, room Neckar', 'Time: 09:30 – 15:00'],
      recipient: ['Alpenblick Software GmbH', 'Lena Hofer, Sophie Wagner'],
      intro: l === 'de' ? ['Ablauf:'] : ['Schedule:'],
      table: {
        columns:
          l === 'de'
            ? ['Zeit', 'Thema', '', '', '']
            : ['Time', 'Topic', '', '', ''],
        widths: [70, 380, 0, 0, 0],
        rows: [
          [
            '09:30',
            l === 'de'
              ? 'Begrüßung, Ziele des Wartungsportals'
              : 'Welcome, goals of the maintenance portal',
          ],
          [
            '10:00',
            l === 'de'
              ? 'Ist-Prozess Störungsmeldung und Ersatzteile'
              : 'Current fault-report and spare-parts process',
          ],
          [
            '11:30',
            l === 'de'
              ? 'Demo Alpenblick Cloud mit Hofmann-Daten'
              : 'Demo of Alpenblick Cloud with Hofmann data',
          ],
          ['13:00', l === 'de' ? 'Mittagessen' : 'Lunch'],
          [
            '13:45',
            l === 'de'
              ? 'Anforderungen, Schnittstellen (SAP), nächste Schritte'
              : 'Requirements, interfaces (SAP), next steps',
          ],
        ],
      },
      outro:
        l === 'de'
          ? ['Parkplätze stehen am Besuchereingang Tor 3 bereit.']
          : ['Visitor parking is available at gate 3.'],
      footer:
        'Hofmann Maschinenbau GmbH · Siemensstraße 140 · 70469 Stuttgart · service@hofmann-maschinenbau.example',
    },
  }),
  'preisliste-2027': (l) => ({
    filename:
      l === 'de'
        ? 'Alpenblick_Preisliste_2027.pdf'
        : 'Alpenblick_Price_list_2027.pdf',
    pdf: {
      issuer: 'Alpenblick Software GmbH',
      issuerLine:
        l === 'de'
          ? 'Preisliste DACH, gültig ab 01.01.2027'
          : 'DACH price list, valid from 1 Jan 2027',
      accent: TEAL,
      title: l === 'de' ? 'Preisliste 2027' : 'Price list 2027',
      meta:
        l === 'de'
          ? ['Alle Preise pro Nutzer und Monat, netto', 'Jährliche Abrechnung']
          : ['All prices per user per month, net', 'Billed annually'],
      recipient: [],
      intro: [],
      table: {
        columns:
          l === 'de'
            ? ['Plan', 'Für', 'Preis', '', '']
            : ['Plan', 'For', 'Price', '', ''],
        widths: [90, 300, 80, 0, 0],
        rows: [
          [
            'Starter',
            l === 'de'
              ? 'bis 10 Nutzer, Einsatzplanung, App'
              : 'up to 10 users, scheduling, app',
            eur(l, 29),
          ],
          [
            'Business',
            l === 'de'
              ? 'Wartung, Kundenportal, Schnittstellen'
              : 'maintenance, customer portal, interfaces',
            eur(l, 79),
          ],
          [
            'Enterprise',
            l === 'de'
              ? 'SSO, Audit-Log, dedizierter Support'
              : 'SSO, audit log, dedicated support',
            l === 'de' ? 'auf Anfrage' : 'on request',
          ],
        ],
      },
      outro:
        l === 'de'
          ? ['Mengenrabatt ab 100 Nutzern: 8 %, ab 250 Nutzern: 12 %.']
          : ['Volume discount: 8% from 100 users, 12% from 250 users.'],
      footer: ALPENBLICK_FOOTER[l],
    },
  }),
  'reisekosten-muenchen': (l) => ({
    filename:
      l === 'de'
        ? 'Reisekosten_Muenchen_KW48.pdf'
        : 'Travel_expenses_Munich_week48.pdf',
    pdf: {
      issuer: 'Alpenblick Software GmbH',
      issuerLine:
        l === 'de' ? 'Reisekostenabrechnung' : 'Travel expense report',
      accent: TEAL,
      title:
        l === 'de'
          ? 'Reisekosten Sophie Wagner – München'
          : 'Travel expenses Sophie Wagner – Munich',
      meta:
        l === 'de'
          ? ['Belegnummer: RK-2026-311', 'Status: genehmigt']
          : ['Report no.: RK-2026-311', 'Status: approved'],
      recipient: [],
      intro: [],
      table: {
        columns:
          l === 'de'
            ? ['Datum', 'Position', 'Betrag', '', '']
            : ['Date', 'Item', 'Amount', '', ''],
        widths: [80, 300, 80, 0, 0],
        rows: [
          [
            '23.11.',
            l === 'de'
              ? 'Bahnticket Wien – München (2. Kl.)'
              : 'Train Vienna – Munich (2nd class)',
            eur(l, 119.8),
          ],
          [
            '23.11.',
            l === 'de'
              ? 'Hotel Isarblick, 1 Nacht'
              : 'Hotel Isarblick, 1 night',
            eur(l, 142),
          ],
          [
            '24.11.',
            l === 'de'
              ? 'Kundenessen Hofmann (Bewirtung)'
              : 'Client dinner Hofmann (hospitality)',
            eur(l, 96.4),
          ],
        ],
        total: ['', l === 'de' ? 'Summe' : 'Total', eur(l, 358.2)],
      },
      outro: [],
      footer: ALPENBLICK_FOOTER[l],
    },
  }),
};

/** The PDF bytes and file name of a document, or undefined. */
export function emailDocument(
  key: string,
  locale: DemoLocale
): { filename: string; bytes: Uint8Array } | undefined {
  const build = DOCUMENTS[key];
  if (!build) return undefined;
  const doc = runtimeWorldData(build(locale));
  return { filename: doc.filename, bytes: businessPdf(doc.pdf) };
}

export function emailDocumentFilename(
  key: string,
  locale: DemoLocale
): string | undefined {
  return DOCUMENTS[key]?.(locale).filename;
}

export const EMAIL_DOCUMENT_KEYS = Object.keys(DOCUMENTS);
