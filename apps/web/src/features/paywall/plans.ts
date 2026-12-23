import { formatLocale, type TranslationKey, t } from '@app/lib/i18n';
import type { BillingInterval } from '@service-auth/generated/schemas/billingInterval';

/** API tier identifiers remain stable; `premium` is displayed as Pro. */
export type PlanTier = 'free' | 'premium' | 'business' | 'max';
/** Pro is bought and run by the customer; Business and Max get onboarding and
 * a contact from the Macro team. */
export type PlanService = 'self-serve' | 'white-glove';
export type Plan = {
  tier: PlanTier;
  name: string;
  /** Month-to-month price per seat, dollars. */
  price: number;
  /** Price per seat per month when billed annually; absent for plans not
   * sold annually. */
  annualPrice?: number;
  service?: PlanService;
  highlighted: boolean;
};

/** The interval a plan's checkout starts on: annual where it is sold. */
export function defaultInterval(tier: PaidPlanTier): BillingInterval {
  return PLAN_BY_TIER[tier].annualPrice === undefined ? 'month' : 'year';
}

/** Whether `tier` can be bought at `interval`. Pro is monthly only. */
export function soldAt(tier: PaidPlanTier, interval: BillingInterval): boolean {
  return interval === 'month' || PLAN_BY_TIER[tier].annualPrice !== undefined;
}

/** A plan's price per seat per month at `interval`, dollars. */
export function planPriceAt(tier: PlanTier, interval: BillingInterval): number {
  const plan = PLAN_BY_TIER[tier];
  if (interval === 'year' && plan.annualPrice !== undefined) {
    return plan.annualPrice;
  }
  return plan.price;
}

/** Plans cheapest first, so a move to a later one is an upgrade. */
const PLAN_ORDER: readonly PlanTier[] = ['free', 'premium', 'business', 'max'];

/** Whether moving from `from` to `to` is an upgrade (charged now) rather
 * than a downgrade (at renewal). */
export function isUpgrade(from: PlanTier, to: PlanTier): boolean {
  return PLAN_ORDER.indexOf(to) > PLAN_ORDER.indexOf(from);
}

/**
 * Included AI per seat per period in cents at provider cost, by tier. The
 * backend owns these numbers; read them from the plan catalog with
 * `useIncludedAiCentsByTier` (`@queries/auth`) rather than hard-coding them.
 * Empty until the catalog has loaded.
 */
export type IncludedAiCentsByTier = Partial<Record<PlanTier, number>>;

