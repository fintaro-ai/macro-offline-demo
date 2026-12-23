import { BillingCycleDialog } from '@app/features/paywall/components/billing-cycle-dialog';
import {
  defaultInterval,
  type PaidPlanTier,
  PLAN_BY_TIER,
  type PlanTier,
  soldAt,
} from '@app/features/paywall/plans';
import { formatLocale, t } from '@app/lib/i18n';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import EnvelopeIcon from '@icon/system/regular/envelope.svg';
import type { BillingInterval } from '@service-auth/generated/schemas/billingInterval';
import { Button, Layer } from '@ui';
import { createSignal, For, type JSX, Match, Show, Switch } from 'solid-js';
import {
  type BillingState,
  cardInterval,
  describeSeatPlans,
} from '../core/billing-state';
import { SettingsCard, SettingsPage } from '../primitives';
import { BillingPlanCard, PlanFeatures } from './billing-plan-card';

/**
 * A message whose `<a>…</a>` part is the link, so translators can place it
 * where their language needs it.
 */
function LinkedMessage(props: {
  message: string;
  link: (text: string) => JSX.Element;
}) {
  const parts = () => props.message.split(/<a>(.*?)<\/a>/);
  return (
    <>
      {parts()[0]}
      {props.link(parts()[1])}
      {parts()[2]}
    </>
  );
}

