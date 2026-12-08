/**
 * The workshop: my workbench (build, test, hand over), what waits for my
 * acceptance (with the right `agenten:abnehmen`) and the company's skill set.
 * Writes go out through `act`, which resolves to the saved entry (or null
 * when the write failed; the view shows why).
 */
import { t } from '@app/lib/i18n';
import ArrowUUpLeftIcon from '@icon/system/regular/arrow-u-up-left.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import FlaskIcon from '@icon/system/regular/flask.svg';
import PaperPlaneRightIcon from '@icon/system/regular/paper-plane-right.svg';
import PencilSimpleIcon from '@icon/system/regular/pencil-simple.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import WrenchIcon from '@icon/system/regular/wrench.svg';
import { cn } from '@ui/utils/classname';
import { createSignal, For, type JSX, Match, Show, Switch } from 'solid-js';
import { createStore } from 'solid-js/store';
import { match } from 'ts-pattern';
import type { WorkshopCommand } from '../../queries/work/work';
import { Kugel } from '../kugel';
import { KeyDialog } from './key-dialog';
import {
  shortToolLabel,
  TRIGGERS,
  type Trigger,
  type WorkshopEntry,
  type WorkshopPage,
  type WorkshopTool,
} from './model/workshop';
import { WorkAlert } from './parts';
import { dateText, dateTimeText } from './time';

export type WorkshopProps = {
  page: WorkshopPage;
  /** The write running, if any (`<action><id>`). */
  running: string | null;
  error: string | null;
  act: (command: WorkshopCommand) => Promise<WorkshopEntry | null | undefined>;
  /** A client-side refusal (missing name, too short a task). */
  refuse: (message: string) => void;
};

export function triggerText(trigger: Trigger): string {
  return match(trigger)
    .with('auf-zuruf', () => t('workspaceWork.triggerOnCall'))
    .with('taeglich', () => t('workspaceWork.triggerDaily'))
    .with('bei-eingang', () => t('workspaceWork.triggerOnArrival'))
    .exhaustive();
}

function statusPill(entry: WorkshopEntry): { label: string; tone: string } {
  return match(entry.status)
    .with('entwurf', () => ({
      label: t('workspaceWork.workshopStatusDraft'),
      tone: 'ws-pill-muted',
    }))
    .with('zur-abnahme', () => ({
      label: t('workspaceWork.workshopStatusWaiting'),
      tone: 'ws-pill-info',
    }))
    .with('abgenommen', () => ({
      label: t('workspaceWork.workshopStatusAccepted'),
      tone: 'ws-pill-ok',
    }))
    .with('zurueckgegeben', () => ({
      label: t('workspaceWork.workshopStatusReturned'),
      tone: 'ws-pill-warn',
    }))
    .exhaustive();
}

const firstName = (name: string) => name.split(' ')[0] ?? name;

