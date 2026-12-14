/**
 * The island: the digital team at the top of the team bar. Rest → active →
 * message. Its data, limited to what the person may see (own team;
 * approvals by right). The sandbox, brain and workshop areas plug their
 * parts in with `inselAnbinden`.
 */
import { anAgentDelegieren } from './delegation';
import { newId } from './id';
import { bestePassung } from './llm';
import { type PcIssue, paperclip } from './paperclip';
import type { Persona } from './personas';
import { darf } from './rechte';
import type { SeitenId } from './screens';
import { readJson, updateJson } from './store';
import { teamAgenten, teamFuer } from './team';

/** `link` is the shell's page id the entry opens. */
export type Wartet =
  | { art: 'sandbox'; id: string; agent: string; text: string }
  | { art: 'wissen'; anzahl: number; link: SeitenId }
  | { art: 'abnahme'; anzahl: number; link: SeitenId }
  | { art: 'paperclip'; anzahl: number; link: SeitenId }
  | { art: 'anfrage'; id: string; von: string; text: string; wann: string };

export type InselLaufend = {
  agent: string;
  aufgabe: string;
  schritt?: string;
  fortschritt?: number;
} | null;

export interface InselStand {
  firma: boolean;
  agenten: {
    id: string;
    name: string;
    arbeitet: boolean;
    pausiert?: boolean;
    aufgabe?: string;
  }[];
  /** What runs most visibly (a sandbox with progress, else a task in progress) */
  laufend: InselLaufend;
  wartet: Wartet[];
  naechste: { id: string; titel: string; agent: string; status: string }[];
  erledigt: { id: string; titel: string; agent: string; wann: string }[];
  /** Own requests to the IT (for the "done" feedback) */
  meineAnfragen: {
    id: string;
    text: string;
    status: 'offen' | 'erledigt';
    erledigtVon?: string;
  }[];
  istIT: boolean;
}

export interface ItAnfrage {
  id: string;
  von: { id: string; name: string; abteilung: string };
  text: string;
  wann: string;
  status: 'offen' | 'erledigt';
  erledigtVon?: string;
}

export const ANFRAGEN = 'it-anfragen';

/** Parts other areas contribute; `agentIds` are the agents of the person's team. */
export interface InselAnbindung {
  sandbox: {
    /** The team's running sandbox session, if any */
    laufend(p: Persona, agentIds: ReadonlySet<string>): InselLaufend;
    /** Agents of the team whose sandbox session is running, with their job */
    aktiv(p: Persona, agentIds: ReadonlySet<string>): Map<string, string>;
    /** Sandbox steps waiting for this person's approval */
    wartet(p: Persona, agentIds: ReadonlySet<string>): Wartet[];
    aktion(p: Persona, sitzung: string, aktion: 'freigeben' | 'ablehnen'): void;
  };
  /** Open knowledge proposals this person may approve */
  wissenFreigaben(p: Persona): number;
  /** Built agents waiting for this person's acceptance */
  abnahmen(p: Persona): number;
}

/** Fallback: workshop entries with status `zur-abnahme` by someone else. */
function abnahmenAusSpeicher(p: Persona): number {
  const m = readJson<{
    eintraege: { status: string; autor?: { id: string } }[];
  }>('manufaktur', { eintraege: [] });
  return m.eintraege.filter(
    (e) => e.status === 'zur-abnahme' && e.autor?.id !== p.id
  ).length;
}

let anbindung: Partial<InselAnbindung> = {};

export function inselAnbinden(teil: Partial<InselAnbindung>): void {
  anbindung = { ...anbindung, ...teil };
}

const zeit = (i: PcIssue) => i.updatedAt ?? i.createdAt;

/** Who may approve sandbox steps: the IT or whoever sees the cockpit. */
export function darfSandboxFreigeben(p: Persona): boolean {
  return p.rolle === 'it-admin' || darf(p, 'screen:lage');
}

/** An agent working in its sandbox works, even without a task in progress. */
function mitSandbox(
  agenten: InselStand['agenten'],
  p: Persona,
  ids: ReadonlySet<string>
): InselStand['agenten'] {
  // No agents without a company: then the sandbox is not asked at all
  if (!agenten.length) return agenten;
  const imSandbox = anbindung.sandbox?.aktiv(p, ids);
  if (!imSandbox) return agenten;
  return agenten.map((a) => {
    const job = imSandbox.get(a.id);
    if (a.arbeitet || job === undefined) return a;
    return { ...a, arbeitet: true, aufgabe: a.aufgabe ?? job };
  });
}

