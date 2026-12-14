/**
 * The Netzplan's data (`netzplan-view.tsx`): systems in groups, each with a
 * state and at most one measured value, and the logical links between them.
 * The demo ships an example network in German and English; a viewer may open
 * a snapshot file instead (`docs/demo/NETZPLAN.md`; the exporter
 * `scripts/demo-pages/live-snapshot.mjs` writes one). Pure, so the rules are
 * tested without a page (`model.test.ts`).
 */
import { z } from 'zod';

export type SystemState = 'ok' | 'warn' | 'off' | 'unknown';

/** The states in the order the summary counts them. */
export const SYSTEM_STATES: readonly SystemState[] = [
  'ok',
  'warn',
  'off',
  'unknown',
];

/** One system, with the fields of the snapshot format. */
export type MapNode = {
  id: string;
  group: string;
  label: string;
  /** Position in the snapshot's grid; orders the groups and their systems. */
  col: number;
  row: number;
  state: SystemState;
  value: number | null;
  max: number | null;
  unit: string;
};

export type MapLink = readonly [string, string];

/** Where a snapshot's values come from, as its file says. */
export type SnapshotSource = 'snapshot' | 'import' | 'kubectl-query';

export type NetworkMap = {
  title: string;
  /** `example` is the demo's own network, which has no reading time. */
  source: SnapshotSource | 'example';
  /** When the values were read (ISO 8601 with a zone); none for the example. */
  observedAt?: string;
  nodes: readonly MapNode[];
  links: readonly MapLink[];
};

/** What a snapshot file may hold at most. */
export const SNAPSHOT_LIMITS = {
  /** 250 KB. */
  bytes: 256_000,
  nodes: 80,
  links: 220,
  /** Columns and rows of the grid positions. */
  grid: 20,
} as const;

/** A reading counts as live this long after it was taken, while watched. */
export const LIVE_WINDOW_MS = 30_000;

export type SnapshotErrorReason =
  /** The JSON is not a snapshot (the sample shows every field). */
  | 'invalid'
  /** The file is larger than `SNAPSHOT_LIMITS.bytes`. */
  | 'too-large'
  /** The file is not JSON. */
  | 'unreadable'
  /** The file could not be read at all. */
  | 'unavailable';

export class SnapshotError extends Error {
  constructor(readonly reason: SnapshotErrorReason) {
    super(`Netzplan snapshot: ${reason}`);
  }
}

const text = (max: number) => z.string().min(1).max(max);
const position = z
  .number()
  .int()
  .min(0)
  .max(SNAPSHOT_LIMITS.grid - 1);

const nodeSchema = z.object({
  id: text(48),
  group: text(30),
  label: text(36),
  col: position,
  row: position,
  state: z.enum(['ok', 'warn', 'off', 'unknown']),
  value: z.number().min(0).nullable(),
  max: z.number().positive().nullable(),
  unit: z.string().max(20),
});

const snapshotSchema = z.object({
  version: z.literal(1),
  title: text(48),
  // A zone is required, so the reading time means the same on every device.
  observedAt: text(35).regex(/(Z|[+-]\d\d:\d\d)$/),
  // Anything but the two named sources reads as a plain snapshot.
  source: z.enum(['snapshot', 'import', 'kubectl-query']).catch('snapshot'),
  nodes: z.array(nodeSchema).min(1).max(SNAPSHOT_LIMITS.nodes),
  links: z.array(z.tuple([z.string(), z.string()])).max(SNAPSHOT_LIMITS.links),
});

/**
 * The map a parsed snapshot file holds, or `SnapshotError('invalid')`. Beyond
 * the field shapes: ids and grid positions are unique, a link joins two
 * different known systems, and the reading time is a real time, not in the
 * future. Unknown fields are dropped.
 */
export function readSnapshot(data: unknown, now: number): NetworkMap {
  const parsed = snapshotSchema.safeParse(data);
  if (!parsed.success) throw new SnapshotError('invalid');
  const snapshot = parsed.data;

  const ids = new Set<string>();
  const positions = new Set<string>();
  for (const node of snapshot.nodes) {
    const place = `${node.col},${node.row}`;
    if (ids.has(node.id) || positions.has(place)) {
      throw new SnapshotError('invalid');
    }
    ids.add(node.id);
    positions.add(place);
  }

  for (const [from, to] of snapshot.links) {
    if (from === to || !ids.has(from) || !ids.has(to)) {
      throw new SnapshotError('invalid');
    }
  }

  const observed = Date.parse(snapshot.observedAt);
  if (!Number.isFinite(observed) || observed > now) {
    throw new SnapshotError('invalid');
  }

  return {
    title: snapshot.title,
    source: snapshot.source,
    observedAt: snapshot.observedAt,
    nodes: snapshot.nodes,
    links: snapshot.links,
  };
}

