/**
 * A press on a composer is meant for its text, and a letter beside every
 * field does not reach the app's shortcuts.
 *
 *   bunx vitest run --project demo src/demo/agent/show/practice/their-page.test.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markAgentKey } from '../../../agent-keys';
import { easeTheirPage } from './their-page';

const shortcut = vi.fn();
let stop: () => void;

const at = (id: string) => document.getElementById(id)!;

function press(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', { bubbles: true, ...init });
}

beforeEach(() => {
  document.body.innerHTML = `
    <main id="page" tabindex="-1">
      <div data-agent-composer="chat">
        <div id="words" contenteditable="true" tabindex="0">Darf das</div>
        <div id="strip"><button id="send">Senden</button></div>
      </div>
      <div role="menu"><div id="entry" role="menuitem" tabindex="-1"></div></div>
      <p id="beside"></p>
    </main>`;
  document.addEventListener('keydown', shortcut, true);
  stop = easeTheirPage();
});

afterEach(() => {
  stop();
  document.removeEventListener('keydown', shortcut, true);
  shortcut.mockReset();
});

describe('the page beside a task', () => {
  it.each([
    ['strip', 'words', true],
    ['send', undefined, false],
    ['beside', undefined, false],
  ])('a press on %s puts the cursor in %s', (id, focused, kept) => {
    const event = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    at(id).dispatchEvent(event);
    expect(document.activeElement).toBe(focused ? at(focused) : document.body);
    expect(event.defaultPrevented).toBe(kept);
    if (focused) expect(getSelection()?.isCollapsed).toBe(true);
  });

  it.each<[string, string, KeyboardEventInit, boolean]>([
    ['a letter beside a field', 'beside', { key: 'c' }, false],
    ['a letter in a field', 'words', { key: 'c' }, true],
    ['a letter in a menu', 'entry', { key: 'c' }, true],
    ['the space bar', 'send', { key: ' ' }, true],
    ['Escape', 'beside', { key: 'Escape' }, true],
    ['a combination', 'beside', { key: 'k', ctrlKey: true }, true],
  ])('%s', (_, id, init, reaches) => {
    at(id).dispatchEvent(press(init));
    expect(shortcut).toHaveBeenCalledTimes(reaches ? 1 : 0);
  });

  it('lets a shortcut of the figure through', () => {
    at('beside').dispatchEvent(markAgentKey(press({ key: 'c' })));
    expect(shortcut).toHaveBeenCalledOnce();
  });

  it('is as it was once the task is over', () => {
    stop();
    at('beside').dispatchEvent(press({ key: 'c' }));
    expect(shortcut).toHaveBeenCalledOnce();
  });
});
