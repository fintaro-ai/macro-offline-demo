import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DRIVE_TYPE_ENTRIES,
  DRIVE_TYPE_NAV_ITEMS,
  demoDriveNavActive,
  demoDriveSearch,
  driveTypeNavIdOf,
  isDriveTypeNavId,
} from './drive-types';
import { inDemoNavOrder } from './nav-order';
import { demoNavShown, demoShows } from './settings/access';
import {
  applyChoiceParams,
  bootShows,
  choiceLink,
  kitChoice,
  ORIGINAL_CHOICE,
  readChoice,
  readChoiceParams,
} from './settings/choice';
import {
  DRIVE_TYPE_NAV_IDS,
  demoPart,
  partShownIn,
  withPartShown,
} from './settings/parts';
import {
  deleteDemoCustomSet,
  demoChoice,
  demoCustomSets,
  resetDemoChoice,
  setDemoPartShown,
  setDemoSettingsReloader,
} from './settings/state';

/** Drive filtered to one type, as the split content mirrors the router. */
function driveContent(search?: Record<string, Record<string, string[]>>) {
  return {
    type: 'component',
    id: 'documents',
    entryMetadata: {
      route: { matches: [{ id: 'drive', params: {} }] },
      ...(search ? { search } : {}),
    },
  };
}

describe('the opt-in part drive-types', () => {
  it('is off by default and listed only while it is on', () => {
    expect(demoPart('drive-types')?.shownByDefault).toBe(false);
    expect(demoPart('drive-types')?.group).toBe('navigation');
    expect(partShownIn([], 'drive-types')).toBe(false);
    expect(partShownIn(['drive-types'], 'drive-types')).toBe(true);
    // Parts shown by default keep the hidden-list meaning.
    expect(partShownIn([], 'mail')).toBe(true);
    expect(partShownIn(['mail'], 'mail')).toBe(false);
  });

  it('switches through the same list in both directions', () => {
    expect(withPartShown([], 'drive-types', true)).toEqual(['drive-types']);
    expect(withPartShown(['drive-types'], 'drive-types', false)).toEqual([]);
    expect(withPartShown([], 'drive-types', false)).toEqual([]);
    expect(withPartShown([], 'mail', false)).toEqual(['mail']);
    expect(withPartShown(['mail'], 'mail', true)).toEqual([]);
  });

  it('turns on from a link with demo-show and off with demo-hide', () => {
    const params = readChoiceParams('?demo-show=drive-types');
    expect(params).toBeDefined();
    if (!params) return;
    const on = applyChoiceParams(ORIGINAL_CHOICE, params, []);
    expect(on.hidden).toEqual(['drive-types']);
    const hideParams = readChoiceParams('?demo-hide=drive-types');
    if (!hideParams) throw new Error('no params');
    expect(applyChoiceParams(on, hideParams, []).hidden).toEqual([]);
    // Hiding an opt-in part that is off changes nothing.
    expect(applyChoiceParams(ORIGINAL_CHOICE, hideParams, []).hidden).toEqual(
      []
    );
  });

  it('writes a visitor link with demo-show that round-trips', () => {
    const choice = {
      hidden: ['drive-types', 'mail'],
      origin: 'manual' as const,
    };
    const link = choiceLink('http://localhost:3071/', choice);
    expect(link).toBe(
      'http://localhost:3071/?demo-preset=original&demo-hide=mail&demo-show=drive-types&demo-clean'
    );
    const params = readChoiceParams(new URL(link).search);
    if (!params) throw new Error('no params');
    const opened = applyChoiceParams(
      { hidden: ['crm'], origin: 'manual' },
      params,
      []
    );
    expect([...opened.hidden].sort()).toEqual(['drive-types', 'mail']);
  });

  it('follows a kit that shows it', () => {
    const next = kitChoice(
      ORIGINAL_CHOICE,
      { id: 'kit', demo: { show: ['drive-types'] } },
      []
    );
    expect(next.hidden).toEqual(['drive-types']);
  });

  it('gates the four nav entries on Drive, Databases and itself', () => {
    expect([...DRIVE_TYPE_NAV_IDS]).toEqual(
      DRIVE_TYPE_ENTRIES.map((entry) => entry.id)
    );
    for (const id of DRIVE_TYPE_NAV_IDS) {
      expect(demoPart('drive-types')?.apply.nav).toContain(id);
      expect(demoPart('drive')?.apply.nav).toContain(id);
    }
    expect(demoPart('databases')?.apply.nav).toEqual(['drive-databases']);
  });
});

