import { t } from '@app/lib/i18n';
import { deepEqual } from '@core/util/compareUtils';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import FloppyDiskIcon from '@icon/system/regular/floppy-disk.svg';
import KeyIcon from '@icon/system/regular/key.svg';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { cn } from '@ui/utils/classname';
import { type Accessor, createSignal, For, Show } from 'solid-js';
import { unwrap } from 'solid-js/store';
import { match } from 'ts-pattern';
import {
  type KeyConfirmation,
  KeyDialog,
} from '../../components/it/key-dialog';
import { PageHeader } from '../../components/page-header';
import {
  itRightsQueryOptions,
  saveRightsMutationOptions,
} from '../../queries/it/it';
import type {
  ItRight,
  ItRightsPage,
  ItRightsState,
} from '../../queries/it/types';
import { ItPage } from './it-page';

/** Every right, in the order the matrix lists them. */
const RIGHTS: readonly ItRight[] = [
  'screen:chat',
  'screen:dashboard',
  'screen:wissen',
  'screen:sandbox',
  'screen:lage',
  'screen:manufaktur',
  'manufaktur:bauen',
  'agenten:abnehmen',
  'modul:lieferscheine',
];

function rightLabel(right: ItRight) {
  return match(right)
    .with('screen:chat', () => t('workspaceIt.rightChat'))
    .with('screen:dashboard', () => t('workspaceIt.rightDashboard'))
    .with('screen:wissen', () => t('workspaceIt.rightBrain'))
    .with('screen:sandbox', () => t('workspaceIt.rightSandbox'))
    .with('screen:lage', () => t('workspaceIt.rightCockpit'))
    .with('screen:manufaktur', () => t('workspaceIt.rightWorkshop'))
    .with('manufaktur:bauen', () => t('workspaceIt.rightBuild'))
    .with('agenten:abnehmen', () => t('workspaceIt.rightAccept'))
    .with('modul:lieferscheine', () => t('workspaceIt.rightDeliveryNotes'))
    .exhaustive();
}

function rightHint(right: ItRight) {
  return match(right)
    .with('screen:chat', () => t('workspaceIt.rightChatHint'))
    .with('screen:dashboard', () => t('workspaceIt.rightDashboardHint'))
    .with('screen:wissen', () => t('workspaceIt.rightBrainHint'))
    .with('screen:sandbox', () => t('workspaceIt.rightSandboxHint'))
    .with('screen:lage', () => t('workspaceIt.rightCockpitHint'))
    .with('screen:manufaktur', () => t('workspaceIt.rightWorkshopHint'))
    .with('manufaktur:bauen', () => t('workspaceIt.rightBuildHint'))
    .with('agenten:abnehmen', () => t('workspaceIt.rightAcceptHint'))
    .with('modul:lieferscheine', () => t('workspaceIt.rightDeliveryNotesHint'))
    .exhaustive();
}

function rightKind(right: ItRight) {
  if (right.startsWith('screen:')) return t('workspaceIt.kindScreen');
  if (right.startsWith('modul:')) return t('workspaceIt.kindModule');
  return t('workspaceIt.kindAbility');
}

/** A screen's short name, for the list of screens a person sees. */
function screenShort(right: ItRight) {
  return match(right)
    .with('screen:chat', () => t('workspaceIt.screenChat'))
    .with('screen:dashboard', () => t('workspaceIt.screenDashboard'))
    .with('screen:wissen', () => t('workspaceIt.screenBrain'))
    .with('screen:sandbox', () => t('workspaceIt.screenSandbox'))
    .with('screen:lage', () => t('workspaceIt.screenCockpit'))
    .with('screen:manufaktur', () => t('workspaceIt.screenWorkshop'))
    .otherwise(() => null);
}

/** Who sees which screens, who may build and accept agents (`/it/rechte`). */
export function ItRightsView() {
  const query = useQuery(() => itRightsQueryOptions());
  return (
    <ItPage query={query}>
      {(data) => (
        <>
          <PageHeader
            eyebrow={t('workspaceIt.rightsEyebrow')}
            titel={t('workspaceIt.rightsTitle')}
            text={t('workspaceIt.rightsIntro')}
          />
          <div class="px-4 pb-10 md:px-8">
            <RightsMatrix data={data} />
          </div>
        </>
      )}
    </ItPage>
  );
}

function toggle(list: string[], value: string, on: boolean): string[] {
  return on
    ? [...list.filter((x) => x !== value), value]
    : list.filter((x) => x !== value);
}

