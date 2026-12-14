/**
 * The Netzplan pane over the real model, session and `@ui` parts, with the
 * router, the phone check and the demo switches stood in: a `?demo-map`
 * page shows the example network as a map, selection shows the details and
 * the neighbours, the list view is remembered, an opened file replaces the
 * example until Discard, and a plain page goes home.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  mobile: false,
  tools: false,
  navigations: [] as { to: string; replace?: boolean }[],
}));

vi.mock('@app/lib/split-router', () => ({
  useNavigate: () => (to: string, options?: { replace?: boolean }) => {
    state.navigations.push({ to, replace: options?.replace });
  },
}));
vi.mock('@core/mobile/isMobile', () => ({ isMobile: () => state.mobile }));
vi.mock('../mode', () => ({ DEMO_MODE: true }));
vi.mock('../tools', () => ({
  get DEMO_TOOLS() {
    return state.tools;
  },
}));

import { sampleSnapshot } from './model';
import { NetzplanRouteView } from './netzplan-view';
import { NETZPLAN_VIEW_KEY } from './view-state';

class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', ObserverStub);
  history.replaceState(null, '', '/?demo-map=1#/netzplan');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  state.mobile = false;
  state.tools = false;
  state.navigations.length = 0;
  history.replaceState(null, '', '/');
});

const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];

const one = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`missing ${selector}`);
  return element;
};

async function openFile(text: string) {
  const input = one('[data-netzplan-file]') as HTMLInputElement;
  // jsdom's File has no text(); the session reads only these three.
  const file = { size: text.length, lastModified: 1, text: async () => text };
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
  // The read is a promise chain: let it settle.
  for (let step = 0; step < 5; step++) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('the Netzplan', () => {
  it('shows the example network as a map, with its summary and source', () => {
    render(() => <NetzplanRouteView />);
    expect(document.querySelector('[data-demo-netzplan]')).not.toBeNull();
    expect(one('[data-netzplan-summary]').textContent).toBe(
      '12 systems · 12 connections · 9 Ready · 2 Check · 1 Unknown'
    );
    expect(one('[data-netzplan-source]').dataset.netzplanSource).toBe(
      'example'
    );
    expect(one('[data-netzplan-source]').textContent).toContain('Example data');
    expect(all('[data-netzplan-group]')).toHaveLength(4);
    expect(all('[data-netzplan-node]')).toHaveLength(12);
    expect(document.querySelector('[data-netzplan-list]')).toBeNull();
    expect(document.querySelector('[data-netzplan-discard]')).toBeNull();
    expect(state.navigations).toEqual([]);
  });

  it('selects a system: details beside the map, its neighbours stay clear', () => {
    render(() => <NetzplanRouteView />);
    const [first] = all('[data-netzplan-node]');
    const id = first.dataset.netzplanNode ?? '';
    fireEvent.click(first);
    expect(first.getAttribute('aria-pressed')).toBe('true');
    const details = one('[data-netzplan-details]');
    expect(details.dataset.netzplanDetails).toBe(id);

    const peers = all('[data-netzplan-peer]');
    expect(peers.length).toBeGreaterThan(0);
    const peerId = peers[0].dataset.netzplanPeer ?? '';
    const peerRow = one(`[data-netzplan-node="${peerId}"]`);
    expect(peerRow.className).not.toContain('opacity-40');
    const faded = all('[data-netzplan-node]').filter((row) =>
      row.className.includes('opacity-40')
    );
    expect(faded.length).toBe(12 - 1 - peers.length);

    // A connected system in the details selects that one.
    fireEvent.click(peers[0]);
    expect(one('[data-netzplan-details]').dataset.netzplanDetails).toBe(peerId);

    // Clicking the selected system again clears the selection.
    fireEvent.click(one(`[data-netzplan-node="${peerId}"]`));
    expect(document.querySelector('[data-netzplan-details]')).toBeNull();
  });

  it('keeps the example rows and selection when the tab comes back', () => {
    render(() => <NetzplanRouteView />);
    const before = all('[data-netzplan-node]');
    fireEvent.click(before[0]);
    // Returning to the tab touches the session, which emits a new state.
    document.dispatchEvent(new Event('visibilitychange'));
    const after = all('[data-netzplan-node]');
    expect(after).toHaveLength(before.length);
    after.forEach((row, index) => expect(row).toBe(before[index]));
    expect(after[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('switches to the list, grouped, and remembers it', () => {
    const first = render(() => <NetzplanRouteView />);
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(document.querySelector('[data-netzplan-map]')).toBeNull();
    expect(all('[data-netzplan-list-group]')).toHaveLength(4);
    expect(all('[data-netzplan-row]')).toHaveLength(12);
    expect(localStorage.getItem(NETZPLAN_VIEW_KEY)).toBe('list');

    const [row] = all('[data-netzplan-row]');
    fireEvent.click(row);
    expect(row.dataset.selected).toBeDefined();
    expect(one('[data-netzplan-details]').dataset.netzplanDetails).toBe(
      row.dataset.netzplanRow
    );

    first.unmount();
    render(() => <NetzplanRouteView />);
    expect(document.querySelector('[data-netzplan-list]')).not.toBeNull();
  });

  it('starts with the list on a phone', () => {
    state.mobile = true;
    render(() => <NetzplanRouteView />);
    expect(document.querySelector('[data-netzplan-list]')).not.toBeNull();
    expect(document.querySelector('[data-netzplan-map]')).toBeNull();
  });

  it('shows an opened snapshot until Discard', async () => {
    render(() => <NetzplanRouteView />);
    const now = Date.now();
    const text = sampleSnapshot('en', now - 60_000).replace(
      '"source": "snapshot"',
      '"source": "import"'
    );
    await openFile(text);
    expect(one('[data-netzplan-source]').dataset.netzplanSource).toBe('import');
    expect(one('[data-netzplan-source]').textContent).toContain('Import · ');
    expect(document.querySelector('[data-netzplan-error]')?.textContent).toBe(
      ''
    );

    fireEvent.click(one('[data-netzplan-discard]'));
    expect(one('[data-netzplan-source]').dataset.netzplanSource).toBe(
      'example'
    );
    expect(document.querySelector('[data-netzplan-discard]')).toBeNull();
  });

  it('drops a selection the opened file does not have', async () => {
    render(() => <NetzplanRouteView />);
    fireEvent.click(all('[data-netzplan-node]')[0]);
    const node = (id: string, row: number) => ({
      id,
      group: 'Test',
      label: id,
      col: 0,
      row,
      state: 'ok',
      value: null,
      max: null,
      unit: '',
    });
    await openFile(
      JSON.stringify({
        version: 1,
        title: 'Two systems',
        observedAt: new Date(Date.now() - 60_000).toISOString(),
        nodes: [node('a', 0), node('b', 1)],
        links: [['a', 'b']],
      })
    );
    const rows = all('[data-netzplan-node]');
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.className.includes('opacity-40'))).toEqual(
      []
    );
    expect(document.querySelector('[data-netzplan-details]')).toBeNull();
  });

  it('names why a file was refused and keeps the example', async () => {
    render(() => <NetzplanRouteView />);
    await openFile('{"version": 2}');
    expect(one('[data-netzplan-error]').textContent).toBe(
      'Not a valid snapshot. The sample shows every field.'
    );
    expect(one('[data-netzplan-source]').dataset.netzplanSource).toBe(
      'example'
    );

    await openFile('not json');
    expect(one('[data-netzplan-error]').textContent).toBe(
      'The JSON could not be read.'
    );
  });

  it('closes to the start page', () => {
    render(() => <NetzplanRouteView />);
    fireEvent.click(one('[data-netzplan-close]'));
    expect(state.navigations).toEqual([{ to: '/home', replace: false }]);
  });

  it('opens with the demo tools too', () => {
    state.tools = true;
    history.replaceState(null, '', '/#/netzplan');
    render(() => <NetzplanRouteView />);
    expect(document.querySelector('[data-demo-netzplan]')).not.toBeNull();
  });

  it('draws nothing on a plain page and goes home', () => {
    history.replaceState(null, '', '/#/netzplan');
    render(() => <NetzplanRouteView />);
    expect(document.querySelector('[data-demo-netzplan]')).toBeNull();
    expect(state.navigations).toEqual([{ to: '/home', replace: true }]);
  });
});