export function Workshop(props: WorkshopProps) {
  // `undefined` until the person chooses: then the page opens the form for
  // someone who may build and has nothing of their own yet.
  const [chosen, setChosen] = createSignal<
    WorkshopEntry | 'neu' | null | undefined
  >(undefined);
  const editing = () => {
    const choice = chosen();
    if (choice !== undefined) return choice;
    const hasOwn = props.page.eintraege.some(
      (entry) => entry.autor.id === props.page.ich
    );
    return !hasOwn && props.page.bauen ? 'neu' : null;
  };
  const own = () =>
    props.page.eintraege.filter(
      (entry) =>
        entry.autor.id === props.page.ich && entry.status !== 'abgenommen'
    );
  const toAccept = () =>
    props.page.eintraege.filter(
      (entry) =>
        entry.status === 'zur-abnahme' && entry.autor.id !== props.page.ich
    );
  const done = () =>
    props.page.eintraege.filter((entry) => entry.status === 'abgenommen');
  const busy = () => props.running !== null;

  return (
    <div class="space-y-6">
      <Show when={props.error}>
        {(message) => <WorkAlert message={message()} class="px-4 py-3" />}
      </Show>
      <Show when={!props.page.bauen && !props.page.abnehmen}>
        <p class="ws-card p-5 text-sm text-ws-muted">
          {t('workspaceWork.workshopViewOnly')}
        </p>
      </Show>

      <Show when={props.page.bauen}>
        <section aria-label={t('workspaceWork.workshopMineLabel')}>
          <div class="mb-3 flex items-center justify-between gap-3">
            <h2 class="flex items-center gap-2 font-semibold text-lg">
              <WrenchIcon class="size-[18px]" />
              {t('workspaceWork.workshopBench')}
            </h2>
            <Show when={editing() === null}>
              <button
                type="button"
                class="ws-btn ws-btn-primary"
                onClick={() => setChosen('neu')}
              >
                <SparkleIcon class="size-[15px]" />
                {t('workspaceWork.workshopBuildNew')}
              </button>
            </Show>
          </div>
          <Show when={editing()} keyed>
            {(entry) => (
              <EntryForm
                entry={entry === 'neu' ? null : entry}
                tools={props.page.werkzeuge}
                busy={busy()}
                cancel={() => setChosen(null)}
                refuse={props.refuse}
                save={async (command) => {
                  const saved = await props.act(command);
                  if (saved) setChosen(null);
                }}
              />
            )}
          </Show>
          <div class="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 @2xl:grid-cols-2">
            <For each={own()}>
              {(entry) => (
                <EntryCard entry={entry} tools={props.page.werkzeuge}>
                  <TrialRun
                    entry={entry}
                    running={props.running === `probelauf${entry.id}`}
                    start={(input) => {
                      props
                        .act({ tun: 'probelauf', id: entry.id, eingabe: input })
                        .catch(() => undefined);
                    }}
                  />
                  <div class="mt-3 flex flex-wrap gap-2">
                    <Switch>
                      <Match
                        when={
                          entry.status === 'entwurf' ||
                          entry.status === 'zurueckgegeben'
                        }
                      >
                        <button
                          type="button"
                          class="ws-btn ws-btn-primary"
                          disabled={!entry.test || busy()}
                          title={
                            entry.test
                              ? ''
                              : t('workspaceWork.workshopTestFirst')
                          }
                          onClick={() => {
                            props
                              .act({ tun: 'einreichen', id: entry.id })
                              .catch(() => undefined);
                          }}
                        >
                          <PaperPlaneRightIcon class="size-[15px]" />
                          {t('workspaceWork.workshopHandOver')}
                        </button>
                        <button
                          type="button"
                          class="ws-btn"
                          onClick={() => setChosen(entry)}
                        >
                          <PencilSimpleIcon class="size-[15px]" />
                          {t('workspaceWork.workshopEdit')}
                        </button>
                        <button
                          type="button"
                          class="ws-btn ws-btn-ghost"
                          aria-label={t('workspaceWork.workshopDelete')}
                          onClick={() => {
                            if (
                              window.confirm(
                                t('workspaceWork.workshopDeleteConfirm', {
                                  name: entry.name,
                                })
                              )
                            ) {
                              props
                                .act({ tun: 'loeschen', id: entry.id })
                                .catch(() => undefined);
                            }
                          }}
                        >
                          <TrashIcon class="size-[15px]" />
                        </button>
                      </Match>
                      <Match when={entry.status === 'zur-abnahme'}>
                        <button
                          type="button"
                          class="ws-btn"
                          onClick={() => {
                            props
                              .act({ tun: 'zurueckholen', id: entry.id })
                              .catch(() => undefined);
                          }}
                        >
                          <ArrowUUpLeftIcon class="size-[15px]" />
                          {t('workspaceWork.workshopFetchBack')}
                        </button>
                      </Match>
                    </Switch>
                  </div>
                </EntryCard>
              )}
            </For>
            <Show when={!own().length && !editing()}>
              <p class="text-sm text-ws-muted">
                {t('workspaceWork.workshopNothingYet')}
              </p>
            </Show>
          </div>
        </section>
      </Show>

      <Show when={props.page.abnehmen}>
        <section aria-label={t('workspaceWork.workshopToAccept')}>
          <h2 class="mb-3 flex items-center gap-2 font-semibold text-lg">
            <CheckCircleIcon class="size-[18px]" />
            {t('workspaceWork.workshopToAccept')}
            <Show when={toAccept().length}>
              <span class="ws-pill">{toAccept().length}</span>
            </Show>
          </h2>
          <Show
            when={
              !props.page.firma &&
              toAccept().some((entry) => entry.art === 'agent')
            }
          >
            <p class="mb-3 text-sm text-ws-muted">
              {t('workspaceWork.workshopNoCompanyHint')}
            </p>
          </Show>
          <div class="grid grid-cols-[minmax(0,1fr)] gap-3 @2xl:grid-cols-2">
            <For
              each={toAccept()}
              fallback={
                <p class="text-sm text-ws-muted">
                  {t('workspaceWork.workshopNothingWaiting')}
                </p>
              }
            >
              {(entry) => (
                <Acceptance
                  entry={entry}
                  tools={props.page.werkzeuge}
                  busy={busy()}
                  act={props.act}
                />
              )}
            </For>
          </div>
        </section>
      </Show>

      <section aria-label={t('workspaceWork.workshopSkillSet')}>
        <h2 class="mb-3 flex items-center gap-2 font-semibold text-lg">
          <RobotIcon class="size-[18px]" />
          {t('workspaceWork.workshopSkillSet')}
        </h2>
        <div class="grid grid-cols-[minmax(0,1fr)] gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
          <For
            each={done()}
            fallback={
              <p class="text-sm text-ws-muted">
                {t('workspaceWork.workshopNoneAccepted')}
              </p>
            }
          >
            {(entry) => (
              <div class="ws-card p-4">
                <div class="flex items-center gap-3">
                  <Kugel
                    size={34}
                    zustand={entry.art === 'agent' ? 'arbeitet' : 'ruhe'}
                    schein={false}
                  />
                  <div class="min-w-0">
                    <div class="truncate font-semibold">{entry.name}</div>
                    <div class="text-ws-muted text-xs">
                      {entry.art === 'agent'
                        ? t('workspaceWork.workshopAgentOfTeam', {
                            team: entry.team,
                            name: firstName(entry.autor.name),
                          })
                        : t('workspaceWork.workshopSkillBy', {
                            name: firstName(entry.autor.name),
                          })}
                    </div>
                  </div>
                </div>
                <p class="mt-2 line-clamp-3 text-sm text-ws-muted">
                  {entry.auftrag}
                </p>
                <Show when={entry.abnahme}>
                  {(acceptance) => (
                    <p class="mt-2 text-ws-muted text-xs">
                      {t('workspaceWork.workshopAcceptedBy', {
                        name: acceptance().wer.name,
                        date: dateText(acceptance().wann),
                      })}
                    </p>
                  )}
                </Show>
              </div>
            )}
          </For>
        </div>
      </section>
    </div>
  );
}

