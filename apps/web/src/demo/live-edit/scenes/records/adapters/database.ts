/**
 * Live editing of a database (kind `database`): agents create columns and
 * write rows into the grid the visitor has open.
 *
 * Every write goes through `applyOps` of the demo's database handler, the call
 * the grid's own edits take, so the table version, the change journal and the
 * `database_table_changed` frame behave as in the app and the open grid
 * follows without a reload. Nothing is a second implementation of a database,
 * and no request leaves the page. Two agents may write at once: each op is one
 * `applyOps` call, and a cell of a row that is not there yet is skipped.
 *
 * The scene's database starts with one table and one text column; the agents
 * build the rest. Ops (the adapter's own):
 *
 * - `{ kind: 'rename-column', key, to }` renames a column (`to` is a `LiveText`).
 * - `{ kind: 'column', key, name, type, options? }` creates a column (`type`:
 *   `text`, `number`, `select`, `date`, `boolean`); `options` are
 *   `{ key, label }` for a select.
 * - `{ kind: 'row', row }` adds an empty row number `row` (from 1).
 * - `{ kind: 'cell', row, col, value }` sets a cell: `value` is `{ text }`
 *   (a string or `LiveText`), `{ number }`, `{ option }` (an option key),
 *   `{ date }` or `{ checked }`.
 *
 * The cursor is a box over the cell written last, which also flashes in the
 * agent's colour.
 */
import { applyOps } from '../../../../handlers/tasks-projects-databases/databases';
import { DB } from '../../../../handlers/tasks-projects-databases/databases-model';
import { getDemoStore } from '../../../../store/current';
import type { DemoStore } from '../../../../store/store';
import { routeIsShown, showRoute, waitFor } from '../../../adapters/dom';
import { flashRects } from '../../../adapters/flash';
import { AGENT_PALETTES } from '../../../presence-model';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  type LiveFileRef,
  type LiveLocale,
  type LiveText,
  type PresencePosition,
  pickText,
  type Rect,
} from '../../../types';
import {
  dbIds,
  insertDatabaseShell,
  removeDatabase,
  viewerOf,
} from './db-store';

export type ColumnType = 'text' | 'number' | 'select' | 'date' | 'boolean';

/** A value a scene writes into a cell. */
export type CellValue =
  | { text: LiveText | string }
  | { number: number }
  | { option: string }
  | { date: string }
  | { checked: boolean };

/** What the scene file tells the adapter about its database. */
export type DatabaseSceneInfo = {
  /** The name of the first column's key (the table starts with it). */
  firstColumn: string;
  /** What the first column is called when the table is made. */
  firstColumnName: LiveText;
  tableName: LiveText;
};

const sceneInfo = new Map<string, DatabaseSceneInfo>();

/** A database scene says how its table starts; called once by the scene file. */
export function registerDatabaseScene(
  fileId: string,
  info: DatabaseSceneInfo
): void {
  sceneInfo.set(fileId, info);
}

function infoOf(file: LiveFileRef): DatabaseSceneInfo {
  return (
    sceneInfo.get(file.id) ?? {
      firstColumn: 'name',
      firstColumnName: { de: 'Name', en: 'Name' },
      tableName: { de: 'Tabelle 1', en: 'Table 1' },
    }
  );
}

function textOf(value: LiveText | string, locale: LiveLocale): string {
  return typeof value === 'string' ? value : pickText(value, locale);
}

/** The `applyOps` cell of a scene value, or undefined for a value that fits no cell. */
export function cellOf(
  columnId: string,
  value: CellValue,
  options: { locale: LiveLocale; optionId: (key: string) => string }
): { column: string; value: Record<string, unknown> } | undefined {
  if ('text' in value) {
    return {
      column: columnId,
      value: { type: 'text', value: textOf(value.text, options.locale) },
    };
  }
  if ('number' in value) {
    return { column: columnId, value: { type: 'number', value: value.number } };
  }
  if ('option' in value) {
    return {
      column: columnId,
      value: {
        type: 'options',
        value: [{ id: options.optionId(value.option) }],
      },
    };
  }
  if ('date' in value) {
    return { column: columnId, value: { type: 'date', value: value.date } };
  }
  if ('checked' in value) {
    return {
      column: columnId,
      value: { type: 'boolean', value: value.checked },
    };
  }
  return undefined;
}

