/**
 * "Find me leads": six agents find companies, write outreach drafts into Mail
 * and fill a "Leads" database, while the visitor's agent session narrates.
 * One scene over three surfaces (session, Mail, database): the lead-hunt
 * adapter (`adapters/lead-hunt.ts`) switches them with its own ops, because
 * a scene has one file. The plans come from `lead-hunt/timeline.ts`.
 *
 * `timelines` is read when a run starts (after `prepare`), so the typed text
 * is the draft text of the booted kit's world (`lead-hunt/profiles`).
 */

import { bootKitId } from '../../agent/persona/current';
import { leadHuntIds } from '../../lead-hunt/ids';
import { selectProfile } from '../../lead-hunt/profile';
import { routeFor } from '../../lead-hunt/surfaces';
import {
  buildLeadHuntTimelines,
  LEAD_HUNT_AGENTS,
} from '../../lead-hunt/timeline';
import { registerLiveScene } from '../registry';
import type { AgentTimeline, LiveScene } from '../types';

export const LEAD_HUNT: LiveScene = {
  id: 'lead-hunt',
  kind: 'email',
  titleKey: 'demoLeadHunt.sceneTitle',
  descriptionKey: 'demoLeadHunt.sceneDescription',
  agents: LEAD_HUNT_AGENTS,
  parallel: true,
  minAgents: 3,
  file: {
    id: leadHuntIds.file,
    fileType: 'email',
    name: {
      de: 'Leads finden: Entwürfe und Datenbank',
      en: 'Find leads: drafts and database',
    },
    created: true,
    route: ({ touch }) =>
      routeFor('session', {
        touch,
        sessionId: leadHuntIds.session,
        databaseId: leadHuntIds.database,
      }),
  },
  get timelines(): readonly AgentTimeline[] {
    return buildLeadHuntTimelines('full', selectProfile(bootKitId()));
  },
};

registerLiveScene(LEAD_HUNT);
