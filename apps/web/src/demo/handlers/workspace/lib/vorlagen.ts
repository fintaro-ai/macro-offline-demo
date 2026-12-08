import type { AgentRolle } from './paperclip/types';

/** Agent templates for setup (onboarding 1), like the orchestrator's team templates. */
export interface AgentVorlage {
  id: string;
  name: string;
  rolle: AgentRolle;
  titel: string;
  icon: string;
  team: string;
  aufgaben: string;
  budgetEuro: number;
  konnektoren: string[];
  stichworte: string[];
}

export const VORLAGEN: AgentVorlage[] = [
  {
    id: 'vertrieb',
    name: 'Vertriebs-Agent',
    rolle: 'general',
    titel: 'Vertrieb',
    icon: 'target',
    team: 'Vertrieb',
    aufgaben:
      'Angebote nachfassen, Pipeline pflegen, Kundenhistorie vor Terminen zusammenfassen.',
    budgetEuro: 60,
    konnektoren: ['crm', 'mail', 'kalender'],
    stichworte: ['vertrieb', 'angebot', 'kunde', 'verkauf', 'pipeline', 'lead'],
  },
  {
    id: 'service',
    name: 'Service-Agent',
    rolle: 'general',
    titel: 'Kundenservice',
    icon: 'message-square',
    team: 'Service',
    aufgaben:
      'Anfragen sortieren, Antworten vorschlagen, Tickets an die richtige Person geben.',
    budgetEuro: 50,
    konnektoren: ['mail', 'telefon'],
    stichworte: [
      'service',
      'support',
      'ticket',
      'anfrage',
      'kunde',
      'reklamation',
    ],
  },
  {
    id: 'buchhaltung',
    name: 'Buchhaltungs-Agent',
    rolle: 'cfo',
    titel: 'Finanzen',
    icon: 'database',
    team: 'Finanzen',
    aufgaben:
      'Offene Posten überwachen, Rechnungen abgleichen, Monatszahlen aufbereiten.',
    budgetEuro: 40,
    konnektoren: ['erp', 'dms'],
    stichworte: [
      'rechnung',
      'buchhaltung',
      'finanzen',
      'zahlung',
      'liquiditaet',
      'controlling',
    ],
  },
  {
    id: 'projekt',
    name: 'Projekt-Agent',
    rolle: 'pm',
    titel: 'Projektsteuerung',
    icon: 'radar',
    team: 'Projekte',
    aufgaben:
      'Statusberichte aus Notizen erstellen, Meilensteine und Risiken im Blick behalten.',
    budgetEuro: 50,
    konnektoren: ['dms', 'kalender'],
    stichworte: [
      'projekt',
      'meilenstein',
      'termin',
      'planung',
      'bau',
      'umsetzung',
    ],
  },
  {
    id: 'wissen',
    name: 'Wissens-Agent',
    rolle: 'researcher',
    titel: 'Second Brain',
    icon: 'brain',
    team: 'Wissen',
    aufgaben:
      'Vorschläge fürs Brain vorsortieren, Widersprüche und Dubletten finden.',
    budgetEuro: 30,
    konnektoren: ['brain'],
    stichworte: ['wissen', 'dokumentation', 'brain', 'handbuch'],
  },
  {
    id: 'hr',
    name: 'HR-Agent',
    rolle: 'general',
    titel: 'Personal',
    icon: 'heart',
    team: 'Personal',
    aufgaben:
      'Onboarding-Unterlagen pflegen, Wissensübergaben begleiten, Fragen zu Regelungen beantworten.',
    budgetEuro: 30,
    konnektoren: ['dms'],
    stichworte: [
      'personal',
      'hr',
      'mitarbeiter',
      'onboarding',
      'offboarding',
      'urlaub',
    ],
  },
  {
    id: 'einkauf',
    name: 'Einkaufs-Agent',
    rolle: 'general',
    titel: 'Einkauf',
    icon: 'package',
    team: 'Einkauf',
    aufgaben:
      'Lieferzeiten und Preise nachfragen, Bestellvorschläge erstellen.',
    budgetEuro: 40,
    konnektoren: ['erp', 'mail'],
    stichworte: ['einkauf', 'lieferant', 'bestellung', 'material', 'lager'],
  },
];

export const KONNEKTOREN = [
  { id: 'mail', name: 'E-Mail', text: 'Microsoft 365 oder IMAP' },
  {
    id: 'kalender',
    name: 'Kalender',
    text: 'Termine lesen, Vorschläge machen',
  },
  { id: 'crm', name: 'CRM', text: 'Kunden, Kontakte, Angebote' },
  { id: 'erp', name: 'ERP', text: 'Aufträge, Rechnungen, Lager' },
  { id: 'dms', name: 'Dokumente', text: 'Ablage, Verträge, Pläne' },
  { id: 'telefon', name: 'Telefonie', text: 'Anrufnotizen, Rückrufe' },
  { id: 'chat', name: 'Teams / Slack', text: 'über Matrix-Brücke' },
  { id: 'brain', name: 'Second Brain', text: 'immer dabei', fix: true },
] as const;

export const ZIEL_VORSCHLAEGE = [
  'Angebote innerhalb von 48 Stunden beantworten',
  'Wissen von ausscheidenden Mitarbeitenden sichern',
  'Kundenanfragen am selben Tag beantworten',
  'Monatsabschluss in 3 Tagen statt 8',
  'Projektstatus jeden Freitag automatisch',
  'Offene Posten über 30 Tage halbieren',
];

/** Keyword choice (the demo has no language model). */
export function vorlagenFuer(text: string): string[] {
  const t = text.toLowerCase();
  const treffer = VORLAGEN.filter((v) =>
    v.stichworte.some((s) => t.includes(s))
  ).map((v) => v.id);
  const basis = ['vertrieb', 'service', 'wissen'];
  return [...new Set([...treffer, ...basis])].slice(0, 5);
}
