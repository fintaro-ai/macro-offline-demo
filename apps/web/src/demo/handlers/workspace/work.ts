/**
 * The work pages of the workspace shell: the sandbox wall
 * (`/workspace/sandbox`), the admin cockpit's read (`/workspace/lage`), the
 * workshop (`/workspace/manufaktur`) and delivery notes
 * (`/workspace/lieferscheine`). Same JSON and the same 401/403 answers as
 * the original's routes; `lage` and `manufaktur/seite` return what the
 * original's server pages read directly. Also plugs the sandbox and the
 * workshop into the island.
 */
import {
  SANDBOX_ACTIONS,
  type SandboxAction,
  sceneProgress,
} from '@app/features/workspace-shell/components/work/model/sandbox';
import type { CockpitState } from '@app/features/workspace-shell/queries/work/types';
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { AKTION_LEISE, aktionText } from './lib/format';
import { inselAnbinden, inselStand } from './lib/insel';
import {
  abgleich,
  aendern,
  anlegen,
  BEISPIELE,
  BESTELLUNGEN,
  buchen,
  lieferscheine,
  saeubern,
} from './lib/lieferschein';
import {
  AUSLOESER_TEXT,
  aktion as manufakturAktion,
  manufakturStand,
  probelauf,
  sichtbar,
  speichern,
  type WorkshopAction,
  WorkshopRefusal,
  werkzeugAuswahl,
} from './lib/manufaktur';
import { paperclip } from './lib/paperclip';
import type { Persona } from './lib/personas';
import { darf } from './lib/rechte';
import {
  darfSandboxFreigeben,
  aktion as sandboxAktion,
  sitzungen,
} from './lib/sandbox';
import { apiMitScreen, apiPersona } from './lib/session';
import { teamAgenten, teamFuer } from './lib/team';

type Body = Record<string, unknown>;

async function body(ctx: DemoCtx): Promise<Body> {
  try {
    const value = await ctx.json<unknown>();
    return value && typeof value === 'object' ? (value as Body) : {};
  } catch {
    return {};
  }
}

const message = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

// ---------- Sandbox ----------

function sandboxState(person: Persona) {
  return {
    jetzt: Date.now(),
    sitzungen: sitzungen(person),
    darfFreigeben: darfSandboxFreigeben(person),
    modus: 'demo' as const,
    ich: person.name,
  };
}

function isSandboxAction(value: unknown): value is SandboxAction {
  return SANDBOX_ACTIONS.some((action) => action === value);
}

// ---------- Cockpit ----------

function cockpit(person: Persona): CockpitState {
  const pc = paperclip();
  const company = pc.firma();
  const team = teamFuer(person);
  const { agenten, roh } = teamAgenten(person, team);
  const ids = roh.map((a) => a.id);
  const name = (id: string | null) =>
    roh.find((a) => a.id === id)?.name ?? 'Agent';
  const tasks = company
    ? pc
        .aufgaben(company.id)
        .filter((a) => a.assigneeAgentId && ids.includes(a.assigneeAgentId))
    : [];
  // Only entries of the team's own agents: the company log has every area.
  const log = company
    ? pc
        .aktivitaet(company.id)
        .filter(
          (a) =>
            a.agentId && ids.includes(a.agentId) && !AKTION_LEISE.test(a.action)
        )
    : [];
  const island = inselStand(person);
  const knowledge = island.wartet.find((w) => w.art === 'wissen');
  const mayAccept = darf(person, 'agenten:abnehmen');
  const members = team.mitglieder.filter((k) => k.id !== person.id);
  const ownDepartment = members.filter(
    (k) => person.abteilung && k.abteilung === person.abteilung
  );
  return {
    team: team.name || person.abteilung,
    firma: Boolean(company),
    agenten: agenten.map((a) => {
      // The island also counts agents working in their sandbox
      const stand = island.agenten.find((x) => x.id === a.id) ?? a;
      return {
        id: a.id,
        name: a.name,
        arbeitet: stand.arbeitet,
        ...(stand.aufgabe ? { aufgabe: stand.aufgabe } : {}),
      };
    }),
    aufgaben: tasks.slice(0, 8).map((task) => ({
      id: task.id,
      title: task.title,
      agent: name(task.assigneeAgentId),
      status: task.status,
      createdAt: task.createdAt,
    })),
    aufgabenGesamt: tasks.length,
    inArbeit: tasks.filter((task) => task.status === 'in_progress').length,
    protokoll: log.slice(0, 10).map((entry) => ({
      id: entry.id,
      agent: name(entry.agentId),
      aktion: aktionText(entry.action),
      ...(typeof entry.details?.title === 'string'
        ? { titel: entry.details.title }
        : {}),
      createdAt: entry.createdAt,
    })),
    sandboxWartet: darfSandboxFreigeben(person)
      ? sitzungen(person)
          .filter((s) => s.status === 'wartet')
          .map((s) => ({
            id: s.id,
            agent: s.agent.name,
            freigabe: s.freigabe ?? '',
          }))
      : [],
    wissenOffen: knowledge && 'anzahl' in knowledge ? knowledge.anzahl : 0,
    abnahmen: mayAccept
      ? manufakturStand().eintraege.filter(
          (e) => e.status === 'zur-abnahme' && e.autor.id !== person.id
        ).length
      : null,
    teamFreigaben:
      person.rolle === 'it-admin'
        ? company
          ? pc.freigaben(company.id).filter((f) => f.status === 'pending')
              .length
          : 0
        : null,
    sandbox: darf(person, 'screen:sandbox'),
    kollegen: (ownDepartment.length ? ownDepartment : members).map((k) => ({
      id: k.id,
      name: k.name,
      ...(k.foto ? { foto: k.foto } : {}),
      farbe: k.farbe,
      status: k.status,
      ...(k.statusText ? { statusText: k.statusText } : {}),
    })),
  };
}

