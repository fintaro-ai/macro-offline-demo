/**
 * The communication page's backend (`/workspace/chat/…`, the original's
 * `api/chat/*`). The rooms and their messages are Macro's own channels and
 * direct messages; the page reads and sends them through Macro's channel
 * API. Here: the conversation with the assistant (answers from the brain),
 * what the page shows above it, and the bridge to the digital team: a
 * message in an agent's room, or `@Agent` in a team room, becomes a task for
 * that agent, confirmed in the room. Tasks and delegations from elsewhere
 * (team bar, island) reach the chat through `chatAnbinden`.
 */
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { fragen, leeren, seite, verlauf } from './lib/chat/assistent';
import {
  agentRaum,
  alsAgent,
  alsPerson,
  direktRaum,
  eigeneAgentenRaeume,
  gegenueber,
  istTeilnehmer,
  macroAgenten,
  macroAgentFuer,
  pcAgentFuer,
} from './lib/chat/raeume';
import { chatAnbinden } from './lib/chat-zustellung';
import { anAgentDelegieren, erwaehnterAgent } from './lib/delegation';
import type { Persona } from './lib/personas';
import { apiMitScreen } from './lib/session';
import { teamAgenten } from './lib/team';

chatAnbinden({
  anKollegen(p, kollege, text) {
    if (!kollege.userId) throw new Error('Diese Person hat keinen Chat.');
    const raum = direktRaum(p.userId, kollege.userId);
    alsPerson(raum, p, `📌 Aufgabe für dich: ${text}`);
  },
  anAgenten(p, agent, text, bestaetigung) {
    const roh = teamAgenten(p).roh.find((a) => a.id === agent.id);
    const raum = agentRaum(p, { ...agent, title: roh?.title });
    alsPerson(raum.id, p, text);
    alsAgent(
      raum.id,
      p,
      { name: agent.name, macroUserId: raum.macroUserId },
      bestaetigung
    );
    return raum.id;
  },
});

async function koerper(ctx: DemoCtx): Promise<Record<string, unknown>> {
  const raw = await ctx.text();
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

const meldung = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The agent of the digital team a room belongs to, for this person. */
function agentDesRaums(p: Persona, raumId: string) {
  const { roh } = teamAgenten(p);
  const neu = raumId.startsWith('new-agent:')
    ? raumId.slice('new-agent:'.length)
    : undefined;
  if (neu) return roh.find((a) => a.id === neu);
  const privat = eigeneAgentenRaeume(p)[raumId];
  if (privat) return roh.find((a) => a.id === privat);
  const anderer = gegenueber(raumId, p.userId);
  if (!anderer) return undefined;
  const macro = macroAgenten(p).find((m) => m.userId === anderer);
  return macro ? pcAgentFuer(roh, macro.name) : undefined;
}

defineRoutes(
  'dss',
  (r) => {
    /** What the server-rendered page read: areas and projects, and the agents' rooms. */
    r.get('/workspace/chat/seite', () => {
      const p = apiMitScreen(['chat']);
      if (p instanceof Response) return p;
      const { roh } = teamAgenten(p);
      const privat = eigeneAgentenRaeume(p);
      const raumVon = Object.fromEntries(
        Object.entries(privat).map(([raum, agentId]) => [agentId, raum])
      );
      return {
        ...seite(p),
        agenten: roh.map((a) => ({
          id: a.id,
          name: a.name,
          ...(macroAgentFuer(p, a) ? { macro: true } : {}),
          ...(raumVon[a.id] ? { raum: raumVon[a.id] } : {}),
        })),
      };
    });

    r.get('/workspace/chat', () => {
      const p = apiMitScreen(['chat']);
      if (p instanceof Response) return p;
      return verlauf(p);
    });

    r.delete('/workspace/chat', () => {
      const p = apiMitScreen(['chat']);
      if (p instanceof Response) return p;
      leeren(p);
      return { ok: true };
    });

    r.post('/workspace/chat', async (ctx) => {
      const p = apiMitScreen(['chat']);
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      const text =
        typeof b.text === 'string' ? b.text.trim().slice(0, 4000) : '';
      if (!text) return status(400, { error: 'Frage fehlt' });
      return fragen(p, text);
    });

    /**
     * A message went out in a room (through Macro), or is meant for an agent
     * without a room yet (`new-agent:<id>`): in an agent's room it becomes a
     * task for the agent; in any other room an `@Agent` makes one too, and
     * the agent confirms in that room.
     */
    r.post('/workspace/chat/raum', async (ctx) => {
      const p = apiMitScreen(['chat']);
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      const id = typeof b.id === 'string' && b.id.length < 200 ? b.id : '';
      const text =
        typeof b.text === 'string' ? b.text.trim().slice(0, 4000) : '';
      if (!id || !text) return status(400, { error: 'Raum und Text nötig' });
      const neuerAgentenRaum = id.startsWith('new-agent:');
      if (!neuerAgentenRaum && !istTeilnehmer(id, p.userId))
        return status(403, { error: 'Kein Zugriff' });
      const agent = agentDesRaums(p, id);
      // A room of an agent that left the team takes no tasks, as in the original.
      if (!agent && (neuerAgentenRaum || id in eigeneAgentenRaeume(p)))
        return status(403, {
          error: 'Dieser Agent gehört nicht (mehr) zu deinem Team.',
        });
      try {
        if (agent) {
          const d = anAgentDelegieren(p, agent.id, text);
          return { ok: true, meldung: d.meldung, raum: d.raum };
        }
        const erwaehnt = erwaehnterAgent(p, text);
        if (!erwaehnt) return { ok: true };
        const auftrag =
          text
            .replace(
              new RegExp(
                `@${erwaehnt.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
                'i'
              ),
              ''
            )
            .trim() || text;
        const d = anAgentDelegieren(p, erwaehnt.id, auftrag);
        const macro = macroAgentFuer(p, erwaehnt);
        alsAgent(
          id,
          p,
          { name: erwaehnt.name, macroUserId: macro?.userId },
          d.meldung
        );
        return { ok: true, meldung: d.meldung };
      } catch (e) {
        const msg = meldung(e);
        return status(/gibt es|Bitte|Unbekannt/.test(msg) ? 400 : 502, {
          error: msg,
        });
      }
    });
  },
  'workspace-chat'
);