describe('the drive type entries in a running page', () => {
  let restoreReloader: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    restoreReloader = setDemoSettingsReloader(() => {});
    resetDemoChoice();
    for (const set of demoCustomSets()) deleteDemoCustomSet(set.id);
    vi.runAllTimers();
  });

  afterEach(() => {
    restoreReloader();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('shows no entry on an untouched demo', () => {
    expect(demoShows('drive-types')).toBe(false);
    for (const id of DRIVE_TYPE_NAV_IDS) expect(demoNavShown(id)).toBe(false);
    expect(demoNavShown('documents')).toBe(true);
    expect(bootShows('drive-types')).toBe(false);
  });

  it('shows every entry once switched on, and stores it', () => {
    setDemoPartShown('drive-types', true);
    expect(demoShows('drive-types')).toBe(true);
    for (const id of DRIVE_TYPE_NAV_IDS) expect(demoNavShown(id)).toBe(true);
    expect(readChoice().hidden).toEqual(['drive-types']);
    // A part the original lacks being on is no preset.
    expect(demoChoice().preset).toBeUndefined();

    setDemoPartShown('drive-types', false);
    expect(demoShows('drive-types')).toBe(false);
    expect(readChoice().hidden).toEqual([]);
    expect(demoChoice().preset).toBe('original');
  });

  it('hides the entries with Drive, and Databases with its part', () => {
    setDemoPartShown('drive-types', true);
    setDemoPartShown('databases', false);
    expect(demoNavShown('drive-databases')).toBe(false);
    expect(demoNavShown('drive-forms')).toBe(true);
    setDemoPartShown('drive', false);
    for (const id of DRIVE_TYPE_NAV_IDS) expect(demoNavShown(id)).toBe(false);
  });

  it('opens Drive filtered to the entry’s type across all files', () => {
    expect(demoDriveSearch('drive-forms')).toEqual({
      drive: { type: ['form'], scope: ['all'] },
    });
    expect(demoDriveSearch('drive-canvases')).toEqual({
      drive: { type: ['doc-canvas'], scope: ['all'] },
    });
    // Drive itself keeps its own navigation while the entries are off …
    expect(demoDriveSearch('documents')).toBeUndefined();
    expect(demoDriveSearch('mail')).toBeUndefined();
    // … and opens unfiltered while they show.
    setDemoPartShown('drive-types', true);
    expect(demoDriveSearch('documents')).toEqual({ drive: {} });
  });

  it('lights the type entry Drive is filtered to, never Drive with it', () => {
    setDemoPartShown('drive-types', true);
    const forms = driveContent({ drive: { type: ['form'], scope: ['all'] } });
    expect(driveTypeNavIdOf(forms.entryMetadata)).toBe('drive-forms');
    expect(demoDriveNavActive('drive-forms', forms)).toBe(true);
    expect(demoDriveNavActive('drive-databases', forms)).toBe(false);
    expect(demoDriveNavActive('documents', forms)).toBe(false);

    const plain = driveContent();
    expect(demoDriveNavActive('drive-forms', plain)).toBe(false);
    expect(demoDriveNavActive('documents', plain)).toBeUndefined();

    // Two types at once is Drive's own filter, not an entry.
    const both = driveContent({ drive: { type: ['form', 'database'] } });
    expect(driveTypeNavIdOf(both.entryMetadata)).toBeUndefined();

    const mail = { type: 'component', id: 'mail' };
    expect(demoDriveNavActive('drive-forms', mail)).toBe(false);
    expect(demoDriveNavActive('mail', mail)).toBeUndefined();
  });

  it('leaves Drive active for a filtered list while the entries are off', () => {
    const forms = driveContent({ drive: { type: ['form'] } });
    expect(driveTypeNavIdOf(forms.entryMetadata)).toBeUndefined();
    expect(demoDriveNavActive('documents', forms)).toBeUndefined();
  });
});

describe('the drive type nav entries', () => {
  it('are named and placed right after Drive', () => {
    expect(DRIVE_TYPE_NAV_ITEMS.map((item) => item.id)).toEqual([
      ...DRIVE_TYPE_NAV_IDS,
    ]);
    for (const item of DRIVE_TYPE_NAV_ITEMS) {
      expect(isDriveTypeNavId(item.id)).toBe(true);
      expect(item.label).not.toBe('');
    }
    expect(
      inDemoNavOrder(['agents', 'drive-forms', 'documents', 'drive-databases'])
    ).toEqual(['documents', 'drive-databases', 'drive-forms', 'agents']);
  });
});
