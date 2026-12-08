import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { SettingsSelect } from '@app/features/settings/components/settings-select';
import {
  SettingsCard,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { Button, confirmDialog, Tabs } from '@ui';
import { createSignal, For, onCleanup, Show } from 'solid-js';

/*
 * Settings › Agenten und Freigaben › Zeitlich begrenzte Freigabe (SyncLogin
 * demo). Choose an agent, a scope and a duration (1 hour, 1 day, 7 days), see
 * the expiry date before creating the grant, and list the active grants with
 * a confirmed Revoke. Everything stays in page state; nothing is sent.
 * Sample data is fictional. Demo tools only.
 */

type AgentId = 'assistant' | 'bookkeeping';
type ScopeId = 'calendar' | 'documents' | 'drafts' | 'invoices';
type DurationId = 'hour' | 'day' | 'week';

type Grant = {
  id: string;
  agent: AgentId;
  scope: ScopeId;
  expiresAt: Date;
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const CLOCK_TICK_MS = 60 * 1000;

const AGENT_IDS: readonly AgentId[] = ['assistant', 'bookkeeping'];
const SCOPE_IDS: readonly ScopeId[] = [
  'calendar',
  'documents',
  'drafts',
  'invoices',
];
const DURATION_IDS: readonly DurationId[] = ['hour', 'day', 'week'];

const AGENTS: Record<AgentId, { name: () => string }> = {
  assistant: { name: () => t('demoSynclogin.agentAssistant') },
  bookkeeping: { name: () => t('demoSynclogin.agentBookkeeping') },
};

const SCOPES: Record<ScopeId, { label: () => string }> = {
  calendar: { label: () => t('demoSynclogin.scopeCalendarRead') },
  documents: { label: () => t('demoSynclogin.scopeDocumentsRead') },
  drafts: { label: () => t('demoSynclogin.scopeDraftsWrite') },
  invoices: { label: () => t('demoSynclogin.scopeInvoicesRead') },
};

const DURATIONS: Record<DurationId, { ms: number; label: () => string }> = {
  hour: { ms: HOUR_MS, label: () => t('demoSynclogin.durationHour') },
  day: { ms: DAY_MS, label: () => t('demoSynclogin.durationDay') },
  week: { ms: 7 * DAY_MS, label: () => t('demoSynclogin.durationWeek') },
};

/** Two active grants at first, with expiry dates relative to today. */
function seedGrants(): Grant[] {
  const now = Date.now();
  return [
    {
      id: 'seed-assistant-calendar',
      agent: 'assistant',
      scope: 'calendar',
      expiresAt: new Date(now + DAY_MS),
    },
    {
      id: 'seed-bookkeeping-invoices',
      agent: 'bookkeeping',
      scope: 'invoices',
      expiresAt: new Date(now + 7 * DAY_MS),
    },
  ];
}

function formatExpiry(date: Date): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function PermTimedGrantContent() {
  const [agent, setAgent] = createSignal<AgentId>('assistant');
  const [scope, setScope] = createSignal<ScopeId>('calendar');
  const [duration, setDuration] = createSignal<DurationId>('day');
  const [grants, setGrants] = createSignal<Grant[]>(seedGrants());
  // Keeps the previewed expiry current: it moves on as the clock does.
  const [now, setNow] = createSignal(Date.now());
  const clock = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
  onCleanup(() => clearInterval(clock));

  const agentOptions = () =>
    AGENT_IDS.map((id) => ({ id, name: AGENTS[id].name() }));

  const scopeOptions = () =>
    SCOPE_IDS.map((id) => ({ id, name: SCOPES[id].label() }));

  const durationOptions = () =>
    DURATION_IDS.map((value) => ({
      value,
      label: DURATIONS[value].label(),
    }));

  const previewExpiry = () => new Date(now() + DURATIONS[duration()].ms);

  const chooseAgent = (id: string) => {
    const next = AGENT_IDS.find((entry) => entry === id);
    if (next) setAgent(next);
  };

  const chooseScope = (id: string) => {
    const next = SCOPE_IDS.find((entry) => entry === id);
    if (next) setScope(next);
  };

  const createGrant = () => {
    const expiresAt = new Date(Date.now() + DURATIONS[duration()].ms);
    setGrants((current) => [
      {
        id: crypto.randomUUID(),
        agent: agent(),
        scope: scope(),
        expiresAt,
      },
      ...current,
    ]);
    toast.success(
      t('demoSynclogin.grantCreated', { date: formatExpiry(expiresAt) })
    );
  };

  const revokeGrant = async (grant: Grant) => {
    const agentName = AGENTS[grant.agent].name();
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.grantRevokeTitle'),
      body: t('demoSynclogin.grantRevokeBody', { agent: agentName }),
      confirmLabel: t('demoSynclogin.grantRevoke'),
      cancelLabel: t('demoSynclogin.cancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setGrants((current) => current.filter((entry) => entry.id !== grant.id));
    toast.success(t('demoSynclogin.grantRevoked', { agent: agentName }));
  };

  return (
    <SettingsPage
      title={t('demoSynclogin.grantTimedTitle')}
      description={t('demoSynclogin.agentsDescription')}
    >
      <SettingsSection title={t('demoSynclogin.grantCreateSection')}>
        <SettingsCard>
          <SettingsRow label={t('demoSynclogin.fieldAgent')} stackOnNarrow>
            <SettingsSelect
              label={t('demoSynclogin.fieldAgent')}
              options={agentOptions()}
              value={agent()}
              onChange={chooseAgent}
              class="min-w-0 w-56 max-w-full"
            />
          </SettingsRow>
          <SettingsRow label={t('demoSynclogin.fieldScope')} stackOnNarrow>
            <SettingsSelect
              label={t('demoSynclogin.fieldScope')}
              options={scopeOptions()}
              value={scope()}
              onChange={chooseScope}
              class="min-w-0 w-56 max-w-full"
            />
          </SettingsRow>
          <SettingsRow label={t('demoSynclogin.fieldDuration')} stackOnNarrow>
            <Tabs
              aria-label={t('demoSynclogin.fieldDuration')}
              options={durationOptions()}
              value={duration()}
              onChange={(value) => setDuration(value)}
            />
          </SettingsRow>
          <SettingsRow label={t('demoSynclogin.fieldExpiry')} stackOnNarrow>
            <span>{formatExpiry(previewExpiry())}</span>
          </SettingsRow>
          <div class="flex justify-end px-4 py-3">
            <Button variant="primary" onClick={createGrant}>
              {t('demoSynclogin.grantCreate')}
            </Button>
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t('demoSynclogin.grantActiveSection')}>
        <SettingsCard>
          <Show
            when={grants().length > 0}
            fallback={
              <SettingsRow label={t('demoSynclogin.grantNone')} muted />
            }
          >
            <For each={grants()}>
              {(grant) => (
                <SettingsRow
                  label={AGENTS[grant.agent].name()}
                  description={
                    <span class="flex flex-col">
                      <span>{SCOPES[grant.scope].label()}</span>
                      <span>
                        {t('demoSynclogin.grantExpiry', {
                          date: formatExpiry(grant.expiresAt),
                        })}
                      </span>
                    </span>
                  }
                  stackOnNarrow
                >
                  <Button variant="danger" onClick={() => revokeGrant(grant)}>
                    {t('demoSynclogin.grantRevoke')}
                  </Button>
                </SettingsRow>
              )}
            </For>
          </Show>
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}

/** The time-limited grant screen of the agent permissions (demo tools only). */
export function PermTimedGrantScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <PermTimedGrantContent />
    </Show>
  );
}
