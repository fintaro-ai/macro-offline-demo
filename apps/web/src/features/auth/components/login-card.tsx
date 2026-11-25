import {
  clearSignupConsent,
  rememberSignupConsent,
} from '@app/features/analytics-consent/signup-intent';
import { OnboardingShell } from '@app/features/onboarding/components/onboarding-shell';
import { CONSENT_REQUIRED } from '@app/lib/analytics/consent/config';
import { t } from '@app/lib/i18n';
import { APP_NAME } from '@core/constant/appName';
import {
  PRIVACY_URL as CONSENT_DETAILS_URL,
  PRIVACY_URL,
  TERMS_URL,
} from '@core/constant/legalLinks';
import { Checkbox } from '@ui';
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
  // A new form starts unchecked, so a yes left by an abandoned form is dropped.
  clearSignupConsent();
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
          {/* Its own optional box: not preselected, apart from the terms. */}
          <div class="mt-6 flex w-full items-start gap-2 text-left text-xs text-ink-muted">
            <Checkbox
              size="sm"
              class="gap-2"
              onChange={(checked) => rememberSignupConsent(checked)}
            >
              <Checkbox.Control />
              <Checkbox.Label>
                {t('analyticsConsent.signupCheckbox')}
                <span class="block text-ink-extra-muted">
                  {t('analyticsConsent.signupCheckboxDescription')}{' '}
                  <a
                    href={CONSENT_DETAILS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline underline-offset-2"
                  >
                    {t('analyticsConsent.signupCheckboxLink')}
                  </a>
                </span>
              </Checkbox.Label>
            </Checkbox>
          </div>
        </Show>
        <p class="mt-8 text-xs leading-5 text-ink-extra-muted [text-wrap:balance]">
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
        </p>
      </div>
    </OnboardingShell>
  );
}
