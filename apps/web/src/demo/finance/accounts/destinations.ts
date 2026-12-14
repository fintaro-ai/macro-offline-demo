import { gross, invoice } from '../../seed/email/invoice';
import { DRIVE_ITEMS } from '../../seed/storage-drive-projects/catalog';
import { ids } from '../../store/ids';
import { euro } from './ledger';

// The block URL opens the document directly on touch. On desktop Macro's
// split-router middleware upgrades it to the matching inline Drive preview.
export function docHref(key: string): string {
  const file = DRIVE_ITEMS.find((item) => item.key === key);
  if (!file) return '#/drive';
  const type = file.fileType === 'html' ? 'code' : file.fileType;
  switch (type) {
    case 'code':
    case 'md':
    case 'pdf':
    case 'spreadsheet':
    case 'canvas':
      return `#/${type}/${ids.uuid(`doc:${key}`)}`;
    default:
      return file.folder ? folderHref(file.folder) : '#/drive';
  }
}

function folderHref(key: string): string {
  return `#/drive/folder/${ids.uuid(`drive-folder:${key}`)}`;
}

export function companyHref(key: string): string {
  return `#/companies/company/${ids.uuid(`company:${key}`)}`;
}

export function taskHref(key: string): string {
  return `#/tasks/${ids.uuid(`tpd:task:${key}`)}`;
}

export function threadHref(key: string): string {
  return `#/mail/${ids.uuid(`email-thread:${key}`)}`;
}

type Destination = {
  group: string;
  label: string;
  detail: string;
  href: string;
};

function group(
  name: string,
  links: Omit<Destination, 'group'>[]
): Destination[] {
  return links.map((link) => ({ group: name, ...link }));
}

// Keep the same seed keys as the regular Macro demo. The links only navigate.
// In particular, opening a routine or a conversation never starts a new run.
export const contactHref = `#/companies/contact/${ids.uuid('crm-contact:kaltenbach:aigner')}`;

