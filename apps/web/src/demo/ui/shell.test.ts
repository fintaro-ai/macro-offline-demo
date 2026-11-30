import { afterEach, describe, expect, it } from 'vitest';
import type { PartialDictionary } from '../../lib/i18n/dictionary';
import de from '../../lib/i18n/locales/de';
import en from '../../lib/i18n/locales/en';
import { GUIDE_CHAPTERS } from '../guide/chapters';
import {
  type DemoLiveEvent,
  demoLiveEvents,
  registerDemoLiveEvent,
} from './extensions';
import {
  clearShellState,
  DEMO_SHELL_STORAGE_KEY,
  readShellState,
  writeShellState,
} from './state';

const GERMAN: PartialDictionary = de;

function message(
  dictionary: PartialDictionary,
  key: string
): string | undefined {
  const [namespace = '', name = ''] = key.split('.');
  const messages = (dictionary as Record<string, Record<string, unknown>>)[
    namespace
  ];
  const value = messages?.[name];
  return typeof value === 'string' ? value : undefined;
}

describe('guide chapters', () => {
  it('has twelve chapters with distinct ids and app routes', () => {
    expect(GUIDE_CHAPTERS).toHaveLength(12);
    expect(new Set(GUIDE_CHAPTERS.map((chapter) => chapter.id)).size).toBe(12);
    for (const chapter of GUIDE_CHAPTERS) {
      expect(chapter.route.startsWith('/')).toBe(true);
      expect(chapter.steps.length).toBeGreaterThan(0);
    }
  });

  it('is written in English and German', () => {
    const keys = GUIDE_CHAPTERS.flatMap((chapter) => [
      chapter.titleKey,
      chapter.summaryKey,
      chapter.storyKey,
      ...(chapter.action ? [chapter.action.labelKey] : []),
      ...chapter.steps.flatMap((step) => [
        step.titleKey,
        step.bodyKey,
        ...(step.entryKey ? [step.entryKey] : []),
      ]),
    ]);
    for (const key of keys) {
      expect(message(en, key), key).toBeTruthy();
      expect(message(GERMAN, key), key).toBeTruthy();
    }
  });
});

describe('live events', () => {
  const removers: (() => void)[] = [];
  afterEach(() => {
    for (const remove of removers.splice(0)) remove();
  });

  const event = (overrides: Partial<DemoLiveEvent>): DemoLiveEvent => ({
    id: 'test',
    kind: 'message',
    label: () => 'label',
    run: () => undefined,
    ...overrides,
  });

  it('lets a domain take over a slot whichever registers first', () => {
    removers.push(
      registerDemoLiveEvent(event({ id: 'domain:message', kind: 'message' })),
      registerDemoLiveEvent(
        event({ id: 'shell:message', kind: 'message', fallback: true })
      )
    );
    const messages = demoLiveEvents().filter((e) => e.kind === 'message');
    expect(messages.map((e) => e.id)).toEqual(['domain:message']);
  });

  it('keeps the fallback while no domain fills the slot', () => {
    removers.push(
      registerDemoLiveEvent(
        event({ id: 'shell:task', kind: 'task', fallback: true })
      )
    );
    expect(demoLiveEvents().map((e) => e.id)).toContain('shell:task');
  });

  it('lists every other event in order', () => {
    removers.push(
      registerDemoLiveEvent(event({ id: 'b', kind: 'other', order: 2 })),
      registerDemoLiveEvent(event({ id: 'a', kind: 'other', order: 1 }))
    );
    expect(
      demoLiveEvents()
        .filter((e) => e.kind === 'other')
        .map((e) => e.id)
    ).toEqual(['a', 'b']);
  });
});

describe('shell state', () => {
  afterEach(() => clearShellState());

  it('starts fresh and remembers the start and seen chapters', () => {
    expect(readShellState()).toEqual({ started: false, guideSeen: [] });
    writeShellState({ started: true });
    writeShellState({ guideSeen: ['home'] });
    expect(readShellState()).toEqual({ started: true, guideSeen: ['home'] });
  });

  it('reads unreadable state as fresh', () => {
    localStorage.setItem(DEMO_SHELL_STORAGE_KEY, '{not json');
    expect(readShellState()).toEqual({ started: false, guideSeen: [] });
    localStorage.setItem(
      DEMO_SHELL_STORAGE_KEY,
      JSON.stringify({ started: 'yes', guideSeen: 3 })
    );
    expect(readShellState()).toEqual({ started: false, guideSeen: [] });
  });
});