type FormState = {
  art: WorkshopEntry['art'];
  name: string;
  auftrag: string;
  ausloeser: Trigger;
  werkzeuge: string[];
  budgetEuro: number;
};

function EntryForm(props: {
  entry: WorkshopEntry | null;
  tools: WorkshopTool[];
  busy: boolean;
  cancel: () => void;
  refuse: (message: string) => void;
  save: (command: WorkshopCommand) => Promise<void>;
}) {
  const [form, setForm] = createStore<FormState>({
    art: props.entry?.art ?? 'agent',
    name: props.entry?.name ?? '',
    auftrag: props.entry?.auftrag ?? '',
    ausloeser: props.entry?.ausloeser ?? 'auf-zuruf',
    werkzeuge: [...(props.entry?.werkzeuge ?? [])],
    budgetEuro: props.entry?.budgetEuro ?? 20,
  });
  const toggle = (tool: string) =>
    setForm(
      'werkzeuge',
      form.werkzeuge.includes(tool)
        ? form.werkzeuge.filter((name) => name !== tool)
        : [...form.werkzeuge, tool]
    );
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (form.name.trim().length < 3) {
      props.refuse(t('workspaceWork.workshopNameTooShort'));
      return;
    }
    if (form.auftrag.trim().length < 15) {
      props.refuse(t('workspaceWork.workshopTaskTooShort'));
      return;
    }
    props
      .save({
        tun: 'speichern',
        ...(props.entry ? { id: props.entry.id } : {}),
        art: form.art,
        name: form.name,
        auftrag: form.auftrag,
        ausloeser: form.ausloeser,
        werkzeuge: [...form.werkzeuge],
        budgetEuro: form.budgetEuro,
      })
      .catch(() => undefined);
  };
  return (
    <form
      class="ws-card ws-glass-strong ws-fade-up grid grid-cols-[minmax(0,1fr)] gap-4 p-5 @lg:grid-cols-2"
      onSubmit={submit}
      aria-label={
        props.entry
          ? t('workspaceWork.workshopEditLabel', { name: props.entry.name })
          : t('workspaceWork.workshopNewLabel')
      }
    >
      <div
        class="flex w-fit gap-1 rounded-full bg-ws-glass-hi p-1 @lg:col-span-2"
        role="radiogroup"
        aria-label={t('workspaceWork.workshopKind')}
      >
        <For each={['agent', 'skill'] as const}>
          {(kind) => (
            <button
              type="button"
              role="radio"
              aria-checked={form.art === kind}
              onClick={() => setForm('art', kind)}
              class={cn(
                'rounded-full px-4 py-1.5 text-sm',
                form.art === kind
                  ? 'bg-ws-glass-strong font-semibold shadow-sm'
                  : 'text-ws-muted'
              )}
            >
              {kind === 'agent'
                ? t('workspaceWork.workshopKindAgent')
                : t('workspaceWork.workshopKindSkill')}
            </button>
          )}
        </For>
      </div>
      <label class="block">
        <span class="font-medium text-sm">
          {t('workspaceWork.workshopName')}
        </span>
        <input
          class="ws-input mt-1"
          value={form.name}
          onInput={(event) => setForm('name', event.currentTarget.value)}
          placeholder={t('workspaceWork.workshopNamePlaceholder')}
          maxLength={60}
          required
        />
      </label>
      <label class="block">
        <span class="font-medium text-sm">
          {t('workspaceWork.workshopWhen')}
        </span>
        <select
          class="ws-input mt-1"
          value={form.ausloeser}
          onChange={(event) => {
            const value = TRIGGERS.find(
              (trigger) => trigger === event.currentTarget.value
            );
            if (value) setForm('ausloeser', value);
          }}
        >
          <For each={TRIGGERS}>
            {(trigger) => (
              <option value={trigger}>{triggerText(trigger)}</option>
            )}
          </For>
        </select>
      </label>
      <label class="block @lg:col-span-2">
        <span class="font-medium text-sm">
          {t('workspaceWork.workshopWhat')}
        </span>
        <textarea
          class="ws-input mt-1 min-h-24"
          value={form.auftrag}
          onInput={(event) => setForm('auftrag', event.currentTarget.value)}
          placeholder={t('workspaceWork.workshopWhatPlaceholder')}
          maxLength={2000}
          required
        />
      </label>
      <fieldset class="@lg:col-span-2">
        <legend class="font-medium text-sm">
          {t('workspaceWork.workshopData')}{' '}
          <span class="font-normal text-ws-muted">
            {t('workspaceWork.workshopDataHint')}
          </span>
        </legend>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <For each={props.tools}>
            {(tool) => (
              <button
                type="button"
                onClick={() => toggle(tool.name)}
                aria-pressed={form.werkzeuge.includes(tool.name)}
                class={cn(
                  'ws-pill',
                  !form.werkzeuge.includes(tool.name) && 'ws-pill-muted'
                )}
                title={tool.text}
              >
                {shortToolLabel(tool.text)}
              </button>
            )}
          </For>
        </div>
      </fieldset>
      <Show when={form.art === 'agent'}>
        <label class="block">
          <span class="font-medium text-sm">
            {t('workspaceWork.workshopBudget', { euro: form.budgetEuro })}
          </span>
          <input
            type="range"
            min={5}
            max={200}
            step={5}
            value={form.budgetEuro}
            onInput={(event) =>
              setForm('budgetEuro', Number(event.currentTarget.value))
            }
            class="mt-2 w-full accent-ws-accent"
            aria-label={t('workspaceWork.workshopBudgetLabel')}
          />
        </label>
      </Show>
      <div class="flex items-end justify-end gap-2 @lg:col-span-2">
        <button
          type="button"
          class="ws-btn ws-btn-ghost"
          onClick={props.cancel}
        >
          {t('workspaceWork.cancel')}
        </button>
        <button
          type="submit"
          class="ws-btn ws-btn-primary"
          disabled={props.busy}
        >
          {props.entry
            ? t('workspaceWork.save')
            : t('workspaceWork.workshopCreateDraft')}
        </button>
      </div>
    </form>
  );
}

