import { t } from '@app/lib/i18n';
import { match } from 'ts-pattern';

/**
 * What to tell someone whose Google or Microsoft sign-in came back without
 * completing (`?sso_error=` from the auth service), on the email step it
 * falls back to. Undefined when there was no failed sign-in.
 */
export function ssoFallbackNotice(error: string | undefined) {
  if (!error) return undefined;
  return match(error)
    .with(
      'admin_consent_required',
      () => t('auth.ssoAdminConsent')
    )
    .with(
      'cancelled',
      () => t('auth.ssoCancelled')
    )
    .otherwise(
      () => t('auth.ssoFailed')
    );
}
