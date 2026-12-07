import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { originalMacroKit } from '../../engine/original';
import type { BrandKit, ThemeMode } from '../../engine/types';
import { loadPreset } from '../../presets';
import { scopePortals } from '../portal-scope';
import { scopedKitStyle } from '../scoped-kit';
import { LIVE_PAGES, LiveComponentBoards, liveDemos } from './live-components';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

afterEach(cleanup);

async function brandKit(): Promise<BrandKit> {
  const kit = await loadPreset('alpenblick');
  if (!kit) throw new Error('the alpenblick preset is missing');
  return kit;
}

/** A variable whose value differs between the two kits in `mode`. */
function differingVar(a: BrandKit, b: BrandKit, mode: ThemeMode): string {
  const left = scopedKitStyle(a, mode);
  const right = scopedKitStyle(b, mode);
  const name = Object.keys(left).find(
    (key) => key.startsWith('--') && left[key] !== right[key]
  );
  if (!name) throw new Error('the kits do not differ');
  return name;
}

function board(page: string, mode: ThemeMode): HTMLElement {
  const section = document.querySelector<HTMLElement>(
    `[data-live-page="${page}"]`
  );
  const found = section?.querySelector<HTMLElement>(
    `[data-live-mode="${mode}"]`
  );
  if (!found) throw new Error(`no ${mode} board for ${page}`);
  return found;
}

describe('live components', () => {
  it('shows every example it lists from the component gallery', () => {
    for (const page of LIVE_PAGES) {
      expect(
        liveDemos(page).map((demo) => demo.id),
        `${page.doc.name} gallery examples`
      ).toEqual([...page.demoIds]);
    }
  });

  it('mounts the gallery examples in a light and a dark board per group', async () => {
    const kit = await brandKit();
    render(() => <LiveComponentBoards kit={kit} />);

    expect(document.querySelectorAll('[data-live-page]')).toHaveLength(
      LIVE_PAGES.length
    );
    for (const page of LIVE_PAGES) {
      expect(board(page.id, 'light').dataset.themeLight).toBe('true');
      expect(board(page.id, 'dark').dataset.themeLight).toBe('false');
    }
    // The Button page's own variants example, in both appearances. (Text
    // match, not role queries: computing names over the whole board is slow.)
    for (const mode of ['light', 'dark'] as const) {
      const created = [
        ...board('buttons', mode).querySelectorAll('button'),
      ].filter((button) => button.textContent?.trim() === 'Create item');
      expect(created.length).toBeGreaterThan(5);
    }
    expect(
      document.body.textContent?.includes('This example could not be shown.')
    ).toBe(false);
  }, 30_000);

  it('follows the kit as it changes', async () => {
    const original = originalMacroKit();
    const brand = await brandKit();
    const [kit, setKit] = createSignal<BrandKit>(original);
    render(() => <LiveComponentBoards kit={kit()} />);

    for (const mode of ['light', 'dark'] as const) {
      const name = differingVar(original, brand, mode);
      const element = board('buttons', mode);
      expect(element.style.getPropertyValue(name)).toBe(
        scopedKitStyle(original, mode)[name]
      );
      setKit(brand);
      expect(element.style.getPropertyValue(name)).toBe(
        scopedKitStyle(brand, mode)[name]
      );
      setKit(original);
    }
  }, 30_000);

  it('gives overlays opened from a board that board’s appearance and kit', async () => {
    const brand = await brandKit();
    const [kit, setKit] = createSignal<BrandKit>(brand);
    let overlay: HTMLDivElement | undefined;
    const open = () => {
      overlay = document.createElement('div');
      document.body.append(overlay);
    };
    function Board() {
      let root: HTMLDivElement | undefined;
      const style = () => scopedKitStyle(kit(), 'dark');
      scopePortals({ root: () => root, mode: () => 'dark', style });
      return (
        <div ref={root}>
          <button type="button" onClick={open}>
            Open
          </button>
        </div>
      );
    }
    render(() => (
      <>
        <Board />
        <button type="button" onClick={open}>
          Elsewhere
        </button>
      </>
    ));
    const name = differingVar(brand, originalMacroKit(), 'dark');

    const inside = screen.getByRole('button', { name: 'Open' });
    fireEvent.pointerDown(inside);
    fireEvent.click(inside);
    await Promise.resolve();
    const adopted = overlay;
    expect(adopted?.dataset.themeLight).toBe('false');
    expect(adopted?.style.getPropertyValue(name)).toBe(
      scopedKitStyle(brand, 'dark')[name]
    );

    setKit(originalMacroKit());
    expect(adopted?.style.getPropertyValue(name)).toBe(
      scopedKitStyle(originalMacroKit(), 'dark')[name]
    );

    const outside = screen.getByRole('button', { name: 'Elsewhere' });
    fireEvent.pointerDown(outside);
    fireEvent.click(outside);
    await Promise.resolve();
    expect(overlay).not.toBe(adopted);
    expect(overlay?.hasAttribute('data-theme-light')).toBe(false);
    adopted?.remove();
    overlay?.remove();
  });
});
