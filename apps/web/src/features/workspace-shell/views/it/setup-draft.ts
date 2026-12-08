/**
 * The setup wizard's draft, kept in this browser so a reload continues where
 * the IT left off (as the original does); cleared once the setup ran.
 */
import { makePersistedState } from '@app/lib/persistence';
import { createStore } from 'solid-js/store';
import { z } from 'zod';

const TEAM = z.object({
  name: z.string(),
  personen: z.number(),
  kontingentEuro: z.number(),
});

const DRAFT = z.object({
  name: z.string(),
  beschreibung: z.string(),
  groesse: z.union([z.literal(50), z.literal(100)]),
  teams: z.array(TEAM),
  ziele: z.array(z.string()),
  ceoName: z.string(),
  ceoAuftrag: z.string(),
  ceoBudget: z.number(),
  agenten: z.record(
    z.string(),
    z.object({ an: z.boolean(), budget: z.number() })
  ),
  konnektoren: z.array(z.string()),
  neueAgentenFreigabe: z.boolean(),
  rabattGrenze: z.number(),
  freigeber: z.array(z.string()),
  hardwareKey: z.boolean(),
  datenGb: z.number(),
});

export type SetupDraft = z.infer<typeof DRAFT>;
export type SetupTeam = z.infer<typeof TEAM>;

/** Carries the demo store's prefix, so the demo's resets clear it. */
const STORAGE_KEY = 'macro-demo:workspace-it-setup';

/** The default teams for 50 or 100 people (demo data, in German). */
export function defaultTeams(size: 50 | 100): SetupTeam[] {
  const names =
    size === 50
      ? ['Vertrieb', 'Service', 'Projekte', 'Verwaltung', 'Fertigung']
      : [
          'Vertrieb',
          'Service',
          'Projekte',
          'Verwaltung',
          'Fertigung',
          'Konstruktion',
          'Einkauf',
          'Instandhaltung',
          'Logistik',
          'Geschäftsführung',
        ];
  return names.map((name) => ({ name, personen: 10, kontingentEuro: 10 }));
}

function read(): SetupDraft | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = DRAFT.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

const STORAGE = {
  restore: () => read(),
  write: (value: SetupDraft) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      // Private mode or a full store: the draft lives only in the page.
    }
  },
};

export function clearSetupDraft() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing kept.
  }
}

/** The draft as a store, restored from and written to this browser. */
export function createSetupDraft(start: SetupDraft) {
  const [draft, setDraft] = makePersistedState(createStore(start), {
    storages: STORAGE,
  });
  return [draft, setDraft] as const;
}
