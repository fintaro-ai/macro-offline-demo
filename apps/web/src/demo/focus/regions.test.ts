import { afterEach, describe, expect, it } from 'vitest';
import {
  focusLeaves,
  leavesToDim,
  nearRect,
  regionOf,
  regionsToDim,
  revealPartsOf,
} from './regions';

/** The app's chrome as its structural markers draw it, with one dialog. */
function mountApp(): void {
  document.body.innerHTML = `
    <div data-ui="sidebar-rail"><button id="home">Home</button></div>
    <div data-resize-zone>
      <div data-split-pane="a">
        <div data-split-header><span id="title">Mail</span></div>
        <div data-view-shell-aside id="folders"><button id="inbox">Inbox</button></div>
        <div data-view-shell-main id="list"><div id="row">Row</div></div>
      </div>
      <div data-split-pane="b" id="second">
        <div data-split-header id="second-header"><button id="close">x</button></div>
        <div id="document">Text</div>
      </div>
    </div>
    <div role="dialog" id="dialog"><div data-split-pane="c"><button id="ok">OK</button></div></div>
  `;
}

const byId = (id: string) => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('revealPartsOf', () => {
  it('names every part an element lies in', () => {
    mountApp();
    expect(revealPartsOf(byId('home'))).toEqual(['rail']);
    expect(revealPartsOf(byId('inbox'))).toEqual(['sidebar']);
    expect(revealPartsOf(byId('title'))).toEqual(['header']);
    // A header in the second split: both the header and the split.
    expect(revealPartsOf(byId('close'))).toEqual(['header', 'panes']);
    expect(revealPartsOf(byId('row'))).toEqual([]);
    expect(revealPartsOf(null)).toEqual([]);
  });
});

describe('focusLeaves', () => {
  it('keeps the innermost regions and nothing inside a dialog', () => {
    mountApp();
    const leaves = focusLeaves();
    const ids = leaves.map(
      (leaf) => leaf.id || leaf.getAttribute('data-ui') || leaf.tagName
    );
    expect(ids).toEqual([
      'sidebar-rail',
      'DIV', // the first split's header
      'folders',
      'list',
      'second-header',
    ]);
  });
});

describe('leavesToDim', () => {
  it('dims what is unrelated to the region in focus, but not its own header', () => {
    mountApp();
    const leaves = focusLeaves();
    const dimmed = leavesToDim(leaves, regionOf(byId('row')));
    expect(dimmed).toContain(byId('folders'));
    expect(dimmed).toContain(byId('second-header'));
    expect(dimmed.some((leaf) => leaf.matches('[data-ui]'))).toBe(true);
    expect(dimmed).not.toContain(byId('list'));
    expect(dimmed).not.toContain(byId('title').parentElement);
  });

  it('keeps every leaf inside a focused split sharp', () => {
    mountApp();
    const dimmed = leavesToDim(focusLeaves(), regionOf(byId('document')));
    expect(dimmed).not.toContain(byId('second-header'));
    expect(dimmed).toContain(byId('list'));
  });

  it('dims every leaf while focus is in a dialog, except one holding an overlay', () => {
    mountApp();
    byId('folders').insertAdjacentHTML('beforeend', '<div role="menu"></div>');
    const dimmed = leavesToDim(focusLeaves(), undefined);
    expect(dimmed).toContain(byId('list'));
    expect(dimmed).not.toContain(byId('folders'));
  });
});

describe('regionsToDim', () => {
  it('dims a split out of focus as a whole, also its unmarked content', () => {
    mountApp();
    const dimmed = regionsToDim(regionOf(byId('row')));
    expect(dimmed).toContain(byId('second'));
    // Its header and document are dimmed with it, not one by one.
    expect(dimmed).not.toContain(byId('second-header'));
    expect(dimmed).toContain(byId('folders'));
    expect(dimmed).not.toContain(byId('list'));
    expect(dimmed).not.toContain(byId('title').parentElement);
    expect(dimmed).not.toContain(byId('dialog').firstElementChild);
  });

  it('dims every split when the rail is in focus', () => {
    mountApp();
    const dimmed = regionsToDim(regionOf(byId('home')));
    expect(dimmed).toContain(byId('second'));
    expect(dimmed).toContain(byId('second').previousElementSibling);
    expect(dimmed.some((region) => region.matches('[data-ui]'))).toBe(false);
  });

  it('keeps the focused split sharp and dims the other', () => {
    mountApp();
    const dimmed = regionsToDim(regionOf(byId('document')));
    expect(dimmed).not.toContain(byId('second'));
    expect(dimmed).not.toContain(byId('second-header'));
    expect(dimmed).toContain(byId('second').previousElementSibling);
  });

  it('leaves a split holding an open menu to its leaves', () => {
    mountApp();
    byId('document').insertAdjacentHTML('beforeend', '<div role="menu"></div>');
    const dimmed = regionsToDim(regionOf(byId('row')));
    expect(dimmed).not.toContain(byId('second'));
    expect(dimmed).toContain(byId('second-header'));
  });
});

describe('nearRect', () => {
  const rect = { left: 0, top: 0, right: 60, bottom: 800 };

  it('takes points inside and within the slack', () => {
    expect(nearRect(rect, { x: 30, y: 400 }, 32)).toBe(true);
    expect(nearRect(rect, { x: 90, y: 400 }, 32)).toBe(true);
    expect(nearRect(rect, { x: 93, y: 400 }, 32)).toBe(false);
  });

  it('never takes an empty rectangle', () => {
    expect(
      nearRect({ left: 0, top: 0, right: 0, bottom: 0 }, { x: 0, y: 0 }, 32)
    ).toBe(false);
  });
});
