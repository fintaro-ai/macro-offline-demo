/**
 * The app's own lists stay folded while a show plays: its pictures show one
 * thing at a time, and a list beside it tells another story. The visitor's
 * own choices are back when the show ends.
 */
import { t } from '@app/lib/i18n';
import { asideCollapsedPreferenceKey } from '../../../components/view-shell/ViewShell';
import { detach } from '../../runtime/timing';
import {
  holdSidebarChoice,
  readSidebarCollapsed,
  SIDEBAR_COLLAPSED_KEY,
} from '../../url-state/carry';

/** The views a show may open; each reads its choice as it opens. */
const VIEWS = [
  'agents',
  'home',
  'email',
  'channels',
  'calls',
  'documents',
  'tasks',
] as const;
const FOLDED = 'true';
const LOOK_AGAIN_MS = 200;

function navigationButton(label: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `button[aria-label="${CSS.escape(label)}"]`
  );
}

/** What was stored under `key`; the returned function stores it again. */
function keep(key: string): () => void {
  const value = localStorage.getItem(key);
  return () => {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  };
}

/**
 * The app's navigation reads what is stored only as it opens, so the one on
 * screen gets a press of its own button. It may still be loading.
 */
async function foldNavigation(wanted: () => boolean): Promise<void> {
  const collapse = t('nav.collapseSidebar');
  const expand = t('nav.expandSidebar');
  while (wanted()) {
    const button = navigationButton(collapse);
    if (button) {
      button.click();
      return;
    }
    if (navigationButton(expand)) return;
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
  }
}

/** Folds them; returns what gives them back, which may be called again. */
export function foldSidebars(): () => void {
  const releaseAddress = holdSidebarChoice();
  const unfolded = !readSidebarCollapsed();
  // The navigation opens anew after a screen without one: it stays folded.
  const keys = [
    SIDEBAR_COLLAPSED_KEY,
    ...VIEWS.map(asideCollapsedPreferenceKey),
  ];
  const choices = keys.map(keep);
  const restoreChoices = () => {
    for (const restore of choices) restore();
  };
  for (const key of keys) localStorage.setItem(key, FOLDED);
  // A reload or a closed tab ends the show without another word.
  window.addEventListener('pagehide', restoreChoices);

  let playing = true;
  detach(
    foldNavigation(() => playing),
    'folding the navigation'
  );

  return () => {
    if (!playing) return;
    playing = false;
    window.removeEventListener('pagehide', restoreChoices);
    if (unfolded) navigationButton(t('nav.expandSidebar'))?.click();
    restoreChoices();
    releaseAddress();
  };
}
