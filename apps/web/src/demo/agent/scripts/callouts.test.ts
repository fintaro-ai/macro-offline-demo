import { beforeAll, describe, expect, it } from 'vitest';
import de from '../../../lib/i18n/locales/de';
import en from '../../../lib/i18n/locales/en/demo';
import { loadDemoDomains } from '../../handlers';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import {
  type AgentChapter,
  type AgentStep,
  click,
  explainSteps,
  press,
  type ScriptContext,
  say,
  type,
} from '../core/script';
import { byRole } from '../core/target';
import { FINTARO_PERSONA } from '../persona/persona';
import { CRM_CHAPTER } from './crm';
import { TAILOR_CHAPTER } from './demo-anpassen';
import { DOCUMENTS_CHAPTER } from './dokumente';
import { MAIL_CHAPTER } from './e-mail';
import { HOME_AND_TASK_CHAPTER } from './home-und-aufgabe';
import { CALENDAR_CHAPTER } from './kalender';
import { CHANNELS_CHAPTER } from './kanaele';
import { AI_CHAPTER } from './ki-assistent';
import { SEARCH_CHAPTER } from './suche';
import { TEAM_CHAPTER } from './team-und-freigaben';

describe('explainSteps', () => {
  const field = byRole('textbox', 'Title');

  it('puts each callout on the first explainable step with its label', () => {
    const steps: AgentStep[] = [
      say('Now the title', { label: 'write the title' }),
      type('Offer', { target: field, label: 'write the title' }),
      type('Again', { target: field, label: 'write the title' }),
      click(byRole('button', 'Create'), { label: 'create' }),
    ];
    const explained = explainSteps(steps, {
      'write the title': 'Name it',
      create: 'Create it',
    });

    expect(explained.map((step) => 'callout' in step && step.callout)).toEqual([
      false,
      'Name it',
      false,
      'Create it',
    ]);
    // The builder's own steps are left as they were.
    expect(steps.some((step) => 'callout' in step)).toBe(false);
  });

  it('changes nothing for a label no step has', () => {
    const steps = [press('Enter', { label: 'send' })];
    expect(explainSteps(steps, { other: 'Nope' })).toEqual(steps);
  });
});

/** Narration as its key, so a test reads which callouts a chapter has. */
const translate: ScriptContext['t'] = (key) => key;

const store = new DemoStore('de');

function context(touch: boolean): ScriptContext {
  return {
    locale: 'de',
    language: 'de',
    touch,
    t: translate,
    worldT: translate,
    text: (choice) => choice.de,
    store,
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(2026, 11, 4, 10, 30),
    persona: FINTARO_PERSONA,
  };
}

/** The callouts each main chapter shows on desktop, in order. */
const EXPECTED: ReadonlyArray<readonly [AgentChapter, readonly string[]]> = [
  [
    HOME_AND_TASK_CHAPTER,
    [
      'demo.agentCalloutTaskTitle',
      'demo.agentCalloutTaskDue',
      'demo.agentCalloutTaskCreate',
    ],
  ],
  [
    DOCUMENTS_CHAPTER,
    [
      'demo.agentCalloutDocsClick',
      'demo.agentCalloutDocsWrite',
      'demo.agentCalloutDocsComment',
    ],
  ],
  [MAIL_CHAPTER, ['demo.agentCalloutMailWrite', 'demo.agentCalloutMailSend']],
  [
    CALENDAR_CHAPTER,
    [
      'demo.agentCalloutCalendarTitle',
      'demo.agentCalloutCalendarGuest',
      'demo.agentCalloutCalendarCreate',
    ],
  ],
  [
    CHANNELS_CHAPTER,
    ['demo.agentCalloutChannelsWrite', 'demo.agentCalloutChannelsThread'],
  ],
  [CRM_CHAPTER, ['demo.agentCalloutCrmStage', 'demo.agentCalloutCrmNote']],
  [
    SEARCH_CHAPTER,
    ['demo.agentCalloutSearchQuery', 'demo.agentCalloutSearchOpen'],
  ],
  [AI_CHAPTER, ['demo.agentCalloutAiAsk', 'demo.agentCalloutAiSend']],
  [TEAM_CHAPTER, ['demo.agentCalloutShareOpen', 'demo.agentCalloutShareSend']],
  [TAILOR_CHAPTER, ['demo.agentCalloutTailorCopy']],
];

function callouts(chapter: AgentChapter, touch: boolean): string[] {
  return chapter
    .build(context(touch))
    .flatMap((scene) => scene.steps)
    .flatMap((step) =>
      'callout' in step && step.callout ? [step.callout] : []
    );
}

beforeAll(async () => {
  expect(await loadDemoDomains()).toEqual([]);
  expect(await loadDemoSeeds()).toEqual([]);
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 1,
    seed: seedWorld,
    hooks: loadHooks(),
  });
}, 240_000);

describe('the main chapters explain their key steps', () => {
  it.each(EXPECTED.map(([chapter, keys]) => [chapter.id, chapter, keys]))(
    '%s',
    (_id, chapter, keys) => {
      expect(callouts(chapter, false)).toEqual(keys);
    }
  );

  it('keep their callouts on a phone where they play there', () => {
    for (const [chapter, keys] of EXPECTED) {
      if (!chapter.touch) continue;
      const shown = callouts(chapter, true);
      expect(shown.length, chapter.id).toBeGreaterThan(0);
      for (const key of shown) expect(keys, chapter.id).toContain(key);
    }
  });

  it('have every callout in English and German, each one short line', () => {
    const german = de.demo as Record<string, unknown>;
    const english = en as Record<string, unknown>;
    for (const key of EXPECTED.flatMap(([, keys]) => keys)) {
      const name = key.replace(/^demo\./, '');
      for (const [language, texts] of [
        ['en', english],
        ['de', german],
      ] as const) {
        const text = texts[name];
        expect(typeof text, `${language} ${name}`).toBe('string');
        expect(String(text).length, `${language} ${name}`).toBeLessThanOrEqual(
          60
        );
      }
    }
  });
});
