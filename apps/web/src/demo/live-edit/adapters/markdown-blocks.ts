/**
 * The pure part of the Markdown adapter: how a block (a node of the Lexical
 * state as the Loro schema stores it) changes when an agent types, builds a
 * table, ticks a list item or suggests a replacement. No page, no room, no
 * Loro: functions from a block to the next block, so each is tested alone
 * (`markdown-blocks.test.ts`). `markdown.ts` writes the result through the
 * room.
 *
 * Every function returns a changed copy and leaves its input alone.
 */
import { markdownToStableState } from '../../handlers/documents-editors/content/markdown-loro';
import { hashString } from '../../runtime/timing';

/** A node of the document's Lexical state as the Loro schema stores it. */
export type MdNode = {
  $?: { id?: string };
  type?: string;
  text?: string;
  format?: number | string;
  children?: MdNode[];
  [field: string]: unknown;
};
type MdState = { root: { children?: MdNode[]; [field: string]: unknown } };

/** Lexical's text format bit for strikethrough. */
export const FORMAT_STRIKETHROUGH = 4;

type LeafHit = { parent: MdNode; index: number; leaf: MdNode };

/** The first text leaf under `node`, with the list it sits in. */
export function firstLeaf(node: MdNode): LeafHit | undefined {
  const children = node.children ?? [];
  for (const [index, child] of children.entries()) {
    if (child.type === 'text') return { parent: node, index, leaf: child };
    const inner = firstLeaf(child);
    if (inner) return inner;
  }
  return undefined;
}

/** The last text leaf under `node`, with the list it sits in. */
export function lastLeaf(node: MdNode): LeafHit | undefined {
  const children = node.children ?? [];
  for (let index = children.length - 1; index >= 0; index -= 1) {
    const child = children[index] as MdNode;
    if (child.type === 'text') return { parent: node, index, leaf: child };
    const inner = lastLeaf(child);
    if (inner) return inner;
  }
  return undefined;
}

/** The text of a block: its text leaves, in order. */
export function textOfBlock(block: MdNode): string {
  if (block.type === 'text') return block.text ?? '';
  return (block.children ?? []).map(textOfBlock).join('');
}

/** Every text leaf under `node`, in reading order, with its parent. */
function leavesOf(node: MdNode): LeafHit[] {
  const found: LeafHit[] = [];
  const visit = (parent: MdNode) => {
    for (const [index, child] of (parent.children ?? []).entries()) {
      if (child.type === 'text') found.push({ parent, index, leaf: child });
      else visit(child);
    }
  };
  visit(node);
  return found;
}

const ID_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** An 11-character node id derived from `seed`: the same every run. */
export function derivedId(seed: string): string {
  let id = '';
  let state = hashString(seed);
  for (let position = 0; position < 11; position += 1) {
    state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0;
    state = (state + position * 2654435761) >>> 0;
    id += ID_ALPHABET[state % ID_ALPHABET.length];
  }
  return id;
}

// ---------------------------------------------------------------------------
// Blocks built from Markdown

function stateOf(key: string, markdown: string): MdNode[] {
  const state = markdownToStableState(key, markdown) as unknown as MdState;
  return state.root.children ?? [];
}

/**
 * The empty block of a kind: the converted Markdown of `<prefix>x` with its
 * text taken out. Ids come from `key` and are the same every time.
 */
export function emptyBlock(key: string, prefix: string): MdNode {
  const block = stateOf(key, `${prefix}x`)[0];
  if (!block) throw new Error(`live-edit: "${prefix}" makes no block`);
  const found = firstLeaf(block);
  if (found) found.parent.children?.splice(found.index, 1);
  return block;
}

/** The leaf an empty block's first character goes into: a copy of the template's. */
export function leafTemplate(key: string, prefix: string): MdNode {
  const found = firstLeafOfFirstBlock(stateOf(key, `${prefix}x`));
  if (!found) throw new Error(`live-edit: "${prefix}" has no text`);
  return found.leaf;
}