export function inselStand(p: Persona): InselStand {
  const pc = paperclip();
  const firma = pc.firma();
  const team = teamFuer(p);
  const { agenten, roh } = teamAgenten(p, team);
  const ids: ReadonlySet<string> = new Set(roh.map((a) => a.id));
  const name = (id: string | null) =>
    roh.find((a) => a.id === id)?.name ?? 'Agent';
  const istIT = p.rolle === 'it-admin';

  const aufgaben = firma ? pc.aufgaben(firma.id) : [];
  const teamAufgaben = aufgaben.filter(
    (a) => a.assigneeAgentId && ids.has(a.assigneeAgentId)
  );

  let laufend: InselLaufend =
    (firma && anbindung.sandbox?.laufend(p, ids)) || null;
  if (!laufend) {
    const t = teamAufgaben.find((a) => a.status === 'in_progress');
    if (t) laufend = { agent: name(t.assigneeAgentId), aufgabe: t.title };
  }

  // What waits for this person: the same rules as in the cockpit
  const wartet: Wartet[] = [];
  if (firma && anbindung.sandbox && darfSandboxFreigeben(p)) {
    wartet.push(...anbindung.sandbox.wartet(p, ids));
  }
  const wissen = anbindung.wissenFreigaben?.(p) ?? 0;
  if (wissen)
    wartet.push({ art: 'wissen', anzahl: wissen, link: 'brain-approvals' });
  if (darf(p, 'agenten:abnehmen')) {
    const n = (anbindung.abnahmen ?? abnahmenAusSpeicher)(p);
    if (n) wartet.push({ art: 'abnahme', anzahl: n, link: 'workshop' });
  }
  const anfragen = readJson<ItAnfrage[]>(ANFRAGEN, []);
  const meineAnfragen = anfragen
    .filter((a) => a.von.id === p.id)
    .slice(0, 10)
    .map((a) => ({
      id: a.id,
      text: a.text,
      status: a.status,
      ...(a.erledigtVon ? { erledigtVon: a.erledigtVon } : {}),
    }));
  if (istIT) {
    if (firma) {
      const n = pc
        .freigaben(firma.id)
        .filter((f) => f.status === 'pending').length;
      if (n) wartet.push({ art: 'paperclip', anzahl: n, link: 'approvals' });
    }
    for (const a of anfragen.filter((x) => x.status === 'offen').slice(0, 5)) {
      wartet.push({
        art: 'anfrage',
        id: a.id,
        von: a.von.name,
        text: a.text,
        wann: a.wann,
      });
    }
  }

  const offen = new Set([
    'todo',
    'in_progress',
    'in_review',
    'blocked',
    'backlog',
  ]);
  const zuerstInArbeit = (a: PcIssue) => (a.status === 'in_progress' ? -1 : 0);
  const naechste = teamAufgaben
    .filter((a) => offen.has(a.status))
    .sort(
      (a, b) =>
        zuerstInArbeit(a) - zuerstInArbeit(b) || zeit(a).localeCompare(zeit(b))
    )
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      titel: a.title,
      agent: name(a.assigneeAgentId),
      status: a.status,
    }));
  const erledigt = teamAufgaben
    .filter((a) => a.status === 'done')
    .sort((a, b) => zeit(b).localeCompare(zeit(a)))
    .slice(0, 8)
    .map((a) => ({
      id: a.id,
      titel: a.title,
      agent: name(a.assigneeAgentId),
      wann: zeit(a),
    }));

  const agentenStand = mitSandbox(agenten, p, ids);

  return {
    firma: Boolean(firma),
    agenten: agentenStand,
    laufend,
    wartet,
    naechste,
    erledigt,
    meineAnfragen,
    istIT,
  };
}

/** "The assistant distributes": the team agent whose job fits best (keywords, else the first). */
function passenderAgent(
  p: Persona,
  text: string
): { id: string; name: string } | null {
  const { roh } = teamAgenten(p);
  const kandidaten = roh.filter((a) => a.role !== 'ceo');
  const a = bestePassung(
    text,
    kandidaten,
    (k) => `${k.name} ${k.title ?? ''} ${k.capabilities ?? ''}`
  );
  return a ? { id: a.id, name: a.name } : null;
}

/**
 * Delegates from the island: `ziel` is `it` (a request to the IT),
 * `assistent` (the assistant picks a team agent) or an agent id.
 */
export function inselDelegieren(
  p: Persona,
  ziel: string,
  text: string
): { meldung: string } {
  const t = text.trim().slice(0, 300);
  if (!t)
    throw new Error('Bitte beschreiben Sie kurz, was erledigt werden soll.');
  if (ziel === 'it') {
    const anfrage: ItAnfrage = {
      id: newId('anf-'),
      von: { id: p.id, name: p.name, abteilung: p.abteilung },
      text: t,
      wann: new Date().toISOString(),
      status: 'offen',
    };
    updateJson<ItAnfrage[]>(ANFRAGEN, [], (l) => [anfrage, ...l].slice(0, 100));
    return { meldung: 'An die IT geschickt – Sie bekommen Bescheid.' };
  }
  if (ziel === 'assistent') {
    const a = passenderAgent(p, t);
    if (!a)
      throw new Error(
        'Ihrem Team sind noch keine Agenten zugeordnet – schicken Sie es an die IT.'
      );
    const r = anAgentDelegieren(p, a.id, t);
    return {
      meldung: `Der Assistent hat es an ${a.name} gegeben. ${r.meldung}`,
    };
  }
  return { meldung: anAgentDelegieren(p, ziel, t).meldung };
}

export function anfrageErledigt(p: Persona, id: string): void {
  if (p.rolle !== 'it-admin') throw new Error('Nur die IT');
  let gefunden = false;
  updateJson<ItAnfrage[]>(ANFRAGEN, [], (l) =>
    l.map((a) => {
      if (a.id !== id) return a;
      gefunden = true;
      return { ...a, status: 'erledigt', erledigtVon: p.name };
    })
  );
  if (!gefunden) throw new Error('Diese Anfrage gibt es nicht (mehr).');
}

/** Approves or rejects a sandbox step from the island. */
export function inselSandboxAktion(
  p: Persona,
  sitzung: string,
  aktion: 'freigeben' | 'ablehnen'
): void {
  if (!darfSandboxFreigeben(p))
    throw new Error('Das darf nur, wer das Admin-Cockpit sieht.');
  if (!anbindung.sandbox)
    throw new Error('Diese Sitzung gibt es nicht (mehr).');
  anbindung.sandbox.aktion(p, sitzung, aktion);
}
