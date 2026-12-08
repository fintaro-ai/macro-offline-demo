import { formatLocale, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import ArrowUUpLeftIcon from '@icon/system/regular/arrow-u-up-left.svg';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import ChatCircleDotsIcon from '@icon/system/regular/chat-circle-dots.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import EyeIcon from '@icon/system/regular/eye.svg';
import FileTextIcon from '@icon/system/regular/file-text.svg';
import GitMergeIcon from '@icon/system/regular/git-merge.svg';
import KanbanIcon from '@icon/system/regular/kanban.svg';
import PlusCircleIcon from '@icon/system/regular/plus-circle.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import UsersIcon from '@icon/system/regular/users.svg';
import WarningIcon from '@icon/system/regular/warning.svg';
import XIcon from '@icon/system/regular/x.svg';
import { cn } from '@ui/utils/classname';
import { createSignal, For, type JSX, Show } from 'solid-js';
import { match } from 'ts-pattern';
import type {
  ApprovalsPage,
  Proposal,
  ProposalAction,
  ProposalKind,
  ProposalRisk,
  ProposalSource,
  ProposalStatus,
  Visibility,
} from '../../queries/brain/types';
import { wordmarkName } from '../kugel';
import { KeyDialog } from './key-dialog';
import { NoteMarkdown } from './markdown';
import { NotePreview } from './note-preview';
import { when } from './when';

/**
 * The note stored with an approval confirmed by the hardware key and no note
 * of its own: data, as the original stores it; shown translated.
 */
const KEY_CONFIRMED_NOTE = 'bestätigt per Hardware-Key';

/** A decision's note as shown: the stored key note in the interface language. */
function noteText(notiz: string): string {
  return notiz === KEY_CONFIRMED_NOTE
    ? t('workspaceBrain.confirmedByKey')
    : notiz;
}

type Tab = 'offen' | 'erledigt' | 'meine';
const TABS: readonly Tab[] = ['offen', 'erledigt', 'meine'];

/** Decides a proposal; resolves to the changed proposal, or null when it failed. */
export type Decide = (
  id: string,
  aktion: ProposalAction,
  notiz?: string,
  projekte?: string[]
) => Promise<Proposal | null>;

function kindPill(art: ProposalKind): {
  label: string;
  cls: string;
  icon: JSX.Element;
} {
  return match(art)
    .with('neu', () => ({
      label: t('workspaceBrain.kindNew'),
      cls: 'ws-pill-info',
      icon: <PlusCircleIcon class="size-3" />,
    }))
    .with('ergaenzung', () => ({
      label: t('workspaceBrain.kindAddition'),
      cls: 'ws-pill-ok',
      icon: <GitMergeIcon class="size-3" />,
    }))
    .with('korrektur', () => ({
      label: t('workspaceBrain.kindCorrection'),
      cls: '',
      icon: <ArrowCounterClockwiseIcon class="size-3" />,
    }))
    .with('widerspruch', () => ({
      label: t('workspaceBrain.kindContradiction'),
      cls: 'ws-pill-warn',
      icon: <WarningIcon class="size-3" />,
    }))
    .exhaustive((unknown) => ({
      label: String(unknown),
      cls: 'ws-pill-muted',
      icon: null,
    }));
}

function sourceText(q: ProposalSource): string {
  return match(q)
    .with('chat', () => t('workspaceBrain.sourceChat'))
    .with('mcp', () => t('workspaceBrain.sourceAgent'))
    .with('git', () => t('workspaceBrain.sourceGit'))
    .with('offboarding', () => t('workspaceBrain.sourceHandover'))
    .with('dashboard', () => t('workspaceBrain.sourceDashboard'))
    .exhaustive((unknown) => String(unknown));
}

function statusPill(s: ProposalStatus): { text: string; cls: string } {
  return match(s)
    .with('offen', () => ({
      text: t('workspaceBrain.statusOpen'),
      cls: 'ws-pill-muted',
    }))
    .with('uebernommen', () => ({
      text: t('workspaceBrain.statusAccepted'),
      cls: 'ws-pill-ok',
    }))
    .with('abgelehnt', () => ({
      text: t('workspaceBrain.statusRejected'),
      cls: 'ws-pill-warn',
    }))
    .with('rueckfrage', () => ({
      text: t('workspaceBrain.statusQuestion'),
      cls: 'ws-pill-info',
    }))
    .with('zurueckgezogen', () => ({
      text: t('workspaceBrain.statusWithdrawn'),
      cls: 'ws-pill-muted',
    }))
    .exhaustive((unknown) => ({ text: String(unknown), cls: 'ws-pill-muted' }));
}

function riskText(r: ProposalRisk): string {
  return match(r)
    .with('niedrig', () => t('workspaceBrain.riskLow'))
    .with('mittel', () => t('workspaceBrain.riskMedium'))
    .with('hoch', () => t('workspaceBrain.riskHigh'))
    .exhaustive((unknown) => String(unknown));
}

function tabLabel(tab: Tab): string {
  return match(tab)
    .with('offen', () => t('workspaceBrain.tabWaiting'))
    .with('erledigt', () => t('workspaceBrain.tabDecided'))
    .with('meine', () => t('workspaceBrain.tabMine'))
    .exhaustive();
}

/** The proposals: approvers assign projects, the assistant suggests some, four eyes where required. */
export function Approvals(props: { data: ApprovalsPage; decide: Decide }) {
  const ich = () => props.data.ich;
  const darf = (v: Proposal) => Boolean(props.data.darf[v.bereich]);
  // Waiting for me: I may release and neither wrote it nor checked it in a handover.
  const wartet = (v: Proposal) =>
    darf(v) &&
    v.autor.id !== ich() &&
    v.geprueftVon?.id !== ich() &&
    v.ersteFreigabe?.id !== ich() &&
    (v.status === 'offen' || v.status === 'rueckfrage');
  const meins = (v: Proposal) =>
    v.autor.id === ich() || v.geprueftVon?.id === ich();
  const erledigt = (v: Proposal) =>
    darf(v) && (v.status === 'uebernommen' || v.status === 'abgelehnt');
  const liste = () => props.data.liste;
  const passt = (tab: Tab) =>
    match(tab)
      .with('meine', () => meins)
      .with('offen', () => wartet)
      .with('erledigt', () => erledigt)
      .exhaustive();
  const zahl = (tab: Tab) => liste().filter(passt(tab)).length;
  const [tab, setTab] = createSignal<Tab>(
    props.data.liste.some(
      (v) =>
        Boolean(props.data.darf[v.bereich]) &&
        v.autor.id !== props.data.ich &&
        v.geprueftVon?.id !== props.data.ich &&
        (v.status === 'offen' || v.status === 'rueckfrage')
    )
      ? 'offen'
      : 'meine'
  );
  const gefiltert = () => liste().filter(passt(tab()));
  const [vorschau, setVorschau] = createSignal<string | null>(null);
  const [meldung, setMeldung] = createSignal<{
    text: string;
    id: string;
  } | null>(null);

  async function entscheiden(
    id: string,
    aktion: ProposalAction,
    notiz?: string,
    projekte?: string[]
  ) {
    const v = await props.decide(id, aktion, notiz, projekte);
    if (!v) {
      setMeldung({ text: t('workspaceBrain.decideFailed'), id: '' });
      return;
    }
    const pr = props.data.projektTitel;
    const ersteVonZwei =
      aktion === 'uebernehmen' &&
      v.status === 'offen' &&
      Boolean(v.ersteFreigabe);
    const text = ersteVonZwei
      ? t('workspaceBrain.toastFirstRelease', { title: v.titel })
      : match(aktion)
          .with('uebernehmen', () =>
            (v.projekte ?? []).length
              ? t('workspaceBrain.toastAcceptedProjects', {
                  title: v.titel,
                  area: props.data.bereichTitel[v.bereich] ?? v.bereich,
                  projects: new Intl.ListFormat(formatLocale()).format(
                    (v.projekte ?? []).map((x) => pr[x] ?? x)
                  ),
                  count: v.sichtbarFuer.length,
                })
              : t('workspaceBrain.toastAccepted', {
                  title: v.titel,
                  count: v.sichtbarFuer.length,
                })
          )
          .with('ablehnen', () =>
            t('workspaceBrain.toastRejected', {
              title: v.titel,
              name: v.autor.name,
            })
          )
          .with('rueckfrage', () =>
            t('workspaceBrain.toastQuestion', { name: v.autor.name })
          )
          .with('zuruecknehmen', () =>
            t('workspaceBrain.toastUndone', { title: v.titel })
          )
          .exhaustive();
    setMeldung({
      text,
      id: aktion === 'zuruecknehmen' || ersteVonZwei ? '' : id,
    });
  }

  return (
    <div class="max-w-4xl">
      <div class="mb-5 flex flex-wrap gap-2" role="tablist">
        <For each={TABS}>
          {(f) => (
            <button
              type="button"
              role="tab"
              aria-selected={tab() === f}
              onClick={() => setTab(f)}
              class={cn(
                'ws-pill !px-3 !py-1.5 !text-sm',
                tab() !== f && 'ws-pill-muted'
              )}
            >
              {tabLabel(f)} <span class="opacity-70">{zahl(f)}</span>
            </button>
          )}
        </For>
      </div>

      <Show when={meldung()}>
        {(m) => (
          <div
            class="ws-fade-up mb-4 flex items-center gap-3 rounded-xl border border-ws-line bg-ws-card px-4 py-3 text-sm"
            role="status"
          >
            <CheckIcon class="size-4 shrink-0 text-ws-ok" />
            <span class="flex-1">{m().text}</span>
            <Show when={m().id}>
              <button
                type="button"
                class="ws-btn ws-btn-ghost !py-1 text-xs"
                onClick={() =>
                  fireAndForget(
                    entscheiden(m().id, 'zuruecknehmen'),
                    'workspace-brain.undo'
                  )
                }
              >
                <ArrowUUpLeftIcon class="size-[13px]" />{' '}
                {t('workspaceBrain.undo')}
              </button>
            </Show>
            <button
              type="button"
              onClick={() => setMeldung(null)}
              class="text-ws-muted"
              aria-label={t('workspaceBrain.closeMessage')}
            >
              <XIcon class="size-[15px]" />
            </button>
          </div>
        )}
      </Show>

      <Show when={gefiltert().length === 0}>
        <div class="ws-card p-10 text-center text-sm text-ws-muted">
          {match(tab())
            .with('offen', () => t('workspaceBrain.emptyWaiting'))
            .with('meine', () => t('workspaceBrain.emptyMine'))
            .with('erledigt', () => t('workspaceBrain.emptyDecided'))
            .exhaustive()}
        </div>
      </Show>

      <div class="space-y-4">
        <For each={gefiltert()}>
          {(v) => (
            <ProposalCard
              v={v}
              darf={
                darf(v) &&
                v.autor.id !== ich() &&
                v.geprueftVon?.id !== ich() &&
                v.ersteFreigabe?.id !== ich()
              }
              selbstGeprueft={v.geprueftVon?.id === ich()}
              freigebende={(props.data.freigeber[v.bereich] ?? [])
                .filter(
                  (x) =>
                    x.id !== ich() &&
                    x.id !== v.autor.id &&
                    x.id !== v.geprueftVon?.id
                )
                .map((x) => x.name)}
              bereich={props.data.bereichTitel[v.bereich] ?? v.bereich}
              projektTitel={props.data.projektTitel}
              sicht={props.data.sicht}
              onVorschau={setVorschau}
              onEntscheiden={entscheiden}
            />
          )}
        </For>
      </div>
      <Show when={vorschau()}>
        {(pfad) => (
          <NotePreview pfad={pfad()} onClose={() => setVorschau(null)} />
        )}
      </Show>
    </div>
  );
}

function ProposalCard(props: {
  v: Proposal;
  darf: boolean;
  selbstGeprueft: boolean;
  freigebende: string[];
  bereich: string;
  projektTitel: Record<string, string>;
  sicht: Visibility;
  onVorschau: (pfad: string) => void;
  onEntscheiden: (
    id: string,
    a: ProposalAction,
    notiz?: string,
    projekte?: string[]
  ) => Promise<void>;
}) {
  const [notiz, setNotiz] = createSignal('');
  const [laeuft, setLaeuft] = createSignal<ProposalAction | null>(null);
  const [wer, setWer] = createSignal(false);
  const [verlauf, setVerlauf] = createSignal(false);
  const [key, setKey] = createSignal(false);
  const [hinweis, setHinweis] = createSignal('');
  const e = () => props.v.einschaetzung;
  const art = () => kindPill(e().art);
  const offen = () =>
    props.v.status === 'offen' || props.v.status === 'rueckfrage';
  // Projects: the release decides, the assistant suggests
  const zugeordnet = () => props.v.projekte ?? [];
  const [wahl, setWahl] = createSignal<string[]>([...(props.v.projekte ?? [])]);
  const geaendert = () =>
    wahl().length !== zugeordnet().length ||
    wahl().some((x) => !zugeordnet().includes(x));
  const tipps = () =>
    (props.v.projektVorschlaege ?? []).filter((x) => props.projektTitel[x]);
  const angezeigt = () => (props.darf && offen() ? wahl() : zugeordnet());
  const inAbteilung = (id: string) =>
    (props.sicht.abteilung[props.v.bereich] ?? []).includes(id);
  const sichtbar = () =>
    props.sicht.personen.filter(
      (p) =>
        inAbteilung(p.id) ||
        angezeigt().some((pr) => (props.sicht.projekt[pr] ?? []).includes(p.id))
    );
  const extra = () => sichtbar().filter((p) => !inAbteilung(p.id)).length;

  async function los(a: ProposalAction) {
    if (a === 'ablehnen' && !notiz().trim()) {
      setHinweis(t('workspaceBrain.hintReject'));
      return;
    }
    if (a === 'rueckfrage' && !notiz().trim()) {
      setHinweis(t('workspaceBrain.hintQuestion'));
      return;
    }
    if (a === 'uebernehmen' && e().risiko === 'hoch' && !key()) {
      setKey(true);
      return;
    }
    setHinweis('');
    setLaeuft(a);
    await props.onEntscheiden(
      props.v.id,
      a,
      notiz().trim() || undefined,
      a === 'uebernehmen' && geaendert() ? wahl() : undefined
    );
    setLaeuft(null);
    setNotiz('');
  }
  const run = (a: ProposalAction) =>
    fireAndForget(los(a), 'workspace-brain.decide');

  async function mitKey() {
    setLaeuft('uebernehmen');
    await props.onEntscheiden(
      props.v.id,
      'uebernehmen',
      notiz().trim() || KEY_CONFIRMED_NOTE,
      geaendert() ? wahl() : undefined
    );
    setKey(false);
    setLaeuft(null);
  }

  return (
    <article
      class={cn('ws-card overflow-hidden', !offen() && 'opacity-90')}
      data-vorschlag={props.v.id}
    >
      <div class="p-5">
        <div class="flex flex-wrap items-center gap-2">
          <span class={cn('ws-pill', art().cls)}>
            {art().icon} {art().label}
          </span>
          <span
            class="ws-pill ws-pill-muted"
            title={t('workspaceBrain.department')}
          >
            {props.bereich}
          </span>
          <For each={angezeigt()}>
            {(pr) => (
              <span
                class="ws-pill ws-pill-info"
                title={t('workspaceBrain.projectPillHint')}
              >
                <KanbanIcon class="size-3" /> {props.projektTitel[pr] ?? pr}
              </span>
            )}
          </For>
          <Show when={e().risiko !== 'niedrig'}>
            <span
              class={cn(
                'ws-pill',
                e().risiko === 'hoch' ? 'ws-pill-warn' : 'ws-pill-muted'
              )}
            >
              {t('workspaceBrain.risk', { level: riskText(e().risiko) })}
            </span>
          </Show>
          <Show when={!offen() || props.v.status === 'rueckfrage'}>
            <span class={cn('ws-pill', statusPill(props.v.status).cls)}>
              {statusPill(props.v.status).text}
            </span>
          </Show>
          <Show when={offen() ? props.v.ersteFreigabe : undefined}>
            {(erste) => (
              <span class="ws-pill ws-pill-info">
                {t('workspaceBrain.fourEyesFirst', {
                  name: erste().name.split(' ')[0],
                })}
              </span>
            )}
          </Show>
          <span class="ml-auto text-xs text-ws-muted">
            {props.v.autor.name} · {sourceText(props.v.quelle)} ·{' '}
            {when(props.v.erstellt)}
          </span>
        </div>
        <h3 class="mt-2.5 text-lg font-semibold">{props.v.titel}</h3>

        <div class="mt-3 rounded-xl border border-ws-line bg-ws-bg px-4 py-3 text-sm leading-relaxed">
          <div class="space-y-1.5">
            <NoteMarkdown source={props.v.inhalt} />
          </div>
          <Show when={props.v.begruendung}>
            <p class="mt-2 text-xs text-ws-muted">
              {t('workspaceBrain.reason', {
                reason: props.v.begruendung ?? '',
              })}
            </p>
          </Show>
        </div>

        <div class="mt-4 rounded-xl border border-ws-accent/40 bg-ws-accent-soft/40 px-4 py-3">
          <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ws-accent-readable">
            <SparkleIcon class="size-[13px]" />{' '}
            {t('workspaceBrain.aiAssessment')}
          </div>
          <p class="mt-1.5 text-sm">{e().zusammenfassung}</p>
          <Show when={e().betroffen.length > 0}>
            <div class="mt-2.5 space-y-1.5">
              <For each={e().betroffen}>
                {(b) => (
                  <button
                    type="button"
                    onClick={() => props.onVorschau(b.pfad)}
                    class="flex w-full items-start gap-2 rounded-lg bg-ws-card px-3 py-2 text-left text-sm hover:ring-1 hover:ring-ws-accent"
                  >
                    <FileTextIcon class="mt-0.5 size-3.5 shrink-0 text-ws-accent" />
                    <span class="min-w-0">
                      <span class="font-medium">{b.titel}</span>
                      <span class="block text-xs text-ws-muted">{b.grund}</span>
                    </span>
                    <EyeIcon class="ml-auto mt-0.5 size-3.5 shrink-0 text-ws-muted" />
                  </button>
                )}
              </For>
            </div>
          </Show>
          <p class="mt-2.5 text-sm">
            <b>{t('workspaceBrain.recommendation')}</b> {e().empfehlung}
          </p>
        </div>

        <div class="mt-3 flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setWer(!wer())}
            class="ws-btn ws-btn-ghost !px-2.5 !py-1.5 text-xs"
            aria-expanded={wer()}
          >
            <UsersIcon class="size-[13px]" />{' '}
            {extra()
              ? t('workspaceBrain.whoSeesViaProjects', {
                  count: sichtbar().length,
                  extra: extra(),
                })
              : t('workspaceBrain.whoSees', { count: sichtbar().length })}{' '}
            <CaretDownIcon class={cn('size-[13px]', wer() && 'rotate-180')} />
          </button>
          <button
            type="button"
            onClick={() => setVerlauf(!verlauf())}
            class="ws-btn ws-btn-ghost !px-2.5 !py-1.5 text-xs"
            aria-expanded={verlauf()}
          >
            {t('workspaceBrain.history', { count: props.v.verlauf.length })}{' '}
            <CaretDownIcon
              class={cn('size-[13px]', verlauf() && 'rotate-180')}
            />
          </button>
        </div>
        <Show when={wer()}>
          <div class="ws-fade-up mt-2 flex flex-wrap gap-1.5">
            <For each={sichtbar()}>
              {(s) => (
                <span class="ws-pill ws-pill-muted" title={s.titel}>
                  {s.name} <span class="opacity-60">· {s.titel}</span>
                </span>
              )}
            </For>
          </div>
        </Show>
        <Show when={verlauf()}>
          <ol class="ws-fade-up mt-2 space-y-1 border-l-2 border-ws-line pl-3 text-xs">
            <For each={props.v.verlauf}>
              {(h) => (
                <li>
                  <span class="text-ws-muted">{when(h.wann)}</span> ·{' '}
                  <b>{h.wer}</b> {h.aktion}
                  <Show when={h.notiz}>
                    {(notiz) => (
                      <span class="text-ws-muted">
                        {' '}
                        – „{noteText(notiz())}“
                      </span>
                    )}
                  </Show>
                </li>
              )}
            </For>
          </ol>
        </Show>
      </div>

      <Show
        when={
          !props.darf &&
          !props.selbstGeprueft &&
          offen() &&
          props.freigebende.length > 0
        }
      >
        <p class="border-t border-ws-line bg-ws-bg/60 px-5 py-3 text-xs text-ws-muted">
          {t('workspaceBrain.waitsFor', {
            names: new Intl.ListFormat(formatLocale(), {
              type: 'disjunction',
            }).format(props.freigebende),
          })}
        </p>
      </Show>
      <Show when={props.selbstGeprueft && offen()}>
        <p class="border-t border-ws-line bg-ws-bg/60 px-5 py-3 text-xs text-ws-muted">
          {props.freigebende.length
            ? t('workspaceBrain.selfCheckedWho', {
                names: new Intl.ListFormat(formatLocale(), {
                  type: 'disjunction',
                }).format(props.freigebende),
              })
            : t('workspaceBrain.selfChecked')}
        </p>
      </Show>
      <Show when={props.darf && offen()}>
        <div class="border-t border-ws-line bg-ws-bg/60 px-5 py-4">
          <Show when={Object.keys(props.projektTitel).length > 0}>
            <div
              class="mb-3"
              role="group"
              aria-label={t('workspaceBrain.assignProjects')}
            >
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="mr-1 text-xs font-medium text-ws-muted">
                  {t('workspaceBrain.alsoForProjects')}
                </span>
                <For each={Object.entries(props.projektTitel)}>
                  {([id, titel]) => {
                    const an = () => wahl().includes(id);
                    const tipp = () => tipps().includes(id);
                    return (
                      <button
                        type="button"
                        aria-pressed={an()}
                        onClick={() =>
                          setWahl(
                            an()
                              ? wahl().filter((x) => x !== id)
                              : [...wahl(), id]
                          )
                        }
                        class={cn(
                          'ws-pill !text-[12px]',
                          !an() && (tipp() ? 'ws-pill-info' : 'ws-pill-muted')
                        )}
                        title={
                          tipp()
                            ? t('workspaceBrain.assistantSuggestsProject', {
                                name: wordmarkName(),
                              })
                            : undefined
                        }
                      >
                        <Show
                          when={tipp() && !an()}
                          fallback={<KanbanIcon class="size-[11px]" />}
                        >
                          <SparkleIcon class="size-[11px]" />
                        </Show>{' '}
                        {titel}
                      </button>
                    );
                  }}
                </For>
              </div>
              <p class="mt-1.5 text-xs text-ws-muted">
                <Show when={tipps().some((x) => !wahl().includes(x))}>
                  {t('workspaceBrain.assistantSuggestsProjects', {
                    name: wordmarkName(),
                  })}{' '}
                </Show>
                {t('workspaceBrain.projectMembersSee')}
                <Show when={geaendert() && props.v.ersteFreigabe}>
                  {' '}
                  {t('workspaceBrain.projectChangeFirstRelease')}
                </Show>
              </p>
            </div>
          </Show>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              class="ws-input sm:flex-1"
              placeholder={t('workspaceBrain.notePlaceholder')}
              value={notiz()}
              onInput={(ev) => setNotiz(ev.currentTarget.value)}
              aria-label={t('workspaceBrain.notePlaceholderLabel')}
            />
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="ws-btn ws-btn-danger"
                onClick={() => run('ablehnen')}
                disabled={Boolean(laeuft())}
              >
                <Show
                  when={laeuft() === 'ablehnen'}
                  fallback={<XIcon class="size-[15px]" />}
                >
                  <CircleNotchIcon class="size-[15px] animate-spin" />
                </Show>{' '}
                {t('workspaceBrain.reject')}
              </button>
              <button
                type="button"
                class="ws-btn"
                onClick={() => run('rueckfrage')}
                disabled={Boolean(laeuft())}
              >
                <ChatCircleDotsIcon class="size-[15px]" />{' '}
                {t('workspaceBrain.ask')}
              </button>
              <button
                type="button"
                class="ws-btn ws-btn-primary"
                onClick={() => run('uebernehmen')}
                disabled={Boolean(laeuft())}
              >
                <Show
                  when={laeuft() === 'uebernehmen'}
                  fallback={<CheckIcon class="size-[15px]" />}
                >
                  <CircleNotchIcon class="size-[15px] animate-spin" />
                </Show>{' '}
                {t('workspaceBrain.accept')}
              </button>
            </div>
          </div>
          <Show when={hinweis()}>
            <p class="mt-2 text-xs text-ws-warn">{hinweis()}</p>
          </Show>
          <Show when={e().risiko === 'hoch'}>
            <p class="mt-2 text-xs text-ws-muted">
              {t('workspaceBrain.highRiskKey')}
            </p>
          </Show>
        </div>
      </Show>
      <Show when={props.darf && !offen()}>
        <div class="flex items-center justify-between border-t border-ws-line px-5 py-3 text-xs text-ws-muted">
          <span>{t('workspaceBrain.decidedCanUndo')}</span>
          <button
            type="button"
            class="ws-btn ws-btn-ghost !py-1 text-xs"
            onClick={() => run('zuruecknehmen')}
            disabled={Boolean(laeuft())}
          >
            <ArrowUUpLeftIcon class="size-[13px]" />{' '}
            {t('workspaceBrain.takeBack')}
          </button>
        </div>
      </Show>
      <Show when={key()}>
        <KeyDialog
          titel={props.v.titel}
          onClose={() => setKey(false)}
          onDone={() => fireAndForget(mitKey(), 'workspace-brain.key-release')}
        />
      </Show>
    </article>
  );
}
