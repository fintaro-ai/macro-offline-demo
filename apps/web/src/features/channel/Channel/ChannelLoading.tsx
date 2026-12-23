import { t } from '@app/lib/i18n';
import { LoadingSpinner } from '@core/component/LoadingSpinner';
import { followContentInsetBottom } from '@core/mobile/viewport-insets';

/** Shared Macro loader for target resolution and message loading. */
export function ChannelLoading() {
  return (
    <div
      ref={followContentInsetBottom}
      role="status"
      aria-label={t('channelView.loadingConversation')}
      class="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-5 py-6 touch:pt-(--mobile-content-inset-top) touch:pb-(--mobile-content-inset-bottom)"
    >
      <span class="sr-only">{t('channelView.loadingConversation')}</span>
      <div aria-hidden="true">
        <LoadingSpinner />
      </div>
    </div>
  );
}