function EntryCard(props: {
  entry: WorkshopEntry;
  tools: WorkshopTool[];
  children?: JSX.Element;
}) {
  const pill = () => statusPill(props.entry);
  const toolName = (name: string) =>
    shortToolLabel(
      props.tools.find((tool) => tool.name === name)?.text ?? name
    );
  const returnNote = () =>
    props.entry.status === 'zurueckgegeben'
      ? props.entry.verlauf.at(-1)?.notiz
      : undefined;
  return (
    <article class="ws-card p-4" aria-label={props.entry.name}>
      <div class="flex items-start gap-3">
        <Kugel
          size={34}
          zustand={props.entry.status === 'abgenommen' ? 'arbeitet' : 'ruhe'}
          schein={false}
        />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="font-semibold">{props.entry.name}</h3>
            <span class={cn('ws-pill !text-[11px]', pill().tone)}>
              {pill().label}
            </span>
          </div>
          <div class="text-ws-muted text-xs">
            {props.entry.art === 'agent'
              ? t('workspaceWork.workshopAgentBudget', {
                  euro: props.entry.budgetEuro,
                })
              : t('workspaceWork.workshopSkill')}{' '}
            · {triggerText(props.entry.ausloeser)} ·{' '}
            {t('workspaceWork.workshopFrom', { name: props.entry.autor.name })}
          </div>
        </div>
      </div>
      <p class="mt-2 text-sm">{props.entry.auftrag}</p>
      <Show when={props.entry.werkzeuge.length}>
        <div class="mt-2 flex flex-wrap gap-1">
          <For each={props.entry.werkzeuge}>
            {(tool) => (
              <span class="ws-pill ws-pill-muted !text-[10.5px]">
                {toolName(tool)}
              </span>
            )}
          </For>
        </div>
      </Show>
      <Show when={returnNote()}>
        {(note) => (
          <p class="mt-2 rounded-lg bg-ws-warn-soft px-3 py-2 text-sm">
            {t('workspaceWork.workshopReturnedNote', { note: note() })}
          </p>
        )}
      </Show>
      {props.children}
    </article>
  );
}

