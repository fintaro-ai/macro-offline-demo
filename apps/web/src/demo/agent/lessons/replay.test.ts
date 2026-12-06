import { describe, expect, it } from 'vitest';
import type { AgentStep, ScriptContext } from '../core/script';
import { type AgentPersona, FINTARO_PERSONA } from '../persona/persona';
import type { Lesson } from './lesson';
import { lessonScript } from './replay';

const LESSON: Lesson = {
  id: 'lesson-1',
  title: 'Show folders',
  startRoute: '/mail',
  steps: [
    {
      kind: 'click',
      target: { by: 'role', role: 'button', name: 'Sent' },
      label: 'click Sent',
    },
    { kind: 'navigate', route: '/mail/sent' },
    { kind: 'type', target: undefined, text: 'Hello', label: 'type "Hello"' },
    { kind: 'press', key: 'Enter' },
  ],
  skipped: 0,
  recordedAt: '2026-12-02T10:00:00.000Z',
};

/** A context whose translator shows the key and its parameters. */
function context(persona?: AgentPersona): ScriptContext {
  const t: ScriptContext['t'] = (key, params) =>
    `${key}${params ? JSON.stringify(params) : ''}`;
  // The replay reads only the translator, the languages and the persona.
  return {
    locale: 'en',
    language: 'en',
    touch: false,
    t,
    worldT: t,
    persona,
  } as ScriptContext;
}

function said(steps: readonly AgentStep[]): string[] {
  return steps.flatMap((step) => (step.kind === 'say' ? [step.text] : []));
}

describe('the script that repeats a lesson', () => {
  it('is one scene named after the lesson', () => {
    const script = lessonScript(LESSON, context());
    expect(script.id).toBe('lesson:lesson-1');
    expect(script.scenes).toHaveLength(1);
    expect(script.scenes[0]?.title).toBe('Show folders');
  });

  it('says whose turn it is, narrates each action and asks to be checked', () => {
    const lines = said(lessonScript(LESSON, context()).scenes[0]?.steps ?? []);
    expect(lines[0]).toContain('demo.fintaroPhraseMyTurn{"name":"Fintaro"}');
    expect(lines[0]).toContain(
      'demo.fintaroReplayIntro{"lesson":"Show folders"}'
    );
    expect(lines.slice(1, -1)).toEqual([
      'demo.fintaroReplayClick{"name":"Sent"}',
      'demo.fintaroReplayType{"text":"Hello"}',
      'demo.fintaroReplayPress{"key":"Enter"}',
    ]);
    expect(lines.at(-1)).toContain('demo.fintaroReplayDone{"count":4}');
    expect(lines.at(-1)).toContain('demo.fintaroPhraseDone{"name":"Fintaro"}');
  });

  it('speaks as the persona of the brand', () => {
    const other: AgentPersona = {
      ...FINTARO_PERSONA,
      id: 'other',
      name: 'Berta',
      phrases: {
        myTurn: { de: '{{name}} ist dran.', en: '{{name}} goes next.' },
      },
    };
    const lines = said(
      lessonScript(LESSON, context(other)).scenes[0]?.steps ?? []
    );
    expect(lines[0]).toContain('Berta goes next.');
    expect(lines.at(-1)).toContain('demo.fintaroPhraseDone{"name":"Berta"}');
  });
});
