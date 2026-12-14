/**
 * Screens, rights and rights groups, ported from the demo backend
 * (`apps/web/src/demo/handlers/workspace/lib/screens.ts`, `rechte.ts`,
 * `rechte-typen.ts`), which depend on the demo store and cannot be imported.
 * Rights come from rights groups; explicit brain approvers add
 * `freigabe:<area>` / `keine-freigabe:<area>` markers to the data areas.
 */
import type { Persona } from '../../../../apps/web/src/features/workspace-shell/core/shell-types';

export type ScreenId =
  | 'chat'
  | 'dashboard'
  | 'wissen'
  | 'sandbox'
  | 'lage'
  | 'manufaktur';

export type Recht =
  | `screen:${ScreenId}`
  | 'manufaktur:bauen'
  | 'agenten:abnehmen'
  | 'modul:lieferscheine';

export type SeitenId =
  | 'dashboard'
  | 'welcome'
  | 'communication'
  | 'brain'
  | 'brain-approvals'
  | 'sandbox'
  | 'cockpit'
  | 'workshop'
  | 'delivery-notes'
  | 'overview'
  | 'ceo'
  | 'team'
  | 'approvals'
  | 'rights'
  | 'order'
  | 'setup';

/** Screens in their order, with the shell page each opens. */
export const SCREENS: readonly { id: ScreenId; seite: SeitenId }[] = [
  { id: 'chat', seite: 'communication' },
  { id: 'dashboard', seite: 'dashboard' },
  { id: 'wissen', seite: 'brain' },
  { id: 'sandbox', seite: 'sandbox' },
  { id: 'lage', seite: 'cockpit' },
  { id: 'manufaktur', seite: 'workshop' },
];

export interface Rechtegruppe {
  id: string;
  name: string;
  beschreibung: string;
  rechte: Recht[];
}

export interface RechteStand {
  gruppen: Rechtegruppe[];
  personen: Record<string, { rechtegruppen: string[]; bereiche: string[] }>;
  /** Brain area -> people who may approve there. */
  freigeber: Record<string, string[]>;
  vierAugen: string[];
  geaendert?: { wann: string; wer: string };
  version?: number;
}

export const STANDARD_GRUPPEN: readonly Rechtegruppe[] = [
  {
    id: 'mitarbeitende',
    name: 'Mitarbeitende',
    beschreibung: 'Grundausstattung für alle',
    rechte: ['screen:chat', 'screen:dashboard', 'screen:wissen'],
  },
  {
    id: 'leitung',
    name: 'Abteilungsleitung',
    beschreibung:
      'Sieht zusätzlich, was gerade passiert, und schaut den Agenten zu',
    rechte: ['screen:lage', 'screen:sandbox'],
  },
  {
    id: 'manufaktur',
    name: 'Manufaktur',
    beschreibung: 'Darf eigene Agenten und Skills bauen',
    rechte: ['screen:manufaktur', 'manufaktur:bauen'],
  },
  {
    id: 'abnahme',
    name: 'Abnahme',
    beschreibung: 'Prüft gebaute Agenten und schaltet sie frei',
    rechte: ['screen:manufaktur', 'agenten:abnehmen'],
  },
  {
    id: 'einkauf',
    name: 'Einkauf & Lager',
    beschreibung: 'Lieferscheine prüfen und Wareneingang buchen',
    rechte: ['modul:lieferscheine'],
  },
  {
    id: 'it',
    name: 'IT',
    beschreibung: 'Alle Screens',
    rechte: [
      'screen:chat',
      'screen:dashboard',
      'screen:wissen',
      'screen:sandbox',
      'screen:lage',
      'screen:manufaktur',
      'manufaktur:bauen',
      'agenten:abnehmen',
      'modul:lieferscheine',
    ],
  },
];

/** Store key of the rights state (written by `PUT /it/rechte`, group C). */
export const RECHTE_KEY = 'rechte';

/** The rights state before the IT saved one: the standard groups only. */
export function standardRechte(): RechteStand {
  return {
    gruppen: STANDARD_GRUPPEN.map((g) => ({ ...g, rechte: [...g.rechte] })),
    personen: {},
    freigeber: {},
    vierAugen: [],
    version: 2,
  };
}

/**
 * A person with effective rights. `standard` is what the directory assigns
 * (rights groups and data areas); a saved rights state overrides it.
 */
export function anwenden(
  p: Persona,
  standard: { rechtegruppen: string[]; bereiche: string[] },
  stand: RechteStand
): Persona {
  const eigene = stand.personen[p.id] ?? standard;

  const rechte = new Set<Recht>();
  for (const gruppeId of eigene.rechtegruppen) {
    const gruppe = stand.gruppen.find((g) => g.id === gruppeId);
    for (const recht of gruppe?.rechte ?? []) rechte.add(recht);
  }

  // Explicitly chosen approvers: only they may approve in that area.
  const freigabe = Object.entries(stand.freigeber)
    .filter(([, liste]) => liste.length > 0)
    .map(([bereich, liste]) =>
      liste.includes(p.id) ? `freigabe:${bereich}` : `keine-freigabe:${bereich}`
    );

  return {
    ...p,
    gruppen: [...new Set([...eigene.bereiche, ...freigabe])],
    rechtegruppen: [...eigene.rechtegruppen],
    rechte: [...rechte],
  };
}

export function darf(p: Persona, recht: Recht): boolean {
  return p.rechte?.includes(recht) ?? false;
}

export function screensVon(p: Persona): ScreenId[] {
  return SCREENS.filter((s) => darf(p, `screen:${s.id}`)).map((s) => s.id);
}

export function screenSeite(id: ScreenId): SeitenId {
  return SCREENS.find((s) => s.id === id)?.seite ?? 'dashboard';
}
