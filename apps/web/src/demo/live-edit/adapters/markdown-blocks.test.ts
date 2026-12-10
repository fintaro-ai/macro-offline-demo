/**
 * The pure block changes of the Markdown adapter: no page, no room. A table,
 * a checklist, a suggestion (strike, type behind it, accept) and typing at a
 * caret each come out as the block the editor would hold.
 */
import { describe, expect, it } from 'vitest';
import {
  acceptStrikes,
  appendToBlock,
  changeNodeAt,
  derivedId,
  emptyBlock,
  emptyList,
  emptyTable,
  FORMAT_STRIKETHROUGH,
  hasStrikes,
  insertAt,
  leafTemplate,
  type MdNode,
  nodeAt,
  offsetOfPhrase,
  parseTarget,
  removeBefore,
  setChecked,
  strikePhrase,
  textOfBlock,
  trimBlock,
} from './markdown-blocks';

function paragraphOf(key: string, words: string): MdNode {
  const block = emptyBlock(key, '');
  return appendToBlock(block, words, () => leafTemplate(key, ''));
}

describe('parseTarget', () => {
  it('reads a plain name, a list item and a table cell', () => {
    expect(parseTarget('intro')).toEqual({ name: 'intro', path: [] });
    expect(parseTarget('steps#3')).toEqual({ name: 'steps', path: [3] });
    expect(parseTarget('risks#1,2')).toEqual({ name: 'risks', path: [1, 2] });
    expect(parseTarget('seed:2')).toEqual({ name: 'seed:2', path: [] });
  });
});

describe('derivedId', () => {
  it('is the same for the same seed and 11 characters long', () => {
    expect(derivedId('a:b')).toBe(derivedId('a:b'));
    expect(derivedId('a:b')).not.toBe(derivedId('a:c'));
    expect(derivedId('a:b')).toHaveLength(11);
  });
});

describe('table', () => {
  it('has the asked rows and columns, all empty, the first row a header', () => {
    const { block } = emptyTable('t', 4, 3);
    expect(block.type).toBe('table');
    expect(block.children).toHaveLength(4);
    for (const row of block.children ?? []) {
      expect(row.children).toHaveLength(3);
    }
    expect(textOfBlock(block)).toBe('');
    expect(nodeAt(block, [0, 0])?.headerState).toBe(1);
    expect(nodeAt(block, [1, 0])?.headerState).toBe(0);
  });

  it('types into one cell and leaves the others empty', () => {
    const { block, leaf } = emptyTable('t', 3, 2);
    const typed = changeNodeAt(block, [1, 1], (cell) =>
      appendToBlock(cell, 'mittel', () => leaf)
    );
    expect(textOfBlock(nodeAt(typed, [1, 1]) as MdNode)).toBe('mittel');
    expect(textOfBlock(nodeAt(typed, [1, 0]) as MdNode)).toBe('');
    expect(textOfBlock(typed)).toBe('mittel');
    // The input is left alone.
    expect(textOfBlock(block)).toBe('');
    // The cell keeps typing where it left off.
    const more = changeNodeAt(typed, [1, 1], (cell) =>
      appendToBlock(cell, ' hoch', () => leaf)
    );
    expect(textOfBlock(nodeAt(more, [1, 1]) as MdNode)).toBe('mittel hoch');
  });

  it('refuses a cell that is not there', () => {
    const { block } = emptyTable('t', 2, 2);
    expect(nodeAt(block, [5, 0])).toBeUndefined();
    const same = changeNodeAt(block, [5, 0], (cell) => cell);
    expect(same).toEqual(block);
  });
});

