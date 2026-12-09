import { describe, expect, it } from 'vitest';
import { aliasWords } from './icon-aliases';
import {
  filterIconNames,
  gridMove,
  iconDisplayName,
  searchWords,
} from './icon-search';

const names = [
  'arrow-right',
  'bar-chart-x',
  'chart-bar',
  'chart-gantt',
  'gauge',
  'house',
  'star',
];

describe('searchWords', () => {
  it('lower-cases and splits on spaces and hyphens', () => {
    expect(searchWords('  Chart-Bar ')).toEqual(['chart', 'bar']);
    expect(searchWords('')).toEqual([]);
  });
});

describe('filterIconNames', () => {
  it('returns the whole catalog for an empty query', () => {
    expect(filterIconNames(names, '  ')).toEqual(names);
  });

  it('needs every word', () => {
    expect(filterIconNames(names, 'chart bar')).toEqual([
      'chart-bar',
      'bar-chart-x',
    ]);
  });

  it('ranks prefixes before word-starts before the rest', () => {
    // bar-chart-x starts with it, chart-bar has a word that does, and
    // chart-gantt only contains it.
    expect(
      filterIconNames(['chart-gantt', 'chart-bar', 'bar-chart-x'], 'ba')
    ).toEqual(['bar-chart-x', 'chart-bar']);
    expect(
      filterIconNames(['star', 'chart-gantt', 'arrow-right'], 'ar')
    ).toEqual(['arrow-right', 'star', 'chart-gantt']);
    expect(filterIconNames(['chart-gantt', 'gauge'], 'ga')).toEqual([
      'gauge',
      'chart-gantt',
    ]);
  });

  it('finds an icon by a German word for it, with a second word narrowing', () => {
    expect(filterIconNames(names, 'stern')).toEqual(['star']);
    expect(filterIconNames(names, 'Sterne')).toEqual(['star']);
    expect(filterIconNames(names, 'haus')).toEqual(['house']);
    expect(filterIconNames(names, 'diagramm')).toEqual([
      'bar-chart-x',
      'chart-bar',
      'chart-gantt',
    ]);
    expect(filterIconNames(names, 'diagramm gantt')).toEqual(['chart-gantt']);
  });

  it('lets a short word match names only, not aliases', () => {
    expect(filterIconNames(names, 'st')).toEqual(['star']);
    expect(aliasWords('st')).toEqual([]);
  });

  it('is empty when nothing matches', () => {
    expect(filterIconNames(names, 'zebra')).toEqual([]);
  });

  it('does not change the catalog it is given', () => {
    const copy = [...names];
    filterIconNames(copy, 'chart');
    expect(copy).toEqual(names);
  });
});

describe('iconDisplayName', () => {
  it('writes hyphens as spaces', () => {
    expect(iconDisplayName('chart-bar')).toBe('chart bar');
  });
});

describe('gridMove', () => {
  // Seven icons in rows of three: 0 1 2 / 3 4 5 / 6
  it('moves along a row and stays inside the grid', () => {
    expect(gridMove('ArrowRight', 0, 7, 3)).toBe(1);
    expect(gridMove('ArrowRight', 6, 7, 3)).toBe(6);
    expect(gridMove('ArrowLeft', 0, 7, 3)).toBe(0);
    expect(gridMove('ArrowLeft', 4, 7, 3)).toBe(3);
  });

  it('moves by rows, landing on a short last row', () => {
    expect(gridMove('ArrowDown', 1, 7, 3)).toBe(4);
    expect(gridMove('ArrowDown', 4, 7, 3)).toBe(6);
    expect(gridMove('ArrowDown', 5, 7, 3)).toBe(6);
    expect(gridMove('ArrowDown', 6, 7, 3)).toBe(6);
    expect(gridMove('ArrowUp', 6, 7, 3)).toBe(3);
    expect(gridMove('ArrowUp', 1, 7, 3)).toBe(1);
  });

  it('jumps to the ends and ignores other keys and an empty grid', () => {
    expect(gridMove('Home', 5, 7, 3)).toBe(0);
    expect(gridMove('End', 1, 7, 3)).toBe(6);
    expect(gridMove('a', 1, 7, 3)).toBeUndefined();
    expect(gridMove('ArrowDown', 0, 0, 3)).toBeUndefined();
  });
});
