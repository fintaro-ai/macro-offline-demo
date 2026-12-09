/**
 * The agent team's cover mail as a small editor adapter: a Mail draft that
 * appears in the viewer's Drafts when the agent starts it and grows there while
 * she types. It writes the same mailbox rows the app's own composer would
 * (`saveDraft` of `handlers/email/ops.ts`) and tells open lists with
 * `refresh_email`, as the real backend does. Nothing here ever sends: there is
 * no `submitSend`, so no send row and no scripted reply exist for this draft.
 *
 * Ops (besides the typed text of `subject` and `body`):
 *
 * - `{ kind: 'mail-to', email, name? }` starts the draft with a recipient.
 *
 * The draft is never opened in the composer (it keeps its own local state and
 * would fight the writes); the visitor watches its row in Drafts, whose
 * subject and snippet follow the text. Its ids are deterministic, so a second
 * run replaces the draft instead of adding another.
 */
import { entityIdSelector } from '@app/lib/core/dom-selectors';
import {
  emailTables,
  escapeHtml,
  primaryLink,
} from '../../../handlers/email/model';
import {
  emitRefreshEmail,
  encodeBase64Url,
  saveDraft,
} from '../../../handlers/email/ops';
import type { DemoStore } from '../../../store/store';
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
} from '../../types';
import { MAIL_DRAFT_ID, MAIL_THREAD_ID } from './team-parts';

/** What the adapter needs of the page and the demo; tests stand in for it. */
export type MailDraftDeps = {
  store(): DemoStore;
  /** After a write: the draft threads that changed, for the open Drafts list. */
  onWritten?(store: DemoStore, threadIds: readonly string[]): void;
  showRoute(route: string): void;
  /** The box of the thread's Drafts row, while the list shows it. */
  rowRect(threadId: string): Rect | undefined;
  /** Resolves when the row is on screen; rejects on abort or timeout. */
  rowShown(threadId: string, signal: AbortSignal): Promise<void>;
  /** Quiet time before buffered text is written, ms. */
  flushMs?: number;
};

type Field = 'subject' | 'body';

const FIELDS: readonly string[] = ['subject', 'body'];
const DEFAULT_FLUSH_MS = 350;
const WORD_END = /[\s.,;:!?)]$/;
const MIN_GAP_MS = 180;

function paragraphs(text: string): string {
  return text
    .split('\n')
    .map((line) => (line === '' ? '<p><br></p>' : `<p>${escapeHtml(line)}</p>`))
    .join('');
}

/** The Drafts row's box on the page, found by the thread id the row carries. */
export function domRowRect(threadId: string): Rect | undefined {
  const rows = document.querySelectorAll<HTMLElement>(
    entityIdSelector(threadId)
  );
  for (const row of rows) {
    const box = row.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) {
      return {
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
      };
    }
  }
  return undefined;
}

class MailDraftAdapter implements EditorAdapter {
  readonly kind = 'email' as const;
  private subject = '';
  private body = '';
  private to: { email: string; name: string } | undefined;
  private created = false;
  private dirty = false;
  /** The visitor discarded or sent the draft: it is not written again. */
  private gone = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastFlush = Number.NEGATIVE_INFINITY;
  private shown = new Set<string>();

  constructor(private readonly deps: MailDraftDeps) {}

  private store(): DemoStore {
    return this.deps.store();
  }

  /** Takes the draft and its thread out of the mailbox (deterministic ids). */
  private purge(): void {
    this.stopTimer();
    const tables = emailTables(this.store());
    const message = tables.messages.get(MAIL_DRAFT_ID);
    const thread = tables.threads.get(MAIL_THREAD_ID);
    const links = new Set<string>();
    if (message) links.add(message.linkId);
    if (thread) links.add(thread.linkId);
    tables.messages.remove(MAIL_DRAFT_ID);
    for (const upload of tables.uploads.list(
      (row) => row.draftId === MAIL_DRAFT_ID
    )) {
      tables.uploads.remove(upload.id);
    }
    for (const send of tables.sends.list(
      (row) => row.messageId === MAIL_DRAFT_ID
    )) {
      tables.sends.remove(send.id);
    }
    tables.threads.remove(MAIL_THREAD_ID);
    tables.reminders.remove(MAIL_THREAD_ID);
    for (const link of links) emitRefreshEmail('delete_message', link);
    if (links.size > 0) this.deps.onWritten?.(this.store(), [MAIL_THREAD_ID]);
  }

