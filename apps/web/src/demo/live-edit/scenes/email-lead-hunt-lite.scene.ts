/**
 * The short "Find me leads": three agents (Mara finds and scores, Elias
 * writes, Pavel fills the database) and three leads. Same surfaces and
 * adapter as `email-lead-hunt.scene.ts`; only the plans differ.
 */
import { bootKitId } from '../../agent/persona/current';
import { leadHuntIds } from '../../lead-hunt/ids';
import { selectProfile } from '../../lead-hunt/profile';
import { routeFor } from '../../lead-hunt/surfaces';
import {
  buildLeadHuntTimelines,
  LEAD_HUNT_LITE_AGENTS,
} from '../../lead-hunt/timeline';
import { registerLiveScene } from '../registry';
import type { AgentTimeline, LiveScene } from '../types';

export const LEAD_HUNT_LITE: LiveScene = {
  id: 'lead-hunt-lite',
  kind: 'email',
  titleKey: 'demoLeadHunt.sceneLiteTitle',
  descriptionKey: 'demoLeadHunt.sceneLiteDescription',
  agents: LEAD_HUNT_LITE_AGENTS,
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
    return buildLeadHuntTimelines('lite', selectProfile(bootKitId()));
  },
};

registerLiveScene(LEAD_HUNT_LITE);
