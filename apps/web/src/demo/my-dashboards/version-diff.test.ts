import { expect, it } from 'vitest';
import {
  changeSummary,
  compareVersions,
  type VersionState,
} from './version-diff';

const first: VersionState = {
  number: 1,
  title: 'Private title',
  blocks: ['mail', 'montage', 'stornos'],
  metrics: {
    mail: {
      labels: ['Ungelesen', 'Gelesen'],
      values: [8, 7],
      value: '15',
      note: 'Private note',
    },
  },
};

it('distinguishes changing the layout from shifting cards by insertion', () => {
  const next = {
    ...first,
    number: 2,
    title: 'New title',
    blocks: ['tasks', 'mail', 'cashflow', 'stornos'],
  };
  expect(compareVersions(first, next)).toEqual({
    added: ['tasks', 'cashflow'],
    removed: ['montage'],
    reordered: false,
    renamed: true,
    values: [],
    unknown: [],
  });
  const shuffled = { ...next, blocks: ['stornos', 'tasks', 'mail'] };
  expect(compareVersions(first, shuffled).reordered).toBe(true);
  expect(compareVersions(next, first).removed).toEqual(['tasks', 'cashflow']);
});

it('compares all changed categories in the target language at unchanged totals', () => {
  const next = {
    ...first,
    number: 2,
    metrics: {
      mail: {
        labels: ['Unread', 'Read'],
        values: [7, 8],
        value: '15',
        note: 'Private note',
      },
    },
  };
  const result = compareVersions(first, next);
  expect(result.values).toEqual([
    {
      id: 'mail',
      before: '15',
      after: '15',
      changes: [
        { label: 'Unread', before: 8, after: 7 },
        { label: 'Read', before: 7, after: 8 },
      ],
      periodChanged: false,
    },
  ]);
  expect(JSON.stringify(result)).not.toContain('Private');
  expect(compareVersions(next, first).values[0].changes[0]).toEqual({
    label: 'Ungelesen',
    before: 7,
    after: 8,
  });
});

it('ignores a language change and localized number formatting alone', () => {
  const de = {
    labels: ['Ungelesen', 'Gelesen'],
    values: [400, 900],
    value: '1.300',
    note: '',
  };
  const en = { ...de, labels: ['Unread', 'Read'], value: '1,300' };
  const result = compareVersions(
    { ...first, metrics: { mail: de } },
    { ...first, number: 2, metrics: { mail: en } }
  );
  expect(result.values).toEqual([]);
  expect(result.unknown).toEqual([]);
});

it('reports missing or inaccessible sources separately from real zero counts', () => {
  const next = {
    ...first,
    number: 2,
    blocks: ['mail', 'companies', 'calendar', 'montage'],
  };
  const legacy = { number: 1, blocks: next.blocks };
  expect(compareVersions(legacy, next)).toMatchObject({
    renamed: false,
    values: [],
    unknown: ['mail', 'companies', 'calendar'],
  });
  const zero = {
    labels: ['Ungelesen', 'Gelesen'],
    values: [0, 0],
    value: '0',
    note: '',
  };
  const denied = { labels: [], values: [], value: '–', note: '' };
  expect(
    compareVersions(first, { ...next, metrics: { mail: denied } }).unknown
  ).toEqual(['mail']);
  const result = compareVersions(first, { ...next, metrics: { mail: zero } });
  expect(result.values[0]).toMatchObject({ before: '15', after: '0' });
  expect(result.unknown).toEqual([]);
});

it('marks a new calendar window instead of comparing unrelated dates', () => {
  const calendar = {
    labels: ['31.12.', '01.01.'],
    values: [3, 5],
    value: '8',
    note: '',
  };
  const a = { number: 1, blocks: ['calendar'], metrics: { calendar } };
  const b = { number: 2, blocks: ['calendar'] };
  const translated = { ...calendar, labels: ['31/12', '01/01'] };
  const moved = { ...calendar, labels: ['01/01', '02/01'], values: [5, 3] };
  expect(
    compareVersions(a, { ...b, metrics: { calendar: translated } }).values
  ).toEqual([]);
  expect(
    compareVersions(a, { ...b, metrics: { calendar: moved } }).values
  ).toEqual([
    {
      id: 'calendar',
      before: '8',
      after: '8',
      changes: [],
      periodChanged: true,
    },
  ]);
});

it('skips stray block ids and never emits metrics for unrelated cards', () => {
  const next = { ...first, number: 2, blocks: ['montage', '__proto__'] };
  expect(compareVersions(first, next)).toEqual({
    added: [],
    removed: ['mail', 'stornos'],
    reordered: false,
    renamed: false,
    values: [],
    unknown: [],
  });
});

it('summarizes added, removed and moved blocks for a chat answer', () => {
  const next = {
    ...first,
    number: 2,
    blocks: ['mail', 'montage', 'stornos', 'cashflow'],
  };
  expect(
    changeSummary(first, next, 'de', (id) =>
      id === 'cashflow' ? 'neuer Tab Liquidität' : undefined
    )
  ).toEqual(['+ Netto-Cashflow (neuer Tab Liquidität)']);
  const removed = { ...first, number: 3, blocks: ['montage', 'mail'] };
  expect(changeSummary(first, removed, 'de')).toEqual([
    '\u2212 Stornos pro Monat',
    'neue Reihenfolge',
  ]);
  expect(changeSummary(first, { ...removed, title: 'Renamed' }, 'en')).toEqual([
    '\u2212 Monthly cancellations',
    'new order',
    'new name',
  ]);
  expect(changeSummary(first, { ...first, number: 2 }, 'en')).toEqual([]);
});
