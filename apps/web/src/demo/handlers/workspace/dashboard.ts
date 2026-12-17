/**
 * The personal dashboard (original `api/dashboard`, `api/dashboard/bauen`)
 * and the data its two pages read on the server (`/app`, `/app/willkommen`).
 * A dashboard is a program of building blocks
 * (`features/workspace-shell/core/dashboard/program.ts`), saved per person
 * with up to 20 earlier versions. Without a language model, building and
 * changing follow rules (`lib/dashboard/generator.ts`), as in the original's
 * demo mode. The original streams the program; here it comes whole and the
 * page reveals it statement by statement.
 */
import { rootInfo } from '@app/features/workspace-shell/core/dashboard/program';
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { abteilungFuer, einstellungen } from './lib/arbeitsplatz';
import { ABTEILUNGEN } from './lib/dashboard/abteilungen';
import { BLOECKE, blockLabel } from './lib/dashboard/bloecke';
import { ABTEILUNG_EN } from './lib/dashboard/englisch';
import {
  demoAendern,
  demoHinzufuegen,
  demoNeu,
  kachelFuer,
  pruefen,
  standardDashboard,
  wunschChips,
} from './lib/dashboard/generator';
import { dashboardBauerAnbinden } from './lib/demo-befuellen';
import { hasLLM } from './lib/llm';
import type { Persona } from './lib/personas';
import { darf } from './lib/rechte';
import { apiMitScreen } from './lib/session';
import { englisch } from './lib/sprache';
import { readJson, updateJson, writeJson } from './lib/store';
import { werkzeugeFuer } from './lib/werkzeuge';

export type DashboardVersion = {
  programm: string;
  zeit: string;
  anlass: string;
};

export type DashboardStand = {
  programm: string | null;
  versionen: DashboardVersion[];
};

const KEY = (id: string) => `dashboard-${id}`;
const LEER: DashboardStand = { programm: null, versionen: [] };
const MAX_VERSIONEN = 20;
const MAX_LAENGE = 50_000;

function werkzeugNamen(p: Persona): string[] {
  return werkzeugeFuer(p).map((w) => w.spec.name);
}

/**
 * The person's saved dashboard. A person who never had one starts with
 * their role's (the original's demo fills them in the same way); after
 * "build anew" the empty state is saved (the old dashboard kept as a
 * version) and the welcome page comes first.
 */
function stand(p: Persona, now: Date): DashboardStand {
  const gespeichert = readJson<DashboardStand | null>(KEY(p.id), null);
  if (gespeichert) return gespeichert;
  const neu: DashboardStand = {
    programm: standardDashboard(p, werkzeugNamen(p), now),
    versionen: [],
  };
  writeJson(KEY(p.id), neu);
  return neu;
}

dashboardBauerAnbinden((p) =>
  standardDashboard(p, werkzeugNamen(p), new Date())
);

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