function TrialRun(props: {
  entry: WorkshopEntry;
  running: boolean;
  start: (input: string) => void;
}) {
  const [input, setInput] = createSignal('');
  const open = () =>
    props.entry.status === 'entwurf' || props.entry.status === 'zurueckgegeben';
  return (
    <div class="mt-3 rounded-xl bg-ws-glass-hi p-3">
      <div class="flex items-center gap-2 font-medium text-sm">
        <FlaskIcon class="size-[15px]" />
        {t('workspaceWork.workshopTrialRun')}
        <Show when={props.entry.test}>
          {(test) => (
            <span class="font-normal text-ws-muted text-xs">
              · {dateTimeText(test().wann)}
            </span>
          )}
        </Show>
      </div>
      <Show when={props.entry.test}>
        {(test) => (
          <pre class="mt-2 whitespace-pre-wrap font-sans text-sm text-ws-muted">
            {test().ergebnis}
          </pre>
        )}
      </Show>
      <Show when={open()}>
        <form
          class="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            props.start(input());
          }}
        >
          <input
            class="ws-input flex-1"
            value={input()}
            onInput={(event) => setInput(event.currentTarget.value)}
            placeholder={t('workspaceWork.workshopTrialPlaceholder')}
            aria-label={t('workspaceWork.workshopTrialLabel')}
            maxLength={600}
          />
          <button type="submit" class="ws-btn" disabled={props.running}>
            <PlayIcon class="size-3.5" />
            {props.running
              ? t('workspaceWork.workshopTrialRunning')
              : props.entry.test
                ? t('workspaceWork.workshopTrialAgain')
                : t('workspaceWork.workshopTrialTest')}
          </button>
        </form>
      </Show>
    </div>
  );
}

