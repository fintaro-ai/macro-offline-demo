import { SearchBar } from '@app/components/view-shell';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsPage,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import ClockIcon from '@icon/system/regular/clock.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import { Badge, EmptyStatePanel, Item, Tabs } from '@ui';
import { type Component, createMemo, createSignal, For, Show } from 'solid-js';

/*
 * Settings › Agenten und Freigaben › Freigabe-Verlauf (SyncLogin demo). The
 * grant events per agent, newest first: granted, denied, revoked and expired.
 * Filter tabs narrow the list by event, and the search field narrows it to the
 * agents whose name matches. Each row shows the event, its time and who acted.
 * Rows are Macro Items inside the settings card and section primitives.
 * Sample data is fictional. Demo tools only.
 */

type AgentId = 'assistant' | 'bookkeeping';
type EventKind = 'allowed' | 'denied' | 'revoked' | 'expired';
type ActorId = 'user' | 'agent' | 'system';
type HistoryFilter = 'all' | 'allowed' | 'denied' | 'revoked' | 'expired';

type HistoryEntry = {
  id: string;
  agent: AgentId;
  kind: EventKind;
  /** When the event happened. Sample data. */
  at: Date;
  /** Who acted: the signed-in person, the agent itself, or the system. */
  actor: ActorId;
};

type AgentEntry = {
  id: AgentId;
  name: () => string;
  scopes: () => string;
};

type KindEntry = {
  icon: Component<{ class?: string }>;
  label: () => string;
  variant: 'success' | 'outline';
};

type FilterEntry = {
  value: HistoryFilter;
  label: () => string;
};

const AGENTS: readonly AgentEntry[] = [
  {
    id: 'assistant',
    name: () => t('demoSynclogin.agentAssistant'),
    scopes: () => t('demoSynclogin.agentAssistantScopes'),
  },
  {
    id: 'bookkeeping',
    name: () => t('demoSynclogin.agentBookkeeping'),
    scopes: () => t('demoSynclogin.agentBookkeepingScopes'),
  },
];

const KINDS: Record<EventKind, KindEntry> = {
  allowed: {
    icon: CheckCircleIcon,
    label: () => t('demoSynclogin.allowed'),
    variant: 'success',
  },
  denied: {
    icon: ProhibitIcon,
    label: () => t('demoSynclogin.denied'),
    variant: 'outline',
  },
  revoked: {
    icon: ArrowCounterClockwiseIcon,
    label: () => t('demoSynclogin.revoked'),
    variant: 'outline',
  },
  expired: {
    icon: ClockIcon,
    label: () => t('demoSynclogin.expired'),
    variant: 'outline',
  },
};

const FILTERS: readonly FilterEntry[] = [
  { value: 'all', label: () => t('mobile.all') },
  { value: 'allowed', label: () => t('demoSynclogin.allowed') },
  { value: 'denied', label: () => t('demoSynclogin.denied') },
  { value: 'revoked', label: () => t('demoSynclogin.revoked') },
  { value: 'expired', label: () => t('demoSynclogin.expired') },
];

/** Sample history, newest first. Fictional entries only. */
const HISTORY: readonly HistoryEntry[] = [
  {
    id: 'assistant-3',
    agent: 'assistant',
    kind: 'allowed',
    at: new Date('2026-12-01T10:12:00'),
    actor: 'user',
  },
  {
    id: 'assistant-2',
    agent: 'assistant',
    kind: 'revoked',
    at: new Date('2026-11-20T16:05:00'),
    actor: 'user',
  },
  {
    id: 'assistant-1',
    agent: 'assistant',
    kind: 'allowed',
    at: new Date('2026-11-02T08:30:00'),
    actor: 'user',
  },
  {
    id: 'bookkeeping-3',
    agent: 'bookkeeping',
    kind: 'allowed',
    at: new Date('2026-12-03T14:47:00'),
    actor: 'user',
  },
  {
    id: 'bookkeeping-4',
    agent: 'bookkeeping',
    kind: 'expired',
    at: new Date('2026-11-28T00:00:00'),
    actor: 'system',
  },
  {
    id: 'bookkeeping-2',
    agent: 'bookkeeping',
    kind: 'denied',
    at: new Date('2026-11-05T09:02:00'),
    actor: 'agent',
  },
  {
    id: 'bookkeeping-1',
    agent: 'bookkeeping',
    kind: 'allowed',
    at: new Date('2026-10-14T11:40:00'),
    actor: 'user',
  },
];

