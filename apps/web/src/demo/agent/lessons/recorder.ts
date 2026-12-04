/**
 * Watches the visitor show a task: real (trusted) clicks, typed text, Enter
 * and Escape, and route changes, outside the agent's own UI. What it sees
 * becomes lesson steps; typing is gathered into one step per field. Nothing
 * leaves the page and nothing is stored here: the caller decides what to do
 * with the finished steps.
 */
import { AGENT_UI_ATTRIBUTE } from '../runtime/targets';
import { controlAround, describeElement, isTextEntry } from './describe';
import {
  describeLessonStep,
  LESSON_KEYS,
  type LessonStep,
  MAX_LESSON_STEPS,
  type StoredTarget,
} from './lesson';

export type Recording = {
  startRoute: string;
  steps: LessonStep[];
  skipped: number;
};

export type Recorder = {
  /** Ends the recording and returns what it saw; the listeners are gone. */
  stop: () => Recording;
  /** Ends it and forgets everything. */
  cancel: () => void;
};

function currentRoute(): string {
  return location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function inAgentUi(event: Event): boolean {
  return event
    .composedPath()
    .some(
      (node) => node instanceof Element && node.hasAttribute(AGENT_UI_ATTRIBUTE)
    );
}

function enteredText(element: Element): string {
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
  ) {
    return element.value;
  }
  return (element.textContent ?? '').replace(/ /g, ' ');
}

/**
 * Starts watching. `onChange` hears the step count whenever it changes, for
 * the recorder bar.
 */
export function startRecording(onChange: (count: number) => void): Recorder {
  const steps: LessonStep[] = [];
  const startRoute = currentRoute();
  let skipped = 0;
  /** The field being typed into: its text is written at the next action. */
  let typing:
    | { element: Element; target: StoredTarget | undefined }
    | undefined;
  const listening = new AbortController();

  const add = (step: LessonStep) => {
    if (steps.length >= MAX_LESSON_STEPS) return;
    steps.push(step);
    onChange(steps.length);
  };

  const flushTyping = () => {
    if (!typing) return;
    const { element, target } = typing;
    typing = undefined;
    const text = enteredText(element);
    if (!text.trim()) return;
    add({ kind: 'type', target, text, label: `type "${text.slice(0, 24)}"` });
  };

  const onClick = (event: Event) => {
    if (!event.isTrusted || inAgentUi(event)) return;
    const control = controlAround(event.target);
    if (!control) return;
    // A click that only puts the caret in a field: the typing step clicks it.
    if (isTextEntry(control)) {
      if (typing?.element !== control) flushTyping();
      return;
    }
    flushTyping();
    const target = describeElement(control);
    if (!target) {
      skipped += 1;
      return;
    }
    const step: LessonStep = {
      kind: 'click',
      target,
      label: `click ${describeLessonStep({ kind: 'click', target, label: '' })}`,
    };
    add(step);
  };

  const onInput = (event: Event) => {
    if (!event.isTrusted || inAgentUi(event)) return;
    const element = event.target instanceof Element ? event.target : undefined;
    const field =
      element &&
      (isTextEntry(element)
        ? element
        : element.closest('[contenteditable="true"]'));
    if (!field) return;
    if (typing?.element !== field) {
      flushTyping();
      typing = { element: field, target: describeElement(field) };
    }
  };

  const onKey = (event: Event) => {
    if (!(event instanceof KeyboardEvent)) return;
    if (!event.isTrusted || inAgentUi(event)) return;
    const key =
      event.shiftKey && event.key === 'Enter' ? 'Shift+Enter' : event.key;
    if (!LESSON_KEYS.some((entry) => entry === key)) return;
    // Enter in a field submits what was typed: write the text first.
    flushTyping();
    add({ kind: 'press', key });
  };

  const options = { capture: true, signal: listening.signal } as const;
  window.addEventListener('click', onClick, options);
  // Lexical editors take over `beforeinput` and may not fire `input`.
  window.addEventListener('beforeinput', onInput, options);
  window.addEventListener('input', onInput, options);
  window.addEventListener('keydown', onKey, options);

  const end = () => listening.abort();
  return {
    stop: () => {
      flushTyping();
      end();
      return { startRoute, steps: [...steps], skipped };
    },
    cancel: end,
  };
}
