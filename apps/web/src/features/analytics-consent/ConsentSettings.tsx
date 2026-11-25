import {
  CONSENT_REQUIRED,
  HEATMAPS_AVAILABLE,
} from '@app/lib/analytics/consent/config';
import { isCurrentDecision } from '@app/lib/analytics/consent/policy';
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { useRecordConsentMutation } from '@queries/auth/user-consent';
import { ToggleSwitch } from '@ui';
import { Show } from 'solid-js';
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from '../settings/primitives';
import { settingsDecision } from './decisions';
import { useAnalyticsConsent } from './use-analytics-consent';

/**
 * The same choices as the bar, changeable at any time, plus the objection to
 * the pseudonymous id on server-side counts. Turning statistics off takes
 * effect at once and is not an objection.
 * Shown only with `VITE_ANALYTICS_CONSENT=required`.
 */
export function ConsentSettings() {
  const consent = useAnalyticsConsent(() => true);
  const record = useRecordConsentMutation();

  const change = (
    purpose: 'statistik' | 'heatmaps' | 'widerspruch',
    granted: boolean
  ) => {
    const decisions = [settingsDecision(purpose, granted)];
    // Every purpose gets an answer, so the bar does not ask again.
    if (
      purpose === 'statistik' &&
      granted &&
      !isCurrentDecision(consent.stored()?.heatmaps)
    ) {
      decisions.push(settingsDecision('heatmaps', false));
    }
    fireAndForget(
      record.mutateAsync(decisions).catch(() => {}),
      'analytics-consent'
    );
  };

  return (
    <Show when={CONSENT_REQUIRED}>
      <SettingsSection
        title={t('analyticsConsent.settingsTitle')}
        target="Privacy"
      >
        <SettingsCard>
          <SettingsRow
            label={t('analyticsConsent.statistikLabel')}
            description={t('analyticsConsent.settingsStatistikDescription')}
          >
            <ToggleSwitch
              size="md"
              label={t('analyticsConsent.statistikLabel')}
              labelClass="sr-only"
              checked={consent.effective().statistik}
              disabled={!consent.ready() || record.isPending}
              onChange={(on) => change('statistik', on)}
            />
          </SettingsRow>
          <Show when={HEATMAPS_AVAILABLE}>
            <SettingsRow
              label={t('analyticsConsent.heatmapsLabel')}
              description={t('analyticsConsent.settingsHeatmapsDescription')}
            >
              <ToggleSwitch
                size="md"
                label={t('analyticsConsent.heatmapsLabel')}
                labelClass="sr-only"
                checked={consent.effective().heatmaps}
                disabled={
                  !consent.ready() ||
                  record.isPending ||
                  !consent.effective().statistik
                }
                onChange={(on) => change('heatmaps', on)}
              />
            </SettingsRow>
          </Show>
          <SettingsRow
            label={t('analyticsConsent.settingsObjectionLabel')}
            description={t('analyticsConsent.settingsObjectionDescription')}
          >
            <ToggleSwitch
              size="md"
              label={t('analyticsConsent.settingsObjectionLabel')}
              labelClass="sr-only"
              checked={consent.serverObjection()}
              disabled={!consent.ready() || record.isPending}
              onChange={(on) => change('widerspruch', on)}
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>
    </Show>
  );
}
