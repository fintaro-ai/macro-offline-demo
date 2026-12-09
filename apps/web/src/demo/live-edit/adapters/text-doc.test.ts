/**
 * The text model of the code and HTML scenes on plain strings: typing at a
 * caret, typing over a selection, goto and select by phrase in either
 * language, several agents at once (their carets move with the others'
 * edits), and a visitor's edit adopted as a minimal change.
 */
import { describe, expect, it } from 'vitest';
import {
  adoptText,
  applyTextOp,
  createTextDoc,
  diffChange,
  findRange,
  lineRange,
  mapPosition,
  selectionOf,
} from './text-doc';

const insert = (text: string) => ({ kind: 'insert', target: 'main', text });

describe('text-doc', () => {
  it('types at the end, takes slips back, and a new agent starts at the end', () => {
    const doc = createTextDoc('ab');
    applyTextOp(doc, 'a', insert('cx'), 'en');
    applyTextOp(doc, 'a', { kind: 'delete', target: 'main', count: 1 }, 'en');
    applyTextOp(doc, 'a', insert('d'), 'en');
    expect(doc.text).toBe('abcd');
    expect(selectionOf(doc, 'a')).toEqual({ anchor: 4, head: 4 });
  });

  it('goes to a phrase and types there; typing over a selection replaces it', () => {
    const doc = createTextDoc('if (total > entry.from) rate = 1;');
    applyTextOp(doc, 'a', { kind: 'select', find: 'total > entry.from' }, 'en');
    applyTextOp(doc, 'a', insert('total >= entry.from'), 'en');
    expect(doc.text).toBe('if (total >= entry.from) rate = 1;');
    applyTextOp(doc, 'a', { kind: 'goto', before: 'rate' }, 'en');
    applyTextOp(doc, 'a', insert('let '), 'en');
    expect(doc.text).toBe('if (total >= entry.from) let rate = 1;');
  });

  it('reads a phrase in the language of the world', () => {
    const doc = createTextDoc('Hallo Welt, hello world');
    const find = { de: 'Welt', en: 'world' };
    expect(applyTextOp(doc, 'a', { kind: 'select', find }, 'de')).toBeDefined();
    expect(selectionOf(doc, 'a')).toEqual({ anchor: 6, head: 10 });
    applyTextOp(doc, 'a', { kind: 'select', find }, 'en');
    expect(selectionOf(doc, 'a')).toEqual({ anchor: 18, head: 23 });
  });

  it('leaves the text and the caret alone for a phrase that is not there', () => {
    const doc = createTextDoc('abc');
    expect(
      applyTextOp(doc, 'a', { kind: 'goto', after: 'zzz' }, 'en')
    ).toBeUndefined();
    expect(doc.text).toBe('abc');
  });

  it('moves one agent by line and by start and end', () => {
    const doc = createTextDoc('one\ntwo\nthree');
    applyTextOp(doc, 'a', { kind: 'goto', line: 2 }, 'en');
    expect(selectionOf(doc, 'a')).toEqual({ anchor: 4, head: 4 });
    applyTextOp(doc, 'a', { kind: 'goto', line: 2, at: 'end' }, 'en');
    expect(selectionOf(doc, 'a')).toEqual({ anchor: 7, head: 7 });
    applyTextOp(doc, 'a', { kind: 'goto', to: 'start' }, 'en');
    expect(selectionOf(doc, 'a')).toEqual({ anchor: 0, head: 0 });
    expect(lineRange('one\ntwo', 3)).toBeUndefined();
    expect(findRange('aXbXc', 'X', 2)).toEqual({ from: 3, to: 4 });
  });

  it('carries every other agent across an edit, so two writers never cross', () => {
    const doc = createTextDoc('AAAA\nBBBB');
    applyTextOp(doc, 'one', { kind: 'goto', to: 'start' }, 'en');
    applyTextOp(doc, 'two', { kind: 'goto', to: 'end' }, 'en');
    applyTextOp(doc, 'one', insert('xx'), 'en');
    applyTextOp(doc, 'two', insert('yy'), 'en');
    applyTextOp(doc, 'one', insert('zz'), 'en');
    expect(doc.text).toBe('xxzzAAAA\nBBBByy');
  });

  it('adopts a visitor edit as one minimal change and keeps the carets honest', () => {
    const doc = createTextDoc('hello world');
    applyTextOp(doc, 'a', { kind: 'goto', after: 'hello' }, 'en');
    adoptText(doc, 'hello brave world');
    expect(doc.text).toBe('hello brave world');
    expect(diffChange('abcdef', 'abXef')).toEqual({
      from: 2,
      to: 4,
      insert: 'X',
    });
    expect(diffChange('same', 'same')).toBeUndefined();
    // An edit in front moves the caret along; one behind leaves it.
    adoptText(doc, '>> hello brave world');
    expect(selectionOf(doc, 'a').head).toBe(8);
  });

  it('maps positions across a replacement', () => {
    const change = { from: 2, to: 4, insert: 'abc' };
    expect(mapPosition(1, change)).toBe(1);
    expect(mapPosition(3, change)).toBe(5);
    expect(mapPosition(6, change)).toBe(7);
  });
});
