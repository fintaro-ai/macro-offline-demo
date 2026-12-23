/**
 * What a show does to the page around it while it is on stage, and that all
 * of it ends with the show.
 *
 *   bunx vitest run --project demo src/demo/agent/show/ui/show-layer.test.tsx
 */
import { createStore } from 'solid-js/store';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunStatus } from '../../core/runner';
import type { CallContext } from '../../core/script';
import { PersonaContext } from '../../persona/context';
import { DEFAULT_PERSONA } from '../../persona/persona';
import type { LiveAgent } from '../../runtime/agent';
import { LiveAgentContext } from '../../ui/context';
import {
  createExplainVoice,
  type ExplainVoice,
  ExplainVoiceContext,
} from '../../ui/explain-voice';
import { OPENING_POSE, STAGE_POSE } from '../core/world-pose';
import {
  closeStage,
  openStage,
  placeWorld,
  setAct,
  setOverview,
  showState,
} from '../state';
import { openAct } from '../steps';
import { ShowLayer } from './show-layer';

vi.mock('../../../studio/engine/brand-mark', () => ({
  BrandWordmark: () => null,
}));
vi.mock('../sidebars', () => ({ foldSidebars: () => () => undefined }));
vi.mock('../recorded-voice', () => ({
  loadRecordedVoice: async () => ({
    tracks: {},
    has: () => false,
    play: async () => true,
    stop: () => undefined,
    close: () => undefined,
  }),
}));

const ACT = {
  id: 'one',
  index: 1,
  count: 1,
  title: 'One',
  cardTitle: 'One',
  benefit: undefined,
  clock: undefined,
  status: undefined,
};
/** Longer than the page takes to come back. */
const BACK_MS = 1000;

let run: (status: RunStatus) => void;
let agent: LiveAgent;
let voice: ExplainVoice;
let hidden: boolean;
let end: () => void;

const layer = () => document.querySelector('[data-demo-show-layer]');

function showTab(shown: boolean): void {
  hidden = !shown;
  document.dispatchEvent(new Event('visibilitychange'));
}

/** A show that has got to an act, or to its overview. */
async function begin(): Promise<void> {
  openStage('probe.de');
  setAct(ACT);
  placeWorld(STAGE_POSE);
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  hidden = false;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    value: { hasBeenActive: true },
  });

  const [state, setState] = createStore<{ run: { status: RunStatus } }>({
    run: { status: 'running' },
  });
  run = (status) => setState('run', { status });
  agent = {
    state,
    stage: { state: { visible: false } },
    pause: vi.fn(() => run('paused')),
    resume: vi.fn(() => run('running')),
  } as unknown as LiveAgent;
  voice = createExplainVoice();
  const root = document.createElement('div');
  document.documentElement.append(root);
  const unmount = render(
    () => (
      <LiveAgentContext.Provider value={agent}>
        <PersonaContext.Provider value={() => DEFAULT_PERSONA}>
          <ExplainVoiceContext.Provider value={voice}>
            <ShowLayer />
          </ExplainVoiceContext.Provider>
        </PersonaContext.Provider>
      </LiveAgentContext.Provider>
    ),
    root
  );
  end = () => {
    unmount();
    root.remove();
  };
});

afterEach(() => {
  end();
  closeStage();
  Reflect.deleteProperty(navigator, 'userActivation');
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the end of a show', () => {
  it('gives the page back also when something else begins at once', async () => {
    await begin();
    run('stopped');
    await vi.advanceTimersByTimeAsync(100);
    run('running');
    await vi.advanceTimersByTimeAsync(BACK_MS);

    expect(showState.on).toBe(false);
    expect(layer()).toBeNull();
    expect(document.body.style.transform).toBe('');
  });

  it('makes the next show wait for a stage of its own', async () => {
    await begin();
    run('stopped');
    const opening = openAct({
      act: { ...ACT, id: 'next' },
      kind: 'fly',
      lines: [],
      prepare: [],
      rest: STAGE_POSE,
      goals: [],
      goalsShown: false,
      voice: 'next.de',
    });
    if (opening.kind !== 'call') throw new Error('an act opens in one call');
    const screen: Partial<CallContext> = {
      animate: async (_, frame) => frame?.(1),
      unmark: () => undefined,
    };
    run('running');
    const opened = opening.run(screen as CallContext);
    await vi.advanceTimersByTimeAsync(100);
    expect(showState.act?.id).toBe('one');

    await vi.advanceTimersByTimeAsync(BACK_MS);
    await opened;
    expect(showState).toMatchObject({ on: true, voice: 'next.de' });
    expect(showState.act?.id).toBe('next');
  });
});

describe('a hidden tab', () => {
  it('holds the show until the visitor is back', async () => {
    await begin();
    showTab(false);
    expect(agent.state.run?.status).toBe('paused');
    showTab(true);
    expect(agent.state.run?.status).toBe('running');
  });

  it('does not take up a show that the visitor holds', async () => {
    await begin();
    run('paused');
    showTab(false);
    showTab(true);
    expect(agent.state.run?.status).toBe('paused');
  });
});

describe('the page behind it', () => {
  const isShut = () => document.body.hasAttribute('inert');

  it('is out of reach while the overview covers it', async () => {
    await begin();
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    expect(isShut()).toBe(false);

    setOverview(true);
    placeWorld(OPENING_POSE);
    setAct({ ...ACT, id: 'overview' });
    expect(isShut()).toBe(true);
    expect(document.activeElement).toBe(layer());

    run('stopped');
    await vi.advanceTimersByTimeAsync(BACK_MS);
    expect(isShut()).toBe(false);
    field.remove();
  });

  it('is within reach of the agent behind a card, not of the visitor', async () => {
    await begin();
    placeWorld(OPENING_POSE);
    expect(isShut()).toBe(false);
    run('takeover');
    expect(isShut()).toBe(true);
  });
});

describe('the sound of a show', () => {
  it('ends with it', async () => {
    await begin();
    expect(voice.audible()).toBe(true);
    run('done');
    await vi.advanceTimersByTimeAsync(BACK_MS);
    expect(voice.audible()).toBe(false);
  });

  it('stays off once the visitor turned it off', async () => {
    await begin();
    voice.toggle();
    run('done');
    await vi.advanceTimersByTimeAsync(BACK_MS);

    run('running');
    await begin();
    expect(voice.audible()).toBe(false);
  });
});
