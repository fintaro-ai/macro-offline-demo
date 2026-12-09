import { describe, expect, it } from 'vitest';
import { liveScene, registerLiveScene } from '../live-edit/registry';
import { LEAD_HUNT } from '../live-edit/scenes/email-lead-hunt.scene';
import { LEAD_HUNT_LITE } from '../live-edit/scenes/email-lead-hunt-lite.scene';
import {
  AGENT_COLORS,
  AGENT_ROLES,
  type AgentTimeline,
  type LiveLocale,
  type LiveScene,
  type LiveText,
  type PlanStep,
} from '../live-edit/types';
import { defaultProfile } from './profiles/default';
import { fintaroProfile } from './profiles/fintaro';
import { kiraProfile } from './profiles/kira';
import {
  buildLeadHuntTimelines,
  LEAD_HUNT_SCENE_IDS,
  LEAD_OP_KINDS,
  type LeadHuntVariant,
  replayTimeline,
  type ScheduledStep,
} from './timeline';
import type { LeadProfile } from './types';

const PROFILES: readonly LeadProfile[] = [
  defaultProfile,
  fintaroProfile,
  kiraProfile,
];
const LOCALES: readonly LiveLocale[] = ['de', 'en'];

type Event = {
  agent: string;
  at: number;
  kind: string;
  lead?: number;
  phase?: string;
  surface?: string;
};

/** Replays the agents that play with `count` agents, as the session would. */
function replayScene(
  scene: LiveScene,
  variant: LeadHuntVariant,
  profile: LeadProfile,
  options: { count: number; runId: number; locale: LiveLocale }
): { events: Event[]; endMs: number } {
  const timelines = buildLeadHuntTimelines(variant, profile);
  const events: Event[] = [];
  let endMs = 0;
  for (const agent of scene.agents.slice(0, options.count)) {
    const timeline = timelines.find((each) => each.agent === agent.id);
    if (!timeline) continue;
    const replay = replayTimeline(timeline, {
      sceneId: scene.id,
      runId: options.runId,
      locale: options.locale,
    });
    endMs = Math.max(endMs, replay.endMs);
    for (const { at, step } of replay.steps) {
      if (step.kind !== 'op') continue;
      events.push({
        agent: agent.id,
        at,
        kind: step.op.kind,
        lead: typeof step.op.lead === 'number' ? step.op.lead : undefined,
        phase: typeof step.op.phase === 'string' ? step.op.phase : undefined,
        surface:
          typeof step.op.surface === 'string' ? step.op.surface : undefined,
      });
    }
  }
  return { events, endMs };
}

function timeOf(
  events: readonly Event[],
  kind: string,
  lead?: number,
  phase?: string
): number | undefined {
  return events.find(
    (event) =>
      event.kind === kind &&
      (lead === undefined || event.lead === lead) &&
      (phase === undefined || event.phase === phase)
  )?.at;
}

const RUNS = [1, 2, 3, 7, 19, 40, 77];

describe('scenes', () => {
  it('are registered and valid', () => {
    expect(liveScene('lead-hunt')).toBe(LEAD_HUNT);
    expect(liveScene('lead-hunt-lite')).toBe(LEAD_HUNT_LITE);
    expect(() => registerLiveScene(LEAD_HUNT)()).not.toThrow();
    expect(() => registerLiveScene(LEAD_HUNT_LITE)()).not.toThrow();
  });

  it.each([LEAD_HUNT, LEAD_HUNT_LITE])('$id has valid agents', (scene) => {
    const ids = scene.agents.map((agent) => agent.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const agent of scene.agents) {
      expect(AGENT_ROLES).toContain(agent.role);
      expect(AGENT_COLORS).toContain(agent.color);
    }
    expect(scene.kind).toBe('email');
    expect(scene.parallel).toBe(true);
    expect(scene.minAgents).toBe(3);
    // The first three agents are the ones that must always play.
    expect(ids.slice(0, 3)).toEqual(['mara', 'elias', 'pavel']);
    // One timeline per agent, each naming a known agent.
    const timelineAgents = scene.timelines.map((each) => each.agent);
    expect(timelineAgents).toEqual(ids);
  });

  it('keeps the agent order of the spec in the full scene', () => {
    expect(LEAD_HUNT.agents.map((agent) => agent.id)).toEqual([
      'mara',
      'elias',
      'pavel',
      'noor',
      'tilda',
      'ines',
    ]);
    expect(LEAD_HUNT_LITE.agents).toHaveLength(3);
  });

  it('uses the default world when no kit is booted', () => {
    expect(LEAD_HUNT.timelines).toEqual(
      buildLeadHuntTimelines('full', defaultProfile)
    );
  });
});

