/**
 * Fills the demo with example data so more of the workspace and the island
 * shows: sets up the company with a full digital team (every department has
 * agents), lays out a working day of tasks (done since yesterday, in
 * progress, next), restarts the sandbox sessions, adds IT requests and
 * builds missing dashboards. Every company, customer and person is invented.
 */
import { DEMO_TEAM } from '../../../seed/world';
import { abteilungFuer, type Einstellungen } from './arbeitsplatz';
import { newId } from './id';
import { ANFRAGEN, type ItAnfrage } from './insel';
import {
  type EinrichtungsPlan,
  type PcActivity,
  type PcIssue,
  paperclip,
} from './paperclip';
import { type DemoState, LEER, PAPERCLIP_KEY } from './paperclip/demo';
import { type Persona, personaById } from './personas';
import { allePersonenMitRechten, screensVon } from './rechte';
import { readJson, updateJson, writeJson } from './store';
import { VORLAGEN } from './vorlagen';

/** The CEO agent's name (the same as the Macro team's agent teammate). */
export const CEO_NAME = 'CEO-Agent';

const vorlage = (id: string) => VORLAGEN.find((v) => v.id === id)!;

/** Who gets which agents: every department has at least one. */
const AGENTEN: {
  vorlage: string;
  name?: string;
  titel?: string;
  team?: string;
  aufgaben?: string;
  icon?: string;
}[] = [
  { vorlage: 'vertrieb' },
  { vorlage: 'service' },
  { vorlage: 'projekt' },
  {
    vorlage: 'wissen',
    team: 'Projekte',
    name: 'Protokoll-Agent',
    titel: 'Besprechungen',
    aufgaben:
      'Besprechungen mitschreiben, Beschlüsse und offene Punkte verteilen.',
    icon: 'file-text',
  },
  {
    vorlage: 'einkauf',
    team: 'Projekte',
    name: 'Beschaffungs-Agent',
    titel: 'Projekt-Einkauf',
    aufgaben:
      'Material für Nordlicht bestellen, Lieferzeiten im Blick behalten.',
  },
  { vorlage: 'wissen' },
  { vorlage: 'hr' },
  { vorlage: 'buchhaltung' },
  {
    vorlage: 'projekt',
    name: 'Release-Agent',
    titel: 'Entwicklung',
    team: 'Technik',
    aufgaben:
      'Release-Notizen schreiben, Support-Tickets einordnen, Tests anstoßen.',
    icon: 'code',
  },
  {
    vorlage: 'service',
    name: 'Marketing-Agent',
    titel: 'Kampagnen',
    team: 'Marketing',
    aufgaben:
      'Kampagnen auswerten, Leads vorqualifizieren, Newsletter vorbereiten.',
    icon: 'megaphone',
  },
  {
    vorlage: 'service',
    name: 'IT-Helpdesk-Agent',
    titel: 'IT-Support',
    team: 'IT',
    aufgaben:
      'Tickets vorsortieren, Zugänge vorbereiten, Lizenzen im Blick behalten.',
    icon: 'monitor',
  },
];