function firstLeafOfFirstBlock(blocks: MdNode[]): LeafHit | undefined {
  const first = blocks[0];
  return first ? firstLeaf(first) : undefined;
}

/** Takes every text leaf out of `node` (its structure stays). */
function emptyOut(node: MdNode): void {
  node.children = (node.children ?? [])
    .filter((child) => child.type !== 'text')
    .map((child) => {
      emptyOut(child);
      return child;
    });
}

/** A table of `rows` rows (the first is the header) and `cols` columns, every cell empty. */
export function emptyTable(
  key: string,
  rows: number,
  cols: number
): { block: MdNode; leaf: MdNode } {
  const row = (cell: string) => `| ${Array(cols).fill(cell).join(' | ')} |`;
  const lines = [
    row('x'),
    row('---'),
    ...Array.from({ length: Math.max(0, rows - 1) }, () => row('x')),
  ];
  const blocks = stateOf(key, lines.join('\n'));
  const block = blocks[0];
  const found = block && firstLeaf(block);
  if (!block || block.type !== 'table' || !found) {
    throw new Error('live-edit: a table could not be built');
  }
  const leaf = structuredClone(found.leaf);
  emptyOut(block);
  return { block, leaf };
}

/** A list of `items` empty items; `prefix` makes its kind (`- `, `- [ ] `, `1. `). */
export function emptyList(
  key: string,
  prefix: string,
  items: number
): { block: MdNode; leaf: MdNode } {
  const lines = Array.from({ length: Math.max(1, items) }, () => `${prefix}x`);
  const block = stateOf(key, lines.join('\n'))[0];
  const found = block && firstLeaf(block);
  if (!block || !found) throw new Error(`live-edit: "${prefix}" is no list`);
  const leaf = structuredClone(found.leaf);
  emptyOut(block);
  return { block, leaf };
}

// ---------------------------------------------------------------------------
// Targets: a block, or a place inside it (a table cell, a list item)

/** A parsed target: `risks#1,2` is cell row 1, column 2 of the block `risks`; `steps#3` its fourth item. */
export type TargetRef = { name: string; path: number[] };

export function parseTarget(target: string): TargetRef {
  const at = target.indexOf('#');
  if (at < 0) return { name: target, path: [] };
  const path = target
    .slice(at + 1)
    .split(',')
    .map((part) => Number.parseInt(part, 10))
    .filter((part) => Number.isInteger(part) && part >= 0);
  return { name: target.slice(0, at), path };
}

/** The node a path points at inside a block: a cell of a table, an item of a list; the block itself for no path. */
export function nodeAt(
  block: MdNode,
  path: readonly number[]
): MdNode | undefined {
  if (path.length === 0) return block;
  if (block.type === 'table') {
    const [row, col] = path;
    if (path.length !== 2) return undefined;
    return block.children?.[row as number]?.children?.[col as number];
  }
  if (path.length === 1) return block.children?.[path[0] as number];
  return undefined;
}

/** The block with the node at `path` changed by `change` (a copy). */
export function changeNodeAt(
  block: MdNode,
  path: readonly number[],
  change: (node: MdNode) => MdNode
): MdNode {
  if (path.length === 0) return change(structuredClone(block));
  const next = structuredClone(block);
  let holder: MdNode | undefined;
  let index = 0;
  if (next.type === 'table' && path.length === 2) {
    holder = next.children?.[path[0] as number];
    index = path[1] as number;
  } else if (path.length === 1) {
    holder = next;
    index = path[0] as number;
  }
  const node = holder?.children?.[index];
  if (!holder?.children || !node) return next;
  holder.children[index] = change(node);
  return next;
}

// ---------------------------------------------------------------------------
// Typing at the end

/** The block with `text` added at its end (in its last leaf, or in a new one). */
export function appendToBlock(
  block: MdNode,
  text: string,
  leaf: () => MdNode
): MdNode {
  const next = structuredClone(block);
  const found = lastLeaf(next);
  if (found) {
    found.leaf.text = `${found.leaf.text ?? ''}${text}`;
    return next;
  }
  // An empty block: the first character brings the text leaf.
  const fresh = structuredClone(leaf());
  fresh.text = text;
  const holder = innermostParent(next);
  holder.children = [...(holder.children ?? []), fresh];
  return next;
}

