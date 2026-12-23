import {
  defineTourTargets,
  tourTarget as tourTargetRef,
} from '@ui/components/Tour';
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  byData,
  byHref,
  byRole,
  byText,
  byTour,
  FOCUSED,
} from '../core/target';
import {
  AGENT_UI_ATTRIBUTE,
  accessibleName,
  findTarget,
  findTargets,
  hitElement,
} from './targets';

/** jsdom lays nothing out: every element gets a box, hidden ones none. */
function stubLayout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function box(this: Element) {
      const hidden = this.closest('[data-no-box]') !== null;
      const size = hidden ? 0 : 100;
      return new DOMRect(10, 10, size, hidden ? 0 : 20);
    }
  );
}

function render(html: string): void {
  document.body.innerHTML = html;
}

describe('findTarget', () => {
  beforeEach(() => {
    stubLayout();
    // Nothing is hit by default: every match counts as covered but shown.
    document.elementsFromPoint = () => [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('finds a text in the body of a mail, which has a tree of its own', () => {
    render('<main><p>Betreff</p><div data-body></div></main>');
    const host = document.querySelector('[data-body]');
    const body = host?.attachShadow({ mode: 'open' });
    if (body) body.innerHTML = '<p>Passt eine Antwort bis Freitag?</p>';

    const found = findTarget(byText('bis Freitag', { contains: true }));
    expect(found?.textContent).toBe('Passt eine Antwort bis Freitag?');
    expect(findTarget(byText('Betreff'))?.tagName).toBe('P');
  });

  it('finds a button by its role and whole name, ignoring case and spacing', () => {
    render(`
      <button id="new">  Neu </button>
      <button id="renew">Neu laden</button>
      <div role="button" id="custom" aria-label="Neu">+</div>
    `);

    const found = findTargets(byRole('button', 'neu')).map(
      (element) => element.id
    );

    expect(found).toEqual(['custom', 'new']);
    expect(
      findTarget(byRole('button', 'Neu', { contains: true, nth: 2 }))?.id
    ).toBe('renew');
  });

  it('names a field by its label, its aria-label or its placeholder', () => {
    render(`
      <label for="mail">E-Mail</label><input id="mail" />
      <input id="search" type="search" placeholder="Aufgaben suchen" />
      <div id="editor" contenteditable="true" aria-label="Title"></div>
      <span id="by" >Betreff</span><textarea id="subject" aria-labelledby="by"></textarea>
    `);

    expect(findTarget(byRole('textbox', 'E-Mail'))?.id).toBe('mail');
    expect(findTarget(byRole('textbox', /suchen/))?.id).toBe('search');
    expect(findTarget(byRole('textbox', 'Title'))?.id).toBe('editor');
    expect(findTarget(byRole('textbox', 'Betreff'))?.id).toBe('subject');
  });

  it('lets an explicit role replace the native one', () => {
    render(`<button role="tab" id="tab">Liste</button>`);

    expect(findTarget(byRole('button', 'Liste'))).toBeUndefined();
    expect(findTarget(byRole('tab', 'Liste'))?.id).toBe('tab');
  });

  it('resolves inside another target only', () => {
    render(`
      <button id="outside">Erstellen</button>
      <div role="dialog" aria-label="New task"><button id="inside">Erstellen</button></div>
    `);

    const inside = byRole('button', 'Erstellen', {
      within: byRole('dialog', 'New task'),
    });

    expect(findTarget(inside)?.id).toBe('inside');
    expect(
      findTarget(
        byRole('button', 'Erstellen', { within: byRole('dialog', 'Other') })
      )
    ).toBeUndefined();
  });

  it('takes the innermost element that shows a text', () => {
    render(`
      <div id="row"><span id="name">Sophie Wagner <span id="mail">sophie.wagner@alpenblick.example</span></span></div>
    `);

    expect(findTarget(byText('Sophie Wagner'))).toBeUndefined();
    expect(findTarget(byText('Sophie Wagner', { contains: true }))?.id).toBe(
      'name'
    );
    expect(findTarget(byText(/alpenblick\.example$/))?.id).toBe('mail');
  });

  it('reads a list of names and values', () => {
    render(`<dl><dt>Offers</dt><dd id="value">3 of 8</dd></dl>`);
    expect(findTarget(byText('3 of 8'))?.id).toBe('value');
  });

  it('finds links by where they lead and elements by one data attribute', () => {
    render(`
      <a id="tasks" href="#/tasks">Aufgaben</a>
      <button id="rail" data-sidebar-next-item="tasks">Aufgaben</button>
      <div id="first" data-date-index="0"></div>
    `);

    expect(findTarget(byHref('/tasks'))?.id).toBe('tasks');
    expect(findTarget(byData('sidebar-next-item', 'tasks'))?.id).toBe('rail');
    expect(findTarget(byData('date-index'))?.id).toBe('first');
  });

  it("leaves out what is not shown and the agent's own controls", () => {
    render(`
      <button id="unsized" data-no-box>Weiter</button>
      <div hidden><button id="hidden">Weiter</button></div>
      <div inert><button id="inert">Weiter</button></div>
      <div ${AGENT_UI_ATTRIBUTE}><button id="agent">Weiter</button></div>
      <div aria-hidden="true"><button id="sheet">Weiter</button></div>
    `);

    const found = findTargets(byRole('button', 'Weiter')).map(
      (element) => element.id
    );

    // A sheet's host can be aria-hidden while the sheet is what is on screen.
    expect(found).toEqual(['sheet']);
  });

  it('prefers the match a press can reach over one that is covered', () => {
    render(`
      <button id="behind">Öffnen</button>
      <div role="dialog"><button id="front"><span id="label">Öffnen</span></button></div>
    `);
    const label = document.getElementById('label');
    document.elementsFromPoint = () => (label ? [label] : []);

    expect(findTarget(byRole('button', 'Öffnen'))?.id).toBe('front');
    const front = document.getElementById('front');
    expect(front && hitElement(front)).toBe(label);
  });

  it("reaches through the agent's own UI when testing what a press hits", () => {
    render(`
      <button id="row">Zeile</button>
      <div ${AGENT_UI_ATTRIBUTE} id="bar"></div>
    `);
    const row = document.getElementById('row');
    const bar = document.getElementById('bar');
    document.elementsFromPoint = () => (row && bar ? [bar, row] : []);

    expect(row && hitElement(row)).toBe(row);
  });

  it('resolves the element that has the focus', () => {
    render(`<input id="field" />`);
    document.getElementById('field')?.focus();

    expect(findTarget(FOCUSED)?.id).toBe('field');
  });

  it("resolves a target of the app's tour registry", () => {
    const targets = defineTourTargets('agent-test', ['list'], { scope: 'app' });
    render(`<section id="list"></section>`);
    const list = document.getElementById('list');

    createRoot((dispose) => {
      const register = tourTargetRef(targets.list);
      if (list instanceof HTMLElement) register(list);

      expect(findTarget(byTour(targets.list))?.id).toBe('list');
      dispose();
    });
    expect(findTarget(byTour(targets.list))).toBeUndefined();
  });
});

describe('accessibleName', () => {
  it('reads an image by its alternative text', () => {
    render(`<img id="logo" alt="Alpenblick" />`);
    const logo = document.getElementById('logo');

    expect(logo && accessibleName(logo)).toBe('Alpenblick');
  });
});
