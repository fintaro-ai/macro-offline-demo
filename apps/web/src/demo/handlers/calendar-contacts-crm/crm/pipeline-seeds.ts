/**
 * The pipelines the demo starts with: „Vertrieb DACH“ (every open and
 * closed deal of the year, in euros), the partner programme (contacts) and
 * the 2027 renewals (a generic pipeline with a stage requirement).
 */
type Text = { de: string; en: string };

export type PipelineColumnSeed = {
  key: string;
  name: Text;
  dataType: 'ENTITY' | 'SELECT_STRING' | 'NUMBER' | 'DATE' | 'STRING';
  entity?: 'COMPANY' | 'CONTACT' | 'USER';
  options?: { key: string; label: Text | string; color?: string }[];
  percentage?: boolean;
};

export type PipelineViewSeed = {
  key: string;
  name: Text;
  kind: 'board' | 'table';
  groupBy?: string;
  cardFields?: string[];
  columns?: string[];
  sort?: { column: string; direction: 'ascending' | 'descending' }[];
};

/** Cells by column key: entity keys, option keys, numbers, day offsets, text. */
export type PipelineCell = string | number | Text | null;

export type PipelineSeed = {
  key: string;
  name: Text;
  tableName: Text;
  recordType: 'company' | 'contact' | null;
  sharing: 'team' | 'private';
  owner: string;
  columns: PipelineColumnSeed[];
  views: PipelineViewSeed[];
  rows: Record<string, PipelineCell>[];
  money?: { amount: string; currency: string };
  requirements?: { stageColumn: string; stage: string; required: string[] }[];
};

const t = (de: string, en: string): Text => ({ de, en });

const PHASES = [
  { key: 'lead', label: t('Lead', 'Lead'), color: 'gray' },
  { key: 'qualified', label: t('Qualifiziert', 'Qualified'), color: 'blue' },
  { key: 'proposal', label: t('Angebot', 'Proposal'), color: 'purple' },
  { key: 'negotiation', label: t('Verhandlung', 'Negotiation'), color: 'orange' },
  { key: 'won', label: t('Gewonnen', 'Won'), color: 'green' },
  { key: 'lost', label: t('Verloren', 'Lost'), color: 'red' },
];

const CURRENCIES = [
  { key: 'EUR', label: 'EUR' },
  { key: 'CHF', label: 'CHF' },
  { key: 'USD', label: 'USD' },
];

type Deal = [
  company: string,
  deal: Text,
  phase: string,
  value: number,
  closeInDays: number,
  owner: string,
  probability: number,
  next: Text,
];

