import { afterEach, describe, expect, it } from 'vitest';
import { traitsOf, verbFor } from './verb';

const PLAIN = { opens: false };
const OPENER = { opens: true };

describe('verbFor', () => {
  it('names a press by what it does and by the pointer', () => {
    const desktop = {
      typing: false,
      dragging: false,
      intent: 'press',
      touch: false,
    } as const;
    const phone = { ...desktop, touch: true };

    expect(verbFor(desktop, PLAIN)).toBe('click');
    expect(verbFor(phone, PLAIN)).toBe('tap');
    expect(verbFor(desktop, OPENER)).toBe('open');
    expect(verbFor(phone, OPENER)).toBe('open');
  });

  it('says that the cursor only points', () => {
    const pointing = {
      typing: false,
      dragging: false,
      intent: 'point',
      touch: false,
    } as const;

    expect(verbFor(pointing, OPENER)).toBe('point');
  });

  it('puts typing before the press that focused the field, and dragging first', () => {
    const typing = {
      typing: true,
      dragging: false,
      intent: 'press',
      touch: false,
    } as const;

    expect(verbFor(typing, OPENER)).toBe('type');
    expect(verbFor({ ...typing, touch: true }, PLAIN)).toBe('write');
    expect(verbFor({ ...typing, dragging: true }, PLAIN)).toBe('drag');
  });
});

describe('traitsOf', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('counts links, menu triggers and collapsed sections as openers, from inside too', () => {
    document.body.innerHTML = `
      <a href="#/tasks"><span id="in-link">Tasks</span></a>
      <button id="menu" aria-haspopup="menu">New</button>
      <button id="section" aria-expanded="false">Gallery</button>
      <button id="open-section" aria-expanded="true">Contrast</button>
      <button id="plain">Create</button>
    `;
    const element = (id: string) => document.getElementById(id) ?? undefined;

    expect(traitsOf(element('in-link'))).toEqual({ opens: true });
    expect(traitsOf(element('menu'))).toEqual({ opens: true });
    expect(traitsOf(element('section'))).toEqual({ opens: true });
    expect(traitsOf(element('open-section'))).toEqual({ opens: false });
    expect(traitsOf(element('plain'))).toEqual({ opens: false });
    expect(traitsOf(undefined)).toEqual({ opens: false });
  });
});