  private clearText(): void {
    this.subject = '';
    this.body = '';
    this.to = undefined;
    this.created = false;
    this.dirty = false;
    this.gone = false;
  }

  async prepare(_file: LiveFileRef, _env: AdapterEnv): Promise<void> {
    this.clearText();
    this.purge();
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.deps.showRoute(file.route({ touch: env.touch }));
    // The draft may not exist yet: a visitor who jumps early sees the list.
    if (!this.created) return;
    await this.deps.rowShown(MAIL_THREAD_ID, env.signal);
  }

  apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): void {
    if (this.gone) return;
    if (op.kind === 'mail-to') {
      const email = typeof op.email === 'string' ? op.email : '';
      if (!email) return;
      this.to = {
        email,
        name: typeof op.name === 'string' ? op.name : email,
      };
      this.touch(true);
      this.showCursor(agent, env);
      return;
    }
    if (isInsertOp(op) && FIELDS.includes(op.target)) {
      const field = op.target as Field;
      this[field] += op.text;
      this.touch(WORD_END.test(op.text));
      this.showCursor(agent, env);
      return;
    }
    if (isDeleteOp(op) && FIELDS.includes(op.target)) {
      const field = op.target as Field;
      this[field] = this[field].slice(
        0,
        Math.max(0, this[field].length - op.count)
      );
      this.touch(false);
    }
  }

  /** A box around the draft's row in Drafts, looked up again as the list moves. */
  private showCursor(agent: AgentSpec, env: AdapterEnv): void {
    if (this.shown.has(agent.id) || !this.created) return;
    this.shown.add(agent.id);
    env.overlay.place(agent.id, {
      kind: 'box',
      rects: () => {
        const rect = this.deps.rowRect(MAIL_THREAD_ID);
        return rect ? [rect] : [];
      },
    });
  }

  presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): void {
    if (position) return;
    this.shown.delete(agent.id);
    env.overlay.place(agent.id, undefined);
  }

  private stopTimer(): void {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Marks the draft changed: written at once at a word's end, else after a quiet moment. */
  private touch(urgent: boolean): void {
    this.dirty = true;
    if (urgent && Date.now() - this.lastFlush >= MIN_GAP_MS) {
      this.flush();
      return;
    }
    if (this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.flush();
    }, this.deps.flushMs ?? DEFAULT_FLUSH_MS);
  }

  /** Writes the draft as it stands. The visitor having sent or discarded it ends the writing. */
  private flush(): void {
    this.stopTimer();
    if (!this.dirty || this.gone) return;
    const store = this.store();
    const viewerId = store.session.userId;
    const link = viewerId ? primaryLink(store, viewerId) : undefined;
    if (!viewerId || !link) {
      this.gone = true;
      return;
    }
    const existing = emailTables(store).messages.get(MAIL_DRAFT_ID);
    if ((this.created && !existing) || (existing && !existing.isDraft)) {
      this.gone = true;
      return;
    }
    const body = this.body;
    saveDraft(store, viewerId, {
      draftId: MAIL_DRAFT_ID,
      threadDbId: MAIL_THREAD_ID,
      linkId: link.id,
      subject: this.subject,
      to: this.to ? [this.to] : [],
      bodyText: body,
      bodyHtml: encodeBase64Url(paragraphs(body)),
    });
    this.created = true;
    this.dirty = false;
    this.lastFlush = Date.now();
    emitRefreshEmail('upsert_message', link.id);
    this.deps.onWritten?.(store, [MAIL_THREAD_ID]);
  }

  async reset(): Promise<void> {
    this.clearText();
    this.purge();
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    this.flush();
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
  }
}

/** The mail adapter over the given dependencies. */
export function createMailDraftAdapter(deps: MailDraftDeps): EditorAdapter {
  return new MailDraftAdapter(deps);
}