const DEALS: Deal[] = [
  ['donautal', t('Flottenmodul, 120 Lizenzen', 'Fleet module, 120 licenses'), 'proposal', 113_760, 21, 'sophie', 60, t('Rückfragen des Einkaufs beantworten, Vertragsentwurf senden', 'Answer procurement’s questions, send the draft contract')],
  ['feldkirch', t('Ausschreibung Digitale Einsatzplanung', 'Tender: digital field scheduling'), 'negotiation', 84_000, 45, 'lena', 50, t('Verhandlungsrunde mit der Vergabestelle', 'Negotiation round with the tender office')],
  ['kaltenbach', t('Business-Plan, 45 Nutzer', 'Business plan, 45 users'), 'won', 42_660, -40, 'jonas', 100, t('Onboarding der Schichtleitungen', 'Onboard the shift leads')],
  ['hofmann', t('Wartungsportal, Pilot Kundendienst', 'Maintenance portal, service pilot'), 'qualified', 66_000, 60, 'sophie', 30, t('Angebotspräsentation vorbereiten', 'Prepare the proposal presentation')],
  ['steinbauer', t('Upgrade Starter → Business', 'Upgrade Starter → Business'), 'negotiation', 9_480, 14, 'jonas', 70, t('Filialleitungen schulen, Preis bestätigen', 'Train store managers, confirm the price')],
  ['nordlicht', t('Einsatzplanung für 60 Techniker', 'Scheduling for 60 technicians'), 'lead', 30_000, 90, 'sophie', 10, t('Erstgespräch über den Buchungslink', 'Intro call via the booking link')],
  ['zirbenholz', t('Werkstattplanung', 'Workshop planning'), 'lost', 7_200, -20, 'sophie', 0, t('Wiedervorlage im Frühjahr 2027', 'Follow up in spring 2027')],
  ['weber', t('Praxisorganisation und Terminbuchung', 'Practice organisation and booking'), 'lead', 5_400, 75, 'jonas', 15, t('DSGVO-Fragen schriftlich beantworten', 'Answer the GDPR questions in writing')],
  ['bergwerk', t('Filial-Einsatzplanung, 9 Filialen', 'Store scheduling, 9 stores'), 'qualified', 18_960, 50, 'sophie', 35, t('Testzugang für zwei Filialen', 'Trial access for two stores')],
  ['pfeiffer-aufzug', t('Rahmenvertrag Bayern', 'Framework agreement Bavaria'), 'negotiation', 57_600, 30, 'sophie', 55, t('Option Baden-Württemberg kalkulieren', 'Price the Baden-Württemberg option')],
  ['steirische-waerme', t('Instandhaltungsplanung Fernwärme', 'District heating maintenance planning'), 'negotiation', 61_200, 25, 'lena', 65, t('Unterlagen für den Aufsichtsrat', 'Papers for the supervisory board')],
  ['brandl-kuehltechnik', t('48 Lizenzen und Notdienst-App', '48 licenses and the emergency app'), 'proposal', 34_560, 18, 'sophie', 50, t('Nachfassen beim Angebot', 'Follow up on the proposal')],
  ['isartal-medizintechnik', t('Prüfnachweise und Validierung', 'Inspection records and validation'), 'proposal', 39_600, 35, 'sophie', 45, t('Validierungspaket erläutern', 'Explain the validation package')],
  ['hansa-facility', t('Ablöse der Eigenentwicklung', 'Replace the in-house tool'), 'qualified', 72_000, 80, 'sophie', 25, t('Produktdemo mit dem Vertriebsteam', 'Product demo with the sales team')],
  ['seenland-wasser', t('Netzinstandhaltung 2.300 km', 'Network maintenance, 2,300 km'), 'qualified', 48_000, 100, 'lena', 20, t('Ausschreibungsunterlagen abwarten', 'Wait for the tender documents')],
  ['murtal-elektro', t('Wartungsverträge digital', 'Digital maintenance contracts'), 'qualified', 28_440, 55, 'sophie', 30, t('Referenzbesuch bei Rheintal Haustechnik', 'Reference visit at Rheintal Haustechnik')],
  ['auer-gebaeudetechnik', t('Mobile Zeiterfassung', 'Mobile time tracking'), 'lead', 21_600, 70, 'sophie', 10, t('Neuen Termin vereinbaren', 'Book a new meeting')],
  ['schwaben-solar', t('Montageplanung PV', 'PV installation planning'), 'lead', 18_000, 85, 'sophie', 10, t('Anforderungen aufnehmen', 'Gather requirements')],
  ['alpenrhein-seilbahn', t('Revisionsplanung Seilbahnen', 'Ropeway inspection planning'), 'qualified', 31_200, 65, 'lena', 25, t('Saisonstart als Termin festlegen', 'Fix the season start as go-live')],
  ['elbe-kaelte', t('Servicesteuerung', 'Service management'), 'lost', 26_400, -30, 'sophie', 0, t('Kontakt halten', 'Keep in touch')],
  ['rheintal-haustechnik', t('Erweiterung um 8 Nutzer', 'Add 8 users'), 'won', 7_584, -12, 'jonas', 100, t('Rechnung über die Erweiterung', 'Invoice the extension')],
];

