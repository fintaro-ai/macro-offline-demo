import demo from '@app/lib/i18n/locales/en/demo';
import { TOKENS } from '@core/hotkey/tokens';
import { describe, expect, it } from 'vitest';
import {
  KEY_LESSONS,
  lessonAvailable,
  lessonsOf,
  practiceLessons,
  resolveLessons,
} from './shortcuts';

/** The registry as the app holds it when every lesson's keys are registered. */
function fullRegistry() {
  const held = new Map<string, string[]>();
  for (const lesson of KEY_LESSONS) {
    lesson.tokens.forEach((token, index) => {
      held.set(token, [...(held.get(token) ?? []), lesson.keys[index] ?? '']);
    });
  }
  return (token: string) => held.get(token) ?? [];
}

describe('the lessons', () => {
  it('name every lesson once', () => {
    const ids = KEY_LESSONS.map((lesson) => lesson.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('give every press its registry token', () => {
    for (const lesson of KEY_LESSONS) {
      expect(lesson.keys.length, lesson.id).toBe(lesson.tokens.length);
      expect(lesson.keys.length, lesson.id).toBeGreaterThan(0);
    }
  });

  it('use tokens the app really has', () => {
    const tokens = new Set<string>();
    const collect = (value: unknown) => {
      if (typeof value === 'string') tokens.add(value);
      else if (value && typeof value === 'object')
        Object.values(value).forEach(collect);
    };
    collect(TOKENS);
    for (const lesson of KEY_LESSONS) {
      for (const token of lesson.tokens) {
        expect(tokens.has(token), `${lesson.id}: ${token}`).toBe(true);
      }
    }
  });

  it('spell keys the way the registry does: lower case, modifiers in order', () => {
    for (const lesson of KEY_LESSONS) {
      for (const key of lesson.keys) {
        expect(key, lesson.id).toBe(key.toLowerCase());
        const parts = key.split('+');
        const modifiers = parts.slice(0, -1);
        const order = ['ctrl', 'opt', 'shift', 'cmd'];
        expect(
          modifiers.every((name) => order.includes(name)),
          `${lesson.id}: ${key}`
        ).toBe(true);
        expect(
          [...modifiers].sort((a, b) => order.indexOf(a) - order.indexOf(b)),
          `${lesson.id}: ${key}`
        ).toEqual(modifiers);
      }
    }
  });

  it('have the texts they say in the demo dictionary', () => {
    const texts = demo as Record<string, unknown>;
    for (const lesson of KEY_LESSONS) {
      for (const key of [lesson.promptKey, lesson.showKey]) {
        expect(texts[key.replace(/^demo\./, '')], key).toBeTypeOf('string');
      }
    }
  });

  it('sort into the three scenes of the chapter', () => {
    expect(lessonsOf('find').map((lesson) => lesson.id)).toEqual([
      'command-menu',
      'search',
      'create',
    ]);
    expect(lessonsOf('navigate')).toHaveLength(6);
    expect(lessonsOf('view').map((lesson) => lesson.id)).toEqual([
      'toggle-navigation',
      'shortcuts',
      'settings',
      'new-pane',
      'close-pane',
    ]);
  });

  it('leave out of the practice what a keyboard cannot type on every layout', () => {
    const ids = practiceLessons().map((lesson) => lesson.id);
    expect(ids).not.toContain('new-pane');
    expect(ids).not.toContain('close-pane');
    expect(ids).toContain('command-menu');
    expect(ids).toContain('go-tasks');
  });
});

describe('what the registry holds', () => {
  it('keeps every lesson when all its keys are registered', () => {
    expect(resolveLessons(KEY_LESSONS, fullRegistry())).toHaveLength(
      KEY_LESSONS.length
    );
  });

  it('drops a lesson whose key the app moved', () => {
    const registry = fullRegistry();
    const lesson = KEY_LESSONS.find((entry) => entry.id === 'command-menu');
    if (!lesson) throw new Error('no such lesson');
    const moved = (token: string) =>
      token === lesson.tokens[0] ? ['cmd+j'] : registry(token);

    expect(lessonAvailable(lesson, moved)).toBe(false);
    expect(
      resolveLessons(KEY_LESSONS, moved).map((entry) => entry.id)
    ).not.toContain('command-menu');
  });

  it('drops a lesson whose token the app does not register in this view', () => {
    const registry = fullRegistry();
    const lesson = KEY_LESSONS.find(
      (entry) => entry.id === 'toggle-navigation'
    );
    if (!lesson) throw new Error('no such lesson');
    const without = (token: string) =>
      token === lesson.tokens[0] ? [] : registry(token);

    expect(lessonAvailable(lesson, without)).toBe(false);
  });

  it('needs both presses of a sequence', () => {
    const registry = fullRegistry();
    const lesson = KEY_LESSONS.find((entry) => entry.id === 'go-mail');
    if (!lesson) throw new Error('no such lesson');
    const leader = lesson.tokens[0];
    const noLeader = (token: string) =>
      token === leader ? [] : registry(token);

    expect(lessonAvailable(lesson, registry)).toBe(true);
    expect(lessonAvailable(lesson, noLeader)).toBe(false);
  });
});
