import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onDemoShellRequest } from '../../ui/visibility';
import type { AgentStep, CallContext, ScriptContext } from '../core/script';
import { findTarget } from '../runtime/targets';
import { demoControlsSteps } from './einstellungen';

/** Labels as the app renders them, by key. */
const LABELS: Record<string, string> = {
  'demo.shellTriggerLabel': 'Open demo controls',
  'demo.panelLanguage': 'Language',
};

const translate: ScriptContext['t'] = (key) => LABELS[key] ?? key;

function context(): ScriptContext {
  return {
    locale: 'en',
    language: 'en',
    touch: false,
    t: translate,
    worldT: translate,
    text: (choice) => choice.en,
    store: undefined as never,
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(2026, 11, 7, 10, 30),
  };
}

const screen: CallContext = {
  ...context(),
  find: findTarget,
  route: () => '/',
  perform: async () => {},
  animate: async () => {},
  unmark: () => {},
};

/** The steps the runner would perform now: their `when` holds. */
function due(steps: AgentStep[]): AgentStep[] {
  return steps.filter(
    (step) => step.kind !== 'waitFor' && (step.when?.(screen) ?? true)
  );
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(10, 10, 100, 20)
  );
  // jsdom has no hit testing: every match counts as shown, none as covered.
  document.elementsFromPoint = () => [];
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('opening the demo controls on desktop', () => {
  it('clicks the launcher button when it shows', () => {
    document.body.innerHTML =
      '<main><button aria-label="Open demo controls"></button></main>';
    const steps = due(demoControlsSteps(context()));
    expect(steps.map((step) => step.kind)).toEqual(['click']);
  });

  it('asks the shell when the demo-launcher part hides the button', async () => {
    document.body.innerHTML = '<main>Home</main>';
    const steps = due(demoControlsSteps(context()));
    expect(steps.map((step) => step.kind)).toEqual(['call']);

    const requested: string[] = [];
    const stop = onDemoShellRequest((surface) => requested.push(surface));
    const [step] = steps;
    if (step?.kind === 'call') await step.run(screen);
    stop();
    expect(requested).toEqual(['panel']);
  });

  it('does nothing while the controls are already open', () => {
    document.body.innerHTML =
      '<main><button aria-label="Open demo controls"></button>' +
      '<div role="group" aria-label="Language"></div></main>';
    expect(due(demoControlsSteps(context()))).toEqual([]);
  });
});
