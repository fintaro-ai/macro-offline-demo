import { fireEvent, render } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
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
    expect(row(container, 'mara')?.textContent).toContain('writes the scope');
    expect(row(container, 'mara')?.textContent).toContain('Writing');
    expect(
      container.querySelector('[data-demo-team-progress]')?.textContent
    ).toContain('1 of 5');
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

  it('keeps the live dock clear of it and out of the visitor-edit watch', () => {
    const { container } = render(() => <TeamBoard {...props()} />);
    const board = container.querySelector('[data-demo-team-board]');
    expect(board?.hasAttribute('data-demo-fx-card')).toBe(true);
    expect(board?.getAttribute('aria-label')).toBe('Agent team');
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

  it('says the run was stopped when it was', () => {
    const { container } = render(() => (
      <TeamBoard {...props({ state: state({ status: 'stopped' }) })} />
    ));
    const summary = container.querySelector('[data-demo-team-summary]');
    expect(summary?.hasAttribute('data-complete')).toBe(false);
    expect(summary?.textContent).toContain('The run was stopped');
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
