import { beforeEach, describe, expect, it } from 'vitest';
import { GALLERY_CARDS, type GalleryCard } from '../gallery/cards';
import {
  clampDockHeight,
  clampDockWidth,
  DOCK_APP_MIN_WIDTH,
  DOCK_DEFAULT_WIDTH,
  DOCK_MAX_WIDTH,
  DOCK_MIN_WIDTH,
  DOCK_RESTORE_KEY,
  DOCK_RESTORE_MS,
  DOCK_STORAGE_KEY,
  dockDragSize,
  dockKeyResize,
  dockMaxWidth,
  dockPlacement,
  type LookState,
  lookApplyMode,
  lookIsActive,
  readDockRestore,
  readDockSize,
  writeDockRestore,
  writeDockSize,
} from './dock';

function card(id: string): GalleryCard {
  const found = GALLERY_CARDS.find((each) => each.id === id);
  if (!found) throw new Error(`no gallery card ${id}`);
  return found;
}

const STATE: LookState = {
  shell: false,
  ui: 'macro',
  brand: 'macro',
  theme: 'light',
  logo: 'workspace',
  focus: 'classic',
  world: 'alpenblick',
};
const worldOf = (brand: string) => (brand === 'kira' ? 'kira' : 'alpenblick');

describe('dock placement and size', () => {
  it('puts the column on wide mouse windows and the sheet elsewhere', () => {
    expect(dockPlacement({ touch: false, viewportWidth: 1440 })).toBe('side');
    expect(dockPlacement({ touch: false, viewportWidth: 1099 })).toBe('bottom');
    expect(dockPlacement({ touch: true, viewportWidth: 1600 })).toBe('bottom');
  });

  it('keeps the app its room: the column never grows past what is left', () => {
    expect(dockMaxWidth(1440)).toBe(DOCK_MAX_WIDTH);
    expect(dockMaxWidth(1200)).toBe(1200 - DOCK_APP_MIN_WIDTH);
    // A small window still gets the minimum rather than a negative width.
    expect(dockMaxWidth(900)).toBe(DOCK_MIN_WIDTH);
  });

  it('clamps the width to the minimum and the maximum', () => {
    expect(clampDockWidth(100, 1440)).toBe(DOCK_MIN_WIDTH);
    expect(clampDockWidth(5000, 1440)).toBe(DOCK_MAX_WIDTH);
    expect(clampDockWidth(500.4, 1440)).toBe(500);
    expect(clampDockWidth(Number.NaN, 1440)).toBe(DOCK_DEFAULT_WIDTH);
  });

  it('clamps the sheet height to a share of the window', () => {
    expect(clampDockHeight(10, 800)).toBe(240);
    expect(clampDockHeight(790, 800)).toBe(600);
    expect(clampDockHeight(Number.NaN, 800)).toBe(400);
  });

  it('measures a drag from the window edge', () => {
    const viewport = { width: 1400, height: 900 };
    expect(dockDragSize({ placement: 'side', pointer: 1000, viewport })).toBe(
      400
    );
    expect(dockDragSize({ placement: 'bottom', pointer: 500, viewport })).toBe(
      400
    );
  });
});

describe('dock handle keys', () => {
  const base = {
    shift: false,
    size: 416,
    min: 320,
    max: 720,
    fallback: 416,
  };
  it('arrows toward the app grow the column, away shrink it', () => {
    expect(
      dockKeyResize({ ...base, key: 'ArrowLeft', placement: 'side' })
    ).toBe(440);
    expect(
      dockKeyResize({ ...base, key: 'ArrowRight', placement: 'side' })
    ).toBe(392);
    expect(
      dockKeyResize({ ...base, key: 'ArrowUp', placement: 'bottom' })
    ).toBe(440);
    expect(
      dockKeyResize({ ...base, key: 'ArrowDown', placement: 'bottom' })
    ).toBe(392);
  });
  it('shift takes the large step, Home and End the extremes, Enter the default', () => {
    expect(
      dockKeyResize({
        ...base,
        key: 'ArrowLeft',
        shift: true,
        placement: 'side',
      })
    ).toBe(512);
    expect(dockKeyResize({ ...base, key: 'Home', placement: 'side' })).toBe(
      320
    );
    expect(dockKeyResize({ ...base, key: 'End', placement: 'side' })).toBe(720);
    expect(
      dockKeyResize({ ...base, size: 600, key: 'Enter', placement: 'side' })
    ).toBe(416);
  });
  it('stays within the bounds and ignores other keys', () => {
    expect(
      dockKeyResize({ ...base, size: 700, key: 'ArrowLeft', placement: 'side' })
    ).toBe(720);
    expect(
      dockKeyResize({
        ...base,
        size: 330,
        key: 'ArrowRight',
        placement: 'side',
      })
    ).toBe(320);
    expect(
      dockKeyResize({ ...base, key: 'a', placement: 'side' })
    ).toBeUndefined();
  });
});

