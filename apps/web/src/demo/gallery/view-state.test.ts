import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearViewPrefs,
  DEFAULT_THUMB_SIZE,
  GALLERY_VIEW_KEY,
  joinTitle,
  matchesQuery,
  OVERVIEW_VIEW_KEY,
  parseViewPrefs,
  pickActiveSection,
  presentSections,
  readViewPrefs,
  STUDIO_GALLERY_VIEW_KEY,
  THUMB_COLUMN_MIN,
  THUMB_SIZES,
  thumbLayout,
  toggleCollapsed,
  VIEW_SIZES,
  writeViewPrefs,
} from './view-state';

describe('thumbnail sizes', () => {
  it('has three steps whose cards get wider from small to large', () => {
    expect(THUMB_SIZES).toEqual(['small', 'medium', 'large']);
    expect(DEFAULT_THUMB_SIZE).toBe('medium');
    const widths = THUMB_SIZES.map((size) => THUMB_COLUMN_MIN[size]);
    expect([...widths].sort((a, b) => a - b)).toEqual(widths);
    expect(new Set(widths).size).toBe(3);
  });

  it('fills a wide row with as many cards as fit, never wider than the surface', () => {
    for (const size of THUMB_SIZES) {
      const layout = thumbLayout(size, false);
      expect(layout.columns).toBe(
        `repeat(auto-fill, minmax(min(100%, ${THUMB_COLUMN_MIN[size]}px), 1fr))`
      );
      expect(layout.row).toBe(false);
    }
  });

  it('drops the hint only on the smallest cards', () => {
    expect(thumbLayout('small', false).terse).toBe(true);
    expect(thumbLayout('medium', false).terse).toBe(false);
    expect(thumbLayout('large', false).terse).toBe(false);
    expect(thumbLayout('small', true).terse).toBe(true);
  });

  it('gives a phone two columns, a list, and one large card per row', () => {
    expect(thumbLayout('small', true)).toEqual({
      columns: 'repeat(2, minmax(0, 1fr))',
      row: false,
      terse: true,
      list: false,
    });
    expect(thumbLayout('medium', true)).toEqual({
      columns: 'minmax(0, 1fr)',
      row: true,
      terse: false,
      list: false,
    });
    expect(thumbLayout('large', true)).toEqual({
      columns: 'minmax(0, 1fr)',
      row: false,
      terse: false,
      list: false,
    });
  });

  it('offers the list after the card sizes, one row per entry on every surface', () => {
    expect(VIEW_SIZES).toEqual(['small', 'medium', 'large', 'list']);
    const row = {
      columns: 'minmax(0, 1fr)',
      row: true,
      terse: false,
      list: true,
    };
    expect(thumbLayout('list', false)).toEqual(row);
    expect(thumbLayout('list', true)).toEqual(row);
    for (const size of THUMB_SIZES) {
      expect(thumbLayout(size, false).list).toBe(false);
      expect(thumbLayout(size, true).list).toBe(false);
    }
  });
});

