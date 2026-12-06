import { beforeAll, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { DEMO_COMPANIES } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import type { AgentChapter, AgentScene, ScriptContext } from '../core/script';
import { FINTARO_PERSONA } from '../persona/persona';
import { CRM_CHAPTER } from './crm';
import { documentNamed, documentRoute } from './dokument-steps';
import { DOCUMENTS_CHAPTER } from './dokumente';
import { SETTINGS_CHAPTER } from './einstellungen';
import { ONBOARDING_CHAPTER } from './onboarding';
import { PROJECTS_CHAPTER } from './projekte-und-board';
import { SEARCH_CHAPTER } from './suche';

type Locale = 'de' | 'en';

const stores: Record<Locale, DemoStore> = {
  de: new DemoStore('de'),
  en: new DemoStore('en'),
};

/** Narration as its key, so a test reads which text a layout gets. */
const translate: ScriptContext['t'] = (key) => key;

function context(locale: Locale, touch: boolean): ScriptContext {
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

const CHAPTERS: readonly AgentChapter[] = [
  DOCUMENTS_CHAPTER,
  PROJECTS_CHAPTER,
  CRM_CHAPTER,
  SEARCH_CHAPTER,
  SETTINGS_CHAPTER,
  ONBOARDING_CHAPTER,
];

/** The text of every step of a kind, where it is known before the run. */
function texts(scenes: AgentScene[], kind: 'say' | 'type'): string[] {
  return scenes
    .flatMap((scene) => scene.steps)
    .flatMap((step) =>
      step.kind === kind && typeof step.text === 'string' ? [step.text] : []
    );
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

describe.each(['de', 'en'] as const)('the work chapters in %s', (locale) => {
  it('find what they act on in the seeded world', () => {
    const name = locale === 'de' ? 'Ideen-Backlog 2027' : 'Ideas backlog 2027';
    expect(documentNamed(context(locale, false), name)).toBeDefined();
    expect(DEMO_COMPANIES.map((company) => company.name)).toContain(
      'Donautal Logistik AG'
    );
  });

  it('build two to six scenes on desktop, each with steps', () => {
    for (const chapter of CHAPTERS) {
      const scenes = chapter.build(context(locale, false));
      expect(scenes.length, chapter.id).toBeGreaterThanOrEqual(2);
      expect(scenes.length, chapter.id).toBeLessThanOrEqual(6);
      for (const scene of scenes) {
        expect(scene.steps.length, `${chapter.id}:${scene.id}`).toBeGreaterThan(
          0
        );
      }
    }
  });

  it('build on a phone where they are offered there', () => {
    const offered = CHAPTERS.filter((chapter) => chapter.touch);
    expect(offered.map((chapter) => chapter.id)).toEqual([
      'dokumente',
      'suche',
      'einstellungen',
      'onboarding',
    ]);
    for (const chapter of offered) {
      expect(
        chapter.build(context(locale, true)).length,
        chapter.id
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it('type less than the composer takes without an editor error', () => {
    // The app's discussion composer logs an editor error at the 101st
    // typed character.
    for (const chapter of CHAPTERS) {
      for (const touch of chapter.touch ? [false, true] : [false]) {
        for (const text of texts(
          chapter.build(context(locale, touch)),
          'type'
        )) {
          expect(text.length, `${chapter.id}: ${text}`).toBeLessThan(100);
        }
      }
    }
  });
});

describe('what a phone changes', () => {
  it('opens a document alone, not inside Drive', () => {
    expect(documentRoute(context('de', false), 'abc')).toBe('/drive/md/abc');
    expect(documentRoute(context('de', true), 'abc')).toBe('/md/abc');
  });

  it('says where the search and the invitation are on a phone', () => {
    const search = (touch: boolean) =>
      texts(SEARCH_CHAPTER.build(context('de', touch)), 'say');
    expect(search(false)).toContain('demo.agentSearchIntro');
    expect(search(true)).toContain('demo.agentSearchIntroTouch');
    // A phone has no "/" key to name.
    expect(search(false)).toContain('demo.agentSearchShortcut');
    expect(search(true)).not.toContain('demo.agentSearchShortcut');

    const onboarding = (touch: boolean) =>
      texts(ONBOARDING_CHAPTER.build(context('de', touch)), 'say');
    expect(onboarding(false)).toContain('demo.agentOnboardInvite');
    expect(onboarding(true)).toContain('demo.agentOnboardInviteTouch');
  });
});
