import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@solidjs/testing-library';
import { ok } from 'neverthrow';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { originalMacroKit } from '../../engine/original';
import type { FontRef } from '../../engine/types';
import type { FontLoader } from '../../fonts/loader';
import type { FontRole } from '../context';
import { FontBrowser, type FontBrowserItem } from './font-browser';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** jsdom has no PointerEvent; the browser tells touch from mouse by it. */
class PointerEventStub extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? 'mouse';
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  if (typeof PointerEvent === 'undefined') {
    vi.stubGlobal('PointerEvent', PointerEventStub);
  }
  Element.prototype.scrollIntoView ??= () => undefined;
});

afterEach(cleanup);

/** A loader whose faces are ready at once, or after `ready()` resolves. */
function fakeLoader(options: { loaded?: boolean } = {}) {
  const loads: string[] = [];
  const loader: FontLoader = {
    load: async (font, purpose) => {
      loads.push(`${font.key}:${purpose}`);
      return ok({ bytes: 0, ms: 0, cached: true });
    },
    isLoaded: () => options.loaded ?? true,
  };
  return { loader, loads };
}

type Calls = {
  previews: Array<[FontRole, FontRef | undefined]>;
  commits: Array<[FontRole, FontBrowserItem]>;
};

function renderBrowser(options: { disabled?: boolean; loaded?: boolean } = {}) {
  const calls: Calls = { previews: [], commits: [] };
  const { loader, loads } = fakeLoader({ loaded: options.loaded });
  render(() => (
    <FontBrowser
      kit={originalMacroKit()}
      uploaded={[]}
      catalog={[]}
      disabled={options.disabled ?? false}
      loader={loader}
      onPreview={(role, ref) => calls.previews.push([role, ref])}
      onCommit={(role, item) => calls.commits.push([role, item])}
    />
  ));
  return { calls, loads };
}

function search(text: string): HTMLElement {
  const box = screen.getByRole('combobox', { name: 'Search fonts' });
  fireEvent.input(box, { target: { value: text } });
  return box;
}

