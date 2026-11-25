import { HEATMAPS_AVAILABLE } from '@app/lib/analytics/consent/config';
import { t } from '@app/lib/i18n';
import { PRIVACY_URL } from '@core/constant/legalLinks';
import { fireAndForget } from '@core/util/fireAndForget';
import { useRecordConsentMutation } from '@queries/auth/user-consent';
import { Button, Dialog, Surface, ToggleSwitch } from '@ui';
import { createSignal, Show } from 'solid-js';
import { dialogDecisions } from './decisions';
import { useAnalyticsConsent } from './use-analytics-consent';

/**
 * Asks once after sign-in, and again after six months of a refusal, thirteen
 * months of a yes, or a new text. Accept and Decline are the same size.
 * Mounted only with `VITE_ANALYTICS_CONSENT=required`.
 */
export function AnalyticsConsentDialog(props: { signedIn: () => boolean }) {
  const consent = useAnalyticsConsent(props.signedIn);
  const record = useRecordConsentMutation();
  const [dismissed, setDismissed] = createSignal(false);
  const [statistik, setStatistik] = createSignal(false);
  const [heatmaps, setHeatmaps] = createSignal(false);

  const prompt = () => {
    const current = consent.prompt();
    return current === 'none' ? undefined : current;
  };
  const open = () => prompt() !== undefined && !dismissed();
  const heatmapsOnly = () => prompt() === 'heatmaps';
  // Statistics must be on for Accept; heatmaps ride on the statistics session.
  const canAccept = () => (heatmapsOnly() ? heatmaps() : statistik());

  const answer = async (accepted: boolean) => {
    const current = prompt();
    if (!current) return;
    const decisions = dialogDecisions(
      current,
      accepted,
      { statistik: statistik(), heatmaps: heatmaps() },
      HEATMAPS_AVAILABLE
    );
    try {
      await record.mutateAsync(decisions);
    } catch {
      // The mutation already told the person; the dialog stays for a retry.
    }
  };

  return (
    <Dialog
      open={open()}
      onOpenChange={(isOpen) => !isOpen && setDismissed(true)}
      class="w-120"
    >
      <Surface depth={2} class="rounded-xl">
        <div class="flex flex-col gap-4 p-4 max-h-[85vh] overflow-y-auto">
          <Dialog.Title>
            {heatmapsOnly()
              ? t('analyticsConsent.dialogTitleHeatmaps')
              : t('analyticsConsent.dialogTitle')}
          </Dialog.Title>
          <p class="text-sm text-ink-muted">
            {t('analyticsConsent.dialogIntro')}
          </p>
          <Show when={!heatmapsOnly()}>
            <ConsentSwitchRow
              label={t('analyticsConsent.statistikLabel')}
              description={t('analyticsConsent.statistikDescription')}
              checked={statistik()}
              onChange={(on) => {
                setStatistik(on);
                if (!on) setHeatmaps(false);
              }}
            />
          </Show>
          <Show when={HEATMAPS_AVAILABLE}>
            <ConsentSwitchRow
              label={t('analyticsConsent.heatmapsLabel')}
              description={t('analyticsConsent.heatmapsDescription')}
              checked={heatmaps()}
              disabled={!heatmapsOnly() && !statistik()}
              onChange={setHeatmaps}
            />
          </Show>
          <Show when={!heatmapsOnly()}>
            <p class="text-xs text-ink-muted">
              {t('analyticsConsent.serverNotice')}
            </p>
          </Show>
          <a
            href={PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="text-sm underline underline-offset-2"
          >
            {t('analyticsConsent.privacyLink')}
          </a>
          <div class="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              class="w-full"
              disabled={record.isPending}
              onClick={() => fireAndForget(answer(false), 'analytics-consent')}
            >
              {t('analyticsConsent.decline')}
            </Button>
            <Button
              variant="secondary"
              class="w-full"
              disabled={record.isPending || !canAccept()}
              onClick={() => fireAndForget(answer(true), 'analytics-consent')}
            >
              {t('analyticsConsent.accept')}
            </Button>
          </div>
        </div>
      </Surface>
    </Dialog>
  );
}

function ConsentSwitchRow(props: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div class="flex items-start justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <span class="text-sm font-medium">{props.label}</span>
        <span class="text-xs text-ink-muted">{props.description}</span>
      </div>
      <ToggleSwitch
        size="md"
        label={props.label}
        labelClass="sr-only"
        checked={props.checked}
        disabled={props.disabled}
        onChange={props.onChange}
      />
    </div>
  );
}