/** A snapshot file's text as a map: not JSON is `unreadable`. */
export function parseSnapshot(source: string, now: number): NetworkMap {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw new SnapshotError('unreadable');
  }
  return readSnapshot(data, now);
}

/**
 * How the source line names the data: the example, a live reading (a watched
 * `kubectl-query` file whose newer reading is under 30 s old), an import, or
 * a snapshot. A `kubectl-query` file that is not live reads as a snapshot.
 */
export type SourceKind = 'example' | 'live' | 'import' | 'snapshot';

export function sourceKind(
  map: NetworkMap,
  watching: boolean,
  now: number
): SourceKind {
  if (map.source === 'example' || map.observedAt === undefined) {
    return 'example';
  }
  const age = now - Date.parse(map.observedAt);
  const fresh = age >= 0 && age < LIVE_WINDOW_MS;
  if (watching && map.source === 'kubectl-query' && fresh) return 'live';
  return map.source === 'import' ? 'import' : 'snapshot';
}

export type MapGroup = { name: string; nodes: MapNode[] };

function byPosition(a: MapNode, b: MapNode): number {
  return a.col - b.col || a.row - b.row;
}

/**
 * The groups in reading order, one column each: a group comes where its
 * first system sits in the snapshot's grid (column, then row), and its
 * systems follow in the same order.
 */
export function mapGroups(nodes: readonly MapNode[]): MapGroup[] {
  const groups = new Map<string, MapNode[]>();
  for (const node of [...nodes].sort(byPosition)) {
    const members = groups.get(node.group);
    if (members) members.push(node);
    else groups.set(node.group, [node]);
  }
  return [...groups].map(([name, members]) => ({ name, nodes: members }));
}

/** The systems a link joins directly to `id`, in the map's order. */
export function neighbours(map: NetworkMap, id: string): MapNode[] {
  const near = new Set<string>();
  for (const [from, to] of map.links) {
    if (from === id) near.add(to);
    if (to === id) near.add(from);
  }
  return map.nodes.filter((node) => near.has(node.id));
}

/** How many systems are in each state. */
export function stateCounts(
  nodes: readonly MapNode[]
): Record<SystemState, number> {
  const counts: Record<SystemState, number> = {
    ok: 0,
    warn: 0,
    off: 0,
    unknown: 0,
  };
  for (const node of nodes) counts[node.state] += 1;
  return counts;
}

/** How full a system's measure is, 0 to 1, when it has a value and a maximum. */
export function fillFraction(node: MapNode): number | undefined {
  if (node.value === null || node.max === null) return undefined;
  return Math.min(1, node.value / node.max);
}

type ExampleText = { de: string; en: string };

type ExampleNode = Omit<MapNode, 'group' | 'label' | 'unit'> & {
  group: ExampleText;
  label: ExampleText;
  unit: ExampleText;
};

const ACCESS: ExampleText = { de: 'Zugriff', en: 'Access' };
const ROUTING: ExampleText = { de: 'Routing', en: 'Routing' };
const CLUSTER: ExampleText = { de: 'Cluster', en: 'Cluster' };
const STORAGE: ExampleText = { de: 'Speicher', en: 'Storage' };

