/**
 * The people of the workspace, built from the Macro demo team: who someone
 * is (role, department, groups) follows from their Macro person. Groups
 * steer everything: which departments and projects someone sees in the
 * brain, whether they may open the IT level and whether they may approve
 * knowledge.
 */

import {
  DEMO_NEW_HIRE,
  DEMO_PACK,
  DEMO_PEOPLE,
  type DemoGroupKey,
  type DemoPerson,
  findDemoPerson,
} from '../../../seed/world';
import type { DemoUserRow } from '../../auth/model';
import type { Recht } from './rechte-typen';
import type { SeitenId } from './screens';

export type Rolle = 'it-admin' | 'mitarbeiter' | 'hr' | 'ausscheidend';

export interface Persona {
  /** The Macro person's seed key (`lena`, `max` …), else the Macro user id. */
  id: string;
  /** The Macro user id (`macro|…`). */
  userId: string;
  name: string;
  vorname: string;
  titel: string;
  abteilung: string;
  rolle: Rolle;
  /** Identity-provider groups (data areas) */
  gruppen: string[];
  farbe: string;
  beschreibung: string;
  /** Effective rights from the rights groups, set by the session (`rechte.ts`) */
  rechte?: Recht[];
  rechtegruppen?: string[];
}

/** Department per Macro group, with its group key (data area). */
export const ABTEILUNGEN: Record<
  DemoGroupKey,
  { abteilung: string; gruppe: string }
> = {
  management: { abteilung: 'Geschäftsführung', gruppe: 'gf' },
  sales: { abteilung: 'Vertrieb', gruppe: 'vertrieb' },
  product: { abteilung: 'Technik', gruppe: 'technik' },
  success: { abteilung: 'Projekte', gruppe: 'projekte' },
  finance: { abteilung: 'Office / Verwaltung', gruppe: 'office' },
  people: { abteilung: 'Office / Verwaltung', gruppe: 'office' },
  marketing: { abteilung: 'Marketing', gruppe: 'marketing' },
};

/** The IT admin: richtet den Arbeitsplatz ein, Ebene 2 und eigener Arbeitsplatz. */
export const IT_ADMIN_KEY = 'max';

const FARBEN = [
  '#3e4859',
  '#e8961e',
  '#2f6db3',
  '#1d7a52',
  '#9e6614',
  '#8a4f9e',
] as const;

/** Project groups and descriptions per person; the rest follows the department. */
const EXTRA: Record<string, { projekte: string[]; beschreibung: string }> = {
  lena: {
    projekte: ['nordlicht', 'polarwerk'],
    beschreibung:
      'Führt die Firma. Sieht Geschäftsführung, beide Projekte und Allgemeines.',
  },
  max: {
    projekte: [],
    beschreibung:
      'Richtet den Arbeitsplatz ein, führt das digitale Team und gibt frei.',
  },
  sophie: {
    projekte: ['polarwerk'],
    beschreibung:
      'Angebote, Kunden, Pipeline. Sieht den Vertrieb und ihr Projekt Polarwerk.',
  },
  jonas: {
    projekte: ['nordlicht', 'polarwerk'],
    beschreibung:
      'Leitet Projekt Nordlicht und plant Polarwerk. Sieht seine Abteilung, seine Projekte und Allgemeines.',
  },
  tobias: {
    projekte: ['nordlicht'],
    beschreibung:
      'Support und Inbetriebnahme. Arbeitet im Projekt Nordlicht mit.',
  },
  lukas: {
    projekte: ['nordlicht'],
    beschreibung: 'Plant das Produkt und betreut die Technik für Nordlicht.',
  },
  david: {
    projekte: ['nordlicht'],
    beschreibung: 'Integration & Daten. Baut die Schnittstellen für Nordlicht.',
  },
  anna: {
    projekte: [],
    beschreibung:
      'Rechnungen, Zahlungen, Monatsabschluss. Prüft Lieferscheine.',
  },
  miriam: {
    projekte: [],
    beschreibung: 'Personal und Recruiting. Begleitet Neueintritte.',
  },
  katharina: {
    projekte: [],
    beschreibung: 'Kampagnen, Leads und Anfragen.',
  },
  elif: {
    projekte: [],
    beschreibung: 'Gestaltet die Oberflächen des Produkts.',
  },
  felix: {
    projekte: [],
    beschreibung: 'Werkstudent – Daten und Auswertungen.',
  },
  clara: { projekte: [], beschreibung: 'Neu im Vertrieb.' },
};

function aufbauen(person: DemoPerson, index: number): Persona {
  const extra = EXTRA[person.key];
  const farbe = FARBEN[index % FARBEN.length]!;
  if (person.key === IT_ADMIN_KEY) {
    return {
      id: person.key,
      userId: person.userId,
      name: person.name,
      vorname: person.firstName,
      titel: person.role.de,
      abteilung: 'IT',
      rolle: 'it-admin',
      gruppen: ['it', 'vertrieb', 'nordlicht', 'alle'],
      farbe,
      beschreibung: DEMO_PACK.blurbs?.[person.key] ?? extra?.beschreibung ?? '',
    };
  }
  const gruppe = person.groups[0];
  const abteilung = gruppe ? ABTEILUNGEN[gruppe] : undefined;
  return {
    id: person.key,
    userId: person.userId,
    name: person.name,
    vorname: person.firstName,
    titel: person.role.de,
    abteilung: abteilung?.abteilung ?? '',
    rolle: 'mitarbeiter',
    gruppen: [
      ...(abteilung ? [abteilung.gruppe] : []),
      ...(extra?.projekte ?? []),
      'alle',
    ],
    farbe,
    beschreibung: DEMO_PACK.blurbs?.[person.key] ?? extra?.beschreibung ?? '',
  };
}

/** Every Macro demo person (and the new hire) as a persona. */
export const PERSONAS: Persona[] = [...DEMO_PEOPLE, DEMO_NEW_HIRE].map(
  aufbauen
);

export function personaById(
  id: string | undefined | null
): Persona | undefined {
  return PERSONAS.find((p) => p.id === id || p.userId === id);
}

/**
 * The persona of a Macro user: a known person, or a new account as an
 * employee without department (dashboard, communication and brain only).
 */
export function personaFuerNutzer(user: DemoUserRow): Persona {
  const person = findDemoPerson(user.id);
  const bekannt = person ? personaById(person.key) : undefined;
  if (bekannt) return bekannt;
  const name = `${user.firstName} ${user.lastName}`.trim() || user.email;
  return {
    id: user.id,
    userId: user.id,
    name,
    vorname: user.firstName || name,
    titel: 'Mitarbeiter:in',
    abteilung: '',
    rolle: 'mitarbeiter',
    gruppen: ['alle'],
    farbe: FARBEN[0],
    beschreibung: '',
  };
}

export function initialen(name: string) {
  return name
    .split(/\s+/)
    .map((t) => t[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/** Start page per role (shell page id). */
export function startseite(p: Persona): SeitenId {
  return p.rolle === 'it-admin' ? 'overview' : 'dashboard';
}
