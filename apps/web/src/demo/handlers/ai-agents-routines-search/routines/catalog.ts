/**
 * Macro's routine templates (`GET /scheduled-actions/catalog`): the starter
 * strip on Routines and the catalog picks behind routine ideas.
 */
import type { CatalogEntry } from '@service-scheduled-action/generated/schemas';
import type { DemoLocale } from '../../../store/types';

type Text = { de: string; en: string };

type Template = {
  key: string;
  title: Text;
  description: Text;
  request: Text;
  schedule?: string;
  event?: string;
  surfaces: CatalogEntry['surfaces'];
  suggest?: boolean;
};

const TEMPLATES: Template[] = [
  {
    key: 'weekly-sales-report',
    title: { de: 'Wochenbericht Vertrieb', en: 'Weekly sales report' },
    description: { de: 'Fasst jeden Montag Pipeline, neue Leads und offene Angebote zusammen und postet sie in #vertrieb.', en: 'Every Monday, summarises the pipeline, new leads and open offers and posts them to #vertrieb.' },
    request: { de: 'Erstelle jeden Montag um 8:00 einen Wochenbericht für den Vertrieb.', en: 'Create a weekly sales report every Monday at 8:00.' },
    schedule: '0 0 8 * * MON',
    surfaces: ['crm', 'chat'],
    suggest: true,
  },
  {
    key: 'daily-inbox-digest',
    title: { de: 'Posteingang zusammenfassen', en: 'Inbox digest' },
    description: { de: 'Jeden Morgen um 7:30: was über Nacht kam und was heute eine Antwort braucht.', en: 'Every morning at 7:30: what came in overnight and what needs a reply today.' },
    request: { de: 'Fasse jeden Morgen um 7:30 meinen Posteingang zusammen.', en: 'Summarize my inbox every morning at 7:30.' },
    schedule: '0 30 7 * * *',
    surfaces: ['email'],
    suggest: true,
  },
  {
    key: 'friday-open-offers',
    title: { de: 'Offene Angebote prüfen', en: 'Review open offers' },
    description: { de: 'Freitags: Angebote ohne Antwort seit über 7 Tagen, mit Vorschlag zum Nachfassen.', en: 'Fridays: offers without a reply for more than 7 days, with a follow-up suggestion.' },
    request: { de: 'Prüfe jeden Freitag die offenen Angebote und schlage Nachfass-Mails vor.', en: 'Review open offers every Friday and suggest follow-up emails.' },
    schedule: '0 0 9 * * FRI',
    surfaces: ['crm', 'email'],
    suggest: true,
  },
  {
    key: 'meeting-prep',
    title: { de: 'Kundentermine vorbereiten', en: 'Customer meeting prep' },
    description: { de: 'Vor jedem Kundentermin: letzte Mails, offene Angebote und Notizen auf einer Seite.', en: 'Before every customer meeting: latest email, open offers and notes on one page.' },
    request: { de: 'Bereite mich werktags um 8:00 auf meine Kundentermine des Tages vor.', en: 'Prepare me for the day’s customer meetings on weekdays at 8:00.' },
    schedule: '0 0 8 * * 2-6',
    surfaces: ['calendar', 'crm'],
  },
  {
    key: 'invoice-to-finance',
    title: { de: 'Rechnungen an Buchhaltung', en: 'Invoices to finance' },
    description: { de: 'Leitet eingehende Rechnungen mit Kurzinfo an Anna Steiner weiter.', en: 'Forwards incoming invoices with a short summary to Anna Steiner.' },
    request: { de: 'Wenn eine Rechnung eingeht, leite sie mit Zusammenfassung an die Buchhaltung weiter.', en: 'When an invoice arrives, forward it with a summary to finance.' },
    event: 'email.message_received',
    surfaces: ['email'],
  },
  {
    key: 'support-triage',
    title: { de: 'Support-Anfragen triagieren', en: 'Triage support requests' },
    description: { de: 'Ordnet neue Supportnachrichten nach Dringlichkeit und weist sie zu.', en: 'Sorts new support messages by urgency and assigns them.' },
    request: { de: 'Triagiere neue Nachrichten in #support und weise sie zu.', en: 'Triage new messages in #support and assign them.' },
    event: 'channel.message_posted',
    surfaces: ['chat'],
  },
  {
    key: 'task-due-reminder',
    title: { de: 'Fällige Aufgaben erinnern', en: 'Remind about due tasks' },
    description: { de: 'Werktags um 16:00: Aufgaben, die morgen fällig sind, an die Verantwortlichen.', en: 'Weekdays at 16:00: tasks due tomorrow, sent to their owners.' },
    request: { de: 'Erinnere werktags um 16:00 an Aufgaben, die morgen fällig sind.', en: 'Remind about tasks due tomorrow on weekdays at 16:00.' },
    schedule: '0 0 16 * * 2-6',
    surfaces: ['tasks'],
  },
  {
    key: 'monthly-kpi',
    title: { de: 'Monats-KPIs', en: 'Monthly KPIs' },
    description: { de: 'Am 1. jedes Monats: Umsatz, neue Kunden und Support-Kennzahlen als Dokument.', en: 'On the 1st of each month: revenue, new customers and support metrics as a document.' },
    request: { de: 'Erstelle am 1. jedes Monats einen KPI-Bericht.', en: 'Create a KPI report on the 1st of every month.' },
    schedule: '0 30 8 1 * *',
    surfaces: ['files'],
  },
];

export function catalogEntries(locale: DemoLocale): CatalogEntry[] {
  return TEMPLATES.map((template) => ({
    key: template.key,
    title: template.title[locale],
    description: template.description[locale],
    action: template.title[locale],
    request: template.request[locale],
    instructions: template.description[locale],
    trigger: template.schedule
      ? { type: 'cron', schedule: template.schedule, timezone: 'Europe/Vienna' }
      : { type: 'events', filters: [{ events: [template.event] }] },
    surfaces: template.surfaces,
    template: true,
    suggest: template.suggest ?? false,
    safeDefault: true,
    affectsOthers: false,
    namedKnobs: {},
  })) as CatalogEntry[];
}

export function templateByKey(key: string): Template | undefined {
  return TEMPLATES.find((template) => template.key === key);
}
