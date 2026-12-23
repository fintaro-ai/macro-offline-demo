import { t } from '@app/lib/i18n';
import { render, screen } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { createStore } from 'solid-js/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunSnapshot } from '../core/runner';
import type { AgentViewState, LiveAgent } from '../runtime/agent';
import { createStage } from '../runtime/stage';
import { LiveAgentContext } from './context';
import { createExplainSession, ExplainSessionContext } from './explain-session';
import { type ExplainVoice, ExplainVoiceContext } from './explain-voice';
import { ExplainWindow } from './explain-window';

// The app's controls pull in the icon set and Kobalte, which this test does
// not need; plain stand-ins keep the buttons and text it reads.
const { Empty } = vi.hoisted(() => ({ Empty: () => null }));
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button
      type="button"
      aria-label={props['aria-label']}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  ),
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
  Select: Object.assign(Empty, {
    Item: Empty,
    ItemLabel: Empty,
    ItemIndicator: Empty,
    Trigger: Empty,
    Value: Empty,
    Icon: Empty,
    Content: Empty,
    Listbox: Empty,
  }),
}));
vi.mock('../../../features/channel/Call/components/CallLiveChip', () => ({
  CallLiveChip: (props: { startedAt: string }) => (
    <span data-testid="call-timer">{props.startedAt}</span>
  ),
}));
vi.mock('./speed-tabs', () => ({ AgentSpeedTabs: Empty }));
vi.mock('../persona/persona-avatar', () => ({ PersonaAvatar: Empty }));
vi.mock('../call/agent-call', () => ({ spokenLanguageFor: () => 'en' }));
vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));

const RUN: RunSnapshot = {
  status: 'running',
  scriptId: 'command:open-mail',
  sceneIndex: 0,
  sceneCount: 1,
  stepIndex: 0,
  stepCount: 2,
  speed: 1,
  outcomes: [],
};

/**
 * The parts of the live agent the window reads, with `ask` in the order the
 * real one (`runtime/agent.ts`) works: the visitor's line while the panel is
 * open, then the run taken up (panel closed, no run) and a new run playing
 * its reply.
 */
function fakeAgent() {
  const stage = createStage();
  const [state, setState] = createStore<AgentViewState>({
    run: undefined,
    mode: undefined,
    title: '',
    scenes: [{ id: 's1', title: 'Open Mail' }],
    pressesBefore: 0,
    speed: 1,
    panelOpen: true,
    thinking: false,
    transcript: [],
    lastAnswer: undefined,
    resumed: undefined,
  });
  const ask = (request: string, reply: string) => {
    setState('transcript', (entries) => [
      ...entries,
      { from: 'visitor', text: request },
    ]);
    setState({ run: undefined, panelOpen: false });
    setState({ run: { ...RUN }, mode: 'command' });
    stage.say(reply);
  };
  const agent = {
    state,
    stage,
    openPanel: () => setState('panelOpen', true),
    closePanel: () => setState('panelOpen', false),
    previous: () => undefined,
    next: () => undefined,
    pause: () => setState('run', 'status', 'paused'),
    resume: () => setState('run', 'status', 'running'),
    stop: async () => undefined,
    goToChapter: () => undefined,
  } as unknown as LiveAgent;
  return { agent, ask, setState };
}

function fakeVoice(inCall = false): ExplainVoice {
  return {
    narration: {
      speak: async () => undefined,
      cancel: () => undefined,
      setEnabled: () => undefined,
    } as unknown as ExplainVoice['narration'],
    audible: () => false,
    setAudible: () => undefined,
    toggle: () => undefined,
    muted: () => false,
    inCall: () => inCall,
    setInCall: () => undefined,
  };
}

