import { DEMO_MODE } from '@app/demo/mode';
import { scheduleDemoEvent } from '@app/demo/runtime/timing';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import { Badge, Button, Checkbox, cn, Item, RadioGroup } from '@ui';
import { createSignal, For, Match, onCleanup, Show, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { CONNECTORS, type Connector, type ConnectorScope } from './sample';

/** How long the simulated sign-in at the app takes before it succeeds. */
const SIGN_IN_DELAY_MS = 1400;

/** The four steps of the flow, in order. */
type FlowStep = 1 | 2 | 3 | 4;

/** What the person grants: reading only, reading and changing, or chosen scopes. */
type AccessChoice = 'read' | 'write' | 'custom';

const ACCESS_CHOICES: readonly AccessChoice[] = ['read', 'write', 'custom'];

/** The apps SyncLogin can still connect in this flow. */
const AVAILABLE_CONNECTORS: readonly Connector[] = CONNECTORS.filter(
  (connector) => connector.status === 'available'
);

/**
 * Scope labels by their sample key. Each value calls `t()` when rendered, so
 * the labels follow the interface language.
 */
const SCOPE_LABELS: Record<string, () => string> = {
  connScopeContacts: () => t('demoSynclogin.connScopeContacts'),
  connScopeDeals: () => t('demoSynclogin.connScopeDeals'),
  connScopeMailRead: () => t('demoSynclogin.connScopeMailRead'),
  connScopeMailSend: () => t('demoSynclogin.connScopeMailSend'),
  connScopeCalendarRead: () => t('demoSynclogin.connScopeCalendarRead'),
  connScopeCalendarWrite: () => t('demoSynclogin.connScopeCalendarWrite'),
  connScopeFilesRead: () => t('demoSynclogin.connScopeFilesRead'),
  connScopeChannelsRead: () => t('demoSynclogin.connScopeChannelsRead'),
  connScopeMessagesWrite: () => t('demoSynclogin.connScopeMessagesWrite'),
  connScopePagesRead: () => t('demoSynclogin.connScopePagesRead'),
};

/** The purpose sentences by their sample key, translated when rendered. */
const PURPOSE_LABELS: Record<string, () => string> = {
  connPurposeCrm: () => t('demoSynclogin.connPurposeCrm'),
  connPurposeMail: () => t('demoSynclogin.connPurposeMail'),
  connPurposeCalendar: () => t('demoSynclogin.connPurposeCalendar'),
  connPurposeFiles: () => t('demoSynclogin.connPurposeFiles'),
  connPurposeChat: () => t('demoSynclogin.connPurposeChat'),
  connPurposeKnowledge: () => t('demoSynclogin.connPurposeKnowledge'),
};

/** Joins names as a list in the interface language ("a, b and c"). */
function joinNames(names: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(names);
}

function scopeLabel(key: string): string {
  return SCOPE_LABELS[key]?.() ?? key;
}

function purposeText(key: string): string {
  return PURPOSE_LABELS[key]?.() ?? key;
}

function accessLabel(choice: AccessChoice): string {
  return match(choice)
    .with('read', () => t('demoSynclogin.connFlowPermRead'))
    .with('write', () => t('demoSynclogin.connFlowPermWrite'))
    .with('custom', () => t('demoSynclogin.connFlowPermCustom'))
    .exhaustive();
}

/** The scopes a choice grants on a connector, in the connector's order. */
function grantedScopes(
  connector: Connector,
  choice: AccessChoice,
  chosen: readonly string[]
): readonly ConnectorScope[] {
  return match(choice)
    .with('read', () =>
      connector.scopes.filter((scope) => scope.level === 'read')
    )
    .with('write', () => connector.scopes)
    .with('custom', () =>
      connector.scopes.filter((scope) => chosen.includes(scope.id))
    )
    .exhaustive();
}

function parseAccess(value: string): AccessChoice {
  return ACCESS_CHOICES.find((choice) => choice === value) ?? 'read';
}

export type ConnectFlowScreenProps = {
  /** Leaves the flow from its first step, or from the sign-in step. */
  onBack: () => void;
  /** The flow is finished; Fertig calls it. */
  onDone: () => void;
};

/**
 * SyncLogin's connect flow for an app that is not connected yet, in four
 * steps: choose the app, set its permissions (read only, read and change, or
 * a chosen set of scopes), sign in to the app in a simulated step that
 * completes by itself after a moment, and a summary with Fertig. Built from
 * the settings section and card, Item rows, RadioGroup, Checkbox and Button.
 * Abbrechen and unmounting cancel the simulated sign-in. Demo tools only;
 * renders nothing otherwise.
 */
export function ConnectFlowScreen(props: ConnectFlowScreenProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [step, setStep] = createSignal<FlowStep>(1);
  const [connectorId, setConnectorId] = createSignal<string | undefined>(
    undefined
  );
  const [access, setAccess] = createSignal<AccessChoice>('read');
  const [chosenScopes, setChosenScopes] = createSignal<readonly string[]>([]);
  let cancelSignIn: (() => void) | undefined;

  const connector = () =>
    AVAILABLE_CONNECTORS.find((option) => option.id === connectorId());

  const granted = (option: Connector) =>
    grantedScopes(option, access(), chosenScopes());

  const stepOf = (n: FlowStep) =>
    t('demoSynclogin.connFlowStepOf', { step: n });

  function pickConnector(next: Connector) {
    setConnectorId(next.id);
    setChosenScopes(next.scopes.map((scope) => scope.id));
  }

  function toggleScope(id: string, on: boolean) {
    const others = chosenScopes().filter((scopeId) => scopeId !== id);
    setChosenScopes(on ? [...others, id] : others);
  }

  function stopSignIn() {
    cancelSignIn?.();
    cancelSignIn = undefined;
  }

  /** Starts the simulated sign-in; it moves on to the summary by itself. */
  function startSignIn() {
    stopSignIn();
    setStep(3);
    cancelSignIn = scheduleDemoEvent(SIGN_IN_DELAY_MS, () => {
      cancelSignIn = undefined;
      setStep(4);
    });
  }

  onCleanup(stopSignIn);

  return (
    <Switch>
      <Match when={step() === 1}>
        <SettingsSection
          title={t('demoSynclogin.connFlowStepChoose')}
          description={stepOf(1)}
        >
          <div class="flex flex-col gap-4">
            <SettingsCard>
              <div
                role="group"
                aria-label={t('demoSynclogin.connFlowAppsLabel')}
                class="flex flex-col"
              >
                <For each={AVAILABLE_CONNECTORS}>
                  {(option) => {
                    const selected = () => connectorId() === option.id;
                    return (
                      <Item
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected()}
                        onClick={() => pickConnector(option)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter' && event.key !== ' ')
                            return;
                          event.preventDefault();
                          pickConnector(option);
                        }}
                        class={cn(
                          'min-h-11',
                          selected() && 'ring-1 ring-inset ring-ink'
                        )}
                      >
                        <Item.Media>
                          <option.icon class="size-5" />
                        </Item.Media>
                        <Item.Content>
                          <Item.Title>{option.name}</Item.Title>
                          <Item.Description>
                            {purposeText(option.purposeKey)}
                          </Item.Description>
                        </Item.Content>
                        <Item.Actions>
                          <Show when={selected()}>
                            <CheckCircleIcon class="size-4 text-success" />
                          </Show>
                        </Item.Actions>
                      </Item>
                    );
                  }}
                </For>
              </div>
            </SettingsCard>
            <div class="flex flex-wrap justify-between gap-2">
              <Button
                variant="ghost"
                size="sheet"
                onClick={() => props.onBack()}
              >
                {t('demoSynclogin.connCancel')}
              </Button>
              <Button
                variant="primary"
                size="sheet"
                disabled={!connector()}
                onClick={() => setStep(2)}
              >
                {t('demoSynclogin.connFlowNext')}
              </Button>
            </div>
          </div>
        </SettingsSection>
      </Match>

      <Match when={step() === 2}>
        <Show when={connector()} keyed>
          {(current) => (
            <SettingsSection
              title={t('demoSynclogin.connFlowStepPermissions')}
              description={stepOf(2)}
            >
              <div class="flex flex-col gap-4">
                <SettingsCard>
                  <div class="flex flex-col gap-2 p-4">
                    <p class="text-sm font-medium text-ink">{current.name}</p>
                    <p class="text-sm text-ink-muted">
                      {purposeText(current.purposeKey)}
                    </p>
                  </div>
                </SettingsCard>
                <SettingsCard>
                  <div class="p-4">
                    <RadioGroup
                      value={access()}
                      onChange={(value) => setAccess(parseAccess(value))}
                      aria-label={t('demoSynclogin.connFlowStepPermissions')}
                      class="text-sm text-ink"
                    >
                      <For each={ACCESS_CHOICES}>
                        {(choice) => (
                          <RadioGroup.Item value={choice} class="min-h-11">
                            <RadioGroup.ItemControl />
                            <RadioGroup.ItemLabel>
                              {accessLabel(choice)}
                            </RadioGroup.ItemLabel>
                          </RadioGroup.Item>
                        )}
                      </For>
                    </RadioGroup>
                  </div>
                </SettingsCard>
                <Show when={access() === 'custom'}>
                  <SettingsCard>
                    <div
                      role="group"
                      aria-label={t('demoSynclogin.connFlowScopesLabel')}
                      class="flex flex-col"
                    >
                      <For each={current.scopes}>
                        {(scope) => (
                          <Checkbox
                            checked={chosenScopes().includes(scope.id)}
                            onChange={(on) => toggleScope(scope.id, on)}
                            class="flex min-h-11 items-center gap-3 px-4"
                          >
                            <Checkbox.Control />
                            <Checkbox.Label class="text-sm text-ink">
                              {scopeLabel(scope.labelKey)}
                            </Checkbox.Label>
                          </Checkbox>
                        )}
                      </For>
                    </div>
                  </SettingsCard>
                </Show>
                <p class="text-sm text-ink-muted">
                  {t('demoSynclogin.connFlowStored')}
                </p>
                <Show when={granted(current).length === 0}>
                  <p class="text-sm text-failure-ink">
                    {t('demoSynclogin.connFlowNoScope')}
                  </p>
                </Show>
                <div class="flex flex-wrap justify-between gap-2">
                  <Button
                    variant="ghost"
                    size="sheet"
                    onClick={() => setStep(1)}
                  >
                    {t('demoSynclogin.connFlowBack')}
                  </Button>
                  <Button
                    variant="primary"
                    size="sheet"
                    disabled={granted(current).length === 0}
                    onClick={() => startSignIn()}
                  >
                    {t('demoSynclogin.connFlowNext')}
                  </Button>
                </div>
              </div>
            </SettingsSection>
          )}
        </Show>
      </Match>

      <Match when={step() === 3}>
        <Show when={connector()} keyed>
          {(current) => (
            <SettingsSection
              title={t('demoSynclogin.connFlowStepSignIn', {
                name: current.name,
              })}
              description={stepOf(3)}
            >
              <div class="flex flex-col gap-4">
                <div class="flex flex-col gap-3 rounded-xl border border-dashed border-edge-muted p-4">
                  <div class="flex">
                    <Badge variant="outline" size="sm">
                      {t('demoSynclogin.demoBadge')}
                    </Badge>
                  </div>
                  <p class="text-sm text-ink">
                    {t('demoSynclogin.connDemoSignIn')}
                  </p>
                </div>
                <div class="flex flex-wrap justify-between gap-2">
                  <Button
                    variant="ghost"
                    size="sheet"
                    onClick={() => {
                      stopSignIn();
                      setStep(2);
                    }}
                  >
                    {t('demoSynclogin.connFlowBack')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sheet"
                    onClick={() => {
                      stopSignIn();
                      props.onBack();
                    }}
                  >
                    {t('demoSynclogin.connCancel')}
                  </Button>
                </div>
              </div>
            </SettingsSection>
          )}
        </Show>
      </Match>

      <Match when={step() === 4}>
        <Show when={connector()} keyed>
          {(current) => (
            <SettingsSection
              title={t('demoSynclogin.connFlowStepDone')}
              description={stepOf(4)}
            >
              <div class="flex flex-col gap-4">
                <div class="flex items-start gap-3">
                  <CheckCircleIcon class="mt-0.5 size-5 shrink-0 text-success" />
                  <p class="text-sm text-ink">
                    {t('demoSynclogin.connFlowConnectedBody', {
                      name: current.name,
                    })}
                  </p>
                </div>
                <SettingsCard>
                  <dl class="flex flex-col gap-3 p-4 text-sm">
                    <div class="flex flex-col gap-0.5">
                      <dt class="text-ink-muted">
                        {t('demoSynclogin.connFlowSummaryApp')}
                      </dt>
                      <dd class="text-ink">{current.name}</dd>
                    </div>
                    <div class="flex flex-col gap-0.5">
                      <dt class="text-ink-muted">
                        {t('demoSynclogin.connFlowSummaryAccess')}
                      </dt>
                      <dd class="text-ink">{accessLabel(access())}</dd>
                    </div>
                    <div class="flex flex-col gap-0.5">
                      <dt class="text-ink-muted">
                        {t('demoSynclogin.connFlowSummaryScopes')}
                      </dt>
                      <dd class="text-ink">
                        {joinNames(
                          granted(current).map((scope) =>
                            scopeLabel(scope.labelKey)
                          )
                        )}
                      </dd>
                    </div>
                  </dl>
                </SettingsCard>
                <div class="flex justify-end">
                  <Button
                    variant="primary"
                    size="sheet"
                    onClick={() => props.onDone()}
                  >
                    {t('demoSynclogin.connFlowFinish')}
                  </Button>
                </div>
              </div>
            </SettingsSection>
          )}
        </Show>
      </Match>
    </Switch>
  );
}
