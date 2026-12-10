import { fireEvent, render } from '@solidjs/testing-library';
import { createSignal, type JSX } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import type { AgentState, SessionSnapshot } from '../../session';
import { TeamBoard, type TeamBoardProps } from './board';

// The app's controls pull in the icon set and Kobalte; plain stand-ins keep
// the buttons, names and clicks this test reads.
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props} />
  ),
}));
vi.mock('@ui/utils/classname', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

function agent(id: string, patch: Partial<AgentState> = {}): AgentState {
  return {
    id,
    name: id.charAt(0).toUpperCase() + id.slice(1),
    color: 'blue',
    role: 'writer',
    activity: 'working',
    edits: 4,
    ...patch,
  };
}

function state(patch: Partial<SessionSnapshot> = {}): SessionSnapshot {
  return {
    runId: 1,
    status: 'running',
    sceneId: 'agent-team',
    speed: 1,
    agents: [
      agent('mara', { activity: 'writing', status: 'writes the scope' }),
      agent('noor', { activity: 'done', edits: 30 }),
      agent('lena', { activity: 'waiting', edits: 0 }),
      agent('elias', { activity: 'working', held: true }),
      agent('pavel', { activity: 'working' }),
    ],
    ...patch,
  };
}

function props(patch: Partial<TeamBoardProps> = {}): TeamBoardProps {
  return {
    state: state(),
    locale: 'en',
    statusOf: () => 'ready',
    elapsedMs: () => 91_000,
    touch: false,
    onOpen: vi.fn(),
    onHold: vi.fn(),
    onRelease: vi.fn(),
    onRunAgain: vi.fn(),
    onClose: vi.fn(),
    ...patch,
  };
}

const row = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(`[data-demo-team-row="${id}"]`);

describe('TeamBoard', () => {
  it('lists every agent with its state, its file and what it says it does', () => {
    const { container } = render(() => <TeamBoard {...props()} />);
    expect(container.querySelectorAll('[data-demo-team-row]')).toHaveLength(5);
    expect(row(container, 'mara')?.getAttribute('data-state')).toBe('writing');
    expect(row(container, 'noor')?.getAttribute('data-state')).toBe('done');
    expect(row(container, 'lena')?.getAttribute('data-state')).toBe('waiting');
    expect(row(container, 'elias')?.getAttribute('data-state')).toBe('paused');
    expect(row(container, 'mara')?.textContent).toContain('Writing');
    expect(
      container.querySelector('[data-demo-team-progress]')?.textContent
    ).toContain('1 of 5');
  });

  it('keeps each row and its buttons while the run changes, so a press never lands on a node that was rebuilt', () => {
    const [snapshot, setSnapshot] = createSignal(state());
    const board = props();
    const { container } = render(() => (
      <TeamBoard {...board} state={snapshot()} />
    ));
    const open = row(container, 'lena')?.querySelector('[data-demo-team-open]');
    const hold = row(container, 'mara')?.querySelector('[data-demo-team-hold]');
    const li = row(container, 'noor');
    for (let step = 0; step < 5; step += 1) {
      // A fresh snapshot with fresh agent objects, as the session makes them.
      setSnapshot(
        state({
          agents: snapshot().agents.map((each) => ({
            ...each,
            edits: each.edits + step + 1,
          })),
        })
      );
    }
    expect(row(container, 'lena')?.querySelector('[data-demo-team-open]')).toBe(
      open
    );
    expect(row(container, 'mara')?.querySelector('[data-demo-team-hold]')).toBe(
      hold
    );
    expect(row(container, 'noor')).toBe(li);
    fireEvent.click(open as Element);
    expect(board.onOpen).toHaveBeenCalledWith('mail');
  });

  it('follows the state of a row in place', () => {
    const [snapshot, setSnapshot] = createSignal(state());
    const { container } = render(() => (
      <TeamBoard {...props()} state={snapshot()} />
    ));
    const li = row(container, 'lena');
    expect(li?.getAttribute('data-state')).toBe('waiting');
    setSnapshot(
      state({
        agents: snapshot().agents.map((each) =>
          each.id === 'lena'
            ? { ...each, activity: 'writing', status: 'writes the opening' }
            : each
        ),
      })
    );
    expect(row(container, 'lena')).toBe(li);
    expect(li?.getAttribute('data-state')).toBe('writing');
    expect(
      li?.querySelector('[data-demo-team-line]')?.getAttribute('title')
    ).toBe('writes the opening');
  });

  it('tells the rows apart by a short file name, with the full name and kind to hover', () => {
    const { container } = render(() => <TeamBoard {...props()} />);
    const files = [...container.querySelectorAll('[data-demo-team-file]')];
    const labels = files.map((element) => element.textContent);
    expect(new Set(labels).size).toBe(5);
    expect(labels).toContain('Price table');
    const prices = row(container, 'noor')?.querySelector(
      '[data-demo-team-file]'
    );
    expect(prices?.getAttribute('title')).toContain('Donautal offer');
    expect(prices?.getAttribute('title')).toContain('Spreadsheet');
  });

  it('says what an agent does on a phone, and in a hover title on a desktop', () => {
    const desktop = render(() => <TeamBoard {...props()} />);
    expect(row(desktop.container, 'mara')?.textContent).not.toContain(
      'writes the scope'
    );
    expect(
      row(desktop.container, 'mara')
        ?.querySelector('[data-demo-team-line]')
        ?.getAttribute('title')
    ).toBe('writes the scope');
    desktop.unmount();
    const phone = render(() => <TeamBoard {...props({ touch: true })} />);
    fireEvent.click(
      phone.container.querySelector('[data-demo-team-toggle]') as Element
    );
    expect(row(phone.container, 'mara')?.textContent).toContain(
      'writes the scope'
    );
  });

  it('opens the file of a row with its Open button', () => {
    const board = props();
    const { container } = render(() => <TeamBoard {...board} />);
    const open = row(container, 'noor')?.querySelector('[data-demo-team-open]');
    expect(open?.getAttribute('data-demo-team-open')).toBe('prices');
    fireEvent.click(open as Element);
    expect(board.onOpen).toHaveBeenCalledWith('prices');
  });

  it('names each button for its file or agent', () => {
    const { container } = render(() => <TeamBoard {...props()} />);
    const open = row(container, 'mara')?.querySelector('[data-demo-team-open]');
    expect(open?.getAttribute('aria-label')).toMatch(/^Open /);
    const hold = row(container, 'mara')?.querySelector('[data-demo-team-hold]');
    expect(hold?.getAttribute('aria-label')).toBe('Pause Mara');
  });

  it('holds one agent and releases a held one', () => {
    const board = props();
    const { container } = render(() => <TeamBoard {...board} />);
    fireEvent.click(
      row(container, 'mara')?.querySelector('[data-demo-team-hold]') as Element
    );
    expect(board.onHold).toHaveBeenCalledWith('mara');
    const held = row(container, 'elias')?.querySelector(
      '[data-demo-team-hold]'
    );
    expect(held?.getAttribute('data-demo-team-hold')).toBe('resume');
    expect(held?.getAttribute('aria-label')).toBe('Resume Elias');
    fireEvent.click(held as Element);
    expect(board.onRelease).toHaveBeenCalledWith('elias');
  });

  it('offers no pause for an agent that is done', () => {
    const { container } = render(() => <TeamBoard {...props()} />);
    expect(
      row(container, 'noor')?.querySelector('[data-demo-team-hold]')
    ).toBeNull();
  });

  it('disables Open for a file that is not available and says so', () => {
    const { container } = render(() => (
      <TeamBoard
        {...props({
          statusOf: (id) => (id === 'mail' ? 'unavailable' : 'ready'),
        })}
      />
    ));
    const open = row(container, 'lena')?.querySelector<HTMLButtonElement>(
      '[data-demo-team-open]'
    );
    expect(open?.disabled).toBe(true);
    expect(row(container, 'lena')?.getAttribute('data-state')).toBe(
      'unavailable'
    );
  });

  it('collapses to its title and comes back', () => {
    const { container } = render(() => <TeamBoard {...props()} />);
    const toggle = container.querySelector(
      '[data-demo-team-toggle]'
    ) as Element;
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);
    expect(container.querySelectorAll('[data-demo-team-row]')).toHaveLength(0);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(container.querySelectorAll('[data-demo-team-row]')).toHaveLength(5);
  });

  it('starts collapsed on a phone', () => {
    const { container } = render(() => (
      <TeamBoard {...props({ touch: true })} />
    ));
    expect(container.querySelectorAll('[data-demo-team-row]')).toHaveLength(0);
    expect(
      container
        .querySelector('[data-demo-team-board]')
        ?.hasAttribute('data-collapsed')
    ).toBe(true);
  });

  it('is an obstacle the live dock keeps clear of on a desktop, and rides on the dock on a phone', () => {
    const desktop = render(() => <TeamBoard {...props()} />);
    const board = desktop.container.querySelector('[data-demo-team-board]');
    expect(board?.hasAttribute('data-demo-fx-card')).toBe(true);
    // The dock skips what carries the live edit's own mark: the desktop board must not.
    expect(board?.hasAttribute('data-demo-live-edit-ui')).toBe(false);
    expect(board?.getAttribute('aria-label')).toBe('Agent team');
    desktop.unmount();
    const phone = render(() => (
      <TeamBoard {...props({ touch: true, bottomOffset: 200 })} />
    ));
    const onPhone = phone.container.querySelector<HTMLElement>(
      '[data-demo-team-board]'
    );
    expect(onPhone?.hasAttribute('data-demo-live-edit-ui')).toBe(true);
    expect(onPhone?.style.bottom).toBe('200px');
  });

  it('has no summary while the run plays', () => {
    const { container } = render(() => <TeamBoard {...props()} />);
    expect(container.querySelector('[data-demo-team-summary]')).toBeNull();
  });
});

