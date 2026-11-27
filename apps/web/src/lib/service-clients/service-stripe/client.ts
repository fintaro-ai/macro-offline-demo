import { registerClient } from '@core/util/mockClient';
import type { PaidPlan } from '@service-auth/ai-billing-types';
import { authServiceClient } from '@service-auth/client';

export const stripeServiceClient = {
  /**
   * Creates a checkout session via the v2 endpoint. The backend resolves the
   * plan price and trial eligibility; trial requests require confirmed terms.
   * @returns The URL of the checkout session
   */
  createCheckoutSessionV2: async (
    args: {
      type?: string;
      discount?: string;
      /** Override the default success URL. Useful for flows that want the user returned to a specific page. */
      successUrl?: string;
      /** Override the default cancel URL. Useful for flows that want cancellation to return to a specific page. */
      cancelUrl?: string;
      /** The plan to subscribe to; defaults to Premium. */
      plan?: PaidPlan;
      /** Request the server-validated first-subscription trial. */
      onboardingTrial?: boolean;
    } = {}
  ) => {
    const {
      type = '',
      discount,
      successUrl,
      cancelUrl,
      plan,
      onboardingTrial,
    } = args;

    const result = await authServiceClient.createCheckoutSessionV2({
      successUrl:
        successUrl ??
        `${window.location.origin}/app/?subscriptionSuccess=true${type ? `&type=${type}` : ''}`,
      cancelUrl:
        cancelUrl ?? `${window.location.origin}/app?subscriptionCancel=true`,
      discount: discount ?? null,
      plan,
      onboardingTrial,
    });

    if (!result.isOk()) {
      throw new Error(
        result.error?.[0]?.message ?? 'Failed to create checkout session'
      );
    }

    if (onboardingTrial && result.value.trialDays !== 30) {
      throw new Error(
        'Your free trial could not be confirmed. Please try again later.'
      );
    }
    return result.value.url;
  },
  /**
   * Creates a portal session
   * @returns The URL of the portal session
   */
  createPortalSession: async () => {
    const result = await authServiceClient.createPortalSession({
      returnUrl: `${window.location.origin}/app`,
    });

    if (!result.isOk()) {
      throw new Error(
        result.error?.[0]?.message ?? 'Failed to create portal session'
      );
    }

    return result.value;
  },
};

registerClient('stripe', stripeServiceClient);
