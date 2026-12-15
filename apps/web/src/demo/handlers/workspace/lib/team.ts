/**
 * The team around a person: colleagues from the Macro team (with a demo
 * presence) and the department's agents from the digital team. Feeds the
 * team bar and the island.
 */
import { runtimeWorldText } from '../../../seed/world/rewrite';
import { getDemoStore } from '../../../store/current';
import { teamMembers, teamOf, users } from '../../auth/model';
import { agentTeam, type PcAgent, type PcIssue, paperclip } from './paperclip';
import { type Persona, personaFuerNutzer } from './personas';
import { darf } from './rechte';
import { englisch } from './sprache';

export type Anwesenheit = 'da' | 'besprechung' | 'fokus' | 'weg';

export interface Kollege {
  id: string;
  name: string;
  titel: string;
  foto?: string;
  farbe: string;
  status: Anwesenheit;
  statusText?: string;
  /** Persona id when the person can sign in (every Macro person can) */
  personaId?: string;
  /** The Macro user id */
  userId?: string;
  abteilung?: string;
}

export interface Team {
  id: string;
  name: string;
  abteilung: string;
  /** Agent teams (agent metadata) that belong to this team */
  agentenTeams: string[];
  mitglieder: Kollege[];
}

export interface AgentKurz {
  id: string;
  name: string;
  titel: string;
  arbeitet: boolean;
  pausiert?: boolean;
  aufgabe?: string;
}

export interface TeamDaten {
  name: string;
  ich: string;
  mitglieder: Kollege[];
  agenten: AgentKurz[];
  chat: boolean;
  firmaEingerichtet: boolean;
}

/** Department → its team id and the agent teams that work for it. */
export const ABTEILUNGS_TEAMS: Record<
  string,
  { id: string; agentenTeams: string[] }
> = {
  Geschäftsführung: {
    id: 'gf',
    agentenTeams: ['Geschäftsführung', 'Finanzen'],
  },
  Vertrieb: { id: 'vertrieb', agentenTeams: ['Vertrieb', 'Service'] },
  Technik: { id: 'technik', agentenTeams: ['Technik', 'Wissen'] },
  Projekte: { id: 'projekte', agentenTeams: ['Projekte', 'Service'] },
  'Office / Verwaltung': {
    id: 'office',
    agentenTeams: ['Finanzen', 'Personal', 'Einkauf'],
  },
  Marketing: { id: 'marketing', agentenTeams: ['Marketing'] },
  IT: { id: 'it', agentenTeams: ['IT'] },
};

/** Demo presence per person (the original's presence comes from the chat server). */
const ANWESENHEIT: Record<
  string,
  { status: Anwesenheit; statusText?: string }
> = {
  lena: { status: 'besprechung', statusText: 'Kundentermin bis 11:00' },
  max: { status: 'da' },
  sophie: { status: 'weg', statusText: 'unterwegs – München' },
  jonas: { status: 'da' },
  anna: { status: 'fokus', statusText: 'Fokuszeit – Monatsabschluss' },
  lukas: { status: 'besprechung', statusText: 'Sprint-Planung' },
  katharina: { status: 'da' },
  david: { status: 'fokus', statusText: 'Fokuszeit bis 12:00' },
  elif: { status: 'da' },
  tobias: { status: 'besprechung', statusText: 'Support-Übergabe' },
  miriam: { status: 'da' },
  felix: { status: 'weg', statusText: 'Vorlesung' },
  clara: { status: 'da' },
};

export const ANWESENHEIT_TEXT: Record<Anwesenheit, string> = {
  da: 'verfügbar',
  besprechung: 'in Besprechung',
  fokus: 'Fokuszeit',
  weg: 'nicht da',
};

/** The status lines in the English world. */
const STATUS_EN: Record<string, string> = {
  'Kundentermin bis 11:00': 'Customer meeting until 11:00',
  'unterwegs – München': 'travelling – Munich',
  'Fokuszeit – Monatsabschluss': 'Focus time – month-end close',
  'Sprint-Planung': 'Sprint planning',
  'Fokuszeit bis 12:00': 'Focus time until 12:00',
  'Support-Übergabe': 'Support handover',
  Vorlesung: 'Lecture',
};

function statusZeile(text: string): string {
  return runtimeWorldText(englisch() ? (STATUS_EN[text] ?? text) : text);
}

function alsKollege(p: Persona): Kollege {
  const anwesenheit = ANWESENHEIT[p.id] ?? { status: 'da' as const };
  return {
    id: p.id,
    name: p.name,
    titel: p.titel,
    farbe: p.farbe,
    ...anwesenheit,
    statusText:
      anwesenheit.statusText === undefined
        ? undefined
        : statusZeile(anwesenheit.statusText),
    personaId: p.id,
    userId: p.userId,
    abteilung: p.abteilung,
  };
}

