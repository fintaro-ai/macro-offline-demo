/**
 * Group A dashboard routes: the saved program with versions, undo and
 * clear, building by rules, and what the dashboard and welcome pages read.
 * Ported from the demo backend's `dashboard.ts`. There is no language
 * model yet (`ki: false`, `quelle: 'demo'`; spec question 10).
 */
import { z } from 'zod';
import type { Deps, GatewayApp } from '../app';
import { parseBody } from '../body';
import { BLOECKE } from '../domain/dashboard/blocks';
import { ABTEILUNGEN } from '../domain/dashboard/departments';
import {
  aendern,
  neuBauen,
  pruefen,
  wunschChips,
} from '../domain/dashboard/generator';
import {
  type DashboardStand,
  dashboardKey,
  LEER,
  MAX_LAENGE,
  MAX_VERSIONEN,
  stand,
} from '../domain/dashboard/state';
import { toolsFor } from '../domain/dashboard/tools';
import { abteilungFuer, einstellungen } from '../domain/workplace';
import { badRequest } from '../errors';
import { requireScreens } from '../identity/caller';
import { darf } from '../identity/rights';

const KI = false;

const SAVE_BODY = z.object({
  programm: z.string().max(MAX_LAENGE),
  anlass: z.string().optional(),
});

const BUILD_BODY = z.discriminatedUnion('modus', [
  z.object({
    modus: z.literal('aendern'),
    programm: z.string().max(MAX_LAENGE),
    wunsch: z.string().max(1000),
  }),
  z.object({
    modus: z.literal('neu'),
    wuensche: z.array(z.string()).max(50).default([]),
    freitext: z.string().max(1000).default(''),
  }),
]);

export function registerDashboardRoutes(app: GatewayApp, deps: Deps) {
  app.get('/workspace/dashboard', (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['dashboard']);
    const werkzeuge = toolsFor(caller);
    return c.json({
      ...stand(caller.store, caller.persona, werkzeuge, deps.now()),
      chips: wunschChips(caller.persona, werkzeuge),
      ki: KI,
    });
  });

  app.put('/workspace/dashboard', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['dashboard']);
    const body = await parseBody(c, SAVE_BODY, 'Dashboard zu groß');

    const check = pruefen(body.programm);
    if (!check.ok) {
      throw badRequest('Dashboard ungültig', { fehler: check.fehler });
    }

    const anlass = (body.anlass || 'Änderung').slice(0, 200);
    const now = deps.now();
    stand(caller.store, caller.persona, toolsFor(caller), now);
    const saved = caller.store.update<DashboardStand>(
      dashboardKey(caller.persona.id),
      LEER,
      (s) => ({
        programm: body.programm,
        versionen: s.programm
          ? [
              { programm: s.programm, zeit: now.toISOString(), anlass },
              ...s.versionen,
            ].slice(0, MAX_VERSIONEN)
          : s.versionen,
      })
    );
    return c.json(saved);
  });

  // Undo: restore the newest version; `?alles=1` clears it all.
  app.delete('/workspace/dashboard', (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['dashboard']);
    const alles = c.req.query('alles') === '1';
    stand(caller.store, caller.persona, toolsFor(caller), deps.now());

    const saved = caller.store.update<DashboardStand>(
      dashboardKey(caller.persona.id),
      LEER,
      (s) => {
        if (alles) return { programm: null, versionen: [] };
        const [vorher, ...rest] = s.versionen;
        if (!vorher) return s;
        return { programm: vorher.programm, versionen: rest };
      }
    );
    return c.json(saved);
  });

  app.post('/workspace/dashboard/bauen', async (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['dashboard']);
    const body = await parseBody(c, BUILD_BODY, 'Ungültige Anfrage');
    const werkzeuge = toolsFor(caller);

    if (body.modus === 'aendern') {
      const result = aendern(werkzeuge, body.programm, body.wunsch);
      return c.json({
        programm: result.programm,
        art: 'voll',
        antwort: result.antwort,
        quelle: 'demo',
      });
    }

    return c.json({
      programm: neuBauen(
        caller.persona,
        werkzeuge,
        body.wuensche,
        body.freitext,
        deps.now()
      ),
      art: 'voll',
      antwort: null,
      quelle: 'demo',
    });
  });

  app.get('/workspace/dashboard/page', (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['dashboard']);
    const werkzeuge = toolsFor(caller);
    const s = stand(caller.store, caller.persona, werkzeuge, deps.now());

    return c.json({
      programm: s.programm,
      versionen: s.versionen.length,
      werkzeuge,
      ki: KI,
      labels: Object.fromEntries(BLOECKE.map((b) => [b.id, b.label])),
      vorschlaege: wunschChips(caller.persona, werkzeuge)
        .filter((chip) => !s.programm?.includes(`${chip.id} =`))
        .slice(0, 4)
        .map((chip) => chip.label),
    });
  });

  app.get('/workspace/dashboard/welcome', (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['dashboard']);
    const p = caller.persona;
    const e = einstellungen(caller.store, p.id);
    const werkzeuge = toolsFor(caller);

    return c.json({
      vorname: p.vorname ?? p.name,
      titel: p.titel,
      chips: wunschChips(p, werkzeuge),
      werkzeuge,
      ki: KI,
      abteilungStart: e.abteilung ?? abteilungFuer(p.abteilung),
      weiseStart: e.arbeitsweise ?? null,
      chat: darf(p, 'screen:chat'),
      abteilungen: ABTEILUNGEN,
    });
  });
}
