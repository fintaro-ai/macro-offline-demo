import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isShown, routeFor, showSurface, showsOneSurface } from './surfaces';

const SESSION = 'sess-1';
const DATABASE = 'db-1';
const desktop = {
  touch: false,
  floating: false,
  sessionId: SESSION,
  databaseId: DATABASE,
};
const phone = { ...desktop, touch: true };
const windows = { ...desktop, floating: true };

describe('routeFor', () => {
  it('shows the session alone on every layout', () => {
    expect(routeFor('session', desktop)).toBe('/agents/sess-1');
    expect(routeFor('session', phone)).toBe('/agents/sess-1');
    expect(routeFor('session', windows)).toBe('/agents/sess-1');
  });

  it('puts Mail Drafts in the right pane on desktop', () => {
    expect(routeFor('mail', desktop)).toBe(
      '/agents/sess-1/~/mail?s1.mail.tab=drafts'
    );
  });

  it('shows Mail Drafts alone on a phone and in floating windows', () => {
    expect(routeFor('mail', phone)).toBe('/mail?s0.mail.tab=drafts');
    expect(routeFor('mail', windows)).toBe('/mail?s0.mail.tab=drafts');
  });

  it('puts the database in the right pane on desktop and alone elsewhere', () => {
    expect(routeFor('database', desktop)).toBe(
      '/agents/sess-1/~/drive/shared/database/db-1'
    );
    expect(routeFor('database', phone)).toBe('/database/db-1');
    expect(routeFor('database', windows)).toBe('/database/db-1');
  });

  it('encodes ids that are not path safe', () => {
    expect(routeFor('session', { ...desktop, sessionId: 'a/b' })).toBe(
      '/agents/a%2Fb'
    );
  });
});

describe('showsOneSurface', () => {
  it('is true for touch and for floating windows only', () => {
    expect(showsOneSurface(desktop)).toBe(false);
    expect(showsOneSurface(phone)).toBe(true);
    expect(showsOneSurface(windows)).toBe(true);
  });
});

describe('showSurface', () => {
  beforeEach(() => {
    location.hash = '';
  });
  afterEach(() => {
    document.body.innerHTML = '';
    location.hash = '';
  });

  it('writes the route and resolves once Mail is routed', async () => {
    const controller = new AbortController();
    await showSurface('mail', desktop, { signal: controller.signal });
    expect(location.hash).toBe('#/agents/sess-1/~/mail?s1.mail.tab=drafts');
  });

  it('waits for the database grid to mount', async () => {
    const controller = new AbortController();
    let settled = false;
    const shown = showSurface('database', phone, {
      signal: controller.signal,
    }).then(() => {
      settled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(settled).toBe(false);

    const grid = document.createElement('div');
    grid.setAttribute('role', 'grid');
    document.body.append(grid);
    await shown;
    expect(settled).toBe(true);
  });

  it('rejects when the run stops', async () => {
    const controller = new AbortController();
    const shown = showSurface('session', desktop, {
      signal: controller.signal,
    });
    controller.abort();
    await expect(shown).rejects.toThrow('aborted');
  });

  it('rejects when the surface does not mount in time', async () => {
    const controller = new AbortController();
    await expect(
      showSurface('database', phone, {
        signal: controller.signal,
        timeoutMs: 150,
      })
    ).rejects.toThrow('timed out');
  });

  it('accepts the stacked agent route a phone lands on for the session', async () => {
    const controller = new AbortController();
    location.hash = '#/agent/sess-1';
    await showSurface('session', phone, { signal: controller.signal });
    expect(location.hash).toBe('#/agent/sess-1');
  });

  it('keeps the split session route strict on desktop', async () => {
    const controller = new AbortController();
    location.hash = '#/agent/sess-1';
    await expect(
      showSurface('session', desktop, {
        signal: controller.signal,
        timeoutMs: 150,
      })
    ).rejects.toThrow('timed out');
  });

  it('does not write a route that is already shown', async () => {
    const controller = new AbortController();
    // The router may have normalised the hash (extra search keys); it must stay.
    location.hash = '#/agents/sess-1/~/mail?s1.mail.tab=drafts&x=1';
    await showSurface('mail', desktop, { signal: controller.signal });
    expect(location.hash).toBe('#/agents/sess-1/~/mail?s1.mail.tab=drafts&x=1');
  });
});

describe('isShown', () => {
  it('is exact on the panes, so the session alone replaces a split', () => {
    location.hash = '#/agents/sess-1/~/mail?s1.mail.tab=drafts';
    expect(isShown('/agents/sess-1')).toBe(false);
    expect(isShown('/agents/sess-1/~/mail?s1.mail.tab=drafts')).toBe(true);
  });
});
