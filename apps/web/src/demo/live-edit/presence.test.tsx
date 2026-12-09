import { fireEvent, render, screen } from '@solidjs/testing-library';
import { For, type JSX } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import type { PlacedAnchor } from './overlay';
import {
  AgentChips,
  AgentCursors,
  ControlBar,
  type ControlBarProps,
  chipText,
  statusText,
} from './presence';
import type { AgentState, SessionSnapshot } from './session';

// The app's controls pull in the icon set and Kobalte; plain stand-ins keep
// the buttons, names and clicks this test reads.
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props} />
  ),
  Tabs: (props: {
    options: readonly { value: string; label: string }[];
    value: string;
    onChange(value: string): void;
    'aria-label': string;
  }) => (
    <div role="group" aria-label={props['aria-label']}>
      <For each={props.options}>
        {(option) => (
          <button
            type="button"
            aria-pressed={option.value === props.value}
            onClick={() => props.onChange(option.value)}
          >
            {option.label}
          </button>
        )}
      </For>
    </div>
  ),
}));
vi.mock('@ui/utils/classname', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

const MARA: AgentState = {
  id: 'mara',
  name: 'Mara',
  color: 'violet',
  role: 'writer',
  activity: 'writing',
  edits: 3,
};
const JONAS: AgentState = {
  id: 'jonas',
  name: 'Jonas',
  color: 'green',
  role: 'editor',
  activity: 'working',
  status: 'Reads the draft',
  edits: 0,
};

function snapshot(patch: Partial<SessionSnapshot> = {}): SessionSnapshot {
  return {
    runId: 1,
    status: 'running',
    sceneId: 'markdown-single',
    agents: [MARA],
    speed: 1,
    ...patch,
  };
}

function bar(patch: Partial<ControlBarProps> = {}): ControlBarProps {
  return {
    state: snapshot(),
    onPause: vi.fn(),
    onResume: vi.fn(),
    onStop: vi.fn(),
    onRestart: vi.fn(),
    onSpeed: vi.fn(),
    onClose: vi.fn(),
    ...patch,
  };
}

describe('AgentChips', () => {
  it('is a polite live region with one chip per agent', () => {
    const { container } = render(() => (
      <AgentChips agents={[MARA, JONAS]} paused={false} />
    ));
    const list = container.querySelector('[data-demo-live-chips]');
    expect(list?.getAttribute('aria-live')).toBe('polite');
    expect(container.querySelectorAll('[data-demo-live-chip]')).toHaveLength(2);
    expect(screen.getAllByText(/Mara/).length).toBeGreaterThan(0);
  });

  it('says what the agent says it does, else its state', () => {
    expect(chipText({ kind: 'writing' }, 'Mara')).toContain('Mara');
    expect(
      chipText({ kind: 'status', status: 'Reads the draft' }, 'Jonas')
    ).toContain('Reads the draft');
    render(() => <AgentChips agents={[JONAS]} paused={false} />);
    expect(screen.getByText(/Reads the draft/)).toBeTruthy();
  });

  it('says paused for an agent that has not finished', () => {
    const { container } = render(() => (
      <AgentChips agents={[MARA, { ...JONAS, activity: 'done' }]} paused />
    ));
    const chips = container.querySelectorAll('[data-demo-live-chip]');
    expect(chips[0]?.textContent).toContain(
      chipText({ kind: 'paused' }, 'Mara')
    );
    expect(chips[1]?.textContent).toContain(
      chipText({ kind: 'done' }, 'Jonas')
    );
    expect(chips[0]?.getAttribute('data-activity')).toBe('writing');
    expect(chips[1]?.getAttribute('data-activity')).toBe('done');
  });
});

describe('ControlBar', () => {
  it('pauses a running run and resumes a paused one', () => {
    const props = bar();
    const view = render(() => <ControlBar {...props} />);
    fireEvent.click(
      view.container.querySelector('[data-demo-live-toggle="pause"]')!
    );
    expect(props.onPause).toHaveBeenCalledOnce();
    view.unmount();

    const paused = bar({
      state: snapshot({ status: 'paused', pauseReason: 'manual' }),
    });
    const second = render(() => <ControlBar {...paused} />);
    fireEvent.click(
      second.container.querySelector('[data-demo-live-toggle="resume"]')!
    );
    expect(paused.onResume).toHaveBeenCalledOnce();
  });

  it('stops, and changes the speed', () => {
    const props = bar();
    const { container } = render(() => <ControlBar {...props} />);
    fireEvent.click(container.querySelector('[data-demo-live-stop]')!);
    expect(props.onStop).toHaveBeenCalledOnce();
    const speeds = container.querySelectorAll('[aria-pressed]');
    expect(speeds).toHaveLength(3);
    fireEvent.click(speeds[2] as Element);
    expect(props.onSpeed).toHaveBeenCalledWith(2);
  });

  it('offers start again and close once the run is over, and no stop', () => {
    const props = bar({ state: snapshot({ status: 'finished' }) });
    const { container } = render(() => <ControlBar {...props} />);
    expect(container.querySelector('[data-demo-live-stop]')).toBeNull();
    fireEvent.click(container.querySelector('[data-demo-live-restart]')!);
    fireEvent.click(container.querySelector('[data-demo-live-close]')!);
    expect(props.onRestart).toHaveBeenCalledOnce();
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('names the status, and says why a run is paused', () => {
    const manual = statusText(
      snapshot({ status: 'paused', pauseReason: 'manual' })
    );
    const input = statusText(
      snapshot({ status: 'paused', pauseReason: 'input' })
    );
    expect(manual).not.toBe('');
    expect(input).not.toBe(manual);
    expect(statusText(snapshot({ status: 'idle' }))).toBe('');
  });
});

describe('AgentCursors', () => {
  const caret: PlacedAnchor = {
    agentId: 'mara',
    anchor: {
      kind: 'caret',
      rects: () => [{ left: 40, top: 80, width: 2, height: 20 }],
    },
  };

  it('draws a caret with the agent name and never takes the pointer', () => {
    const { container } = render(() => (
      <AgentCursors placed={[caret]} agents={[MARA]} tick={0} />
    ));
    const layer = container.querySelector('[data-demo-live-cursors]');
    expect(layer?.className).toContain('pointer-events-none');
    expect(layer?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('[data-demo-live-flag]')?.textContent).toBe(
      'Mara'
    );
    expect(
      (container.querySelector('[data-demo-live-caret]') as HTMLElement).style
        .left
    ).toBe('40px');
  });

  it('asks the anchor for its rects again when the tick changes', async () => {
    const { createSignal } = await import('solid-js');
    const [tick, setTick] = createSignal(0);
    let left = 10;
    const moving: PlacedAnchor = {
      agentId: 'mara',
      anchor: {
        kind: 'caret',
        rects: () => [{ left, top: 0, width: 2, height: 10 }],
      },
    };
    const { container } = render(() => (
      <AgentCursors placed={[moving]} agents={[MARA]} tick={tick()} />
    ));
    const caretEl = () =>
      container.querySelector('[data-demo-live-caret]') as HTMLElement;
    expect(caretEl().style.left).toBe('10px');
    left = 55;
    setTick(1);
    expect(caretEl().style.left).toBe('55px');
  });

  it('draws a selection from its rects and skips an agent it does not know', () => {
    const selection: PlacedAnchor = {
      agentId: 'jonas',
      anchor: {
        kind: 'selection',
        rects: () => [
          { left: 0, top: 0, width: 50, height: 16 },
          { left: 0, top: 16, width: 30, height: 16 },
        ],
      },
    };
    const stranger: PlacedAnchor = { ...caret, agentId: 'nobody' };
    const { container } = render(() => (
      <AgentCursors
        placed={[selection, stranger]}
        agents={[MARA, JONAS]}
        tick={0}
      />
    ));
    expect(
      container.querySelectorAll('[data-demo-live-selection]')
    ).toHaveLength(2);
    expect(
      container.querySelector('[data-demo-live-cursor="nobody"]')
    ).toBeNull();
  });
});
