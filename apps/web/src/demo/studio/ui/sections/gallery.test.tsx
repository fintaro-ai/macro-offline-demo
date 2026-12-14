import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { DEFAULT_THEMES } from '@theme/constants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STUDIO_GALLERY_VIEW_KEY } from '../../../gallery/view-state';
import { ORIGINAL_KIT_ID } from '../../engine/original';
import { GallerySection } from './gallery';

// The gallery's switch and layout only: the studio state is one kit, the
// original, with no presets and no brands of the viewer's own.
vi.mock('../context', async () => {
  const { originalMacroKit } = await import('../../engine/original');
  const kit = originalMacroKit();
  return {
    useStudioUi: () => ({
      studio: {
        state: { status: 'ready' },
        kits: () => [kit],
        kit: () => undefined,
        activeKit: () => kit,
        isPreset: () => false,
        isEdited: () => false,
      },
    }),
  };
});

function kitEntry(): HTMLElement {
  const entry = document.querySelector<HTMLElement>(`[data-kit-id]`);
  if (!entry) throw new Error('no kit in the gallery');
  return entry;
}

/** The app themes: cards, or rows of the list. */
function themeRows(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-theme-id]')];
}

function stored(): unknown {
  const raw = localStorage.getItem(STUDIO_GALLERY_VIEW_KEY);
  return raw ? JSON.parse(raw).size : undefined;
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('the Branding Studio gallery', () => {
  it('shows cards first, and switches kits and app themes to rows', () => {
    render(() => <GallerySection />);
    expect(kitEntry().tagName).toBe('ARTICLE');
    expect(themeRows()).toHaveLength(DEFAULT_THEMES.length);
    expect(themeRows().every((card) => card.tagName === 'ARTICLE')).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(kitEntry().getAttribute('role')).toBe('listitem');
    expect(kitEntry().getAttribute('aria-current')).toBe('true');
    expect(kitEntry().parentElement?.closest('[role="list"]')).not.toBeNull();
    expect(themeRows()).toHaveLength(DEFAULT_THEMES.length);
    expect(
      themeRows().every((row) => row.getAttribute('role') === 'listitem')
    ).toBe(true);
    expect(stored()).toBe('list');
  });

  it('remembers the list, and goes back to cards', () => {
    render(() => <GallerySection />);
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    cleanup();

    render(() => <GallerySection />);
    expect(
      (screen.getByRole('radio', { name: 'List' }) as HTMLInputElement).checked
    ).toBe(true);
    expect(kitEntry().getAttribute('role')).toBe('listitem');

    fireEvent.click(screen.getByRole('radio', { name: 'Cards' }));
    expect(kitEntry().tagName).toBe('ARTICLE');
    expect(themeRows().some((row) => row.hasAttribute('role'))).toBe(false);
    expect(stored()).toBe('medium');
  });

  it('opens on cards for a stored card size', () => {
    localStorage.setItem(
      STUDIO_GALLERY_VIEW_KEY,
      JSON.stringify({ v: 1, size: 'large', collapsed: [] })
    );
    render(() => <GallerySection />);
    expect(kitEntry().dataset.kitId).toBe(ORIGINAL_KIT_ID);
    expect(kitEntry().tagName).toBe('ARTICLE');
  });
});
