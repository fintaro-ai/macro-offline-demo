/**
 * Groups B–E: the routes that cannot work without an external system. Each
 * checks the caller's access exactly as the spec says, parses its body with
 * the route's schema (`domain/commands.ts`: unknown keys stripped, spec
 * limits enforced) and applies the rules it can decide itself, then asks
 * the system's port. Without an adapter the port answers 503
 * `{ error: "<system> ist nicht angebunden" }`, so the whole `/workspace`
 * surface exists and fails clearly. The frame's two reads are the exception:
 * without Paperclip, `GET /team` shows the Macro team without agents and
 * `GET /insel` an island at rest, so the frame works before it is connected.
 */
import { Telemetry } from '@macro-inc/observability';
import type {
  InselStand,
  Kollege,
  TeamDaten,
} from '../../../../apps/web/src/features/workspace-shell/core/shell-types';
import type { AssistantMessage } from '../../../../apps/web/src/features/workspace-shell/queries/chat/types';
import type { Deps, GatewayApp } from '../app';
import { jsonObject, parseBody } from '../body';
import {
  AGENT_UPDATE,
  APPROVAL_DECISION,
  BRAIN_DASHBOARD_CALL,
  BRAIN_TOOL_CALL,
  BRAIN_TOOLS,
  CEO_MESSAGE,
  DELEGATION,
  ISLAND_ACTION,
  PROPOSAL_DECISION,
  QUESTION,
  RIGHTS_STATE,
  ROOM_POST,
  SANDBOX_COMMAND,
  SETUP_PLAN,
  WORKSHOP_COMMAND,
} from '../domain/commands';
import { mayUseTool, toolByName } from '../domain/dashboard/tools';
import {
  badRequest,
  forbidden,
  NotConnectedError,
  NotImplementedYetError,
  notFound,
} from '../errors';
import {
  type Caller,
  darfSandboxFreigeben,
  requireIt,
  requireRight,
  requireScreens,
} from '../identity/caller';
import type { DirectoryEntry } from '../identity/directory';
import { darf } from '../identity/rights';
import type { TeamAgents } from '../ports/paperclip';
import { AGENT_PREFIX } from './core';
import { chatKey } from './work';

const KNOWLEDGE_ROLES = ['hr', 'it-admin'] as const;
const MAX_CHAT = 60;
const INVALID = 'Ungültige Eingabe';

