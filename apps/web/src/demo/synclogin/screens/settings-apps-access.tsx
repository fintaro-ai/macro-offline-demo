import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { MacroMarkIcon } from '@app/features/onboarding/components/macro-mark-icon';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import EnvelopeIcon from '@icon/system/regular/envelope-simple.svg';
import FolderIcon from '@icon/system/regular/folder-simple.svg';
import HandPalmIcon from '@icon/system/regular/hand-palm.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import { Badge, Button, confirmDialog, Item } from '@ui';
import { type Component, createSignal, For, Show } from 'solid-js';

/** The permission level an app or agent holds: Erlauben, Fragen or Nie. */
type AccessLevel = 'always' | 'ask' | 'never';

type AccessEntry = {
  id: string;
  icon: Component<{ class?: string }>;
  name: () => string;
  /** An app lists what it sees; an agent states its scopes in one sentence. */
  kind: 'app' | 'agent';
  scopes: () => string;
  /** When the app or agent last used the account, as the interface words it. */
  lastUse: () => string;
  level: AccessLevel;
  /** Macro itself: listed, but not revocable from its own settings. */
  own?: boolean;
};

const LEVELS: Record<
  AccessLevel,
  { icon: Component<{ class?: string }>; tone: string; label: () => string }
> = {
  always: {
    icon: CheckCircleIcon,
    tone: 'text-success',
    label: () => t('agentPermissions.allow'),
  },
  ask: {
    icon: HandPalmIcon,
    tone: 'text-amber',
    label: () => t('agentPermissions.ask'),
  },
  never: {
    icon: ProhibitIcon,
    tone: 'text-failure-ink',
    label: () => t('agentPermissions.never'),
  },
};

/** Joins scope names as a list in the interface language ("a, b and c"). */
function joinScopes(scopes: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(scopes);
}

/**
 * The Apps mit Zugriff section of SyncLogin settings: every connected app and
 * agent with its scopes, last use, permission level and a Zugriff entziehen
 * action, built from the settings section and card, Item rows, Badge and
 * Button. Revoking asks first in a danger confirmation, then removes the row
 * with a toast; nothing is revoked anywhere else. Demo tools only; renders
 * nothing otherwise.
 */
export function SettingsAppsAccessScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const macroIcon: Component<{ class?: string }> = (props) => (
    <MacroMarkIcon class={props.class} />
  );

  /** Sample data: fictional apps and agents, all text from the demo strings. */
  const entries: readonly AccessEntry[] = [
    {
      id: 'macro',
      icon: macroIcon,
      name: () => t('demoSynclogin.appMacro'),
      kind: 'app',
      scopes: () =>
        joinScopes([
          t('demoSynclogin.scopeProfile'),
          t('demoSynclogin.scopeEmail'),
          t('demoSynclogin.scopeTeam'),
        ]),
      lastUse: () => t('demoSynclogin.usedToday'),
      level: 'always',
      own: true,
    },
    {
      id: 'mail',
      icon: EnvelopeIcon,
      name: () => t('demoSynclogin.appMail'),
      kind: 'app',
      scopes: () =>
        joinScopes([
          t('demoSynclogin.scopeProfile'),
          t('demoSynclogin.scopeEmail'),
        ]),
      lastUse: () => t('demoSynclogin.usedDaysAgo', { count: 1 }),
      level: 'always',
    },
    {
      id: 'calendar',
      icon: CalendarIcon,
      name: () => t('demoSynclogin.appCalendar'),
      kind: 'app',
      scopes: () =>
        joinScopes([
          t('demoSynclogin.scopeProfile'),
          t('demoSynclogin.scopeEmail'),
        ]),
      lastUse: () => t('demoSynclogin.usedDaysAgo', { count: 3 }),
      level: 'ask',
    },
    {
      id: 'files',
      icon: FolderIcon,
      name: () => t('demoSynclogin.appFiles'),
      kind: 'app',
      scopes: () => joinScopes([t('demoSynclogin.scopeProfile')]),
      lastUse: () => t('demoSynclogin.usedDaysAgo', { count: 9 }),
      level: 'ask',
    },
    {
      id: 'assistant',
      icon: RobotIcon,
      name: () => t('demoSynclogin.agentAssistant'),
      kind: 'agent',
      scopes: () => t('demoSynclogin.agentAssistantScopes'),
      lastUse: () => t('demoSynclogin.usedToday'),
      level: 'always',
    },
    {
      id: 'bookkeeping',
      icon: RobotIcon,
      name: () => t('demoSynclogin.agentBookkeeping'),
      kind: 'agent',
      scopes: () => t('demoSynclogin.agentBookkeepingScopes'),
      lastUse: () => t('demoSynclogin.usedDaysAgo', { count: 12 }),
      level: 'never',
    },
  ];

  const [revoked, setRevoked] = createSignal<readonly string[]>([]);
  const visible = () => entries.filter((e) => !revoked().includes(e.id));

  async function revoke(entry: AccessEntry) {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.revokeAccessTitle', { name: entry.name() }),
      body: t('demoSynclogin.revokeAccessBody', { name: entry.name() }),
      confirmLabel: t('demoSynclogin.revokeAccess'),
      cancelLabel: t('demoSynclogin.cancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setRevoked([...revoked(), entry.id]);
    toast.success(t('demoSynclogin.removed', { name: entry.name() }));
  }

  return (
    <SettingsSection
      title={t('demoSynclogin.appsSection')}
      description={t('demoSynclogin.appsDescription')}
    >
      <SettingsCard>
        <For each={visible()}>
          {(entry) => {
            const level = LEVELS[entry.level];
            return (
              <Item class="flex-wrap">
                <Item.Media>
                  <entry.icon class="size-5" />
                </Item.Media>
                <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
                  <Item.Title>{entry.name()}</Item.Title>
                  <Item.Description>
                    {entry.kind === 'agent'
                      ? entry.scopes()
                      : t('demoSynclogin.appSees', { scopes: entry.scopes() })}
                  </Item.Description>
                  <Item.Metadata>{entry.lastUse()}</Item.Metadata>
                </Item.Content>
                <Item.Actions class="pl-[3.25rem] sm:pl-0">
                  <Badge variant="outline" size="sm">
                    <level.icon class={`size-3.5 ${level.tone}`} />
                    {level.label()}
                  </Badge>
                  <Show
                    when={!entry.own}
                    fallback={
                      <Badge variant="ghost" size="sm">
                        {t('demoSynclogin.thisApp')}
                      </Badge>
                    }
                  >
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() =>
                        fireAndForget(
                          revoke(entry),
                          'demo.synclogin.apps-access.revoke'
                        )
                      }
                    >
                      {t('demoSynclogin.revokeAccess')}
                    </Button>
                  </Show>
                </Item.Actions>
              </Item>
            );
          }}
        </For>
      </SettingsCard>
    </SettingsSection>
  );
}
