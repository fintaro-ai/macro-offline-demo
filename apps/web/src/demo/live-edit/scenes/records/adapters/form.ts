/**
 * Live editing of a form (kind `form`): an agent builds the questionnaire in
 * the form builder the visitor has open.
 *
 * A form is a layout (sections and questions) over one database table, a
 * question being a column. The agent writes both the way the app does:
 *
 * - a column goes through `applyOps` of the demo's database handler, the call
 *   the grid takes, so the builder learns of it like of any schema change;
 * - the layout goes through the form's shared document (the sync room under
 *   the form's id): the agent keeps its own copy of the room's document, makes
 *   the change with the layout's own `applyLayout`, and sends the update
 *   through the room like an editor's, so the open builder merges it like a
 *   second person's edit. No request leaves the page.
 *
 * Ops (the adapter's own):
 *
 * - `{ kind: 'question', key, type, name, required?, widget? }` adds a
 *   question: the column named `name` (a `LiveText`), then its place in the
 *   layout. `type` is a `FormQuestionType` (`form-doc.ts`).
 * - `{ kind: 'option', key, option: { key, label } }` adds one choice to a
 *   question that has choices.
 * - `{ kind: 'required', key, value? }` marks the question (not) required.
 * - `{ kind: 'publish' }` writes the layout into the form, so Preview and the
 *   respond page show it.
 * - `insert` / `delete` on `help:<key>` (the question's help text),
 *   `section:title` and `section:description`: typed text.
 *
 * The cursor is a box over the question or section written last.
 */
import {
  applyLayout,
  type CollaborativeLayout,
  readLayout,
} from '@macro-inc/collaboration/forms/layout';
import type { LoroDoc } from 'loro-crdt';
import { seedPeerId } from '../../../../handlers/documents-editors/content/markdown-loro';
import {
  dropRoom,
  openRoom,
  type SyncRoom,
} from '../../../../handlers/documents-editors/sync/rooms';
import { applyOps } from '../../../../handlers/tasks-projects-databases/databases';
import { DB } from '../../../../handlers/tasks-projects-databases/databases-model';
import {
  type FormRow,
  formsTable,
  publishLayout,
} from '../../../../handlers/tasks-projects-databases/forms';
import { getDemoStore } from '../../../../store/current';
import { ids } from '../../../../store/ids';
import type { DemoStore } from '../../../../store/store';
import { routeIsShown, showRoute, waitFor } from '../../../adapters/dom';
import { flashRects } from '../../../adapters/flash';
import { AGENT_PALETTES } from '../../../presence-model';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  isDeleteOp,
  isInsertOp,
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
import { createFollower, type Follower } from './follow';
import {
  addQuestion,
  FORM_QUESTION_TYPES,
  type FormQuestionType,
  findQuestion,
  isFormQuestionType,
  patchQuestion,
  patchSection,
  typedText,
} from './form-doc';

/** The typed targets besides `help:<key>`. */
export const FORM_SECTION_TITLE = 'section:title';
export const FORM_SECTION_DESCRIPTION = 'section:description';

/** The typed target of a question's help text. */
export function helpTarget(key: string): string {
  return `help:${key}`;
}

/** What the scene file tells the adapter about its form. */
export type FormSceneInfo = {
  /** What the form's answers table is called. */
  tableName: LiveText;
};

const sceneInfo = new Map<string, FormSceneInfo>();

/** A form scene says how its answers table is called; called once by the scene file. */
export function registerFormScene(fileId: string, info: FormSceneInfo): void {
  sceneInfo.set(fileId, info);
}

/** Every id of a scene's form, derived from the id of its file. */
export function formIds(fileId: string) {
  const databaseId = ids.uuid(`${fileId}:database`);
  return {
    form: fileId,
    databaseId,
    database: dbIds(databaseId),
    section: ids.uuid(`${fileId}:section`),
    question: (key: string): string => ids.uuid(`${fileId}:question:${key}`),
  };
}

