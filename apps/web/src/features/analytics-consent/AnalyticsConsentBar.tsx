import { barPurposesToWrite } from '@app/lib/analytics/consent/policy';
import { t } from '@app/lib/i18n';
import { IMPRINT_URL, PRIVACY_URL } from '@core/constant/legalLinks';
import { fireAndForget } from '@core/util/fireAndForget';
import { useRecordConsentMutation } from '@queries/auth/user-consent';
import { Button } from '@ui';
import { Show } from 'solid-js';
import { barDecisions } from './decisions';
import { useAnalyticsConsent } from './use-analytics-consent';

/**
 * A plain bar at the bottom edge, shown after the first sign-in until the
 * person chooses, and again after six months of a refusal, thirteen months of
 * a yes, or a new text. It does not block the app. Allow and Decline are the
 * same size; one answer covers statistics and heatmaps. Mounted only with
 * `VITE_ANALYTICS_CONSENT=required`, in every build (web and desktop).
 */
export function AnalyticsConsentBar(props: { signedIn: () => boolean }) {
  const consent = useAnalyticsConsent(props.signedIn);
  const record = useRecordConsentMutation();

  const answer = async (accepted: boolean) => {
    try {
      await record.mutateAsync(
        barDecisions(
          accepted,
          barPurposesToWrite(consent.stored(), accepted, new Date())
        )
      );
    } catch {
      // The mutation already told the person; the bar stays for a retry.
    }
  };

  return (
    <Show when={consent.prompt() !== 'none'}>
      <section
        aria-label={t('analyticsConsent.barLabel')}
        class="fixed inset-x-0 bottom-0 z-50 border-t border-edge bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div class="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex flex-col gap-1">
            <p class="text-sm">
              {t('analyticsConsent.barText')}{' '}
              <a
                href={PRIVACY_URL}
                target="_blank"
                rel="noopener noreferrer"
                class="underline underline-offset-2"
              >
                {t('analyticsConsent.barDetails')}
              </a>
              <Show when={IMPRINT_URL}>
                {(href) => (
                  <>
                    {' · '}
                    <a
                      href={href()}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="underline underline-offset-2"
                    >
                      {t('workspaceTerms.imprintLink')}
                    </a>
                  </>
                )}
              </Show>
            </p>
            <p class="text-xs text-ink-muted">
              <strong>{t('analyticsConsent.barObjectionLead')}</strong>{' '}
              {t('analyticsConsent.barObjection')}
            </p>
          </div>
          <div class="flex shrink-0 gap-2">
            <Button
              variant="secondary"
              class="min-w-24"
              disabled={record.isPending}
              onClick={() => fireAndForget(answer(false), 'analytics-consent')}
            >
              {t('analyticsConsent.decline')}
            </Button>
            <Button
              variant="secondary"
              class="min-w-24"
              disabled={record.isPending}
              onClick={() => fireAndForget(answer(true), 'analytics-consent')}
            >
              {t('analyticsConsent.accept')}
            </Button>
          </div>
        </div>
      </section>
    </Show>
  );
}
