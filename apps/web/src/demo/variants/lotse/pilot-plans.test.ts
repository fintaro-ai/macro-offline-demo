/** The pilot's plans: what a typed task asks for, and the figures it reads. */
import { describe, expect, it } from 'vitest';
import { metricOf, PLANS, planForPrompt, planOf, scoreOf } from './pilot-plans';
import type { PilotWorld } from './pilot-world';
import { normalizeText, wordsOf } from './text';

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

  it('finds the inbox plan however it is asked for', () => {
    for (const text of [
      'Clear the inbox',
      'clear the INBOX',
      '  clear   the inbox!  ',
      'Posteingang aufräumen',
      'POSTEINGANG AUFRÄUMEN',
      'posteingang aufraeumen',
      'Postfach leeren',
      'inbox zero',
      'sort my mails',
    ]) {
      expect(planForPrompt(text)?.id, text).toBe('inbox');
    }
  });

  it('finds the week and the day plans with umlauts and plain spellings', () => {
    expect(planForPrompt('Wochenplan erstellen')?.id).toBe('week');
    expect(planForPrompt('plan the week ahead')?.id).toBe('week');
    expect(planForPrompt('Plan my day today')?.id).toBe('today');
    expect(planForPrompt('Tagesplan für heute')?.id).toBe('today');
    expect(planForPrompt('Heute planen')?.id).toBe('today');
  });

  it('lets the stronger plan win when a text names two', () => {
    expect(planForPrompt('Plan the week, not today')?.id).toBe('week');
    expect(planForPrompt('prepare today')?.id).toBe('today');
    expect(planForPrompt('Prepare my mail')?.id).toBe('inbox');
  });

  it('does not take a part of a word for a word', () => {
    expect(planForPrompt('see you on monday')).toBeUndefined();
    expect(planForPrompt('weekend trip')).toBeUndefined();
    expect(planForPrompt('postpone the meeting')).toBeUndefined();
    expect(planForPrompt('Tagebuch schreiben')).toBeUndefined();
  });

  it('knows no plan for other words, or for a single hint', () => {
    expect(planForPrompt('order pizza')).toBeUndefined();
    expect(planForPrompt('plan')).toBeUndefined();
    expect(planForPrompt('')).toBeUndefined();
    expect(planForPrompt('   ?! ')).toBeUndefined();
  });
});

describe('plan patterns', () => {
  it('are written in normal form, so a typed text can meet them', () => {
    for (const plan of PLANS) {
      for (const pattern of [...plan.keywords, ...plan.hints]) {
        expect(normalizeText(pattern.replace('*', '')), pattern).toBe(
          pattern.replace('*', '')
        );
      }
    }
  });

  it('score a keyword above a hint', () => {
    const inbox = planOf('inbox');
    expect(inbox && scoreOf(inbox, wordsOf('inbox'))).toBe(2);
    expect(inbox && scoreOf(inbox, wordsOf('clear'))).toBe(1);
    expect(inbox && scoreOf(inbox, wordsOf('clear the inbox'))).toBe(3);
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
