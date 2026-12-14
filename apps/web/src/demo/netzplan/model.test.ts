import { describe, expect, it } from 'vitest';
import {
  exampleMap,
  fillFraction,
  mapGroups,
  type NetworkMap,
  neighbours,
  parseSnapshot,
  readSnapshot,
  SnapshotError,
  sampleSnapshot,
  sourceKind,
  stateCounts,
} from './model';

const NOW = Date.parse('2026-01-01T00:01:00Z');

/** Ten systems on a four-column grid in a row of nine links. */
const SPECIMEN = {
  version: 1,
  title: 'Test',
  observedAt: '2026-01-01T00:00:00Z',
  nodes: Array.from({ length: 10 }, (_, index) => ({
    id: String(index),
    label: `Service ${index}`,
    group: 'Test',
    col: index % 4,
    row: Math.floor(index / 4),
    value: 1,
    max: 4,
    unit: 'Pods',
    state: 'warn',
  })),
  links: Array.from({ length: 9 }, (_, index) => [
    String(index),
    String(index + 1),
  ]),
};

function reasonOf(run: () => unknown): string | undefined {
  try {
    run();
    return undefined;
  } catch (error) {
    return error instanceof SnapshotError ? error.reason : 'other';
  }
}

describe('the example network', () => {
  it('has twelve systems and twelve links with the same ids in both languages', () => {
    const de = exampleMap('de');
    const en = exampleMap('en');
    expect(de.nodes).toHaveLength(12);
    expect(de.links).toHaveLength(12);
    expect(en.nodes.map((node) => node.id)).toEqual(
      de.nodes.map((node) => node.id)
    );
    expect(de.title).toBe('Beispielnetz');
    expect(en.title).toBe('Example network');
    expect(stateCounts(de.nodes)).toEqual({
      ok: 9,
      warn: 2,
      off: 0,
      unknown: 1,
    });
  });

  it('shows its four groups as columns in grid order', () => {
    const groups = mapGroups(exampleMap('de').nodes);
    expect(groups.map((group) => group.name)).toEqual([
      'Zugriff',
      'Routing',
      'Cluster',
      'Speicher',
    ]);
    expect(groups[0]?.nodes.map((node) => node.id)).toEqual([
      'Browser',
      'VPN',
      'Identity',
    ]);
  });

  it('is shown as example data, never live', () => {
    expect(sourceKind(exampleMap('en'), true, NOW)).toBe('example');
  });

  it('downloads as a sample that reads back as the same network', () => {
    const sample = parseSnapshot(sampleSnapshot('de', NOW), NOW);
    expect(sample.source).toBe('snapshot');
    expect(sample.observedAt).toBe('2026-01-01T00:01:00.000Z');
    expect(sample.nodes).toEqual(exampleMap('de').nodes);
    expect(sample.links).toEqual(exampleMap('de').links);
  });
});

