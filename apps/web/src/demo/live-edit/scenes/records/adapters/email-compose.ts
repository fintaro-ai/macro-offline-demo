/**
 * Live editing of the mail composer (kind `email`, the generic adapter the
 * lead-hunt adapter wraps).
 *
 * The agent writes into the app's own "New email" composer: the recipient
 * field, the subject and the body, as if typed, and never sends. The fields
 * are the page's own: the subject input and the recipient input get their
 * value the way the browser sets one (native setter plus an `input` event, no
 * key event, no focus), and the body is the page's Lexical editor, changed at
 * its end (`lexical-compose.ts`). The composer's own autosave stores the
 * draft in the viewer's Drafts; the next run removes the scene's earlier
 * drafts. Nothing here calls the send path.
 *
 * Targets: `mail:to` (an address ending in a comma becomes a recipient chip,
 * which is how the field commits typed addresses), `mail:subject`,
 * `mail:body`; `insert` / `delete` on them. `{ kind: 'field-done', target }`
 * says a field is finished: on a phone the subject field folds into a one-line
 * summary after its first character, so there its text is written at once, at
 * this op.
 */
import { t } from '@app/lib/i18n';
import { emailTables } from '../../../../handlers/email/model';
import { emitRefreshEmail } from '../../../../handlers/email/ops';
import { getDemoStore } from '../../../../store/current';
import type { DemoStore } from '../../../../store/store';
import {
  caretRectAtEnd,
  editorRoots,
  routeIsShown,
  showRoute,
  waitFor,
} from '../../../adapters/dom';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  isDeleteOp,
  isInsertOp,
  type LiveFileRef,
  type PresencePosition,
  type Rect,
} from '../../../types';
import {
  appendToComposer,
  clearComposer,
  composerText,
  lexicalEditorOf,
  trimComposer,
} from './lexical-compose';

export const MAIL_TO = 'mail:to';
export const MAIL_SUBJECT = 'mail:subject';
export const MAIL_BODY = 'mail:body';

type Field = 'to' | 'subject' | 'body';

function fieldOf(target: string): Field | undefined {
  if (target === MAIL_TO) return 'to';
  if (target === MAIL_SUBJECT) return 'subject';
  if (target === MAIL_BODY) return 'body';
  return undefined;
}

/** The text an address field holds after `typed`, which is emptied once a chip is made. */
export function recipientFieldText(typed: string): {
  value: string;
  committed: boolean;
} {
  const committed = /[,;]\s*$/.test(typed);
  return { value: typed, committed };
}

/** Sets a field's value as the browser does and tells the page, without focus. */
export function setFieldValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string
): void {
  const proto =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(element, value);
  else element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

export type EmailComposeDeps = {
  store: () => DemoStore;
  to: () => HTMLInputElement | undefined;
  subject: () => HTMLInputElement | HTMLTextAreaElement | undefined;
  body: () => HTMLElement | undefined;
};

function visible(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}

const realDeps: EmailComposeDeps = {
  store: getDemoStore,
  to: () =>
    [
      ...document.querySelectorAll<HTMLInputElement>('#email-compose-to-input'),
    ].find(visible),
  subject: () => {
    const label = CSS.escape(t('emailCompose.subject'));
    return [
      ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        `input[aria-label="${label}"], textarea[aria-label="${label}"]`
      ),
    ].find(visible);
  },
  body: () => editorRoots()[0],
};

/** The rect of a field's whole row, for the agent's box. */
function rowRect(element: Element | undefined): Rect | undefined {
  const row = element?.closest('.border-b') ?? element;
  if (!row) return undefined;
  const { left, top, width, height } = row.getBoundingClientRect();
  return width > 0 && height > 0 ? { left, top, width, height } : undefined;
}

/**
 * Removes the drafts an earlier run left (the composer autosaved them):
 * drafts whose subject is one of `subjects`, with their threads. Idempotent.
 */
export function purgeSceneDrafts(
  store: DemoStore,
  subjects: readonly string[]
): number {
  const wanted = new Set(subjects.map((subject) => subject.trim()));
  const tables = emailTables(store);
  const drafts = tables.messages.list(
    (message) => message.isDraft && wanted.has((message.subject ?? '').trim())
  );
  const links = new Set<string>();
  for (const draft of drafts) {
    links.add(draft.linkId);
    tables.messages.remove(draft.id);
    for (const upload of tables.uploads.list(
      (row) => row.draftId === draft.id
    )) {
      tables.uploads.remove(upload.id);
    }
    const left = tables.messages.list(
      (message) => message.threadId === draft.threadId
    );
    if (left.length === 0) {
      tables.threads.remove(draft.threadId);
      tables.reminders.remove(draft.threadId);
    }
  }
  for (const link of links) emitRefreshEmail('delete_message', link);
  return drafts.length;
}

const subjectsByFile = new Map<string, readonly string[]>();

/**
 * Names the subjects a scene's draft can have (one per language), so a next
 * run finds and removes the draft the composer autosaved. A scene calls it
 * once, with its file's id.
 */
export function registerEmailSceneSubjects(
  fileId: string,
  subjects: readonly string[]
): void {
  subjectsByFile.set(fileId, subjects);
}