export function BillingSettingsView(props: {
  state: BillingState;
  controls?: JSX.Element;
  renewalDate?: string;
  scheduledChange?: { plan: PlanTier; effectiveAt: string };
  subscriptionStatusFailed?: boolean;
  onRefreshStatus?: () => void;
  trialEligibilityFailed?: boolean;
  onRefreshTrialEligibility?: () => void;
  onKeepPlan?: (plan: PaidPlanTier) => void;
  teamSeatDescription?: string;
  onManage: () => void;
  onSelectPlan: (plan: PaidPlanTier, interval: BillingInterval) => void;
  onTeamSettings?: JSX.EventHandler<HTMLAnchorElement, MouseEvent>;
  /** The subscription breakdown, or the computers list when billing is unavailable. */
  computers?: JSX.Element;
}) {
  // Free-tier checkouts for plans with annual and monthly options confirm
  // the billing cycle in a compact dialog before launching Stripe Checkout.
  const [cyclePlan, setCyclePlan] = createSignal<PaidPlanTier | null>(null);
  const handleSelectPlan = (plan: PaidPlanTier, interval: BillingInterval) => {
    if (!props.state.hasPaid && PLAN_BY_TIER[plan].annualPrice !== undefined) {
      setCyclePlan(plan);
      return;
    }
    props.onSelectPlan(plan, interval);
  };
  // A paid plan change keeps the subscription's interval, so until it is
  // known no card is priced or offered.
  const offeredPlans = () =>
    (['premium', 'business', 'max'] as const).filter((plan) => {
      if (!props.state.hasPaid) return true;
      const interval = props.state.interval;
      if (interval === undefined || plan === props.state.tier) return false;
      return soldAt(plan, interval);
    });
  const formatDate = (value: string | undefined) => {
    if (!value) return;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return;
    return date.toLocaleDateString(formatLocale(), {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };
  const scheduledChange = () => {
    const change = props.scheduledChange;
    const date = formatDate(change?.effectiveAt);
    return change && date ? { ...change, date } : undefined;
  };
  const teamSettingsLink = (text: string) => (
    <a
      class="text-link hover:text-link-hover"
      href="/app/settings/team-members"
      onClick={props.onTeamSettings}
    >
      {text}
    </a>
  );
  const seatDescription = () => {
    if (props.teamSeatDescription) return props.teamSeatDescription;
    const plans = props.state.teamPlans ?? [];
    return `${t('settingsBilling.users', { count: plans.length })} • ${describeSeatPlans(plans)}`;
  };
  return (
    <SettingsPage
      title={t('settingsNav.tabBilling')}
      description={
        <LinkedMessage
          message={t('settingsBilling.questions')}
          link={(text) => (
            <a
              class="text-link hover:text-link-hover visited:text-link-visited inline-flex items-center"
              href="mailto:support@macro.com"
            >
              {text}
              <EnvelopeIcon class="size-4 inline mx-1" />
            </a>
          )}
        />
      }
    >
      {props.controls}
      <section
        data-settings-target="subscription"
        tabIndex={-1}
        class="flex scroll-mt-4 flex-col gap-4 outline-none"
      >
        <h2 class="text-base font-medium text-ink">
          {t('settingsBilling.subscription')}
        </h2>
        <SettingsCard>
          <section class="flex flex-col gap-4 p-5">
            <header class="flex items-center gap-2">
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-2">
                  <h3 class="text-lg font-medium text-ink">
                    {t('settingsAccount.planName', {
                      name: PLAN_BY_TIER[props.state.tier].name,
                    })}
                  </h3>

                  <Layer depth={3}>
                    <span class="text-xs text-ink-muted px-1.5 py-0.25 border border-edge-muted rounded-md bg-active">
                      {t('settingsBilling.currentPlan')}
                    </span>
                  </Layer>
                </div>
                <Switch>
                  <Match
                    when={
                      props.state.teamRole === 'member' &&
                      props.state.billedThroughTeam
                    }
                  >
                    <p class="text-ink-extra-muted text-xs">
                      <LinkedMessage
                        message={t('settingsBilling.billedThroughTeam')}
                        link={teamSettingsLink}
                      />
                    </p>
                  </Match>
                  <Match
                    when={
                      props.state.hasPaid &&
                      props.state.teamRole === 'owner' &&
                      (props.teamSeatDescription || props.state.teamPlans)
                    }
                  >
                    <p class="text-ink-extra-muted text-xs">
                      {seatDescription()} •{' '}
                      <LinkedMessage
                        message={t('settingsBilling.setSeatPlans')}
                        link={teamSettingsLink}
                      />
                    </p>
                  </Match>
                </Switch>
                <Show
                  when={props.state.hasPaid && formatDate(props.renewalDate)}
                >
                  {(date) => (
                    <p class="text-xs text-ink-extra-muted">
                      {t(
                        scheduledChange()?.plan === 'free'
                          ? 'settingsBilling.subscriptionEnds'
                          : 'settingsBilling.periodEnds',
                        { date: date() }
                      )}
                    </p>
                  )}
                </Show>
              </div>

              <Show
                when={
                  props.state.canManageBilling &&
                  (props.state.hasPaid || props.state.existingSubscription)
                }
              >
                <Button
                  class="ml-auto bg-active"
                  size="sm"
                  variant="secondary"
                  onClick={props.onManage}
                >
                  {t('settingsBilling.manage')}
                </Button>
              </Show>
            </header>
            <Show
              when={
                props.state.canManageBilling &&
                props.state.existingSubscription &&
                !props.state.hasPaid
              }
            >
              <p role="status" class="text-sm text-ink-muted">
                {t('settingsBilling.existingSubscription')}
              </p>
            </Show>
            <ul class="border-t border-t-edge-muted pt-4 flex flex-wrap gap-4 text-sm text-ink-muted">
              <PlanFeatures
                tier={props.state.tier}
                aiUsageEnabled={props.state.aiUsageEnabled}
              />
            </ul>
          </section>
        </SettingsCard>
        <Show when={props.subscriptionStatusFailed}>
          <div
            class="flex flex-wrap items-center gap-3 px-4 text-xs text-ink-muted"
            role="status"
          >
            <p>{t('settingsBilling.renewalFailed')}</p>
            <Button variant="ghost" size="sm" onClick={props.onRefreshStatus}>
              {t('settingsBilling.tryAgain')}
            </Button>
          </div>
        </Show>
        <Show when={scheduledChange()}>
          {(change) => (
            <SettingsCard>
              <div class="flex flex-wrap items-center gap-3 p-4" role="status">
                <CalendarIcon class="size-4 shrink-0 text-ink-muted" />
                <p class="min-w-0 flex-1 text-sm text-ink">
                  {change().plan === 'free'
                    ? t('settingsBilling.cancellationScheduled', {
                        date: change().date,
                      })
                    : t('settingsBilling.downgradeScheduled', {
                        plan: PLAN_BY_TIER[change().plan].name,
                        date: change().date,
                      })}
                </p>
                <Show
                  when={
                    props.state.canChangePlan && props.state.tier !== 'free'
                  }
                >
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={props.state.pending}
                    onClick={() => {
                      const tier = props.state.tier;
                      if (tier !== 'free') props.onKeepPlan?.(tier);
                    }}
                  >
                    {t('settingsBilling.keepPlan', {
                      plan: PLAN_BY_TIER[props.state.tier].name,
                    })}
                  </Button>
                </Show>
              </div>
            </SettingsCard>
          )}
        </Show>
      </section>

      {props.computers}

      <Show
        when={
          props.state.canChangePlan &&
          props.state.tier !== 'max' &&
          offeredPlans().length > 0 &&
          (props.state.hasPaid || !props.state.existingSubscription)
        }
      >
        <section
          data-settings-target="upgrade"
          tabIndex={-1}
          class="@container/plan-options flex scroll-mt-4 flex-col gap-4 outline-none"
        >
          <h2 class="text-base font-medium text-ink">
            {props.state.hasPaid && props.state.aiUsageEnabled
              ? t('settingsBilling.needMoreAi')
              : t('settingsBilling.upgrade')}
          </h2>
          <Show when={props.trialEligibilityFailed}>
            <div
              role="alert"
              class="flex flex-wrap items-center gap-3 text-sm text-ink-muted"
            >
              <p>{t('settingsBilling.offerFailed')}</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={props.onRefreshTrialEligibility}
              >
                {t('settingsBilling.tryAgain')}
              </Button>
            </div>
          </Show>
          <div
            class="grid grid-cols-1 gap-6"
            classList={{
              '@2xl/plan-options:grid-cols-2': offeredPlans().length === 2,
              '@4xl/plan-options:grid-cols-3': offeredPlans().length === 3,
            }}
          >
            <For each={offeredPlans()}>
              {(plan) => (
                <BillingPlanCard
                  plan={plan}
                  interval={cardInterval(
                    plan,
                    props.state,
                    defaultInterval(plan)
                  )}
                  state={props.state}
                  onSelectPlan={handleSelectPlan}
                />
              )}
            </For>
          </div>
        </section>
      </Show>
      <BillingCycleDialog
        plan={cyclePlan()}
        perSeat={!!props.state.teamRole}
        pending={props.state.pending}
        onClose={() => setCyclePlan(null)}
        onConfirm={(plan, chosen) => {
          setCyclePlan(null);
          props.onSelectPlan(plan, chosen);
        }}
      />
    </SettingsPage>
  );
}
