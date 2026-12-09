import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DashboardRowButton,
  DashboardRowMarker,
  useDashboardBlockTool,
} from './add-as-dashboard-button';

const state = vi.hoisted(() => ({
  known: true,
  isDashboard: false,
  pending: false,
  toggle: vi.fn(),
}));

vi.mock('./shared/dashboard-toggle', () => ({
  useDashboardToggle: () => ({
    available: () => true,
    known: () => state.known,
    isDashboard: () => state.isDashboard,
    pending: () => state.pending,
    toggle: state.toggle,
  }),
  useIsDashboard: () => ({
    available: () => true,
    known: () => state.known,
    isDashboard: () => state.isDashboard,
  }),
}));

beforeEach(() => {
  state.known = true;
  state.isDashboard = false;
  state.pending = false;
  state.toggle.mockReset();
});
afterEach(cleanup);

describe('DashboardRowButton', () => {
  it('offers to add a page that is not a dashboard, and says so', () => {
    render(() => <DashboardRowButton documentId="d1" />);
    const button = screen.getByRole('button', { name: 'Add as dashboard' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.dataset.dashboardToggle).toBe('off');
  });

  it('offers to remove a page that is one, and says so', () => {
    state.isDashboard = true;
    render(() => <DashboardRowButton documentId="d1" />);
    const button = screen.getByRole('button', {
      name: 'Remove from dashboard',
    });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.dataset.dashboardToggle).toBe('on');
  });

  it('toggles on a click without opening the row it sits in', () => {
    const onRowClick = vi.fn();
    render(() => (
      <div onClick={onRowClick}>
        <DashboardRowButton documentId="d1" />
      </div>
    ));
    fireEvent.click(screen.getByRole('button'));
    expect(state.toggle).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('is disabled while a change is in flight', () => {
    state.pending = true;
    render(() => <DashboardRowButton documentId="d1" />);
    expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true);
  });

  it('shows nothing until the dashboards are known', () => {
    state.known = false;
    render(() => <DashboardRowButton documentId="d1" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('DashboardRowMarker', () => {
  it('marks a dashboard and only a dashboard', () => {
    const { unmount } = render(() => <DashboardRowMarker documentId="d1" />);
    expect(screen.queryByRole('img')).toBeNull();
    unmount();

    state.isDashboard = true;
    render(() => <DashboardRowMarker documentId="d1" />);
    expect(screen.getByRole('img', { name: 'On your dashboard' })).toBeTruthy();
  });
});

describe('useDashboardBlockTool', () => {
  function tool() {
    let made!: ReturnType<typeof useDashboardBlockTool>;
    render(() => {
      made = useDashboardBlockTool(() => 'd1');
      return null;
    });
    return made;
  }

  it('reads by state, is offered once known, and runs the toggle', () => {
    const block = tool();
    const label = () =>
      typeof block.label === 'function' ? block.label() : block.label;
    expect(label()).toBe('Add as dashboard');
    expect(block.condition?.()).toBe(true);
    expect(block.isActive?.()).toBe(false);

    state.isDashboard = true;
    expect(label()).toBe('Remove from dashboard');
    expect(block.isActive?.()).toBe(true);

    block.action();
    expect(state.toggle).toHaveBeenCalledTimes(1);

    state.known = false;
    expect(block.condition?.()).toBe(false);
  });

  it('draws its own header button', () => {
    const block = tool();
    const Button = block.buttonComponent!;
    render(() => <Button grouped={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add as dashboard' }));
    expect(state.toggle).toHaveBeenCalledTimes(1);
  });
});