export function registerConnectedRoutes(app: GatewayApp, deps: Deps) {
  const { brain, synclogin, paperclip, sandbox } = deps;

  // ---------- (B) brain ----------

  app.get('/workspace/brain/vorschlaege', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['wissen'], KNOWLEDGE_ROLES);
    return c.json(await brain.proposals(caller));
  });

  app.post('/workspace/brain/vorschlaege', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['wissen'], KNOWLEDGE_ROLES);
    const decision = await parseBody(c, PROPOSAL_DECISION, 'Unbekannte Aktion');
    return c.json(await brain.decide(caller, decision));
  });

  // After the fixed `/brain/vorschlaege` routes, which it would match.
  app.post('/workspace/brain/:tool', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat', 'wissen'], KNOWLEDGE_ROLES);
    const tool = c.req.param('tool');
    if (!BRAIN_TOOLS.includes(tool)) throw notFound('Unbekanntes Werkzeug');

    // Only the spec's fields reach the brain (never `geprueftVon` and the like).
    const parsed = BRAIN_TOOL_CALL.safeParse({
      ...(await jsonObject(c)),
      tool,
    });
    if (!parsed.success) throw badRequest(INVALID);
    return c.json(await brain.tool(caller, parsed.data));
  });

  app.get('/workspace/wissen', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['wissen']);
    return c.json(await brain.page(caller));
  });

  app.get('/workspace/wissen/netz', async (c) => {
    const caller = c.get('caller');
    try {
      requireScreens(caller, ['wissen']);
    } catch {
      throw forbidden('Kein Zugriff');
    }
    return c.json(await brain.net(caller));
  });

  app.get('/workspace/freigaben/wissen', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['wissen'], KNOWLEDGE_ROLES);
    return c.json(await brain.approvalsPage(caller));
  });

  app.post('/workspace/chat', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    const { text } = await parseBody(c, QUESTION, 'Frage fehlt');
    if (!text) throw badRequest('Frage fehlt');

    const frage: AssistantMessage = {
      id: `m_${crypto.randomUUID()}`,
      von: 'ich',
      text,
      zeit: deps.now().toISOString(),
    };
    // Ask first: nothing is stored when the brain cannot answer.
    const antwort = await brain.answer(caller, text);
    caller.store.update<AssistantMessage[]>(
      chatKey(caller.persona.id),
      [],
      (verlauf) => [...verlauf, frage, antwort].slice(-MAX_CHAT)
    );
    return c.json([frage, antwort]);
  });

  app.post('/workspace/werkzeuge/:name', async (c) => {
    const caller = c.get('caller');
    const name = c.req.param('name');
    const screens = name.startsWith('brain_')
      ? (['dashboard', 'wissen'] as const)
      : (['dashboard'] as const);
    requireScreens(caller, screens);

    const tool = toolByName(name);
    if (!tool) throw notFound(`Unbekanntes Werkzeug ${name}`);
    if (!mayUseTool(caller, tool)) throw forbidden('Kein Zugriff');
    const args = await jsonObject(c);

    if (name === 'agenten_status') {
      return c.json(await paperclip.agentStatus(caller));
    }

    const brainCall = BRAIN_DASHBOARD_CALL.safeParse({ ...args, name });
    if (brainCall.success) {
      return c.json(await brain.dashboardTool(caller, brainCall.data));
    }
    if (name.startsWith('brain_')) throw badRequest(INVALID);

    // Which system answers the business tools is open (spec question 7).
    throw new NotConnectedError(`Datenquelle für ${name}`);
  });

  // ---------- (C) SyncLogin ----------

  app.get('/workspace/it/page/rights', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await synclogin.rightsPage(caller));
  });

  app.get('/workspace/it/rechte', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await synclogin.rights(caller));
  });

  app.put('/workspace/it/rechte', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    const state = await parseBody(c, RIGHTS_STATE, 'Ungültige Daten');
    return c.json(await synclogin.saveRights(caller, state));
  });

  // ---------- (D) Paperclip ----------

  // The colleagues come from Macro; Paperclip adds the agents. Without it
  // there is no company yet, so the bar shows the people only.
  app.get('/workspace/team', (c) =>
    Telemetry.span('workspace.team', async (span) => {
      const caller = c.get('caller');
      const [mitglieder, [agents, state]] = await Promise.all([
        colleagues(deps, caller),
        readOrRest(
          () => paperclip.teamAgents(caller),
          (): TeamAgents => ({ agenten: [], firmaEingerichtet: false })
        ),
      ]);
      span.setAttr('workspace.paperclip', state);
      span.setAttr('workspace.team.member_count', mitglieder.length);

      return c.json({
        name: caller.persona.abteilung || 'Team',
        ich: caller.persona.id,
        mitglieder,
        ...agents,
        chat: darf(caller.persona, 'screen:chat'),
      } satisfies TeamDaten);
    })
  );

  // Without Paperclip the island is at rest: no agents, nothing running,
  // nothing waiting (knowledge approvals and IT requests arrive with it).
  app.get('/workspace/insel', (c) =>
    Telemetry.span('workspace.island', async (span) => {
      const caller = c.get('caller');
      const [island, state] = await readOrRest(
        () => paperclip.island(caller),
        () => restingIsland(caller)
      );
      span.setAttr('workspace.paperclip', state);
      return c.json(island);
    })
  );

  app.post('/workspace/insel', async (c) => {
    const caller = c.get('caller');
    const action = await parseBody(c, ISLAND_ACTION, 'Unbekannte Aktion');

    // The per-action rules the gateway decides before Paperclip is asked.
    if (action.aktion === 'delegieren' && !action.text) {
      throw badRequest('Bitte beschreiben Sie die Aufgabe kurz.');
    }
    const entscheiden =
      action.aktion === 'freigeben' || action.aktion === 'ablehnen';
    if (entscheiden && !darfSandboxFreigeben(caller)) {
      throw forbidden('Sie dürfen Sandbox-Schritte nicht freigeben.');
    }
    if (
      action.aktion === 'anfrage-erledigt' &&
      caller.persona.rolle !== 'it-admin'
    ) {
      throw forbidden('Nur die IT kann Anfragen erledigen.');
    }
    return c.json(await paperclip.islandAction(caller, action));
  });

  app.post('/workspace/team/delegieren', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    const delegation = await parseBody(c, DELEGATION, 'Agent und Text nötig');
    if (!delegation.text) {
      throw badRequest('Bitte beschreiben Sie die Aufgabe kurz.');
    }
    return c.json(await paperclip.delegate(caller, delegation));
  });

  app.get('/workspace/chat/seite', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    return c.json(await paperclip.chatPage(caller));
  });

  app.post('/workspace/chat/raum', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    const post = await parseBody(c, ROOM_POST, 'Raum und Text nötig');
    if (!post.text.trim()) throw badRequest('Leere Nachricht');
    return c.json(await paperclip.roomPost(caller, post));
  });

  app.get('/workspace/lage', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['lage']);
    return c.json(await paperclip.cockpit(caller));
  });

  app.post('/workspace/manufaktur', async (c) => {
    const caller = c.get('caller');
    requireRight(
      caller,
      'screen:manufaktur',
      'Die Manufaktur ist für Sie nicht freigeschaltet.'
    );
    const command = await parseBody(c, WORKSHOP_COMMAND, INVALID);
    return c.json(await paperclip.workshopCommand(caller, command));
  });

  app.get('/workspace/it/page/overview', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.itOverview(caller));
  });

  app.get('/workspace/it/page/ceo', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.itCeoPage(caller));
  });

  app.get('/workspace/it/page/team', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.itTeamPage(caller));
  });

  app.get('/workspace/it/page/approvals', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.itApprovalsPage(caller));
  });

  app.get('/workspace/it/page/setup', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.itSetupPage(caller));
  });

  app.get('/workspace/it/ceo', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.ceoConversation(caller));
  });

  app.post('/workspace/it/ceo', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    const message = await parseBody(c, CEO_MESSAGE, 'Leere Nachricht');
    if (!message.text) throw badRequest('Leere Nachricht');
    return c.json(await paperclip.ceoWrite(caller, message));
  });

  app.post('/workspace/it/agent', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    const update = await parseBody(c, AGENT_UPDATE, 'Agent nicht gefunden');
    return c.json(await paperclip.agentUpdate(caller, update));
  });

  app.post('/workspace/it/freigaben', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    const decision = await parseBody(c, APPROVAL_DECISION, 'Unbekannte Aktion');
    return c.json(await paperclip.approvalDecide(caller, decision));
  });

  app.post('/workspace/it/einrichten', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    const plan = await parseBody(c, SETUP_PLAN, 'Plan unvollständig');
    return c.json(await paperclip.setup(caller, plan));
  });

  app.delete('/workspace/it/einrichten', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.teardown(caller));
  });

  // ---------- (E) sandbox control ----------

  app.get('/workspace/sandbox', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['sandbox', 'lage']);
    return c.json(await sandbox.wall(caller));
  });

  app.post('/workspace/sandbox', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['sandbox', 'lage']);
    const command = await parseBody(c, SANDBOX_COMMAND, 'Unbekannte Aktion');

    // Approving needs darfSandboxFreigeben (400, as the spec's refusals);
    // controlling a session needs the wall itself.
    const entscheiden =
      command.tun === 'freigeben' || command.tun === 'ablehnen';
    if (entscheiden && !darfSandboxFreigeben(caller)) {
      throw badRequest('Sie dürfen Sandbox-Schritte nicht freigeben.');
    }
    if (!entscheiden) requireScreens(caller, ['sandbox']);
    return c.json(await sandbox.act(caller, command));
  });
}