describe('TeamBoard summary', () => {
  const finished = (): SessionSnapshot =>
    state({
      status: 'finished',
      agents: ['mara', 'noor', 'lena', 'elias', 'pavel'].map((id, index) =>
        agent(id, { activity: 'done', edits: 10 * (index + 1) })
      ),
    });

  it('shows files, edits, time and that the mail was not sent when the run is done', () => {
    const { container } = render(() => (
      <TeamBoard {...props({ state: finished() })} />
    ));
    const summary = container.querySelector('[data-demo-team-summary]');
    expect(summary?.hasAttribute('data-complete')).toBe(true);
    expect(summary?.textContent).toContain('The team is done');
    expect(
      summary?.querySelector('[data-demo-team-stat="files"]')?.textContent
    ).toBe('5 files');
    expect(
      summary?.querySelector('[data-demo-team-stat="edits"]')?.textContent
    ).toBe('150 edits');
    expect(
      summary?.querySelector('[data-demo-team-stat="time"]')?.textContent
    ).toContain('1:31');
    expect(summary?.textContent).toContain('not been sent');
  });

  it('runs again and closes', () => {
    const board = props({ state: finished() });
    const { container } = render(() => <TeamBoard {...board} />);
    fireEvent.click(
      container.querySelector('[data-demo-team-run-again]') as Element
    );
    expect(board.onRunAgain).toHaveBeenCalledOnce();
    fireEvent.click(
      container.querySelector('[data-demo-team-close]') as Element
    );
    expect(board.onClose).toHaveBeenCalledOnce();
  });

  it('says the run was stopped when it was, and shows no agent as writing', () => {
    const { container } = render(() => (
      <TeamBoard {...props({ state: state({ status: 'stopped' }) })} />
    ));
    const summary = container.querySelector('[data-demo-team-summary]');
    expect(summary?.hasAttribute('data-complete')).toBe(false);
    expect(summary?.textContent).toContain('The run was stopped');
    expect(row(container, 'mara')?.getAttribute('data-state')).toBe('stopped');
    expect(row(container, 'mara')?.textContent).toContain('Stopped');
    expect(row(container, 'mara')?.textContent).not.toContain('Writing');
    expect(row(container, 'noor')?.getAttribute('data-state')).toBe('done');
  });

  it('lets no agent be held once the run is over, but files can still be opened', () => {
    const board = props({ state: finished() });
    const { container } = render(() => <TeamBoard {...board} />);
    expect(container.querySelector('[data-demo-team-hold]')).toBeNull();
    fireEvent.click(
      container.querySelector('[data-demo-team-open="dashboard"]') as Element
    );
    expect(board.onOpen).toHaveBeenCalledWith('dashboard');
  });
});
