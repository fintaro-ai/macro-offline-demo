/**
 * Group A routes of the IT level (role `it-admin`): price calculation, the
 * server order and the setup suggestion. Ported from the demo backend's
 * `it.ts`.
 */
import { z } from 'zod';
import type { ItOrderPage } from '../../../../apps/web/src/features/workspace-shell/queries/it/types';
import type { Deps, GatewayApp } from '../app';
import { jsonObject, parseBody } from '../body';
import {
  bestellen,
  bestellung,
  kalkulieren,
  PREISE,
  paketWahl,
  vorschlag,
  weiter,
} from '../domain/it-setup';
import { badRequest } from '../errors';
import { requireIt } from '../identity/caller';

const ORDER_BODY = z.union([
  z.object({ weiter: z.literal(true) }),
  z.object({
    firma: z.string().max(120).optional(),
    groesse: z.union([z.literal(50), z.literal(100)]),
    datenGb: z.number(),
    agentenBudget: z.number(),
  }),
]);

const SUGGESTION_BODY = z.object({
  name: z.string().max(200).optional(),
  beschreibung: z.string().max(4000).optional(),
  groesse: z.unknown().optional(),
});

export function registerItRoutes(app: GatewayApp, deps: Deps) {
  app.get('/workspace/it/kalkulation', (c) => {
    requireIt(c.get('caller'));
    const wahl = paketWahl({
      groesse: c.req.query('groesse'),
      datenGb: c.req.query('datenGb'),
      budget: c.req.query('budget'),
    });
    return c.json(kalkulieren(wahl.groesse, wahl.datenGb, wahl.budget));
  });

  app.get('/workspace/it/bestellung', (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    const page: ItOrderPage = {
      bestellung: bestellung(caller.store),
      richtwerte: PREISE.platzhalter,
    };
    return c.json(page);
  });

  app.post('/workspace/it/bestellung', async (c) => {
    const caller = c.get('caller');
    requireIt(caller);
    const parsed = ORDER_BODY.safeParse(await jsonObject(c));
    if (!parsed.success) throw badRequest('Bestellung unvollständig');

    const body = parsed.data;
    const wer = caller.persona.name;
    if ('weiter' in body) {
      // Advancing by hand is for local runs; a vendor reports real steps.
      if (!deps.localTools) throw badRequest('Nur lokal verfügbar');
      const page: ItOrderPage = {
        bestellung: weiter(caller.store, wer, deps.now()),
        richtwerte: PREISE.platzhalter,
      };
      return c.json(page);
    }

    const wahl = paketWahl({
      groesse: body.groesse,
      datenGb: body.datenGb,
      budget: body.agentenBudget,
    });
    const firma = body.firma?.trim() || 'Firma';
    const page: ItOrderPage = {
      bestellung: bestellen(
        caller.store,
        firma,
        kalkulieren(wahl.groesse, wahl.datenGb, wahl.budget),
        wer,
        deps.now()
      ),
      richtwerte: PREISE.platzhalter,
    };
    return c.json(page);
  });

  app.post('/workspace/it/vorschlag', async (c) => {
    requireIt(c.get('caller'));
    const body = await parseBody(c, SUGGESTION_BODY, 'Ungültige Eingabe');
    return c.json(vorschlag(body.name ?? '', body.beschreibung ?? ''));
  });
}
