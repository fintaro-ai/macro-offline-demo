/**
 * The flagship live scene: five agents work on one project, "Angebot
 * Donautal", at the same time, each in its own file of a different kind.
 * Mara writes the offer text (a note), Noor fills the price table (a
 * spreadsheet), Lena drafts the cover mail (a Mail draft that is never sent),
 * Elias builds the one-page overview (an HTML file with its preview) and Pavel
 * updates the task list (a checklist note). A board docked at the left lists
 * each agent with its state, its file and an Open button; the visitor can
 * hold one agent while the others carry on; the run ends with a summary card.
 *
 * One scene, one `kind: 'team'`: the composite adapter (`team-adapter.ts`)
 * routes each agent's steps to the editor that plays its file. The run is
 * about 90 seconds at normal speed, works offline and restores every file to
 * its seed on a second run.
 */
import { registerSheetSeed } from '../../adapters/sheet-seeds';
import { registerLiveScene } from '../../registry';
import type { AgentSpec, AgentTimeline, LiveScene } from '../../types';
import { text } from './offer-data';
import { dashboardSteps } from './plan-dashboard';
import { mailSteps } from './plan-mail';
import { offerSteps } from './plan-offer';
import { pricesSteps } from './plan-prices';
import { tasksSteps } from './plan-tasks';
import {
  partById,
  primaryPart,
  TEAM_SCENE_ID,
  type TeamPartId,
} from './team-parts';
import { nominalDurationMs, stretchWaits } from './timing';

export const TEAM_AGENTS: readonly AgentSpec[] = [
  { id: 'mara', name: 'Mara', color: 'violet', role: 'writer' },
  { id: 'noor', name: 'Noor', color: 'teal', role: 'analyst' },
  { id: 'lena', name: 'Lena', color: 'orange', role: 'editor' },
  { id: 'elias', name: 'Elias', color: 'blue', role: 'designer' },
  { id: 'pavel', name: 'Pavel', color: 'green', role: 'reviewer' },
];

/** When each agent starts, in script milliseconds: they come in one after another within a few seconds. */
export const START_DELAYS: Record<string, number> = {
  mara: 0,
  noor: 2200,
  lena: 9000,
  elias: 4200,
  pavel: 1200,
};

/**
 * How long each agent works at speed 1 (script milliseconds): the scene runs
 * about 90 seconds, and every agent is busy for most of it, so the board shows
 * several writing at once.
 */
const WORK_MS = {
  mara: 70_000,
  noor: 72_000,
  lena: 62_000,
  elias: 78_000,
} as const;

function buildTimelines(): AgentTimeline[] {
  const mara = stretchWaits(offerSteps(), WORK_MS.mara, 'mara');
  const noor = stretchWaits(pricesSteps(), WORK_MS.noor, 'noor');
  const lena = stretchWaits(mailSteps(), WORK_MS.lena, 'lena');
  const elias = stretchWaits(dashboardSteps(), WORK_MS.elias, 'elias');
  const endOf = (agent: string, steps: typeof mara): number =>
    (START_DELAYS[agent] ?? 0) + nominalDurationMs(steps, agent);
  const doneAt: Partial<Record<TeamPartId, number>> = {
    offer: endOf('mara', mara),
    prices: endOf('noor', noor),
    mail: endOf('lena', lena),
    dashboard: endOf('elias', elias),
  };
  const pavel = tasksSteps(doneAt, START_DELAYS.pavel ?? 0);
  return [
    { agent: 'mara', startDelayMs: START_DELAYS.mara, steps: mara },
    { agent: 'noor', startDelayMs: START_DELAYS.noor, steps: noor },
    { agent: 'lena', startDelayMs: START_DELAYS.lena, steps: lena },
    { agent: 'elias', startDelayMs: START_DELAYS.elias, steps: elias },
    { agent: 'pavel', startDelayMs: START_DELAYS.pavel, steps: pavel },
  ];
}

const prices = partById('prices');
if (prices) {
  registerSheetSeed(prices.file.id, {
    sheets: [{ name: text('Kalkulation', 'Calculation') }],
  });
}

export const AGENT_TEAM: LiveScene = {
  id: TEAM_SCENE_ID,
  kind: 'team',
  titleKey: 'demoLiveTeam.sceneAgentTeamTitle',
  descriptionKey: 'demoLiveTeam.sceneAgentTeamDescription',
  agents: TEAM_AGENTS,
  parallel: true,
  minAgents: 2,
  file: primaryPart().file,
  timelines: buildTimelines(),
};

registerLiveScene(AGENT_TEAM);
