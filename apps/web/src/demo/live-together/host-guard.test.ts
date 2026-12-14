import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@core/util/reloadForNewerBuild', () => ({
  recoverFromFailedLoad: vi.fn(),
}));

import { installFailedLoadSeat } from './failed-load';
import { installHostGuard } from './host-guard';

// As in a demo page: the seat first, then the app's listener.
installFailedLoadSeat();

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** The app's own listener, added like `index.tsx` adds it. */
function appListener() {
  const recover = vi.fn();
  window.addEventListener('vite:preloadError', recover);
  cleanups.push(() => window.removeEventListener('vite:preloadError', recover));
  return recover;
}

function failChunk() {
  window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
}

const settle = () => new Promise((done) => setTimeout(done, 0));

describe('host guard', () => {
  it('keeps the tab and says so once per burst while the host is gone', async () => {
    const app = appListener();
    const recover = vi.fn();
    const unreachable = vi.fn();
    cleanups.push(
      installHostGuard({
        reachable: async () => false,
        recover,
        unreachable,
      })
    );
    // A burst of failed chunks, then another one later.
    failChunk();
    failChunk();
    await settle();
    failChunk();
    await settle();
    expect(app).not.toHaveBeenCalled();
    expect(recover).not.toHaveBeenCalled();
    expect(unreachable).toHaveBeenCalledTimes(1);
  });

  it("runs the app's recovery while the origin still answers", async () => {
    const app = appListener();
    const recover = vi.fn();
    const unreachable = vi.fn();
    cleanups.push(
      installHostGuard({ reachable: async () => true, recover, unreachable })
    );
    failChunk();
    await settle();
    expect(app).not.toHaveBeenCalled();
    expect(recover).toHaveBeenCalledTimes(1);
    expect(unreachable).not.toHaveBeenCalled();
  });

  it('checks again after a probe that threw', async () => {
    appListener();
    const recover = vi.fn();
    const reachable = vi
      .fn<() => Promise<boolean>>()
      .mockRejectedValueOnce(new Error('probe failed'))
      .mockResolvedValueOnce(true);
    cleanups.push(
      installHostGuard({ reachable, recover, unreachable: vi.fn() })
    );
    failChunk();
    await settle();
    failChunk();
    await settle();
    expect(reachable).toHaveBeenCalledTimes(2);
    expect(recover).toHaveBeenCalledTimes(1);
  });

  it('leaves every other page to the app', () => {
    const app = appListener();
    failChunk();
    expect(app).toHaveBeenCalledTimes(1);
  });
});