/** A working day per agent: [title, status, minutes since the last change] */
const TAG: Record<string, [string, string, number][]> = {
  'Vertriebs-Agent': [
    ['Angebot Polarwerk nachfassen', 'in_progress', 12],
    ['Kundenhistorie Hafenlogistik Berger für den Termin um 14:00', 'todo', 30],
    ['Pipeline-Bericht für Freitag vorbereiten', 'todo', 90],
    ['Neue Anfrage Pharma Kremstal qualifiziert', 'done', 140],
    ['Nachfass-Mails zu 5 offenen Angeboten verschickt', 'done', 380],
    ['CRM-Dubletten Molkerei Innviertel bereinigt', 'done', 720],
  ],
  'Service-Agent': [
    ['Antwortvorschläge für 4 Kundenanfragen', 'in_progress', 8],
    ['Reklamation Hafenlogistik Berger einordnen', 'todo', 50],
    ['Tickets der Nacht sortiert', 'done', 210],
    ['Rückruf-Liste für Sophie erstellt', 'done', 500],
  ],
  'Projekt-Agent': [
    ['Statusbericht Nordlicht aus den Notizen erstellen', 'in_progress', 15],
    ['Risiken mit Meilensteinen abgleichen', 'todo', 60],
    ['Abnahmetermin mit Tobias Schmid abstimmen', 'todo', 120],
    ['Meilenstein „Montage Halle 2“ aktualisiert', 'done', 260],
    ['Änderungsliste Konstruktion an Lukas geschickt', 'done', 640],
  ],
  'Protokoll-Agent': [
    ['Protokoll Jour fixe Nordlicht verteilt', 'done', 95],
    ['Offene Punkte aus der Lieferantenrunde nachverfolgen', 'todo', 200],
  ],
  'Beschaffungs-Agent': [
    ['Lieferzeiten Industrie-PCs nachfragen', 'in_progress', 25],
    ['3 Angebote für Schaltschränke verglichen', 'done', 330],
  ],
  'Wissens-Agent': [
    ['Neue Vorschläge im Brain vorsortieren', 'in_progress', 20],
    ['Dubletten im Bereich Allgemein gefunden (7)', 'done', 410],
    ['Wartungshandbuch Presse 3 aus Erichs Notizen gegliedert', 'done', 900],
  ],
  'HR-Agent': [
    ['Onboarding-Mappe für zwei Neueintritte aktualisieren', 'in_progress', 35],
    ['Wissensübergabe Erich Moser: Termine vorgeschlagen', 'done', 300],
  ],
  'Buchhaltungs-Agent': [
    ['Eingangsrechnungen Oktober abgleichen', 'todo', 75],
    ['Offene Posten > 30 Tage geprüft (12 Stück)', 'done', 460],
  ],
  'Release-Agent': [
    ['Release-Notizen Version 4.2 entwerfen', 'in_progress', 22],
    ['Regressionstests Kundenportal angestoßen', 'done', 280],
  ],
  'Marketing-Agent': [
    ['Messe-Leads Kältetechnik Wels vorqualifizieren', 'in_progress', 40],
    ['Newsletter November ausgewertet', 'done', 610],
  ],
  'IT-Helpdesk-Agent': [
    ['Zugang Lieferantenportal für Sophie vorbereiten', 'in_progress', 18],
    ['Lizenzen Microsoft 365 abgeglichen', 'done', 520],
  ],
  [CEO_NAME]: [['Wochenplan des digitalen Teams abgestimmt', 'done', 180]],
};

const vor = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

/** Builds a missing dashboard for a person; the dashboard area plugs this in. */
export type DashboardBauer = (p: Persona) => string | null;

let dashboardBauer: DashboardBauer | null = null;

export function dashboardBauerAnbinden(b: DashboardBauer): void {
  dashboardBauer = b;
}

export interface BefuellenErgebnis {
  agenten: number;
  aufgaben: number;
  anfragen: number;
  dashboards: string[];
}

/**
 * The demo's company as the set-up installation has it: the one set up, else
 * the demo world's team. The setup wizard starts from it too, so its fields
 * match what the rest of the demo shows.
 */
export function demoFirma(): {
  name: string;
  beschreibung: string;
  groesse: 50 | 100;
  teams: EinrichtungsPlan['teams'];
} {
  const alt = paperclip().firma();
  return {
    name: alt?.name || DEMO_TEAM.name,
    beschreibung: alt?.description || DEMO_TEAM.description.de,
    groesse: 50,
    teams: [
      { name: 'Geschäftsführung', personen: 2, kontingentEuro: 100 },
      { name: 'Vertrieb', personen: 2, kontingentEuro: 140 },
      { name: 'Projekte', personen: 2, kontingentEuro: 140 },
      { name: 'Technik', personen: 4, kontingentEuro: 120 },
      { name: 'Office / Verwaltung', personen: 2, kontingentEuro: 60 },
      { name: 'Marketing', personen: 1, kontingentEuro: 40 },
      { name: 'IT', personen: 1, kontingentEuro: 60 },
    ],
  };
}