export const destinations: Destination[] = [
  ...group('Post & Gespräche', [
    {
      label: 'Posteingang',
      detail: 'Rechnungen und Rückfragen im Postfach finden',
      href: '#/mail',
    },
    {
      label: `Korrektur der Rechnung ${invoice.number}`,
      detail: `Kaltenbach meldet ${invoice.requested} Lizenzen und bittet um die Bestellnummer ${invoice.order}`,
      href: threadHref(invoice.key),
    },
    {
      label: 'Unterlagen für die Steuerberatung',
      detail: 'E-Mail von Christine Moser zum Jahresabschluss',
      href: threadHref('moser-jahresabschluss'),
    },
    {
      label: 'Chat mit Anna Steiner',
      detail: 'Den Abschluss mit der Buchhaltung abstimmen',
      href: `#/channels/${ids.uuid('channel:dm-anna')}`,
    },
    {
      label: 'Angebotsbesprechung Feldkirch',
      detail: 'Anruf und Gesprächsprotokoll zum Angebot über 84.000 € pro Jahr',
      href: `#/calls/call/${ids.uuid('call:feldkirch-tender')}`,
    },
    {
      label: 'Termin mit Moser',
      detail: 'Kalender mit der Liste für die Bilanzbesprechung',
      href: `#/calendar/week?eventId=${ids.uuid('calendar-event:tax-advisor')}`,
    },
  ]),
  ...group('Rechnungen & Belege', [
    {
      label: 'Rechnungsordner',
      detail: 'Die abgelegten Belege im Drive öffnen',
      href: folderHref('fi-rechnungen'),
    },
    {
      label: 'Rechenzentrum Süd',
      detail: 'Hosting im November · 25.352 € · Reverse Charge',
      href: docHref('rechnung-rz-sued'),
    },
    {
      label: 'Honorarnote Moser',
      detail: 'Buchhaltung und Lohnverrechnung im dritten Quartal · 9.288 €',
      href: docHref('honorarnote-moser'),
    },
    {
      label: 'Ausgangsrechnung Kaltenbach',
      detail: `${invoice.number} · ${invoice.seats} Lizenzen · ${euro(gross * 100)}`,
      href: docHref(invoice.document),
    },
    {
      label: 'Nachbestellung Kaltenbach',
      detail:
        'Die Lizenzerweiterung mit der ursprünglichen Rechnung vergleichen',
      href: docHref(invoice.extension.document),
    },
  ]),
  ...group('Aufgaben & Abschluss', [
    {
      label: 'Meine Aufgaben',
      detail: 'Zuständigkeiten, Prioritäten und Fristen im Team prüfen',
      href: '#/tasks',
    },
    {
      label: 'Jahresabschluss 2026',
      detail: 'Das Projekt mit den Aufgaben von Anna, Lena und Felix öffnen',
      href: `#/tasks/projects/${ids.uuid('tpd:project:ja26')}/tasks`,
    },
    {
      label: 'Checkliste zum Jahresabschluss',
      detail: 'Gemeinsam am Abschlussdokument arbeiten',
      href: docHref('abschluss-checkliste'),
    },
    {
      label: 'Offene Forderungen',
      detail: 'Vor dem Mahnlauf die offenen Posten prüfen',
      href: taskHref('ja-forderungen'),
    },
    {
      label: 'Umsatzsteuervoranmeldung',
      detail: 'Annas Aufgabe für November öffnen',
      href: taskHref('ja-ust'),
    },
    {
      label: 'Lohnabrechnung freigeben',
      detail: 'Die Dezemberabrechnung mit der Geschäftsführung klären',
      href: taskHref('ja-lohn'),
    },
  ]),
  ...group('Planung & Auswertungen', [
    {
      label: 'Liquidität für zwölf Monate',
      detail: 'Im interaktiven Bericht Umsatz und Neueinstellungen variieren',
      href: docHref('artefakt-liquiditaet'),
    },
    {
      label: 'Liquiditätsvorschau Q1 2027',
      detail: 'Annas Basisszenario als PDF lesen',
      href: docHref('liquiditaet-q1'),
    },
    {
      label: 'Umsatzplanung 2027',
      detail: 'Die gemeinsame Tabelle im Editor öffnen',
      href: docHref('umsatzplanung-2027'),
    },
    {
      label: 'ROI-Rechner',
      detail: 'Im interaktiven Angebot die jährliche Ersparnis berechnen',
      href: docHref('artefakt-roi-rechner'),
    },
  ]),
  ...group('Kontakte & Verträge', [
    {
      label: 'Brauerei Kaltenbach',
      detail: 'Kundenakte mit Kontakten und bisherigen Gesprächen',
      href: companyHref('kaltenbach'),
    },
    {
      label: 'Theresa Aigner',
      detail: 'Ansprechpartnerin in der Buchhaltung von Kaltenbach',
      href: contactHref,
    },
    {
      label: 'Moser Steuerberatung',
      detail: 'Kanzlei und verknüpfte Aufgaben im CRM',
      href: companyHref('moser'),
    },
    {
      label: 'Lieferanten',
      detail: 'Vertragsende und Auftragsvolumen in der Datenbank vergleichen',
      href: `#/database/${ids.uuid('tpd:db:lieferanten')}`,
    },
    {
      label: 'Verträge und Signaturen',
      detail: 'Entwürfe und den Stand der Unterschriften prüfen',
      href: '#/contracts',
    },
    {
      label: 'Rahmenvertrag Kaltenbach',
      detail: 'Den unterzeichneten Vertrag als PDF öffnen',
      href: docHref(invoice.agreement),
    },
  ]),
  ...group('Kommunikation & Termine', [
    {
      label: 'Benachrichtigungen',
      detail: 'Erwähnungen und Rückfragen im Arbeitsbereich',
      href: '#/notifications',
    },
    {
      label: 'Teamkanäle',
      detail: 'Rückfragen zu Belegen gemeinsam klären',
      href: '#/channels',
    },
    {
      label: 'Messenger',
      detail: 'Externe Unterhaltungen im Demo-Postfach',
      href: '#/external',
    },
    {
      label: 'Anrufe',
      detail: 'Besprechungen und Aufzeichnungen finden',
      href: '#/calls',
    },
    {
      label: 'Wochenkalender',
      detail: 'Abgaben und Besprechungen einplanen',
      href: '#/calendar/week',
    },
    {
      label: 'Terminplanung',
      detail: 'Buchungsseiten für Gespräche verwalten',
      href: '#/scheduling',
    },
  ]),
  ...group('Arbeitsbereich', [
    { label: 'Start', detail: 'Aktuelle Arbeit fortsetzen', href: '#/home' },
    {
      label: 'Für Sie',
      detail: 'Persönliche Hinweise und Vorschläge',
      href: '#/for-you',
    },
    {
      label: 'Drive',
      detail: 'Tabellen, Dokumente, Datenbanken und Formulare',
      href: '#/drive',
    },
    {
      label: 'Kunden und Lieferanten',
      detail: 'Firmen und Ansprechpartner finden',
      href: '#/companies',
    },
    {
      label: 'Aktivität im Team',
      detail: 'Änderungen außerhalb der Buchhaltung ansehen',
      href: '#/activity',
    },
    {
      label: 'Passwörter',
      detail: 'Tresor der Demo öffnen · nur Beispieldaten',
      href: '#/passwords',
    },
    {
      label: 'Reviews',
      detail: 'Technische Änderungen prüfen',
      href: '#/reviews',
    },
    {
      label: 'Routinen',
      detail: 'Wiederkehrende Aufgaben und Auslöser',
      href: '#/routines',
    },
  ]),
  ...group('KI & Werkzeuge', [
    {
      label: 'KI-Assistent',
      detail: 'Eine Unterhaltung starten oder vorhandene Artefakte öffnen',
      href: '#/agents',
    },
    {
      label: 'Verlängerung bei Kaltenbach',
      detail: 'Den bisherigen KI-Chat zum Kunden lesen',
      href: `#/agents/${ids.uuid('ai:session:kaltenbach')}`,
    },
    {
      label: 'Routine für Eingangsrechnungen',
      detail: 'Auslöser, Ablage und Benachrichtigung an Anna prüfen',
      href: `#/routines/${ids.uuid('ai:routine:invoices')}`,
    },
    {
      label: 'Verbindungen',
      detail: 'Datenquellen und Werkzeuge der Agenten ansehen',
      href: '#/connections',
    },
    {
      label: 'Einstellungen',
      detail: 'Konto und Arbeitsbereich anpassen',
      href: '#/settings',
    },
  ]),
];
