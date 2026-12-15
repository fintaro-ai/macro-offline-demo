import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import QuestionIcon from '@icon/system/regular/question.svg';
import XIcon from '@icon/system/regular/x.svg';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { cn } from '@ui/utils/classname';
import { type Accessor, createSignal, For, onMount, Show } from 'solid-js';
import {
  approvalTypeText,
  euro,
  statusText,
  when,
} from '../../components/it/format';
import {
  type KeyConfirmation,
  KeyDialog,
} from '../../components/it/key-dialog';
import { PageHeader } from '../../components/page-header';
import {
  decideApprovalMutationOptions,
  itApprovalsQueryOptions,
} from '../../queries/it/it';
import type {
  ItApproval,
  ItApprovalAction,
  ItApprovalsPage,
} from '../../queries/it/types';
import { ItPage, ItSendToSetup } from './it-page';
import { useItHandoff, useOpenItPage } from './open-page';

/** What the agents may not decide alone (`/it/freigaben`). */
export function ItApprovalsView() {
  const query = useQuery(() => itApprovalsQueryOptions());
  const open = useOpenItPage();
  return (
    <ItPage query={query}>
      {(data) => (
        <Show
          when={data().firma}
          fallback={<ItSendToSetup onOpen={() => open('setup')} />}
        >
          <Approvals data={data} />
        </Show>
      )}
    </ItPage>
  );
}

function Approvals(props: { data: Accessor<ItApprovalsPage> }) {
  const open = useOpenItPage();
  const handoff = useItHandoff();
  const from = (id: string | null) =>
    props.data().agenten.find((a) => a.id === id)?.name ??
    t('workspaceIt.human');
  const pending = () =>
    props.data().freigaben.filter((f) => f.status === 'pending');
  const decided = () =>
    props.data().freigaben.filter((f) => f.status !== 'pending');
  onMount(() => {
    if (!handoff.freigabe) return;
    document
      .getElementById(handoff.freigabe)
      ?.scrollIntoView({ block: 'start' });
  });
  return (
    <>
      <PageHeader
        eyebrow={t('workspaceIt.approvalsEyebrow')}
        titel={t('workspaceIt.approvalsTitle')}
        text={t('workspaceIt.approvalsIntro')}
      >
        <button
          type="button"
          class="ws-btn"
          onClick={() => open('brain-approvals')}
        >
          {t('workspaceIt.knowledgeApprovals')}
        </button>
      </PageHeader>
      <div class="space-y-8 px-4 pb-10 md:px-8">
        <section>
          <h2 class="ws-eyebrow mb-3">
            {t('workspaceIt.openCount', { count: pending().length })}
          </h2>
          <div class="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
            <Show when={pending().length === 0}>
              <p class="text-sm text-ws-muted">
                {t('workspaceIt.allDecidedLong')}
              </p>
            </Show>
            <For each={pending()}>
              {(f) => (
                <ApprovalCard approval={f} from={from(f.requestedByAgentId)} />
              )}
            </For>
          </div>
        </section>
        <Show when={decided().length > 0}>
          <section>
            <h2 class="ws-eyebrow mb-3">{t('workspaceIt.history')}</h2>
            <div class="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
              <For each={decided()}>
                {(f) => (
                  <ApprovalCard
                    approval={f}
                    from={from(f.requestedByAgentId)}
                  />
                )}
              </For>
            </div>
          </section>
        </Show>
      </div>
    </>
  );
}

