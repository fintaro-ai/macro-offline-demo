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

function fakeVoice(): ExplainVoice {
  return {
    narration: {
      speak: async () => undefined,
      cancel: () => undefined,
      setEnabled: () => undefined,
    } as unknown as ExplainVoice['narration'],
    audible: () => false,
    setAudible: () => undefined,
    inCall: () => false,
    setInCall: () => undefined,
  };
}

/** The window inside the agent's providers, mounted only while a run is on, as `controls.tsx` does. */
function mount(agent: LiveAgent) {
  return render(() => {
    const voice = fakeVoice();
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
});
