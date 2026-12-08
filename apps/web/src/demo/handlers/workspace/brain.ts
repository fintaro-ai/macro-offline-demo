/**
 * The brain's HTTP surface (original `api/brain/[tool]`, `api/brain/vorschlaege`,
 * `api/wissen/netz`) plus the data the brain and approvals pages read on the
 * server. Every answer holds only what the signed-in person may see: notes of
 * their departments or projects.
 */
import { match } from 'ts-pattern';
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { brain, nutzer, wissensnetz } from './lib/brain';
import { BEREICHE, PROJEKTE } from './lib/brain/data';
import { darfFreigeben, darfSehen } from './lib/brain/test-brain';
import type {
  Vorschlag,
  VorschlagAktion,
  VorschlagQuelle,
} from './lib/brain/types';
import { inselAnbinden } from './lib/insel';
import type { Persona } from './lib/personas';
import {
  allePersonenMitRechten,
  brainBereicheSetzen,
  darf,
} from './lib/rechte';
import { apiMitScreen, apiPersona } from './lib/session';
import { brainAnbinden } from './lib/werkzeuge';

brainBereicheSetzen(Object.keys(BEREICHE));

type Body = Record<string, unknown>;

async function body(ctx: DemoCtx): Promise<Body> {
  try {
    const b = await ctx.json<unknown>();
    return b && typeof b === 'object' ? (b as Body) : {};
  } catch {
    return {};
  }
}

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const fehler = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Waiting for me: I may release, did not write it, did not check it in a handover, gave no first release. */
function wartetAufMich(
  v: Vorschlag,
  p: Persona,
  darfB: Record<string, boolean>
) {
  return (
    v.status === 'offen' &&
    darfB[v.bereich] &&
    v.autor.id !== p.id &&
    v.geprueftVon?.id !== p.id &&
    v.ersteFreigabe?.id !== p.id
  );
}

/** Proposals waiting for this person (the island and the `freigaben_offen` tool). */
function offeneFuer(p: Persona) {
  const u = nutzer(p);
  const darfB = Object.fromEntries(
    brain()
      .start(u)
      .bereiche.map((b) => [b.id, b.darfFreigeben])
  );
  return brain()
    .vorschlaege(u)
    .filter((v) => wartetAufMich(v, p, darfB));
}

/**
 * A search excerpt as readable text (no table, link, emphasis or heading
 * marks): every excerpt the interface shows is plain text.
 */
