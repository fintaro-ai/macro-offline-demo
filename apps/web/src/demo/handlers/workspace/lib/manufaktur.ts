/**
 * Workshop: people with the right to build describe an agent or skill in
 * their own words, test it with a trial run and hand it over for acceptance.
 * Accepting is for whoever has the right `agenten:abnehmen`, never the
 * builder. An accepted agent is hired into the digital team (through a
 * hire approval); an accepted skill joins the company's skill set.
 * The demo has no language model: the trial run is a rule-based plan.
 */
import type {
  Trigger,
  WorkshopEntry,
} from '@app/features/workspace-shell/components/work/model/workshop';
import { newId } from './id';
import { paperclip } from './paperclip';
import type { Persona } from './personas';
import { darf } from './rechte';
import { readJson, updateJson } from './store';
import { teamVon } from './team';
import { werkzeugeFuer, werkzeugLabel } from './werkzeuge';

type Stored = { eintraege: WorkshopEntry[] };
const KEY = 'manufaktur';
const EMPTY: Stored = { eintraege: [] };
const today = () => new Date().toISOString();

export const AUSLOESER_TEXT: Record<Trigger, string> = {
  'auf-zuruf': 'auf Zuruf (Chat, Aufgabe)',
  taeglich: 'täglich um 7:00',
  'bei-eingang': 'bei neuer E-Mail/neuem Dokument',
};
const TRIGGERS: Trigger[] = ['auf-zuruf', 'taeglich', 'bei-eingang'];

const LOCK_MS = 2 * 60_000;
function lockActive(entry: WorkshopEntry): boolean {
  return Boolean(
    entry.inAbnahme && Date.now() - Date.parse(entry.inAbnahme.seit) < LOCK_MS
  );
}

/** A refused action; `status` is the HTTP status the route answers. */
export class WorkshopRefusal extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 = 400
  ) {
    super(message);
  }
}
const forbidden = (message: string) => new WorkshopRefusal(message, 403);
const notFound = () => new WorkshopRefusal('Nicht gefunden', 404);

export function manufakturStand(): Stored {
  return readJson<Stored>(KEY, EMPTY);
}

/** Own entries, acceptances (with the right), accepted ones of the company. */
export function sichtbar(person: Persona, entry: WorkshopEntry): boolean {
  return (
    entry.autor.id === person.id ||
    (darf(person, 'agenten:abnehmen') && entry.status !== 'entwurf') ||
    entry.status === 'abgenommen'
  );
}

