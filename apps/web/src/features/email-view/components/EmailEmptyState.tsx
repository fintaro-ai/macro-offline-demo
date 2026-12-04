import { DOCS_BASE } from '@app/constants/docs-links';
import { t } from '@app/lib/i18n';
import { type useAddInboxFlow, useEmailLinksStatus } from '@core/email-link';
import { mailboxSizeGuidance } from '@core/email-link/mailbox-health';
import { fireAndForget } from '@core/util/fireAndForget';
import EmptyStateEmailGraphic from '@design/empty-state-email.svg';
import EmptyStateInboxTrayGraphic from '@design/empty-state-inbox-tray.svg';
import EmptyStateNoFilterMatchGraphic from '@design/empty-state-no-filter-match.svg';
import EmptyStateNoSearchMatchGraphic from '@design/empty-state-no-search-match.svg';
import { FOCUS_WINDOW_DAYS } from '@queries/email/focus';
import { useEmailLinksQuery, useInboxSuggestion } from '@queries/email/link';
import { queryReadyGate } from '@queries/gate';
import { SyncStatus } from '@service-email/generated/schemas/syncStatus';
import { EmptyStatePanel, FilteredHiddenBanner, Spinner } from '@ui';
import { Match, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { canSearchEmailTab } from '../constants';
import { useEmailView } from '../email-view-context';
import { linkInView } from '../queries/link-in-view';
import { emailSearchScopeLabel } from '../search/email-search-scope';
import type { EmailTab } from '../types';

const EMAIL_DOCS_URL = `${DOCS_BASE}/product/email`;

function tabCopy(tab: EmailTab): { title: string; description: string } {
  return match(tab)
    .with('important', () => ({
      title: t('mailView.emptySignalTitle'),
      description: t('mailView.emptySignalBody'),
    }))
    .with('noise', () => ({
      title: t('mailView.emptyNoiseTitle'),
      description: t('mailView.emptyNoiseBody'),
    }))
    .with('favorites', () => ({
      title: t('mailView.emptyFavoritesTitle'),
      description: t('mailView.emptyFavoritesBody'),
    }))
    .with('sent', () => ({
      title: t('mailView.emptySentTitle'),
      description: t('mailView.emptySentBody'),
    }))
    .with('scheduled', () => ({
      title: t('mailView.emptyScheduledTitle'),
      description: t('mailView.emptyScheduledBody'),
    }))
    .with('reminders', () => ({
      title: t('mailView.emptyRemindersTitle'),
      description: t('mailView.emptyRemindersBody'),
    }))
    .with('calendar', () => ({
      title: t('mailView.emptyCalendarTitle'),
      description: t('mailView.emptyCalendarBody'),
    }))
    .with('drafts', () => ({
      title: t('mailView.emptyDraftsTitle'),
      description: t('mailView.emptyDraftsBody'),
    }))
    .with('shared', () => ({
      title: t('mailView.emptySharedTitle'),
      description: t('mailView.emptySharedBody'),
    }))
    .with('archived', () => ({
      title: t('mailView.emptyArchivedTitle'),
      description: t('mailView.emptyArchivedBody'),
    }))
    .with('focus', () => ({
      title: t('mailView.emptyFocusTitle'),
      description: t('mailView.emptyFocusBody', { count: FOCUS_WINDOW_DAYS }),
    }))
    .with('spam', () => ({
      title: t('mailView.emptySpamTitle'),
      description: t('mailView.emptySpamBody'),
    }))
    .with('trash', () => ({
      title: t('mailView.emptyTrashTitle'),
      description: t('mailView.emptyTrashBody'),
    }))
    .with('all', () => ({
      title: t('mailView.emptyAllTitle'),
      description: t('mailView.emptyAllBody'),
    }))
    .exhaustive();
}

export function EmailEmptyState(props: {
  onConnect: ReturnType<typeof useAddInboxFlow>;
}) {
  const {
    state,
    parsedSearch,
    setInboxIds,
    setTab,
    filtersChanged,
    clearFilters,
  } = useEmailView();
  const emailActive = useEmailLinksStatus();
  const links = useEmailLinksQuery();
  const syncing = () =>
    queryReadyGate(links) &&
    links.data.links.some(
      (link) =>
        link.is_sync_active &&
        !link.needs_reauth &&
        link.sync_status === SyncStatus.SYNCING &&
        linkInView(state, link.id)
    );
  const blockedInbox = () => {
    if (!queryReadyGate(links)) return;
    return links.data.links.find(
      (link) =>
        link.is_sync_active &&
        (!link.needs_reauth ||
          link.mailbox_issue === 'credentials_unreadable') &&
        link.mailbox_issue &&
        linkInView(state, link.id)
    );
  };
  const suggestion = useInboxSuggestion(() => !emailActive());
  const offer = () => {
    if (!queryReadyGate(suggestion)) return;
    return match(suggestion.data.offer)
      .with('gmail', 'outlook', 'imap', () => suggestion.data)
      .with('none', () => undefined)
      .exhaustive(() => undefined);
  };
  const connectSuggested = () => {
    const suggested = offer();
    if (!suggested) return props.onConnect();
    return match(suggested.offer)
      .with('gmail', () =>
        props.onConnect({ provider: 'GMAIL', emailAddress: suggested.email })
      )
      .with('outlook', () =>
        props.onConnect({ provider: 'OUTLOOK', emailAddress: suggested.email })
      )
      .with('imap', () =>
        props.onConnect({ provider: 'IMAP', emailAddress: suggested.email })
      )
      .with('none', () => props.onConnect())
      .exhaustive(() => props.onConnect());
  };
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
      <Match when={!emailActive()}>
        <EmptyStatePanel
          centered
          graphic={EmptyStateEmailGraphic}
          title={
            offer()
              ? t('imap.connectSuggestedAddress', {
                  email: offer()?.email ?? '',
                })
              : t('imap.connectYourEmail')
          }
          description={
            offer()
              ? t('imap.suggestedInboxDescription')
              : t('imap.connectInboxDescription')
          }
          primaryAction={{
            label: t('imap.connectEmail'),
            onClick: () => fireAndForget(connectSuggested(), 'add-inbox'),
          }}
          secondaryAction={
            offer()
              ? {
                  label: t('imap.differentAccount'),
                  onClick: () => fireAndForget(props.onConnect(), 'add-inbox'),
                }
              : undefined
          }
          documentationUrl={EMAIL_DOCS_URL}
        />
      </Match>

      <Match when={noInboxesSelected()}>
        <EmptyStatePanel
          centered
          graphic={EmptyStateInboxTrayGraphic}
          title={t('mailView.noInboxesTitle')}
          description={t('mailView.noInboxesBody')}
          primaryAction={{
            label: t('mailView.showAllInboxes'),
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
                ? t('mailView.noResultsIn', {
                    search: search(),
                    view: searchedView() ?? '',
                  })
                : t('mailView.noResults', { search: search() })
            }
            description={
              searchedView()
                ? t('mailView.noResultsInBody')
                : t('mailView.noResultsBody')
            }
            documentationUrl={`${DOCS_BASE}/product/search`}
          />
        )}
      </Match>

      <Match when={filtersChanged()}>
        <EmptyStatePanel
          centered
          graphic={EmptyStateNoFilterMatchGraphic}
          title={t('mailView.noFilterMatchTitle')}
          description={t('mailView.noFilterMatchBody')}
        >
          <FilteredHiddenBanner
            hasHiddenItems={false}
            onClearFilters={clearFilters}
          />
        </EmptyStatePanel>
      </Match>

      <Match when={blockedInbox()}>
        {(inbox) => (
          <div class="h-full w-full" role="status" aria-live="polite">
            <EmptyStatePanel
              centered
              graphic={EmptyStateInboxTrayGraphic}
              title={match(inbox().mailbox_issue)
                .with('credentials_unreadable', () =>
                  t('imap.credentialsUnreadableTitle')
                )
                .with('snapshot_too_large', () =>
                  t('imap.mailboxTooLargeTitle')
                )
                .otherwise(() => t('imap.mailboxIssue'))}
              description={match(inbox().mailbox_issue)
                .with('credentials_unreadable', () =>
                  t('imap.credentialsUnreadableDetails')
                )
                .with('snapshot_too_large', () =>
                  mailboxSizeGuidance(inbox().mailbox_retry_at)
                )
                .otherwise(() => t('imap.mailboxIssueDetails'))}
            />
          </div>
        )}
      </Match>

      <Match when={syncing()}>
        <div class="h-full w-full" role="status" aria-live="polite">
          <EmptyStatePanel
            centered
            graphic={EmptyStateInboxTrayGraphic}
            title={t('imap.syncingInbox')}
            description={t('imap.syncingInboxDescription')}
          >
            <div class="mt-3 flex justify-center">
              <Spinner decorative />
            </div>
          </EmptyStatePanel>
        </div>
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
                    label: t('mailView.seeRestOfInbox'),
                    onClick: () => setTab('important'),
                  }
                : undefined
            }
            documentationUrl={EMAIL_DOCS_URL}
          />
        )}
      </Match>
    </Switch>
  );
}