/** Everyone on the person's Macro team (no agents), the person included. */
export function alleKollegen(userId?: string): Kollege[] {
  const store = getDemoStore();
  const team = userId ? teamOf(store, userId) : undefined;
  const ids = team
    ? teamMembers(store)
        .list((m) => m.team_id === team.id)
        .map((m) => m.user_id)
    : users(store)
        .list()
        .map((u) => u.id);
  const personen: Kollege[] = [];
  for (const id of ids) {
    const user = users(store).get(id);
    if (!user || user.isAgent) continue;
    personen.push(alsKollege(personaFuerNutzer(user)));
  }
  return personen;
}

/** The person's colleagues: the Macro team without agents and without them, own department first. */
export function kollegen(p: Persona): Kollege[] {
  const andere = alleKollegen(p.userId).filter((k) => k.id !== p.id);
  const eigene = andere.filter(
    (k) => p.abteilung && k.abteilung === p.abteilung
  );
  return [...eigene, ...andere.filter((k) => !eigene.includes(k))];
}

/** The team of a person: their department and colleagues. */
export function teamFuer(p: Persona): Team {
  const t = ABTEILUNGS_TEAMS[p.abteilung];
  return {
    id: t?.id ?? 'team',
    name: p.abteilung || 'Team',
    abteilung: p.abteilung,
    agentenTeams: t?.agentenTeams ?? [],
    mitglieder: kollegen(p),
  };
}

/** A department's team with its members from the Macro team. */
export function teamVon(abteilung: string): Team | undefined {
  const t = ABTEILUNGS_TEAMS[abteilung];
  if (!t) return undefined;
  return {
    id: t.id,
    name: abteilung,
    abteilung,
    agentenTeams: t.agentenTeams,
    mitglieder: alleKollegen().filter((k) => k.abteilung === abteilung),
  };
}

export function kollegeById(id: string): Kollege | undefined {
  return alleKollegen().find((k) => k.id === id || k.userId === id);
}

/** No longer working: ended or not yet approved. Paused ones show (new agents start paused). */
const WEG = new Set(['terminated', 'pending_approval', 'archived']);

/** Agents of the team whose sandbox session runs, with its job; set by the sandbox area. */
type SandboxAktiv = (
  p: Persona,
  agentIds: ReadonlySet<string>
) => ReadonlyMap<string, string>;

let sandboxAktiv: SandboxAktiv | undefined;

/** The sandbox area tells the team which agents work in their sandbox. */
export function sandboxAktivAnbinden(aktiv: SandboxAktiv): void {
  sandboxAktiv = aktiv;
}

function passendeAgenten(p: Persona, team: Team): PcAgent[] {
  const pc = paperclip();
  const firma = pc.firma();
  if (!firma) return [];
  return pc
    .agenten(firma.id)
    .filter(
      (a) =>
        !WEG.has(a.status) &&
        (team.agentenTeams.includes(agentTeam(a)) ||
          (p.rolle === 'it-admin' && a.role === 'ceo'))
    );
}

/**
 * The team's agents as stored, without their sandbox state. The sandbox
 * reads this one: `teamAgenten` asks the sandbox in turn.
 */
export function teamAgentenRoh(p: Persona): PcAgent[] {
  return passendeAgenten(p, teamFuer(p));
}

function agentKurz(
  a: PcAgent,
  aufgaben: PcIssue[],
  imSandbox: ReadonlyMap<string, string> | undefined
): AgentKurz {
  const laufend = aufgaben.find(
    (i) => i.assigneeAgentId === a.id && i.status === 'in_progress'
  );
  const pausiert = a.status === 'paused';
  // A paused agent does not work, even if its sandbox scene still plays
  const sandboxJob = pausiert ? undefined : imSandbox?.get(a.id);
  const aufgabe = laufend?.title ?? sandboxJob;
  return {
    id: a.id,
    name: a.name,
    titel: a.title ?? a.name,
    arbeitet:
      Boolean(laufend) || a.status === 'running' || sandboxJob !== undefined,
    ...(pausiert ? { pausiert: true } : {}),
    ...(aufgabe ? { aufgabe } : {}),
  };
}

/**
 * Agents of the person's team (the IT also sees the CEO agent). An agent
 * working in its sandbox counts as working, so the island, the cockpit and
 * the team bar agree.
 */
export function teamAgenten(
  p: Persona,
  team: Team = teamFuer(p)
): { agenten: AgentKurz[]; roh: PcAgent[]; firmaId: string | null } {
  const firma = paperclip().firma();
  if (!firma) return { agenten: [], roh: [], firmaId: null };
  const passend = passendeAgenten(p, team);
  const aufgaben: PcIssue[] = paperclip().aufgaben(firma.id);
  const imSandbox =
    passend.length && sandboxAktiv
      ? sandboxAktiv(p, new Set(passend.map((a) => a.id)))
      : undefined;
  const agenten = passend.map((a) => agentKurz(a, aufgaben, imSandbox));
  return { agenten, roh: passend, firmaId: firma.id };
}

/** What the team bar shows. */
export function teamDaten(p: Persona): TeamDaten {
  const team = teamFuer(p);
  const { agenten, firmaId } = teamAgenten(p, team);
  return {
    name: team.name,
    ich: p.id,
    mitglieder: team.mitglieder,
    agenten,
    chat: darf(p, 'screen:chat'),
    firmaEingerichtet: Boolean(firmaId),
  };
}
