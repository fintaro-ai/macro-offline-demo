import { t } from '@app/lib/i18n';
import { APP_NAME } from '@core/constant/appName';
import { useAddInboxFlow, useEmailLinksStatus } from '@core/email-link';
import { fireAndForget } from '@core/util/fireAndForget';
import EmptyStateEmailGraphic from '@design/empty-state-email.svg';
import EmptyStateInboxTrayGraphic from '@design/empty-state-inbox-tray.svg';
import EmptyStateNoFilterMatchGraphic from '@design/empty-state-no-filter-match.svg';
import EmptyStateNoSearchMatchGraphic from '@design/empty-state-no-search-match.svg';
import { useEmailProviderAvailability } from '@queries/auth/outlook-link';
import { FOCUS_WINDOW_DAYS } from '@queries/email/focus';
import { EmptyStatePanel } from '@ui';
import { Match, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { canSearchEmailTab } from '../constants';
import { useEmailView } from '../email-view-context';
import { emailSearchScopeLabel } from '../search/email-search-scope';
import type { EmailTab } from '../types';

function tabCopy(tab: EmailTab): { title: string; description: string } {
  return match(tab)
    .with('important', () => ({
      title: t('emailEmpty.importantTitle'),
      description: t('emailEmpty.importantDescription'),
    }))
    .with('noise', () => ({
      title: t('emailEmpty.noiseTitle'),
      description: t('emailEmpty.noiseDescription'),
    }))
    .with('favorites', () => ({
      title: t('emailEmpty.favoritesTitle'),
      description: t('emailEmpty.favoritesDescription'),
    }))
    .with('sent', () => ({
      title: t('emailEmpty.sentTitle'),
      description: t('emailEmpty.sentDescription'),
    }))
    .with('scheduled', () => ({
      title: t('emailEmpty.scheduledTitle'),
      description: t('emailEmpty.scheduledDescription'),
    }))
    .with('reminders', () => ({
      title: t('emailEmpty.remindersTitle'),
      description: t('emailEmpty.remindersDescription'),
    }))
    .with('calendar', () => ({
      title: t('emailEmpty.calendarTitle'),
      description: t('emailEmpty.calendarDescription'),
    }))
    .with('drafts', () => ({
      title: t('emailEmpty.draftsTitle'),
      description: t('emailEmpty.draftsDescription'),
    }))
    .with('shared', () => ({
      title: t('emailEmpty.sharedTitle'),
      description: t('emailEmpty.sharedDescription'),
    }))
    .with('archived', () => ({
      title: t('emailEmpty.archivedTitle'),
      description: t('emailEmpty.archivedDescription'),
    }))
    .with('focus', () => ({
      title: t('emailEmpty.focusTitle'),
      description: t('emailEmpty.focusDescription', {
        count: FOCUS_WINDOW_DAYS,
      }),
    }))
    .with('spam', () => ({
      title: t('emailEmpty.spamTitle'),
      description: t('emailEmpty.spamDescription'),
    }))
    .with('trash', () => ({
      title: t('emailEmpty.trashTitle'),
      description: t('emailEmpty.trashDescription'),
    }))
    .with('all', () => ({
      title: t('emailEmpty.allTitle'),
      description: t('emailEmpty.allDescription'),
    }))
    .exhaustive();
}

export function EmailEmptyState() {
  const {
    state,
    parsedSearch,
    setInboxIds,
    setTab,
    filtersChanged,
    clearFilters,
  } = useEmailView();
  const emailActive = useEmailLinksStatus();
  const startAddInbox = useAddInboxFlow();
  const providers = useEmailProviderAvailability();
  // Spam and Trash have no search; text typed on another tab stays behind.
  const searchText = () =>
    canSearchEmailTab(state.tab) ? parsedSearch().query : '';
  const searchedView = () => {
    const scope = parsedSearch().scope;
    return scope ? emailSearchScopeLabel(scope) : undefined;
  };
  const noInboxesSelected = () => state.inboxIds?.length === 0;

  // These states fill the list pane, which is narrow beside the reading pane,
  // so they center in it instead of hugging the sidebar.
  return (
    <Switch>
      <Match when={!emailActive() && providers.mailboxUnavailable()}>
        <EmptyStatePanel
          graphic={EmptyStateEmailGraphic}
          title={t('emailEmpty.unavailableTitle')}
          description={t('emailEmpty.unavailableDescription')}
        />
      </Match>

      <Match when={!emailActive()}>
        <EmptyStatePanel
          centered
          graphic={EmptyStateEmailGraphic}
          title={t('emailEmpty.connectTitle')}
          description={t('emailEmpty.connectDescription', {
            appName: APP_NAME,
          })}
          primaryAction={{
            label: t('emailEmpty.connectAction'),
            onClick: () => fireAndForget(startAddInbox(), 'add-inbox'),
          }}
        />
      </Match>

      <Match when={noInboxesSelected()}>
        <EmptyStatePanel
          centered
          graphic={EmptyStateInboxTrayGraphic}
          title={t('emailEmpty.noInboxesTitle')}
          description={t('emailEmpty.noInboxesDescription')}
          primaryAction={{
            label: t('emailEmpty.allInboxesAction'),
            onClick: () => setInboxIds(undefined),
          }}
        />
      </Match>

      <Match when={searchText()}>
        {(search) => (
          <EmptyStatePanel
            centered
            graphic={EmptyStateNoSearchMatchGraphic}
            title={
              searchedView()
                ? t('emailEmpty.searchInViewTitle', {
                    query: search(),
                    view: searchedView() ?? '',
                  })
                : t('emailEmpty.searchTitle', { query: search() })
            }
            description={
              searchedView()
                ? t('emailEmpty.searchInViewDescription')
                : t('emailEmpty.searchDescription')
            }
          />
        )}
      </Match>

      <Match when={filtersChanged()}>
        <EmptyStatePanel
          centered
          graphic={EmptyStateNoFilterMatchGraphic}
          title={t('emailEmpty.filteredTitle')}
          description={t('emailEmpty.filteredDescription')}
          secondaryAction={{
            label: t('viewMenus.clearFilters'),
            onClick: clearFilters,
          }}
        />
      </Match>

      <Match when={tabCopy(state.tab)}>
        {(copy) => (
          <EmptyStatePanel
            centered
            graphic={EmptyStateInboxTrayGraphic}
            title={copy().title}
            description={copy().description}
            primaryAction={
              state.tab === 'focus'
                ? {
                    label: t('emailEmpty.restOfInboxAction'),
                    onClick: () => setTab('important'),
                  }
                : undefined
            }
          />
        )}
      </Match>
    </Switch>
  );
}
