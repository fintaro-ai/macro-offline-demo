/**
 * Groups B–E: the routes that cannot work without an external system. Each
 * checks the caller's access exactly as the spec says, validates what it
 * reads itself, then asks the system's port. Without an adapter the port
 * answers 503 `{ error: "<system> ist nicht angebunden" }`, so the whole
 * `/workspace` surface exists and fails clearly.
 */
import { z } from 'zod';
import type { AssistantMessage } from '../../../../apps/web/src/features/workspace-shell/queries/chat/types';
import type { Deps, GatewayApp } from '../app';
import { jsonObject, parseBody } from '../body';
import { mayUseTool, toolByName } from '../domain/dashboard/tools';
import { badRequest, forbidden, NotConnectedError, notFound } from '../errors';
import { requireIt, requireRight, requireScreens } from '../identity/caller';
import { chatKey } from './work';

const BRAIN_TOOLS = ['start', 'ls', 'lesen', 'grep', 'suche', 'vorschlagen'];
const BRAIN_DASHBOARD_TOOLS = ['brain_suche', 'freigaben_offen', 'wissen_neu'];
const KNOWLEDGE_ROLES = ['hr', 'it-admin'] as const;
const MAX_CHAT = 60;

const DECISION_BODY = z.object({
  id: z.string().min(1),
  aktion: z.enum(['uebernehmen', 'ablehnen', 'rueckfrage', 'zuruecknehmen']),
  notiz: z.string().max(1000).optional(),
  projekte: z.array(z.string()).max(10).optional(),
});

const QUESTION_BODY = z.object({
  text: z
    .string()
    .catch('')
    .transform((text) => text.trim().slice(0, 4000)),
});

const SANDBOX_BODY = z.object({
  id: z.string().min(1),
  tun: z.enum([
    'pausieren',
    'fortsetzen',
    'uebernehmen',
    'zurueckgeben',
    'freigeben',
    'ablehnen',
  ]),
});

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
    const decision = await parseBody(c, DECISION_BODY, 'Unbekannte Aktion');
    return c.json(await brain.decide(caller, decision));
  });

  // After the fixed `/brain/vorschlaege` routes, which it would match.
  app.post('/workspace/brain/:tool', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat', 'wissen'], KNOWLEDGE_ROLES);
    const tool = c.req.param('tool');
    if (!BRAIN_TOOLS.includes(tool)) throw notFound('Unbekanntes Werkzeug');
    return c.json(await brain.tool(caller, tool, await jsonObject(c)));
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
    const { text } = QUESTION_BODY.parse(await jsonObject(c));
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

    if (BRAIN_DASHBOARD_TOOLS.includes(name)) {
      return c.json(await brain.dashboardTool(caller, name, args));
    }
    if (name === 'agenten_status') {
      return c.json(await paperclip.agentStatus(caller));
    }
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
    return c.json(await synclogin.saveRights(caller, await jsonObject(c)));
  });

  // ---------- (D) Paperclip ----------

  app.get('/workspace/team', async (c) => {
    return c.json(await paperclip.team(c.get('caller')));
  });

  app.get('/workspace/insel', async (c) => {
    return c.json(await paperclip.island(c.get('caller')));
  });

  app.post('/workspace/insel', async (c) => {
    const caller = c.get('caller');
    return c.json(await paperclip.islandAction(caller, await jsonObject(c)));
  });

  app.post('/workspace/team/delegieren', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    return c.json(await paperclip.delegate(caller, await jsonObject(c)));
  });

  app.get('/workspace/chat/seite', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    return c.json(await paperclip.chatPage(caller));
  });

  app.post('/workspace/chat/raum', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    return c.json(await paperclip.roomPost(caller, await jsonObject(c)));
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
    return c.json(await paperclip.workshopCommand(caller, await jsonObject(c)));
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
    return c.json(await paperclip.ceoWrite(caller, await jsonObject(c)));
  });

  app.post('/workspace/it/agent', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.agentUpdate(caller, await jsonObject(c)));
  });

  app.post('/workspace/it/freigaben', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.approvalDecide(caller, await jsonObject(c)));
  });

  app.post('/workspace/it/einrichten', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    return c.json(await paperclip.setup(caller, await jsonObject(c)));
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
    const body = await parseBody(c, SANDBOX_BODY, 'Unbekannte Aktion');
    // Approving needs either screen; controlling a session needs the wall.
    const entscheiden = body.tun === 'freigeben' || body.tun === 'ablehnen';
    if (!entscheiden) requireScreens(caller, ['sandbox']);
    return c.json(await sandbox.act(caller, body));
  });
}