const matchesFilter = (entry: HistoryEntry, filter: HistoryFilter) =>
  filter === 'all' || entry.kind === filter;

function PermHistoryContent() {
  const [filter, setFilter] = createSignal<HistoryFilter>('all');
  const [query, setQuery] = createSignal('');

  /** One group per agent that still has events after filter and search. */
  const groups = createMemo(() => {
    const needle = query().trim().toLowerCase();
    return AGENTS.map((agent) => ({
      agent,
      entries: HISTORY.filter(
        (entry) =>
          entry.agent === agent.id &&
          matchesFilter(entry, filter()) &&
          (needle === '' || agent.name().toLowerCase().includes(needle))
      ),
    })).filter((group) => group.entries.length > 0);
  });

  /** One formatter per interface locale, shared by every row. */
  const dateFormat = createMemo(
    () =>
      new Intl.DateTimeFormat(formatLocale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
  );

  const actorName = (entry: HistoryEntry) => {
    if (entry.actor === 'system') return t('demoSynclogin.actorSystem');
    if (entry.actor === 'user') return t('demoSynclogin.actorUser');
    return AGENTS.find((agent) => agent.id === entry.agent)?.name() ?? '';
  };

  return (
    <SettingsPage
      title={t('demoSynclogin.historyTitle')}
      description={t('demoSynclogin.historyDescription')}
    >
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <Tabs<HistoryFilter>
          aria-label={t('demoSynclogin.historyTitle')}
          size="md"
          wrap
          value={filter()}
          onChange={(value) => setFilter(value)}
          options={FILTERS.map((entry) => ({
            value: entry.value,
            label: entry.label(),
          }))}
        />
        <SearchBar
          class="min-w-40 flex-1"
          label={t('demoSynclogin.searchAgents')}
          placeholder={t('demoSynclogin.searchAgents')}
          autocomplete="off"
          size="sm"
          value={query()}
          onValueChange={(value) => setQuery(value)}
          onEscape={() => setQuery('')}
        />
      </div>
      <Show
        when={groups().length > 0}
        fallback={
          <EmptyStatePanel
            title={t('demoSynclogin.noMatchingEvents')}
            description={t('demoSynclogin.noMatchingEventsBody')}
          />
        }
      >
        <For each={groups()}>
          {(group) => (
            <SettingsSection title={group.agent.name()}>
              <SettingsCard>
                <For each={group.entries}>
                  {(entry) => (
                    <Item data-history-id={entry.id}>
                      <Item.Icon>
                        <KindIcon kind={entry.kind} />
                      </Item.Icon>
                      <Item.Content>
                        <Item.Title>
                          <Badge variant={KINDS[entry.kind].variant} size="xs">
                            {KINDS[entry.kind].label()}
                          </Badge>
                        </Item.Title>
                        <Item.Description>
                          {group.agent.scopes()}
                        </Item.Description>
                        <Item.Metadata>
                          <span>{dateFormat().format(entry.at)}</span>
                          <span>{actorName(entry)}</span>
                        </Item.Metadata>
                      </Item.Content>
                    </Item>
                  )}
                </For>
              </SettingsCard>
            </SettingsSection>
          )}
        </For>
      </Show>
    </SettingsPage>
  );
}

function KindIcon(props: { kind: EventKind }) {
  const Icon = KINDS[props.kind].icon;
  return <Icon />;
}

/**
 * The grant history per agent: every grant, denial, revocation and expiry,
 * with its time and actor. Filterable by event and searchable by agent.
 * Renders nothing outside demo tools.
 */
export function PermHistoryScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <PermHistoryContent />
    </Show>
  );
}
