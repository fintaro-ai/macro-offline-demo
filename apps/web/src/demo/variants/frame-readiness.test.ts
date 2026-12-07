/**
 * A variant frame's readiness: painted once the boot shell has gone and a
 * view shows text; `VARIANT_PAINTED` goes before `FRAME_READY`, which waits
 * for the demo backend to go quiet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAME_READY } from '../booking/frame-ready';
import { VARIANT_PAINTED } from './frame-messages';
import {
  announceWhenPainted,
  viewPainted,
  whenViewPainted,
} from './frame-readiness';

const idle = vi.hoisted(() => ({
  release: (): void => undefined,
}));
vi.mock('../runtime/activity', () => ({
  whenDemoIdle: () =>
    new Promise<boolean>((resolve) => {
      idle.release = () => resolve(true);
    }),
}));

function setBody(html: string) {
  document.body.innerHTML = html;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('viewPainted', () => {
  it('waits while the boot shell stays', () => {
    setBody('<div id="boot-shell"></div><div data-view-shell>Inbox</div>');
    expect(viewPainted(document)).toBe(false);
  });

  it('counts a leaving boot shell as gone', () => {
    setBody(
      '<div id="boot-shell" data-leaving></div><div data-view-shell>Inbox</div>'
    );
    expect(viewPainted(document)).toBe(true);
  });

  it('needs text in a view shell or split layer', () => {
    setBody('<div data-view-shell>  </div><div data-split-layer></div>');
    expect(viewPainted(document)).toBe(false);
    setBody('<div data-split-layer><p>Tasks</p></div>');
    expect(viewPainted(document)).toBe(true);
  });

  it('ignores text outside the views', () => {
    setBody('<p>Loading</p><div data-view-shell></div>');
    expect(viewPainted(document)).toBe(false);
  });
});

describe('whenViewPainted', () => {
  it('resolves once a view gets text', async () => {
    setBody('<div data-view-shell></div>');
    const painted = whenViewPainted(document, 5000);
    document.querySelector('[data-view-shell]')!.textContent = 'Mail';
    await expect(painted).resolves.toBe(true);
  });

  it('gives up after its limit', async () => {
    vi.useFakeTimers();
    setBody('<div data-view-shell></div>');
    const painted = whenViewPainted(document, 1000);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(painted).resolves.toBe(false);
  });
});

describe('announceWhenPainted', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => {
      setTimeout(run, 0);
      return 0;
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('says painted first and ready only once the backend is quiet', async () => {
    const posted: unknown[] = [];
    vi.spyOn(window.parent, 'postMessage').mockImplementation(
      (message: unknown) => {
        posted.push((message as { type: string }).type);
      }
    );
    setBody('<div data-view-shell>Mail</div>');

    const done = announceWhenPainted();
    await vi.waitFor(() => expect(posted).toEqual([VARIANT_PAINTED]));
    // Still waiting for the backend: no ready yet.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(posted).toEqual([VARIANT_PAINTED]);

    idle.release();
    await done;
    expect(posted).toEqual([VARIANT_PAINTED, FRAME_READY]);
  });
});