describe('remembered view choices', () => {
  beforeEach(() => localStorage.clear());

  it('read back what was written, per view', () => {
    writeViewPrefs(OVERVIEW_VIEW_KEY, { size: 'large', collapsed: ['files'] });
    expect(readViewPrefs(OVERVIEW_VIEW_KEY)).toEqual({
      size: 'large',
      collapsed: ['files'],
    });
    expect(readViewPrefs(GALLERY_VIEW_KEY)).toEqual({
      size: 'medium',
      collapsed: [],
    });
  });

  it('live under the demo prefix, so starts and language switches keep them', () => {
    expect(OVERVIEW_VIEW_KEY.startsWith('macro-demo:')).toBe(true);
    expect(GALLERY_VIEW_KEY.startsWith('macro-demo:')).toBe(true);
  });

  it('keep the list, and still load the card sizes stored before it', () => {
    writeViewPrefs(GALLERY_VIEW_KEY, { size: 'list', collapsed: ['kits'] });
    expect(readViewPrefs(GALLERY_VIEW_KEY)).toEqual({
      size: 'list',
      collapsed: ['kits'],
    });
    // What a build without the list wrote.
    localStorage.setItem(
      OVERVIEW_VIEW_KEY,
      JSON.stringify({ v: 1, size: 'large', collapsed: ['files'] })
    );
    expect(readViewPrefs(OVERVIEW_VIEW_KEY)).toEqual({
      size: 'large',
      collapsed: ['files'],
    });
  });

  it('fall back field by field on anything unreadable', () => {
    expect(parseViewPrefs(null)).toEqual({ size: 'medium', collapsed: [] });
    expect(parseViewPrefs('{nope')).toEqual({ size: 'medium', collapsed: [] });
    expect(parseViewPrefs('[1]')).toEqual({ size: 'medium', collapsed: [] });
    expect(
      parseViewPrefs(JSON.stringify({ size: 'huge', collapsed: ['a', 3, 'b'] }))
    ).toEqual({ size: 'medium', collapsed: ['a', 'b'] });
    expect(parseViewPrefs(JSON.stringify({ size: 'small' }))).toEqual({
      size: 'small',
      collapsed: [],
    });
  });

  it('are cleared for every view by the demo reset', () => {
    writeViewPrefs(OVERVIEW_VIEW_KEY, { size: 'small', collapsed: [] });
    writeViewPrefs(GALLERY_VIEW_KEY, { size: 'large', collapsed: ['logo'] });
    writeViewPrefs(STUDIO_GALLERY_VIEW_KEY, { size: 'list', collapsed: [] });
    localStorage.setItem('macro-demo:other', 'kept');
    clearViewPrefs();
    expect(localStorage.getItem(OVERVIEW_VIEW_KEY)).toBeNull();
    expect(localStorage.getItem(GALLERY_VIEW_KEY)).toBeNull();
    expect(localStorage.getItem(STUDIO_GALLERY_VIEW_KEY)).toBeNull();
    expect(localStorage.getItem('macro-demo:other')).toBe('kept');
  });
});

describe('sections', () => {
  it('toggle in and out of the folded list without touching the others', () => {
    expect(toggleCollapsed(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleCollapsed(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('keep the page order and leave out sections nothing is shown in', () => {
    const order = ['variants', 'brands', 'features', 'files', 'options'];
    expect(presentSections(order, ['files', 'variants'])).toEqual([
      'variants',
      'files',
    ]);
    expect(presentSections(order, new Set<string>())).toEqual([]);
  });

  it('name the topmost section on the reading line', () => {
    const order = ['a', 'b', 'c'];
    expect(pickActiveSection(new Set(['b', 'c']), order, 'a')).toBe('b');
    expect(pickActiveSection(new Set(['c']), order, 'a')).toBe('c');
  });

  it('keep the last one in a gap, and start on the first', () => {
    const order = ['a', 'b', 'c'];
    expect(pickActiveSection(new Set<string>(), order, 'b')).toBe('b');
    expect(pickActiveSection(new Set<string>(), order, undefined)).toBe('a');
    // A section the filter removed is not kept.
    expect(pickActiveSection(new Set<string>(), order, 'gone')).toBe('a');
    expect(pickActiveSection(new Set<string>(), [], 'a')).toBeUndefined();
  });
});

describe('searching card names', () => {
  it('needs every word, in any order, ignoring case', () => {
    expect(matchesQuery('Warmthunder Kira Hell', 'kira warm')).toBe(true);
    expect(matchesQuery('Warmthunder Kira Hell', 'kira dunkel')).toBe(false);
    expect(matchesQuery('Warmthunder', '')).toBe(true);
    expect(matchesQuery('Warmthunder', '   ')).toBe(true);
  });

  it('joins a title and its brand once', () => {
    expect(joinTitle('Warmthunder', 'Kira')).toBe('Warmthunder · Kira');
    expect(joinTitle('Kira Secure Suite', 'Kira Secure Suite')).toBe(
      'Kira Secure Suite'
    );
    expect(joinTitle('Reset', undefined)).toBe('Reset');
  });
});
