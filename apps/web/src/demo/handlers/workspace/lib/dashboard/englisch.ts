/**
 * The dashboard generator's German titles in English, for the English world
 * (`../sprache.ts`): the tiles' captions and column heads, the chips and the
 * departments. The data in the tiles stays as the demo has it.
 */
export const DASHBOARD_EN: Readonly<Record<string, string>> = {
  // Chips (labels of the blocks)
  'Meine Termine heute': 'My appointments today',
  'Meine Aufgaben': 'My tasks',
  'Was ich freigeben muss': 'What I have to approve',
  'Gewichtete Pipeline': 'Weighted pipeline',
  'Volumen je Kunde': 'Volume per customer',
  'Pipeline als Tabelle': 'Pipeline as a table',
  'Pipeline-Anteile': 'Pipeline shares',
  'Umsatz gegen Plan': 'Revenue against plan',
  'Service-Tickets': 'Service tickets',
  'Projektstand Nordlicht': 'Nordlicht project status',
  Projektbudget: 'Project budget',
  Meilensteine: 'Milestones',
  Risiken: 'Risks',
  Wissenssuche: 'Knowledge search',
  'Neu im Brain': 'New in the brain',
  'Digitales Team': 'Digital team',
  Wissensübergaben: 'Knowledge handovers',
  Kampagnen: 'Campaigns',
  'Neue Leads': 'New leads',
  Posteingang: 'Inbox',
  'Offene Rechnungen': 'Open invoices',
  'Störungen & Wartung': 'Faults & maintenance',
  // Tiles
  Heute: 'Today',
  'Offene Freigaben': 'Open approvals',
  'Wissen, das auf dich wartet': 'Knowledge waiting for you',
  'Wissen, das auf Sie wartet': 'Knowledge waiting for you',
  'Freigaben, die auf Sie warten': 'Approvals waiting for you',
  'Nichts offen': 'Nothing open',
  ' % vom Ziel (': '% of target (€',
  ' Mio €)': 'm)',
  'Ziel Q4: ': 'Target Q4: €',
  ' Mio €': 'm',
  Pipeline: 'Pipeline',
  'Pipeline nach Kunde': 'Pipeline by customer',
  'Umsatz 2026': 'Revenue 2026',
  'Umsatz vs. Plan': 'Revenue vs. plan',
  'Pipeline Volumen je Kunde': 'Pipeline volume per customer',
  'Offene Tickets': 'Open tickets',
  'Nordlicht – Fortschritt': 'Nordlicht – progress',
  'Budget verbraucht': 'Budget used',
  'von 1,2 Mio €': 'of €1.2m',
  'Im Brain nachsehen': 'Look it up in the brain',
  'Agenten – Ausgaben diesen Monat': 'Agents – spend this month',
  'Neue Leads diese Woche': 'New leads this week',
  'aus allen Kampagnen': 'from all campaigns',
  'Mio €': '€m',
  Kunde: 'Customer',
  Thema: 'Topic',
  Volumen: 'Volume',
  Phase: 'Stage',
  Wahrscheinlichkeit: 'Probability',
  Chance: 'Chance',
  Person: 'Person',
  Rolle: 'Role',
  Abdeckung: 'Coverage',
  Gespräche: 'Conversations',
  Austritt: 'Leaving',
  Kampagne: 'Campaign',
  Kanal: 'Channel',
  Leads: 'Leads',
  Status: 'Status',
  Betrag: 'Amount',
  Fällig: 'Due',
  // Greeting and subtitle
  'Ihr Tag auf einen Blick – gebaut aus Ihren Wünschen':
    'Your day at a glance – built from your wishes',
  Plan: 'Plan',
};

/** The departments' names and what they show, in English. */
export const ABTEILUNG_EN: Readonly<
  Record<string, { label: string; beschreibung: string }>
> = {
  vertrieb: { label: 'Sales', beschreibung: 'Pipeline, offers, revenue' },
  marketing: {
    label: 'Marketing',
    beschreibung: 'Campaigns, leads, enquiries',
  },
  office: {
    label: 'Office / Administration',
    beschreibung: 'Inbox, invoices, appointments',
  },
  projekte: {
    label: 'Projects',
    beschreibung: 'Progress, milestones, risks',
  },
  technik: {
    label: 'Technology / Production',
    beschreibung: 'Faults, maintenance, knowledge',
  },
  gf: {
    label: 'Management',
    beschreibung: 'Revenue, pipeline, projects, agents',
  },
};
