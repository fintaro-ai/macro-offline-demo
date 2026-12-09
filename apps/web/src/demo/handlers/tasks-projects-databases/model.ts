/**
 * Tables and shared helpers of the tasks, projects, properties, databases,
 * forms, reviews and imports domain. Table names carry the `tpd_` prefix so
 * they never collide with another domain's rows.
 */
import { SYSTEM_PROPERTY_IDS } from '@property/constants';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import type { DemoCtx } from '../../runtime/router';
import {
  DEMO_PEOPLE,
  DEMO_TEAM,
  demoPerson,
  findDemoPerson,
} from '../../seed/world';
import type { DemoStore } from '../../store/store';

export const OWNER = 'tasks-projects-databases';

export const TPD = {
  definitions: 'tpd_property_definitions',
  options: 'tpd_property_options',
  /** One row per entity: its property assignments by definition id. */
  props: 'tpd_entity_properties',
  tasks: 'tpd_tasks',
  initiatives: 'tpd_initiatives',
  savedViews: 'tpd_saved_views',
  templates: 'tpd_task_templates',
  timeEntries: 'tpd_time_entries',
  activity: 'tpd_activity',
  databases: 'tpd_databases',
  dbTables: 'tpd_database_tables',
  dbColumns: 'tpd_database_columns',
  dbViews: 'tpd_database_views',
  dbRows: 'tpd_database_rows',
  dbQueries: 'tpd_database_queries',
  dbWebhooks: 'tpd_database_webhooks',
  forms: 'tpd_forms',
  prs: 'tpd_github_prs',
  importRuns: 'tpd_import_runs',
  importEntities: 'tpd_import_entities',
  slackImports: 'tpd_slack_imports',
} as const;

export const TPD_KV = {
  timer: 'tpd:timer',
  savedViewOrder: 'tpd:saved-view-order',
  notionImport: 'tpd:notion-import',
  workspaceImports: 'tpd:workspace-imports',
  taskCounter: 'tpd:task-counter',
} as const;

export const SYS = SYSTEM_PROPERTY_IDS;

/** The team prefix of task numbers (`ALP-42`), after the active world pack. */
export function taskPrefix(): string {
  return DEMO_TEAM.taskPrefix;
}

export type StoreLike = { store: DemoStore };

export function viewerId(ctx: DemoCtx | DemoGraphqlContext): string {
  if ('viewerId' in ctx) return ctx.viewerId;
  return ctx.store.session.userId ?? DEMO_PEOPLE[0]!.userId;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function personName(userId: string): string {
  return findDemoPerson(userId)?.name ?? userId.replace(/^macro\|/, '');
}

export function personByKey(key: string) {
  const person = demoPerson(key);
  if (!person) throw new Error(`[demo] unknown person ${key}`);
  return person;
}

/** `macro|…` user id for a person key (`lena`, `max`, …). */
export function uid(key: string): string {
  return personByKey(key).userId;
}

/** Local midnight (the viewer's time zone) `days` after `now`'s day, as ISO. */
export function dayAt(now: Date, days: number): string {
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + days
  ).toISOString();
}

/** Rounds a whole-day instant to the nearest local midnight. */
export function snapToMidnight(value: string): string {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return value;
  const date = new Date(time + 12 * 3_600_000);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).toISOString();
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asArray<T>(value: T | readonly T[] | null | undefined): T[] {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? [...value] : [value as T];
}

/** Whether the viewer marked an entity a favorite (the Drive domain's table). */
export function isFavorite(
  store: DemoStore,
  viewer: string,
  type: string,
  id: string
): boolean {
  return Boolean(store.table('drive_favorites').get(`${viewer}|${type}|${id}`));
}