defineRoutes(
  'dss',
  (r) => {
    r.get('/workspace/dashboard', (ctx) => {
      const p = apiMitScreen(['dashboard']);
      if (p instanceof Response) return p;
      return {
        ...stand(p, ctx.now()),
        chips: wunschChips(p, werkzeugNamen(p)),
        ki: hasLLM(),
      };
    });

    // A new version (after building, a change, or the arrange mode)
    r.put('/workspace/dashboard', async (ctx) => {
      const p = apiMitScreen(['dashboard']);
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      const programm = b.programm;
      if (typeof programm !== 'string' || programm.length > MAX_LAENGE) {
        return status(400, { error: 'Dashboard zu groß' });
      }
      const check = pruefen(programm);
      if (!check.ok) {
        return status(400, {
          error: 'Dashboard ungültig',
          fehler: check.fehler,
        });
      }
      const anlass = String(b.anlass || 'Änderung').slice(0, 200);
      stand(p, ctx.now());
      return updateJson<DashboardStand>(KEY(p.id), LEER, (s) => {
        if (s.programm) {
          s.versionen = [
            { programm: s.programm, zeit: ctx.now().toISOString(), anlass },
            ...s.versionen,
          ].slice(0, MAX_VERSIONEN);
        }
        s.programm = programm;
        return s;
      });
    });

    // Undo: restore the last version. `?alles=1` empties the dashboard for
    // the welcome page and keeps it as a version, so undo brings it back
    // once the new one is saved.
    r.delete('/workspace/dashboard', (ctx) => {
      const p = apiMitScreen(['dashboard']);
      if (p instanceof Response) return p;
      const alles = ctx.query.get('alles') === '1';
      stand(p, ctx.now());
      return updateJson<DashboardStand>(KEY(p.id), LEER, (s) => {
        if (alles) {
          if (s.programm) {
            s.versionen = [
              {
                programm: s.programm,
                zeit: ctx.now().toISOString(),
                anlass: 'Vor dem Neubau',
              },
              ...s.versionen,
            ].slice(0, MAX_VERSIONEN);
          }
          s.programm = null;
          return s;
        }
        const [vorher, ...rest] = s.versionen;
        if (vorher) {
          s.programm = vorher.programm;
          s.versionen = rest;
        }
        return s;
      });
    });

    // A new dashboard from wishes, a change from one sentence, or one block
    // added by its id (a suggestion chip)
    r.post('/workspace/dashboard/bauen', async (ctx) => {
      const p = apiMitScreen(['dashboard']);
      if (p instanceof Response) return p;
      const b = await koerper(ctx);
      const werkzeuge = werkzeugNamen(p);
      if (b.modus === 'aendern' || b.modus === 'hinzufuegen') {
        const r =
          b.modus === 'hinzufuegen'
            ? demoHinzufuegen(
                werkzeuge,
                String(b.programm || ''),
                String(b.id || '')
              )
            : demoAendern(
                werkzeuge,
                String(b.programm || ''),
                String(b.wunsch || '')
              );
        return {
          programm: r.programm,
          art: 'voll',
          antwort: r.antwort,
          quelle: 'demo',
        };
      }
      const wuensche = Array.isArray(b.wuensche)
        ? b.wuensche.filter((w): w is string => typeof w === 'string')
        : [];
      return {
        programm: demoNeu(
          p,
          werkzeuge,
          wuensche,
          String(b.freitext || ''),
          ctx.now()
        ),
        art: 'voll',
        antwort: null,
        quelle: 'demo',
      };
    });

    // What the dashboard page reads (original `/app`, rendered on the server)
    r.get('/workspace/dashboard/page', (ctx) => {
      const p = apiMitScreen(['dashboard']);
      if (p instanceof Response) return p;
      const s = stand(p, ctx.now());
      const werkzeuge = werkzeugNamen(p);
      const ids = rootInfo(s.programm ?? '')?.ids ?? [];
      return {
        programm: s.programm,
        versionen: s.versionen.length,
        werkzeuge,
        ki: hasLLM(),
        labels: Object.fromEntries(
          BLOECKE.map((b) => [b.id, blockLabel(b.label)])
        ),
        vorschlaege: wunschChips(p, werkzeuge)
          .filter((c) => !kachelFuer(ids, c.id))
          .slice(0, 4)
          .map((c) => c.label),
      };
    });

    // What the welcome page reads (original `/app/willkommen`)
    r.get('/workspace/dashboard/welcome', () => {
      const p = apiMitScreen(['dashboard']);
      if (p instanceof Response) return p;
      const e = einstellungen(p.id);
      return {
        vorname: p.vorname,
        titel: p.titel,
        chips: wunschChips(p, werkzeugNamen(p)),
        werkzeuge: werkzeugNamen(p),
        ki: hasLLM(),
        abteilungStart: e.abteilung ?? abteilungFuer(p.abteilung),
        weiseStart: e.arbeitsweise ?? null,
        chat: darf(p, 'screen:chat'),
        abteilungen: ABTEILUNGEN.map((a) => ({
          ...a,
          ...(englisch() ? ABTEILUNG_EN[a.id] : {}),
        })),
      };
    });
  },
  'workspace/dashboard'
);
