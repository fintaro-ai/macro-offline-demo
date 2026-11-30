import { err, ok, ResultAsync } from 'neverthrow';
import { describe, expect, it, vi } from 'vitest';
import type { OpenUIHostProps, OpenUIIssue } from './contract';
import { createOpenUIController } from './controller';
import type {
  OpenUIMountOptions,
  OpenUIRuntime,
} from './runtime-types';

function runtimeFixture() {
  const mounts: {
    options: OpenUIMountOptions;
    updateMode: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  }[] = [];
  const runtime: OpenUIRuntime = {
    validate: (source) =>
      source === 'invalid' ? err({ kind: 'invalid-source' }) : ok(undefined),
    mount: (_target, options) => {
      const mounted = {
        options,
        updateMode: vi.fn(),
        dispose: vi.fn(),
      };
      mounts.push(mounted);
      options.onReady();
      return ok(mounted);
    },
  };
  return { runtime, mounts };
}

function deferredRuntime() {
  let complete: ((runtime: OpenUIRuntime) => void) | undefined;
  const promise = new Promise<OpenUIRuntime>((resolve) => {
    complete = resolve;
  });
  return {
    load: () => ResultAsync.fromPromise(
      promise,
      (): OpenUIIssue => ({ kind: 'runtime-unavailable' })
    ),
    resolve(runtime: OpenUIRuntime) {
      if (!complete) throw new Error('Missing test promise resolver.');
      complete(runtime);
    },
  };
}

function input(overrides: Partial<OpenUIHostProps> = {}): OpenUIHostProps {
  return {
    source: 'first',
    identityKey: 'account-a:artifact-a:revision-a',
    mode: 'light',
    ...overrides,
  };
}

describe('OpenUI renderer ownership', () => {
  it('never mounts after disposal while an import is pending', async () => {
    const deferred = deferredRuntime();
    const fixture = runtimeFixture();
    const controller = createOpenUIController(
      document.createElement('div'),
      deferred.load
    );
    const update = controller.update(input());
    controller.dispose();
    deferred.resolve(fixture.runtime);
    await update;
    expect(fixture.mounts).toHaveLength(0);
  });

  it('only mounts the latest account when a shared import finishes', async () => {
    const deferred = deferredRuntime();
    const fixture = runtimeFixture();
    const controller = createOpenUIController(
      document.createElement('div'),
      deferred.load
    );
    const first = controller.update(input({ initialState: { $note: 'old' } }));
    const next = controller.update(input({
      identityKey: 'account-b:artifact-a:revision-a',
      initialState: { $note: 'new' },
    }));
    deferred.resolve(fixture.runtime);
    await Promise.all([first, next]);
    expect(fixture.mounts).toHaveLength(1);
    expect(fixture.mounts[0]?.options.initialState).toEqual({ $note: 'new' });
    controller.dispose();
  });

  it('keeps same-source state while changing theme and callback references', async () => {
    const fixture = runtimeFixture();
    const deferred = deferredRuntime();
    deferred.resolve(fixture.runtime);
    const firstCallback = vi.fn();
    const nextCallback = vi.fn();
    const controller = createOpenUIController(
      document.createElement('div'),
      deferred.load
    );
    await controller.update(input({
      initialState: { $note: 'saved' },
      onStateChange: firstCallback,
    }));
    await controller.update(input({
      mode: 'dark',
      initialState: { $note: 'parent replacement' },
      onStateChange: nextCallback,
    }));
    expect(fixture.mounts).toHaveLength(1);
    expect(fixture.mounts[0]?.options.initialState).toEqual({ $note: 'saved' });
    expect(fixture.mounts[0]?.updateMode).toHaveBeenCalledWith('dark');
    fixture.mounts[0]?.options.onStateChange({ $note: 'typed' });
    expect(firstCallback).not.toHaveBeenCalled();
    expect(nextCallback).toHaveBeenCalledWith({ $note: 'typed' });
    controller.dispose();
  });

  it('resets on a source revision and suppresses callbacks from the old tree', async () => {
    const fixture = runtimeFixture();
    const deferred = deferredRuntime();
    deferred.resolve(fixture.runtime);
    const changed = vi.fn();
    const controller = createOpenUIController(
      document.createElement('div'),
      deferred.load
    );
    await controller.update(input({ onStateChange: changed }));
    const old = fixture.mounts[0];
    await controller.update(input({
      source: 'second',
      onStateChange: changed,
      initialState: { $note: 'revision state' },
    }));
    expect(old?.dispose).toHaveBeenCalledOnce();
    old?.options.onStateChange({ $note: 'stale' });
    expect(changed).not.toHaveBeenCalled();
    expect(fixture.mounts[1]?.options.initialState).toEqual({
      $note: 'revision state',
    });
    controller.dispose();
  });

  it('removes the previous UI and never mounts an invalid replacement', async () => {
    const fixture = runtimeFixture();
    const deferred = deferredRuntime();
    deferred.resolve(fixture.runtime);
    const status = vi.fn();
    const controller = createOpenUIController(
      document.createElement('div'),
      deferred.load
    );
    await controller.update(input({ onStatusChange: status }));
    await controller.update(input({ source: 'invalid', onStatusChange: status }));
    expect(fixture.mounts).toHaveLength(1);
    expect(fixture.mounts[0]?.dispose).toHaveBeenCalledOnce();
    expect(status).toHaveBeenLastCalledWith({
      kind: 'invalid',
      code: 'invalid-source',
    });
    controller.dispose();
  });
});
