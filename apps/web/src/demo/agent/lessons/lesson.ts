/**
 * What the agent learns when a visitor shows it a task: a lesson is the list
 * of things the visitor did, in a form that survives a reload (plain data, no
 * DOM) and that turns back into agent steps. Pure: no DOM, no storage.
 */
import {
  type AgentScene,
  type AgentStep,
  click,
  navigate,
  press,
  scene,
  type,
  waitFor,
} from '../core/script';
import {
  byData,
  byHref,
  byRole,
  byText,
  type TargetSpec,
} from '../core/target';

/** A target that can be stored: strings only (a RegExp does not survive JSON). */
export type StoredTarget =
  | { by: 'role'; role: string; name?: string; nth?: number }
  | { by: 'text'; text: string; nth?: number }
  | { by: 'href'; href: string }
  | { by: 'data'; name: string; value?: string };

export type LessonStep =
  | { kind: 'navigate'; route: string }
  | { kind: 'click'; target: StoredTarget; label: string }
  | {
      kind: 'type';
      target: StoredTarget | undefined;
      text: string;
      label: string;
    }
  | { kind: 'press'; key: string };

export type Lesson = {
  /** Unique, from the clock at the time it was recorded. */
  id: string;
  /** What the visitor called it, or the default name. */
  title: string;
  /** The route where the recording began: the replay starts there. */
  startRoute: string;
  steps: LessonStep[];
  /** How many actions the recorder saw but could not name (they are left out). */
  skipped: number;
  /** ISO time of the recording. */
  recordedAt: string;
};

export const MAX_LESSONS = 12;
export const MAX_LESSON_STEPS = 60;
const MAX_TEXT_LENGTH = 2000;
const MAX_NAME_LENGTH = 120;

/** The only keys a lesson keeps: the ones that submit or leave something. */
export const LESSON_KEYS = ['Enter', 'Escape', 'Shift+Enter'] as const;

export function toTarget(stored: StoredTarget): TargetSpec {
  if (stored.by === 'role') {
    return byRole(stored.role, stored.name, { nth: stored.nth });
  }
  if (stored.by === 'text') {
    return byText(stored.text, { contains: true, nth: stored.nth });
  }
  if (stored.by === 'href') return byHref(stored.href);
  return byData(stored.name, stored.value);
}

export function describeStored(stored: StoredTarget): string {
  if (stored.by === 'role') return stored.name ?? stored.role;
  if (stored.by === 'text') return stored.text;
  if (stored.by === 'href') return stored.href;
  return stored.value ?? stored.name;
}

/** One lesson step as the agent step that repeats it. */
export function lessonStepToAgentStep(step: LessonStep): AgentStep {
  if (step.kind === 'navigate') {
    return navigate(step.route, { label: `go to ${step.route}` });
  }
  if (step.kind === 'click') {
    return click(toTarget(step.target), { label: step.label });
  }
  if (step.kind === 'press') {
    return press(step.key, { label: `press ${step.key}` });
  }
  return type(step.text, {
    target: step.target && toTarget(step.target),
    clear: true,
    label: step.label,
  });
}

/**
 * The scenes of a replay: one scene that goes back to where the recording
 * began and repeats every step. `intro` and `outro` are narration the caller
 * wrote in the interface language.
 */
export function lessonScenes(
  lesson: Lesson,
  texts: {
    sceneTitle: string;
    steps: (index: number, count: number) => AgentStep[];
    intro: AgentStep[];
    outro: AgentStep[];
  }
): AgentScene[] {
  const count = lesson.steps.length;
  const body = lesson.steps.flatMap((step, index) => [
    ...texts.steps(index, count),
    lessonStepToAgentStep(step),
    // Pages load after a click: wait for the demo backend before the next one.
    waitFor({ idle: true, label: 'the page settles', timeoutMs: 8000 }),
  ]);
  return [
    scene('replay', texts.sceneTitle, [
      ...texts.intro,
      navigate(lesson.startRoute, { label: 'start where it began' }),
      ...body,
      ...texts.outro,
    ]),
  ];
}

function isTarget(value: unknown): value is StoredTarget {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  if (entry.by === 'role') return typeof entry.role === 'string';
  if (entry.by === 'text') return typeof entry.text === 'string';
  if (entry.by === 'href') return typeof entry.href === 'string';
  if (entry.by === 'data') return typeof entry.name === 'string';
  return false;
}

function readStep(value: unknown): LessonStep | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const entry = value as Record<string, unknown>;
  if (entry.kind === 'navigate' && typeof entry.route === 'string') {
    return { kind: 'navigate', route: entry.route };
  }
  if (
    entry.kind === 'click' &&
    isTarget(entry.target) &&
    typeof entry.label === 'string'
  ) {
    return { kind: 'click', target: entry.target, label: entry.label };
  }
  if (
    entry.kind === 'type' &&
    typeof entry.text === 'string' &&
    typeof entry.label === 'string' &&
    (entry.target === undefined || isTarget(entry.target))
  ) {
    return {
      kind: 'type',
      target: entry.target,
      text: entry.text.slice(0, MAX_TEXT_LENGTH),
      label: entry.label,
    };
  }
  if (
    entry.kind === 'press' &&
    typeof entry.key === 'string' &&
    LESSON_KEYS.some((key) => key === entry.key)
  ) {
    return { kind: 'press', key: entry.key };
  }
  return undefined;
}

/** A lesson read back from storage; anything malformed is dropped. */
export function readLesson(value: unknown): Lesson | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const entry = value as Record<string, unknown>;
  if (
    typeof entry.id !== 'string' ||
    typeof entry.title !== 'string' ||
    typeof entry.startRoute !== 'string' ||
    !Array.isArray(entry.steps)
  ) {
    return undefined;
  }
  const steps = entry.steps
    .slice(0, MAX_LESSON_STEPS)
    .map(readStep)
    .filter((step): step is LessonStep => step !== undefined);
  if (steps.length === 0) return undefined;
  return {
    id: entry.id,
    title: entry.title.slice(0, MAX_NAME_LENGTH),
    startRoute: entry.startRoute,
    steps,
    skipped: typeof entry.skipped === 'number' ? entry.skipped : 0,
    recordedAt: typeof entry.recordedAt === 'string' ? entry.recordedAt : '',
  };
}

export function readLessons(value: unknown): Lesson[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(readLesson)
    .filter((lesson): lesson is Lesson => lesson !== undefined)
    .slice(0, MAX_LESSONS);
}

/** A short line that names a step for the replay's narration. */
export function describeLessonStep(step: LessonStep): string {
  if (step.kind === 'navigate') return step.route;
  if (step.kind === 'press') return step.key;
  if (step.kind === 'click') return describeStored(step.target);
  return step.text;
}
