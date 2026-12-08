/**
 * The workspace's shared routes: the signed-in profile (`me`), switching
 * the demo person, the team bar, the island, delegating, the dashboard's
 * data tools and the demo's fill/reset. Same JSON shapes as the original
 * routes.
 */
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { users } from '../auth/model';
import {
  ABTEILUNGS_VORLAGEN,
  type Arbeitsweise,
  type Einstellungen,
  einstellungen,
  seitenVon,
  startseiteFuer,
} from './lib/arbeitsplatz';
import { chatZustellung } from './lib/chat-zustellung';
import { anAgentDelegieren } from './lib/delegation';
import { demoBefuellen } from './lib/demo-befuellen';
import {
  anfrageErledigt,
  inselDelegieren,
  inselSandboxAktion,
  inselStand,
} from './lib/insel';
import { PERSONAS } from './lib/personas';
import { darf } from './lib/rechte';
import {
  apiMitScreen,
  apiPersona,
  getPersona,
  setSession,
} from './lib/session';
import { resetJson, updateJson } from './lib/store';
import { kollegen, teamDaten } from './lib/team';
import { werkzeugAusfuehren } from './lib/werkzeuge';

/** The request body as an object; `{}` for none or invalid JSON. */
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

defineRoutes(
  'dss',
  (r) => {
    r.get('/workspace/me', () => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      return {
        persona: p,
        startPage: startseiteFuer(p),
        screens: seitenVon(p),
        istIT: p.rolle === 'it-admin',
        einstellungen: einstellungen(p.id),
      };
    });

    r.get('/workspace/personas', (ctx) => {
      const ich = getPersona();
      return {
        personas: PERSONAS.map((p) => ({
          id: p.id,
          userId: p.userId,
          name: p.name,
          vorname: p.vorname,
          titel: p.titel,
          abteilung: p.abteilung,
          rolle: p.rolle,
          farbe: p.farbe,
          beschreibung: p.beschreibung,
          avatarUrl: users(ctx.store).get(p.userId)?.avatarUrl ?? null,
          aktiv: p.id === ich?.id,
        })),
      };
    });

    r.post('/workspace/switch', async (ctx) => {
      const b = await koerper(ctx);
      if (typeof b.userId !== 'string' || !b.userId)
        return status(400, { error: 'Person nötig' });
      if (!setSession(b.userId))
        return status(404, { error: 'Diese Person gibt es nicht.' });
      return { ok: true };
    });

    r.get('/workspace/team', () => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      return teamDaten(p);
    });

    // Department and way of working from onboarding 2
    r.put('/workspace/arbeitsplatz', async (ctx) => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      const abteilung = (ABTEILUNGS_VORLAGEN as readonly unknown[]).includes(
        b.abteilung
      )
        ? String(b.abteilung)
        : undefined;
      const arbeitsweise = ['chat', 'dashboard', 'beides'].includes(
        String(b.arbeitsweise)
      )
        ? (b.arbeitsweise as Arbeitsweise)
        : undefined;
      const e = updateJson<Einstellungen>(`arbeitsplatz-${p.id}`, {}, (x) => ({
        ...x,
        ...(abteilung ? { abteilung } : {}),
        ...(arbeitsweise ? { arbeitsweise } : {}),
      }));
      return { ok: true, einstellungen: e };
    });

    r.get('/workspace/insel', () => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      try {
        return inselStand(p);
      } catch {
        return status(502, { error: 'Stand gerade nicht abrufbar' });
      }
    });

    r.post('/workspace/insel', async (ctx) => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      try {
        if (b.aktion === 'delegieren') {
          if (typeof b.ziel !== 'string' || typeof b.text !== 'string')
            return status(400, { error: 'Ziel und Text nötig' });
          return { ok: true, ...inselDelegieren(p, b.ziel, b.text) };
        }
        if (b.aktion === 'freigeben' || b.aktion === 'ablehnen') {
          if (typeof b.sitzung !== 'string')
            return status(400, { error: 'Sitzung nötig' });
          inselSandboxAktion(p, b.sitzung, b.aktion);
          return {
            ok: true,
            meldung:
              b.aktion === 'freigeben'
                ? 'Freigegeben – der Agent macht weiter.'
                : 'Abgelehnt – der Agent bekommt Bescheid.',
          };
        }
        if (b.aktion === 'anfrage-erledigt') {
          if (typeof b.id !== 'string')
            return status(400, { error: 'Anfrage nötig' });
          anfrageErledigt(p, b.id);
          return {
            ok: true,
            meldung: 'Als erledigt markiert – die Person bekommt Bescheid.',
          };
        }
        return status(400, { error: 'Unbekannte Aktion' });
      } catch (e) {
        const msg = meldung(e);
        const code = /Nur die IT|darf/.test(msg)
          ? 403
          : /gibt es|Bitte|noch keine/.test(msg)
            ? 400
            : 502;
        return status(code, { error: msg });
      }
    });

    // A task for a colleague: arrives as a message in the direct room
    r.post('/workspace/team/aufgabe', async (ctx) => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      const an = typeof b.an === 'string' ? b.an : '';
      const text =
        typeof b.text === 'string' ? b.text.trim().slice(0, 300) : '';
      if (!text)
        return status(400, { error: 'Bitte beschreib die Aufgabe kurz.' });
      const k = kollegen(p).find((m) => m.id === an);
      if (!k)
        return status(403, { error: 'Diese Person ist nicht in deinem Team.' });
      if (!darf(p, 'screen:chat'))
        return status(403, {
          error:
            'Aufgaben werden über den Chat zugestellt – der ist für dich nicht freigeschaltet.',
        });
      try {
        chatZustellung()?.anKollegen(p, k, text);
        return {
          ok: true,
          meldung: `Aufgabe an ${k.name.split(' ')[0]} geschickt.`,
        };
      } catch (e) {
        return status(502, { error: meldung(e) });
      }
    });

    // A task for an agent of one's own team
    r.post('/workspace/team/delegieren', async (ctx) => {
      const p = apiMitScreen(['chat']);
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      if (typeof b.agentId !== 'string' || typeof b.text !== 'string')
        return status(400, { error: 'Agent und Text nötig' });
      try {
        return { ok: true, ...anAgentDelegieren(p, b.agentId, b.text) };
      } catch (e) {
        const msg = meldung(e);
        return status(/gibt es|Bitte/.test(msg) ? 400 : 502, { error: msg });
      }
    });

    // Called by the dashboard's Query(); rights are checked here, not in the page
    r.post('/workspace/werkzeuge/:name', async (ctx) => {
      const name = ctx.params.name ?? '';
      // The brain search also belongs to the brain screen; every other tool returns dashboard data.
      const p = apiMitScreen(
        name.startsWith('brain_') ? ['dashboard', 'wissen'] : ['dashboard']
      );
      if (p instanceof Response) return p;
      const args = await koerper(ctx);
      try {
        return werkzeugAusfuehren(p, name, args);
      } catch (e) {
        return status(403, { error: meldung(e) });
      }
    });

    // Fill the demo with example data (IT only); replaces the digital team's demo state
    r.post('/workspace/demo/befuellen', () => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      if (p.rolle !== 'it-admin')
        return status(403, { error: 'Nur die IT darf die Demo befüllen' });
      try {
        return { ok: true, ...demoBefuellen() };
      } catch (e) {
        return status(409, { error: meldung(e) });
      }
    });

    // Reset the demo (IT only). Body optional: { praefixe: ["dashboard-", "chat-", "brain-"] }
    r.post('/workspace/demo/reset', async (ctx) => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      if (p.rolle !== 'it-admin')
        return status(403, { error: 'Nur die IT darf die Demo zurücksetzen' });
      const b = await koerper(ctx);
      const praefixe = Array.isArray(b.praefixe)
        ? b.praefixe.filter((x): x is string => typeof x === 'string')
        : undefined;
      const passt = (key: string) =>
        key.startsWith('workspace:') &&
        (!praefixe?.length ||
          praefixe.some((x) => key.slice('workspace:'.length).startsWith(x)));
      const geloescht = Object.keys(ctx.store.world.kv).filter(passt).length;
      resetJson(praefixe?.length ? praefixe : undefined);
      return { ok: true, geloescht };
    });
  },
  'workspace/core'
);