describe('readSnapshot', () => {
  it('reads a valid snapshot and drops unknown fields', () => {
    const data = structuredClone(SPECIMEN);
    const map = readSnapshot(
      {
        ...data,
        secret: 'x',
        nodes: [{ ...data.nodes[0], extra: 1 }],
        links: [],
      },
      NOW
    );
    expect(map).toEqual({
      title: 'Test',
      source: 'snapshot',
      observedAt: '2026-01-01T00:00:00Z',
      nodes: [
        {
          id: '0',
          label: 'Service 0',
          group: 'Test',
          col: 0,
          row: 0,
          value: 1,
          max: 4,
          unit: 'Pods',
          state: 'warn',
        },
      ],
      links: [],
    });
  });

  it('takes the named sources and reads anything else as a snapshot', () => {
    const data = structuredClone(SPECIMEN);
    expect(readSnapshot({ ...data, source: 'kubectl-query' }, NOW).source).toBe(
      'kubectl-query'
    );
    expect(readSnapshot({ ...data, source: 'import' }, NOW).source).toBe(
      'import'
    );
    expect(readSnapshot({ ...data, source: 'live' }, NOW).source).toBe(
      'snapshot'
    );
  });

  it('accepts the whole grid, null values and an empty unit', () => {
    const data = structuredClone(SPECIMEN);
    data.nodes[0] = { ...data.nodes[0], col: 19, row: 19, unit: '' };
    const map = readSnapshot(
      {
        ...data,
        nodes: [
          ...data.nodes,
          { ...data.nodes[1], id: 'x', col: 18, value: null, max: null },
        ],
      },
      NOW
    );
    expect(map.nodes).toHaveLength(11);
  });

  it('refuses a wrong version, title or node count', () => {
    const data = structuredClone(SPECIMEN);
    expect(reasonOf(() => readSnapshot({ ...data, version: 2 }, NOW))).toBe(
      'invalid'
    );
    expect(reasonOf(() => readSnapshot({ ...data, title: '' }, NOW))).toBe(
      'invalid'
    );
    expect(
      reasonOf(() => readSnapshot({ ...data, title: 'x'.repeat(49) }, NOW))
    ).toBe('invalid');
    expect(reasonOf(() => readSnapshot({ ...data, nodes: [] }, NOW))).toBe(
      'invalid'
    );
    const many = Array.from({ length: 81 }, (_, index) => ({
      ...data.nodes[0],
      id: `n${index}`,
      col: index % 20,
      row: Math.floor(index / 20),
    }));
    expect(
      reasonOf(() => readSnapshot({ ...data, nodes: many, links: [] }, NOW))
    ).toBe('invalid');
    expect(
      reasonOf(() =>
        readSnapshot(
          {
            ...data,
            links: Array.from({ length: 221 }, () => ['0', '1']),
          },
          NOW
        )
      )
    ).toBe('invalid');
    expect(reasonOf(() => readSnapshot(null, NOW))).toBe('invalid');
  });

  it('refuses a system with a bad field', () => {
    const data = structuredClone(SPECIMEN);
    const base = data.nodes[1];
    for (const node of [
      { ...base, id: '0' },
      { ...base, col: 0, row: 0 },
      { ...base, state: 'red' },
      { ...base, col: 20 },
      { ...base, row: 1.5 },
      { ...base, value: -1 },
      { ...base, max: 0 },
      { ...base, unit: 'x'.repeat(21) },
      { ...base, label: 'x'.repeat(37) },
      { ...base, group: '' },
      { ...base, value: undefined },
    ]) {
      expect(
        reasonOf(() =>
          readSnapshot(
            { ...data, nodes: [data.nodes[0], node], links: [] },
            NOW
          )
        )
      ).toBe('invalid');
    }
  });

  it('refuses a link to itself, to an unknown system or not a pair', () => {
    const data = structuredClone(SPECIMEN);
    for (const link of [['0', '0'], ['0', 'x'], ['0', '1', '2'], ['0']]) {
      expect(
        reasonOf(() => readSnapshot({ ...data, links: [link] }, NOW))
      ).toBe('invalid');
    }
  });

  it('needs a reading time with a zone that is not in the future', () => {
    const data = structuredClone(SPECIMEN);
    for (const observedAt of [
      undefined,
      '2026-01-01T00:00:00',
      '2026-01-01T00:02:00Z',
      'yesterday Z',
      `2026-01-01T00:00:00.${'0'.repeat(20)}Z`,
    ]) {
      expect(reasonOf(() => readSnapshot({ ...data, observedAt }, NOW))).toBe(
        'invalid'
      );
    }
    expect(
      readSnapshot({ ...data, observedAt: '2026-01-01T01:00:00+01:00' }, NOW)
        .observedAt
    ).toBe('2026-01-01T01:00:00+01:00');
  });

  it('says when a file is not JSON', () => {
    expect(reasonOf(() => parseSnapshot('{ not json', NOW))).toBe('unreadable');
  });
});

describe('sourceKind', () => {
  const reading = (source: NetworkMap['source'], observedAt: string) => ({
    ...readSnapshot({ ...structuredClone(SPECIMEN), observedAt }, NOW),
    source,
  });

  it('marks a watched query reading live only while it is under 30 s old', () => {
    const map = reading('kubectl-query', '2026-01-01T00:00:40Z');
    expect(sourceKind(map, true, NOW)).toBe('live');
    expect(sourceKind(map, false, NOW)).toBe('snapshot');
    expect(sourceKind(map, true, Date.parse('2026-01-01T00:01:10Z'))).toBe(
      'snapshot'
    );
  });

  it('never marks an import or a plain snapshot live', () => {
    expect(
      sourceKind(reading('import', '2026-01-01T00:00:59Z'), true, NOW)
    ).toBe('import');
    expect(
      sourceKind(reading('snapshot', '2026-01-01T00:00:59Z'), true, NOW)
    ).toBe('snapshot');
  });
});

describe('neighbours and fill', () => {
  it('lists the systems linked directly to one, both ways', () => {
    const map = exampleMap('en');
    expect(neighbours(map, 'Session').map((node) => node.id)).toEqual([
      'Identity',
      'Agents',
      'Metrics',
    ]);
    expect(neighbours(map, 'Vault').map((node) => node.id)).toEqual([
      'Metrics',
    ]);
  });

  it('fills a measure up to its maximum, and not without one', () => {
    const [browser, vpn] = exampleMap('en').nodes;
    if (!browser || !vpn) throw new Error('example missing');
    expect(fillFraction(browser)).toBe(1);
    expect(fillFraction(vpn)).toBe(0.75);
    expect(fillFraction({ ...vpn, value: 9 })).toBe(1);
    expect(fillFraction({ ...vpn, max: null })).toBeUndefined();
  });
});