const SALES: PipelineSeed = {
  key: 'vertrieb-dach',
  name: t('Vertrieb DACH', 'Sales DACH'),
  tableName: t('Deals', 'Deals'),
  recordType: 'company',
  sharing: 'team',
  owner: 'sophie',
  columns: [
    { key: 'company', name: t('Unternehmen', 'Company'), dataType: 'ENTITY', entity: 'COMPANY' },
    { key: 'phase', name: t('Phase', 'Stage'), dataType: 'SELECT_STRING', options: PHASES },
    { key: 'deal', name: t('Deal', 'Deal'), dataType: 'STRING' },
    { key: 'value', name: t('Deal-Wert', 'Deal value'), dataType: 'NUMBER' },
    { key: 'currency', name: t('Währung', 'Currency'), dataType: 'SELECT_STRING', options: CURRENCIES },
    { key: 'close', name: t('Abschluss bis', 'Expected close'), dataType: 'DATE' },
    { key: 'owner', name: t('Verantwortlich', 'Owner'), dataType: 'ENTITY', entity: 'USER' },
    { key: 'probability', name: t('Wahrscheinlichkeit', 'Probability'), dataType: 'NUMBER', percentage: true },
    { key: 'next', name: t('Nächster Schritt', 'Next step'), dataType: 'STRING' },
  ],
  views: [
    { key: 'board', name: t('Pipeline', 'Pipeline'), kind: 'board', groupBy: 'phase', cardFields: ['deal', 'value', 'close', 'owner'] },
    { key: 'table', name: t('Alle Deals', 'All deals'), kind: 'table', sort: [{ column: 'close', direction: 'ascending' }] },
    { key: 'value', name: t('Nach Wert', 'By value'), kind: 'table', sort: [{ column: 'value', direction: 'descending' }], columns: ['company', 'deal', 'phase', 'value', 'currency', 'probability', 'owner'] },
  ],
  rows: DEALS.map(([company, deal, phase, value, close, owner, probability, next]) => ({
    company,
    phase,
    deal,
    value,
    currency: 'EUR',
    close,
    owner,
    probability: probability / 100,
    next,
  })),
  money: { amount: 'value', currency: 'currency' },
};

const PARTNERS: PipelineSeed = {
  key: 'partnerprogramm',
  name: t('Partnerprogramm', 'Partner programme'),
  tableName: t('Partner', 'Partners'),
  recordType: 'contact',
  sharing: 'team',
  owner: 'lena',
  columns: [
    { key: 'contact', name: t('Kontakt', 'Contact'), dataType: 'ENTITY', entity: 'CONTACT' },
    {
      key: 'status',
      name: t('Status', 'Status'),
      dataType: 'SELECT_STRING',
      options: [
        { key: 'asked', label: t('Angefragt', 'Asked'), color: 'gray' },
        { key: 'talks', label: t('Im Gespräch', 'In talks'), color: 'blue' },
        { key: 'active', label: t('Aktiv', 'Active'), color: 'green' },
        { key: 'paused', label: t('Pausiert', 'Paused'), color: 'orange' },
      ],
    },
    { key: 'referrals', name: t('Empfehlungen 2026', 'Referrals 2026'), dataType: 'NUMBER' },
    { key: 'commission', name: t('Provision', 'Commission'), dataType: 'NUMBER', percentage: true },
    { key: 'next', name: t('Nächster Termin', 'Next meeting'), dataType: 'DATE' },
    { key: 'note', name: t('Notiz', 'Note'), dataType: 'STRING' },
  ],
  views: [
    { key: 'board', name: t('Partner-Board', 'Partner board'), kind: 'board', groupBy: 'status', cardFields: ['referrals', 'next'] },
    { key: 'table', name: t('Alle Partner', 'All partners'), kind: 'table' },
  ],
  rows: [
    { contact: 'pichler:pichler', status: 'active', referrals: 4, commission: 0.1, next: 12, note: t('Empfiehlt Mandanten aus dem Mittelstand', 'Refers mid-sized clients') },
    { contact: 'pichler:hartl', status: 'talks', referrals: 1, commission: 0.1, next: 19, note: t('Workshop „NIS2 für KMU“ geplant', 'Planning a “NIS2 for SMEs” workshop') },
    { contact: 'moser:moser', status: 'asked', referrals: 0, commission: 0.08, next: 5, note: t('Interesse an Empfehlungen an Steuerkunden', 'Interested in referrals to tax clients') },
    { contact: 'rzsued:wolf', status: 'active', referrals: 2, commission: 0.05, next: 3, note: t('Gemeinsames Angebot Hosting in Deutschland', 'Joint offer: hosting in Germany') },
    { contact: 'rheintal-haustechnik:fend', status: 'paused', referrals: 1, commission: 0.05, next: 40, note: t('Referenzkundin, nach der Saison wieder ansprechen', 'Reference customer, follow up after the season') },
  ],
};