/** Where an empty block's text leaf goes: the deepest element along its first children. */
function innermostParent(block: MdNode): MdNode {
  let node = block;
  for (;;) {
    const first = node.children?.[0];
    if (!first || first.type === 'text') return node;
    node = first;
  }
}

/** The block with `count` characters taken off its end; a leaf left empty goes. */
export function trimBlock(block: MdNode, count: number): MdNode {
  const next = structuredClone(block);
  let left = count;
  while (left > 0) {
    const found = lastLeaf(next);
    if (!found) break;
    const text = found.leaf.text ?? '';
    if (text.length > left) {
      found.leaf.text = text.slice(0, text.length - left);
      break;
    }
    left -= text.length;
    found.parent.children?.splice(found.index, 1);
  }
  return next;
}

// ---------------------------------------------------------------------------
// Lists

/** The list with item `item` ticked (or unticked); other blocks come back unchanged. */
export function setChecked(
  block: MdNode,
  item: number,
  checked: boolean
): MdNode {
  const next = structuredClone(block);
  const node = next.children?.[item];
  if (node && node.type === 'listitem') node.checked = checked;
  return next;
}

// ---------------------------------------------------------------------------
// Suggestions: strike a phrase, write its replacement at the caret, accept

const isStruck = (leaf: MdNode): boolean =>
  typeof leaf.format === 'number' &&
  (leaf.format & FORMAT_STRIKETHROUGH) === FORMAT_STRIKETHROUGH;

/** The offset of the first `find` in the block's text, or -1. */
export function offsetOfPhrase(block: MdNode, find: string): number {
  return find ? textOfBlock(block).indexOf(find) : -1;
}

/**
 * Marks the first `find` of the block as struck through, the way a tracked
 * change shows a deletion, and says where the replacement goes: right after
 * it. The phrase must lie in one unformatted run of text; otherwise nothing
 * happens (`undefined`).
 */
export function strikePhrase(
  block: MdNode,
  find: string,
  blockKey: string
): { block: MdNode; start: number; caret: number } | undefined {
  const start = offsetOfPhrase(block, find);
  if (start < 0) return undefined;
  const end = start + find.length;
  const next = structuredClone(block);
  let position = 0;
  for (const { parent, index, leaf } of leavesOf(next)) {
    const text = leaf.text ?? '';
    const from = position;
    position += text.length;
    if (end <= from || start >= position) continue;
    if (start < from || end > position || isStruck(leaf)) return undefined;
    const before = text.slice(0, start - from);
    const hit = text.slice(start - from, end - from);
    const after = text.slice(end - from);
    const stem = `${blockKey}:strike:${start}`;
    const pieces: MdNode[] = [];
    if (before) pieces.push({ ...structuredClone(leaf), text: before });
    pieces.push({
      ...structuredClone(leaf),
      text: hit,
      format:
        (typeof leaf.format === 'number' ? leaf.format : 0) |
        FORMAT_STRIKETHROUGH,
      $: {
        ...(leaf.$ ?? {}),
        id: before ? derivedId(`${stem}:hit`) : leaf.$?.id,
      },
    });
    if (after) {
      pieces.push({
        ...structuredClone(leaf),
        text: after,
        $: { ...(leaf.$ ?? {}), id: derivedId(`${stem}:after`) },
      });
    }
    parent.children?.splice(index, 1, ...pieces);
    return { block: next, start, caret: end };
  }
  return undefined;
}

/**
 * The block with `text` written at offset `caret` of its text, outside any
 * struck run: in the leaf that starts at the caret, or the plain leaf that
 * ends there, or a new plain leaf.
 */
