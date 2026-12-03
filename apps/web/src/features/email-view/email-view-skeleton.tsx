import { ViewSkeleton } from '@app/components/view-shell/ViewSkeleton';
import { t } from '@app/lib/i18n';

/** Email while its code loads: the inbox sidebar and the searchable list. */
export function EmailViewSkeleton() {
  return (
    <ViewSkeleton.Root asidePreferenceKey="email">
      <ViewSkeleton.Sidebar
        title={t('mailView.title')}
        createLabel={t('mailView.newEmail')}
      />
      <ViewSkeleton.Main
        title={t('viewMenus.inbox')}
        tabs={[t('viewMenus.signal'), t('viewMenus.noise')]}
        controls={[2, 1, '+ New', 1]}
        searchPlaceholder={t('mailView.searchEmail')}
      />
    </ViewSkeleton.Root>
  );
}