function lesbar(ausschnitt: string) {
  return ausschnitt
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
    .replace(/\[\[([^\]]*)\]\]/g, (_, x: string) =>
      (x.split('/').pop() ?? x).replace(/\.md$/, '')
    )
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*\|?\s*-{3,}.*$/gm, ' ')
    .replace(/[#|*_>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

brainAnbinden({
  offeneFreigaben: (p) =>
    offeneFuer(p).map((v) => ({
      titel: v.titel,
      art: v.einschaetzung.art,
      autor: v.autor.name,
      bereich: v.bereich,
    })),
  neu: (p) =>
    brain()
      .start(nutzer(p))
      .zuletztGeaendert.map(({ pfad, titel, aktualisiert, autor }) => ({
        pfad,
        titel,
        aktualisiert,
        autor,
      })),
  suche: (p, frage, filter) => {
    // Every note once
    const gesehen = new Set<string>();
    const rows: { titel: string; pfad: string; ausschnitt: string }[] = [];
    for (const t of brain().suche(nutzer(p), frage, 12, filter)) {
      if (gesehen.has(t.pfad)) continue;
      gesehen.add(t.pfad);
      rows.push({
        titel: t.titel,
        pfad: t.pfad,
        ausschnitt: lesbar(t.ausschnitt),
      });
    }
    return rows;
  },
});

inselAnbinden({ wissenFreigaben: (p) => offeneFuer(p).length });

const AKTIONEN: readonly VorschlagAktion[] = [
  'uebernehmen',
  'ablehnen',
  'rueckfrage',
  'zuruecknehmen',
];
const QUELLEN_AUS_BROWSER: readonly VorschlagQuelle[] = ['chat', 'dashboard'];

defineRoutes(
  'dss',
  (r) => {
    /** The six brain tools (for chat, dashboard and the pages). */
    r.post('/workspace/brain/:tool', async (ctx) => {
      const p = apiMitScreen(['chat', 'wissen'], ['hr', 'it-admin']);
      if (p instanceof Response) return p;
      const b = await body(ctx);
      const u = nutzer(p);
      const br = brain();
      try {
        return match(ctx.params.tool)
          .with('start', () => br.start(u))
          .with('ls', () => br.ls(u, b.pfad ? str(b.pfad) : undefined))
          .with('lesen', () => {
            const d = br.lesen(u, str(b.pfad));
            if (!d)
              return status(404, { error: 'Nicht gefunden oder kein Zugriff' });
            // Department and project names come along (the interface knows only ids)
            return {
              ...d,
              abteilungTitel: BEREICHE[d.bereich]?.titel ?? d.bereich,
              projektTitel: Object.fromEntries(
                (d.projekte ?? []).map((id) => [id, PROJEKTE[id]?.titel ?? id])
              ),
            };
          })
          .with('grep', () =>
            br.grep(u, str(b.muster), b.bereich ? str(b.bereich) : undefined)
          )
          .with('suche', () =>
            br
              .suche(
                u,
                str(b.frage),
                typeof b.k === 'number' ? b.k : undefined,
                {
                  ...(b.abteilung ? { abteilung: str(b.abteilung) } : {}),
                  ...(b.projekt ? { projekt: str(b.projekt) } : {}),
                }
              )
              .map((t) => ({ ...t, ausschnitt: lesbar(t.ausschnitt) }))
          )
          .with('vorschlagen', () =>
            // Only known fields — `geprueftVon` and the like never come from the browser.
            br.vorschlagen(u, {
              bereich: str(b.bereich),
              projekte: Array.isArray(b.projekte)
                ? b.projekte.map(String).slice(0, 10)
                : undefined,
              pfad: b.pfad ? str(b.pfad) : undefined,
              titel: str(b.titel).slice(0, 200),
              inhalt: str(b.inhalt).slice(0, 10000),
              begruendung: b.begruendung
                ? str(b.begruendung).slice(0, 1000)
                : undefined,
              quelle: QUELLEN_AUS_BROWSER.find((q) => q === b.quelle) ?? 'chat',
            })
          )
          .otherwise(() => status(404, { error: 'Unbekanntes Werkzeug' }));
      } catch (e) {
        return status(400, { error: fehler(e) });
      }
    });

    r.get('/workspace/brain/vorschlaege', () => {
      const p = apiMitScreen(['wissen'], ['hr', 'it-admin']);
      if (p instanceof Response) return p;
      return brain().vorschlaege(nutzer(p));
    });

    r.post('/workspace/brain/vorschlaege', async (ctx) => {
      const p = apiMitScreen(['wissen'], ['hr', 'it-admin']);
      if (p instanceof Response) return p;
      const b = await body(ctx);
      const aktion = AKTIONEN.find((a) => a === b.aktion);
      if (!aktion) return status(403, { error: 'Unbekannte Aktion' });
      try {
        return brain().entscheiden(
          nutzer(p),
          str(b.id),
          aktion,
          b.notiz ? str(b.notiz) : undefined,
          Array.isArray(b.projekte)
            ? { projekte: b.projekte.map(String).slice(0, 10) }
            : undefined
        );
      } catch (e) {
        return status(403, { error: fehler(e) });
      }
    });

    r.get('/workspace/wissen/netz', () => {
      const p = apiPersona();
      if (p instanceof Response) return p;
      if (!darf(p, 'screen:wissen'))
        return status(403, { error: 'Kein Zugriff' });
      return wissensnetz(nutzer(p));
    });

    /** What the brain page (`/app/wissen`) read on the server. */
    r.get('/workspace/wissen', () => {
      const p = apiMitScreen(['wissen']);
      if (p instanceof Response) return p;
      const u = nutzer(p);
      const start = brain().start(u);
      const liste = brain().vorschlaege(u);
      const darfB = Object.fromEntries(
        start.bereiche.map((b) => [b.id, b.darfFreigeben])
      );
      return {
        start,
        offen: liste.filter((v) => wartetAufMich(v, p, darfB)).length,
        eigene: liste.filter(
          (v) =>
            v.autor.id === p.id &&
            (v.status === 'offen' || v.status === 'rueckfrage')
        ).length,
        freigabe: start.bereiche
          .filter((b) => b.darfFreigeben)
          .map((b) => b.titel),
      };
    });

    /** What the approvals page (`/app/freigaben`) read on the server. */
    r.get('/workspace/freigaben/wissen', () => {
      const p = apiMitScreen(['wissen'], ['hr', 'it-admin']);
      if (p instanceof Response) return p;
      const u = nutzer(p);
      const liste = brain().vorschlaege(u);
      const start = brain().start(u);
      // Rights come from the brain itself, not from a table of their own.
      const darfB: Record<string, boolean> = Object.fromEntries(
        start.bereiche.map((b) => [b.id, b.darfFreigeben])
      );
      const personen = allePersonenMitRechten();
      // Who may release where — so nobody waits on "someone else".
      const freigeber = Object.fromEntries(
        Object.keys(BEREICHE).map((id) => [
          id,
          personen
            .filter((x) => darfFreigeben(x, id))
            .map((x) => ({ id: x.id, name: x.name })),
        ])
      );
      // Who sees what — so "Who sees this?" is right while projects change
      const sicht = {
        personen: personen.map((x) => ({
          id: x.id,
          name: x.name,
          titel: x.titel,
        })),
        abteilung: Object.fromEntries(
          Object.keys(BEREICHE).map((id) => [
            id,
            personen
              .filter((x) => darfSehen(x, { bereich: id }))
              .map((x) => x.id),
          ])
        ),
        projekt: Object.fromEntries(
          Object.keys(PROJEKTE).map((id) => [
            id,
            personen
              .filter((x) => darfSehen(x, { bereich: '', projekte: [id] }))
              .map((x) => x.id),
          ])
        ),
      };
      return {
        liste,
        darf: darfB,
        bereichTitel: Object.fromEntries(
          Object.entries(BEREICHE).map(([id, b]) => [id, b.titel])
        ),
        projektTitel: Object.fromEntries(
          Object.entries(PROJEKTE).map(([id, pr]) => [id, pr.titel])
        ),
        sicht,
        ich: p.id,
        freigeber,
        offen: liste.filter((v) => wartetAufMich(v, p, darfB)).length,
      };
    });
  },
  'workspace-brain'
);
