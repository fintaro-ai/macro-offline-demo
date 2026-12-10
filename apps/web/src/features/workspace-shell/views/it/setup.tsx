import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowLeftIcon from '@icon/system/regular/arrow-left.svg';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import KeyIcon from '@icon/system/regular/key.svg';
import PlusIcon from '@icon/system/regular/plus.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import XIcon from '@icon/system/regular/x.svg';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { cn } from '@ui/utils/classname';
import { ResultAsync } from 'neverthrow';
import { type Accessor, createSignal, For, Show } from 'solid-js';
import { AgentIcon, CrownIcon } from '../../components/it/agent-icon';
import { euro } from '../../components/it/format';
import {
  BudgetField,
  Figure,
  ListBox,
  OrgPreview,
  StepTitle,
  SwitchRow,
} from '../../components/it/setup-parts';
import { Marke } from '../../components/kugel';
import {
  itCalculationQueryOptions,
  itSetupQueryOptions,
  runSetupMutationOptions,
  suggestSetupMutationOptions,
} from '../../queries/it/it';
import type { ItSetupPage, ItSetupPlan } from '../../queries/it/types';
import { ItPage } from './it-page';
import { useOpenItPage } from './open-page';
import { CostBlock } from './order';
import { productName } from './order-steps';
import {
  clearSetupDraft,
  createSetupDraft,
  defaultTeams,
  type SetupDraft,
} from './setup-draft';

const STEP_COUNT = 7;

function stepName(index: number) {
  return [
    t('workspaceIt.setupStepCompany'),
    t('workspaceIt.setupStepTeams'),
    t('workspaceIt.setupStepGoals'),
    t('workspaceIt.setupStepTeam'),
    t('workspaceIt.setupStepConnectors'),
    t('workspaceIt.setupStepRules'),
    t('workspaceIt.setupStepSummary'),
  ][index];
}

/** Onboarding 1: the IT sets up the company and its digital team (`/einrichtung`). */
export function ItSetupView() {
  const query = useQuery(() => itSetupQueryOptions());
  return <ItPage query={query}>{(data) => <Wizard page={data} />}</ItPage>;
}

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function startDraft(page: ItSetupPage): SetupDraft {
  return {
    name: page.vorschlag.name,
    beschreibung: page.vorschlag.beschreibung,
    groesse: page.vorschlag.groesse,
    teams: page.vorschlag.teams.map((team) => ({ ...team })),
    ziele: [],
    ceoName: `${productName()} CEO`,
    ceoAuftrag: '',
    ceoBudget: 80,
    agenten: Object.fromEntries(
      page.vorlagen.map((v) => [v.id, { an: false, budget: v.budgetEuro }])
    ),
    konnektoren: ['brain', 'mail', 'kalender'],
    neueAgentenFreigabe: true,
    rabattGrenze: 5,
    freigeber: [page.ich],
    hardwareKey: true,
    datenGb: 500,
  };
}