// ---------- Workshop ----------

function workshopAccess(): Persona | Response {
  const person = apiPersona();
  if (person instanceof Response) return person;
  if (!darf(person, 'screen:manufaktur')) {
    return status(403, {
      error: 'Die Manufaktur ist für Sie nicht freigeschaltet.',
    });
  }
  return person;
}

const WORKSHOP_ACTIONS: WorkshopAction[] = [
  'einreichen',
  'zurueckholen',
  'abnehmen',
  'zurueckgeben',
  'loeschen',
];

function workshopCommand(person: Persona, b: Body) {
  const id = String(b.id || '');
  if (b.tun === 'speichern') return { eintrag: speichern(person, b) };
  if (b.tun === 'probelauf') {
    return { eintrag: probelauf(person, id, String(b.eingabe || '')) };
  }
  const action = WORKSHOP_ACTIONS.find((value) => value === b.tun);
  if (!action) return status(400, { error: 'Unbekannte Aktion' });
  return {
    eintrag: manufakturAktion(
      person,
      id,
      action,
      typeof b.notiz === 'string' ? b.notiz : undefined,
      typeof b.wie === 'string' ? b.wie.slice(0, 40) : undefined
    ),
  };
}

// ---------- Delivery notes ----------

/** Characters of the photo's data URL (the browser shrinks it first). */
const MAX_PICTURE = 3_500_000;

function notesAccess(): Persona | Response {
  const person = apiPersona();
  if (person instanceof Response) return person;
  if (!darf(person, 'modul:lieferscheine')) {
    return status(403, {
      error: 'Lieferscheine sind für Sie nicht freigeschaltet.',
    });
  }
  return person;
}

function notesState() {
  return {
    liste: lieferscheine().map((note) => ({
      ...note,
      abgleich: abgleich(note),
    })),
    bestellungen: BESTELLUNGEN,
    beispiele: BEISPIELE.map((b) => ({
      id: b.id,
      titel: b.titel,
      bild: b.bild,
    })),
    kiLesen: false,
  };
}

function notesCommand(person: Persona, b: Body) {
  if (b.tun === 'beispiel') {
    const example = BEISPIELE.find((x) => x.id === b.id);
    if (!example) return status(400, { error: 'Unbekanntes Beispiel' });
    const note = anlegen(person, saeubern({ ...example.daten }), {
      quelle: 'beispiel',
      gelesenVon: 'beispiel',
      bild: example.bild,
    });
    return { ...notesState(), neu: note.id };
  }
  if (b.tun === 'foto') {
    const picture = typeof b.bild === 'string' ? b.bild : '';
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(picture)) {
      return status(400, {
        error: 'Bitte ein Foto (JPG, PNG oder WebP) wählen.',
      });
    }
    if (picture.length > MAX_PICTURE) {
      return status(413, { error: 'Das Foto ist zu groß.' });
    }
    // No vision model in the demo: the page offers entry by hand.
    return status(422, {
      error:
        'Der Assistent konnte den Lieferschein nicht lesen. Sie können ihn von Hand erfassen.',
      vonHand: true,
    });
  }
  if (b.tun === 'hand') {
    const data = saeubern((b.daten ?? {}) as Body);
    if (!data.lieferant && !data.nummer) {
      return status(400, {
        error: 'Bitte mindestens Lieferant oder Lieferschein-Nr. angeben.',
      });
    }
    const note = anlegen(person, data, { quelle: 'foto', gelesenVon: 'hand' });
    return { ...notesState(), neu: note.id };
  }
  if (b.tun === 'speichern') {
    const data = saeubern((b.daten ?? {}) as Body);
    aendern(String(b.id), (note) => {
      if (note.status !== 'erfasst') {
        throw new Error('Schon gebucht – Änderungen nur noch im ERP.');
      }
      Object.assign(note, data);
    });
    return notesState();
  }
  if (b.tun === 'buchen') {
    buchen(person, String(b.id));
    return notesState();
  }
  return status(400, { error: 'Unbekannte Aktion' });
}

