import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { measuredBox, tightTarget, typesInto, typingTarget } from './tighten';

const VIEWPORT = { width: 1440, height: 900 };

type Rect = { left: number; top: number; width: number; height: number };

function rectOf(box: Rect): DOMRect {
  return {
    ...box,
    x: box.left,
    y: box.top,
    right: box.left + box.width,
    bottom: box.top + box.height,
    toJSON: () => box,
  };
}

/** jsdom lays nothing out: each element gets the box the test gives it. */
function place(element: Element, box: Rect) {
  element.getBoundingClientRect = () => rectOf(box);
}

let rangeBox: Rect | undefined;

beforeEach(() => {
  vi.stubGlobal('innerWidth', VIEWPORT.width);
  vi.stubGlobal('innerHeight', VIEWPORT.height);
  rangeBox = undefined;
  Range.prototype.getBoundingClientRect = () =>
    rectOf(rangeBox ?? { left: 0, top: 0, width: 0, height: 0 });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('tightTarget', () => {
  it('keeps a small control whole', () => {
    const button = document.createElement('button');
    button.textContent = 'Copy link';
    document.body.append(button);
    place(button, { left: 600, top: 300, width: 96, height: 32 });

    expect(tightTarget(button, 'press', VIEWPORT)).toBe(button);
  });

  it('marks the text of a wide block, not the block', () => {
    const line = document.createElement('span');
    line.textContent = 'Ideas backlog 2027';
    document.body.append(line);
    place(line, { left: 280, top: 200, width: 900, height: 24 });
    rangeBox = { left: 280, top: 202, width: 160, height: 20 };

    const tight = tightTarget(line, 'point', VIEWPORT);
    expect(tight).toBeInstanceOf(Range);
    expect(measuredBox(tight)).toEqual(rangeBox);
  });

  it('narrows a press into a large area to the control it reaches', () => {
    const pane = document.createElement('section');
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    const cell = document.createElement('span');
    cell.textContent = 'Donautal';
    row.append(cell);
    pane.append(row);
    document.body.append(pane);
    place(pane, { left: 280, top: 80, width: 900, height: 760 });
    place(row, { left: 280, top: 440, width: 900, height: 40 });
    place(cell, { left: 300, top: 450, width: 80, height: 20 });
    document.elementsFromPoint = () => [cell, row, pane, document.body];

    expect(tightTarget(pane, 'press', VIEWPORT)).toBe(row);
  });

  it('leaves a large area it only points at to the ring', () => {
    const pane = document.createElement('section');
    pane.append(document.createElement('button'));
    document.body.append(pane);
    place(pane, { left: 280, top: 80, width: 900, height: 760 });

    expect(tightTarget(pane, 'point', VIEWPORT)).toBe(pane);
  });

  it('ignores the agent’s own layer under the aim point', () => {
    const pane = document.createElement('section');
    document.body.append(pane);
    const layer = document.createElement('div');
    layer.setAttribute('data-demo-agent-ui', '');
    document.body.append(layer);
    place(pane, { left: 280, top: 80, width: 900, height: 760 });
    document.elementsFromPoint = () => [layer, pane];

    expect(tightTarget(pane, 'press', VIEWPORT)).toBe(pane);
  });
});

describe('typingTarget', () => {
  it('marks the paragraph the caret is in, not the editor', () => {
    const editor = document.createElement('div');
    editor.contentEditable = 'true';
    const first = document.createElement('p');
    first.textContent = 'First line';
    const second = document.createElement('p');
    second.textContent = 'Review a customer check-in';
    editor.append(first, second);
    document.body.append(editor);
    // jsdom has no layout, so it does not know an editable element as such.
    Object.defineProperty(editor, 'isContentEditable', { value: true });
    place(editor, { left: 280, top: 80, width: 900, height: 760 });
    place(second, { left: 300, top: 140, width: 860, height: 24 });
    rangeBox = { left: 300, top: 142, width: 210, height: 20 };

    const text = second.firstChild;
    if (!text) throw new Error('no text');
    getSelection()?.collapse(text, 6);

    const tight = typingTarget(editor, VIEWPORT);
    expect(measuredBox(tight)).toEqual(rangeBox);
  });

  it('marks an editor the agent holds by its paragraph before the first key', () => {
    const editor = document.createElement('div');
    editor.contentEditable = 'true';
    editor.tabIndex = 0;
    const line = document.createElement('p');
    line.textContent = 'Agenda for Thursday';
    editor.append(line);
    document.body.append(editor);
    Object.defineProperty(editor, 'isContentEditable', { value: true });
    place(editor, { left: 280, top: 80, width: 900, height: 760 });
    place(line, { left: 300, top: 100, width: 860, height: 24 });
    rangeBox = { left: 300, top: 102, width: 170, height: 20 };

    // Not yet held: the spotlight leaves the large editor to the ring.
    expect(typesInto(editor)).toBe(false);

    editor.focus();
    const text = line.firstChild;
    if (!text) throw new Error('no text');
    getSelection()?.collapse(text, 6);

    // Held, typing not started: already narrowed to the caret's paragraph.
    expect(typesInto(editor)).toBe(true);
    expect(measuredBox(typingTarget(editor, VIEWPORT))).toEqual(rangeBox);
  });

  it('does not treat a held plain field or a pane around the editor as typed into', () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    expect(typesInto(input)).toBe(false);

    const pane = document.createElement('section');
    const editor = document.createElement('div');
    editor.tabIndex = 0;
    Object.defineProperty(editor, 'isContentEditable', { value: true });
    pane.append(editor);
    document.body.append(pane);
    editor.focus();
    expect(typesInto(pane)).toBe(false);
  });

  it('marks a plain field whole', () => {
    const input = document.createElement('input');
    document.body.append(input);
    expect(typingTarget(input, VIEWPORT)).toBe(input);
  });
});