function RightsMatrix(props: { data: Accessor<ItRightsPage> }) {
  const save = useMutation(() => saveRightsMutationOptions());
  const start = () => props.data().stand;
  const [s, setS] = createSignal<ItRightsState>(
    structuredClone(unwrap(start()))
  );
  const [keyOpen, setKeyOpen] = createSignal(false);
  const [message, setMessage] = createSignal<{
    ok: boolean;
    text: string;
  } | null>(null);
  const changed = () => !deepEqual(s(), start());
  const people = () => props.data().personen;
  const active = () => people().filter((p) => p.rolle !== 'ausscheidend');

  const groupHas = (gid: string, r: ItRight) =>
    s()
      .gruppen.find((g) => g.id === gid)
      ?.rechte.includes(r) ?? false;
  const setGroupRight = (gid: string, r: ItRight, on: boolean) =>
    setS({
      ...s(),
      gruppen: s().gruppen.map((g) =>
        g.id === gid
          ? { ...g, rechte: toggle(g.rechte, r, on) as ItRight[] }
          : g
      ),
    });
  const personOf = (pid: string) =>
    s().personen[pid] ?? { rechtegruppen: [], bereiche: [] };
  const areaLabel = (id: string) =>
    props.data().datenbereiche.find((b) => b.id === id)?.label ?? id;
  const setPerson = (
    pid: string,
    field: 'rechtegruppen' | 'bereiche',
    value: string,
    on: boolean
  ) =>
    setS({
      ...s(),
      personen: {
        ...s().personen,
        [pid]: {
          ...personOf(pid),
          [field]: toggle(personOf(pid)[field], value, on),
        },
      },
    });
  const setApprover = (bid: string, pid: string, on: boolean) => {
    const next = toggle(s().freigeber[bid] ?? [], pid, on);
    const freigeber = { ...s().freigeber };
    if (next.length) freigeber[bid] = next;
    else delete freigeber[bid];
    setS({ ...s(), freigeber });
  };
  const screensOf = (pid: string) => {
    const rights = personOf(pid).rechtegruppen.flatMap(
      (gid) => s().gruppen.find((g) => g.id === gid)?.rechte ?? []
    );
    return RIGHTS.filter((r) => rights.includes(r))
      .map(screenShort)
      .filter((x): x is string => x !== null);
  };

  const store = (how: KeyConfirmation) => {
    setMessage(null);
    const howText =
      how === 'Hardware-Key'
        ? t('workspaceIt.howHardwareKey')
        : t('workspaceIt.howDemo');
    save.mutate(s(), {
      onSuccess: (result) => {
        setS(structuredClone(unwrap(result.stand)));
        setMessage({
          ok: true,
          text: t('workspaceIt.rightsSaved', { how: howText }),
        });
      },
      onError: () =>
        setMessage({ ok: false, text: t('workspaceIt.rightsNotSaved') }),
    });
  };

  const statusLine = () => {
    const m = message();
    if (m) return null;
    if (changed()) return t('workspaceIt.unsavedChanges');
    const last = s().geaendert;
    if (last) return t('workspaceIt.lastChangedBy', { name: last.wer });
    return t('workspaceIt.defaultRights');
  };

  return (
    <div class="space-y-6">
      <section
        class="ws-card overflow-x-auto p-5"
        aria-label={t('workspaceIt.rightsGroups')}
      >
        <h2 class="font-semibold">{t('workspaceIt.rightsGroups')}</h2>
        <p class="mt-0.5 text-sm text-ws-muted">
          {t('workspaceIt.rightsGroupsIntro')}
        </p>
        <table class="mt-4 w-full min-w-[640px] text-sm">
          <thead>
            <tr class="text-left">
              <th class="py-2 pr-3 font-medium text-ws-muted">
                {t('workspaceIt.right')}
              </th>
              <For each={s().gruppen}>
                {(g) => (
                  <th
                    class="px-2 py-2 text-center font-semibold"
                    title={g.beschreibung}
                  >
                    {g.name}
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={RIGHTS}>
              {(r) => (
                <tr class="border-t border-ws-line">
                  <td class="py-2 pr-3">
                    <span class="font-medium">{rightLabel(r)}</span>{' '}
                    <span class="ws-pill ws-pill-muted !text-[10px]">
                      {rightKind(r)}
                    </span>
                    <span class="block text-xs text-ws-muted">
                      {rightHint(r)}
                    </span>
                  </td>
                  <For each={s().gruppen}>
                    {(g) => {
                      const fixed = () =>
                        g.id === 'it' && r.startsWith('screen:');
                      return (
                        <td class="p-0 text-center">
                          {/* The whole cell is the target (too small on phones otherwise). */}
                          <label class="grid min-h-11 place-items-center px-2">
                            <input
                              type="checkbox"
                              class="h-4 w-4 accent-[var(--ws-accent)]"
                              checked={groupHas(g.id, r)}
                              disabled={fixed()}
                              onChange={(e) =>
                                setGroupRight(g.id, r, e.currentTarget.checked)
                              }
                              aria-label={t('workspaceIt.groupRightLabel', {
                                group: g.name,
                                right: rightLabel(r),
                              })}
                              title={
                                fixed()
                                  ? t('workspaceIt.itKeepsScreens')
                                  : undefined
                              }
                            />
                          </label>
                        </td>
                      );
                    }}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </section>

      <section
        class="ws-card overflow-x-auto p-5"
        aria-label={t('workspaceIt.people')}
      >
        <h2 class="font-semibold">{t('workspaceIt.people')}</h2>
        <p class="mt-0.5 text-sm text-ws-muted">
          {t('workspaceIt.peopleIntro')}
        </p>
        <table class="mt-4 w-full min-w-[900px] text-sm">
          <thead>
            <tr class="text-left">
              <th class="py-2 pr-3 font-medium text-ws-muted">
                {t('workspaceIt.person')}
              </th>
              <For each={s().gruppen}>
                {(g) => (
                  <th class="px-2 py-2 text-center font-semibold">{g.name}</th>
                )}
              </For>
              <th class="px-2 py-2 font-medium text-ws-muted">
                {t('workspaceIt.departmentsAndProjects')}
              </th>
              <th class="px-2 py-2 font-medium text-ws-muted">
                {t('workspaceIt.screens')}
              </th>
            </tr>
          </thead>
          <tbody>
            <For each={people()}>
              {(p) => (
                <tr class="border-t border-ws-line align-top">
                  <td class="py-2.5 pr-3">
                    <span class="font-medium">{p.name}</span>
                    <span class="block text-xs text-ws-muted">{p.titel}</span>
                  </td>
                  <For each={s().gruppen}>
                    {(g) => {
                      const locked = () =>
                        g.id === 'it' && p.id === props.data().ich;
                      return (
                        <td class="p-0 pt-1 text-center">
                          <label class="grid min-h-11 place-items-center px-2">
                            <input
                              type="checkbox"
                              class="h-4 w-4 accent-[var(--ws-accent)]"
                              checked={personOf(p.id).rechtegruppen.includes(
                                g.id
                              )}
                              disabled={locked()}
                              onChange={(e) =>
                                setPerson(
                                  p.id,
                                  'rechtegruppen',
                                  g.id,
                                  e.currentTarget.checked
                                )
                              }
                              aria-label={t('workspaceIt.personInGroup', {
                                person: p.name,
                                group: g.name,
                              })}
                              title={
                                locked()
                                  ? t('workspaceIt.cannotLeaveIt')
                                  : undefined
                              }
                            />
                          </label>
                        </td>
                      );
                    }}
                  </For>
                  <td class="px-2 py-2">
                    <For each={['abteilung', 'projekt'] as const}>
                      {(art) => (
                        <div
                          class="flex max-w-[380px] flex-wrap items-center gap-1 [&+&]:mt-1.5"
                          role="group"
                          aria-label={
                            art === 'abteilung'
                              ? t('workspaceIt.departmentsOf', {
                                  name: p.name,
                                })
                              : t('workspaceIt.projectsOf', { name: p.name })
                          }
                        >
                          <span class="w-[58px] shrink-0 text-[10px] font-medium uppercase tracking-wide text-ws-muted">
                            {art === 'abteilung'
                              ? t('workspaceIt.department')
                              : t('workspaceIt.project')}
                          </span>
                          <For
                            each={props
                              .data()
                              .datenbereiche.filter((b) => b.art === art)}
                          >
                            {(b) => {
                              const on = () =>
                                personOf(p.id).bereiche.includes(b.id);
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPerson(p.id, 'bereiche', b.id, !on())
                                  }
                                  aria-pressed={on()}
                                  class={cn(
                                    'ws-pill !text-[11px]',
                                    on() && art === 'projekt' && 'ws-pill-info',
                                    !on() && 'ws-pill-muted opacity-60'
                                  )}
                                >
                                  {b.label}
                                </button>
                              );
                            }}
                          </For>
                        </div>
                      )}
                    </For>
                  </td>
                  <td class="px-2 py-2 text-xs text-ws-muted">
                    {p.rolle === 'ausscheidend'
                      ? t('workspaceIt.handoverCockpit')
                      : screensOf(p.id).join(' · ') || '–'}
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </section>

      <section
        class="ws-card p-5"
        aria-label={t('workspaceIt.knowledgeApproval')}
      >
        <h2 class="font-semibold">{t('workspaceIt.knowledgeApproval')}</h2>
        <p class="mt-0.5 text-sm text-ws-muted">
          {t('workspaceIt.knowledgeApprovalIntro')}
        </p>
        <div class="mt-4 divide-y divide-ws-line">
          <For each={props.data().brainBereiche}>
            {(b) => {
              const chosen = () => s().freigeber[b.id] ?? [];
              const four = () => s().vierAugen.includes(b.id);
              // How many may approve here? (The author never counts.)
              const count = () =>
                chosen().length ||
                active().filter((p) =>
                  b.standard.some((g) => personOf(p.id).bereiche.includes(g))
                ).length;
              const hint = () => {
                if (!four()) return '';
                if (count() < 2) return t('workspaceIt.fourEyesSingle');
                if (count() === 2) return t('workspaceIt.fourEyesPair');
                return '';
              };
              return (
                <div class="flex flex-wrap items-center gap-3 py-3">
                  <div class="w-44 shrink-0">
                    <div class="font-medium">{b.titel}</div>
                    <div class="text-xs text-ws-muted">
                      {chosen().length
                        ? t('workspaceIt.chosenPeople')
                        : t('workspaceIt.defaultGroup', {
                            groups: b.standard.map(areaLabel).join(', '),
                          })}
                    </div>
                  </div>
                  <div class="flex flex-1 flex-wrap gap-1">
                    <For each={active()}>
                      {(p) => {
                        const on = () => chosen().includes(p.id);
                        return (
                          <button
                            type="button"
                            onClick={() => setApprover(b.id, p.id, !on())}
                            aria-pressed={on()}
                            class={cn(
                              'ws-pill !text-[11px]',
                              !on() && 'ws-pill-muted'
                            )}
                          >
                            {p.name.split(' ')[0]}
                          </button>
                        );
                      }}
                    </For>
                  </div>
                  <label class="flex min-h-10 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      class="h-4 w-4 accent-[var(--ws-accent)]"
                      checked={four()}
                      onChange={(e) =>
                        setS({
                          ...s(),
                          vierAugen: toggle(
                            s().vierAugen,
                            b.id,
                            e.currentTarget.checked
                          ),
                        })
                      }
                      aria-label={t('workspaceIt.fourEyesFor', {
                        area: b.titel,
                      })}
                    />
                    {t('workspaceIt.fourEyes')}
                  </label>
                  <Show when={hint()}>
                    <p class="basis-full text-xs text-ws-warn" role="note">
                      {hint()}
                    </p>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </section>

      {/* Sticky at the bottom of the page's own scroll box: the pane is the
          containing block for "fixed" here, so the original's fixed bar would
          sit below the fold. */}
      <div class="pointer-events-none sticky bottom-4 z-40 flex justify-center">
        <div class="ws-glass pointer-events-auto flex w-[min(640px,calc(100%-2rem))] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <span class="min-w-0 basis-full text-sm sm:flex-1 sm:basis-auto">
            <Show when={message()} fallback={statusLine()}>
              {(m) => (
                <span
                  class={m().ok ? 'text-ws-ok' : 'text-ws-warn'}
                  role="status"
                >
                  {m().text}
                </span>
              )}
            </Show>
          </span>
          <button
            type="button"
            class="ws-btn ws-btn-ghost ml-auto sm:ml-0"
            disabled={!changed()}
            onClick={() => {
              setMessage(null);
              setS(structuredClone(unwrap(start())));
            }}
          >
            <ArrowCounterClockwiseIcon class="size-[15px]" />{' '}
            {t('workspaceIt.discard')}
          </button>
          <button
            type="button"
            class="ws-btn ws-btn-primary"
            disabled={!changed() || save.isPending}
            onClick={() => setKeyOpen(true)}
          >
            <KeyIcon class="size-[15px]" />{' '}
            <FloppyDiskIcon class="size-[15px]" /> {t('workspaceIt.save')}
          </button>
        </div>
      </div>
      <Show when={keyOpen()}>
        <KeyDialog
          titel={t('workspaceIt.changeRights')}
          onClose={() => setKeyOpen(false)}
          onDone={(how) => {
            setKeyOpen(false);
            store(how);
          }}
        />
      </Show>
    </div>
  );
}