describe.each(PROFILES)('plans in the $id world', (profile) => {
  const full = buildLeadHuntTimelines('full', profile);
  const lite = buildLeadHuntTimelines('lite', profile);

  function steps(timelines: readonly AgentTimeline[]): PlanStep[] {
    return timelines.flatMap((timeline) => [...timeline.steps]);
  }

  function texts(plan: readonly PlanStep[]): LiveText[] {
    return plan.flatMap((step) =>
      step.kind === 'status' || step.kind === 'type' ? [step.text] : []
    );
  }

  it('has de and en text in every step', () => {
    for (const text of [...texts(steps(full)), ...texts(steps(lite))]) {
      expect(text.de.trim().length).toBeGreaterThan(0);
      expect(text.en.trim().length).toBeGreaterThan(0);
    }
  });

  it('uses only lead ops, subject/body typing and draft cursors', () => {
    for (const step of [...steps(full), ...steps(lite)]) {
      if (step.kind === 'op') {
        expect(LEAD_OP_KINDS as readonly string[]).toContain(step.op.kind);
      }
      if (step.kind === 'type') {
        expect(step.target).toMatch(/^(subject|body):[1-6]$/);
      }
      if (step.kind === 'move') {
        expect(step.position.target).toMatch(/^draft:[1-6]$/);
      }
    }
  });

  it('keeps chip texts to regions and activities, no company, city or industry', () => {
    const forbidden = PROFILES.flatMap((each) =>
      each.leads.flatMap((lead) => [
        lead.company,
        lead.city,
        lead.industry.de,
        lead.industry.en,
      ])
    ).map((word) => word.toLowerCase());

    for (const step of [...steps(full), ...steps(lite)]) {
      if (step.kind !== 'status') continue;
      for (const locale of LOCALES) {
        const text = step.text[locale].toLowerCase();
        for (const word of forbidden) expect(text).not.toContain(word);
      }
    }
  });

  it('types the world’s own subject and body for each lead', () => {
    const typed = steps(full).flatMap((step) =>
      step.kind === 'type' ? [step] : []
    );

    for (const lead of profile.leads) {
      const subject = typed.find((step) => step.target === `subject:${lead.n}`);
      const body = typed.find((step) => step.target === `body:${lead.n}`);
      expect(subject?.text).toEqual(lead.subject);
      expect(body?.text).toEqual(lead.body);
    }
    expect(typed).toHaveLength(12);
  });

  describe.each(LOCALES)('in %s', (locale) => {
    it.each([3, 4, 5, 6])(
      'orders draft, found and database moments for %i agents',
      (count) => {
        for (const runId of RUNS) {
          const { events } = replayScene(LEAD_HUNT, 'full', profile, {
            count,
            runId,
            locale,
          });
          const present = new Set(
            LEAD_HUNT.agents.slice(0, count).map((agent) => agent.id)
          );
          const writerOf = (lead: number) => (lead <= 3 ? 'elias' : 'tilda');
          const scoutOf = (lead: number) => (lead <= 3 ? 'mara' : 'noor');
          const drafted: number[] = [];

          for (let lead = 1; lead <= 6; lead += 1) {
            const found = timeOf(events, 'lead-found', lead);
            const opened = timeOf(events, 'lead-draft-open', lead);
            const done = timeOf(events, 'lead-draft-done', lead);
            const base = timeOf(events, 'lead-db-row', lead, 'base');
            const rest = timeOf(events, 'lead-db-row', lead, 'rest');

            expect(found !== undefined).toBe(present.has(scoutOf(lead)));
            expect(opened !== undefined).toBe(present.has(writerOf(lead)));
            // Elias or Tilda never draft what nobody found.
            if (opened !== undefined && found !== undefined) {
              expect(opened - found).toBeGreaterThanOrEqual(1200);
            }
            if (done !== undefined) {
              drafted.push(lead);
              expect(done).toBeGreaterThan(opened ?? Infinity);
              expect(base).toBeGreaterThan(done);
            }
            // The rest of a row follows its base cells.
            expect(rest).toBeGreaterThan(base ?? Infinity);
          }

          const database = timeOf(events, 'lead-show');
          expect(database).toBeDefined();
          const shown = events.find(
            (event) =>
              event.kind === 'lead-show' && event.surface === 'database'
          );
          const lastDone = Math.max(
            ...events
              .filter((event) => event.kind === 'lead-draft-done')
              .map((event) => event.at)
          );
          expect(shown?.at).toBeGreaterThan(lastDone);
          expect(timeOf(events, 'lead-db-create')).toBeLessThanOrEqual(
            shown?.at ?? 0
          );
          expect(drafted.length).toBe(
            (present.has('elias') ? 3 : 0) + (present.has('tilda') ? 3 : 0)
          );
        }
      }
    );

    it('stays within 70-90 s with six agents and in 40-60 s when lite', () => {
      for (const runId of RUNS) {
        const fullRun = replayScene(LEAD_HUNT, 'full', profile, {
          count: 6,
          runId,
          locale,
        });
        const liteRun = replayScene(LEAD_HUNT_LITE, 'lite', profile, {
          count: 3,
          runId,
          locale,
        });

        expect(fullRun.endMs).toBeGreaterThanOrEqual(70_000);
        expect(fullRun.endMs).toBeLessThanOrEqual(90_000);
        expect(liteRun.endMs).toBeGreaterThanOrEqual(40_000);
        expect(liteRun.endMs).toBeLessThanOrEqual(60_000);
      }
    });

    it('follows the storyboard moments', () => {
      const { events } = replayScene(LEAD_HUNT, 'full', profile, {
        count: 6,
        runId: 1,
        locale,
      });
      const at = (kind: string, lead?: number) =>
        timeOf(events, kind, lead) ?? Number.NaN;
      const mail = events.find(
        (event) => event.kind === 'lead-show' && event.surface === 'mail'
      );
      const database = events.find(
        (event) => event.kind === 'lead-show' && event.surface === 'database'
      );

      expect(mail?.at).toBe(4000);
      expect(at('lead-draft-open', 1)).toBeLessThan(12_000);
      expect(database?.at).toBeGreaterThan(50_000);
      expect(database?.at).toBeLessThan(68_000);
      expect(at('lead-close')).toBeGreaterThan(68_000);
      expect(at('lead-close')).toBeLessThan(88_000);
    });
  });
});

describe('replayTimeline', () => {
  it('ends a typing step at the sum of its keystrokes', () => {
    const timeline: AgentTimeline = {
      agent: 'a',
      startDelayMs: 100,
      steps: [
        { kind: 'wait', ms: 50 },
        {
          kind: 'type',
          target: 'body:1',
          text: { de: 'Hallo', en: 'Hello' },
          slips: false,
        },
      ],
    };
    const first = replayTimeline(timeline, {
      sceneId: 's',
      runId: 1,
      locale: 'en',
    });
    const again = replayTimeline(timeline, {
      sceneId: 's',
      runId: 1,
      locale: 'en',
    });
    const [typed, afterTyping] = first.steps as [ScheduledStep, ScheduledStep];

    expect(first).toEqual(again);
    expect(typed.at).toBe(150);
    expect(afterTyping.at).toBe(first.endMs);
    expect(first.endMs).toBeGreaterThan(150);
  });
});

describe('scene ids', () => {
  it('match the registered scenes', () => {
    expect(LEAD_HUNT_SCENE_IDS.full).toBe(LEAD_HUNT.id);
    expect(LEAD_HUNT_SCENE_IDS.lite).toBe(LEAD_HUNT_LITE.id);
  });
});
