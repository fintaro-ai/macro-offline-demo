import {
  formatDollars,
  isUpgrade,
  type PaidPlanTier,
  PLAN_BY_TIER,
  type PlanService,
  type PlanTier,
  planBenefits,
  planPriceAt,
  planUsageLabel,
} from '@app/features/paywall/plans';
import { type TranslationKey, t } from '@app/lib/i18n';
import CheckIcon from '@phosphor-fill/check-fat-fill.svg';
import type { BillingInterval } from '@service-auth/generated/schemas/billingInterval';
import { Button } from '@ui';
import { For, Show } from 'solid-js';
import type { BillingState } from '../core/billing-state';
import { SettingsCard } from '../primitives';

export const PlanFeatures = (props: {
  tier: PlanTier;
  aiUsageEnabled: boolean;
}) => {
  return (
    <For each={planBenefits(props.tier, props.aiUsageEnabled)}>
      {(label) => (
        <li class="flex items-center gap-2">
          <CheckIcon class="size-3 shrink-0 text-success" />
          <span class="text-ink-muted text-xs">{label}</span>
        </li>
      )}
    </For>
  );
};

const PlanPrice = (props: {
  tier: PaidPlanTier;
  interval: BillingInterval;
  hasPaid: boolean;
  perSeat: boolean;
  aiUsageEnabled: boolean;
}) => {
  const showMonthlyNote = () =>
    !props.hasPaid &&
    props.interval === 'year' &&
    PLAN_BY_TIER[props.tier].annualPrice !== undefined;
  const price = () => {
    const params = {
      price: formatDollars(planPriceAt(props.tier, props.interval)),
    };
    if (props.interval === 'year') {
      return props.perSeat
        ? t('settingsBilling.seatPriceAnnual', params)
        : t('settingsBilling.planPriceAnnual', params);
    }
    return props.perSeat
      ? t('settingsBilling.seatPrice', params)
      : t('settingsBilling.planPrice', params);
  };
  return (
    <p class="text-ink-extra-muted text-xs">
      {price()}
      <Show when={showMonthlyNote()}>
        {' '}
        {t('settingsBilling.monthlyPriceNote', {
          price: formatDollars(PLAN_BY_TIER[props.tier].price),
        })}
      </Show>
      <Show when={props.aiUsageEnabled && props.tier !== 'premium'}>
        {' '}
        · {planUsageLabel(props.tier)}
      </Show>
    </p>
  );
};

const SERVICE_KEYS = {
  'self-serve': 'settingsBilling.selfServe',
  'white-glove': 'settingsBilling.whiteGlove',
} as const satisfies Record<PlanService, TranslationKey>;

/** Plan cards shared by Billing settings and the upgrade paywall. */
export function BillingPlanCard(props: {
  plan: PaidPlanTier;
  /** The interval the card prices at and a purchase starts on. */
  interval: BillingInterval;
  state: Pick<
    BillingState,
    | 'hasPaid'
    | 'tier'
    | 'teamRole'
    | 'aiUsageEnabled'
    | 'pending'
    | 'trialEligible'
    | 'trialing'
  >;
  onSelectPlan?: (plan: PaidPlanTier, interval: BillingInterval) => void;
}) {
  const name = () => PLAN_BY_TIER[props.plan].name;
  const upgrade = () => isUpgrade(props.state.tier, props.plan);
  const action = () => {
    const params = { plan: name() };
    if (!props.state.hasPaid) return t('settingsBilling.getPlan', params);
    return upgrade()
      ? t('settingsBilling.upgradeTo', params)
      : t('settingsBilling.switchTo', params);
  };
  return (
    <SettingsCard class="@container/plan-card h-full">
      <section class="flex h-full flex-col gap-4 p-5">
        <header
          class="grid grid-cols-1 items-center gap-4"
          classList={{
            '@sm/plan-card:grid-cols-[minmax(0,1fr)_auto]':
              !!props.onSelectPlan,
          }}
        >
          <div class="flex min-w-0 flex-col gap-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-lg font-medium text-ink">
                {PLAN_BY_TIER[props.plan].name}
              </h3>
              <Show
                when={
                  !props.state.hasPaid &&
                  props.plan === 'premium' &&
                  props.state.trialEligible === true
                }
              >
                <span class="text-sm font-medium text-accent">
                  {t('settingsBilling.freeMonth')}
                </span>
              </Show>
            </div>
            <PlanPrice
              tier={props.plan}
              interval={props.interval}
              hasPaid={props.state.hasPaid}
              perSeat={!!props.state.teamRole}
              aiUsageEnabled={props.state.aiUsageEnabled}
            />
            <Show when={PLAN_BY_TIER[props.plan].service}>
              {(service) => (
                <p class="text-ink-extra-muted text-xs">
                  {t(SERVICE_KEYS[service()])}
                </p>
              )}
            </Show>
          </div>
          <Show when={props.onSelectPlan}>
            <Button
              class="w-full py-1.5 px-3 @sm/plan-card:w-auto @sm/plan-card:justify-self-end"
              variant="primary"
              disabled={
                props.state.pending ||
                (!props.state.hasPaid &&
                  props.plan === 'premium' &&
                  props.state.trialEligible === undefined)
              }
              onClick={() => props.onSelectPlan?.(props.plan, props.interval)}
            >
              {action()}
            </Button>
          </Show>
        </header>
        <ul class="border-t border-t-edge-muted pt-4 flex flex-col gap-3 text-sm text-ink-muted">
          <PlanFeatures
            tier={props.plan}
            aiUsageEnabled={props.state.aiUsageEnabled}
          />
        </ul>
        <Show
          when={
            props.state.hasPaid &&
            props.onSelectPlan &&
            (upgrade() || props.state.teamRole === 'owner')
          }
        >
          <p class="text-xs text-ink-extra-muted">
            <Show when={upgrade()}>
              {props.state.trialing
                ? t('settingsBilling.chargedToday')
                : t('settingsBilling.prorated')}
            </Show>
            <Show when={props.state.teamRole === 'owner'}>
              {' '}
              {t('settingsBilling.onlyYourSeat')}
            </Show>
          </p>
        </Show>
      </section>
    </SettingsCard>
  );
}