// ---------- Island ----------

inselAnbinden({
  sandbox: {
    laufend(person, agentIds) {
      // Only the team's sessions (the IT sees all in the sandbox; the island stays with the team).
      const session = sitzungen(person).find(
        (s) => agentIds.has(s.agent.id) && s.status === 'laeuft'
      );
      if (!session) return null;
      const view = session.ansicht;
      if (view.typ !== 'demo') {
        return { agent: session.agent.name, aufgabe: session.aufgabe };
      }
      const progress = sceneProgress(view.zeit, view.szene, Date.now());
      const steps = view.szene.schritte.length;
      return {
        agent: session.agent.name,
        aufgabe: session.aufgabe,
        schritt: view.szene.schritte[progress.schritt]?.text,
        fortschritt: Math.min(1, (progress.schritt + progress.anteil) / steps),
      };
    },
    aktiv(person, agentIds) {
      return new Map(
        sitzungen(person)
          .filter((s) => agentIds.has(s.agent.id) && s.status === 'laeuft')
          .map((s) => [s.agent.id, s.aufgabe])
      );
    },
    wartet(person, agentIds) {
      return sitzungen(person)
        .filter((s) => agentIds.has(s.agent.id) && s.status === 'wartet')
        .map((s) => ({
          art: 'sandbox' as const,
          id: s.id,
          agent: s.agent.name,
          text: s.freigabe ?? 'Freigabe nötig',
        }));
    },
    aktion(person, session, action) {
      sandboxAktion(person, session, action);
    },
  },
  abnahmen(person) {
    return manufakturStand().eintraege.filter(
      (e) => e.status === 'zur-abnahme' && e.autor.id !== person.id
    ).length;
  },
});

defineRoutes(
  'dss',
  (r) => {
    // Sessions of the agents the person may see. Approving also works from the cockpit.
    r.get('/workspace/sandbox', () => {
      const person = apiMitScreen(['sandbox', 'lage']);
      if (person instanceof Response) return person;
      return sandboxState(person);
    });

    r.post('/workspace/sandbox', async (ctx) => {
      const b = await body(ctx);
      if (!isSandboxAction(b.tun) || typeof b.id !== 'string') {
        return status(400, { error: 'Unbekannte Aktion' });
      }
      // Controlling needs the sandbox screen; approving also the cockpit.
      const person = apiMitScreen(
        b.tun === 'freigeben' || b.tun === 'ablehnen'
          ? ['sandbox', 'lage']
          : ['sandbox']
      );
      if (person instanceof Response) return person;
      try {
        sandboxAktion(person, b.id, b.tun);
      } catch (error) {
        return status(400, {
          error: message(error, 'Das hat nicht geklappt.'),
        });
      }
      const { modus: _mode, ...state } = sandboxState(person);
      return state;
    });

    r.get('/workspace/lage', () => {
      const person = apiMitScreen(['lage']);
      if (person instanceof Response) return person;
      return cockpit(person);
    });

    r.get('/workspace/manufaktur', () => {
      const person = workshopAccess();
      if (person instanceof Response) return person;
      return {
        eintraege: manufakturStand().eintraege.filter((e) =>
          sichtbar(person, e)
        ),
      };
    });

    r.get('/workspace/manufaktur/seite', () => {
      const person = workshopAccess();
      if (person instanceof Response) return person;
      return {
        eintraege: manufakturStand().eintraege.filter((e) =>
          sichtbar(person, e)
        ),
        werkzeuge: werkzeugAuswahl(person),
        bauen: darf(person, 'manufaktur:bauen'),
        abnehmen: darf(person, 'agenten:abnehmen'),
        firma: Boolean(paperclip().firma()),
        ich: person.id,
        ausloeser: AUSLOESER_TEXT,
      };
    });

    r.post('/workspace/manufaktur', async (ctx) => {
      const person = workshopAccess();
      if (person instanceof Response) return person;
      const b = await body(ctx);
      try {
        return workshopCommand(person, b);
      } catch (error) {
        const code = error instanceof WorkshopRefusal ? error.status : 400;
        return status(code, {
          error: message(error, 'Das hat nicht geklappt.'),
        });
      }
    });

    r.get('/workspace/lieferscheine', () => {
      const person = notesAccess();
      if (person instanceof Response) return person;
      return notesState();
    });

    r.post('/workspace/lieferscheine', async (ctx) => {
      const person = notesAccess();
      if (person instanceof Response) return person;
      const b = await body(ctx);
      try {
        return notesCommand(person, b);
      } catch (error) {
        return status(400, {
          error: message(error, 'Das hat nicht geklappt.'),
        });
      }
    });
  },
  'workspace-work'
);