/** The example network: twelve systems in four groups, the same ids in both languages. */
const EXAMPLE_NODES: readonly ExampleNode[] = [
  {
    id: 'Browser',
    group: ACCESS,
    label: { de: 'Browser', en: 'Browser' },
    col: 0,
    row: 0,
    state: 'ok',
    value: 2,
    max: 2,
    unit: { de: 'Geräte', en: 'devices' },
  },
  {
    id: 'VPN',
    group: ACCESS,
    label: { de: 'Privates Netz', en: 'Private network' },
    col: 0,
    row: 1,
    state: 'ok',
    value: 3,
    max: 4,
    unit: { de: 'Verbindungen', en: 'connections' },
  },
  {
    id: 'Identity',
    group: ACCESS,
    label: { de: 'Anmeldung', en: 'Sign-in' },
    col: 0,
    row: 2,
    state: 'ok',
    value: 16,
    max: 20,
    unit: { de: 'Sitzungen', en: 'sessions' },
  },
  {
    id: 'Ingress',
    group: ROUTING,
    label: { de: 'Gateway', en: 'Gateway' },
    col: 1,
    row: 0,
    state: 'ok',
    value: 5,
    max: 5,
    unit: { de: 'Routen', en: 'routes' },
  },
  {
    id: 'Relay',
    group: ROUTING,
    label: { de: 'Live-Verbindung', en: 'Live connection' },
    col: 1,
    row: 1,
    state: 'ok',
    value: 2,
    max: 2,
    unit: { de: 'Teilnehmer', en: 'participants' },
  },
  {
    id: 'Session',
    group: ROUTING,
    label: { de: 'Sitzungsdienst', en: 'Session service' },
    col: 1,
    row: 2,
    state: 'warn',
    value: 4,
    max: 6,
    unit: { de: 'Worker', en: 'workers' },
  },
  {
    id: 'Workspace',
    group: CLUSTER,
    label: { de: 'Arbeitsbereich', en: 'Workspace' },
    col: 2,
    row: 0,
    state: 'ok',
    value: 9,
    max: 9,
    unit: { de: 'Pods', en: 'pods' },
  },
  {
    id: 'Agents',
    group: CLUSTER,
    label: { de: 'Agenten', en: 'Agents' },
    col: 2,
    row: 1,
    state: 'warn',
    value: 5,
    max: 8,
    unit: { de: 'Worker', en: 'workers' },
  },
  {
    id: 'Metrics',
    group: CLUSTER,
    label: { de: 'Monitoring', en: 'Monitoring' },
    col: 2,
    row: 2,
    state: 'ok',
    value: 7,
    max: 7,
    unit: { de: 'Quellen', en: 'sources' },
  },
  {
    id: 'Index',
    group: STORAGE,
    label: { de: 'Suche', en: 'Search' },
    col: 3,
    row: 0,
    state: 'ok',
    value: 31,
    max: 64,
    unit: { de: 'GB RAM', en: 'GB RAM' },
  },
  {
    id: 'Store',
    group: STORAGE,
    label: { de: 'Datenbank', en: 'Database' },
    col: 3,
    row: 1,
    state: 'ok',
    value: 126,
    max: 200,
    unit: { de: 'GB belegt', en: 'GB used' },
  },
  {
    id: 'Vault',
    group: STORAGE,
    label: { de: 'Sicherung', en: 'Backup' },
    col: 3,
    row: 2,
    state: 'unknown',
    value: null,
    max: null,
    unit: { de: '', en: '' },
  },
];

const EXAMPLE_LINKS: readonly MapLink[] = [
  ['Browser', 'Ingress'],
  ['VPN', 'Relay'],
  ['Identity', 'Session'],
  ['VPN', 'Ingress'],
  ['Ingress', 'Workspace'],
  ['Relay', 'Agents'],
  ['Session', 'Agents'],
  ['Session', 'Metrics'],
  ['Workspace', 'Index'],
  ['Workspace', 'Store'],
  ['Agents', 'Store'],
  ['Metrics', 'Vault'],
];

export type ExampleLanguage = keyof ExampleText;

/** The demo's own network in the interface language. */
export function exampleMap(language: ExampleLanguage): NetworkMap {
  return {
    title: language === 'de' ? 'Beispielnetz' : 'Example network',
    source: 'example',
    nodes: EXAMPLE_NODES.map((node) => ({
      ...node,
      group: node.group[language],
      label: node.label[language],
      unit: node.unit[language],
    })),
    links: EXAMPLE_LINKS,
  };
}

/**
 * The sample file ("Muster"): the example in the snapshot format, read now,
 * with every field a snapshot has.
 */
export function sampleSnapshot(language: ExampleLanguage, now: number): string {
  const map = exampleMap(language);
  const snapshot = {
    version: 1,
    title: map.title,
    observedAt: new Date(now).toISOString(),
    source: 'snapshot',
    nodes: map.nodes.map((node) => ({
      id: node.id,
      group: node.group,
      label: node.label,
      col: node.col,
      row: node.row,
      state: node.state,
      value: node.value,
      max: node.max,
      unit: node.unit,
    })),
    links: map.links,
  };
  return JSON.stringify(snapshot, null, 2);
}
