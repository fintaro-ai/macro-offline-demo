// Native navigation ids are also the only module ids accepted by the demo.
export const MODULE_BLOCKS = [
  {
    id: 'contracts',
    label: { de: 'Meine Verträge', en: 'My contracts' },
    source: { de: 'Verträge', en: 'Contracts' },
    unit: { de: ['Vertrag', 'Verträge'], en: ['contract', 'contracts'] },
  },
  {
    id: 'routines',
    label: { de: 'Meine Routinen', en: 'My routines' },
    source: { de: 'Routinen', en: 'Routines' },
    unit: { de: ['Routine', 'Routinen'], en: ['routine', 'routines'] },
  },
  {
    id: 'tasks-projects',
    label: { de: 'Meine Projekte', en: 'My projects' },
    source: { de: 'Projekte', en: 'Projects' },
    unit: { de: ['Projekt', 'Projekte'], en: ['project', 'projects'] },
  },
  {
    id: 'artifacts',
    label: { de: 'Sichtbare Artefakte', en: 'Visible artifacts' },
    source: { de: 'Artefakte', en: 'Artifacts' },
    unit: { de: ['Artefakt', 'Artefakte'], en: ['artifact', 'artifacts'] },
  },
  {
    id: 'mail',
    label: { de: 'Posteingang', en: 'Inbox threads' },
    source: { de: 'E-Mail', en: 'Email' },
    unit: {
      de: ['Konversation', 'Konversationen'],
      en: ['conversation', 'conversations'],
    },
  },
  {
    id: 'tasks',
    label: { de: 'Meine Aufgaben', en: 'My tasks' },
    source: { de: 'Aufgaben', en: 'Tasks' },
    unit: { de: ['Aufgabe', 'Aufgaben'], en: ['task', 'tasks'] },
  },
  {
    id: 'calendar',
    label: {
      de: 'Termine der nächsten 7 Tage',
      en: 'Events in the next 7 days',
    },
    source: { de: 'Kalender', en: 'Calendar' },
    unit: { de: ['Termin', 'Termine'], en: ['event', 'events'] },
  },
  {
    id: 'notifications',
    label: { de: 'Benachrichtigungen', en: 'Notifications' },
    source: { de: 'Benachrichtigungen', en: 'Notifications' },
    unit: {
      de: ['Meldung', 'Meldungen'],
      en: ['notification', 'notifications'],
    },
  },
  {
    id: 'channels',
    label: { de: 'Meine Chats', en: 'My chats' },
    source: { de: 'Chat', en: 'Chat' },
    unit: { de: ['Chat', 'Chats'], en: ['chat', 'chats'] },
  },
  {
    id: 'calls',
    label: { de: 'Meine Anrufe', en: 'My calls' },
    source: { de: 'Anrufe', en: 'Calls' },
    unit: { de: ['Anruf', 'Anrufe'], en: ['call', 'calls'] },
  },
  {
    id: 'external',
    label: { de: 'Messenger-Chats', en: 'Messenger chats' },
    source: { de: 'Messenger', en: 'Messenger' },
    unit: { de: ['Chat', 'Chats'], en: ['chat', 'chats'] },
  },
  {
    id: 'booking-links',
    label: { de: 'Meine Buchungen', en: 'My bookings' },
    source: { de: 'Zeitplanung', en: 'Scheduling' },
    unit: { de: ['Buchung', 'Buchungen'], en: ['booking', 'bookings'] },
  },
  {
    id: 'documents',
    label: { de: 'Dateien im Drive', en: 'Drive files' },
    source: { de: 'Drive', en: 'Drive' },
    unit: { de: ['Datei', 'Dateien'], en: ['file', 'files'] },
  },
  {
    id: 'drive-databases',
    label: { de: 'Datenbanken', en: 'Databases' },
    source: { de: 'Drive · Datenbanken', en: 'Drive · Databases' },
    unit: { de: ['Datenbank', 'Datenbanken'], en: ['database', 'databases'] },
  },
  {
    id: 'drive-forms',
    label: { de: 'Meine Formulare', en: 'My forms' },
    source: { de: 'Drive · Formulare', en: 'Drive · Forms' },
    unit: { de: ['Formular', 'Formulare'], en: ['form', 'forms'] },
  },
  {
    id: 'drive-canvases',
    label: { de: 'Canvas-Dateien', en: 'Canvas files' },
    source: { de: 'Drive · Canvas', en: 'Drive · Canvas' },
    unit: { de: ['Canvas', 'Canvas'], en: ['canvas', 'canvases'] },
  },
  {
    id: 'drive-spreadsheets',
    label: { de: 'Tabellen', en: 'Spreadsheets' },
    source: { de: 'Drive · Tabellen', en: 'Drive · Spreadsheets' },
    unit: { de: ['Tabelle', 'Tabellen'], en: ['spreadsheet', 'spreadsheets'] },
  },
  {
    id: 'agents',
    label: { de: 'Agenten-Chats', en: 'Agent chats' },
    source: { de: 'Agenten', en: 'Agents' },
    unit: { de: ['Chat', 'Chats'], en: ['chat', 'chats'] },
  },
  {
    id: 'companies',
    label: { de: 'Firmen nach Land', en: 'Companies by country' },
    source: { de: 'Kunden', en: 'Customers' },
    unit: { de: ['Firma', 'Firmen'], en: ['company', 'companies'] },
  },
  {
    id: 'reviews',
    label: { de: 'Code-Reviews', en: 'Code reviews' },
    source: { de: 'Reviews', en: 'Reviews' },
    unit: {
      de: ['Pull Request', 'Pull Requests'],
      en: ['pull request', 'pull requests'],
    },
  },
] as const;

export type ModuleMetric = {
  labels: string[];
  values: number[];
  note: string;
  value: string;
};
export function moduleBlock(id: string) {
  return MODULE_BLOCKS.find((block) => block.id === id);
}

/** What a module's count measures, e.g. "19 Aufgaben" or "1 event". Empty
 * for unknown blocks and for an unavailable value ("–"). */
export function metricUnit(id: string, value: string, locale: 'de' | 'en') {
  const block = moduleBlock(id);
  if (!block || value === '–') return '';
  const [one, many] = block.unit[locale];
  return value === '1' ? one : many;
}

export const EXAMPLE_BLOCKS = [
  {
    id: 'stornos',
    label: { de: 'Stornos pro Monat', en: 'Monthly cancellations' },
  },
  { id: 'montage', label: { de: 'Montagsvergleich', en: 'Monday comparison' } },
  {
    id: 'umsatz',
    label: { de: 'Umsatz aus Abschlüssen', en: 'Won contract value' },
  },
  { id: 'pipeline', label: { de: 'Vertriebs-Pipeline', en: 'Sales pipeline' } },
  { id: 'support', label: { de: 'Support-Tickets', en: 'Support tickets' } },
  {
    id: 'projekte',
    label: { de: 'Projektfortschritt', en: 'Project progress' },
  },
  { id: 'cashflow', label: { de: 'Netto-Cashflow', en: 'Net cash flow' } },
  { id: 'roi', label: { de: 'ROI im ersten Jahr', en: 'First-year ROI' } },
  {
    id: 'regionen',
    label: { de: 'Chancen nach Region', en: 'Opportunities by region' },
  },
  { id: 'umfrage', label: { de: 'Teamumfrage', en: 'Team poll' } },
] as const;
export const DASHBOARD_BLOCKS = [...MODULE_BLOCKS, ...EXAMPLE_BLOCKS] as const;

export const RECORD_MODULE_IDS = [
  'tasks',
  'mail',
  'companies',
  'calendar',
] as const;
