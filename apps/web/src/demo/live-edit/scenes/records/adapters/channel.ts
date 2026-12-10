/**
 * Live editing of a channel's message box (kind `channel`).
 *
 * The scene's own private channel holds one message from a colleague (the
 * request the agent answers) and an empty composer. The agent types its
 * message into the real composer: the page's Lexical editor is found from the
 * DOM and changed at its end (`lexical-compose.ts`), so the text appears as if
 * typed, with no key event, no focus change and no request. The message is
 * never posted: the visitor decides, with the composer's own send button.
 * Pressing send by hand posts it as the visitor; the next run takes that
 * message out again.
 *
 * Ops: `insert` / `delete` (typed text) on the target `message`. A newline in
 * the typed text starts a paragraph.
 */

import { publish } from '../../../../graphql/pubsub';
import { createChannel } from '../../../../handlers/channels-calls-notifications/channels';
import {
  apiMessage,
  emitMessageEvent,
} from '../../../../handlers/channels-calls-notifications/messages';
import {
  type ChannelRow,
  commsTables,
  type MessageRow,
  nowIso,
  viewerId,
} from '../../../../handlers/channels-calls-notifications/model';
import { DEMO_PEOPLE } from '../../../../seed/world';
import { getDemoStore } from '../../../../store/current';
import { ids } from '../../../../store/ids';
import type { DemoStore } from '../../../../store/store';
import {
  findSoupEntities,
  soupPatchesFor,
} from '../../../../variants/soup-patches';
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
  pickText,
} from '../../../types';
import {
  appendToComposer,
  clearComposer,
  composerText,
  lexicalEditorOf,
  trimComposer,
} from './lexical-compose';

/** The target the scene types into. */
export const CHANNEL_MESSAGE_TARGET = 'message';

/** The id of the colleague's request in the scene's channel. */
export function channelRequestId(channelId: string): string {
  return ids.uuid(`live-edit:channel-request:${channelId}`);
}

/**
 * Every rich-text editor of the page, the laid-out ones first. A phone shows
 * the channel's box as a collapsed pill whose editor has no size, so unlike
 * `editorRoots` this keeps editors without one.
 */
function composerRoots(): HTMLElement[] {
  const laidOut = editorRoots();
  const rest = [
    ...document.querySelectorAll<HTMLElement>('[data-lexical-editor="true"]'),
  ].filter((root) => !laidOut.includes(root));
  return [...laidOut, ...rest];
}

/**
 * The composer of the open channel: the message box whose name starts
 * "Type @ to share with" (translated in the interface language: "Tippen Sie
 * @, um mit ..."), else the lowest rich-text editor on screen.
 */
export function findChannelComposer(
  roots: () => HTMLElement[] = composerRoots
): HTMLElement | undefined {
  const all = roots();
  const named = all.find((root) =>
    /^(Type|Tippen Sie) @/i.test(root.getAttribute('aria-label') ?? '')
  );
  if (named) return named;
  return [...all].sort(
    (a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top
  )[0];
}

export type ChannelAdapterDeps = {
  store: () => DemoStore;
  /** The message box on screen, if any. */
  findComposer: () => HTMLElement | undefined;
  /** Whether the page shows `text` (the request above the box). */
  pageShows?: (text: string) => boolean;
  /**
   * Opens the box when a phone shows it as a one-line pill (which can only
   * show the first line of a draft). True when it was opened.
   */
  expand?: (root: HTMLElement) => boolean;
};

/** Whether the element has a box on screen. */
function laidOut(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}

/**
 * On a phone the message box rests as a one-line pill showing the first line
 * of the draft. A tap opens the real box (the pill's own button, which the
 * page opens on a click; a script's click is not the visitor's input, so the
 * agent is not paused). The box then grows with the text, as a person's does.
 */
export function expandCollapsedComposer(root: HTMLElement): boolean {
  if (laidOut(root)) return false;
  for (
    let node: HTMLElement | null = root.parentElement;
    node;
    node = node.parentElement
  ) {
    const pill = node.querySelector<HTMLElement>(
      '[data-collapsed-input-preview]'
    );
    if (!pill) continue;
    if (!laidOut(pill)) return false;
    pill.click();
    return true;
  }
  return false;
}

function documentShows(text: string): boolean {
  return document.body.textContent?.includes(text) ?? false;
}

const realDeps: ChannelAdapterDeps = {
  store: getDemoStore,
  findComposer: () => findChannelComposer(),
  pageShows: documentShows,
  expand: expandCollapsedComposer,
};

/** Keeps the end of a long message in view, as typing does. */
export function scrollToEnd(root: HTMLElement): void {
  for (let node: HTMLElement | null = root; node; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight + 1) {
      const overflow = getComputedStyle(node).overflowY;
      if (overflow === 'auto' || overflow === 'scroll') {
        node.scrollTop = node.scrollHeight;
        return;
      }
    }
  }
}

/** The colleagues who share the channel: the cast without the viewer. */
function colleaguesOf(viewer: string): string[] {
  return DEMO_PEOPLE.filter((person) => person.userId !== viewer)
    .slice(0, 3)
    .map((person) => person.userId);
}

/**
 * Tells the open app about the channel, as the server's `soupUpdates` push
 * would: the channel directory (which names the header, the sidebar list and
 * the phone's channel list) learns a channel only from such a patch, so a
 * channel made straight in the store would show as "New Channel" or not at
 * all until the next reload.
 */
