import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowLeftIcon from '@icon/system/regular/arrow-left.svg';
import ClockCounterClockwiseIcon from '@icon/system/regular/clock-counter-clockwise.svg';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import { Badge, Button, confirmDialog, Item } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { type AvvStatus, CONNECTORS } from './sample';

export type PrivacyScreenProps = {
  /** Returns to the previous page. */
  onBack: () => void;
  /** Opens the list of connected apps. */
  onConnectors: () => void;
};

/** The processing agreement states, as a badge each (labels in render). */
const AVV_BADGES: Record<
  AvvStatus,
  { variant: 'success' | 'outline' | 'ghost'; label: () => string }
> = {
  signed: {
    variant: 'success',
    label: () => t('demoSynclogin.connAvvSigned'),
  },
  pending: {
    variant: 'outline',
    label: () => t('demoSynclogin.connAvvPending'),
  },
  none: {
    variant: 'ghost',
    label: () => t('demoSynclogin.connAvvNone'),
  },
};

/**
 * Processor names by their sample key. Each value calls `t()` when rendered,
 * so the text follows the interface language.
 */
const PROCESSOR_LABELS: Record<string, () => string> = {
  connProcessor: () => t('demoSynclogin.connProcessor'),
};

function processorText(key: string): string {
  const label = PROCESSOR_LABELS[key];
  return label ? label() : key;
}

/**
 * The privacy page of SyncLogin connections: information and export of the
 * connection data, the demo retention periods, the processors behind each
 * connection with their processing agreement state, and withdrawing all
 * connections at once. Every value is demo data; no request is sent, no data
 * location is claimed (the location is still to be checked). Demo tools only;
 * renders nothing otherwise.
 */
