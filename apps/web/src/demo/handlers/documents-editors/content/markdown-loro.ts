/**
 * Builds a Markdown document's collaborative content (a Loro snapshot) the
 * way the backend does (`markdownToLoroSnapshot`: the golden base, then the
 * Lexical state through the mirror), but deterministically: node ids come
 * from the document key, every change has a colleague's fixed peer id and a
 * timestamp in the past. Building the same document twice gives the same
 * operations, so a client that cached an earlier build merges without
 * duplicating anything.
 */
import { createHeadlessEditor } from '@lexical/headless';
import { $convertFromMarkdownString } from '@lexical/markdown';
import { Mirror } from '@loro-mirror/core';
import { MARKDOWN_GOLDEN } from '@macro-inc/lexical-core/markdown-golden.1';
import { MARKDOWN_LORO_SCHEMA } from '@macro-inc/lexical-core/markdown-loro-schema';
import {
  NodeReplacements,
  SupportedNodeTypes,
} from '@macro-inc/lexical-core/node-list';
import { $createCommentNode } from '@macro-inc/lexical-core/nodes/CommentNode';
import { ALL_TRANSFORMERS } from '@macro-inc/lexical-core/transformers';
import {
  $getRoot,
  $isElementNode,
  $isTextNode,
  type LexicalNode,
  type TextNode,
} from 'lexical';
import { LoroDoc } from 'loro-crdt';
import { hashString } from '../../../runtime/timing';
import { DEMO_VIEWER } from '../../../seed/world';

/** A comment mark around the first occurrence of `phrase`. */
export type CommentMarkSpec = { markId: string; phrase: string };

/** One step of the document's history: who wrote up to which block, when. */
export type HistoryStep = {
  userId: string;
  /** Seconds since the epoch. */
  timestamp: number;
  /** Top-level blocks present after this step; the last step has all. */
  blocks?: number;
};

export type MarkdownBuildInput = {
  /** Stable key for node ids and peers (`doc:<id>`). */
  key: string;
  markdown: string;
  comments?: readonly CommentMarkSpec[];
  history: readonly HistoryStep[];
};

export type MarkdownBuildResult = {
  snapshot: Uint8Array;
  /** peer id (decimal string) → Macro user id, for `/metadata` and blame. */
  peers: Record<string, string>;
};

type SerializedNode = {
  type?: string;
  text?: string;
  children?: SerializedNode[];
  $?: Record<string, unknown>;
  [key: string]: unknown;
};

const ID_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** An 11-character node id derived from the document key and position. */
function nodeId(key: string, index: number): string {
  let id = '';
  let seed = hashString(`${key}#${index}`);
  for (let position = 0; position < 11; position += 1) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0;
    seed = (seed + position * 2654435761) >>> 0;
    id += ID_ALPHABET[seed % ID_ALPHABET.length];
  }
  return id;
}

/** A stable 52-bit peer id per document and author. */
export function seedPeerId(key: string, userId: string): bigint {
  const high = hashString(`peer-high:${key}:${userId}`) & 0xfffff;
  const low = hashString(`peer-low:${key}:${userId}`);
  return (BigInt(high) << 32n) | BigInt(low) | 1n;
}

function $findText(phrase: string): TextNode | undefined {
  const stack: LexicalNode[] = [$getRoot()];
  while (stack.length) {
    const node = stack.shift();
    if (!node) break;
    if ($isTextNode(node) && node.getTextContent().includes(phrase)) {
      return node;
    }
    if ($isElementNode(node)) stack.unshift(...node.getChildren());
  }
  return undefined;
}

function $wrapPhrase(spec: CommentMarkSpec): void {
  const text = $findText(spec.phrase);
  if (!text) return;
  const start = text.getTextContent().indexOf(spec.phrase);
  const end = start + spec.phrase.length;
  const parts = text.splitText(start, end);
  const target = start === 0 ? parts[0] : parts[1];
  if (!target) return;
  const mark = $createCommentNode({ ids: [spec.markId] });
  target.insertBefore(mark);
  mark.append(target);
}

/** The Lexical state of `markdown` with comment marks and stable ids. */
export function markdownToStableState(
  key: string,
  markdown: string,
  comments: readonly CommentMarkSpec[] = []
): { root: SerializedNode } {
  const editor = createHeadlessEditor({
    nodes: [...SupportedNodeTypes, ...NodeReplacements],
    onError: (error) => {
      throw error;
    },
  });
  editor.update(
    () => {
      $convertFromMarkdownString(markdown, ALL_TRANSFORMERS);
      for (const spec of comments) $wrapPhrase(spec);
    },
    { discrete: true }
  );
  const state = editor.getEditorState().toJSON() as unknown as {
    root: SerializedNode;
  };

  let index = 0;
  const visit = (node: SerializedNode, isRoot: boolean) => {
    node.$ = { ...(node.$ ?? {}), id: isRoot ? 'root' : nodeId(key, index++) };
    for (const child of node.children ?? []) visit(child, false);
  };
  visit(state.root, true);
  return state;
}

async function awaitMirrorSync(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

/** The snapshot of a Markdown document written over `history`. */
export async function buildMarkdownSnapshot(
  input: MarkdownBuildInput
): Promise<MarkdownBuildResult> {
  const full = markdownToStableState(
    input.key,
    input.markdown,
    input.comments
  );
  const doc = new LoroDoc();
  doc.import(MARKDOWN_GOLDEN);
  const mirror = new Mirror({ doc, schema: MARKDOWN_LORO_SCHEMA });
  const peers: Record<string, string> = {};
  const blocks = full.root.children ?? [];

  const steps = input.history.length
    ? input.history
    : [{ userId: DEMO_VIEWER.userId, timestamp: 0 }];
  for (const [position, step] of steps.entries()) {
    const last = position === steps.length - 1;
    const count = last
      ? blocks.length
      : Math.max(1, Math.min(blocks.length, step.blocks ?? blocks.length));
    const peer = seedPeerId(input.key, step.userId);
    peers[peer.toString()] = step.userId;
    doc.setPeerId(peer);
    if (step.timestamp > 0) doc.setNextCommitTimestamp(step.timestamp);
    const state = structuredClone({
      root: { ...full.root, children: blocks.slice(0, count) },
    });
    mirror.setState(state as never);
    mirror.sync();
    await awaitMirrorSync();
    doc.commit();
  }

  return { snapshot: doc.export({ mode: 'snapshot' }), peers };
}

/** The snapshot for a brand-new document's markdown, by one author. */
export function buildNewMarkdownSnapshot(
  key: string,
  markdown: string,
  userId: string,
  now: Date
): Promise<MarkdownBuildResult> {
  return buildMarkdownSnapshot({
    key,
    markdown,
    history: [{ userId, timestamp: Math.floor(now.getTime() / 1000) }],
  });
}
