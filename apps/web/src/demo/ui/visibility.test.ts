import { describe, expect, it } from 'vitest';
import {
  type DemoShellSurface,
  onDemoShellRequest,
  requestDemoShell,
  SHELL_REQUEST_HOLD_MS,
} from './visibility';

describe('requests made before the shell mounts', () => {
  it('answers a request made before the shell mounted, once', () => {
    requestDemoShell('panel', 1000);
    const first: DemoShellSurface[] = [];
    const stop = onDemoShellRequest((surface) => first.push(surface), {
      holdsRequests: true,
      now: 1500,
    });
    expect(first).toEqual(['panel']);
    stop();
    const second: DemoShellSurface[] = [];
    onDemoShellRequest((surface) => second.push(surface), {
      holdsRequests: true,
      now: 1600,
    })();
    expect(second).toEqual([]);
  });

  it('drops a request that waited longer than the hold', () => {
    requestDemoShell('panel', 1000);
    const seen: DemoShellSurface[] = [];
    onDemoShellRequest((surface) => seen.push(surface), {
      holdsRequests: true,
      now: 1000 + SHELL_REQUEST_HOLD_MS + 1,
    })();
    expect(seen).toEqual([]);
  });

  it('keeps only the latest held request', () => {
    requestDemoShell('guide', 1000);
    requestDemoShell('panel', 1100);
    const seen: DemoShellSurface[] = [];
    onDemoShellRequest((surface) => seen.push(surface), {
      holdsRequests: true,
      now: 1200,
    })();
    expect(seen).toEqual(['panel']);
  });

  it('holds nothing while the shell listens, and a plain listener never takes it', () => {
    const plain: DemoShellSurface[] = [];
    const stopPlain = onDemoShellRequest((surface) => plain.push(surface));
    requestDemoShell('agent', 1000);
    expect(plain).toEqual(['agent']);
    const shell: DemoShellSurface[] = [];
    const stopShell = onDemoShellRequest((surface) => shell.push(surface), {
      holdsRequests: true,
      now: 1100,
    });
    expect(shell).toEqual(['agent']);
    stopShell();
    stopPlain();

    const live: DemoShellSurface[] = [];
    const stopLive = onDemoShellRequest((surface) => live.push(surface), {
      holdsRequests: true,
      now: 2000,
    });
    requestDemoShell('panel', 2100);
    stopLive();
    const later: DemoShellSurface[] = [];
    onDemoShellRequest((surface) => later.push(surface), {
      holdsRequests: true,
      now: 2200,
    })();
    expect(live).toEqual(['panel']);
    expect(later).toEqual([]);
  });

  it('delivers the toggle surface a kit frame asks for', () => {
    const seen: DemoShellSurface[] = [];
    const stop = onDemoShellRequest((surface) => seen.push(surface), {
      holdsRequests: true,
      now: 5000,
    });
    requestDemoShell('panel-toggle', 5100);
    stop();
    expect(seen).toEqual(['panel-toggle']);
  });
});