/** The window inside the agent's providers, mounted only while a run is on, as `controls.tsx` does. */
function mount(agent: LiveAgent, inCall = false) {
  return render(() => {
    const voice = fakeVoice(inCall);
    const session = createExplainSession(agent, voice);
    return (
      <LiveAgentContext.Provider value={agent}>
        <ExplainVoiceContext.Provider value={voice}>
          <ExplainSessionContext.Provider value={session}>
            {agent.state.run ? <ExplainWindow /> : null}
          </ExplainSessionContext.Provider>
        </ExplainVoiceContext.Provider>
      </LiveAgentContext.Provider>
    );
  });
}

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    (query: string) => ({ matches: false, media: query }) as MediaQueryList
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the explain window', () => {
  it('shows the request that started the run in its transcript', () => {
    const { agent, ask } = fakeAgent();
    mount(agent);

    ask('Show me the mail', 'Here is your mail.');

    const visitor = document.querySelector(
      '[data-demo-agent-window-line="visitor"]'
    );
    expect(visitor?.textContent).toContain('Show me the mail');
    expect(
      document.querySelector('[data-demo-agent-window-line="agent"]')
    ).not.toBeNull();
  });

  it('keeps a request asked while a run is on screen', () => {
    const { agent, ask } = fakeAgent();
    mount(agent);

    ask('Show me the mail', 'Here is your mail.');
    agent.openPanel();
    ask('Now the calendar', 'This is the calendar.');

    const said = [
      ...document.querySelectorAll('[data-demo-agent-window-line="visitor"]'),
    ].map((line) => line.textContent);
    expect(said).toHaveLength(2);
    expect(said[1]).toContain('Now the calendar');
  });

  it('keeps its transcript and timer when the panel opens and closes', () => {
    const { agent, ask, setState } = fakeAgent();
    mount(agent);
    ask('Show me the mail', 'Here is your mail.');
    const startedAt = screen.getByTestId('call-timer').textContent;

    agent.openPanel();
    expect(document.querySelector('[data-demo-agent-window]')).toBeNull();
    setState('panelOpen', false);

    expect(screen.getByTestId('call-timer').textContent).toBe(startedAt);
    expect(
      document.querySelector('[data-demo-agent-window-line="visitor"]')
        ?.textContent
    ).toContain('Show me the mail');
  });

  it('counts the step within its chapter, as the Steps list does', () => {
    const { agent, ask, setState } = fakeAgent();
    mount(agent);
    ask('Show me the board', 'Here is the board.');
    setState({
      scenes: [
        { id: 'a1', title: 'Home', chapterId: 'a', chapterTitle: 'Start' },
        { id: 'a2', title: 'Tasks', chapterId: 'a', chapterTitle: 'Start' },
        { id: 'b1', title: 'Open', chapterId: 'b', chapterTitle: 'Board' },
        { id: 'b2', title: 'Move', chapterId: 'b', chapterTitle: 'Board' },
        { id: 'b3', title: 'Done', chapterId: 'b', chapterTitle: 'Board' },
      ],
    });
    setState('run', { sceneIndex: 3, sceneCount: 5 });

    const status = t('demo.agentSceneOf', {
      index: 2,
      count: 3,
      title: 'Move',
    });
    expect(screen.getByText(status)).toBeTruthy();
    expect(
      screen.getByText(t('demo.agentWindowSteps', { index: 2, count: 3 }))
    ).toBeTruthy();
  });

  it('holds the words while the run is paused', () => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'performance', 'Date'],
    });
    const { agent, ask } = fakeAgent();
    mount(agent);
    ask('Show me the mail', 'One two three four five six seven eight.');
    const agentLine = () =>
      document
        .querySelector('[data-demo-agent-window-line="agent"] [aria-hidden]')
        ?.textContent?.trim();

    vi.advanceTimersByTime(800);
    agent.pause();
    const held = agentLine();
    vi.advanceTimersByTime(5000);
    expect(agentLine()).toBe(held);
    expect(held).not.toBe('One two three four five six seven eight.');

    agent.resume();
    vi.advanceTimersByTime(10_000);
    expect(agentLine()).toBe('One two three four five six seven eight.');
  });

  it('docks above the app’s call player during a call, with no second tile', async () => {
    const player = document.createElement('div');
    player.setAttribute('role', 'region');
    const tile = document.createElement('div');
    tile.setAttribute('data-call-player-participant', '');
    player.append(tile);
    document.body.append(player);
    player.getBoundingClientRect = () =>
      ({ left: 1000, top: 600, width: 320, height: 240 }) as DOMRect;
    const { agent, ask } = fakeAgent();
    mount(agent, true);
    ask('Show me the mail', 'Here is your mail.');

    await vi.waitFor(() =>
      expect(
        document
          .querySelector('[data-demo-agent-window]')
          ?.getAttribute('data-demo-agent-window')
      ).toBe('docked')
    );
    const docked = document.querySelector<HTMLElement>(
      '[data-demo-agent-window]'
    );
    expect(docked?.style.left).toBe('1000px');
    expect(docked?.style.width).toBe('320px');
    expect(screen.queryByTestId('call-timer')).toBeNull();
    expect(
      screen.queryByRole('button', { name: t('demo.agentStop') })
    ).toBeNull();
    player.remove();
  });
});
