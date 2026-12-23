/**
 * What a show does to the page around it while it is on stage, and that all
 * of it ends with the show.
 *
 *   bunx vitest run --project demo src/demo/agent/show/ui/show-layer.test.tsx
 */
import { t } from '@app/lib/i18n';
import { createStore } from 'solid-js/store';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markAgentKey } from '../../../agent-keys';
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
import { boardState, openOverview } from '../practice/overview';
import { closeTurns, openTurns } from '../practice/turn';
import {
  clearLine,
  closeStage,
  finishLine,
  openStage,
  placeWorld,
  setAct,
  setCard,
  setOverview,
  showState,
  startLine,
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
let openPanel: () => void;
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

  const [state, setState] = createStore<{
    run: { status: RunStatus };
    panelOpen: boolean;
  }>({ run: { status: 'running' }, panelOpen: false });
  run = (status) => setState('run', { status });
  openPanel = () => setState('panelOpen', true);
  agent = {
    state,
    stage: { state: { visible: false } },
    pause: vi.fn(() => run('paused')),
    resume: vi.fn(() => run('running')),
    stop: vi.fn(async () => undefined),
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

describe('the overview to choose from', () => {
  let leave: () => Promise<void>;

  beforeEach(async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    const left = new AbortController();
    const screen: Partial<CallContext> = {
      animate: async (_, frame) => {
        frame?.(1);
        await new Promise((resolve) => setTimeout(resolve, 1));
        left.signal.throwIfAborted();
      },
      unmark: () => undefined,
    };
    const line = (id: string) => ({ id, text: id });
    const step = openOverview(
      {
        showId: 'probe',
        act: { ...ACT, id: 'choice' },
        hello: [],
        cases: [
          {
            info: ACT,
            can: line('can'),
            sceneId: 'probe:one',
            practice: true,
            suggested: false,
          },
        ],
        choose: line('choose'),
        brokeOff: 'brokeOff',
        voice: 'probe.de',
      },
      'quick'
    );
    if (step.kind !== 'call') throw new Error('the overview is one call');
    const shown = Promise.allSettled([step.run(screen as CallContext)]);
    await vi.waitFor(() => expect(boardState.cases).toHaveLength(1));
    leave = async () => {
      left.abort();
      await vi.advanceTimersByTimeAsync(100);
      await shown;
    };
  });
  afterEach(() => leave());

  const press = (key: string, more: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key, bubbles: true, ...more });
  const send = (event: KeyboardEvent) =>
    (document.activeElement ?? document.body).dispatchEvent(event);

  it('is left with Escape while the focus is in it', () => {
    expect(document.activeElement).toBe(layer());
    send(press('Enter'));
    expect(agent.stop).not.toHaveBeenCalled();
    send(press('Escape'));
    expect(agent.stop).toHaveBeenCalledOnce();
  });

  it('is left with Escape after a press beside its tiles, too', () => {
    const behind = vi.fn();
    document.addEventListener('keydown', behind, true);
    // What a press on the empty ground does to the focus.
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    send(press('Escape'));
    send(press('Escape', { repeat: true }));
    document.removeEventListener('keydown', behind, true);

    expect(agent.stop).toHaveBeenCalledOnce();
    expect(behind).not.toHaveBeenCalled();
  });

  it('stays when the agent itself presses Escape on the page', () => {
    send(markAgentKey(press('Escape')));
    expect(agent.stop).not.toHaveBeenCalled();
  });

  it('leaves the key to the agent’s panel while that is open', () => {
    openPanel();
    send(press('Escape'));
    expect(agent.stop).not.toHaveBeenCalled();
  });

  it('leaves the key to the app once it is gone', async () => {
    await leave();
    send(press('Escape'));
    expect(agent.stop).not.toHaveBeenCalled();
  });

  it('hides the cursor and the marks, as a card does', async () => {
    // `show.css` goes by this attribute.
    expect(layer()?.hasAttribute('data-card')).toBe(true);
    await leave();
    expect(layer()?.hasAttribute('data-card')).toBe(false);
  });
});

describe('the strip above', () => {
  const next = () =>
    layer()?.querySelector(`[aria-label="${t('demo.agentNext')}"]`);
  afterEach(() => closeTurns());

  it('offers no "next" while the card says that it is the visitor’s turn', async () => {
    await begin();
    expect(next()).toBeTruthy();

    openTurns('one', ['a task'], 'probe:one');
    setCard({ ...ACT, kind: 'iris', stage: 'in' }, 1);
    expect(next()).toBeNull();

    closeTurns();
    expect(next()).toBeTruthy();
  });
});

describe('the sound of a show', () => {
  it('does not go on with a line that somebody cut short', async () => {
    await begin();
    let end: (heard: boolean) => void = () => undefined;
    vi.spyOn(voice.narration, 'speak').mockImplementation(
      () =>
        new Promise((resolve) => {
          end = resolve;
        })
    );
    const cancel = vi
      .spyOn(voice.narration, 'cancel')
      .mockImplementation(() => end(false));
    startLine('one.1', 'A line that takes its time.');
    expect(voice.narration.speak).toHaveBeenCalledOnce();
    expect(cancel).not.toHaveBeenCalled();

    // "Next", and the card of the act after it comes in.
    finishLine();
    clearLine();
    expect(cancel).toHaveBeenCalledOnce();
  });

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