type QuestionOp = {
  key: string;
  type: FormQuestionType;
  name: LiveText;
  required?: boolean;
  widget?: string | null;
};

/** The window box of an element of the open builder. */
export function builderRect(
  selector: string,
  root: ParentNode = document
): Rect | undefined {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) return undefined;
  const box = element.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return undefined;
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

export type FormAdapterDeps = {
  store: () => DemoStore;
  /** A short pause after a schema change, so the builder knows the column before the question. */
  settle: (ms: number, signal: AbortSignal) => Promise<void>;
  rect: (selector: string) => Rect | undefined;
  /** The element of the question or section on screen, which the page follows. */
  element?: (selector: string) => Element | undefined;
};

const realDeps: FormAdapterDeps = {
  store: getDemoStore,
  settle: (ms, signal) =>
    new Promise((resolve) => {
      if (signal.aborted) return resolve();
      const timer = setTimeout(resolve, ms);
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    }),
  rect: (selector) => builderRect(selector),
  element: (selector) => document.querySelector(selector) ?? undefined,
};

/** How long the builder gets to learn a new column. */
const SCHEMA_SETTLE_MS = 600;

/** One agent's copy of the form's layout document. */
type Held = { doc: LoroDoc; peer: bigint };

function accountOf(agent: AgentSpec): string {
  return agent.userId ?? `macro|${agent.id}@agents.demo.invalid`;
}

class FormAdapter implements EditorAdapter {
  readonly kind = 'form' as const;
  private file: LiveFileRef | undefined;
  private locale: LiveLocale = 'de';
  private held = new Map<string, Held>();
  /** The text typed so far by target. */
  private texts = new Map<string, string>();
  private shown = new Set<string>();
  private follower: Follower | undefined;

  constructor(private readonly deps: FormAdapterDeps) {}

  /** Scrolls the builder so the question or section being written stays in view. */
  private follow(selector: string): void {
    this.follower?.follow(this.deps.element?.(selector));
  }

  private get fid() {
    return formIds(this.file?.id ?? '');
  }

