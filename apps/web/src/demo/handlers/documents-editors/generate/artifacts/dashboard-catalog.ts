// Native navigation ids are also the only module ids accepted by the demo.
export const MODULE_BLOCKS = [
  {
    id: 'contracts',
    label: { de: 'Meine Verträge', en: 'My contracts' },
    source: { de: 'Verträge', en: 'Contracts' },
  },
  {
    id: 'routines',
    label: { de: 'Meine Routinen', en: 'My routines' },
    source: { de: 'Routinen', en: 'Routines' },
  },
  {
    id: 'tasks-projects',
    label: { de: 'Meine Projekte', en: 'My projects' },
    source: { de: 'Projekte', en: 'Projects' },
  },
  {
    id: 'artifacts',
    label: { de: 'Sichtbare Artefakte', en: 'Visible artifacts' },
    source: { de: 'Artefakte', en: 'Artifacts' },
  },
  {
    id: 'mail',
    label: { de: 'Posteingang', en: 'Inbox threads' },
    source: { de: 'E-Mail', en: 'Email' },
  },
  {
    id: 'tasks',
    label: { de: 'Meine Aufgaben', en: 'My tasks' },
    source: { de: 'Aufgaben', en: 'Tasks' },
  },
  {
    id: 'calendar',
    label: {
      de: 'Termine der nächsten 7 Tage',
      en: 'Events in the next 7 days',
    },
    source: { de: 'Kalender', en: 'Calendar' },
  },
  {
    id: 'notifications',
    label: { de: 'Benachrichtigungen', en: 'Notifications' },
    source: { de: 'Benachrichtigungen', en: 'Notifications' },
  },
  {
    id: 'channels',
    label: { de: 'Meine Chats', en: 'My chats' },
    source: { de: 'Chat', en: 'Chat' },
  },
  {
    id: 'calls',
    label: { de: 'Meine Anrufe', en: 'My calls' },
    source: { de: 'Anrufe', en: 'Calls' },
  },
  {
    id: 'external',
    label: { de: 'Messenger-Chats', en: 'Messenger chats' },
    source: { de: 'Messenger', en: 'Messenger' },
  },
  {
    id: 'booking-links',
    label: { de: 'Meine Buchungen', en: 'My bookings' },
    source: { de: 'Zeitplanung', en: 'Scheduling' },
  },
  {
    id: 'documents',
    label: { de: 'Dateien im Drive', en: 'Drive files' },
    source: { de: 'Drive', en: 'Drive' },
  },
  {
    id: 'drive-databases',
    label: { de: 'Datenbanken', en: 'Databases' },
    source: { de: 'Drive · Datenbanken', en: 'Drive · Databases' },
  },
  {
    id: 'drive-forms',
    label: { de: 'Meine Formulare', en: 'My forms' },
    source: { de: 'Drive · Formulare', en: 'Drive · Forms' },
  },
  {
    id: 'drive-canvases',
    label: { de: 'Canvas-Dateien', en: 'Canvas files' },
    source: { de: 'Drive · Canvas', en: 'Drive · Canvas' },
  },
  {
    id: 'drive-spreadsheets',
    label: { de: 'Tabellen', en: 'Spreadsheets' },
    source: { de: 'Drive · Tabellen', en: 'Drive · Spreadsheets' },
  },
  {
    id: 'agents',
    label: { de: 'Agenten-Chats', en: 'Agent chats' },
    source: { de: 'Agenten', en: 'Agents' },
  },
  {
    id: 'companies',
    label: { de: 'Firmen nach Land', en: 'Companies by country' },
    source: { de: 'Kunden', en: 'Customers' },
  },
  {
    id: 'reviews',
    label: { de: 'Code-Reviews', en: 'Code reviews' },
    source: { de: 'Reviews', en: 'Reviews' },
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
