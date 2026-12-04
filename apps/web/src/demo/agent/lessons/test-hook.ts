/**
 * `window.__MACRO_DEMO__.agent.fintaro`: what tests drive (src/demo/README.md).
 * The persona and the training flow, without touching the panel's UI.
 */
import { t } from '@app/lib/i18n';
import { unwrap } from 'solid-js/store';
import type { RunResult } from '../core/runner';
import { describePersona } from '../persona/describe';
import type { AgentPersona } from '../persona/persona';
import type { LiveAgent, MacroDemoAgentApi } from '../runtime/agent';
import type { Lesson } from './lesson';
import { lessonScript } from './replay';
import type { Training } from './training';

export type FintaroTestApi = {
  /** The name and role the agent shows. */
  persona: () => { id: string; name: string; declaredAi: true; role: string };
  startTraining: (name?: string) => void;
  /** Saves what was shown; resolves the lesson, or undefined when nothing was seen. */
  finishTraining: () => Lesson | undefined;
  cancelTraining: () => void;
  lessons: () => Lesson[];
  /** Plays a saved lesson with the cursor. */
  replay: (lessonId: string, speed?: number) => Promise<RunResult>;
  forget: (lessonId: string) => void;
};

/** Adds `fintaro` to the agent's test hook; returns the function that takes it away. */
export function exposeFintaroApi(
  agent: LiveAgent,
  training: Training,
  persona: () => AgentPersona
): () => void {
  const api: MacroDemoAgentApi | undefined = window.__MACRO_DEMO__?.agent;
  if (!api) return () => undefined;

  const hook: FintaroTestApi = {
    persona: () => describePersona(persona(), t),
    startTraining: (name) => training.start(name),
    finishTraining: () => {
      return training.finish(
        t('demo.fintaroTrainDefaultName', {
          number: training.state.lessons.length + 1,
        })
      );
    },
    cancelTraining: training.cancel,
    lessons: () => structuredClone(unwrap(training.state.lessons)),
    replay: async (lessonId, speed) => {
      const lesson = training.find(lessonId);
      if (!lesson)
        return { status: 'failed', outcomes: [], error: 'no such lesson' };
      training.setStuck(undefined);
      const result = await agent.runScript(
        lessonScript(lesson, agent.catalogue().context),
        speed
      );
      // As the panel's Repeat button does: it then says where the agent is stuck.
      if (result.status === 'failed') training.setStuck(lessonId);
      return result;
    },
    forget: training.forget,
  };
  api.fintaro = hook;
  return () => {
    if (api.fintaro === hook) api.fintaro = undefined;
  };
}