function Wizard(props: { page: Accessor<ItSetupPage> }) {
  const open = useOpenItPage();
  const page = () => props.page();
  const [d, setD] = createSetupDraft(startDraft(page()));
  const [step, setStep] = createSignal(0);
  const [suggestionInfo, setSuggestionInfo] = createSignal<string | null>(null);
  const [progress, setProgress] = createSignal<string[] | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [ownGoal, setOwnGoal] = createSignal('');
  const suggest = useMutation(() => suggestSetupMutationOptions());
  const setup = useMutation(() => runSetupMutationOptions());

  const agentOf = (id: string) =>
    d.agenten[id] ?? {
      an: false,
      budget: page().vorlagen.find((v) => v.id === id)?.budgetEuro ?? 0,
    };
  const activeAgents = () => page().vorlagen.filter((v) => agentOf(v.id).an);
  const agentBudget = () =>
    d.ceoBudget +
    activeAgents().reduce((sum, v) => sum + agentOf(v.id).budget, 0);
  const quotas = () =>
    d.teams.reduce((sum, team) => sum + team.personen * team.kontingentEuro, 0);
  const people = () => d.teams.reduce((sum, team) => sum + team.personen, 0);

  const canContinue = () => {
    const s = step();
    if (s === 0)
      return d.name.trim().length > 1 && d.beschreibung.trim().length > 10;
    if (s === 2) return d.ziele.length > 0;
    if (s === 3)
      return activeAgents().length > 0 && d.ceoAuftrag.trim().length > 5;
    if (s === 5) return d.freigeber.length > 0;
    return true;
  };

  const askSuggestion = () => {
    suggest.mutate(
      { name: d.name, beschreibung: d.beschreibung, groesse: d.groesse },
      {
        onSuccess: (j) => {
          const agenten = Object.fromEntries(
            page().vorlagen.map((v) => [
              v.id,
              { ...agentOf(v.id), an: j.agenten.includes(v.id) },
            ])
          );
          const konnektoren = [
            ...new Set([
              ...d.konnektoren,
              ...page()
                .vorlagen.filter((v) => j.agenten.includes(v.id))
                .flatMap((v) => v.konnektoren),
            ]),
          ];
          setD({
            ziele: j.ziele,
            ceoAuftrag: j.ceoAuftrag,
            agenten,
            konnektoren,
          });
          setSuggestionInfo(j.begruendung);
        },
      }
    );
  };

  const runSetup = async () => {
    setError(null);
    const plan: ItSetupPlan = {
      firma: {
        name: d.name,
        beschreibung: d.beschreibung,
        groesse: d.groesse,
        budgetMonatEuro: Math.ceil(agentBudget() * 1.2),
      },
      teams: d.teams.map((team) => ({ ...team })),
      ziele: [...d.ziele],
      ceo: { name: d.ceoName, auftrag: d.ceoAuftrag, budgetEuro: d.ceoBudget },
      agenten: activeAgents().map((v) => ({
        vorlage: v.id,
        name: v.name,
        rolle: v.rolle,
        titel: v.titel,
        icon: v.icon,
        aufgaben: v.aufgaben,
        budgetEuro: agentOf(v.id).budget,
        team: v.team,
      })),
      konnektoren: [...d.konnektoren],
      freigabe: {
        neueAgentenBrauchenFreigabe: d.neueAgentenFreigabe,
        rabattGrenzeProzent: d.rabattGrenze,
        freigeber: [...d.freigeber],
        hardwareKey: d.hardwareKey,
      },
    };
    const steps = [
      t('workspaceIt.setupProgressCompany', { name: d.name }),
      t('workspaceIt.setupProgressCeo'),
      ...activeAgents().map((v) =>
        t('workspaceIt.setupProgressAgent', { name: v.name })
      ),
      t('workspaceIt.setupProgressGoals', { count: d.ziele.length }),
      t('workspaceIt.setupProgressStrategy'),
    ];
    setProgress([]);
    const request = ResultAsync.fromPromise(
      setup.mutateAsync({
        plan,
        order: {
          firma: d.name,
          groesse: d.groesse,
          datenGb: d.datenGb,
          agentenBudget: agentBudget(),
        },
      }),
      () => 'failed' as const
    );
    for (const s of steps) {
      await pause(420);
      setProgress((list) => [...(list ?? []), s]);
    }
    const result = await request;
    if (result.isErr()) {
      setError(t('workspaceIt.setupFailed'));
      setProgress(null);
      return;
    }
    clearSetupDraft();
    await pause(700);
    open('overview', { neu: true });
  };

  const toggleConnector = (id: string, on: boolean) =>
    setD(
      'konnektoren',
      on ? d.konnektoren.filter((x) => x !== id) : [...d.konnektoren, id]
    );

  return (
    <div class="min-h-full">
      <header class="flex items-center justify-between border-b border-ws-line bg-ws-card px-4 py-3 md:px-8">
        <div class="flex items-center gap-3">
          {/* On phones the frame's header already carries the wordmark */}
          <span class="hidden md:inline-flex">
            <Marke size={26} />
          </span>
          <span class="text-sm font-medium text-ws-ink md:font-normal md:text-ws-muted">
            {t('workspaceIt.setupForIt')}
          </span>
        </div>
        <div class="flex items-center gap-3">
          <span
            class={cn(
              'ws-pill',
              page().modus === 'paperclip' ? 'ws-pill-ok' : 'ws-pill-muted'
            )}
          >
            {page().modus === 'paperclip'
              ? t('workspaceIt.teamConnected')
              : t('workspaceIt.sampleMode')}
          </span>
          <button
            type="button"
            onClick={() => open(page().vorhanden ? 'overview' : 'dashboard')}
            class="ws-btn ws-btn-ghost !px-2"
            aria-label={t('workspaceIt.close')}
          >
            <XIcon class="size-[18px]" />
          </button>
        </div>
      </header>

      <div class="mx-auto grid max-w-[1400px] grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 md:px-8 lg:grid-cols-[170px_minmax(0,1fr)] xl:grid-cols-[170px_minmax(0,1fr)_260px]">
        <ol class="flex gap-2 overflow-x-auto lg:flex-col lg:gap-1">
          <For each={Array.from({ length: STEP_COUNT }, (_, i) => i)}>
            {(i) => (
              <li>
                <button
                  type="button"
                  onClick={() => i < step() && setStep(i)}
                  class={cn(
                    'flex w-full items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3 py-2 text-left text-sm transition',
                    i === step() &&
                      'bg-ws-card font-semibold shadow-[var(--ws-shadow)]',
                    i < step() && 'text-ws-ink hover:bg-ws-card',
                    i > step() && 'text-ws-muted'
                  )}
                >
                  <span
                    class={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                      i < step() && 'bg-ws-ok text-[#fff]',
                      i === step() && 'bg-ws-accent text-[#1f2530]',
                      i > step() && 'bg-ws-line text-ws-muted'
                    )}
                  >
                    <Show when={i < step()} fallback={i + 1}>
                      <CheckIcon class="size-[13px]" />
                    </Show>
                  </span>
                  {stepName(i)}
                </button>
              </li>
            )}
          </For>
        </ol>

        <section class="ws-card ws-fade-up p-5 md:p-8">
          <Show when={page().vorhanden && step() === 0}>
            <div class="mb-5 rounded-[10px] bg-ws-accent-soft p-3 text-sm text-ws-accent-readable">
              {t('workspaceIt.setupExisting', {
                name: page().vorhanden ?? '',
              })}
            </div>
          </Show>

          <Show when={step() === 0}>
            <StepTitle
              eyebrow={t('workspaceIt.stepN', { n: 1 })}
              titel={t('workspaceIt.setupCompanyTitle', {
                name: productName(),
              })}
              text={t('workspaceIt.setupCompanyText', { name: productName() })}
            />
            <label class="mt-6 block text-sm font-medium" for="it-setup-name">
              {t('workspaceIt.companyName')}
            </label>
            <input
              id="it-setup-name"
              class="ws-input mt-1.5"
              value={d.name}
              onInput={(e) => setD('name', e.currentTarget.value)}
            />
            <label
              class="mt-5 block text-sm font-medium"
              for="it-setup-description"
            >
              {t('workspaceIt.whatDoYouDo')}
            </label>
            <textarea
              id="it-setup-description"
              class="ws-input mt-1.5 min-h-28"
              value={d.beschreibung}
              onInput={(e) => setD('beschreibung', e.currentTarget.value)}
            />
            <div class="mt-6 text-sm font-medium">
              {t('workspaceIt.howManyPeople', { name: productName() })}
            </div>
            <div class="mt-2 grid grid-cols-2 gap-3">
              <For each={[50, 100] as const}>
                {(n) => (
                  <button
                    type="button"
                    onClick={() => setD({ groesse: n, teams: defaultTeams(n) })}
                    class={cn(
                      'rounded-[12px] border-2 p-4 text-left transition',
                      d.groesse === n
                        ? 'border-ws-accent bg-ws-accent-soft'
                        : 'border-ws-line hover:border-ws-accent/60'
                    )}
                  >
                    <div class="text-2xl font-semibold">{n}</div>
                    <div class="text-sm text-ws-muted">
                      {t('workspaceIt.usersTeams', { teams: n / 10 })}
                    </div>
                  </button>
                )}
              </For>
            </div>
          </Show>

          <Show when={step() === 1}>
            <StepTitle
              eyebrow={t('workspaceIt.stepN', { n: 2 })}
              titel={t('workspaceIt.setupTeamsTitle')}
              text={t('workspaceIt.setupTeamsText')}
            />
            <div class="mt-6 space-y-2">
              <div class="grid grid-cols-[1fr_90px_120px_32px] gap-2 px-1 text-xs text-ws-muted">
                <span>{t('workspaceIt.team')}</span>
                <span>{t('workspaceIt.persons')}</span>
                <span>{t('workspaceIt.perPersonMonth')}</span>
                <span />
              </div>
              <For each={d.teams}>
                {(team, i) => (
                  <div class="grid grid-cols-[1fr_90px_120px_32px] items-center gap-2">
                    <input
                      class="ws-input"
                      value={team.name}
                      onInput={(e) =>
                        setD('teams', i(), 'name', e.currentTarget.value)
                      }
                      aria-label={t('workspaceIt.team')}
                    />
                    <input
                      class="ws-input"
                      type="number"
                      min={1}
                      value={team.personen}
                      onInput={(e) =>
                        setD(
                          'teams',
                          i(),
                          'personen',
                          Number(e.currentTarget.value)
                        )
                      }
                      aria-label={t('workspaceIt.persons')}
                    />
                    <input
                      class="ws-input"
                      type="number"
                      min={0}
                      value={team.kontingentEuro}
                      onInput={(e) =>
                        setD(
                          'teams',
                          i(),
                          'kontingentEuro',
                          Number(e.currentTarget.value)
                        )
                      }
                      aria-label={t('workspaceIt.perPersonMonth')}
                    />
                    <button
                      type="button"
                      class="ws-btn ws-btn-ghost ws-btn-danger !px-1.5"
                      aria-label={t('workspaceIt.removeTeam', {
                        name: team.name,
                      })}
                      onClick={() =>
                        setD(
                          'teams',
                          d.teams.filter((_, j) => j !== i())
                        )
                      }
                    >
                      <TrashIcon class="size-[15px]" />
                    </button>
                  </div>
                )}
              </For>
              <button
                type="button"
                class="ws-btn mt-2"
                onClick={() =>
                  setD('teams', [
                    ...d.teams,
                    {
                      name: t('workspaceIt.newTeam'),
                      personen: 10,
                      kontingentEuro: 10,
                    },
                  ])
                }
              >
                <PlusIcon class="size-[15px]" /> {t('workspaceIt.addTeam')}
              </button>
            </div>
            <p class="mt-5 text-sm text-ws-muted">
              {t('workspaceIt.teamsSummary', { count: people() })}{' '}
              <b class="text-ws-ink">{euro(quotas())}</b>{' '}
              {t('workspaceIt.perMonth')}
            </p>
          </Show>

          <Show when={step() === 2}>
            <StepTitle
              eyebrow={t('workspaceIt.stepN', { n: 3 })}
              titel={t('workspaceIt.setupGoalsTitle', { name: productName() })}
              text={t('workspaceIt.setupGoalsText')}
            />
            <button
              type="button"
              onClick={askSuggestion}
              disabled={suggest.isPending}
              class="ws-btn ws-btn-primary mt-6"
            >
              <Show
                when={suggest.isPending}
                fallback={<SparkleIcon class="size-4" />}
              >
                <CircleNotchIcon class="size-4 animate-spin" />
              </Show>{' '}
              {t('workspaceIt.suggestGoals')}
            </button>
            <Show when={suggestionInfo()}>
              <p class="mt-3 rounded-[10px] bg-ws-info-soft p-3 text-sm text-ws-info">
                {suggestionInfo()}
              </p>
            </Show>
            <div class="mt-6 text-sm font-medium">
              {t('workspaceIt.chosenGoals')}
            </div>
            <div class="mt-2 space-y-2">
              <Show when={d.ziele.length === 0}>
                <p class="text-sm text-ws-muted">{t('workspaceIt.noGoals')}</p>
              </Show>
              <For each={d.ziele}>
                {(goal) => (
                  <div class="flex items-center justify-between rounded-[10px] border border-ws-line px-3 py-2 text-sm">
                    {goal}
                    <button
                      type="button"
                      aria-label={t('workspaceIt.removeGoal')}
                      class="text-ws-muted hover:text-ws-warn"
                      onClick={() =>
                        setD(
                          'ziele',
                          d.ziele.filter((x) => x !== goal)
                        )
                      }
                    >
                      <XIcon class="size-[15px]" />
                    </button>
                  </div>
                )}
              </For>
            </div>
            <div class="mt-5 flex flex-wrap gap-2">
              <For
                each={page().zielVorschlaege.filter(
                  (z) => !d.ziele.includes(z)
                )}
              >
                {(goal) => (
                  <button
                    type="button"
                    class="ws-pill ws-pill-muted hover:bg-ws-accent-soft hover:text-ws-accent-readable"
                    onClick={() => setD('ziele', [...d.ziele, goal])}
                  >
                    <PlusIcon class="size-3" /> {goal}
                  </button>
                )}
              </For>
            </div>
            <form
              class="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const goal = ownGoal().trim();
                if (goal) setD('ziele', [...d.ziele, goal]);
                setOwnGoal('');
              }}
            >
              <input
                class="ws-input"
                placeholder={t('workspaceIt.ownGoal')}
                value={ownGoal()}
                onInput={(e) => setOwnGoal(e.currentTarget.value)}
                aria-label={t('workspaceIt.ownGoal')}
              />
              <button type="submit" class="ws-btn">
                {t('workspaceIt.add')}
              </button>
            </form>
          </Show>

          <Show when={step() === 3}>
            <StepTitle
              eyebrow={t('workspaceIt.stepN', { n: 4 })}
              titel={t('workspaceIt.setupTeamTitle')}
              text={t('workspaceIt.setupTeamText')}
            />
            <div class="mt-6 rounded-[12px] border-2 border-ws-accent bg-ws-accent-soft/50 p-4">
              <div class="flex items-center gap-2 font-semibold">
                <CrownIcon class="size-[18px]" /> {t('workspaceIt.ceoAgent')}
              </div>
              <div class="mt-3 grid gap-3 sm:grid-cols-[1fr_140px]">
                <input
                  class="ws-input"
                  value={d.ceoName}
                  onInput={(e) => setD('ceoName', e.currentTarget.value)}
                  aria-label={t('workspaceIt.ceoNameLabel')}
                />
                <BudgetField
                  value={d.ceoBudget}
                  onChange={(v) => setD('ceoBudget', v)}
                />
              </div>
              <textarea
                class="ws-input mt-3 min-h-20"
                placeholder={t('workspaceIt.ceoBriefPlaceholder')}
                value={d.ceoAuftrag}
                onInput={(e) => setD('ceoAuftrag', e.currentTarget.value)}
                aria-label={t('workspaceIt.ceoBriefPlaceholder')}
              />
            </div>
            <div class="mt-5 grid gap-3 sm:grid-cols-2">
              <For each={page().vorlagen}>
                {(v) => {
                  const a = () => agentOf(v.id);
                  return (
                    <div
                      class={cn(
                        'rounded-[12px] border-2 p-4 transition',
                        a().an ? 'border-ws-accent' : 'border-ws-line'
                      )}
                    >
                      <button
                        type="button"
                        class="flex w-full items-start gap-3 text-left"
                        onClick={() =>
                          setD('agenten', v.id, { ...a(), an: !a().an })
                        }
                      >
                        <span
                          class={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
                            a().an
                              ? 'bg-ws-accent text-[#1f2530]'
                              : 'bg-ws-bg text-ws-muted'
                          )}
                        >
                          <AgentIcon icon={v.icon} />
                        </span>
                        <span class="flex-1">
                          <span class="block font-medium">{v.name}</span>
                          <span class="block text-xs text-ws-muted">
                            {v.aufgaben}
                          </span>
                        </span>
                        <span
                          class={cn(
                            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
                            a().an
                              ? 'border-ws-accent bg-ws-accent text-[#1f2530]'
                              : 'border-ws-line'
                          )}
                        >
                          <Show when={a().an}>
                            <CheckIcon class="size-[13px]" />
                          </Show>
                        </span>
                      </button>
                      <Show when={a().an}>
                        <div class="mt-3 flex items-center justify-between gap-3 border-t border-ws-line pt-3 text-sm">
                          <span class="text-ws-muted">
                            {t('workspaceIt.budget')}
                          </span>
                          <BudgetField
                            value={a().budget}
                            onChange={(budget) =>
                              setD('agenten', v.id, { ...a(), budget })
                            }
                          />
                        </div>
                      </Show>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>

          <Show when={step() === 4}>
            <StepTitle
              eyebrow={t('workspaceIt.stepN', { n: 5 })}
              titel={t('workspaceIt.setupConnectorsTitle', {
                name: productName(),
              })}
              text={t('workspaceIt.setupConnectorsText', {
                name: productName(),
              })}
            />
            <div class="mt-6 grid gap-3 sm:grid-cols-2">
              <For each={page().konnektoren}>
                {(k) => {
                  const on = () => d.konnektoren.includes(k.id);
                  const neededBy = () =>
                    activeAgents()
                      .filter((v) => v.konnektoren.includes(k.id))
                      .map((v) => v.name);
                  return (
                    <button
                      type="button"
                      disabled={k.fix === true}
                      onClick={() => toggleConnector(k.id, on())}
                      class={cn(
                        'rounded-[12px] border-2 p-4 text-left transition',
                        on()
                          ? 'border-ws-accent bg-ws-accent-soft/40'
                          : 'border-ws-line hover:border-ws-accent/50'
                      )}
                    >
                      <div class="flex items-center justify-between font-medium">
                        {k.name}
                        <Show when={on()}>
                          <CheckIcon class="size-4 text-ws-accent-readable" />
                        </Show>
                      </div>
                      <div class="text-xs text-ws-muted">{k.text}</div>
                      <Show when={neededBy().length > 0}>
                        <div class="mt-2 text-xs text-ws-info">
                          {t('workspaceIt.neededBy', {
                            names: neededBy().join(', '),
                          })}
                        </div>
                      </Show>
                    </button>
                  );
                }}
              </For>
            </div>
          </Show>

          <Show when={step() === 5}>
            <StepTitle
              eyebrow={t('workspaceIt.stepN', { n: 6 })}
              titel={t('workspaceIt.setupRulesTitle')}
              text={t('workspaceIt.setupRulesText')}
            />
            <div class="mt-6 space-y-4">
              <SwitchRow
                on={d.neueAgentenFreigabe}
                onChange={(v) => setD('neueAgentenFreigabe', v)}
                titel={t('workspaceIt.ruleNewAgents')}
                text={t('workspaceIt.ruleNewAgentsText')}
              />
              <div class="rounded-[12px] border border-ws-line p-4">
                <div class="font-medium">{t('workspaceIt.ruleDiscount')}</div>
                <div class="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={d.rabattGrenze}
                    onInput={(e) =>
                      setD('rabattGrenze', Number(e.currentTarget.value))
                    }
                    class="flex-1 accent-[var(--ws-accent)]"
                    aria-label={t('workspaceIt.ruleDiscountLabel')}
                  />
                  <span class="w-12 text-right font-semibold">
                    {d.rabattGrenze} %
                  </span>
                </div>
                <div class="mt-1 text-xs text-ws-muted">
                  {t('workspaceIt.ruleDiscountText')}
                </div>
              </div>
              <SwitchRow
                on={d.hardwareKey}
                onChange={(v) => setD('hardwareKey', v)}
                titel={t('workspaceIt.ruleKey')}
                text={t('workspaceIt.ruleKeyText')}
                icon={<KeyIcon class="size-[18px]" />}
              />
              <div class="rounded-[12px] border border-ws-line p-4">
                <div class="font-medium">{t('workspaceIt.whoApproves')}</div>
                <div class="mt-3 flex flex-wrap gap-2">
                  <For each={page().freigeberListe}>
                    {(f) => {
                      const on = () => d.freigeber.includes(f.id);
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setD(
                              'freigeber',
                              on()
                                ? d.freigeber.filter((x) => x !== f.id)
                                : [...d.freigeber, f.id]
                            )
                          }
                          class={cn('ws-pill', !on() && 'ws-pill-muted')}
                        >
                          <Show when={on()}>
                            <CheckIcon class="size-3" />
                          </Show>{' '}
                          {f.name} · {f.titel}
                        </button>
                      );
                    }}
                  </For>
                </div>
              </div>
            </div>
          </Show>

          <Show when={step() === 6}>
            <StepTitle
              eyebrow={t('workspaceIt.almostDone')}
              titel={t('workspaceIt.setupSummaryTitle')}
              text={t('workspaceIt.setupSummaryText', { name: productName() })}
            />
            <div class="mt-6 grid gap-3 sm:grid-cols-3">
              <Figure
                label={t('workspaceIt.tileAgents')}
                value={String(activeAgents().length + 1)}
              />
              <Figure
                label={t('workspaceIt.agentBudgetMonth')}
                value={euro(agentBudget())}
                sub={t('workspaceIt.capWithReserve', {
                  amount: euro(Math.ceil(agentBudget() * 1.2)),
                })}
              />
              <Figure
                label={t('workspaceIt.quotasMonth')}
                value={euro(quotas())}
              />
            </div>
            <Configurator
              size={d.groesse}
              dataGb={d.datenGb}
              agentBudget={agentBudget()}
              page={page()}
              onData={(gb) => setD('datenGb', gb)}
            />
            <OrgPreview
              ceo={d.ceoName}
              agents={activeAgents().map((v) => ({
                name: v.name,
                icon: v.icon,
                budget: agentOf(v.id).budget,
              }))}
            />
            <div class="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <ListBox titel={t('workspaceIt.goals')} items={[...d.ziele]} />
              <ListBox
                titel={t('workspaceIt.setupStepConnectors')}
                items={page()
                  .konnektoren.filter((k) => d.konnektoren.includes(k.id))
                  .map((k) => k.name)}
              />
              <ListBox
                titel={t('workspaceIt.setupStepTeams')}
                items={d.teams.map((team) =>
                  t('workspaceIt.teamLine', {
                    name: team.name,
                    count: team.personen,
                    amount: team.kontingentEuro,
                  })
                )}
              />
              <ListBox
                titel={t('workspaceIt.setupStepRules')}
                items={[
                  d.neueAgentenFreigabe
                    ? t('workspaceIt.summaryNewAgentsApproval')
                    : t('workspaceIt.summaryNewAgentsFree'),
                  t('workspaceIt.summaryDiscount', {
                    percent: d.rabattGrenze,
                  }),
                  d.hardwareKey
                    ? t('workspaceIt.summaryKey')
                    : t('workspaceIt.summaryClick'),
                  t('workspaceIt.summaryApprovers', {
                    names: page()
                      .freigeberListe.filter((f) => d.freigeber.includes(f.id))
                      .map((f) => f.name)
                      .join(', '),
                  }),
                ]}
              />
            </div>
            <Show when={error()}>
              <p class="mt-4 rounded-[10px] bg-ws-warn-soft p-3 text-sm text-ws-warn">
                {error()}
              </p>
            </Show>
            <Show when={progress()}>
              {(list) => (
                <ul class="mt-6 space-y-1.5 text-sm" aria-live="polite">
                  <For each={list()}>
                    {(line) => (
                      <li class="ws-fade-up flex items-center gap-2">
                        <CheckIcon class="size-[15px] text-ws-ok" /> {line}
                      </li>
                    )}
                  </For>
                  <li class="flex items-center gap-2 text-ws-muted">
                    <CircleNotchIcon class="size-[15px] animate-spin" />{' '}
                    {t('workspaceIt.working')}
                  </li>
                </ul>
              )}
            </Show>
          </Show>

          <div class="mt-8 flex items-center justify-between border-t border-ws-line pt-5">
            <button
              type="button"
              class="ws-btn ws-btn-ghost"
              disabled={step() === 0 || progress() !== null}
              onClick={() => setStep(step() - 1)}
            >
              <ArrowLeftIcon class="size-4" /> {t('workspaceIt.back')}
            </button>
            <Show
              when={step() < STEP_COUNT - 1}
              fallback={
                <button
                  type="button"
                  class="ws-btn ws-btn-primary"
                  disabled={progress() !== null}
                  onClick={() =>
                    fireAndForget(runSetup(), 'workspace-it.setup')
                  }
                >
                  <ShieldCheckIcon class="size-4" />{' '}
                  {t('workspaceIt.orderAndSetup')}
                </button>
              }
            >
              <button
                type="button"
                class="ws-btn ws-btn-primary"
                disabled={!canContinue()}
                onClick={() => setStep(step() + 1)}
              >
                {t('workspaceIt.next')} <ArrowRightIcon class="size-4" />
              </button>
            </Show>
          </div>
        </section>

        <aside class="hidden xl:block">
          <div class="ws-card sticky top-6 p-5">
            <div class="ws-eyebrow">{t('workspaceIt.livePreview')}</div>
            <div class="mt-2 font-semibold">
              {d.name || t('workspaceIt.newCompany')}
            </div>
            <div class="text-xs text-ws-muted">
              {t('workspaceIt.peopleTeams', {
                people: people(),
                teams: d.teams.length,
              })}
            </div>
            <div class="mt-4 space-y-2 text-sm">
              <div class="flex items-center gap-2">
                <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-ws-accent text-[#1f2530]">
                  <CrownIcon class="size-[15px]" />
                </span>
                {d.ceoName}
              </div>
              <For each={activeAgents()}>
                {(v) => (
                  <div class="ml-4 flex items-center gap-2 border-l border-ws-line pl-3">
                    <span class="flex h-6 w-6 items-center justify-center rounded-md bg-ws-bg text-ws-muted">
                      <AgentIcon icon={v.icon} size={14} />
                    </span>
                    <span class="flex-1">{v.name}</span>
                    <span class="text-xs text-ws-muted">
                      {euro(agentOf(v.id).budget)}
                    </span>
                  </div>
                )}
              </For>
              <Show when={activeAgents().length === 0}>
                <p class="text-xs text-ws-muted">
                  {t('workspaceIt.agentsInStep4')}
                </p>
              </Show>
            </div>
            <dl class="mt-5 space-y-1.5 border-t border-ws-line pt-4 text-sm">
              <div class="flex justify-between">
                <dt class="text-ws-muted">{t('workspaceIt.tileAgents')}</dt>
                <dd>{euro(agentBudget())}</dd>
              </div>
              <div class="flex justify-between">
                <dt class="text-ws-muted">{t('workspaceIt.quotas')}</dt>
                <dd>{euro(quotas())}</dd>
              </div>
              <div class="flex justify-between font-semibold">
                <dt>{t('workspaceIt.aiUseMax')}</dt>
                <dd>{euro(agentBudget() + quotas())}</dd>
              </div>
              <p class="pt-1 text-xs text-ws-muted">
                {t('workspaceIt.aiUseNote', {
                  amount: euro(Math.ceil(agentBudget() * 1.2)),
                })}
              </p>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** The package and its price for the chosen size, data and agent budget. */
function Configurator(props: {
  size: 50 | 100;
  dataGb: number;
  agentBudget: number;
  page: ItSetupPage;
  onData: (gb: number) => void;
}) {
  const calc = useQuery(() =>
    itCalculationQueryOptions(props.size, props.dataGb, props.agentBudget)
  );
  const storage = (gb: number) =>
    gb >= 1000
      ? t('workspaceIt.storageTb', { size: gb / 1000 })
      : t('workspaceIt.storageGb', { size: gb });
  return (
    <div
      class="mt-5 rounded-[14px] border border-ws-line p-4"
      aria-label={t('workspaceIt.packageAndPrice')}
    >
      <Show when={queryReadyGate(calc) && calc.data}>
        {(k) => (
          <>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="ws-eyebrow">{t('workspaceIt.yourPackage')}</div>
                <div class="text-lg font-semibold">
                  {k().paket}{' '}
                  <span class="text-sm font-normal text-ws-muted">
                    · {k().nutzer}
                  </span>
                </div>
              </div>
              <Show when={props.page.richtwerte}>
                <span class="ws-pill ws-pill-warn !text-[11px]">
                  {t('workspaceIt.guidePricesLong')}
                </span>
              </Show>
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
              <span class="mr-1 text-ws-muted">
                {t('workspaceIt.dataVolume')}
              </span>
              <For each={props.page.datenstufen}>
                {(gb) => (
                  <button
                    type="button"
                    onClick={() => props.onData(gb)}
                    aria-pressed={props.dataGb === gb}
                    class={cn(
                      'ws-pill',
                      props.dataGb !== gb && 'ws-pill-muted'
                    )}
                  >
                    {storage(gb)}
                  </button>
                )}
              </For>
            </div>
            <div class="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <CostBlock
                title={t('workspaceIt.once')}
                items={k().einmalig}
                sum={k().summeEinmalig}
              />
              <CostBlock
                title={t('workspaceIt.monthly')}
                items={k().monatlich}
                sum={k().summeMonatlich}
              />
            </div>
            <p class="mt-3 text-xs text-ws-muted">
              {t('workspaceIt.noLicenses', { size: props.page.datenStufeGb })}
            </p>
          </>
        )}
      </Show>
    </div>
  );
}
