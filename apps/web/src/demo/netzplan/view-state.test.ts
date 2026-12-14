import { afterEach, describe, expect, it } from 'vitest';
import {
  clearNetzplanView,
  NETZPLAN_VIEW_KEY,
  parseNetzplanView,
  readNetzplanView,
  writeNetzplanView,
} from './view-state';

afterEach(() => {
  localStorage.clear();
});

describe('the Netzplan view choice', () => {
  it('opens the list on a phone and the map elsewhere until chosen', () => {
    expect(readNetzplanView(true)).toBe('list');
    expect(readNetzplanView(false)).toBe('map');
  });

  it('keeps the chosen view on every layout until the shell resets', () => {
    writeNetzplanView('list');
    expect(localStorage.getItem(NETZPLAN_VIEW_KEY)).toBe('list');
    expect(readNetzplanView(false)).toBe('list');
    writeNetzplanView('map');
    expect(readNetzplanView(true)).toBe('map');

    clearNetzplanView();
    expect(readNetzplanView(true)).toBe('list');
  });

  it('reads anything else as the default', () => {
    expect(parseNetzplanView('grid', false)).toBe('map');
    expect(parseNetzplanView('{"view":"list"}', true)).toBe('list');
  });
});