describe('list', () => {
  it('makes a list of empty items and types into one', () => {
    const { block, leaf } = emptyList('l', '- ', 3);
    expect(block.children).toHaveLength(3);
    const typed = changeNodeAt(block, [2], (item) =>
      appendToBlock(item, 'dritter Punkt', () => leaf)
    );
    expect(textOfBlock(nodeAt(typed, [2]) as MdNode)).toBe('dritter Punkt');
    expect(textOfBlock(nodeAt(typed, [0]) as MdNode)).toBe('');
  });

  it('is a checklist with `- [ ] ` and ticks and unticks an item', () => {
    const { block } = emptyList('c', '- [ ] ', 2);
    expect(block.listType).toBe('check');
    expect(nodeAt(block, [0])?.checked).toBe(false);
    const ticked = setChecked(block, 1, true);
    expect(nodeAt(ticked, [1])?.checked).toBe(true);
    expect(nodeAt(ticked, [0])?.checked).toBe(false);
    expect(nodeAt(setChecked(ticked, 1, false), [1])?.checked).toBe(false);
    // The input is left alone; an item that is not there changes nothing.
    expect(nodeAt(block, [1])?.checked).toBe(false);
    expect(setChecked(block, 9, true)).toEqual(block);
  });
});

describe('suggestions', () => {
  const key = 'doc:review:seed:1';

  it('strikes a phrase and says where the replacement goes', () => {
    const block = paragraphOf(key, 'Wir sind ganz neu hier und freuen uns.');
    const hit = strikePhrase(block, 'ganz neu', key);
    expect(hit).toBeDefined();
    expect(hit?.start).toBe(9);
    expect(hit?.caret).toBe(17);
    const leaves = hit?.block.children ?? [];
    expect(leaves.map((leaf) => leaf.text)).toEqual([
      'Wir sind ',
      'ganz neu',
      ' hier und freuen uns.',
    ]);
    expect(leaves.map((leaf) => leaf.format)).toEqual([
      0,
      FORMAT_STRIKETHROUGH,
      0,
    ]);
    // Three different ids, none empty, the original's kept by the first part.
    expect(new Set(leaves.map((leaf) => leaf.$?.id)).size).toBe(3);
    expect(leaves[0]?.$?.id).toBe(block.children?.[0]?.$?.id);
    expect(hasStrikes(hit?.block as MdNode)).toBe(true);
    expect(hasStrikes(block)).toBe(false);
  });

  it('writes the replacement right behind the struck phrase, never inside it', () => {
    const block = paragraphOf(key, 'Wir sind ganz neu hier.');
    const hit = strikePhrase(block, 'ganz neu', key);
    let next = hit?.block as MdNode;
    let caret = hit?.caret ?? 0;
    for (const char of 'frisch') {
      next = insertAt(next, caret, char, key);
      caret += 1;
    }
    expect(textOfBlock(next)).toBe('Wir sind ganz neufrisch hier.');
    const leaves = next.children ?? [];
    expect(leaves.map((leaf) => leaf.text)).toEqual([
      'Wir sind ',
      'ganz neu',
      'frisch hier.',
    ]);
    expect(leaves[1]?.format).toBe(FORMAT_STRIKETHROUGH);
    expect(leaves[2]?.format).toBe(0);
  });

  it('takes a slip back at the caret', () => {
    const block = paragraphOf(key, 'Wir sind ganz neu hier.');
    const hit = strikePhrase(block, 'ganz neu', key);
    let next = hit?.block as MdNode;
    next = insertAt(next, 17, 'fr', key);
    next = insertAt(next, 19, 'x', key);
    next = removeBefore(next, 20, 1);
    expect(textOfBlock(next)).toBe('Wir sind ganz neufr hier.');
    expect(next.children?.map((leaf) => leaf.text)).toEqual([
      'Wir sind ',
      'ganz neu',
      'fr hier.',
    ]);
  });

  it('writes behind a struck phrase that ends the block with a new plain leaf', () => {
    const block = paragraphOf(key, 'Das Ende ist schlecht');
    const hit = strikePhrase(block, 'schlecht', key);
    const next = insertAt(hit?.block as MdNode, hit?.caret ?? 0, 'gut', key);
    expect(next.children?.map((leaf) => [leaf.text, leaf.format])).toEqual([
      ['Das Ende ist ', 0],
      ['schlecht', FORMAT_STRIKETHROUGH],
      ['gut', 0],
    ]);
    // A slip typed there leaves no empty leaf behind.
    const slipped = insertAt(next, 21 + 3, 'x', key);
    const back = removeBefore(slipped, 25, 1);
    expect(back.children?.map((leaf) => leaf.text)).toEqual([
      'Das Ende ist ',
      'schlecht',
      'gut',
    ]);
    const empty = removeBefore(next, 24, 3);
    expect(empty.children?.map((leaf) => leaf.text)).toEqual([
      'Das Ende ist ',
      'schlecht',
    ]);
  });

  it('takes the suggestion over: the struck text goes and plain runs join into one leaf', () => {
    const block = paragraphOf(key, 'Wir sind ganz neu hier.');
    const hit = strikePhrase(block, 'ganz neu', key);
    let next = hit?.block as MdNode;
    let caret = hit?.caret ?? 0;
    for (const char of 'frisch') {
      next = insertAt(next, caret, char, key);
      caret += 1;
    }
    const accepted = acceptStrikes(next);
    expect(textOfBlock(accepted)).toBe('Wir sind frisch hier.');
    expect(accepted.children).toHaveLength(1);
    expect(hasStrikes(accepted)).toBe(false);
  });

  it('takes a replacement typed with a leading space over without doubling the space', () => {
    const block = paragraphOf(key, 'Wir sind ganz neu hier, nicht alt.');
    const hit = strikePhrase(block, 'ganz neu', key);
    let next = hit?.block as MdNode;
    let caret = hit?.caret ?? 0;
    for (const char of ' frisch') {
      next = insertAt(next, caret, char, key);
      caret += 1;
    }
    // Struck and replacement read apart while the suggestion is open.
    expect(textOfBlock(next)).toBe('Wir sind ganz neu frisch hier, nicht alt.');
    const accepted = acceptStrikes(next);
    expect(textOfBlock(accepted)).toBe('Wir sind frisch hier, nicht alt.');
    expect(accepted.children).toHaveLength(1);
  });

  it('finds nothing to strike when the phrase is missing or spans formats', () => {
    const block = paragraphOf(key, 'Ein Satz.');
    expect(strikePhrase(block, 'fehlt', key)).toBeUndefined();
    expect(offsetOfPhrase(block, 'fehlt')).toBe(-1);
    expect(offsetOfPhrase(block, '')).toBe(-1);
    const hit = strikePhrase(block, 'Satz', key);
    // The phrase now crosses the struck run.
    expect(strikePhrase(hit?.block as MdNode, 'Ein Satz', key)).toBeUndefined();
    // The struck run itself is not struck twice.
    expect(strikePhrase(hit?.block as MdNode, 'Satz', key)).toBeUndefined();
  });

  it('suggests twice in one block', () => {
    const block = paragraphOf(
      key,
      'Es ist irgendwie schneller und wurde gebaut.'
    );
    const first = strikePhrase(block, 'irgendwie schneller', key);
    let next = first?.block as MdNode;
    let caret = first?.caret ?? 0;
    for (const char of 'spürbar schneller') {
      next = insertAt(next, caret, char, key);
      caret += 1;
    }
    const second = strikePhrase(next, 'gebaut', key);
    expect(second).toBeDefined();
    next = second?.block as MdNode;
    caret = second?.caret ?? 0;
    for (const char of 'entwickelt') {
      next = insertAt(next, caret, char, key);
      caret += 1;
    }
    expect(textOfBlock(acceptStrikes(next))).toBe(
      'Es ist spürbar schneller und wurde entwickelt.'
    );
  });
});

describe('end-of-block typing (unchanged behaviour)', () => {
  it('appends and trims at the end', () => {
    const block = paragraphOf('p', 'Hallo');
    expect(
      textOfBlock(
        trimBlock(
          appendToBlock(block, 'x', () => block),
          1
        )
      )
    ).toBe('Hallo');
    expect(textOfBlock(trimBlock(block, 5))).toBe('');
  });
});