export function insertAt(
  block: MdNode,
  caret: number,
  text: string,
  blockKey: string
): MdNode {
  const next = structuredClone(block);
  const leaves = leavesOf(next);
  let position = 0;
  let before: LeafHit | undefined;
  for (const hit of leaves) {
    const length = (hit.leaf.text ?? '').length;
    const from = position;
    position += length;
    if (caret > from && caret < position && !isStruck(hit.leaf)) {
      const at = caret - from;
      hit.leaf.text = `${(hit.leaf.text ?? '').slice(0, at)}${text}${(hit.leaf.text ?? '').slice(at)}`;
      return next;
    }
    if (caret === from && !isStruck(hit.leaf)) {
      hit.leaf.text = `${text}${hit.leaf.text ?? ''}`;
      return next;
    }
    if (caret === position) before = hit;
  }
  if (before && !isStruck(before.leaf)) {
    before.leaf.text = `${before.leaf.text ?? ''}${text}`;
    return next;
  }
  // A caret right after a struck run with nothing plain behind it: a new leaf.
  const anchor = before ?? leaves[leaves.length - 1];
  if (!anchor)
    return appendToBlock(block, text, () => ({
      type: 'text',
      format: 0,
      text: '',
    }));
  const fresh: MdNode = {
    ...structuredClone(anchor.leaf),
    text,
    format: 0,
    $: {
      ...(anchor.leaf.$ ?? {}),
      id: derivedId(`${blockKey}:insert:${caret}:${position}`),
    },
  };
  anchor.parent.children?.splice(anchor.index + 1, 0, fresh);
  return next;
}

/** The block with the `count` characters before offset `caret` taken out. */
export function removeBefore(
  block: MdNode,
  caret: number,
  count: number
): MdNode {
  const next = structuredClone(block);
  const from = Math.max(0, caret - count);
  let position = 0;
  const gone: LeafHit[] = [];
  for (const hit of leavesOf(next)) {
    const text = hit.leaf.text ?? '';
    const start = position;
    position += text.length;
    if (position <= from || start >= caret) continue;
    hit.leaf.text =
      text.slice(0, Math.max(0, from - start)) +
      text.slice(Math.min(text.length, caret - start));
    if (!hit.leaf.text && !isStruck(hit.leaf)) gone.push(hit);
  }
  // Highest index first, so earlier indexes stay valid within one parent.
  for (const hit of gone.reverse()) hit.parent.children?.splice(hit.index, 1);
  return next;
}

const sameLook = (a: MdNode, b: MdNode): boolean =>
  a.format === b.format &&
  a.style === b.style &&
  a.mode === b.mode &&
  a.detail === b.detail;

/**
 * The suggestion taken over: struck runs go, and the plain runs that now touch
 * join into one (the editor would join them itself and write that back).
 */
export function acceptStrikes(block: MdNode): MdNode {
  const next = structuredClone(block);
  const visit = (parent: MdNode) => {
    const kept: MdNode[] = [];
    // A struck run went since the last plain text: where the two sides meet, one space is enough.
    let dropped = false;
    for (const child of parent.children ?? []) {
      if (child.type !== 'text') {
        visit(child);
        kept.push(child);
        dropped = false;
        continue;
      }
      if (isStruck(child)) {
        dropped = true;
        continue;
      }
      const last = kept[kept.length - 1];
      let words = child.text ?? '';
      if (dropped && last?.type === 'text' && (last.text ?? '').endsWith(' ')) {
        words = words.replace(/^ +/, '');
      }
      dropped = false;
      // A run that was only the doubled space is gone with it.
      if (!words && child.text) continue;
      if (last && last.type === 'text' && sameLook(last, child)) {
        last.text = `${last.text ?? ''}${words}`;
      } else kept.push({ ...child, text: words });
    }
    if (parent.children) parent.children = kept;
  };
  visit(next);
  return next;
}

/** Whether the block holds a struck run (a suggestion waiting to be taken over). */
export function hasStrikes(block: MdNode): boolean {
  return leavesOf(block).some(({ leaf }) => isStruck(leaf));
}
