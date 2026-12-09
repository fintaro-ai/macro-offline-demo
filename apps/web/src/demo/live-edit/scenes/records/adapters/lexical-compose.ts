/**
 * Writing into a rich-text composer that has no sync room (the mail body, a
 * channel's message box) without touching the visitor's focus.
 *
 * Lexical stores its editor on the element it is mounted on
 * (`__lexicalEditor`), so the page's own editor can be found from the DOM and
 * changed with `editor.update`: no key event, no focus, no caret move. An edit
 * only ever appends to or trims the END of the text, where a typing agent is,
 * so whatever the visitor wrote elsewhere stays. The editor's update listener
 * runs as for any change, so the composer's own state (draft, send button)
 * follows. Nothing here sends or saves anything.
 */
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isParagraphNode,
  $isTextNode,
  type LexicalEditor,
  type LexicalNode,
  type ParagraphNode,
} from 'lexical';

/** The editor Lexical keeps on its root element, if `root` is one. */
export function lexicalEditorOf(root: Element): LexicalEditor | undefined {
  const editor = (root as { __lexicalEditor?: unknown }).__lexicalEditor;
  if (
    typeof editor === 'object' &&
    editor !== null &&
    typeof (editor as LexicalEditor).update === 'function' &&
    typeof (editor as LexicalEditor).getEditorState === 'function'
  ) {
    return editor as LexicalEditor;
  }
  return undefined;
}

/** The plain text of the composer, paragraphs joined by a newline. */
export function composerText(editor: LexicalEditor): string {
  return editor.getEditorState().read(() => {
    return $getRoot()
      .getChildren()
      .map((child) => child.getTextContent())
      .join('\n');
  });
}

function lastParagraph(): ParagraphNode {
  const root = $getRoot();
  const last = root.getLastChild();
  if (last && $isParagraphNode(last)) return last;
  const paragraph = $createParagraphNode();
  root.append(paragraph);
  return paragraph;
}

/** Appends `piece` (no newline in it) to the end of the paragraph. */
function appendPiece(paragraph: ParagraphNode, piece: string): void {
  if (piece === '') return;
  const last = paragraph.getLastChild();
  if (last && $isTextNode(last)) {
    last.setTextContent(last.getTextContent() + piece);
    return;
  }
  paragraph.append($createTextNode(piece));
}

/**
 * Types `text` at the end of the composer: a newline starts a new paragraph.
 * Resolves once the change is committed.
 */
export function appendToComposer(
  editor: LexicalEditor,
  text: string
): Promise<void> {
  if (text === '') return Promise.resolve();
  return new Promise((resolve) => {
    editor.update(
      () => {
        const [first = '', ...rest] = text.split('\n');
        appendPiece(lastParagraph(), first);
        for (const piece of rest) {
          const paragraph = $createParagraphNode();
          $getRoot().append(paragraph);
          appendPiece(paragraph, piece);
        }
      },
      { onUpdate: resolve }
    );
  });
}

/** The last leaf of a node, or the node itself when it has none. */
function lastLeaf(node: LexicalNode): LexicalNode {
  let current: LexicalNode = node;
  while ($isElementNode(current)) {
    const child = current.getLastChild();
    if (!child) break;
    current = child;
  }
  return current;
}

/**
 * Takes `count` characters off the end of the composer, as backspace does; a
 * paragraph break counts as one character. Stops at an empty composer.
 */
export function trimComposer(
  editor: LexicalEditor,
  count: number
): Promise<void> {
  if (count <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    editor.update(
      () => {
        let left = count;
        while (left > 0) {
          const root = $getRoot();
          const paragraph = root.getLastChild();
          if (!paragraph) return;
          const leaf = lastLeaf(paragraph);
          if ($isTextNode(leaf)) {
            const content = leaf.getTextContent();
            if (content.length > left) {
              leaf.setTextContent(content.slice(0, content.length - left));
              return;
            }
            left -= content.length;
            leaf.remove();
            continue;
          }
          if (leaf !== paragraph) {
            // A line break or a node that is not text: one character.
            leaf.remove();
            left -= 1;
            continue;
          }
          // An empty paragraph: its break is one character, unless it is the only one.
          if (root.getChildrenSize() <= 1) return;
          paragraph.remove();
          left -= 1;
        }
      },
      { onUpdate: resolve }
    );
  });
}

/** Empties the composer. */
export function clearComposer(editor: LexicalEditor): Promise<void> {
  return new Promise((resolve) => {
    editor.update(
      () => {
        const root = $getRoot();
        root.clear();
        root.append($createParagraphNode());
      },
      { onUpdate: resolve }
    );
  });
}