export function demoBefuellen(): BefuellenErgebnis {
  const pc = paperclip();
  const { teams, ...firma } = demoFirma();

  const plan: EinrichtungsPlan = {
    firma: { ...firma, budgetMonatEuro: 900 },
    teams,
    ziele: [
      'Angebote schneller nachfassen',
      'Projekt Nordlicht termingerecht abnehmen',
      'Wissen der Ruheständler sichern',
    ],
    ceo: {
      name: CEO_NAME,
      auftrag:
        'Das digitale Team führen: Aufgaben verteilen, Budgets im Blick, Freigaben einholen.',
      budgetEuro: 80,
    },
    agenten: AGENTEN.map((a) => {
      const v = vorlage(a.vorlage);
      return {
        vorlage: v.id,
        name: a.name ?? v.name,
        rolle: v.rolle,
        titel: a.titel ?? v.titel,
        icon: a.icon ?? v.icon,
        aufgaben: a.aufgaben ?? v.aufgaben,
        budgetEuro: v.budgetEuro,
        team: a.team ?? v.team,
      };
    }),
    konnektoren: ['crm', 'mail', 'kalender', 'dms', 'erp', 'brain'],
    freigabe: {
      neueAgentenBrauchenFreigabe: true,
      rabattGrenzeProzent: 5,
      freigeber: ['max'],
      hardwareKey: false,
    },
  };
  pc.einrichten(plan);

  // A working day instead of the starting tasks: done since yesterday, in progress, next
  let anzahl = 0;
  updateJson<DemoState>(PAPERCLIP_KEY, LEER, (s) => {
    const prefix = s.aufgaben[0]?.identifier?.split('-')[0] || 'AGT';
    const aufgaben: PcIssue[] = [];
    const aktivitaet: PcActivity[] = s.aktivitaet.filter(
      (a) => !a.action.startsWith('issue.')
    );
    let n = 1;
    for (const a of s.agenten) {
      for (const [titel, status, min] of TAG[a.name] ?? []) {
        aufgaben.push({
          id: newId('i_'),
          identifier: `${prefix}-${n++}`,
          title: titel,
          status,
          priority: status === 'in_progress' ? 'high' : 'medium',
          assigneeAgentId: a.id,
          createdAt: vor(min + 240),
          updatedAt: vor(min),
        });
        if (status === 'done') {
          aktivitaet.push({
            id: newId('a_'),
            action: 'issue.completed',
            actorType: 'agent',
            actorId: a.id,
            agentId: a.id,
            details: { title: titel },
            createdAt: vor(min),
          });
        }
      }
      // Whoever has something in progress is running
      if ((TAG[a.name] ?? []).some(([, st]) => st === 'in_progress'))
        a.status = 'running';
      else if (a.status === 'running') a.status = 'active';
    }
    anzahl = aufgaben.length;
    s.aufgaben = aufgaben.sort((x, y) =>
      (y.updatedAt ?? '').localeCompare(x.updatedAt ?? '')
    );
    s.aktivitaet = aktivitaet
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
      .slice(0, 60);
    return s;
  });

  // Restart the sandbox sessions (staggered; one soon reaches an approval step)
  writeJson('sandbox', { sitzungen: {} });

  // IT requests: two open, one done (Sophie sees "IT has done it" on the island)
  const von = (id: string) => {
    const p = personaById(id)!;
    return { id: p.id, name: p.name, abteilung: p.abteilung };
  };
  const it = personaById('max')!;
  const anfragen: ItAnfrage[] = [
    {
      id: newId('anf-'),
      von: von('jonas'),
      text: 'Teams-Raum für die Nordlicht-Abnahme mit dem Kunden freischalten (externe Gäste)',
      wann: vor(40),
      status: 'offen',
    },
    {
      id: newId('anf-'),
      von: von('sophie'),
      text: 'Zugang zum Lieferantenportal von Pharma Kremstal',
      wann: vor(95),
      status: 'offen',
    },
    {
      id: newId('anf-'),
      von: von('sophie'),
      text: 'Zweiten Bildschirm fürs Homeoffice bestellen',
      wann: vor(1500),
      status: 'erledigt',
      erledigtVon: it.name,
    },
  ];
  writeJson<ItAnfrage[]>(ANFRAGEN, anfragen);

  // Build missing dashboards (existing ones stay untouched)
  const dashboards: string[] = [];
  for (const p of allePersonenMitRechten()) {
    if (!screensVon(p).includes('dashboard')) continue;
    const d = readJson<{ programm: string | null; versionen: unknown[] }>(
      `dashboard-${p.id}`,
      { programm: null, versionen: [] }
    );
    const programm = d.programm ? null : (dashboardBauer?.(p) ?? null);
    if (programm) {
      writeJson(`dashboard-${p.id}`, { programm, versionen: [] });
      dashboards.push(p.id);
    }
    updateJson<Einstellungen>(`arbeitsplatz-${p.id}`, {}, (e) => ({
      abteilung: e.abteilung ?? abteilungFuer(p.abteilung),
      arbeitsweise: e.arbeitsweise ?? 'beides',
    }));
  }

  return {
    agenten: plan.agenten.length + 1,
    aufgaben: anzahl,
    anfragen: anfragen.length,
    dashboards,
  };
}
