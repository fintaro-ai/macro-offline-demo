/**
 * Plans, AI usage and checkout (`/ai-billing/*`, `/user/stripe/*`). Checkout
 * and the billing portal never leave the page: they answer with the app's own
 * return URL and apply the purchase at once.
 */
import type {
  AiPlanCatalog,
  AiPlanTier,
  AiUsageSnapshot,
  PaidPlan,
} from '@service-auth/ai-billing-types';
import type { SubscriptionStatus } from '@service-auth/generated/schemas/subscriptionStatus';
import type { TrialEligibility } from '@service-auth/generated/schemas/trialEligibility';
import { toDemoAppUrl, withPageLoad } from '../../runtime/app-url';
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { AUTH_KV, currentUser, teamMembers, teamOf, users } from './model';

/** Prices per seat and month in euro cents (Alpenblick resells Macro Business). */
const PLAN_CATALOG: AiPlanCatalog = {
  plans: [
    {
      tier: 'free',
      monthly_price_cents: 0,
      included_ai_cents_per_seat: 100,
      purchasable: false,
    },
    {
      tier: 'premium',
      monthly_price_cents: 4000,
      included_ai_cents_per_seat: 2000,
      purchasable: true,
      auto_reload_default_monthly_limit_cents: 10_000,
    },
    {
      tier: 'business',
      monthly_price_cents: 9000,
      annual_price_per_month_cents: 8000,
      included_ai_cents_per_seat: 6000,
      purchasable: true,
      auto_reload_default_monthly_limit_cents: 20_000,
    },
    {
      tier: 'max',
      monthly_price_cents: 22000,
      annual_price_per_month_cents: 20000,
      included_ai_cents_per_seat: 10000,
      purchasable: true,
      auto_reload_default_monthly_limit_cents: 50_000,
    },
  ],
  credit_packs_cents: [1_000, 2_500, 5_000, 10_000],
  overage_limit_min_cents: 0,
  overage_limit_max_cents: 100_000,
  auto_reload_target_max_cents: 50_000,
  auto_reload_defaults: {
    minimum_balance_cents: 1_000,
    target_balance_cents: 5_000,
  },
};

const PAID_TIERS: readonly AiPlanTier[] = ['premium', 'business', 'max'];

function isPaidPlan(value: unknown): value is PaidPlan {
  return PAID_TIERS.some((tier) => tier === value);
}

function snapshot(ctx: Pick<DemoCtx, 'store'>): AiUsageSnapshot | undefined {
  return ctx.store.kv.get<AiUsageSnapshot>(AUTH_KV.billing);
}

function saveSnapshot(
  ctx: Pick<DemoCtx, 'store'>,
  next: AiUsageSnapshot
): AiUsageSnapshot {
  const remaining =
    next.included_cents - next.used_cents + next.credit_balance_cents;
  const saved = { ...next, remaining_cents: Math.max(0, remaining) };
  ctx.store.kv.set(AUTH_KV.billing, saved);
  return saved;
}

function firstOfMonth(now: Date, offset: number): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)
  ).toISOString();
}

/** A user on no team pays for one seat. Teams only bill human seats. */
function seatCount(ctx: DemoCtx, userId: string): number {
  const team = teamOf(ctx.store, userId);
  if (!team) return 1;
  const userRows = users(ctx.store);
  return teamMembers(ctx.store).count(
    (member) =>
      member.team_id === team.id && !userRows.get(member.user_id)?.isAgent
  );
}

function subscription(ctx: DemoCtx): SubscriptionStatus {
  const user = currentUser(ctx);
  const usage = snapshot(ctx);
  const tier = usage?.tier ?? 'free';
  if (!user || !isPaidPlan(tier)) return {};

  const entry = PLAN_CATALOG.plans.find((plan) => plan.tier === tier);
  const seats = seatCount(ctx, user.id);
  const unit = entry?.monthly_price_cents ?? 0;
  const renewalDate = firstOfMonth(ctx.now(), 1);
  return {
    interval: 'month',
    renewalDate,
    scheduledChange: null,
    billing: {
      currency: 'eur',
      interval: 'month',
      humanSeats: { amount: unit * seats, quantity: seats },
      lineItems: [
        {
          amount: unit * seats,
          included: false,
          kind: 'human_seat',
          name: `Macro ${tier.charAt(0).toUpperCase()}${tier.slice(1)}`,
          plan: tier,
          quantity: seats,
          unitAmount: unit,
        },
      ],
      nextInvoice: { amount: unit * seats, date: renewalDate },
      subscriptionTotal: unit * seats,
    },
  };
}

/** A purchase or trial: the account becomes paid on `plan`. */
function applyPlan(
  ctx: DemoCtx,
  plan: PaidPlan,
  licenseStatus: 'active' | 'trialing'
): void {
  const user = currentUser(ctx);
  if (!user) return;
  users(ctx.store).update(user.id, { licenseStatus, hasTrialed: true });

  const now = ctx.now();
  const seats = seatCount(ctx, user.id);
  const included =
    (PLAN_CATALOG.plans.find((entry) => entry.tier === plan)
      ?.included_ai_cents_per_seat ?? 0) * seats;
  const current = snapshot(ctx);
  saveSnapshot(ctx, {
    ...(current ?? emptySnapshot(user.id, now)),
    tier: plan,
    payer: user.id,
    can_manage_billing: true,
    seats,
    included_cents: included,
  });

  const team = teamOf(ctx.store, user.id);
  if (team) {
    for (const member of teamMembers(ctx.store).list(
      (row) => row.team_id === team.id
    )) {
      if (member.user_id === user.id)
        teamMembers(ctx.store).update(member.id, { plan });
    }
  }
}

