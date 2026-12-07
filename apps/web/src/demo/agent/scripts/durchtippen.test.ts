import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import type { AgentScene, AgentStep, ScriptContext } from '../core/script';
import { FINTARO_PERSONA } from '../persona/persona';
import {
  AFTER_TYPING_MS,
  BEFORE_TYPING_MS,
  TYPING_CHAPTER,
} from './durchtippen';
import { AGENT_CHAPTERS, tourScenes } from './index';

const hiddenParts = vi.hoisted(() => new Set<string>());

vi.mock('../../settings/access', async (original) => ({
  ...(await original<typeof import('../../settings/access')>()),
  demoShows: (part: string) => !hiddenParts.has(part),
}));

type Locale = 'de' | 'en';

const stores: Record<Locale, DemoStore> = {
  de: new DemoStore('de'),
  en: new DemoStore('en'),
};

/** Narration as its key, so a test reads which text a scene gets. */
const translate: ScriptContext['t'] = (key) => key;

function context(locale: Locale, touch = false): ScriptContext {
  return {
    locale,
    language: locale,
    touch,
    t: translate,
    worldT: translate,
    text: (choice) => choice[locale],
    store: stores[locale],
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(2026, 11, 4, 10, 30),
    persona: FINTARO_PERSONA,
  };
}

const AREAS = ['task', 'document', 'channel', 'mail', 'calendar', 'crm'];

function steps(scenes: readonly AgentScene[]): AgentStep[] {
  return scenes.flatMap((entry) => entry.steps);
}

beforeAll(async () => {
  expect(await loadDemoDomains()).toEqual([]);
  expect(await loadDemoSeeds()).toEqual([]);
  for (const locale of ['de', 'en'] as const) {
    setDemoStore(stores[locale]);
    await stores[locale].load({
      locale,
      version: 1,
      seed: seedWorld,
      hooks: loadHooks(),
    });
  }
}, 240_000);

afterEach(() => hiddenParts.clear());

describe.each(['de', 'en'] as const)('the typing tour in %s', (locale) => {
  it('builds one scene per area, in the order of the sidebar pass', () => {
    const scenes = TYPING_CHAPTER.build(context(locale));
    expect(scenes.map((entry) => entry.id)).toEqual(AREAS);
    for (const entry of scenes) {
      expect(entry.steps.length, entry.id).toBeGreaterThan(0);
    }
  });

  it('opens Tasks from the sidebar first and never jumps by address after it', () => {
    const all = steps(TYPING_CHAPTER.build(context(locale)));
    const first = all.findIndex((step) => step.label === 'open tasks');
    expect(first).toBe(0);
    expect(all.slice(first).filter((step) => step.kind === 'navigate')).toEqual(
      []
    );
  });

  it('types everything at the calm pace, in texts the composers take', () => {
    const typed = steps(TYPING_CHAPTER.build(context(locale))).filter(
      (step) => step.kind === 'type'
    );
    expect(typed.length).toBeGreaterThan(5);
    for (const step of typed) {
      expect(step.pace, step.label).toBe('calm');
      if (typeof step.text === 'string') {
        // The discussion composer logs an editor error at the 101st character.
        expect(step.text.length, step.text).toBeLessThan(100);
      }
    }
  });

  it('pauses before the typing and after it in every scene', () => {
    for (const entry of TYPING_CHAPTER.build(context(locale))) {
      const pauses = entry.steps.flatMap((step) =>
        step.kind === 'pause' ? [step.ms] : []
      );
      expect(pauses, entry.id).toEqual(
        expect.arrayContaining([BEFORE_TYPING_MS, AFTER_TYPING_MS])
      );
      const kinds = entry.steps.map((step) => step.kind);
      expect(kinds.indexOf('pause'), entry.id).toBeLessThan(
        kinds.indexOf('type')
      );
    }
  });

  it('says one caption per scene and closes with one line', () => {
    const scenes = TYPING_CHAPTER.build(context(locale));
    const said = (entry: AgentScene) =>
      entry.steps.flatMap((step) => (step.kind === 'say' ? [step.text] : []));
    for (const entry of scenes.slice(0, -1)) {
      // The caption for a first run, and the line for a replay.
      expect(said(entry), entry.id).toEqual([
        expect.stringMatching(/^demo\.agentTyping/),
        'demo.agentTypingAgain',
      ]);
    }
    expect(said(scenes.at(-1) as AgentScene).at(-1)).toBe(
      'demo.agentTypingDone'
    );
  });
});

describe('the typing tour among the chapters', () => {
  it('is played on request, not in the whole tour', () => {
    expect(AGENT_CHAPTERS).toContain(TYPING_CHAPTER);
    const tour = tourScenes(context('de'));
    expect(tour.some((entry) => entry.chapterId === 'durchtippen')).toBe(false);
    expect(tourScenes(context('de'), 'durchtippen')).toHaveLength(AREAS.length);
  });

  it('is offered on desktop only', () => {
    expect(TYPING_CHAPTER.touch).toBe(false);
  });

  it('leaves out an area the demo hides and goes on with the next', () => {
    hiddenParts.add('crm');
    hiddenParts.add('mail');
    const scenes = TYPING_CHAPTER.build(context('en'));
    expect(scenes.map((entry) => entry.id)).toEqual([
      'task',
      'document',
      'channel',
      'calendar',
    ]);
    expect(steps(scenes).at(-1)).toMatchObject({
      kind: 'say',
      text: 'demo.agentTypingDone',
    });
  });
});

describe('the whole tour', () => {
  it('keeps each area together', () => {
    const order = AGENT_CHAPTERS.filter(
      (chapter) => chapter.inTour !== false
    ).map((chapter) => chapter.id);
    const next = (id: string) => order[order.indexOf(id) + 1];

    expect(next('home-und-aufgabe')).toBe('projekte-und-board');
    expect(
      order.slice(order.indexOf('e-mail'), order.indexOf('e-mail') + 4)
    ).toEqual([
      'e-mail',
      'fintaro-postfach',
      'fintaro-angebot',
      'fintaro-termin',
    ]);
    // The booking ends in the calendar, where the calendar chapter starts.
    expect(next('fintaro-termin')).toBe('kalender');
    expect(order.at(-1)).toBe('onboarding');
    expect(new Set(order).size).toBe(order.length);
  });
});
