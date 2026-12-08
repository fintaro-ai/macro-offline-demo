import { t } from '@app/lib/i18n';
import { Marke } from '../kugel';

/**
 * What a person outside the IT sees on an IT page: the backend refused
 * (403), as the original sends anyone else away from the IT level.
 */
export function ItNoAccess(props: { onHome: () => void; onRetry: () => void }) {
  return (
    <main class="grid min-h-[70dvh] place-items-center p-6">
      <div class="ws-card ws-fade-up max-w-md p-8 text-center">
        <div class="flex justify-center">
          <Marke size={30} />
        </div>
        <h1 class="mt-6 text-2xl font-semibold tracking-tight">
          {t('workspaceIt.noAccessTitle')}
        </h1>
        <p class="mt-2 text-ws-muted">{t('workspaceIt.noAccessText')}</p>
        <div class="mt-6 flex justify-center gap-2">
          <button type="button" class="ws-btn" onClick={() => props.onRetry()}>
            {t('workspaceIt.retry')}
          </button>
          <button
            type="button"
            class="ws-btn ws-btn-primary"
            onClick={() => props.onHome()}
          >
            {t('workspaceIt.toWorkplace')}
          </button>
        </div>
      </div>
    </main>
  );
}

/** A read that failed for another reason. */
export function ItLoadError(props: { onRetry: () => void }) {
  return (
    <div class="px-4 py-10 md:px-8">
      <div class="ws-card mx-auto max-w-md p-6 text-center text-sm">
        <p class="text-ws-muted">{t('workspaceIt.loadError')}</p>
        <button
          type="button"
          class="ws-btn mt-4"
          onClick={() => props.onRetry()}
        >
          {t('workspaceIt.retry')}
        </button>
      </div>
    </div>
  );
}
