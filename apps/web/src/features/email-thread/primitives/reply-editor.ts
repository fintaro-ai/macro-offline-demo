import { $isListItemNode, $isListNode } from '@lexical/list';
import {
  $isClassedBlockNode,
  $isDocumentMentionNode,
  $isImageNode,
  $isVideoNode,
} from '@macro-inc/lexical-core';
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  getNearestEditorFromDOMNode,
  type LexicalEditor,
  type LexicalNode,
  type ParagraphNode,
} from 'lexical';

/** The words of a mounted reply composer, for a rewrite in place. */
export type ReplyEditor = {
  /** What the person wrote, a blank line between paragraphs. */
  text: () => string;
  replace: (text: string) => void;
  focus: () => void;
  disabled: () => boolean;
};

/**
 * The composer that edits in `root`. The composer keeps its editor to itself,
 * and saves whatever changes in it as a draft; Lexical finds the editor from
 * the element it is mounted on, once it is.
 */
export function createReplyEditor(root: HTMLElement): ReplyEditor {
  const editor = () => getNearestEditorFromDOMNode(root);
  return {
    text: () => editor()?.getEditorState().read($writtenProse) ?? '',
    replace: (text) => {
      const current = editor();
      if (current) replaceWrittenText(current, text);
    },
    focus: () => editor()?.focus(),
    disabled: () => !editor()?.isEditable(),
  };
}

function $isQuotedThread(node: LexicalNode): boolean {
  return $isClassedBlockNode(node) && node.__classes.includes('macro_quote');
}

/** An attachment or media, which a rewrite keeps and never sees. */
function $isEmbedded(node: LexicalNode): boolean {
  return (
    $isDocumentMentionNode(node) || $isImageNode(node) || $isVideoNode(node)
  );
}

function $listMarker(node: LexicalNode): string {
  if (!$isListItemNode(node)) return '';
  const list = node.getParent();
  return $isListNode(list) && list.getListType() === 'number'
    ? `${node.getValue()}. `
    : '- ';
}

function $prose(node: LexicalNode): string {
  if ($isEmbedded(node)) return '';
  if (!$isElementNode(node)) return node.getTextContent();
  const children = node.getChildren();
  const blocks = children.some(
    (child) => $isElementNode(child) && !child.isInline()
  );
  return $listMarker(node) + children.map($prose).join(blocks ? '\n' : '');
}

/** The words above the quoted thread, without what is embedded in them. */
function $writtenProse(): string {
  const blocks = $getRoot().getChildren();
  const quote = blocks.findIndex($isQuotedThread);
  return blocks
    .slice(0, quote < 0 ? undefined : quote)
    .map($prose)
    .join('\n\n');
}

/** Takes the attachments and media out of `node`, however deep they sit. */
function $takeEmbedded(node: LexicalNode): LexicalNode[] {
  if ($isEmbedded(node)) {
    node.remove();
    return [node];
  }
  return $isElementNode(node) ? node.getChildren().flatMap($takeEmbedded) : [];
}

/** One paragraph; a single newline in it stays a line break. */
function $createWrittenParagraph(block: string): ParagraphNode {
  const paragraph = $createParagraphNode();
  for (const [index, line] of block.split('\n').entries()) {
    if (index > 0) paragraph.append($createLineBreakNode());
    if (line) paragraph.append($createTextNode(line));
  }
  return paragraph;
}

/**
 * Replaces the person's words and keeps the quoted thread, and what they
 * embedded, below them. Blank lines separate paragraphs.
 */
export function replaceWrittenText(editor: LexicalEditor, text: string) {
  editor.update(
    () => {
      const root = $getRoot();
      const quote = root.getChildren().find($isQuotedThread);
      const place = (node: LexicalNode) =>
        quote ? quote.insertBefore(node) : root.append(node);

      const embedded: LexicalNode[] = [];
      for (const node of root.getChildren()) {
        if (node === quote) break;
        embedded.push(...$takeEmbedded(node));
        node.remove();
      }

      const paragraphs = text.split(/\n{2,}/).map($createWrittenParagraph);
      for (const paragraph of paragraphs) place(paragraph);
      for (const node of embedded) place($createParagraphNode().append(node));
      paragraphs.at(-1)?.selectEnd();
    },
    { discrete: true }
  );
}
