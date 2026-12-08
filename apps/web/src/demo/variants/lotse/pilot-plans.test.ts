/** The pilot's plans: what a typed task asks for, and the figures it reads. */
import { describe, expect, it } from 'vitest';
import { metricOf, PLANS, planForPrompt, planOf } from './pilot-plans';
import type { PilotWorld } from './pilot-world';

const WORLD: PilotWorld = {
  openTasks: 7,
  eventsToday: 2,
  eventsWeek: 9,
  unreadMail: 4,
};

describe('planForPrompt', () => {
  it('finds a plan by a keyword in English or German', () => {
    expect(planForPrompt('Please prepare the week')?.id).toBe('week');
    expect(planForPrompt('Woche vorbereiten')?.id).toBe('week');
    expect(planForPrompt('go through my inbox')?.id).toBe('inbox');
    expect(planForPrompt('Posteingang aufräumen')?.id).toBe('inbox');
    expect(planForPrompt('what is on today')?.id).toBe('today');
    expect(planForPrompt('Was steht heute an')?.id).toBe('today');
  });

  it('knows no plan for other words', () => {
    expect(planForPrompt('order pizza')).toBeUndefined();
    expect(planForPrompt('')).toBeUndefined();
  });
});

describe('plans', () => {
  it('each plan ends with a summary and opens only listed halves', () => {
    for (const plan of PLANS) {
      expect(planOf(plan.id)).toBe(plan);
      expect(plan.steps.at(-1)?.id).toBe('summary');
      const zones = plan.steps.flatMap((step) => step.zone ?? []);
      expect(zones.every((zone) => zone === 'left' || zone === 'right')).toBe(
        true
      );
      expect(new Set(plan.steps.map((step) => step.id)).size).toBe(
        plan.steps.length
      );
    }
  });

  it('reads the figure a step names', () => {
    const week = planOf('week');
    expect(week?.steps.map((step) => metricOf(step, WORLD))).toEqual([
      9, 7, 4, 0,
    ]);
    const today = planOf('today');
    expect(metricOf(today?.steps[0] ?? PLANS[0].steps[0], WORLD)).toBe(2);
  });
});