function row(key: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[data-font-key="${key}"]`);
  if (!found) throw new Error(`no row ${key}`);
  return found;
}

describe('FontBrowser', () => {
  it('previews the pointed-at family, restores on leaving and commits on click', async () => {
    const { calls } = renderBrowser();
    search('Lora');
    const lora = row('bundled:lora');
    expect(within(lora).getByText('Lora')).toBeTruthy();

    fireEvent.pointerEnter(lora, { pointerType: 'mouse' });
    await waitFor(() => expect(calls.previews).toHaveLength(1));
    expect(calls.previews[0]?.[0]).toBe('heading');
    expect(calls.previews[0]?.[1]?.family).toBe('Lora');
    expect(lora.getAttribute('aria-selected')).toBe('true');

    fireEvent.pointerLeave(screen.getByRole('listbox'), {
      pointerType: 'mouse',
    });
    expect(calls.previews[1]).toEqual(['heading', undefined]);

    fireEvent.pointerEnter(lora, { pointerType: 'mouse' });
    fireEvent.click(lora);
    expect(calls.commits).toHaveLength(1);
    expect(calls.commits[0]?.[0]).toBe('heading');
    expect(calls.commits[0]?.[1].key).toBe('bundled:lora');
  });

  it('moves with the arrow keys, commits with Enter and restores with Escape', async () => {
    const { calls } = renderBrowser();
    const box = search('Merri');
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    await waitFor(() => expect(calls.previews).toHaveLength(1));
    const first = calls.previews[0]?.[1]?.family;
    expect(first?.startsWith('Merri')).toBe(true);
    expect(box.getAttribute('aria-activedescendant')).toContain('bundled:');

    fireEvent.keyDown(box, { key: 'Escape' });
    expect(calls.previews.at(-1)).toEqual(['heading', undefined]);

    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(calls.commits).toHaveLength(1);
    expect(calls.commits[0]?.[1].family).toBe(first);
  });

  it('keeps the keyboard row when its own scrolling moves the list', async () => {
    const { calls } = renderBrowser();
    const box = search('Sans');
    const list = screen.getByRole('listbox');
    const rows = list.querySelectorAll<HTMLElement>('[data-font-key]');
    const middle = rows[rows.length - 1];
    if (!middle) throw new Error('no rows');
    const original = document.elementFromPoint;
    document.elementFromPoint = () => middle;
    try {
      fireEvent.keyDown(box, { key: 'ArrowDown' });
      fireEvent.scroll(list);
      await new Promise((resolve) => setTimeout(resolve, 250));
      const first = rows[0]?.dataset.fontKey ?? '';
      expect(box.getAttribute('aria-activedescendant')).toContain(first);
      expect(calls.previews.map(([, ref]) => ref?.family)).toEqual([
        calls.previews[0]?.[1]?.family,
      ]);

      fireEvent.keyDown(box, { key: 'Enter' });
      expect(calls.commits[0]?.[1].key).toBe(first);
    } finally {
      document.elementFromPoint = original;
    }
  });

  it('previews the role picked in the tabs', async () => {
    const { calls } = renderBrowser();
    fireEvent.click(screen.getByRole('radio', { name: /^Body text/ }));
    search('Lora');
    fireEvent.pointerEnter(row('bundled:lora'), { pointerType: 'mouse' });
    await waitFor(() => expect(calls.previews).toHaveLength(1));
    expect(calls.previews[0]?.[0]).toBe('body');
  });

  it('keeps every row mounted when the role changes', () => {
    renderBrowser();
    const inter = row('bundled:inter');
    const system = row('system');
    fireEvent.click(screen.getByRole('radio', { name: /^Body text/ }));
    expect(row('bundled:inter')).toBe(inter);
    expect(row('system')).toBe(system);
  });

  it('on touch previews on the first tap and commits on the second', async () => {
    const { calls } = renderBrowser();
    search('Lora');
    const list = screen.getByRole('listbox');
    const lora = row('bundled:lora');

    fireEvent.pointerDown(list, { pointerType: 'touch' });
    fireEvent.click(lora);
    await waitFor(() => expect(calls.previews).toHaveLength(1));
    expect(calls.commits).toHaveLength(0);
    expect(
      within(lora).getByRole('button', { name: 'Use Lora for Headings' })
    ).toBeTruthy();

    fireEvent.pointerDown(list, { pointerType: 'touch' });
    fireEvent.click(lora);
    expect(calls.commits).toHaveLength(1);
  });

  it('on touch restores the kit font after a tap outside the list', async () => {
    const { calls } = renderBrowser();
    search('Lora');
    fireEvent.pointerDown(screen.getByRole('listbox'), {
      pointerType: 'touch',
    });
    fireEvent.click(row('bundled:lora'));
    await waitFor(() => expect(calls.previews).toHaveLength(1));

    fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    expect(calls.previews.at(-1)).toEqual(['heading', undefined]);
    expect(calls.commits).toHaveLength(0);
  });

  it('marks the kit font and previews nothing while disabled', async () => {
    const { calls } = renderBrowser({ disabled: true });
    search('Inter');
    const inter = row('bundled:inter');
    expect(within(inter).getByText('In the kit')).toBeTruthy();
    fireEvent.pointerEnter(inter, { pointerType: 'mouse' });
    fireEvent.click(inter);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(calls.previews).toHaveLength(0);
    expect(calls.commits).toHaveLength(0);
  });

  it('shows a skeleton until the sample face has loaded', async () => {
    const { loads } = renderBrowser({ loaded: false });
    search('Lora');
    const lora = row('bundled:lora');
    expect(lora.dataset.fontState).not.toBe('loaded');
    expect(lora.querySelector('.skeleton-shimmer')).toBeTruthy();
    await waitFor(() => expect(lora.dataset.fontState).toBe('loaded'));
    expect(loads).toContain('bundled:lora:sample');
    expect(within(lora).getByText('Quick brown foxes judge 0123')).toBeTruthy();
  });
});
