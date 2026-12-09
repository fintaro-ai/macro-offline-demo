/**
 * The real parts of the lead-hunt scenes, handed to the composite adapter
 * (`live-edit/adapters/lead-hunt.ts`): the world's profile, the agent session,
 * the mail writer, the Leads database writer and the layout switching.
 *
 * The adapter finds this module by glob and loads it when a lead-hunt scene
 * starts, so the plain page carries none of it. Nothing here sends a request:
 * every part writes the demo's own store.
 *
 * Wiring notes (from the packages' own reports):
 * - The mail writer's `onFlush` publishes `soupUpdates` patches for the touched
 *   draft threads, because Mail's list re-reads after `refresh_email` only
 *   every few seconds while the app's cache follows patches at once.
 * - The database writer emits its own `database_changed` frame on create and
 *   purge, so an open Drive list sees the database appear and go.
 */
import { bootKitId } from '../agent/persona/current';
import { getDemoStore } from '../store/current';
import { createDatabaseWriter } from './database-writer';
import { draftRowRect, publishDraftPatches } from './email-surface';
import { createEmailWriter, viewerFirstName } from './email-writer';
import { selectProfile } from './profile';
import { createSessionBridge } from './session-bridge';
import type { LeadHuntDeps } from './state';
import { showSurface, showsOneSurface } from './surfaces';

/** The parts a caller may replace (tests: other surfaces or writers). */
export type LeadHuntDepsOverrides = Partial<LeadHuntDeps>;

/** The real writers and surfaces; one set per page, used by every run. */
export function createLeadHuntDeps(
  overrides: LeadHuntDepsOverrides = {}
): LeadHuntDeps {
  const deps: LeadHuntDeps = {
    profile: () => selectProfile(bootKitId()),
    viewerFirstName: () => viewerFirstName(getDemoStore()),
    session: createSessionBridge(),
    email: createEmailWriter({ onFlush: publishDraftPatches }),
    database: createDatabaseWriter(),
    surfaces: {
      show: showSurface,
      showsOneSurface,
      draftRowRect,
    },
  };
  return { ...deps, ...overrides };
}