/** The subjects registered for the scene's file. */
export function sceneSubjects(file: LiveFileRef): readonly string[] {
  return subjectsByFile.get(file.id) ?? [];
}

/** The text of a typed field after one `insert` or `delete`. */
export function editedText(current: string, op: EditOp): string {
  if (isInsertOp(op)) return current + op.text;
  if (isDeleteOp(op)) {
    return current.slice(0, Math.max(0, current.length - op.count));
  }
  return current;
}

class EmailComposeAdapter implements EditorAdapter {
  readonly kind = 'email' as const;
  private shown = new Set<string>();
  /** What the agent has typed into each field. */
  private toText = '';
  private subjectText = '';
  /** On a phone the subject is written at `field-done`. */
  private touch = false;

  constructor(private readonly deps: EmailComposeDeps) {}

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.resetModel();
    this.touch = env.touch;
    purgeSceneDrafts(this.deps.store(), sceneSubjects(file));
  }

  private resetModel(): void {
    this.toText = '';
    this.subjectText = '';
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    const route = file.route({ touch: env.touch });
    if (routeIsShown(route)) {
      // The composer of an earlier run keeps its fields: leave and come back.
      location.hash = '#/home';
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    showRoute(route);
    await waitFor(() => this.deps.subject() && this.deps.body(), {
      signal: env.signal,
      timeoutMs: 30_000,
    });
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    if (op.kind === 'field-done') {
      this.fieldDone(String(op.target));
      this.showCaret(agent, fieldOf(String(op.target)) ?? 'body', env);
      return;
    }
    if (!isInsertOp(op) && !isDeleteOp(op)) {
      throw new Error(`live-edit email: unknown op "${op.kind}"`);
    }
    const field = fieldOf(op.target);
    if (!field)
      throw new Error(`live-edit email: unknown target "${op.target}"`);
    if (field === 'body') await this.writeBody(op);
    else if (field === 'subject') this.writeSubject(op);
    else this.writeTo(op);
    if (!env.signal.aborted) this.showCaret(agent, field, env);
  }

  private writeTo(op: EditOp): void {
    this.toText = editedText(this.toText, op);
    const input = this.deps.to();
    if (!input) return;
    setFieldValue(input, this.toText);
    // The field makes a chip of an address that ends in a comma and clears itself.
    if (recipientFieldText(this.toText).committed) this.toText = '';
  }

  private writeSubject(op: EditOp): void {
    this.subjectText = editedText(this.subjectText, op);
    if (this.touch) return;
    const field = this.deps.subject();
    if (field) setFieldValue(field, this.subjectText);
  }

  private fieldDone(target: string): void {
    if (fieldOf(target) === 'to') {
      // The page focuses the address field on open; leaving it closes the
      // suggestion list, which would otherwise cover the subject row.
      const input = this.deps.to();
      input?.blur();
      // The list closes on a press outside it, which blur alone is not.
      input?.ownerDocument.body.dispatchEvent(
        new (typeof PointerEvent === 'function' ? PointerEvent : MouseEvent)(
          'pointerdown',
          {
            bubbles: true,
            pointerType: 'mouse',
            button: 0,
          }
        )
      );
      return;
    }
    if (fieldOf(target) !== 'subject' || !this.touch) return;
    const field = this.deps.subject();
    if (field) setFieldValue(field, this.subjectText);
  }

  private async writeBody(op: EditOp): Promise<void> {
    const root = this.deps.body();
    const editor = root && lexicalEditorOf(root);
    if (!editor) return;
    if (isInsertOp(op)) await appendToComposer(editor, op.text);
    else if (isDeleteOp(op)) await trimComposer(editor, op.count);
  }

  private showCaret(agent: AgentSpec, field: Field, env: AdapterEnv): void {
    this.shown.add(agent.id);
    if (field === 'body') {
      env.overlay.place(agent.id, {
        kind: 'caret',
        rects: () => {
          const root = this.deps.body();
          const rect = root && caretRectAtEnd(root);
          return rect ? [rect] : [];
        },
      });
      return;
    }
    env.overlay.place(agent.id, {
      kind: 'box',
      rects: () => {
        const rect = rowRect(
          field === 'to' ? this.deps.to() : this.deps.subject()
        );
        return rect ? [rect] : [];
      },
    });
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
    this.showCaret(agent, fieldOf(position.target) ?? 'body', env);
  }

  async reset(file: LiveFileRef, _env: AdapterEnv): Promise<void> {
    this.resetModel();
    purgeSceneDrafts(this.deps.store(), sceneSubjects(file));
    const root = this.deps.body();
    const editor = root && lexicalEditorOf(root);
    if (editor && composerText(editor) !== '') await clearComposer(editor);
    const subject = this.deps.subject();
    if (subject && subject.value !== '') setFieldValue(subject, '');
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
  }
}

/** The generic adapter of the email kind (a composite wraps it for the lead-hunt scenes). */
export function createEmailComposeAdapter(
  deps: EmailComposeDeps = realDeps
): EditorAdapter {
  return new EmailComposeAdapter(deps);
}
