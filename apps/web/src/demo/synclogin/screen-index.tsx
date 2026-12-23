import { t } from '@app/lib/i18n';
import { For } from 'solid-js';
import { SYNCLOGIN_SCREENS, syncloginScreenHref } from './screen-list';

/** One request's page needs the request; the list leads there. */
const LINKED_SCREENS = SYNCLOGIN_SCREENS.filter(
  (screen) => screen !== 'approve'
);

/**
 * The SyncLogin screens as links, one per screen: the route's index and the
 * demo controls' section both render it. Demo tools only, through their gates.
 */
export function SyncloginScreenIndex() {
  return (
    <nav aria-label={t('demoSynclogin.name')} class="flex flex-col gap-1">
      <ul class="flex flex-col gap-0.5">
        <For each={LINKED_SCREENS}>
          {(screen) => (
            <li>
              <a
                href={syncloginScreenHref(screen)}
                class="block rounded-lg px-2.5 py-1.5 font-mono text-sm text-ink outline-none not-touch:hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ink"
              >
                {screen}
              </a>
            </li>
          )}
        </For>
      </ul>
    </nav>
  );
}