export function PrivacyScreen(props: PrivacyScreenProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [requested, setRequested] = createSignal(false);

  async function disconnectAll() {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.connPrivacyDisconnectAllTitle'),
      body: t('demoSynclogin.connPrivacyDisconnectAllBody'),
      confirmLabel: t('demoSynclogin.connPrivacyDisconnectAllConfirm'),
      cancelLabel: t('demoSynclogin.connCancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    toast.success(t('demoSynclogin.connPrivacyDisconnected'));
  }

  return (
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6">
      <header class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="icon-xl"
            aria-label={t('demoSynclogin.connBack')}
            onClick={() => props.onBack()}
          >
            <ArrowLeftIcon class="size-4" />
          </Button>
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onConnectors()}
          >
            {t('demoSynclogin.connPrivacyConnections')}
          </Button>
        </div>
        <div class="flex items-start gap-4">
          <div class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-button-secondary-bg text-ink">
            <ShieldCheckIcon class="size-6" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <h1 class="text-xl font-semibold break-words text-ink">
              {t('demoSynclogin.connPrivacyPageTitle')}
            </h1>
            <p class="text-sm leading-relaxed text-ink-muted">
              {t('demoSynclogin.connPrivacyPageDescription')}
            </p>
            <p class="text-xs text-ink-extra-muted">
              {t('demoSynclogin.connPrivacyDemoNote')}
            </p>
          </div>
        </div>
      </header>

      <SettingsSection title={t('demoSynclogin.connPrivacyAccessTitle')}>
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>
                {t('demoSynclogin.connPrivacyRequestTitle')}
              </Item.Title>
              <Item.Description>
                {t('demoSynclogin.connPrivacyRequestDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="w-full sm:w-auto">
              <Show
                when={requested()}
                fallback={
                  <Button
                    variant="secondary"
                    size="sheet"
                    class="w-full sm:w-auto"
                    onClick={() => setRequested(true)}
                  >
                    {t('demoSynclogin.connPrivacyRequest')}
                  </Button>
                }
              >
                <Badge variant="outline" size="sm">
                  {t('demoSynclogin.connPrivacyInProgress')}
                </Badge>
              </Show>
            </Item.Actions>
          </Item>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>
                {t('demoSynclogin.connPrivacyExportTitle')}
              </Item.Title>
              <Item.Description>
                {t('demoSynclogin.connPrivacyExportDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="w-full sm:w-auto">
              <Button
                variant="secondary"
                size="sheet"
                class="w-full sm:w-auto"
                onClick={() =>
                  toast.success(t('demoSynclogin.connPrivacyExported'))
                }
              >
                <DownloadIcon class="size-4" />
                {t('demoSynclogin.connPrivacyExport')}
              </Button>
            </Item.Actions>
          </Item>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.connPrivacyRetentionTitle')}
        description={t('demoSynclogin.connPrivacyRetentionDescription')}
      >
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Media>
              <ClockCounterClockwiseIcon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>
                {t('demoSynclogin.connPrivacyRetentionLogTitle')}
              </Item.Title>
              <Item.Description>
                {t('demoSynclogin.connPrivacyRetentionLogDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="pl-[3.25rem] sm:pl-0">
              <Badge variant="outline" size="sm">
                {t('demoSynclogin.connPrivacyRetentionDays', { count: 90 })}
              </Badge>
            </Item.Actions>
          </Item>
          <Item class="flex-wrap">
            <Item.Media>
              <ClockCounterClockwiseIcon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>
                {t('demoSynclogin.connPrivacyRetentionSessionsTitle')}
              </Item.Title>
              <Item.Description>
                {t('demoSynclogin.connPrivacyRetentionSessionsDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="pl-[3.25rem] sm:pl-0">
              <Badge variant="outline" size="sm">
                {t('demoSynclogin.connPrivacyRetentionDays', { count: 30 })}
              </Badge>
            </Item.Actions>
          </Item>
          <Item class="flex-wrap">
            <Item.Media>
              <ClockCounterClockwiseIcon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>
                {t('demoSynclogin.connPrivacyRetentionTokensTitle')}
              </Item.Title>
              <Item.Description>
                {t('demoSynclogin.connPrivacyRetentionTokensDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="pl-[3.25rem] sm:pl-0">
              <Badge variant="outline" size="sm">
                {t('demoSynclogin.connPrivacyUntilRevoked')}
              </Badge>
            </Item.Actions>
          </Item>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.connPrivacyProcessorsTitle')}
        description={t('demoSynclogin.connPrivacyProcessorsDescription')}
      >
        <SettingsCard>
          <For each={CONNECTORS}>
            {(connector) => {
              const avv = AVV_BADGES[connector.avv];
              return (
                <Item class="flex-wrap">
                  <Item.Media>
                    <connector.icon class="size-5" />
                  </Item.Media>
                  <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
                    <Item.Title>{connector.name}</Item.Title>
                    <Item.Description>
                      {processorText(connector.processor)}
                    </Item.Description>
                    <Item.Metadata>
                      {t('demoSynclogin.connRegionTbd')}
                    </Item.Metadata>
                  </Item.Content>
                  <Item.Actions class="pl-[3.25rem] sm:pl-0">
                    <Badge variant={avv.variant} size="sm">
                      {avv.label()}
                    </Badge>
                  </Item.Actions>
                </Item>
              );
            }}
          </For>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t('demoSynclogin.connPrivacyRevokeTitle')}>
        <SettingsCard>
          <div class="flex flex-col gap-4 px-4 py-4">
            <p class="text-sm leading-relaxed text-ink">
              {t('demoSynclogin.connPrivacyRevokeText')}
            </p>
            <div>
              <Button
                variant="danger"
                size="sheet"
                class="w-full sm:w-auto"
                onClick={() =>
                  fireAndForget(
                    disconnectAll(),
                    'demo.synclogin.privacy.disconnect-all'
                  )
                }
              >
                {t('demoSynclogin.connPrivacyDisconnectAll')}
              </Button>
            </div>
          </div>
        </SettingsCard>
      </SettingsSection>
    </div>
  );
}
