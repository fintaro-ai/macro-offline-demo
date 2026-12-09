import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isOnDashboard, useDashboardToggle } from './dashboard-toggle';

const mocks = vi.hoisted(() => ({
  available: true,
  ready: true,
  widgets: [] as { itemId: string }[],
  add: { mutate: vi.fn(), isPending: false },
  remove: { mutate: vi.fn(), isPending: false },
}));

vi.mock('./home-widgets-available', () => ({
  useHomeWidgetsAvailable: () => () => mocks.available,
}));
vi.mock('@queries/gate', () => ({ queryReadyGate: () => mocks.ready }));
vi.mock('@app/observability/flow', () => ({
  beginInteraction: () => ({ span: undefined, end: () => {} }),
}));
vi.mock('../../queries/home-widgets', () => ({
  useHomeWidgets: () => ({ data: mocks.widgets }),
  useAddHomeWidget: () => mocks.add,
  useRemoveHomeWidget: () => mocks.remove,
}));

function toggle(id = 'd1') {
  return createRoot((dispose) => ({
    ...useDashboardToggle(() => id),
    dispose,
  }));
}

beforeEach(() => {
  mocks.available = true;
  mocks.ready = true;
  mocks.widgets = [];
  mocks.add = { mutate: vi.fn(), isPending: false };
  mocks.remove = { mutate: vi.fn(), isPending: false };
});

describe('isOnDashboard', () => {
  it('finds a page among the widgets', () => {
    expect(isOnDashboard([{ itemId: 'a' }, { itemId: 'b' }], 'b')).toBe(true);
    expect(isOnDashboard([{ itemId: 'a' }], 'b')).toBe(false);
    expect(isOnDashboard(undefined, 'b')).toBe(false);
  });
});

describe('useDashboardToggle', () => {
  it('adds a page that is not a dashboard as a document widget', () => {
    const dashboard = toggle();
    expect(dashboard.isDashboard()).toBe(false);
    dashboard.toggle();
    expect(mocks.add.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        itemType: 'document',
        itemId: 'd1',
        settings: {},
      })
    );
    expect(mocks.remove.mutate).not.toHaveBeenCalled();
    dashboard.dispose();
  });

  it('removes a page that is one', () => {
    mocks.widgets = [{ itemId: 'd1' }];
    const dashboard = toggle();
    expect(dashboard.isDashboard()).toBe(true);
    dashboard.toggle();
    expect(mocks.remove.mutate).toHaveBeenCalledWith('d1');
    expect(mocks.add.mutate).not.toHaveBeenCalled();
    dashboard.dispose();
  });

  it('does nothing while a change is in flight', () => {
    mocks.add.isPending = true;
    const dashboard = toggle();
    expect(dashboard.pending()).toBe(true);
    dashboard.toggle();
    expect(mocks.add.mutate).not.toHaveBeenCalled();
    dashboard.dispose();
  });

  it('is not known, and no dashboard, until the list has loaded', () => {
    mocks.ready = false;
    mocks.widgets = [{ itemId: 'd1' }];
    const dashboard = toggle();
    expect(dashboard.known()).toBe(false);
    expect(dashboard.isDashboard()).toBe(false);
    dashboard.dispose();
  });

  it('is not available where Home widgets are off', () => {
    mocks.available = false;
    const dashboard = toggle();
    expect(dashboard.known()).toBe(false);
    expect(dashboard.isDashboard()).toBe(false);
    dashboard.dispose();
  });
});