function Acceptance(props: {
  entry: WorkshopEntry;
  tools: WorkshopTool[];
  busy: boolean;
  act: WorkshopProps['act'];
}) {
  const [note, setNote] = createSignal('');
  const [asking, setAsking] = createSignal(false);
  return (
    <EntryCard entry={props.entry} tools={props.tools}>
      <Show when={props.entry.test}>
        {(test) => (
          <div class="mt-3 rounded-xl bg-ws-glass-hi p-3 text-sm">
            <div class="font-medium">
              {t('workspaceWork.workshopTrialBy', {
                name: firstName(props.entry.autor.name),
              })}
            </div>
            <pre class="mt-1 whitespace-pre-wrap font-sans text-ws-muted">
              {test().ergebnis}
            </pre>
          </div>
        )}
      </Show>
      <input
        class="ws-input mt-3"
        value={note()}
        onInput={(event) => setNote(event.currentTarget.value)}
        placeholder={t('workspaceWork.workshopNotePlaceholder')}
        aria-label={t('workspaceWork.workshopNoteLabel')}
        maxLength={500}
      />
      <div class="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          class="ws-btn ws-btn-primary"
          disabled={props.busy}
          onClick={() => setAsking(true)}
        >
          <CheckCircleIcon class="size-[15px]" />
          {t('workspaceWork.workshopAccept')}
        </button>
        <button
          type="button"
          class="ws-btn"
          disabled={props.busy || !note().trim()}
          onClick={() => {
            props
              .act({ tun: 'zurueckgeben', id: props.entry.id, notiz: note() })
              .catch(() => undefined);
          }}
        >
          <ArrowUUpLeftIcon class="size-[15px]" />
          {t('workspaceWork.workshopReturn')}
        </button>
      </div>
      <Show when={asking()}>
        <KeyDialog
          title={t('workspaceWork.workshopAcceptTitle', {
            name: props.entry.name,
          })}
          onClose={() => setAsking(false)}
          onDone={(how) => {
            setAsking(false);
            props
              .act({
                tun: 'abnehmen',
                id: props.entry.id,
                notiz: note(),
                wie: how,
              })
              .catch(() => undefined);
          }}
        />
      </Show>
    </EntryCard>
  );
}