/** "$20" for whole dollars, "$12.50" otherwise, in the interface language. */
export function formatDollars(dollars: number): string {
  const digits = Number.isInteger(dollars) ? 0 : 2;
  return t('settingsBilling.dollars', {
    amount: dollars.toLocaleString(formatLocale(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  });
}

/** {@link formatDollars} for a price in cents; undefined while unknown. */
export function formatPlanPrice(cents: number | undefined): string | undefined {
  return cents === undefined ? undefined : formatDollars(cents / 100);
}
/** Tiers that correspond to real Stripe products. Excludes 'free'. */
export type PaidPlanTier = Exclude<PlanTier, 'free'>;

const UPGRADE_PLANS: Record<PlanTier, readonly PaidPlanTier[]> = {
  free: ['premium', 'business', 'max'],
  premium: ['business', 'max'],
  business: ['max'],
  max: [],
};

/** The paywall offers only tiers above the current plan. */
export function getUpgradePlans(tier: PlanTier): readonly PaidPlanTier[] {
  return UPGRADE_PLANS[tier];
}

const FREE_PLAN = {
  tier: 'free',
  name: 'Free',
  price: 0,
  highlighted: false,
} as const satisfies Plan;

const PREMIUM_PLAN = {
  tier: 'premium',
  name: 'Pro',
  price: 40,
  service: 'self-serve',
  highlighted: true,
} as const satisfies Plan;

const BUSINESS_PLAN = {
  tier: 'business',
  name: 'Business',
  price: 90,
  annualPrice: 80,
  service: 'white-glove',
  highlighted: false,
} as const satisfies Plan;

const MAX_PLAN = {
  tier: 'max',
  name: 'Max',
  price: 220,
  annualPrice: 200,
  service: 'white-glove',
  highlighted: false,
} as const satisfies Plan;

export const PLANS = [
  FREE_PLAN,
  PREMIUM_PLAN,
  BUSINESS_PLAN,
  MAX_PLAN,
] as const satisfies Plan[];

export const PLAN_BY_TIER: Record<PlanTier, Plan> = {
  free: FREE_PLAN,
  premium: PREMIUM_PLAN,
  business: BUSINESS_PLAN,
  max: MAX_PLAN,
};

/** Older checkout services still use the API tier's old display name. */
export function billingMessage(message: string): string {
  return message.replace(/\bPremium\b/g, PLAN_BY_TIER.premium.name);
}

interface PlanFeature {
  label: string;
  values: Record<PlanTier, string>;
  /** Shown only where AI usage billing applies. */
  aiUsageBilling?: boolean;
}

/**
 * Product copy for included usage, relative to Pro rather than dollar
 * allowances. English, for the comparison tables of onboarding and the invite
 * offer, which are not translated; elsewhere use {@link planUsageLabel}.
 */
export const PLAN_USAGE_LABELS: Record<PlanTier, string> = {
  free: 'Limited usage',
  premium: 'Standard usage',
  business: '3× usage',
  max: '10× usage',
};

const PLAN_USAGE_KEYS = {
  free: 'settingsBilling.usageFree',
  premium: 'settingsBilling.usagePremium',
  business: 'settingsBilling.usageBusiness',
  max: 'settingsBilling.usageMax',
} as const satisfies Record<PlanTier, TranslationKey>;

/** {@link PLAN_USAGE_LABELS} in the interface language. */
export function planUsageLabel(tier: PlanTier): string {
  return t(PLAN_USAGE_KEYS[tier]);
}

/** Routines each plan keeps active at once; mirrors `RoutineLimit::for_plan` in `crates/scheduled_action`. */
const ACTIVE_ROUTINE_LIMITS: Record<PlanTier, number> = {
  free: 10,
  premium: 1_000,
  business: 3_000,
  max: 10_000,
};

/** The active routine limits as English copy, for the comparison tables. */
export const PLAN_ACTIVE_ROUTINES: Record<PlanTier, string> = {
  free: ACTIVE_ROUTINE_LIMITS.free.toLocaleString('en-US'),
  premium: ACTIVE_ROUTINE_LIMITS.premium.toLocaleString('en-US'),
  business: ACTIVE_ROUTINE_LIMITS.business.toLocaleString('en-US'),
  max: ACTIVE_ROUTINE_LIMITS.max.toLocaleString('en-US'),
};

function activeRoutines(tier: PlanTier): string {
  return t('settingsBilling.benefitRoutines', {
    count: ACTIVE_ROUTINE_LIMITS[tier],
  });
}

const PLAN_BENEFITS: Record<PlanTier, (usage: string | undefined) => string[]> =
  {
    free: (usage) => [
      t('settingsBilling.benefitHaiku'),
      ...(usage ? [usage] : []),
      t('settingsBilling.benefitMcp'),
      activeRoutines('free'),
      t('settingsBilling.benefitEmailAccounts', { count: 2 }),
      t('settingsBilling.benefitStorage', { size: '5 GB' }),
    ],
    premium: (usage) => [
      t('settingsBilling.benefitAllAgents'),
      t('settingsBilling.benefitAllModels'),
      ...(usage ? [usage] : []),
      t('settingsBilling.benefitNoWatermark'),
      activeRoutines('premium'),
      t('settingsBilling.benefitUnlimitedEmailAccounts'),
      t('settingsBilling.benefitStorage', { size: '100 GB' }),
    ],
    business: () => [
      t('settingsBilling.benefitEverythingIn', { plan: PREMIUM_PLAN.name }),
      t('settingsBilling.benefitMoreUsage', {
        times: 3,
        plan: PREMIUM_PLAN.name,
      }),
      activeRoutines('business'),
      t('settingsBilling.benefitSecurity'),
      t('settingsBilling.benefitContracts'),
      t('settingsBilling.benefitSupport'),
    ],
    max: () => [
      t('settingsBilling.benefitEverythingIn', { plan: BUSINESS_PLAN.name }),
      t('settingsBilling.benefitMoreUsage', {
        times: 10,
        plan: PREMIUM_PLAN.name,
      }),
      activeRoutines('max'),
      t('settingsBilling.benefitStorage', { size: '1 TB' }),
    ],
  };

/** Shared Billing/paywall bullets; only Free and Pro usage labels require the flag. */
export function planBenefits(
  tier: PlanTier,
  aiUsageBilling: boolean
): string[] {
  return PLAN_BENEFITS[tier](aiUsageBilling ? planUsageLabel(tier) : undefined);
}

const PLAN_FEATURE_ROWS: PlanFeature[] = [
  {
    label: 'AI Agent',
    values: {
      free: 'Haiku',
      premium: 'All models',
      business: 'All models',
      max: 'All models',
    },
  },
  {
    label: 'Beyond included',
    aiUsageBilling: true,
    values: {
      free: 'Upgrade to continue',
      premium: 'Credits or usage billing',
      business: 'Credits or usage billing',
      max: 'Credits or usage billing',
    },
  },
  { label: 'Active routines', values: PLAN_ACTIVE_ROUTINES },
  {
    label: 'Onboarding',
    values: {
      free: 'Self-serve',
      premium: 'Self-serve',
      business: 'White-glove',
      max: 'White-glove',
    },
  },
  {
    label: 'Storage',
    values: {
      free: '5 GB',
      premium: '100 GB',
      business: '500 GB',
      max: '1 TB',
    },
  },
];

/** AI usage rows appear only while usage billing is enabled. */
export function planFeatures(aiUsageBilling: boolean): PlanFeature[] {
  return [
    { label: 'AI usage', values: PLAN_USAGE_LABELS, aiUsageBilling: true },
    ...PLAN_FEATURE_ROWS,
  ].filter((row) => !row.aiUsageBilling || aiUsageBilling);
}
