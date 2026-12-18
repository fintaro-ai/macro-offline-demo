import { afterEach, expect, it, vi } from 'vitest';

async function launch(path: string) {
  history.replaceState({ from: 'demo' }, '', path);
  vi.resetModules();
  return await import('./launch');
}

afterEach(() => {
  history.replaceState(null, '', '/');
});

it('consumes only the requested dashboard entry and preserves the router state', async () => {
  const { takeBuilderLaunch, takeDayTemplate } = await launch(
    '/?demo-dashboard-builder=1&workspace-shell=off#/agents'
  );
  expect(takeBuilderLaunch()).toBe(true);
  expect(location.search).toBe('?workspace-shell=off');
  expect(history.state).toEqual({ from: 'demo' });
  expect(takeBuilderLaunch()).toBe(false);
  expect(takeDayTemplate()).toBe(true);
  expect(takeDayTemplate()).toBe(false);
});

it.each([
  '/#/agents',
  '/?demo-dashboard-builder=0#/agents',
  '/?demo-dashboard-builder=1#/agents/saved',
  '/?demo-dashboard-builder=1#/artifact/example',
  '/?demo-dashboard-builder=1#/agents/~/home',
])('leaves other entry points unchanged, including %s', async (path) => {
  const { takeBuilderLaunch, takeDayTemplate } = await launch(path);
  expect(takeBuilderLaunch()).toBe(false);
  expect(takeDayTemplate()).toBe(false);
  expect(location.pathname + location.search + location.hash).toBe(path);
});

it('does not open a generator after navigation during startup', async () => {
  const { takeBuilderLaunch } = await launch(
    '/?demo-dashboard-builder=1#/agents'
  );
  location.hash = '#/tasks';
  expect(takeBuilderLaunch()).toBe(false);
  location.hash = '#/agents';
  expect(takeBuilderLaunch()).toBe(false);
});

it('takes the one-shot out of the address at boot and still opens the builder once', async () => {
  const { releaseBuilderParam, takeBuilderLaunch } = await launch(
    '/?demo-dashboard-builder=1&demo-brand=kira#/agents'
  );
  releaseBuilderParam();
  expect(location.search).toBe('?demo-brand=kira');
  expect(history.state).toEqual({ from: 'demo' });
  expect(takeBuilderLaunch()).toBe(true);
  expect(takeBuilderLaunch()).toBe(false);
});