const RENEWALS: PipelineSeed = {
  key: 'verlaengerungen-2027',
  name: t('Verlängerungen 2027', 'Renewals 2027'),
  tableName: t('Verlängerungen', 'Renewals'),
  recordType: null,
  sharing: 'team',
  owner: 'jonas',
  columns: [
    { key: 'name', name: t('Vertrag', 'Contract'), dataType: 'STRING' },
    {
      key: 'stage',
      name: t('Phase', 'Stage'),
      dataType: 'SELECT_STRING',
      options: [
        { key: 'open', label: t('Offen', 'Open'), color: 'gray' },
        { key: 'contacted', label: t('Kontaktiert', 'Contacted'), color: 'blue' },
        { key: 'offer', label: t('Angebot', 'Offer'), color: 'purple' },
        { key: 'renewed', label: t('Verlängert', 'Renewed'), color: 'green' },
        { key: 'cancelled', label: t('Gekündigt', 'Cancelled'), color: 'red' },
      ],
    },
    { key: 'value', name: t('Vertragswert', 'Contract value'), dataType: 'NUMBER' },
    { key: 'currency', name: t('Währung', 'Currency'), dataType: 'SELECT_STRING', options: CURRENCIES },
    { key: 'end', name: t('Laufzeitende', 'Term ends'), dataType: 'DATE' },
    { key: 'owner', name: t('Verantwortlich', 'Owner'), dataType: 'ENTITY', entity: 'USER' },
  ],
  views: [
    { key: 'board', name: t('Verlängerungen', 'Renewals'), kind: 'board', groupBy: 'stage', cardFields: ['value', 'end', 'owner'] },
    { key: 'table', name: t('Liste', 'List'), kind: 'table', sort: [{ column: 'end', direction: 'ascending' }] },
  ],
  rows: [
    { name: t('Brauerei Kaltenbach – Business 45', 'Brauerei Kaltenbach – Business 45'), stage: 'open', value: 42_660, currency: 'EUR', end: 330, owner: 'jonas' },
    { name: t('Bäckerei Steinbauer – Business 10', 'Bäckerei Steinbauer – Business 10'), stage: 'offer', value: 9_480, currency: 'EUR', end: 31, owner: 'jonas' },
    { name: t('Rheintal Haustechnik – Business 24', 'Rheintal Haustechnik – Business 24'), stage: 'contacted', value: 22_752, currency: 'EUR', end: 64, owner: 'jonas' },
    { name: t('Kanzlei Pichler – Starter 8', 'Kanzlei Pichler – Starter 8'), stage: 'renewed', value: 2_784, currency: 'EUR', end: -10, owner: 'lena' },
    { name: t('Zirbenholz – Starter 5', 'Zirbenholz – Starter 5'), stage: 'cancelled', value: 1_740, currency: 'EUR', end: -45, owner: 'sophie' },
  ],
  money: { amount: 'value', currency: 'currency' },
  requirements: [{ stageColumn: 'stage', stage: 'renewed', required: ['value', 'end'] }],
};

export const PIPELINE_SEEDS: readonly PipelineSeed[] = [SALES, PARTNERS, RENEWALS];
