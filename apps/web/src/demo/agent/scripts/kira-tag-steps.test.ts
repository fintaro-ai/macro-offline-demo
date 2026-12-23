/** The figure helps from where the viewer has got to, not from the start. */
import { describe, expect, it } from 'vitest';
import type { AgentStep, CallContext, ScriptContext } from '../core/script';
import { byText, type TargetSpec } from '../core/target';
import { actTools, showTexts } from '../show/define';
import {
  MAKE_TASK,
  REWRITE,
  rewriteSteps,
  taskOfMessage,
} from './kira-tag-steps';

const context = {
  language: 'de',
  locale: 'de',
  t: (key: string) => key,
} as unknown as ScriptContext;
const tools = actTools(
  context,
  'probe',
  showTexts(context, { id: 'probe', acts: [] })
);
const WISH = { de: 'Schreib das dazu.', en: 'Add this.' };
const MESSAGE = byText('Danke');

/** What is clicked, with everything or nothing of the app on screen. */
function clicked(steps: readonly AgentStep[], open: boolean): TargetSpec[] {
  const screen = {
    find: () => (open ? document.body : undefined),
  } as unknown as CallContext;
  return steps.flatMap((step) =>
    step.kind === 'click' &&
    typeof step.target !== 'function' &&
    step.when?.(screen) !== false
      ? [step.target]
      : []
  );
}

describe('the steps to ask for one more point', () => {
  const steps = rewriteSteps(tools, WISH, MESSAGE);

  it('open the field, unless it is open: its own button has the same name', () => {
    expect(clicked(steps, false)).toEqual([REWRITE]);
    expect(clicked(steps, true)).toEqual([]);
  });
});

describe('the steps from a message to a task', () => {
  const steps = taskOfMessage(tools, MESSAGE, WISH);

  it('open the dialog, unless the viewer did', () => {
    expect(clicked(steps, false)).toContainEqual(MAKE_TASK);
    expect(clicked(steps, true)).not.toContainEqual(MAKE_TASK);
    expect(clicked(steps, true)).toHaveLength(1);
  });
});
