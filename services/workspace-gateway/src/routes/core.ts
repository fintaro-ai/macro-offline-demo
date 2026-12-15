/**
 * Group A core routes: the profile (`/me`), workplace settings and a task
 * to a colleague. Ported from the demo backend's `core.ts`; the task goes
 * through Macro's own channels as the caller.
 */

import { z } from 'zod';
import type {
  Einstellungen,
  WorkspaceMe,
} from '../../../../apps/web/src/features/workspace-shell/core/shell-types';
import type { Deps, GatewayApp } from '../app';
import { jsonObject, parseBody } from '../body';
import {
  ABTEILUNGS_VORLAGEN,
  ARBEITSWEISEN,
  einstellungen,
  einstellungenKey,
  seitenVon,
  startseiteFuer,
} from '../domain/workplace';
import { badRequest, forbidden } from '../errors';
import { darf } from '../identity/rights';

/** Invalid values are ignored, as the spec says, not refused. */
const WORKPLACE_BODY = z.object({
  abteilung: z.enum(ABTEILUNGS_VORLAGEN).optional().catch(undefined),
  arbeitsweise: z.enum(ARBEITSWEISEN).optional().catch(undefined),
});

/**
 * Bot principals (`bot|…`). Macro's agent teammates are not caught by it:
 * they are ordinary `macro|…` users with `isAgent`, which only their own
 * session reveals.
 */
export const AGENT_PREFIX = 'bot|';

const TASK_BODY = z.object({
  an: z.string().catch(''),
  text: z
    .string()
    .catch('')
    .transform((text) => text.trim().slice(0, 300)),
});

export function registerCoreRoutes(app: GatewayApp, deps: Deps) {
  app.get('/workspace/me', (c) => {
    const { persona, store } = c.get('caller');
    const me: WorkspaceMe = {
      persona,
      startPage: startseiteFuer(store, persona),
      screens: seitenVon(persona),
      istIT: persona.rolle === 'it-admin',
      einstellungen: einstellungen(store, persona.id),
    };
    return c.json(me);
  });

  app.put('/workspace/arbeitsplatz', async (c) => {
    const { persona, store } = c.get('caller');
    const body = await parseBody(c, WORKPLACE_BODY, 'Ungültige Eingabe');
    const saved = store.update<Einstellungen>(
      einstellungenKey(persona.id),
      {},
      (current) => ({
        ...current,
        ...(body.abteilung ? { abteilung: body.abteilung } : {}),
        ...(body.arbeitsweise ? { arbeitsweise: body.arbeitsweise } : {}),
      })
    );
    return c.json({ ok: true, einstellungen: saved });
  });

  // A task for a colleague: a message in the direct message, as the sender.
  app.post('/workspace/team/aufgabe', async (c) => {
    const caller = c.get('caller');
    const { an, text } = TASK_BODY.parse(await jsonObject(c));
    if (!text) throw badRequest('Bitte beschreiben Sie die Aufgabe kurz.');

    // Chat first: without it nothing is asked of Macro.
    if (!darf(caller.persona, 'screen:chat')) {
      throw forbidden(
        'Aufgaben werden über den Chat zugestellt – der ist für Sie nicht freigeschaltet.'
      );
    }

    // Bot principals (`bot|…`) are no colleagues; agents get tasks through delegation.
    if (an.startsWith(AGENT_PREFIX)) {
      throw badRequest('Aufgaben an Agenten gehen über „Delegieren“.');
    }

    // `an` is the colleague's person id in the caller's tenant.
    const kollege = deps.directory.byPersonId(caller.tenant, an);
    const moeglich =
      kollege !== null &&
      kollege.macroUserId !== caller.persona.userId &&
      !kollege.macroUserId.startsWith(AGENT_PREFIX);
    const team = moeglich ? await deps.macro.teamMemberIds(caller.auth) : [];
    if (!kollege || !team.includes(kollege.macroUserId)) {
      throw forbidden('Diese Person ist nicht in Ihrem Team.');
    }
    const kollegeUserId = kollege.macroUserId;

    const raum = await deps.macro.directMessage(caller.auth, kollegeUserId);
    await deps.macro.postMessage(
      caller.auth,
      raum,
      `📌 Aufgabe für Sie: ${text}`
    );

    const vorname = kollege.vorname ?? kollege.name?.split(/\s+/)[0];
    const meldung = vorname
      ? `Aufgabe an ${vorname} geschickt.`
      : 'Aufgabe geschickt.';
    return c.json({ ok: true, meldung });
  });
}