/** One approval: what it asks for, and approve, reject or ask back. */
function ApprovalCard(props: { approval: ItApproval; from: string }) {
  const decide = useMutation(() => decideApprovalMutationOptions());
  const [note, setNote] = createSignal('');
  const [running, setRunning] = createSignal<ItApprovalAction | null>(null);
  const [keyFor, setKeyFor] = createSignal<ItApprovalAction | null>(null);
  const f = () => props.approval;
  const isOpen = () => f().status === 'pending';
  const p = () => f().payload;
  const title = () => String(p().title || approvalTypeText(f().type));

  const send = (aktion: ItApprovalAction, bestaetigt?: KeyConfirmation) => {
    setRunning(aktion);
    decide.mutate(
      { id: f().id, aktion, notiz: note(), bestaetigt },
      { onSettled: () => setRunning(null) }
    );
  };
  // Approving always asks for the hardware key, as in the original.
  const click = (aktion: ItApprovalAction) => {
    if (aktion === 'approve') setKeyFor(aktion);
    else send(aktion);
  };

  return (
    <article
      id={f().id}
      class={cn('ws-card min-w-0 scroll-mt-6 p-5', !isOpen() && 'opacity-80')}
    >
      <div class="flex flex-wrap items-center gap-2">
        <span class="ws-pill">{approvalTypeText(f().type)}</span>
        <Show when={!isOpen()}>
          <span
            class={cn(
              'ws-pill',
              f().status === 'approved' && 'ws-pill-ok',
              f().status === 'rejected' && 'ws-pill-warn',
              f().status !== 'approved' &&
                f().status !== 'rejected' &&
                'ws-pill-info'
            )}
          >
            {statusText(f().status)}
          </span>
        </Show>
        <span class="ml-auto text-xs text-ws-muted">
          {props.from} · {when(f().createdAt)}
        </span>
      </div>
      <h3 class="mt-2 font-semibold">{title()}</h3>
      <Show when={p().summary}>
        <p class="mt-1 text-sm text-ws-muted">{String(p().summary)}</p>
      </Show>
      <div class="mt-3 flex flex-wrap gap-2 text-xs">
        <Show when={p().betragEuro}>
          <span class="ws-pill ws-pill-muted">
            {t('workspaceIt.amount', { amount: euro(Number(p().betragEuro)) })}
          </span>
        </Show>
        <Show when={p().budgetEuro}>
          <span class="ws-pill ws-pill-muted">
            {t('workspaceIt.budgetPerMonth', {
              amount: euro(Number(p().budgetEuro)),
            })}
          </span>
        </Show>
        <Show when={p().quelle}>
          <span class="ws-pill ws-pill-info">
            {t('workspaceIt.source', { source: String(p().quelle) })}
          </span>
        </Show>
        <Show when={Array.isArray(p().konnektoren)}>
          <span class="ws-pill ws-pill-muted">
            {t('workspaceIt.connectorCount', {
              count: (p().konnektoren as unknown[]).length,
            })}
          </span>
        </Show>
      </div>
      <Show
        when={isOpen()}
        fallback={
          <Show when={f().decisionNote}>
            <p class="mt-3 border-t border-ws-line pt-3 text-xs text-ws-muted">
              {t('workspaceIt.decisionNote', { note: f().decisionNote ?? '' })}
            </p>
          </Show>
        }
      >
        <div class="mt-4 flex flex-col gap-2 border-t border-ws-line pt-4 sm:flex-row sm:flex-wrap sm:items-center">
          {/* The note keeps room for its placeholder; the buttons move below it when the card is narrow. */}
          <input
            class="ws-input sm:min-w-56 sm:flex-[1_1_14rem]"
            placeholder={t('workspaceIt.notePlaceholder')}
            value={note()}
            onInput={(e) => setNote(e.currentTarget.value)}
            aria-label={t('workspaceIt.noteLabel')}
          />
          <div class="flex flex-wrap gap-2 sm:ml-auto">
            <button
              type="button"
              class="ws-btn ws-btn-danger"
              onClick={() => click('reject')}
              disabled={running() !== null}
            >
              <Show
                when={running() === 'reject'}
                fallback={<XIcon class="size-[15px]" />}
              >
                <CircleNotchIcon class="size-[15px] animate-spin" />
              </Show>{' '}
              {t('workspaceIt.reject')}
            </button>
            <button
              type="button"
              class="ws-btn"
              onClick={() => click('request-revision')}
              disabled={running() !== null}
            >
              <QuestionIcon class="size-[15px]" /> {t('workspaceIt.askBack')}
            </button>
            <button
              type="button"
              class="ws-btn ws-btn-primary"
              onClick={() => click('approve')}
              disabled={running() !== null}
            >
              <Show
                when={running() === 'approve'}
                fallback={<CheckIcon class="size-[15px]" />}
              >
                <CircleNotchIcon class="size-[15px] animate-spin" />
              </Show>{' '}
              {t('workspaceIt.approve')}
            </button>
          </div>
        </div>
      </Show>
      <Show when={keyFor()}>
        {(aktion) => (
          <KeyDialog
            titel={title()}
            onClose={() => setKeyFor(null)}
            onDone={(how) => {
              const chosen = aktion();
              setKeyFor(null);
              send(chosen, how);
            }}
          />
        )}
      </Show>
    </article>
  );
}
