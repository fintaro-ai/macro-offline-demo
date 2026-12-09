import './shared-artifact-page.css';
import { t } from '@app/lib/i18n';
import { Match, Switch } from 'solid-js';

/** What the public page of an artifact shows. */
export type SharedArtifactView =
  | { t: 'loading' }
  | { t: 'unavailable' }
  | { t: 'ready'; name: string; html: string };

/**
 * The public page of an artifact: the dashboard alone, full screen in its
 * sandboxed frame (scripts run, nothing else: no same-origin access, no
 * navigation, no forms), and a one-line footer with who it is for and where it
 * was made. No app header, no navigation; the colors follow the system.
 */
export function SharedArtifactPage(props: { view: SharedArtifactView }) {
  return (
    <div
      class="shared-artifact fixed inset-0 z-50 flex flex-col"
      data-testid="shared-artifact-page"
    >
      <main class="relative min-h-0 flex-1">
        <Switch>
          <Match when={props.view.t === 'loading'}>
            <p
              role="status"
              class="absolute inset-0 grid place-items-center text-sm"
              style={{ color: 'var(--shared-artifact-ink-muted)' }}
            >
              {t('artifacts.sharedPageLoading')}
            </p>
          </Match>
          <Match when={props.view.t === 'unavailable'}>
            <div
              role="alert"
              class="absolute inset-0 flex flex-col items-center justify-center gap-1 p-6 text-center"
            >
              <p class="font-medium">
                {t('artifacts.sharedPageUnavailableTitle')}
              </p>
              <p
                class="text-sm"
                style={{ color: 'var(--shared-artifact-ink-muted)' }}
              >
                {t('artifacts.sharedPageUnavailableDescription')}
              </p>
            </div>
          </Match>
          <Match when={props.view.t === 'ready' && props.view}>
            {(ready) => (
              <iframe
                title={ready().name}
                class="absolute inset-0 size-full border-0"
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                srcdoc={ready().html}
              />
            )}
          </Match>
        </Switch>
      </main>
      <footer class="shared-artifact__footer flex shrink-0 items-center justify-between gap-3 px-4 py-1.5 text-xs pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <span>{t('artifacts.sharedPageReadOnly')}</span>
        <span>{t('artifacts.sharedPageMadeWith')}</span>
      </footer>
    </div>
  );
}