/** Whether Paperclip answered a frame read, as the read's span records it. */
type PaperclipState = 'connected' | 'not_connected' | 'not_implemented';

/**
 * A frame read from Paperclip, or `atRest` while Paperclip has no adapter
 * (503) or its adapter does not answer this read yet (501). Any other
 * failure still fails the route.
 */
async function readOrRest<T>(
  read: () => Promise<T>,
  atRest: () => T
): Promise<[T, PaperclipState]> {
  try {
    return [await read(), 'connected'];
  } catch (error) {
    if (error instanceof NotConnectedError) return [atRest(), 'not_connected'];
    if (error instanceof NotImplementedYetError) {
      return [atRest(), 'not_implemented'];
    }
    throw error;
  }
}

/**
 * The caller's colleagues: the Macro team's people the directory knows in
 * the caller's tenant, without the caller, own department first. Macro's
 * team list carries no names and no agent flag, so a member without a
 * directory entry is left out; that is what keeps agent teammates out (they
 * are ordinary `macro|…` users), so the directory must hold people only.
 * Bot principals (`bot|…`) are skipped as well.
 */
async function colleagues(deps: Deps, caller: Caller): Promise<Kollege[]> {
  const memberIds = await deps.macro.teamMemberIds(caller.auth);

  const entries: DirectoryEntry[] = [];
  for (const macroUserId of memberIds) {
    if (macroUserId.startsWith(AGENT_PREFIX)) continue;
    if (macroUserId === caller.persona.userId) continue;
    const entry = deps.directory.byMacroUser(macroUserId);
    if (entry && entry.tenant === caller.tenant) entries.push(entry);
  }

  const own = caller.persona.abteilung;
  const sorted = [
    ...entries.filter((entry) => entry.abteilung === own),
    ...entries.filter((entry) => entry.abteilung !== own),
  ];
  return sorted.map((entry) => ({
    id: entry.personId,
    name: entry.name ?? entry.vorname ?? entry.titel,
    titel: entry.titel,
    farbe: entry.farbe,
    // No presence source yet (spec: presence is frontend side).
    status: 'da',
    personaId: entry.personId,
    userId: entry.macroUserId,
  }));
}

/** The island with no digital team: the frame shows it at rest. */
function restingIsland(caller: Caller): InselStand {
  return {
    firma: false,
    agenten: [],
    laufend: null,
    wartet: [],
    naechste: [],
    erledigt: [],
    meineAnfragen: [],
    istIT: caller.persona.rolle === 'it-admin',
  };
}
