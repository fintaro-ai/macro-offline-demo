import { describe, expect, it } from 'vitest';
import { DemoStore } from '../../store/store';
import type { AgentStep, ScriptContext } from '../core/script';
import { KEY_LESSONS } from '../keys/shortcuts';
import { FINTARO_PERSONA } from '../persona/persona';
import { KEYBOARD_CHAPTER } from './tastatur';

function context(touch: boolean): ScriptContext {
  return {
    locale: 'de',
    language: 'de',
    touch,
    t: (key) => key,
    worldT: (key) => key,
    text: (choice) => choice.de,
    store: new DemoStore('de'),
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(2026, 11, 4, 10, 30),
    persona: FINTARO_PERSONA,
  };
}

function stepsOf(touch: boolean): AgentStep[] {
  return KEYBOARD_CHAPTER.build(context(touch)).flatMap((scene) => scene.steps);
}

describe('the keyboard chapter', () => {
  it('has three scenes on a desktop and on a phone', () => {
    for (const touch of [false, true]) {
      const scenes = KEYBOARD_CHAPTER.build(context(touch));
      expect(scenes.map((scene) => scene.id)).toEqual([
        'keys-find',
        'keys-navigate',
        'keys-view',
      ]);
      for (const scene of scenes) expect(scene.steps.length).toBeGreaterThan(2);
    }
  });

  it('presses the keys of every lesson on a desktop', () => {
    const labels = stepsOf(false).flatMap((step) =>
      step.kind === 'call' && step.label?.startsWith('press ')
        ? [step.label]
        : []
    );
    for (const lesson of KEY_LESSONS) {
      for (const key of lesson.keys) {
        expect(labels, lesson.id).toContain(`press ${key}`);
      }
    }
  });

  it('presses the navigation shortcut twice: hide, then show again', () => {
    const presses = stepsOf(false).filter(
      (step) => step.kind === 'call' && step.label === 'press cmd+.'
    );
    expect(presses).toHaveLength(2);
  });

  it('presses nothing on a phone, which has no keyboard', () => {
    const steps = stepsOf(true);
    expect(
      steps.filter(
        (step) => step.kind === 'call' && step.label?.startsWith('press ')
      )
    ).toEqual([]);
    // It still shows and says every shortcut.
    const shown = steps.filter(
      (step) => step.kind === 'call' && step.label?.startsWith('show the keys')
    );
    expect(shown.length).toBeGreaterThanOrEqual(KEY_LESSONS.length);
  });

  it('checks the result of every shortcut it presses', () => {
    const asserts = stepsOf(false).filter((step) => step.kind === 'assert');
    expect(asserts.length).toBeGreaterThanOrEqual(KEY_LESSONS.length);
  });

  it('is offered on a phone and named for requests', () => {
    expect(KEYBOARD_CHAPTER.touch).toBe(true);
    expect(KEYBOARD_CHAPTER.names).toContain('tastenkuerzel');
  });
});
