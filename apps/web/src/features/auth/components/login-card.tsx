import { OnboardingShell } from '@app/features/onboarding/components/onboarding-shell';
import { CONSENT_REQUIRED } from '@app/lib/analytics/consent/config';
import { t } from '@app/lib/i18n';
import { APP_NAME } from '@core/constant/appName';
import { PRIVACY_URL, TERMS_URL } from '@core/constant/legalLinks';
import { type JSX, Show } from 'solid-js';
import FintaroIcon from '../../../../branding/fintaro-icon.svg';

/** The centered sign-in card, framed and styled like onboarding's slides. */
export function LoginCard(props: {
  /** The header yields to the on-screen keyboard on phones. */
  compact: boolean;
  /** The agent signup page names what it creates. */
  agentSignup?: boolean;
  children: JSX.Element;
}) {
  return (
    <OnboardingShell>
      <div class="mx-auto flex w-full max-w-sm flex-col items-center text-center">
        <Show when={!props.compact}>
          <FintaroIcon aria-hidden="true" class="size-16 shrink-0" />
          <h1
            tabindex="-1"
            class="mt-8 font-[Roboto_Slab_Variable] text-[30px] font-[315] leading-[1.2] tracking-[-.025em] outline-none [text-wrap:balance] sm:text-[36px]"
          >
            {props.agentSignup
              ? 'Sign up as an agent'
              : `Welcome to ${APP_NAME}`}
          </h1>
          <Show when={props.agentSignup}>
            <p class="mt-4 font-[Inter_Variable] text-sm leading-6 text-ink-muted sm:text-[15px]">
              Use your own Google account or email address. You get an SDK token
              next.
            </p>
          </Show>
        </Show>
        <div
          class={props.compact ? 'w-full text-left' : 'mt-9 w-full text-left'}
        >
          {props.children}
        </div>
        <Show when={CONSENT_REQUIRED}>
          <p class="mt-6 text-left text-xs leading-5 text-ink-extra-muted">
            <strong>{t('analyticsConsent.signupObjectionLead')}</strong>{' '}
            {t('analyticsConsent.signupObjectionNotice')}
          </p>
        </Show>
        <p class="mt-8 text-xs leading-5 text-ink-extra-muted [text-wrap:balance]">
          <Show
            when={CONSENT_REQUIRED}
            fallback={
              <>
                By continuing, you agree to our{' '}
                <a
                  href={TERMS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="underline underline-offset-2 hover:text-ink-muted"
                >
                  terms
                </a>{' '}
                and{' '}
                <a
                  href={PRIVACY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="underline underline-offset-2 hover:text-ink-muted"
                >
                  privacy policy
                </a>
                .
              </>
            }
          >
            {t('analyticsConsent.signupTermsLead')}
            <a
              href={TERMS_URL}
              target="_blank"
              rel="noopener noreferrer"
              class="underline underline-offset-2 hover:text-ink-muted"
            >
              {t('analyticsConsent.signupTermsLink')}
            </a>
            {t('analyticsConsent.signupTermsMid')}
            <a
              href={PRIVACY_URL}
              target="_blank"
              rel="noopener noreferrer"
              class="underline underline-offset-2 hover:text-ink-muted"
            >
              {t('analyticsConsent.signupPrivacyLink')}
            </a>
            {t('analyticsConsent.signupTermsTail')}
          </Show>
        </p>
      </div>
    </OnboardingShell>
  );
}