describe('what the dock remembers', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('reads back the size it wrote and ignores a broken record', () => {
    expect(readDockSize()).toEqual({});
    writeDockSize({ width: 500 });
    writeDockSize({ height: 380 });
    expect(readDockSize()).toEqual({ width: 500, height: 380 });
    localStorage.setItem(DOCK_STORAGE_KEY, '{not json');
    expect(readDockSize()).toEqual({});
  });

  it('keeps the soft-reload record for a short while, for this tab', () => {
    writeDockRestore({ at: 1000, tab: 'overview', scroll: 840, active: 'x' });
    expect(readDockRestore(1000 + 5000)).toEqual({
      at: 1000,
      tab: 'overview',
      scroll: 840,
      active: 'x',
    });
    expect(readDockRestore(1000 + DOCK_RESTORE_MS + 1)).toBeUndefined();
    // A clock that went backwards is not a recent record.
    expect(readDockRestore(500)).toBeUndefined();
    localStorage.setItem(DOCK_RESTORE_KEY, 'nonsense');
    expect(readDockRestore(2000)).toBeUndefined();
  });
});

describe('which look is on screen and how another one applies', () => {
  it('recognises the card of the current look', () => {
    expect(lookIsActive(card('kits-macro-macro-light'), STATE)).toBe(true);
    expect(lookIsActive(card('kits-macro-macro-dark'), STATE)).toBe(false);
    expect(lookIsActive(card('kits-macro-kira-light'), STATE)).toBe(false);
    expect(lookIsActive(card('kits-lotse-macro-light'), STATE)).toBe(false);
  });

  it('never marks an onboarding card as the page on screen', () => {
    expect(
      lookIsActive(card('start-onboarding-classic-macro-light'), STATE)
    ).toBe(false);
  });

  it('reloads every look while the workspace theme covers the app', () => {
    const shell: LookState = { ...STATE, shell: true };
    const plain = card('kits-macro-macro-light');
    expect(lookIsActive(plain, shell)).toBe(false);
    expect(lookApplyMode(plain, shell, () => 'alpenblick')).toBe('reload');
  });

  it('matches the logo header only where the card is about it', () => {
    const kira: LookState = { ...STATE, brand: 'kira', world: 'kira' };
    expect(lookIsActive(card('kits-macro-kira-light'), kira)).toBe(true);
    expect(
      lookIsActive(card('kits-macro-kira-light'), { ...kira, logo: 'classic' })
    ).toBe(false);
    expect(lookIsActive(card('logo-classic-kira-light'), kira)).toBe(false);
    expect(
      lookIsActive(card('logo-classic-kira-light'), {
        ...kira,
        logo: 'classic',
      })
    ).toBe(true);
  });

  it('switches the colour mode and a same-world brand in place', () => {
    expect(lookApplyMode(card('kits-macro-macro-light'), STATE, worldOf)).toBe(
      'active'
    );
    expect(lookApplyMode(card('kits-macro-macro-dark'), STATE, worldOf)).toBe(
      'live'
    );
    expect(lookApplyMode(card('kits-macro-fintaro-dark'), STATE, worldOf)).toBe(
      'live'
    );
  });

  it('reloads for another world, a kit, a start or a logo header', () => {
    expect(lookApplyMode(card('kits-macro-kira-light'), STATE, worldOf)).toBe(
      'reload'
    );
    expect(lookApplyMode(card('kits-lotse-macro-light'), STATE, worldOf)).toBe(
      'reload'
    );
    expect(
      lookApplyMode(card('start-onboarding-focus-macro-light'), STATE, worldOf)
    ).toBe('reload');
    const fintaro: LookState = { ...STATE, brand: 'fintaro' };
    expect(
      lookApplyMode(card('logo-classic-fintaro-light'), fintaro, worldOf)
    ).toBe('reload');
    // From inside a kit every look reloads: the kit draws its own frame.
    expect(
      lookApplyMode(
        card('kits-macro-macro-dark'),
        { ...STATE, ui: 'lotse' },
        worldOf
      )
    ).toBe('reload');
    // An unknown brand (a custom kit) is not switched around in place.
    expect(
      lookApplyMode(
        card('kits-macro-macro-dark'),
        { ...STATE, brand: undefined },
        worldOf
      )
    ).toBe('reload');
  });
});
