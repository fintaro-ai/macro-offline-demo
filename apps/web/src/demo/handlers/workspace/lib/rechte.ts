/**
 * Rights through rights groups. Rights groups and data areas correspond to
 * identity-provider groups; here they live in the store and can be changed
 * on the IT level (`rights`). Always checked in the backend; the interface
 * only hides.
 */
import { PERSONAS, type Persona } from './personas';
import {
  DATENBEREICHE,
  type PersonRechte,
  RECHTE,
  type Recht,
  type RechteStand,
  STANDARD_GRUPPEN,
} from './rechte-typen';
import { SCREENS, type ScreenId } from './screens';
import { readJson, updateJson } from './store';

const KEY = 'rechte';

const STANDARD_ZUORDNUNG: Record<string, string[]> = {
  max: ['mitarbeitende', 'it'],
  lena: ['mitarbeitende', 'leitung', 'abnahme'],
  sophie: ['mitarbeitende', 'leitung', 'manufaktur'],
  jonas: ['mitarbeitende', 'leitung', 'manufaktur', 'abnahme', 'einkauf'],
  tobias: ['mitarbeitende', 'leitung'],
  anna: ['mitarbeitende', 'einkauf'],
  lukas: ['mitarbeitende', 'manufaktur'],
  david: ['mitarbeitende', 'manufaktur'],
  miriam: ['mitarbeitende', 'leitung'],
};

/** Brain areas approvers can be chosen for; the brain may add its own. */
let BRAIN_BEREICHE = new Set([
  'allgemein',
  'vertrieb',
  'projekte',
  'it',
  'instandhaltung',
]);

/** The brain's areas (ids), for checking chosen approvers. */
export function brainBereicheSetzen(ids: readonly string[]): void {
  BRAIN_BEREICHE = new Set(ids);
}

export function standardRechte(): RechteStand {
  return {
    gruppen: STANDARD_GRUPPEN.map((g) => ({ ...g, rechte: [...g.rechte] })),
    personen: Object.fromEntries(
      PERSONAS.map((p) => [
        p.id,
        {
          rechtegruppen: [...(STANDARD_ZUORDNUNG[p.id] ?? ['mitarbeitende'])],
          bereiche: [...p.gruppen],
        },
      ])
    ),
    freigeber: {},
    vierAugen: [],
    version: 2,
  };
}

export function rechteStand(): RechteStand {
  const s = readJson<RechteStand | null>(KEY, null);
  if (!s) return standardRechte();
  // Add people or groups that are new in code without overwriting the IT's changes
  const std = standardRechte();
  for (const [pid, pr] of Object.entries(std.personen)) {
    if (!s.personen[pid]) s.personen[pid] = pr;
  }
  for (const g of std.gruppen) {
    if (!s.gruppen.some((x) => x.id === g.id)) s.gruppen.push(g);
  }
  // New screens and modules always belong to the IT too
  const it = s.gruppen.find((g) => g.id === 'it');
  const stdIt = std.gruppen.find((g) => g.id === 'it');
  if (it && stdIt) {
    for (const r of stdIt.rechte) if (!it.rechte.includes(r)) it.rechte.push(r);
  }
  s.freigeber ??= {};
  s.vierAugen ??= [];
  return s;
}

const GUELTIGE_RECHTE = new Set<string>(RECHTE.map((r) => r.id));
const GUELTIGE_BEREICHE = new Set(DATENBEREICHE.map((b) => b.id));

