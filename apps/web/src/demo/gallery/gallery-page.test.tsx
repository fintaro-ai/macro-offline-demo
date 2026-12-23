/**
 * The gallery page over the real card model and `@ui` parts, with the boot
 * shell, router and language follow stood in: a `?demo-gallery` page shows
 * every card, the manifest's shot or a placeholder, Open links to exactly the
 * card's combination, and the filters narrow the cards.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  redirects: [] as string[],
  mobile: false,
  resetDemoData: vi.fn(async () => undefined),
}));

vi.mock('@app/components/app/boot-shell', () => ({
  dismissBootShell: () => undefined,
}));
vi.mock('@solidjs/router', () => ({
  Navigate: (props: { href: string }) => {
    state.redirects.push(props.href);
    return null;
  },
}));
vi.mock('@core/mobile/isMobile', () => ({ isMobile: () => state.mobile }));
vi.mock('../ui/actions', () => ({ resetDemoData: state.resetDemoData }));
vi.mock('../mode', () => ({ DEMO_MODE: true }));
vi.mock('../tools', () => ({ DEMO_TOOLS: false }));
vi.mock('../variants/page-language', () => ({
  adoptStoredInterfaceLanguage: () => false,
  followStoredInterfaceLanguage: () => () => undefined,
}));

import { KIRA_PACK } from '../seed/world/kira';
import { setDemoWorldOmissions } from '../settings/access';
import { GALLERY_CARDS, galleryLink } from './cards';
import { GalleryRouteView } from './gallery-page';

const SHOT_CARD = 'kits-warmthunder-kira-light';

class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', ObserverStub);
  vi.stubGlobal('IntersectionObserver', ObserverStub);
  Element.prototype.scrollIntoView = vi.fn();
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
  setDemoWorldOmissions();
  state.mobile = false;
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

  it('leaves the Fintaro brand out in the Kira brand’s world', () => {
    setDemoWorldOmissions(KIRA_PACK.omits);
    history.replaceState(null, '', '/app/?demo-gallery#/demo-gallery');
    render(() => <GalleryRouteView />);
    const brand = screen.getByRole('radiogroup', { name: 'Brand' });
    expect(brand.querySelector('[value="fintaro"]')).toBeNull();
    expect(brand.querySelector('[value="kira"]')).not.toBeNull();
    expect(cards().map((card) => card.dataset.galleryBrand)).not.toContain(
      'fintaro'
    );
    expect(cards()).toHaveLength(
      GALLERY_CARDS.filter((card) => card.brand !== 'fintaro').length
    );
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

  function openGallery() {
    history.replaceState(null, '', '/app/?demo-gallery#/demo-gallery');
    render(() => <GalleryRouteView />);
  }

  function columns(section: string): string {
    const grid = document.querySelector<HTMLElement>(
      `[data-gallery-section="${section}"] [data-gallery-grid]`
    );
    if (!grid) throw new Error(`no grid in ${section}`);
    return grid.style.gridTemplateColumns;
  }

  it('labels every filter group', () => {
    openGallery();
    const filters = document.querySelector('[data-gallery-filters]')!;
    for (const label of ['Interface', 'Brand', 'Colour mode', 'Device']) {
      expect(
        [...filters.querySelectorAll('span')].some(
          (span) => span.textContent === label
        )
      ).toBe(true);
    }
  });

  it('searches the card names and counts what is left', () => {
    openGallery();
    const search = screen.getByRole('searchbox', {
      name: 'Search the gallery',
    });
    fireEvent.input(search, { target: { value: 'fintaro dark' } });
    expect(cards().length).toBeGreaterThan(0);
    expect(cards().length).toBeLessThan(GALLERY_CARDS.length);
    expect(
      cards().every(
        (card) =>
          card.dataset.galleryBrand === 'fintaro' &&
          card.dataset.galleryTheme === 'dark'
      )
    ).toBe(true);
    fireEvent.input(search, { target: { value: 'zzzz nothing' } });
    expect(cards()).toHaveLength(0);
    expect(
      screen.getByText('No combination matches these filters.')
    ).toBeTruthy();
  });

  it('changes the card size and remembers it', () => {
    openGallery();
    expect(columns('kits')).toContain('260px');
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }));
    expect(columns('kits')).toContain('400px');
    expect(
      JSON.parse(localStorage.getItem('macro-demo:gallery-view')!).size
    ).toBe('large');
    cleanup();
    openGallery();
    expect(columns('kits')).toContain('400px');
  });

  it('lists the cards as plain rows with one thumbnail and the same actions, and remembers it', async () => {
    openGallery();
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    const grid = document.querySelector<HTMLElement>(
      '[data-gallery-section="kits"] [data-gallery-grid]'
    );
    if (!grid) throw new Error('no grid in kits');
    expect(grid.getAttribute('role')).toBe('list');
    expect(grid.style.gridTemplateColumns).toBe('minmax(0, 1fr)');
    expect(cards()).toHaveLength(GALLERY_CARDS.length);
    expect(
      cards().every((card) => card.getAttribute('role') === 'listitem')
    ).toBe(true);

    const row = document.querySelector<HTMLElement>(
      `[data-gallery-card="${SHOT_CARD}"]`
    );
    if (!row) throw new Error('row missing');
    // One small thumbnail per row, the desktop shot while both devices show.
    expect(row.querySelectorAll('[data-gallery-shot]')).toHaveLength(1);
    const image = await vi.waitFor(() => {
      const found = row.querySelector('img');
      if (!found) throw new Error('no shot yet');
      return found;
    });
    expect(image.getAttribute('src')).toContain(
      `demo-gallery/${SHOT_CARD}.desktop.en.webp`
    );
    const entry = GALLERY_CARDS.find((each) => each.id === SHOT_CARD);
    const open = row.querySelector<HTMLAnchorElement>('[data-gallery-open]');
    if (!open || !entry) throw new Error('open missing');
    expect(open.href).toBe(galleryLink(location.href, entry, 'en'));
    expect(open.target).toBe('_blank');
    expect(row.querySelector('[data-gallery-copy]')).not.toBeNull();

    // A phone-only filter puts the phone shot in the row.
    const device = screen.getByRole('radiogroup', { name: 'Device' });
    fireEvent.click(device.querySelector('[value="phone"]') as HTMLElement);
    expect(
      document.querySelectorAll('[data-gallery-shot="desktop"]')
    ).toHaveLength(0);
    expect(
      document.querySelectorAll('[data-gallery-shot="phone"]').length
    ).toBe(cards().length);

    expect(
      JSON.parse(localStorage.getItem('macro-demo:gallery-view')!).size
    ).toBe('list');
    cleanup();
    openGallery();
    expect(
      document
        .querySelector('[data-gallery-section="kits"] [data-gallery-grid]')
        ?.getAttribute('role')
    ).toBe('list');
    fireEvent.click(document.querySelector('[data-view-reset]')!);
    expect(columns('kits')).toContain('260px');
    expect(cards()[0]?.getAttribute('role')).toBeNull();
  });

  it('keeps the list one row per card on a phone', () => {
    state.mobile = true;
    openGallery();
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(columns('kits')).toBe('minmax(0, 1fr)');
    expect(cards()[0]?.getAttribute('role')).toBe('listitem');
  });

  it('shows section chips with counts, jumps to a section and folds it', () => {
    openGallery();
    const kits = cards().filter((card) => card.dataset.galleryUi).length;
    expect(kits).toBe(GALLERY_CARDS.length);
    const chip = screen.getByRole('radio', { name: /^Onboarding and focus/ });
    fireEvent.click(chip);
    expect(
      (Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>).mock
        .instances
    ).toContain(document.querySelector('[data-gallery-section="start"]'));
    const toggle = document.querySelector<HTMLElement>(
      '[data-gallery-section="start"] [data-view-section-toggle]'
    )!;
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(
      document.querySelector(
        '[data-gallery-section="start"] [data-gallery-card]'
      )
    ).toBeNull();
  });

  it('keeps the search and the chips in the sticky bar on a wide page', () => {
    openGallery();
    const bar = document.querySelector('[data-view-bar]')!;
    expect(bar.querySelector('input[type="search"]')).not.toBeNull();
    expect(bar.querySelector('[data-view-chips]')).not.toBeNull();
    // The size and reset controls scroll away with the page.
    expect(bar.querySelector('[data-view-controls]')).toBeNull();
    expect(document.querySelector('[data-view-controls]')).not.toBeNull();
  });

  it('jumps again when the chip of the section in view is pressed', () => {
    openGallery();
    const scroll = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>;
    const chip = screen.getByRole('radio', { name: /^Onboarding and focus/ });
    const label = chip.closest('[role="group"]')!.querySelector('label')!;
    fireEvent.click(label);
    fireEvent.click(label);
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('resets the filters, search, size and folds in one click', () => {
    openGallery();
    const brand = screen.getByRole('radiogroup', { name: 'Brand' });
    fireEvent.click(brand.querySelector('[value="kira"]') as HTMLElement);
    fireEvent.input(
      screen.getByRole('searchbox', { name: 'Search the gallery' }),
      {
        target: { value: 'dark' },
      }
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }));
    fireEvent.click(
      document.querySelector(
        '[data-gallery-section="logo"] [data-view-section-toggle]'
      )!
    );
    expect(cards().length).toBeLessThan(GALLERY_CARDS.length);
    fireEvent.click(document.querySelector('[data-view-reset]')!);
    expect(cards()).toHaveLength(GALLERY_CARDS.length);
    expect(columns('kits')).toContain('260px');
    expect(
      (
        screen.getByRole('searchbox', {
          name: 'Search the gallery',
        }) as HTMLInputElement
      ).value
    ).toBe('');
  });

  it('resets the demo data only after a confirmation', async () => {
    openGallery();
    fireEvent.click(document.querySelector('[data-view-reset-demo]')!);
    expect(state.resetDemoData).not.toHaveBeenCalled();
    const confirm = await screen.findByRole('button', { name: 'Reset' });
    fireEvent.click(confirm);
    await vi.waitFor(() =>
      expect(state.resetDemoData).toHaveBeenCalledTimes(1)
    );
  });

  it('folds the filters behind a button on a phone and counts the ones set', () => {
    state.mobile = true;
    openGallery();
    expect(document.querySelector('[data-gallery-filters]')).toBeNull();
    // The bar keeps only the chips; the search and the controls scroll.
    expect(
      document.querySelector('[data-view-bar] [data-view-controls]')
    ).toBeNull();
    expect(
      document.querySelector('[data-view-bar] input[type="search"]')
    ).toBeNull();
    const toggle = document.querySelector<HTMLElement>(
      '[data-view-filters-toggle]'
    )!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const brand = screen.getByRole('radiogroup', { name: 'Brand' });
    fireEvent.click(brand.querySelector('[value="kira"]') as HTMLElement);
    expect(toggle.textContent).toContain('1');
    // Two columns of small cards on a phone.
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }));
    expect(columns('kits')).toBe('repeat(2, minmax(0, 1fr))');
  });
});
