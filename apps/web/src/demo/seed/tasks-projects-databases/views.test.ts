import {
  decodeProjectSavedView,
  readProjectSavedView,
} from '@app/features/projects/core/project-saved-view';
import {
  decodeTaskSavedView,
  materializeTaskSavedView,
  readTaskSavedView,
} from '@app/features/tasks-view/filters/task-saved-view';
import { SavedViewsDocument } from '@service-storage/graphql/generated/graphql';
import { print } from 'graphql';
import { beforeAll, describe, expect, it } from 'vitest';
import { executeDemoGraphql } from '../../graphql/executor';
import { loadDemoDomains } from '../../handlers';
import { TPD, TPD_KV } from '../../handlers/tasks-projects-databases/model';
import type { SavedViewRow } from '../../handlers/tasks-projects-databases/saved-views';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { loadDemoSeeds, seedWorld } from '..';
import { PROJECT_VIEWS, savedViewId, TASK_VIEWS } from './views';
import { type StatusCode, TASKS } from './work';

const NOW = new Date('2026-12-07T09:30:00Z');

/** The projects that run now: every one but the finished and the future one. */
const ACTIVE = ['r43', 'exp27', 'iso', 'portal', 'ja26'];

beforeAll(async () => {
  expect(await loadDemoSeeds()).toEqual([]);
  expect(await loadDemoDomains()).toEqual([]);
}, 120_000);

describe.each(['de', 'en'] as const)('seeded saved views in %s', (locale) => {
  // Seeds register in the file's beforeAll, so the world is made after it.
  let world: ReturnType<typeof seedWorld>;
  let rows: SavedViewRow[];
  let viewer: string;
  beforeAll(() => {
    world = seedWorld(locale, NOW);
    rows = Object.values(world.tables[TPD.savedViews] ?? {}) as SavedViewRow[];
    viewer = world.session.userId!;
  });

  it('decode with the app’s own task view schema, unchanged', () => {
    const tasks = rows.filter((row) => row.kind === 'tasks');
    expect(tasks).toHaveLength(TASK_VIEWS.length);
    for (const row of tasks) {
      const decoded = decodeTaskSavedView(row.config);
      expect(decoded.isOk(), row.name).toBe(true);
      // Canonical: what the app would save for the same choices.
      expect(decoded._unsafeUnwrap(), row.name).toEqual(row.config);
      expect(readTaskSavedView(row.config).issues, row.name).toEqual([]);
    }
  });

  it('decode with the app’s own project view schema', () => {
    const projects = rows.filter((row) => row.kind === 'projects');
    expect(projects).toHaveLength(PROJECT_VIEWS.length);
    for (const row of projects) {
      expect(decodeProjectSavedView(row.config).isOk(), row.name).toBe(true);
      expect(readProjectSavedView(row.config).issues, row.name).toEqual([]);
    }
  });

  it('open Release 4.3 as a board of every status', () => {
    const row = rows.find(
      (view) => view.id === savedViewId({ ids }, 'r43-kanban')
    )!;
    expect(row.name).toBe('Release 4.3 – Kanban');
    const view = materializeTaskSavedView(
      decodeTaskSavedView(row.config)._unsafeUnwrap()
    );
    expect(view.layout).toBe('board');
    expect(view.groupBy).toBe('status');
    expect(view.facets.status).toEqual([]);
    expect(view.facets.project).toEqual([ids.uuid('tpd:project:r43')]);
  });

  it('are listed in their order and shared with the team', async () => {
    const store = new DemoStore(locale);
    await store.load({
      locale,
      version: world.version,
      seed: () => world,
      hooks: [],
    });
    setDemoStore(store);
    for (const [kind, seeds] of [
      ['tasks', TASK_VIEWS],
      ['projects', PROJECT_VIEWS],
    ] as const) {
      const order = seeds.map((view) => savedViewId({ ids }, view.key));
      expect(world.kv[`${TPD_KV.savedViewOrder}:${viewer}:${kind}`]).toEqual(
        order
      );
      const result = await executeDemoGraphql({
        query: print(SavedViewsDocument),
        variables: { kind, first: 50, after: null },
      });
      expect(result.errors).toBeUndefined();
      const page = (
        result.data as {
          user: {
            savedViews: { nodes: { id: string; sharedTeamId: string }[] };
          };
        }
      ).user.savedViews;
      expect(page.nodes.map((node) => node.id)).toEqual(order);
      expect(page.nodes.every((node) => node.sharedTeamId)).toBe(true);
    }
  });
});

describe('the tasks behind the boards and the timeline', () => {
  const all: StatusCode[] = ['b', 'p', 'r', 'd', 'x'];

  it('cover every status in Release 4.3', () => {
    const statuses = new Set(
      TASKS.filter((task) => task.project === 'r43').map((task) => task.s)
    );
    expect([...statuses].sort()).toEqual([...all].sort());
  });

  it('give each active project urgent, overdue, due-today and finished work', () => {
    for (const project of ACTIVE) {
      const tasks = TASKS.filter((task) => task.project === project);
      const open = tasks.filter((task) => 'bpr'.includes(task.s));
      expect(
        open.some((task) => task.p === 'u'),
        project
      ).toBe(true);
      expect(
        open.some((task) => (task.due ?? 0) < 0),
        project
      ).toBe(true);
      expect(
        open.some((task) => task.due === 0),
        project
      ).toBe(true);
      expect(
        tasks.filter((task) => task.s === 'd').length,
        project
      ).toBeGreaterThanOrEqual(3);
      expect(
        tasks.some((task) => task.s === 'x'),
        project
      ).toBe(true);
      expect(
        new Set(tasks.flatMap((task) => task.a)).size,
        project
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('start every open task before it is due', () => {
    for (const task of TASKS.filter((row) => 'bpr'.includes(row.s))) {
      expect(task.start, task.key).toBeDefined();
      expect(task.start!, task.key).toBeLessThanOrEqual(task.due!);
    }
  });

  it('nest subtasks of mixed statuses under existing parents', () => {
    const parents = new Map<string, Set<StatusCode>>();
    for (const task of TASKS.filter((row) => row.parent)) {
      expect(
        TASKS.some((row) => row.key === task.parent),
        task.key
      ).toBe(true);
      const statuses = parents.get(task.parent!) ?? new Set();
      statuses.add(task.s);
      parents.set(task.parent!, statuses);
    }
    const mixed = [...parents.values()].filter((set) => set.size >= 2);
    expect(mixed.length).toBeGreaterThanOrEqual(4);
  });
});
