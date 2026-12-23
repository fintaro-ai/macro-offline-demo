/** The visitor's own choices outlast a show, also one that a reload ends. */
import { t } from '@app/lib/i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readSidebarCollapsed,
  SIDEBAR_COLLAPSED_KEY,
} from '../../url-state/carry';
import { foldSidebars } from './sidebars';

const HOME = 'home-list';
const MAIL = 'email-list';

vi.mock('../../../components/view-shell/ViewShell', () => ({
  asideCollapsedPreferenceKey: (view: string) => `${view}-list`,
}));

let folded: boolean;
let button: HTMLButtonElement;

/** The app's navigation: one button that stores what it does. */
function navigation(): HTMLButtonElement {
  const element = document.createElement('button');
  const name = () =>
    element.setAttribute(
      'aria-label',
      t(folded ? 'nav.expandSidebar' : 'nav.collapseSidebar')
    );
  element.addEventListener('click', () => {
    folded = !folded;
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(folded));
    name();
  });
  name();
  return element;
}

beforeEach(() => {
  // jsdom has no `CSS`; the names here need no escaping.
  vi.stubGlobal('CSS', { escape: (text: string) => text });
  localStorage.clear();
  localStorage.setItem(HOME, 'false');
  folded = false;
  button = navigation();
  document.body.append(button);
});
afterEach(() => {
  button.remove();
  vi.unstubAllGlobals();
});

const stored = () => ({
  home: localStorage.getItem(HOME),
  mail: localStorage.getItem(MAIL),
  navigation: localStorage.getItem(SIDEBAR_COLLAPSED_KEY),
});
const OWN = { home: 'false', mail: null, navigation: null };

describe('foldSidebars', () => {
  it('folds the lists and the navigation, and gives them back', async () => {
    const unfold = foldSidebars();
    expect(folded).toBe(true);
    expect(stored()).toMatchObject({ home: 'true', mail: 'true' });
    await Promise.resolve();

    unfold();
    expect(folded).toBe(false);
    expect(stored()).toEqual(OWN);
  });

  it('keeps a navigation folded that opens anew, and the address as it was', () => {
    const unfold = foldSidebars();
    // A screen without the navigation, then one that has it again.
    button.remove();
    folded = localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    button = navigation();
    document.body.append(button);
    expect(folded).toBe(true);
    expect(readSidebarCollapsed()).toBe(false);

    unfold();
    expect(folded).toBe(false);
    expect(stored()).toEqual(OWN);
  });

  it('leaves a navigation folded that the visitor had folded', () => {
    button.click();
    expect(stored().navigation).toBe('true');

    foldSidebars()();
    expect(folded).toBe(true);
    expect(stored().navigation).toBe('true');
  });

  it('leaves nothing folded for the next load of a page that goes away', () => {
    const unfold = foldSidebars();
    window.dispatchEvent(new Event('pagehide'));

    expect(stored()).toEqual(OWN);
    unfold();
  });
});
