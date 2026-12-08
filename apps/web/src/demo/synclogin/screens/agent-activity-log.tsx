import { SearchBar } from '@app/components/view-shell';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsPage,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import { Badge, EmptyStatePanel, Item, Tabs } from '@ui';
import { type Component, createMemo, createSignal, For, Show } from 'solid-js';

/*
 * Settings › Agenten und Freigaben › Aktivitätslog (SyncLogin demo). The tool
 * calls agents made in the person's name, newest first, as a Macro list of
 * Items inside the settings card and section primitives. Each row shows the
 * tool, the agent, the time and whether the call was done. Tabs filter the
 * list by status, and the search field narrows it by tool or agent name.
 * Sample data is fictional. Demo tools only.
 */

type AgentId = 'assistant' | 'bookkeeping';
type Outcome = 'done' | 'failed';
type CallFilter = 'all' | Outcome;

type ActivityEntry = {
  id: string;
  agent: AgentId;
  /** The tool the agent called. Sample identifier, shown as data. */
  tool: string;
  /** When the call happened. Sample data. */
  at: Date;
  outcome: Outcome;
};

type AgentEntry = {
  id: AgentId;
  name: () => string;
};

type OutcomeEntry = {
  icon: Component<{ class?: string }>;
  label: () => string;
  variant: 'success' | 'outline';
};

type FilterEntry = {
  value: CallFilter;
  label: () => string;
};

const AGENTS: readonly AgentEntry[] = [
  {
    id: 'assistant',
    name: () => t('demoSynclogin.agentAssistant'),
  },
  {
    id: 'bookkeeping',
    name: () => t('demoSynclogin.agentBookkeeping'),
  },
];

const OUTCOMES: Record<Outcome, OutcomeEntry> = {
  done: {
    icon: CheckCircleIcon,
    label: () => t('demoSynclogin.callDone'),
    variant: 'success',
  },
  failed: {
    icon: ProhibitIcon,
    label: () => t('demoSynclogin.callNotDone'),
    variant: 'outline',
  },
};

const FILTERS: readonly FilterEntry[] = [
  { value: 'all', label: () => t('demoSynclogin.filterAll') },
  { value: 'done', label: () => t('demoSynclogin.callDone') },
  { value: 'failed', label: () => t('demoSynclogin.callNotDone') },
];

/** Sample tool calls, newest first. Fictional entries only. */
const ACTIVITY: readonly ActivityEntry[] = [
  {
    id: 'call-6',
    agent: 'assistant',
    tool: 'documents.search',
    at: new Date('2026-12-07T16:42:00'),
    outcome: 'done',
  },
  {
    id: 'call-5',
    agent: 'bookkeeping',
    tool: 'invoices.list',
    at: new Date('2026-12-07T15:10:00'),
    outcome: 'done',
  },
  {
    id: 'call-4',
    agent: 'assistant',
    tool: 'calendar.create_event',
    at: new Date('2026-12-06T09:18:00'),
    outcome: 'failed',
  },
  {
    id: 'call-3',
    agent: 'assistant',
    tool: 'mail.create_draft',
    at: new Date('2026-12-05T11:03:00'),
    outcome: 'done',
  },
  {
    id: 'call-2',
    agent: 'bookkeeping',
    tool: 'invoices.export',
    at: new Date('2026-12-03T14:47:00'),
    outcome: 'failed',
  },
  {
    id: 'call-1',
    agent: 'assistant',
    tool: 'documents.read',
    at: new Date('2026-12-01T10:12:00'),
    outcome: 'done',
  },
];

const agentName = (id: AgentId) =>
  AGENTS.find((agent) => agent.id === id)?.name() ?? '';

const matchesFilter = (entry: ActivityEntry, filter: CallFilter) =>
  filter === 'all' || entry.outcome === filter;

const matchesQuery = (entry: ActivityEntry, needle: string) =>
  needle === '' ||
  entry.tool.toLowerCase().includes(needle) ||
  agentName(entry.agent).toLowerCase().includes(needle);

function ActivityLogContent() {
  const [filter, setFilter] = createSignal<CallFilter>('all');
  const [query, setQuery] = createSignal('');

  const visible = createMemo(() => {
    const needle = query().trim().toLowerCase();
    return [...ACTIVITY]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .filter(
        (entry) => matchesFilter(entry, filter()) && matchesQuery(entry, needle)
      );
  });

  const dateFormat = createMemo(
    () =>
      new Intl.DateTimeFormat(formatLocale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
  );

  return (
    <SettingsPage
      title={t('demoSynclogin.activityTitle')}
      description={t('demoSynclogin.activityDescription')}
    >
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <Tabs<CallFilter>
          aria-label={t('demoSynclogin.activityTitle')}
          size="md"
          value={filter()}
          onChange={(value) => setFilter(value)}
          options={FILTERS.map((entry) => ({
            value: entry.value,
            label: entry.label(),
          }))}
        />
        <SearchBar
          class="min-w-48 flex-1"
          label={t('demoSynclogin.searchCalls')}
          placeholder={t('demoSynclogin.searchCalls')}
          autocomplete="off"
          size="sm"
          value={query()}
          onValueChange={(value) => setQuery(value)}
          onEscape={() => setQuery('')}
        />
      </div>
      <SettingsSection title={t('demoSynclogin.callsSection')}>
        <SettingsCard>
          <Show
            when={visible().length > 0}
            fallback={
              <EmptyStatePanel
                title={t('demoSynclogin.noMatchingCalls')}
                description={t('demoSynclogin.noMatchingCallsBody')}
              />
            }
          >
            <For each={visible()}>
              {(entry) => (
                <Item data-activity-id={entry.id}>
                  <Item.Icon>
                    <OutcomeIcon outcome={entry.outcome} />
                  </Item.Icon>
                  <Item.Content>
                    <Item.Title>{entry.tool}</Item.Title>
                    <Item.Description>
                      {agentName(entry.agent)}
                    </Item.Description>
                    <Item.Metadata>
                      <span>{dateFormat().format(entry.at)}</span>
                      <Badge
                        variant={OUTCOMES[entry.outcome].variant}
                        size="xs"
                      >
                        {OUTCOMES[entry.outcome].label()}
                      </Badge>
                    </Item.Metadata>
                  </Item.Content>
                </Item>
              )}
            </For>
          </Show>
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}

function OutcomeIcon(props: { outcome: Outcome }) {
  const Icon = OUTCOMES[props.outcome].icon;
  return <Icon class="size-4" />;
}

/**
 * The tool calls agents made in the person's name, newest first, with the
 * tool, the agent, the time and the status. Filterable by status and
 * searchable by tool or agent. Renders nothing outside demo tools.
 */
export function AgentActivityLogScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <ActivityLogContent />
    </Show>
  );
}