export function publishChannelPatch(store: DemoStore, channelId: string): void {
  const patches = soupPatchesFor(
    [channelId],
    findSoupEntities(store, [channelId]),
    new Map()
  );
  if (patches.length > 0) publish('soupUpdates', patches);
}

/**
 * Makes the channel and its request exist, and takes out whatever an earlier
 * run left (a message the visitor sent). Idempotent.
 */
export function ensureChannel(
  store: DemoStore,
  file: LiveFileRef,
  locale: 'de' | 'en'
): ChannelRow {
  const viewer = viewerId(store);
  const tables = commsTables(store);
  const name = pickText(file.name, locale);
  const colleagues = colleaguesOf(viewer);
  let channel = tables.channels.get(file.id);
  if (!channel) {
    channel = createChannel(store, {
      id: file.id,
      ownerId: viewer,
      channelType: 'private',
      name,
      participants: colleagues,
    });
  } else {
    const patch: Partial<ChannelRow> = {};
    if (channel.name !== name) patch.name = name;
    if (channel.deletedAt) patch.deletedAt = null;
    if (Object.keys(patch).length > 0) {
      channel = tables.channels.update(file.id, patch) ?? channel;
    }
  }

  const requestId = channelRequestId(file.id);
  const content = file.seed ? pickText(file.seed, locale) : '';
  const asker = colleagues[0] ?? viewer;
  const existing = tables.messages.get(requestId);
  if (existing) {
    if (existing.content !== content || existing.deletedAt) {
      tables.messages.update(requestId, { content, deletedAt: null });
    }
  } else if (content) {
    const at = new Date(Date.now() - 25 * 60_000).toISOString();
    const row: MessageRow = {
      id: requestId,
      parentType: 'channel',
      parentId: file.id,
      threadId: null,
      kind: 'message',
      senderId: asker,
      content,
      mentions: [],
      attachments: [],
      reactions: [],
      createdAt: at,
      updatedAt: at,
      editedAt: null,
      deletedAt: null,
    };
    tables.messages.insert(row);
  }

  // A message an earlier run's visitor sent is taken out, so a run never doubles it.
  const sent = tables.messages.list(
    (row) =>
      row.parentType === 'channel' &&
      row.parentId === file.id &&
      row.id !== requestId &&
      !row.deletedAt
  );
  for (const row of sent) {
    const updated = tables.messages.update(row.id, { deletedAt: nowIso() });
    if (updated) {
      emitMessageEvent({ type: 'channel', id: file.id }, viewer, {
        type: 'message_deleted',
        message: apiMessage(updated),
      });
    }
  }
  publishChannelPatch(store, file.id);
  return channel;
}

class ChannelAdapter implements EditorAdapter {
  readonly kind = 'channel' as const;
  private shown = new Set<string>();

  constructor(private readonly deps: ChannelAdapterDeps) {}

  private composerEditor() {
    const root = this.deps.findComposer();
    const editor = root && lexicalEditorOf(root);
    return root && editor ? { root, editor } : undefined;
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    ensureChannel(this.deps.store(), file, env.locale);
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    const route = file.route({ touch: env.touch });
    if (routeIsShown(route)) {
      // Shown from an earlier run: leave and come back, so the channel
      // loads again with its messages as they are now.
      location.hash = '#/home';
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    showRoute(route);
    // The box of the channel, not the Home composer the page shows while the
    // channel loads: the colleague's request is on screen only then.
    const request = file.seed ? pickText(file.seed, env.locale) : '';
    const shows = this.deps.pageShows ?? documentShows;
    const found = await waitFor(
      () =>
        request === '' || shows(request.slice(0, 40))
          ? this.composerEditor()
          : undefined,
      { signal: env.signal, timeoutMs: 30_000 }
    );
    // Every run starts from an empty box.
    if (composerText(found.editor) !== '') await clearComposer(found.editor);
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    if (!isInsertOp(op) && !isDeleteOp(op)) {
      throw new Error(`live-edit channel: unknown op "${op.kind}"`);
    }
    const found = this.composerEditor();
    // The visitor left the channel: nothing to type into.
    if (!found) return;
    // A phone shows a pill with the first line only: open the box so the text is seen growing.
    this.deps.expand?.(found.root);
    if (isInsertOp(op)) await appendToComposer(found.editor, op.text);
    else await trimComposer(found.editor, op.count);
    scrollToEnd(found.root);
    if (!env.signal.aborted) this.showCaret(agent, env);
  }

  private showCaret(agent: AgentSpec, env: AdapterEnv): void {
    this.shown.add(agent.id);
    env.overlay.place(agent.id, {
      kind: 'caret',
      rects: () => {
        const root = this.deps.findComposer();
        const rect = root && caretRectAtEnd(root);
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
    this.showCaret(agent, env);
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    ensureChannel(this.deps.store(), file, env.locale);
    const found = this.composerEditor();
    if (found && composerText(found.editor) !== '') {
      await clearComposer(found.editor);
    }
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
  }
}

/** The one adapter of the channel kind. */
export function createChannelAdapter(
  deps: ChannelAdapterDeps = realDeps
): EditorAdapter {
  return new ChannelAdapter(deps);
}