  private make(file: LiveFileRef, locale: LiveLocale): void {
    this.file = file;
    this.locale = locale;
    this.held.clear();
    this.texts.clear();
    const store = this.deps.store();
    const fids = formIds(file.id);
    formsTable(store).remove(fids.form);
    removeDatabase(store, fids.databaseId);
    dropRoom(store, fids.form);
    const info = sceneInfo.get(file.id);
    insertDatabaseShell(store, {
      databaseId: fids.databaseId,
      tableId: fids.database.table,
      name: pickText(file.name, locale),
      tableName: info ? pickText(info.tableName, locale) : '',
      fileId: fids.databaseId,
    });
    const now = new Date().toISOString();
    const form: FormRow = {
      id: fids.form,
      databaseId: fids.databaseId,
      tableId: fids.database.table,
      name: pickText(file.name, locale),
      description: '',
      ownerId: viewerOf(store),
      anonymous: true,
      audience: 'members',
      closesAt: null,
      confirmationMessage: '',
      status: 'open',
      responsesVisible: true,
      tallyVisible: true,
      accentColor: null,
      isHiddenInDrive: false,
      respondentColumnId: null,
      submittedColumnId: null,
      sections: [
        {
          id: fids.section,
          kind: 'questions',
          title: '',
          description: '',
          questions: [],
        },
      ],
      responses: [],
      createdAt: now,
      updatedAt: now,
      trashedAt: null,
    };
    formsTable(store).insert(form);
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.make(file, env.locale);
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    const route = file.route({ touch: env.touch });
    if (routeIsShown(route)) {
      // The builder of an earlier run: leave and come back, so it loads the new form.
      location.hash = '#/home';
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    this.follower?.dispose();
    this.follower = createFollower(env);
    showRoute(route);
    await waitFor(() => document.querySelector('[data-form-section]'), {
      signal: env.signal,
      timeoutMs: 30_000,
    });
  }

  /** This agent's copy, brought up to date with the room. */
  private copyFor(room: SyncRoom, agent: AgentSpec): Held {
    let held = this.held.get(agent.id);
    if (!held) {
      const doc = room.doc.fork();
      const peer = seedPeerId(`live:${this.fid.form}`, accountOf(agent));
      doc.setPeerId(peer);
      held = { doc, peer };
      this.held.set(agent.id, held);
    }
    let news: Uint8Array;
    try {
      news = room.doc.export({ mode: 'update', from: held.doc.oplogVersion() });
    } catch {
      news = room.doc.export({ mode: 'update' });
    }
    held.doc.import(news);
    return held;
  }

  /**
   * Changes the layout as `agent` on its own copy and sends the result through
   * the room. False when the room is not ready, the visitor removed what the
   * change is about (`change` returns undefined), or the room refused it.
   */
  private async writeLayout(
    agent: AgentSpec,
    change: (layout: CollaborativeLayout) => CollaborativeLayout | undefined
  ): Promise<boolean> {
    const room = await openRoom(this.fid.form, this.deps.store());
    if (!room.initialized) return false;
    const held = this.copyFor(room, agent);
    let before: CollaborativeLayout;
    try {
      before = readLayout(held.doc);
    } catch {
      return false;
    }
    const next = change(before);
    if (!next) return false;
    const version = held.doc.oplogVersion();
    applyLayout(held.doc, before, next);
    held.doc.commit();
    const update = held.doc.export({ mode: 'update', from: version });
    room.registerPeer(held.peer, accountOf(agent));
    if (!room.applyUpdates([update], accountOf(agent))) return false;
    room.broadcastUpdates(undefined, [update]);
    return true;
  }

  private runOps(ops: Record<string, unknown>[]): boolean {
    const store = this.deps.store();
    const database = DB.databases(store).get(this.fid.databaseId);
    // The visitor deleted the form's database: nothing to write into.
    if (!database) return false;
    applyOps(store, database, viewerOf(store), ops);
    return true;
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    if (!this.file) throw new Error('live-edit form: not prepared');
    if (isInsertOp(op) || isDeleteOp(op)) {
      await this.type(op, agent, env);
      return;
    }
    switch (op.kind) {
      case 'question':
        await this.addQuestion(op as unknown as QuestionOp, agent, env);
        return;
      case 'option': {
        const key = String(op.key);
        const option = op.option as { key: string; label: LiveText };
        const column = this.fid.database.column(key);
        if (!DB.columns(this.deps.store()).get(column)) return;
        this.runOps([
          {
            kind: 'column',
            table: this.fid.database.table,
            column,
            change: {
              kind: 'add_options',
              options: [
                {
                  id: this.fid.database.option(key, option.key),
                  label: pickText(option.label, this.locale),
                },
              ],
            },
          },
        ]);
        this.showQuestion(agent, key, env);
        return;
      }
      case 'required': {
        const key = String(op.key);
        const required = op.value !== false;
        const done = await this.writeLayout(agent, (layout) =>
          patchQuestion(layout, this.fid.question(key), { required })
        );
        if (done) this.showQuestion(agent, key, env);
        return;
      }
      case 'publish': {
        const store = this.deps.store();
        const form = formsTable(store).get(this.fid.form);
        if (form) await publishLayout(store, form, viewerOf(store));
        return;
      }
      default:
        throw new Error(`live-edit form: unknown op "${op.kind}"`);
    }
  }

  private async addQuestion(
    spec: QuestionOp,
    agent: AgentSpec,
    env: AdapterEnv
  ): Promise<void> {
    if (!isFormQuestionType(spec.type)) {
      throw new Error(`live-edit form: unknown question type "${spec.type}"`);
    }
    const type = FORM_QUESTION_TYPES[spec.type];
    const column = this.fid.database.column(spec.key);
    const store = this.deps.store();
    if (!DB.columns(store).get(column)) {
      const written = this.runOps([
        {
          kind: 'column',
          table: this.fid.database.table,
          column,
          change: {
            kind: 'create',
            definition: {
              source: 'new',
              name: pickText(spec.name, this.locale),
              type: { ...type.column },
            },
          },
        },
      ]);
      if (!written) return;
      // The builder reads the new column before the question that asks it.
      await this.deps.settle(SCHEMA_SETTLE_MS, env.signal);
      if (env.signal.aborted) return;
    }
    const questionId = this.fid.question(spec.key);
    const done = await this.writeLayout(agent, (layout) =>
      addQuestion(layout, this.fid.section, {
        id: questionId,
        column,
        helpText: '',
        required: Boolean(spec.required),
        widget: spec.widget === undefined ? type.widget : spec.widget,
      })
    );
    if (done) this.showQuestion(agent, spec.key, env);
  }

  private async type(
    op: EditOp,
    agent: AgentSpec,
    env: AdapterEnv
  ): Promise<void> {
    if (!isInsertOp(op) && !isDeleteOp(op)) return;
    const target = op.target;
    const next = typedText(
      this.texts.get(target) ?? '',
      isInsertOp(op) ? { insert: op.text } : { remove: op.count }
    );
    let done: boolean;
    if (target === FORM_SECTION_TITLE || target === FORM_SECTION_DESCRIPTION) {
      const field = target === FORM_SECTION_TITLE ? 'title' : 'description';
      done = await this.writeLayout(agent, (layout) =>
        patchSection(layout, this.fid.section, { [field]: next })
      );
      this.texts.set(target, next);
      if (done) this.showSection(agent, env);
      return;
    }
    if (target.startsWith('help:')) {
      const key = target.slice('help:'.length);
      done = await this.writeLayout(agent, (layout) =>
        patchQuestion(layout, this.fid.question(key), { helpText: next })
      );
      this.texts.set(target, next);
      if (done) this.showQuestion(agent, key, env);
      return;
    }
    throw new Error(`live-edit form: unknown target "${target}"`);
  }

  private place(agent: AgentSpec, env: AdapterEnv, selector: string): void {
    this.shown.add(agent.id);
    env.overlay.place(agent.id, {
      kind: 'box',
      rects: () => {
        const found = this.deps.rect(selector);
        return found ? [found] : [];
      },
    });
  }

  private showQuestion(agent: AgentSpec, key: string, env: AdapterEnv): void {
    const selector = `[data-form-question="${this.fid.question(key)}"]`;
    this.place(agent, env, selector);
    this.flashWhenShown(agent, selector, env);
  }

  private showSection(agent: AgentSpec, env: AdapterEnv): void {
    const selector = `[data-form-section="${this.fid.section}"]`;
    this.place(agent, env, selector);
    this.follow(selector);
  }

  /** The builder draws the question a moment after the write: wait for it, then flash. */
  private flashWhenShown(
    agent: AgentSpec,
    selector: string,
    env: AdapterEnv
  ): void {
    const color = AGENT_PALETTES[agent.color].solid;
    let tries = 0;
    const attempt = () => {
      if (env.signal.aborted || tries > 15) return;
      tries += 1;
      const rect = this.deps.rect(selector);
      if (rect) {
        this.follow(selector);
        flashRects([rect], color);
      } else setTimeout(attempt, 100);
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
    if (position.target.startsWith('help:')) {
      this.showQuestion(agent, position.target.slice('help:'.length), env);
    } else if (position.target.startsWith('section:')) {
      this.showSection(agent, env);
    } else {
      this.showQuestion(agent, position.target, env);
    }
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.make(file, env.locale);
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
    this.follower?.dispose();
    this.follower = undefined;
  }
}

/** The one adapter of the form kind. */
export function createFormAdapter(
  deps: FormAdapterDeps = realDeps
): EditorAdapter {
  return new FormAdapter(deps);
}

export { findQuestion };
