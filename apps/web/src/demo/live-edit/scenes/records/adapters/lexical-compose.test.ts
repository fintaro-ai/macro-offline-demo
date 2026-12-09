/**
 * Writing into a Lexical composer from outside: typed text lands at the end,
 * a newline starts a paragraph, a trim takes characters off the end (a
 * paragraph break counts one), and what the visitor wrote earlier stays.
 */
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  createEditor,
  type LexicalEditor,
} from 'lexical';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  appendToComposer,
  clearComposer,
  composerText,
  lexicalEditorOf,
  trimComposer,
} from './lexical-compose';

let editor: LexicalEditor;

function seed(...paragraphs: string[]): Promise<void> {
  return new Promise((resolve) => {
    editor.update(
      () => {
        const root = $getRoot();
        root.clear();
        for (const text of paragraphs) {
          const paragraph = $createParagraphNode();
          if (text) paragraph.append($createTextNode(text));
          root.append(paragraph);
        }
      },
      { onUpdate: resolve }
    );
  });
}

beforeEach(() => {
  editor = createEditor({
    onError: (error) => {
      throw error;
    },
  });
  editor.setRootElement(document.createElement('div'));
});

describe('appendToComposer', () => {
  it('types into an empty composer', async () => {
    await appendToComposer(editor, 'Hallo');
    expect(composerText(editor)).toBe('Hallo');
  });

  it('keeps appending to the same paragraph', async () => {
    await appendToComposer(editor, 'Hal');
    await appendToComposer(editor, 'lo ');
    await appendToComposer(editor, 'Welt');
    expect(composerText(editor)).toBe('Hallo Welt');
  });

  it('starts a paragraph at each newline', async () => {
    await appendToComposer(editor, 'Eins\n\nZwei');
    expect(composerText(editor)).toBe('Eins\n\nZwei');
    await appendToComposer(editor, '\nDrei');
    expect(composerText(editor)).toBe('Eins\n\nZwei\nDrei');
  });

  it('keeps what the visitor wrote before it', async () => {
    await seed('Vom Besucher');
    await appendToComposer(editor, ' und vom Agenten');
    expect(composerText(editor)).toBe('Vom Besucher und vom Agenten');
  });

  it('does nothing for an empty text', async () => {
    await seed('A');
    await appendToComposer(editor, '');
    expect(composerText(editor)).toBe('A');
  });
});

describe('trimComposer', () => {
  it('takes characters off the end', async () => {
    await appendToComposer(editor, 'Hallo Welt');
    await trimComposer(editor, 4);
    expect(composerText(editor)).toBe('Hallo ');
  });

  it('counts a paragraph break as one character', async () => {
    await appendToComposer(editor, 'Eins\nZwei');
    await trimComposer(editor, 4);
    expect(composerText(editor)).toBe('Eins\n');
    await trimComposer(editor, 1);
    expect(composerText(editor)).toBe('Eins');
    await trimComposer(editor, 1);
    expect(composerText(editor)).toBe('Ein');
  });

  it('crosses an empty paragraph', async () => {
    await appendToComposer(editor, 'Eins\n\nZwei');
    await trimComposer(editor, 6);
    expect(composerText(editor)).toBe('Eins');
  });

  it('stops at an empty composer', async () => {
    await appendToComposer(editor, 'Ab');
    await trimComposer(editor, 50);
    expect(composerText(editor)).toBe('');
  });

  it('is exact after a slip: type, take back, type again', async () => {
    await appendToComposer(editor, 'Wir sind sehr');
    await appendToComposer(editor, ' fre');
    await trimComposer(editor, 4);
    await appendToComposer(editor, ' froh');
    expect(composerText(editor)).toBe('Wir sind sehr froh');
  });
});

describe('clearComposer', () => {
  it('empties the composer and leaves one paragraph to type into', async () => {
    await appendToComposer(editor, 'Eins\nZwei');
    await clearComposer(editor);
    expect(composerText(editor)).toBe('');
    await appendToComposer(editor, 'Neu');
    expect(composerText(editor)).toBe('Neu');
  });
});

describe('lexicalEditorOf', () => {
  it('finds the editor Lexical keeps on its root element', () => {
    const root = document.createElement('div');
    root.contentEditable = 'true';
    const mounted = createEditor();
    mounted.setRootElement(root);
    expect(lexicalEditorOf(root)).toBe(mounted);
  });

  it('answers nothing for any other element', () => {
    expect(lexicalEditorOf(document.createElement('div'))).toBeUndefined();
  });
});
