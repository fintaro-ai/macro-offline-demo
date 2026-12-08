import { t } from '@app/lib/i18n';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { cn } from '@ui/utils/classname';
import { type Accessor, For, Show } from 'solid-js';
import { day, euro } from '../../components/it/format';
import { PageHeader } from '../../components/page-header';
import {
  advanceOrderMutationOptions,
  itOrderQueryOptions,
} from '../../queries/it/it';
import {
  type ItCalculation,
  type ItOrder,
  ORDER_STEPS,
} from '../../queries/it/types';
import { ItPage } from './it-page';
import { useOpenItPage } from './open-page';
import { orderStepText, orderStepTitle, productName } from './order-steps';

/** The server order and its progress (`/it/bestellung`). */
export function ItOrderView() {
  const query = useQuery(() => itOrderQueryOptions());
  const open = useOpenItPage();
  return (
    <ItPage query={query}>
      {(data) => (
        <Show
          when={data().bestellung}
          fallback={
            <>
              <PageHeader
                eyebrow={t('workspaceIt.orderEyebrow')}
                titel={t('workspaceIt.noOrderTitle')}
                text={t('workspaceIt.noOrderText')}
              />
              <div class="px-4 md:px-8">
                <button
                  type="button"
                  class="ws-btn ws-btn-primary"
                  onClick={() => open('setup')}
                >
                  {t('workspaceIt.toSetup')}
                </button>
              </div>
            </>
          }
        >
          {(order) => (
            <Order order={order} richtwerte={data().richtwerte === true} />
          )}
        </Show>
      )}
    </ItPage>
  );
}

function storage(gb: number) {
  return gb >= 1000
    ? t('workspaceIt.storageTb', { size: gb / 1000 })
    : t('workspaceIt.storageGb', { size: gb });
}

function Order(props: { order: Accessor<ItOrder>; richtwerte: boolean }) {
  const advance = useMutation(() => advanceOrderMutationOptions());
  const b = () => props.order();
  const index = () => ORDER_STEPS.indexOf(b().status);
  // The last step reached means everything is done (a check, not "running").
  const complete = () => index() === ORDER_STEPS.length - 1;
  const next = () => ORDER_STEPS[index() + 1];
  return (
    <>
      <PageHeader
        eyebrow={t('workspaceIt.orderEyebrowNumber', { number: b().nummer })}
        titel={b().kalkulation.paket}
        text={t('workspaceIt.orderIntro', {
          company: b().firma,
          users: b().kalkulation.nutzer,
          by: b().bestelltVon,
        })}
      />
      <div class="grid gap-4 px-4 pb-10 md:px-8 lg:grid-cols-3">
        <section
          class="ws-card p-5 lg:col-span-2"
          aria-label={t('workspaceIt.progress')}
        >
          <h2 class="mb-4 font-semibold">{t('workspaceIt.progress')}</h2>
          <ol class="grid gap-3 sm:grid-cols-5">
            <For each={ORDER_STEPS}>
              {(step, n) => {
                const done = () =>
                  n() < index() || (complete() && n() === index());
                const now = () => n() === index() && !complete();
                const at = () =>
                  b().verlauf.find((v) => v.schritt === step)?.wann;
                return (
                  <li
                    class={cn(
                      'rounded-2xl p-3',
                      now() && 'bg-ws-accent-soft',
                      !now() && done() && 'bg-ws-ok-soft',
                      !now() && !done() && 'bg-ws-glass-hi'
                    )}
                  >
                    <div
                      class={cn(
                        'grid h-7 w-7 place-items-center rounded-full text-xs font-semibold',
                        done() || now()
                          ? 'bg-ws-card-solid'
                          : 'bg-ws-glass-strong text-ws-muted'
                      )}
                    >
                      <Show when={done()} fallback={n() + 1}>
                        <CheckIcon class="size-3.5 text-ws-ok" />
                      </Show>
                    </div>
                    <div class="mt-2 text-sm font-semibold">
                      {orderStepTitle(step)}
                    </div>
                    <div class="mt-0.5 text-xs text-ws-muted">
                      {orderStepText(step)}
                    </div>
                    <Show when={at()}>
                      {(when) => (
                        <div class="mt-1 text-[11px] text-ws-muted">
                          {day(when())}
                        </div>
                      )}
                    </Show>
                  </li>
                );
              }}
            </For>
          </ol>
          <Show
            when={next()}
            fallback={
              <p
                class="mt-4 rounded-xl bg-ws-ok-soft px-3 py-2 text-sm text-ws-ok"
                role="status"
              >
                {t('workspaceIt.orderComplete', { name: productName() })}
              </p>
            }
          >
            {(step) => (
              <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ws-line pt-4 text-sm">
                <span class="text-ws-muted">
                  {t('workspaceIt.orderDemoHint', { name: productName() })}
                </span>
                <button
                  type="button"
                  class="ws-btn"
                  disabled={advance.isPending}
                  onClick={() => advance.mutate()}
                >
                  {t('workspaceIt.nextStep', { step: orderStepTitle(step()) })}{' '}
                  <ArrowRightIcon class="size-[15px]" />
                </button>
              </div>
            )}
          </Show>
        </section>
        <section class="ws-card p-5" aria-label={t('workspaceIt.costs')}>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold">{t('workspaceIt.costs')}</h2>
            <Show when={props.richtwerte}>
              <span class="ws-pill ws-pill-warn !text-[11px]">
                {t('workspaceIt.guidePrices')}
              </span>
            </Show>
          </div>
          <CostBlock
            title={t('workspaceIt.once')}
            items={b().kalkulation.einmalig}
            sum={b().kalkulation.summeEinmalig}
            class="mt-4"
          />
          <CostBlock
            title={t('workspaceIt.monthly')}
            items={b().kalkulation.monatlich}
            sum={b().kalkulation.summeMonatlich}
            class="mt-4"
          />
          <p class="mt-3 text-xs text-ws-muted">
            {t('workspaceIt.storageLine', {
              storage: storage(b().kalkulation.datenGb),
            })}
          </p>
        </section>
      </div>
    </>
  );
}

/** One block of cost items with its sum. */
export function CostBlock(props: {
  title: string;
  items: ItCalculation['einmalig'];
  sum: number;
  class?: string;
}) {
  return (
    <div class={cn('text-sm', props.class)}>
      <div class="font-medium">{props.title}</div>
      <ul class="mt-1 space-y-1 text-ws-muted">
        <For each={props.items}>
          {(p) => (
            <li class="flex justify-between gap-3">
              <span>{p.posten}</span>
              <span class="whitespace-nowrap">{euro(p.euro)}</span>
            </li>
          )}
        </For>
      </ul>
      <div class="mt-1.5 flex justify-between border-t border-ws-line pt-1.5 font-semibold">
        <span>{t('workspaceIt.sum')}</span>
        <span>{euro(props.sum)}</span>
      </div>
    </div>
  );
}