type ColumnOp = {
  key: string;
  name: LiveText;
  type: ColumnType;
  options?: { key: string; label: LiveText }[];
};

/** The window box of a grid cell: the data column `index` (from 0) of a row. */
export function gridCellRect(
  rowId: string,
  index: number,
  root: ParentNode = document
): Rect | undefined {
  const row = [
    ...root.querySelectorAll<HTMLElement>('[data-grid-row-id]'),
  ].find((element) => element.dataset.gridRowId === rowId);
  if (!row) return undefined;
  // The first grid column is the row's open button.
  const cell = row.querySelector<HTMLElement>(
    `[data-grid-cell][data-grid-column="${index + 1}"]`
  );
  const box = (cell ?? row).getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return undefined;
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

export type DatabaseAdapterDeps = {
  store: () => DemoStore;
  cellRect: (rowId: string, index: number) => Rect | undefined;
};

const realDeps: DatabaseAdapterDeps = {
  store: getDemoStore,
  cellRect: (rowId, index) => gridCellRect(rowId, index),
};

class DatabaseAdapter implements EditorAdapter {
  readonly kind = 'database' as const;
  private file: LiveFileRef | undefined;
  private locale: LiveLocale = 'de';
  /** Column keys in grid order. */
  private columns: string[] = [];
  private shown = new Set<string>();

  constructor(private readonly deps: DatabaseAdapterDeps) {}

  private get ids() {
    return dbIds(this.file?.id ?? '');
  }

  private make(file: LiveFileRef, locale: LiveLocale): void {
    this.file = file;
    this.locale = locale;
    const store = this.deps.store();
    const info = infoOf(file);
    removeDatabase(store, file.id);
    const dids = dbIds(file.id);
    insertDatabaseShell(store, {
      databaseId: file.id,
      tableId: dids.table,
      name: pickText(file.name, locale),
      tableName: pickText(info.tableName, locale),
      firstColumn: {
        key: info.firstColumn,
        name: pickText(info.firstColumnName, locale),
      },
      fileId: file.id,
    });
    this.columns = [info.firstColumn];
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.make(file, env.locale);
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    const route = file.route({ touch: env.touch });
    if (routeIsShown(route)) {
      // The grid of an earlier run: leave and come back, so it loads the new table.
      location.hash = '#/home';
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    showRoute(route);
    await waitFor(() => document.querySelector('[role="grid"][data-grid]'), {
      signal: env.signal,
      timeoutMs: 30_000,
    });
  }

  private run(ops: Record<string, unknown>[]): void {
    const store = this.deps.store();
    const database = DB.databases(store).get(this.file?.id ?? '');
    // The visitor deleted the database: nothing to write into.
    if (!database) return;
    applyOps(store, database, viewerOf(store), ops);
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    if (!this.file) throw new Error('live-edit database: not prepared');
    const rowId = (n: number) => this.ids.row(n);
    switch (op.kind) {
      case 'rename-column': {
        const key = String(op.key);
        const column = DB.columns(this.deps.store()).get(this.ids.column(key));
        if (!column) return;
        this.run([
          {
            kind: 'column',
            table: this.ids.table,
            column: column.id,
            change: {
              kind: 'rename',
              name: textOf(op.to as LiveText, this.locale),
            },
          },
        ]);
        this.showColumn(agent, env);
        return;
      }
      case 'column': {
        const spec = op as unknown as ColumnOp;
        if (!this.columns.includes(spec.key)) this.columns.push(spec.key);
        const type =
          spec.type === 'select'
            ? { type: 'select', multi: false }
            : { type: spec.type };
        this.run([
          {
            kind: 'column',
            table: this.ids.table,
            column: this.ids.column(spec.key),
            change: {
              kind: 'create',
              definition: {
                source: 'new',
                name: pickText(spec.name, this.locale),
                type,
                ...(spec.options
                  ? {
                      options: spec.options.map((option) => ({
                        id: this.ids.option(spec.key, option.key),
                        label: pickText(option.label, this.locale),
                      })),
                    }
                  : {}),
              },
            },
          },
        ]);
        this.showColumn(agent, env);
        return;
      }
      case 'row': {
        const n = Number(op.row);
        if (DB.rows(this.deps.store()).get(rowId(n))) return;
        this.run([
          {
            kind: 'rows',
            table: this.ids.table,
            change: { kind: 'insert', rows: [[]], ids: [rowId(n)] },
          },
        ]);
        return;
      }
      case 'cell': {
        const n = Number(op.row);
        const key = String(op.col);
        // A row another agent has not made yet is skipped, not invented.
        if (!DB.rows(this.deps.store()).get(rowId(n))) return;
        const cell = cellOf(this.ids.column(key), op.value as CellValue, {
          locale: this.locale,
          optionId: (option) => this.ids.option(key, option),
        });
        if (!cell) return;
        this.run([
          {
            kind: 'rows',
            table: this.ids.table,
            change: {
              kind: 'update',
              changes: { kind: 'uniform', rows: [rowId(n)], cells: [cell] },
            },
          },
        ]);
        this.showCell(agent, n, key, env);
        return;
      }
      default:
        throw new Error(`live-edit database: unknown op "${op.kind}"`);
    }
  }

  private place(
    agent: AgentSpec,
    env: AdapterEnv,
    rect: () => Rect | undefined
  ) {
    this.shown.add(agent.id);
    env.overlay.place(agent.id, {
      kind: 'box',
      rects: () => {
        const found = rect();
        return found ? [found] : [];
      },
    });
  }

  private showColumn(agent: AgentSpec, env: AdapterEnv): void {
    this.place(agent, env, () => {
      const headers = document.querySelectorAll<HTMLElement>(
        '[role="columnheader"]'
      );
      const last = headers[headers.length - 1];
      if (!last) return undefined;
      const box = last.getBoundingClientRect();
      return box.width > 0
        ? { left: box.left, top: box.top, width: box.width, height: box.height }
        : undefined;
    });
  }

  private showCell(
    agent: AgentSpec,
    row: number,
    key: string,
    env: AdapterEnv
  ): void {
    const index = Math.max(0, this.columns.indexOf(key));
    const rowId = this.ids.row(row);
    this.place(agent, env, () => this.deps.cellRect(rowId, index));
    this.flashWhenShown(agent, rowId, index, env);
  }

  /** The grid draws the cell a moment after the write: wait for it, then flash. */
  private flashWhenShown(
    agent: AgentSpec,
    rowId: string,
    index: number,
    env: AdapterEnv
  ): void {
    const color = AGENT_PALETTES[agent.color].solid;
    let tries = 0;
    const attempt = () => {
      if (env.signal.aborted || tries > 15) return;
      tries += 1;
      const rect = this.deps.cellRect(rowId, index);
      if (rect) flashRects([rect], color);
      else setTimeout(attempt, 100);
    };
    attempt();
  }

  presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): void {
    if (!position) {
      this.shown.delete(agent.id);
      env.overlay.place(agent.id, undefined);
      return;
    }
    // `target` is `<row>:<column key>`.
    const [row, key] = position.target.split(':');
    if (row && key) this.showCell(agent, Number(row), key, env);
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.make(file, env.locale);
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
  }
}

/** The one adapter of the database kind. */
export function createDatabaseAdapter(
  deps: DatabaseAdapterDeps = realDeps
): EditorAdapter {
  return new DatabaseAdapter(deps);
}