function emptySnapshot(userId: string, now: Date): AiUsageSnapshot {
  return {
    tier: 'free',
    unlimited: false,
    payer: userId,
    can_manage_billing: true,
    seats: 1,
    period_start: firstOfMonth(now, 0),
    period_end: firstOfMonth(now, 1),
    included_cents: 100,
    used_cents: 0,
    credits_consumed_cents: 0,
    credit_balance_cents: 0,
    credits_shared_with_team: false,
    overage_enabled: false,
    overage_limit_cents: 0,
    overage_charged_cents: 0,
    overage_suspended: false,
    uncovered_cents: 0,
    remaining_cents: 100,
  };
}

/**
 * The usage the current user sees: the team's snapshot for paid members, a
 * free allowance for a user without a license (a new account).
 */
function usageFor(ctx: DemoCtx): AiUsageSnapshot | undefined {
  const user = currentUser(ctx);
  if (!user) return undefined;
  if (user.licenseStatus !== 'active' && user.licenseStatus !== 'trialing') {
    return emptySnapshot(user.id, ctx.now());
  }
  return snapshot(ctx) ?? emptySnapshot(user.id, ctx.now());
}

defineRoutes(
  'auth',
  (r) => {
    r.get(
      '/ai-billing/summary',
      (ctx) => usageFor(ctx) ?? status(401, { error: 'unauthorized' })
    );
    r.get('/ai-billing/plans', () => PLAN_CATALOG);

    r.patch('/ai-billing/overage', async (ctx) => {
      const usage = usageFor(ctx);
      if (!usage) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{ enabled?: boolean; limitCents?: number }>();
      return saveSnapshot(ctx, {
        ...usage,
        overage_enabled: body?.enabled ?? usage.overage_enabled,
        overage_limit_cents: body?.limitCents ?? usage.overage_limit_cents,
      });
    });

    r.patch('/ai-billing/auto-reload', async (ctx) => {
      const usage = usageFor(ctx);
      if (!usage) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{
        enabled?: boolean;
        minimumBalanceCents?: number;
        targetBalanceCents?: number;
        monthlySpendLimitCents?: number | null;
      }>();
      const enabled = body?.enabled ?? usage.auto_reload?.active ?? false;
      return saveSnapshot(ctx, {
        ...usage,
        overage_enabled: enabled || usage.overage_enabled,
        auto_reload: {
          minimum_balance_cents:
            body?.minimumBalanceCents ??
            usage.auto_reload?.minimum_balance_cents ??
            1_000,
          target_balance_cents:
            body?.targetBalanceCents ??
            usage.auto_reload?.target_balance_cents ??
            5_000,
          monthly_spend_limit_cents:
            body?.monthlySpendLimitCents !== undefined
              ? body.monthlySpendLimitCents
              : (usage.auto_reload?.monthly_spend_limit_cents ?? null),
          suspended: false,
          active: enabled,
        },
      });
    });

    r.post('/ai-billing/credits/purchase', async (ctx) => {
      const usage = usageFor(ctx);
      if (!usage) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{ amountCents?: number }>();
      const amountCents = body?.amountCents ?? 0;
      const next = saveSnapshot(ctx, {
        ...usage,
        credit_balance_cents: usage.credit_balance_cents + amountCents,
      });
      return { status: 'paid', amountCents, snapshot: next };
    });

    r.post('/ai-billing/credits/checkout', async (ctx) => {
      const usage = usageFor(ctx);
      if (!usage) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{
        amountCents?: number;
        successUrl?: string;
      }>();
      saveSnapshot(ctx, {
        ...usage,
        credit_balance_cents:
          usage.credit_balance_cents + (body?.amountCents ?? 0),
      });
      return { url: toDemoAppUrl(body?.successUrl ?? '/settings/billing') };
    });

    r.get('/user/stripe/trial_eligibility', (ctx): TrialEligibility => {
      const user = currentUser(ctx);
      const paid =
        user?.licenseStatus === 'active' || user?.licenseStatus === 'trialing';
      return { eligible: !user?.hasTrialed, existingSubscription: paid };
    });

    r.get('/user/stripe/plan', (ctx) => subscription(ctx));

    r.post('/user/stripe/plan', async (ctx) => {
      const body = await ctx.json<{ plan?: unknown }>();
      if (!isPaidPlan(body?.plan))
        return status(400, { error: 'unknown plan' });
      applyPlan(ctx, body.plan, 'active');
      return { plan: body.plan };
    });

    // Checkout returns straight to the app's success URL, already paid.
    r.post('/user/stripe/checkoutv2', async (ctx) => {
      const body = await ctx.json<{
        successUrl?: string;
        plan?: unknown;
        onboardingTrial?: boolean;
      }>();
      const plan = isPaidPlan(body?.plan) ? body.plan : 'business';
      applyPlan(ctx, plan, body?.onboardingTrial ? 'trialing' : 'active');
      // The app leaves for this URL and waits for the page to load again
      // (the plan step stays on "Opening your workspace…" until then), so
      // the plan must be saved and the URL must reload the page.
      await ctx.store.flush();
      return {
        url: withPageLoad(toDemoAppUrl(body?.successUrl ?? '/')),
        ...(body?.onboardingTrial ? { trialDays: 30 } : {}),
      };
    });

    r.post('/user/stripe/portal', async (ctx) => {
      const body = await ctx.json<{ returnUrl?: string }>();
      return { url: toDemoAppUrl(body?.returnUrl ?? '/settings/billing') };
    });

    r.get('/user/quota', () => ({
      ai_chat_messages: 184,
      documents: 61,
      max_ai_chat_messages: 100_000,
      max_documents: 100_000,
    }));
  },
  'auth/billing'
);
