/**
 * The gallery page over the real card model and `@ui` parts, with the boot
 * shell, router and language follow stood in: a `?demo-gallery` page shows
 * every card, the manifest's shot or a placeholder, Open links to exactly the
 * card's combination, and the filters narrow the cards.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ redirects: [] as string[] }));

vi.mock('@app/components/app/boot-shell', () => ({
  dismissBootShell: () => undefined,
}));
vi.mock('@solidjs/router', () => ({
  Navigate: (props: { href: string }) => {
    state.redirects.push(props.href);
    return null;
  },
}));
vi.mock('../mode', () => ({ DEMO_MODE: true }));
vi.mock('../tools', () => ({ DEMO_TOOLS: false }));
vi.mock('../variants/page-language', () => ({
  adoptStoredInterfaceLanguage: () => false,
  followStoredInterfaceLanguage: () => () => undefined,
}));

import { GALLERY_CARDS, galleryLink } from './cards';
import { GalleryRouteView } from './gallery-page';

const SHOT_CARD = 'kits-warmthunder-kira-light';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        version: 1,
        shots: [
          {
            card: SHOT_CARD,
            device: 'desktop',
            locale: 'en',
            file: `${SHOT_CARD}.desktop.en.webp`,
            width: 720,
            height: 450,
          },
        ],
      })
    )
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  state.redirects.length = 0;
  history.replaceState(null, '', '/');
});

function cards(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-gallery-card]')];
}

describe('GalleryRouteView', () => {
  it('goes home without the link or the tools', () => {
    history.replaceState(null, '', '/app/#/demo-gallery');
    render(() => <GalleryRouteView />);
    expect(state.redirects).toEqual(['/home']);
    expect(cards()).toHaveLength(0);
  });

  it('shows every card with its shot or a placeholder, and opens exactly its combination', async () => {
    history.replaceState(null, '', '/app/?demo-gallery#/demo-gallery');
    render(() => <GalleryRouteView />);
    expect(cards()).toHaveLength(GALLERY_CARDS.length);

    const card = document.querySelector<HTMLElement>(
      `[data-gallery-card="${SHOT_CARD}"]`
    );
    if (!card) throw new Error('card missing');
    const image = await vi.waitFor(() => {
      const found = card.querySelector('img');
      if (!found) throw new Error('no shot yet');
      return found;
    });
    expect(image.getAttribute('src')).toContain(
      `demo-gallery/${SHOT_CARD}.desktop.en.webp`
    );
    expect(card.querySelector('[data-gallery-placeholder="phone"]')).not.toBe(
      null
    );

    const open = card.querySelector<HTMLAnchorElement>('[data-gallery-open]');
    const entry = GALLERY_CARDS.find((entry) => entry.id === SHOT_CARD);
    if (!open || !entry) throw new Error('open missing');
    expect(open.href).toBe(galleryLink(location.href, entry, 'en'));
    expect(open.target).toBe('_blank');
    expect(open.href).not.toContain('demo-gallery');
  });

  it('narrows the cards with the filters', () => {
    history.replaceState(null, '', '/app/?demo-gallery#/demo-gallery');
    render(() => <GalleryRouteView />);
    const brand = screen.getByRole('radiogroup', { name: 'Brand' });
    fireEvent.click(brand.querySelector('[value="fintaro"]') as HTMLElement);
    const theme = screen.getByRole('radiogroup', { name: 'Colour mode' });
    fireEvent.click(theme.querySelector('[value="dark"]') as HTMLElement);
    expect(cards().length).toBeGreaterThan(0);
    expect(
      cards().every(
        (card) =>
          card.dataset.galleryBrand === 'fintaro' &&
          card.dataset.galleryTheme === 'dark'
      )
    ).toBe(true);

    const device = screen.getByRole('radiogroup', { name: 'Device' });
    fireEvent.click(device.querySelector('[value="phone"]') as HTMLElement);
    expect(
      document.querySelectorAll('[data-gallery-shot="desktop"]')
    ).toHaveLength(0);
    expect(
      document.querySelectorAll('[data-gallery-shot="phone"]').length
    ).toBe(cards().length);
  });

  it('keeps the cards that stay through a filter change mounted', () => {
    history.replaceState(null, '', '/app/?demo-gallery#/demo-gallery');
    render(() => <GalleryRouteView />);
    const selector = `[data-gallery-card="${SHOT_CARD}"]`;
    const before = document.querySelector(selector);
    if (!before) throw new Error('card missing');
    const brand = screen.getByRole('radiogroup', { name: 'Brand' });
    fireEvent.click(brand.querySelector('[value="kira"]') as HTMLElement);
    expect(cards().length).toBeLessThan(GALLERY_CARDS.length);
    expect(document.querySelector(selector)).toBe(before);
  });
});
