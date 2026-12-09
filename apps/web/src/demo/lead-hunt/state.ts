/**
 * What the lead-hunt run knows while it plays, and the parts the adapter
 * (`live-edit/adapters/lead-hunt.ts`) is built from.
 *
 * The state is derived from what happened (which leads were found, which
 * drafts are finished, which database rows exist), never from the number of
 * agents: with fewer agents some sets simply stay smaller.
 *
 * `LeadHuntDeps` is the seam to the real surfaces. The adapter only talks to
 * these interfaces, so its tests run against fakes; `wire.ts` builds the real
 * ones. All imports of the real modules here are types only.
 */
import type { LiveLocale } from '../live-edit/types';
import { databaseLinkPath } from './database-surface';
import type { DatabaseWriter } from './database-writer';
import type { EmailWriter } from './email-writer';
import { leadHuntIds } from './ids';
import type { SessionBridge } from './session-bridge';
import type { Lead, LeadProfile, LeadSurface } from './types';

export type LeadHuntState = {
  profile: LeadProfile;
  touch: boolean;
  locale: 'de' | 'en';
  /** Leads the scouts found (`lead-found`). */
  found: Set<number>;
  /** Leads whose draft is finished (`lead-draft-done`). */
  drafted: Set<number>;
  /** Leads whose database row exists (`lead-db-row base` ran). */
  rowsBase: Set<number>;
  sessionId: string;
  databaseId: string;
  /** The surface the run last asked to show. */
  surface: LeadSurface;
};

export function createLeadHuntState(input: {
  profile: LeadProfile;
  touch: boolean;
  locale: LiveLocale;
}): LeadHuntState {
  return {
    profile: input.profile,
    touch: input.touch,
    locale: input.locale,
    found: new Set(),
    drafted: new Set(),
    rowsBase: new Set(),
    sessionId: leadHuntIds.session,
    databaseId: leadHuntIds.database,
    surface: 'session',
  };
}

/** The profile's lead `n`; undefined for a number the profile does not have. */
export function leadOf(state: LeadHuntState, n: number): Lead | undefined {
  return state.profile.leads.find((lead) => lead.n === n);
}

/**
 * The closing message with its placeholders filled: `{{count}}` is the number
 * of leads that are in the database, `{{link}}` the Markdown link to it.
 */
export function closingMessage(state: LeadHuntState): string {
  const name = state.profile.databaseName[state.locale];
  const link = `[${name}](${databaseLinkPath(state.databaseId)})`;
  return state.profile.closing[state.locale]
    .replaceAll('{{count}}', String(state.rowsBase.size))
    .replaceAll('{{link}}', link);
}

/** What the adapter needs to place an agent's box on a Drafts row. */
export type LeadRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type SurfaceTarget = {
  touch: boolean;
  sessionId: string;
  databaseId: string;
};

/** The screen side of the run: which pane or page shows what. */
export interface LeadSurfaces {
  /** Shows the surface and resolves once it is mounted (rejects when the run stops). */
  show(
    surface: LeadSurface,
    target: SurfaceTarget,
    env: { signal: AbortSignal }
  ): Promise<void>;
  /** Whether the surfaces are shown one at a time (phone, floating windows). */
  showsOneSurface(target: SurfaceTarget): boolean;
  /** The box of lead `n`'s row in the Drafts list, if it is on screen now. */
  draftRowRect(lead: number): LeadRect | undefined;
}

export type LeadHuntDeps = {
  /** The world's profile (`selectProfile(bootKitId())` in the real wiring). */
  profile(): LeadProfile;
  /** The viewer's first name for the signature; empty when nobody is signed in. */
  viewerFirstName(): string;
  session: SessionBridge;
  email: EmailWriter;
  database: DatabaseWriter;
  surfaces: LeadSurfaces;
  /** Tells the console that a lead's draft was left out (discarded or sent by the visitor). */
  onSkip?: (lead: number, cause: unknown) => void;
};