const istObjekt = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Checks and saves a new state (IT only). Returns an error message or null. */
export function rechteSpeichern(neu: RechteStand, wer: Persona): string | null {
  if (
    !istObjekt(neu) ||
    !Array.isArray(neu.gruppen) ||
    !istObjekt(neu.personen)
  )
    return 'Ungültige Daten';
  const gruppenIds = new Set<string>();
  for (const g of neu.gruppen as unknown[]) {
    if (!istObjekt(g) || typeof g.id !== 'string')
      return 'Ungültige Rechtegruppe';
    if (!STANDARD_GRUPPEN.some((s) => s.id === g.id))
      return `Unbekannte Gruppe: ${g.id}`;
    if (gruppenIds.has(g.id)) return `Gruppe doppelt: ${g.id}`;
    gruppenIds.add(g.id);
    if (
      !Array.isArray(g.rechte) ||
      g.rechte.some((r) => !GUELTIGE_RECHTE.has(r as string))
    )
      return `Ungültiges Recht in ${g.id}`;
  }
  for (const [pid, pr] of Object.entries(
    neu.personen as Record<string, unknown>
  )) {
    if (!PERSONAS.some((p) => p.id === pid) && pid !== wer.id)
      return `Unbekannte Person: ${pid}`;
    if (!istObjekt(pr)) return 'Ungültige Daten';
    if (
      !Array.isArray(pr.rechtegruppen) ||
      pr.rechtegruppen.some((g) => !gruppenIds.has(g as string))
    )
      return 'Ungültige Rechtegruppe';
    if (
      !Array.isArray(pr.bereiche) ||
      pr.bereiche.some((b) => !GUELTIGE_BEREICHE.has(b as string))
    )
      return 'Ungültiger Datenbereich';
  }
  // Nobody locks themselves out: the IT group keeps every screen, and whoever saves stays in it.
  const it = neu.gruppen.find((g) => g.id === 'it');
  if (!it || SCREENS.some((s) => !it.rechte.includes(`screen:${s.id}`)))
    return 'Die IT-Gruppe muss alle Screens behalten.';
  if (
    wer.rolle === 'it-admin' &&
    !neu.personen[wer.id]?.rechtegruppen.includes('it')
  )
    return 'Sie können sich nicht selbst aus der IT-Gruppe nehmen.';
  const freigeber: Record<string, string[]> = {};
  for (const [b, liste] of Object.entries(
    istObjekt(neu.freigeber) ? neu.freigeber : {}
  )) {
    if (!BRAIN_BEREICHE.has(b) || !Array.isArray(liste)) continue;
    const ok = liste.filter((pid) => PERSONAS.some((p) => p.id === pid));
    if (ok.length) freigeber[b] = [...new Set(ok)];
  }
  const vierAugen = (Array.isArray(neu.vierAugen) ? neu.vierAugen : []).filter(
    (b) => typeof b === 'string' && BRAIN_BEREICHE.has(b)
  );
  updateJson<RechteStand | null>(KEY, null, () => ({
    gruppen: neu.gruppen.map((g) => {
      const std = STANDARD_GRUPPEN.find((s) => s.id === g.id)!;
      return {
        id: g.id,
        name: std.name,
        beschreibung: std.beschreibung,
        rechte: [...new Set(g.rechte)],
      };
    }),
    personen: Object.fromEntries(
      Object.entries(neu.personen).map(([pid, pr]) => [
        pid,
        {
          rechtegruppen: [...new Set(pr.rechtegruppen)],
          bereiche: [...new Set(pr.bereiche)],
        } satisfies PersonRechte,
      ])
    ),
    freigeber,
    vierAugen: [...new Set(vierAugen)],
    geaendert: { wann: new Date().toISOString(), wer: wer.name },
    version: 2,
  }));
  return null;
}

/** A person with effective rights and data areas (from the store). */
export function anwenden(p: Persona, s: RechteStand): Persona {
  const pr = s.personen[p.id] ?? {
    rechtegruppen: ['mitarbeitende'],
    bereiche: p.gruppen,
  };
  const rechte = new Set<Recht>();
  for (const gid of pr.rechtegruppen) {
    for (const r of s.gruppen.find((g) => g.id === gid)?.rechte ?? [])
      rechte.add(r);
  }
  // Explicitly chosen approvers: only they may approve in that area
  const freigabe = Object.entries(s.freigeber)
    .filter(([, l]) => l.length)
    .map(([b, l]) =>
      l.includes(p.id) ? `freigabe:${b}` : `keine-freigabe:${b}`
    );
  return {
    ...p,
    gruppen: [...new Set([...pr.bereiche, ...freigabe])],
    rechtegruppen: [...pr.rechtegruppen],
    rechte: [...rechte],
  };
}

export function mitRechten(p: Persona): Persona {
  return anwenden(p, rechteStand());
}

export function allePersonenMitRechten(): Persona[] {
  const s = rechteStand();
  return PERSONAS.map((p) => anwenden(p, s));
}

export function darf(p: Persona, recht: Recht): boolean {
  return Boolean(p.rechte?.includes(recht));
}

export function screensVon(p: Persona): ScreenId[] {
  return SCREENS.filter((s) => darf(p, `screen:${s.id}`)).map((s) => s.id);
}