/** The data sources the person may give an agent (not the brain's own). */
export function werkzeugAuswahl(person: Persona) {
  return werkzeugeFuer(person)
    .filter((tool) => !tool.spec.name.startsWith('brain_'))
    .map((tool) => ({
      name: tool.spec.name,
      text: werkzeugLabel(tool.spec.name),
    }));
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function speichern(
  person: Persona,
  raw: Record<string, unknown>
): WorkshopEntry {
  if (!darf(person, 'manufaktur:bauen'))
    throw forbidden('Sie haben kein Recht, Agenten zu bauen.');
  const name = text(raw.name, 60);
  const task = text(raw.auftrag, 2000);
  if (name.length < 3)
    throw new WorkshopRefusal(
      'Bitte geben Sie einen Namen an (mind. 3 Zeichen).'
    );
  if (task.length < 15)
    throw new WorkshopRefusal(
      'Beschreiben Sie in ein, zwei Sätzen, was er tun soll.'
    );
  const kind = raw.art === 'skill' ? 'skill' : 'agent';
  const trigger =
    TRIGGERS.find((value) => value === raw.ausloeser) ?? 'auf-zuruf';
  const allowed = werkzeugeFuer(person).map((tool) => tool.spec.name);
  const tools = (Array.isArray(raw.werkzeuge) ? raw.werkzeuge : [])
    .map(String)
    .filter((tool) => allowed.includes(tool))
    .slice(0, 8);
  const budget = Math.max(
    5,
    Math.min(200, Math.round(Number(raw.budgetEuro) || 20))
  );
  const team = teamVon(person.abteilung)?.agentenTeams[0] ?? person.abteilung;
  const id = typeof raw.id === 'string' ? raw.id : null;
  let out: WorkshopEntry | undefined;
  updateJson<Stored>(KEY, EMPTY, (state) => {
    if (id) {
      const entry = state.eintraege.find((x) => x.id === id);
      if (!entry || entry.autor.id !== person.id) throw notFound();
      if (entry.status === 'zur-abnahme' || entry.status === 'abgenommen')
        throw new WorkshopRefusal(
          'Liegt schon zur Abnahme – erst zurückholen.'
        );
      if (lockActive(entry))
        throw new WorkshopRefusal('Wird gerade abgenommen.');
      const changed =
        entry.auftrag !== task || entry.werkzeuge.join() !== tools.join();
      Object.assign(entry, {
        art: kind,
        name,
        auftrag: task,
        ausloeser: trigger,
        werkzeuge: tools,
        budgetEuro: budget,
        status: 'entwurf' as const,
      });
      // After changes it must be tested again.
      if (changed) delete entry.test;
      entry.verlauf.push({
        wann: today(),
        wer: person.name,
        aktion: 'geändert',
      });
      out = entry;
    } else {
      out = {
        id: newId('mf_'),
        art: kind,
        name,
        auftrag: task,
        ausloeser: trigger,
        werkzeuge: tools,
        budgetEuro: budget,
        team,
        autor: {
          id: person.id,
          name: person.name,
          abteilung: person.abteilung,
        },
        status: 'entwurf',
        verlauf: [{ wann: today(), wer: person.name, aktion: 'angelegt' }],
        erstellt: today(),
      };
      state.eintraege.unshift(out);
    }
    return state;
  });
  if (!out) throw notFound();
  return out;
}

export function probelauf(
  person: Persona,
  id: string,
  input: string
): WorkshopEntry {
  if (!darf(person, 'manufaktur:bauen'))
    throw forbidden('Sie haben kein Recht, Agenten zu bauen.');
  const entry = manufakturStand().eintraege.find((x) => x.id === id);
  if (!entry || entry.autor.id !== person.id) throw notFound();
  if (entry.status !== 'entwurf' && entry.status !== 'zurueckgegeben')
    throw new WorkshopRefusal('Probelauf nur im Entwurf – erst zurückholen.');
  const question = text(input, 600) || 'Bitte einmal für heute ausführen.';
  const sources = entry.werkzeuge.map(werkzeugLabel);
  const result = [
    `Probelauf „${entry.name}“ (${AUSLOESER_TEXT[entry.ausloeser]}):`,
    `1. Auftrag verstanden: ${entry.auftrag.slice(0, 140)}${entry.auftrag.length > 140 ? '…' : ''}`,
    `2. Daten holen aus: ${sources.join(', ') || '– (keine Datenquelle gewählt)'}`,
    `3. Ergebnis als Nachricht an ${person.vorname} im Chat, Änderungen nur mit Freigabe.`,
  ].join('\n');
  let out: WorkshopEntry | undefined;
  updateJson<Stored>(KEY, EMPTY, (state) => {
    const current = state.eintraege.find((y) => y.id === id);
    if (
      !current ||
      (current.status !== 'entwurf' && current.status !== 'zurueckgegeben')
    )
      throw new WorkshopRefusal(
        'Inzwischen eingereicht – Probelauf nicht übernommen.'
      );
    current.test = {
      wann: today(),
      eingabe: question,
      ergebnis: result.slice(0, 2000),
      ki: false,
    };
    current.verlauf.push({
      wann: today(),
      wer: person.name,
      aktion: 'Probelauf',
    });
    out = current;
    return state;
  });
  if (!out) throw notFound();
  return out;
}

export type WorkshopAction =
  | 'einreichen'
  | 'zurueckholen'
  | 'abnehmen'
  | 'zurueckgeben'
  | 'loeschen';

/** Every rule in one place, checked on the current state. */
function check(
  person: Persona,
  entry: WorkshopEntry | undefined,
  action: WorkshopAction,
  note?: string
): WorkshopEntry {
  if (!entry || !sichtbar(person, entry)) throw notFound();
  const own = entry.autor.id === person.id;
  const accepting = action === 'abnehmen' || action === 'zurueckgeben';
  if (
    (action === 'einreichen' ||
      action === 'zurueckholen' ||
      action === 'loeschen') &&
    !own
  )
    throw forbidden('Nur wer ihn gebaut hat, kann das.');
  if (action === 'einreichen' && !darf(person, 'manufaktur:bauen'))
    throw forbidden('Sie haben kein Recht, Agenten zu bauen.');
  if (accepting && !darf(person, 'agenten:abnehmen'))
    throw forbidden('Abnehmen darf nur, wer das Recht dazu hat.');
  if (accepting && own)
    throw forbidden(
      'Vier-Augen-Prinzip: Eigene Agenten nimmt jemand anderes ab.'
    );
  if (lockActive(entry))
    throw new WorkshopRefusal(
      `Wird gerade von ${entry.inAbnahme?.wer ?? ''} abgenommen.`
    );
  if (action === 'einreichen' && !entry.test)
    throw new WorkshopRefusal('Bitte zuerst einen Probelauf machen.');
  if (
    action === 'einreichen' &&
    entry.status !== 'entwurf' &&
    entry.status !== 'zurueckgegeben'
  )
    throw new WorkshopRefusal('Liegt schon zur Abnahme.');
  if (
    (accepting || action === 'zurueckholen') &&
    entry.status !== 'zur-abnahme'
  )
    throw new WorkshopRefusal('Liegt nicht zur Abnahme.');
  if (action === 'loeschen' && entry.status === 'abgenommen')
    throw new WorkshopRefusal('Abgenommene Agenten stellt die IT ab.');
  if (action === 'zurueckgeben' && !text(note, 500))
    throw new WorkshopRefusal('Bitte kurz sagen, was fehlt.');
  return entry;
}

const HISTORY_TEXT: Record<
  Exclude<WorkshopAction, 'abnehmen' | 'loeschen'>,
  string
> = {
  einreichen: 'zur Abnahme gegeben',
  zurueckholen: 'zurückgeholt',
  zurueckgeben: 'zurückgegeben',
};

function accept(
  person: Persona,
  id: string,
  note: string | undefined,
  how: string | undefined
): WorkshopEntry | null {
  const entry = structuredClone(
    check(
      person,
      manufakturStand().eintraege.find((y) => y.id === id),
      'abnehmen',
      note
    )
  );
  let agentId: string | undefined;
  if (entry.art === 'agent') {
    const pc = paperclip();
    const company = pc.firma();
    if (!company)
      throw new WorkshopRefusal(
        'Das digitale Team ist noch nicht eingerichtet – die IT richtet es zuerst ein.'
      );
    const { agent, freigabe } = pc.agentEinstellen(company.id, {
      name: entry.name,
      titel: 'Manufaktur',
      auftrag: entry.auftrag,
      budgetEuro: entry.budgetEuro,
      metadata: {
        workspace: {
          vorlage: 'manufaktur',
          team: entry.team,
          manufaktur: entry.id,
          gebautVon: entry.autor.name,
          abgenommenVon: person.name,
        },
      },
    });
    if (freigabe) {
      pc.entscheiden(
        freigabe.id,
        'approve',
        `Abgenommen von ${person.name} in der Manufaktur${how ? ` (${how})` : ''}`
      );
    }
    agentId = agent.id;
  }
  let out: WorkshopEntry | null = null;
  updateJson<Stored>(KEY, EMPTY, (state) => {
    const current = state.eintraege.find((y) => y.id === id);
    if (!current) throw notFound();
    delete current.inAbnahme;
    current.status = 'abgenommen';
    current.abnahme = {
      wer: { id: person.id, name: person.name },
      wann: today(),
      notiz: note,
      wie: how,
    };
    if (agentId) current.agentId = agentId;
    current.verlauf.push({
      wann: today(),
      wer: person.name,
      aktion: `abgenommen${how ? ` (${how})` : ''}`,
      notiz: note,
    });
    out = current;
    return state;
  });
  return out;
}

export function aktion(
  person: Persona,
  id: string,
  action: WorkshopAction,
  noteRaw?: string,
  how?: string
): WorkshopEntry | null {
  const note = text(noteRaw, 500) || undefined;
  if (action === 'abnehmen') return accept(person, id, note, how);
  let out: WorkshopEntry | null = null;
  updateJson<Stored>(KEY, EMPTY, (state) => {
    const index = state.eintraege.findIndex((y) => y.id === id);
    const entry = check(person, state.eintraege[index], action, noteRaw);
    if (action === 'loeschen') {
      state.eintraege.splice(index, 1);
      return state;
    }
    if (action === 'einreichen') entry.status = 'zur-abnahme';
    if (action === 'zurueckholen') entry.status = 'entwurf';
    if (action === 'zurueckgeben') entry.status = 'zurueckgegeben';
    entry.verlauf.push({
      wann: today(),
      wer: person.name,
      aktion: HISTORY_TEXT[action],
      notiz: note,
    });
    out = entry;
    return state;
  });
  return out;
}
