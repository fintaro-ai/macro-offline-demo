/**
 * Delivery notes: take a photo (or try an example), the assistant reads it,
 * matches it against the order and shows what is missing or extra; a person
 * checks, corrects and books the goods receipt.
 */
import { formatLocale, t } from '@app/lib/i18n';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import ClipboardIcon from '@icon/system/regular/clipboard.svg';
import CubeIcon from '@icon/system/regular/cube.svg';
import FileTextIcon from '@icon/system/regular/file-text.svg';
import FloppyDiskIcon from '@icon/system/regular/floppy-disk.svg';
import ImageIcon from '@icon/system/regular/image.svg';
import PlusIcon from '@icon/system/regular/plus.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import { cn } from '@ui/utils/classname';
import { createSignal, For, Index, type JSX, Show } from 'solid-js';
import { createStore, unwrap } from 'solid-js/store';
import { match } from 'ts-pattern';
import type { DeliveryNoteCommand } from '../../queries/work/work';
import {
  type DeliveryNote,
  type DeliveryNotesState,
  type Deviation,
  inquiryText,
  matchNote,
  type NoteHead,
  type NotePosition,
  type PurchaseOrder,
} from './model/delivery-notes';
import { WorkAlert } from './parts';

export type DeliveryNotesProps = {
  state: DeliveryNotesState;
  /** The assistant's name (the wordmark), who reads the notes. */
  assistant: string;
  /** The write running, if any: `foto`, `hand`, an example id, `speichern`, `buchen`. */
  running: string | null;
  error: string | null;
  /** Open the form by hand (after a photo the assistant could not read). */
  byHand: boolean;
  setByHand: (open: boolean) => void;
  selected: string | null;
  select: (id: string) => void;
  send: (command: DeliveryNoteCommand, running: string) => void;
  /** A picture chosen on the device, shrunk to a JPEG data URL. */
  photo: (file: File) => void;
};

type Note = DeliveryNotesState['liste'][number];

/** A `YYYY-MM-DD` date in the interface language (`18.11.2026` in German). */
function dateDisplay(date: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!parts) return date;
  const [, year, month, day] = parts;
  return new Intl.DateTimeFormat(formatLocale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(Number(year), Number(month) - 1, Number(day)));
}

function statusPill(note: DeliveryNote): { label: string; tone: string } {
  return match(note.status)
    .with('erfasst', () => ({
      label: t('workspaceWork.notesStatusToCheck'),
      tone: 'ws-pill-warn',
    }))
    .with('gebucht', () => ({
      label: t('workspaceWork.notesStatusBooked'),
      tone: 'ws-pill-ok',
    }))
    .with('rueckfrage', () => ({
      label: t('workspaceWork.notesStatusInquiry'),
      tone: 'ws-pill-info',
    }))
    .exhaustive();
}

function deviationText(deviation: Deviation): string {
  return match(deviation)
    .with('ok', () => t('workspaceWork.notesMatchOk'))
    .with('zu-wenig', () => t('workspaceWork.notesMatchTooFew'))
    .with('zu-viel', () => t('workspaceWork.notesMatchTooMany'))
    .with('nicht-bestellt', () => t('workspaceWork.notesMatchNotOrdered'))
    .with('fehlt', () => t('workspaceWork.notesMatchMissing'))
    .exhaustive();
}

export function DeliveryNotes(props: DeliveryNotesProps) {
  let fileInput: HTMLInputElement | undefined;
  const selectedNote = () =>
    props.state.liste.find((note) => note.id === props.selected);
  const busy = () => props.running !== null;
  return (
    <div class="grid grid-cols-[minmax(0,1fr)] gap-5 @2xl:grid-cols-[300px_minmax(0,1fr)]">
      <div class="space-y-4">
        <section class="ws-card p-4" aria-label={t('workspaceWork.notesNew')}>
          <h2 class="font-semibold">{t('workspaceWork.notesNew')}</h2>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            class="hidden"
            aria-label={t('workspaceWork.notesPhotoLabel')}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) props.photo(file);
            }}
          />
          <button
            type="button"
            class="ws-btn ws-btn-primary mt-3 w-full justify-center"
            disabled={!props.state.kiLesen || busy()}
            onClick={() => fileInput?.click()}
          >
            <ImageIcon class="size-4" />
            {props.running === 'foto'
              ? t('workspaceWork.notesReading', { name: props.assistant })
              : t('workspaceWork.notesTakePhoto')}
          </button>
          <Show when={!props.state.kiLesen}>
            <p class="mt-2 text-ws-muted text-xs">
              {t('workspaceWork.notesNoVision')}
            </p>
          </Show>
          <div class="ws-eyebrow mt-4 !text-[10px]">
            {t('workspaceWork.notesTryExample')}
          </div>
          <div class="mt-1.5 grid grid-cols-2 gap-2">
            <For each={props.state.beispiele}>
              {(example) => (
                <button
                  type="button"
                  class="group rounded-xl border border-ws-line bg-ws-glass-hi p-1.5 text-left transition hover:border-ws-accent disabled:opacity-50"
                  disabled={busy()}
                  onClick={() =>
                    props.send({ tun: 'beispiel', id: example.id }, example.id)
                  }
                  aria-label={t('workspaceWork.notesExampleLabel', {
                    title: example.titel,
                  })}
                >
                  <img
                    src={example.bild}
                    alt=""
                    class="aspect-[3/4] w-full rounded-lg object-cover object-top"
                  />
                  <span class="mt-1 block font-medium text-[11px] leading-tight">
                    {props.running === example.id
                      ? t('workspaceWork.notesReading', {
                          name: props.assistant,
                        })
                      : example.titel}
                  </span>
                </button>
              )}
            </For>
          </div>
          <button
            type="button"
            class="ws-btn ws-btn-ghost mt-3 w-full justify-center"
            onClick={() => props.setByHand(!props.byHand)}
            aria-expanded={props.byHand}
          >
            <FileTextIcon class="size-[15px]" />
            {t('workspaceWork.notesByHand')}
          </button>
          <Show when={props.byHand}>
            <ByHand
              orders={props.state.bestellungen}
              running={props.running === 'hand'}
              create={(data) =>
                props.send({ tun: 'hand', daten: data }, 'hand')
              }
            />
          </Show>
          <Show when={props.error}>
            {(message) => <WorkAlert message={message()} class="mt-3" />}
          </Show>
        </section>

        <section
          class="ws-card p-2"
          aria-label={t('workspaceWork.notesCapturedLabel')}
        >
          <div class="ws-eyebrow px-2 pt-2 pb-1 !text-[10px]">
            {t('workspaceWork.notesCaptured', {
              count: props.state.liste.length,
            })}
          </div>
          <Show when={!props.state.liste.length}>
            <p class="px-2 pb-3 text-sm text-ws-muted">
              {t('workspaceWork.notesNone')}
            </p>
          </Show>
          <For each={props.state.liste}>
            {(note) => (
              <button
                type="button"
                onClick={() => props.select(note.id)}
                class={cn(
                  'flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition',
                  props.selected === note.id
                    ? 'bg-ws-glass-strong shadow-[0_2px_10px_rgba(31,38,60,.10)]'
                    : 'hover:bg-ws-glass-hi'
                )}
              >
                <CubeIcon class="mt-0.5 size-4 shrink-0 text-ws-muted" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium text-sm">
                    {note.lieferant || t('workspaceWork.notesUnknownSupplier')}
                  </span>
                  <span class="block truncate text-ws-muted text-xs">
                    {note.nummer || t('workspaceWork.notesNoNumber')} ·{' '}
                    {dateDisplay(note.datum)}
                  </span>
                </span>
                <span
                  class={cn(
                    'ws-pill shrink-0 !text-[10.5px]',
                    statusPill(note).tone
                  )}
                >
                  {note.status === 'erfasst' && note.abgleich.abweichungen
                    ? t('workspaceWork.notesDeviationsShort', {
                        count: note.abgleich.abweichungen,
                      })
                    : statusPill(note).label}
                </span>
              </button>
            )}
          </For>
        </section>
      </div>

      <Show
        when={selectedNote()}
        keyed
        fallback={
          <div class="ws-card grid min-h-[320px] place-items-center p-6 text-center text-sm text-ws-muted">
            {t('workspaceWork.notesPickOne')}
          </div>
        }
      >
        {(note) => (
          <Detail
            note={note}
            assistant={props.assistant}
            orders={props.state.bestellungen}
            running={props.running}
            send={props.send}
          />
        )}
      </Show>
    </div>
  );
}

function head(note: NoteHead): NoteHead {
  return {
    lieferant: note.lieferant,
    nummer: note.nummer,
    datum: note.datum,
    bestellnummer: note.bestellnummer,
    positionen: note.positionen.map((position) => ({ ...position })),
  };
}

function Detail(props: {
  note: Note;
  assistant: string;
  orders: PurchaseOrder[];
  running: string | null;
  send: DeliveryNotesProps['send'];
}) {
  const [draft, setDraft] = createStore<NoteHead>(head(props.note));
  const [copied, setCopied] = createSignal(false);
  const open = () => props.note.status === 'erfasst';
  const changed = () =>
    JSON.stringify(head(draft)) !== JSON.stringify(head(props.note));
  const result = () => matchNote(draft, props.orders);
  const setPosition = (
    index: number,
    field: keyof NotePosition,
    value: string
  ) =>
    setDraft('positionen', index, (position) => ({
      ...position,
      [field]:
        field === 'menge'
          ? Math.max(0, Number(value.replace(',', '.')) || 0)
          : value,
    }));
  const inquiry = () =>
    props.note.rueckfrage?.text ??
    (result().abweichungen ? inquiryText(draft, props.orders) : '');
  const readBy = () =>
    match(props.note.gelesenVon)
      .with('ki', () =>
        t('workspaceWork.notesReadByAssistant', { name: props.assistant })
      )
      .with('beispiel', () =>
        t('workspaceWork.notesReadExample', { name: props.assistant })
      )
      .with('hand', () => t('workspaceWork.notesReadByHand'))
      .exhaustive();
  const matchPill = () => {
    if (!result().bestellung) {
      return { label: t('workspaceWork.notesNoOrder'), tone: 'ws-pill-muted' };
    }
    if (result().abweichungen) {
      return {
        label: t('workspaceWork.notesDeviations', {
          count: result().abweichungen,
        }),
        tone: 'ws-pill-warn',
      };
    }
    return { label: t('workspaceWork.notesAllAsOrdered'), tone: 'ws-pill-ok' };
  };

  return (
    <section
      class="ws-card p-5"
      aria-label={t('workspaceWork.notesNoteLabel', {
        number: props.note.nummer,
      })}
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="ws-eyebrow !text-[10px]">{readBy()}</div>
          <h2 class="mt-0.5 font-semibold text-lg">
            {props.note.lieferant || t('workspaceWork.notesNote')}
          </h2>
          <p class="text-ws-muted text-xs">
            {props.note.gebucht
              ? t('workspaceWork.notesCapturedAndBooked', {
                  name: props.note.erfasst.wer,
                  booker: props.note.gebucht.wer,
                })
              : t('workspaceWork.notesCapturedBy', {
                  name: props.note.erfasst.wer,
                })}
          </p>
        </div>
        <div class="flex items-start gap-3">
          <span class={cn('ws-pill', statusPill(props.note).tone)}>
            {statusPill(props.note).label}
          </span>
          <Show when={props.note.bild}>
            {(picture) => (
              <a
                href={picture()}
                target="_blank"
                rel="noreferrer"
                class="block shrink-0"
                title={t('workspaceWork.notesOpenPicture')}
              >
                <img
                  src={picture()}
                  alt={t('workspaceWork.notesPictureAlt', {
                    number: props.note.nummer,
                  })}
                  class="h-24 w-[72px] rounded-lg border border-ws-line object-cover object-top shadow-sm transition hover:scale-[1.03]"
                />
              </a>
            )}
          </Show>
        </div>
      </div>

      <div class="mt-4 min-w-0 space-y-4">
        <div class="grid gap-3 @xl:grid-cols-2">
          <Field
            label={t('workspaceWork.notesSupplier')}
            value={draft.lieferant}
            change={(value) => setDraft('lieferant', value)}
            open={open()}
          />
          <Field
            label={t('workspaceWork.notesNumber')}
            value={draft.nummer}
            change={(value) => setDraft('nummer', value)}
            open={open()}
          />
          <DateField
            label={t('workspaceWork.notesDate')}
            value={draft.datum}
            change={(value) => setDraft('datum', value)}
            open={open()}
          />
          <label class="block text-sm">
            <span class="text-ws-muted">{t('workspaceWork.notesOrder')}</span>
            <Show
              when={open()}
              fallback={
                <span class="mt-1 block font-medium">
                  {draft.bestellnummer}
                </span>
              }
            >
              <select
                class="ws-input mt-1"
                value={draft.bestellnummer}
                onChange={(event) =>
                  setDraft('bestellnummer', event.currentTarget.value)
                }
              >
                <Show when={!result().bestellung}>
                  <option value={draft.bestellnummer}>
                    {draft.bestellnummer
                      ? t('workspaceWork.notesOrderNotFound', {
                          number: draft.bestellnummer,
                        })
                      : t('workspaceWork.notesPleaseChoose')}
                  </option>
                </Show>
                <For each={props.orders}>
                  {(order) => (
                    <option value={order.nummer}>
                      {order.nummer} · {order.lieferant}
                    </option>
                  )}
                </For>
              </select>
            </Show>
          </label>
        </div>

        <div>
          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-sm">
              {t('workspaceWork.notesMatchTitle')}
            </h3>
            <span class={cn('ws-pill !text-[11px]', matchPill().tone)}>
              {matchPill().label}
            </span>
          </div>
          <div class="mt-2 overflow-x-auto">
            <table class="w-full min-w-[560px] text-sm">
              <thead>
                <tr class="text-left text-ws-muted text-xs">
                  <th class="py-1.5 pr-2 font-medium">
                    {t('workspaceWork.notesArticle')}
                  </th>
                  <th class="py-1.5 pr-2 font-medium">
                    {t('workspaceWork.notesDescription')}
                  </th>
                  <th class="py-1.5 pr-2 text-right font-medium">
                    {t('workspaceWork.notesOrdered')}
                  </th>
                  <th class="py-1.5 pr-2 text-right font-medium">
                    {t('workspaceWork.notesDelivered')}
                  </th>
                  <th class="py-1.5 pr-2 font-medium">
                    {t('workspaceWork.notesUnit')}
                  </th>
                  <th class="py-1.5 font-medium">
                    {t('workspaceWork.notesResult')}
                  </th>
                  <Show when={open()}>
                    <th class="w-8" />
                  </Show>
                </tr>
              </thead>
              <tbody>
                <Index each={result().zeilen}>
                  {(row) => {
                    const index = () =>
                      draft.positionen.findIndex(
                        (position) => position.artikel === row().artikel
                      );
                    const editable = () => open() && index() >= 0;
                    return (
                      <tr
                        class={cn(
                          'border-ws-line border-t',
                          row().art !== 'ok' && 'bg-ws-warn-soft/40'
                        )}
                      >
                        <td class="py-1.5 pr-2 font-mono text-xs">
                          <Show when={editable()} fallback={row().artikel}>
                            <input
                              class="ws-input !px-2 !py-1 font-mono !text-xs"
                              value={draft.positionen[index()]?.artikel ?? ''}
                              onChange={(event) =>
                                setPosition(
                                  index(),
                                  'artikel',
                                  event.currentTarget.value
                                )
                              }
                              aria-label={t('workspaceWork.notesArticleNumber')}
                            />
                          </Show>
                        </td>
                        <td class="py-1.5 pr-2">
                          <Show when={editable()} fallback={row().bezeichnung}>
                            <input
                              class="ws-input !px-2 !py-1 !text-sm"
                              value={
                                draft.positionen[index()]?.bezeichnung ?? ''
                              }
                              onInput={(event) =>
                                setPosition(
                                  index(),
                                  'bezeichnung',
                                  event.currentTarget.value
                                )
                              }
                              aria-label={t('workspaceWork.notesDescription')}
                            />
                          </Show>
                        </td>
                        <td class="py-1.5 pr-2 text-right text-ws-muted tabular-nums">
                          {row().art === 'nicht-bestellt'
                            ? '–'
                            : row().bestellt}
                        </td>
                        <td class="py-1.5 pr-2 text-right tabular-nums">
                          <Show when={editable()} fallback={row().geliefert}>
                            <input
                              class="ws-input w-20 !px-2 !py-1 text-right !text-sm"
                              inputMode="decimal"
                              value={String(
                                draft.positionen[index()]?.menge ?? 0
                              )}
                              onInput={(event) =>
                                setPosition(
                                  index(),
                                  'menge',
                                  event.currentTarget.value
                                )
                              }
                              aria-label={t('workspaceWork.notesAmountLabel', {
                                name: row().bezeichnung,
                              })}
                            />
                          </Show>
                        </td>
                        <td class="py-1.5 pr-2 text-ws-muted">
                          {row().einheit}
                        </td>
                        <td
                          class={cn(
                            'py-1.5 font-medium',
                            row().art === 'ok' ? 'text-ws-ok' : 'text-ws-warn'
                          )}
                        >
                          {deviationText(row().art)}
                        </td>
                        <Show when={open()}>
                          <td>
                            <Show when={index() >= 0}>
                              <button
                                type="button"
                                class="rounded p-1 text-ws-muted hover:text-ws-warn"
                                onClick={() =>
                                  setDraft(
                                    'positionen',
                                    draft.positionen.filter(
                                      (_, at) => at !== index()
                                    )
                                  )
                                }
                                aria-label={t(
                                  'workspaceWork.notesRemovePosition',
                                  {
                                    article: row().artikel,
                                  }
                                )}
                              >
                                <TrashIcon class="size-3.5" />
                              </button>
                            </Show>
                          </td>
                        </Show>
                      </tr>
                    );
                  }}
                </Index>
              </tbody>
            </table>
          </div>
          <Show when={open()}>
            <button
              type="button"
              class="ws-btn ws-btn-ghost mt-2 !px-2 text-sm"
              onClick={() =>
                setDraft('positionen', [
                  ...draft.positionen,
                  { artikel: '', bezeichnung: '', menge: 1, einheit: 'Stk' },
                ])
              }
            >
              <PlusIcon class="size-3.5" />
              {t('workspaceWork.notesPosition')}
            </button>
          </Show>
        </div>

        <Show
          when={open()}
          fallback={
            <p class="rounded-xl bg-ws-ok-soft px-3 py-2 text-sm text-ws-ok">
              {props.note.gebucht?.teilweise
                ? t('workspaceWork.notesBookedPartly', {
                    name: props.note.gebucht?.wer ?? '',
                  })
                : t('workspaceWork.notesBookedBy', {
                    name: props.note.gebucht?.wer ?? '',
                  })}
            </p>
          }
        >
          <div class="flex flex-wrap items-center gap-2 border-ws-line border-t pt-4">
            <button
              type="button"
              class="ws-btn"
              disabled={!changed() || Boolean(props.running)}
              onClick={() =>
                props.send(
                  {
                    tun: 'speichern',
                    id: props.note.id,
                    daten: structuredClone(unwrap(draft)),
                  },
                  'speichern'
                )
              }
            >
              <FloppyDiskIcon class="size-[15px]" />
              {props.running === 'speichern'
                ? t('workspaceWork.notesSaving')
                : t('workspaceWork.notesSaveCorrection')}
            </button>
            <button
              type="button"
              class="ws-btn ws-btn-primary"
              disabled={
                changed() || !result().bestellung || Boolean(props.running)
              }
              title={changed() ? t('workspaceWork.notesSaveFirst') : undefined}
              onClick={() =>
                props.send({ tun: 'buchen', id: props.note.id }, 'buchen')
              }
            >
              <CheckIcon class="size-[15px]" />
              {props.running === 'buchen'
                ? t('workspaceWork.notesBooking')
                : result().abweichungen
                  ? t('workspaceWork.notesBookWithInquiry')
                  : t('workspaceWork.notesBook')}
            </button>
            <span class="text-ws-muted text-xs">
              {changed()
                ? t('workspaceWork.notesUnsaved')
                : t('workspaceWork.notesBookHint')}
            </span>
          </div>
        </Show>

        <Show
          when={
            inquiry() &&
            (props.note.status === 'rueckfrage' ||
              (open() && result().abweichungen > 0))
          }
        >
          <div class="rounded-2xl bg-ws-glass-hi p-3">
            <div class="flex items-center justify-between">
              <h3 class="font-semibold text-sm">
                {props.note.status === 'rueckfrage'
                  ? t('workspaceWork.notesInquiry')
                  : t('workspaceWork.notesInquiryPreview')}
              </h3>
              <button
                type="button"
                class="ws-btn ws-btn-ghost !px-2 text-xs"
                onClick={() => {
                  navigator.clipboard
                    .writeText(inquiry())
                    .then(() => setCopied(true))
                    .catch(() => undefined);
                }}
              >
                <ClipboardIcon class="size-3.5" />
                {copied()
                  ? t('workspaceWork.notesCopied')
                  : t('workspaceWork.notesCopy')}
              </button>
            </div>
            <pre class="mt-2 whitespace-pre-wrap font-sans text-[13px] text-ws-ink leading-relaxed">
              {inquiry()}
            </pre>
          </div>
        </Show>
      </div>
    </section>
  );
}

function Field(props: {
  label: string;
  value: string;
  change: (value: string) => void;
  open: boolean;
}): JSX.Element {
  return (
    <label class="block text-sm">
      <span class="text-ws-muted">{props.label}</span>
      <Show
        when={props.open}
        fallback={<span class="mt-1 block font-medium">{props.value}</span>}
      >
        <input
          class="ws-input mt-1"
          value={props.value}
          onInput={(event) => props.change(event.currentTarget.value)}
        />
      </Show>
    </label>
  );
}

/** Opens the device's date picker where the browser offers it from script. */
function openPicker(input: HTMLInputElement): void {
  if (!('showPicker' in input)) return;
  try {
    input.showPicker();
  } catch {
    // Refused (no user activation, a cross-origin frame): the field still takes typing.
  }
}

/**
 * A date written in the interface language. A native date field writes the
 * browser's language instead, so it lies invisible over the written date and
 * only opens the device's date picker.
 */
function DateField(props: {
  label: string;
  value: string;
  change: (value: string) => void;
  open: boolean;
}): JSX.Element {
  return (
    <label class="block text-sm">
      <span class="text-ws-muted">{props.label}</span>
      <Show
        when={props.open}
        fallback={
          <span class="mt-1 block font-medium">{dateDisplay(props.value)}</span>
        }
      >
        <span class="ws-input relative mt-1 flex items-center justify-between">
          <span aria-hidden="true">{dateDisplay(props.value)}</span>
          <CalendarIcon class="size-4 text-ws-muted" aria-hidden="true" />
          <input
            class="absolute inset-0 opacity-0"
            type="date"
            value={props.value}
            onClick={(event) => openPicker(event.currentTarget)}
            onInput={(event) => props.change(event.currentTarget.value)}
          />
        </span>
      </Show>
    </label>
  );
}

function ByHand(props: {
  orders: PurchaseOrder[];
  running: boolean;
  create: (data: NoteHead) => void;
}) {
  const [orderNumber, setOrderNumber] = createSignal(
    props.orders[0]?.nummer ?? ''
  );
  const [noteNumber, setNoteNumber] = createSignal('');
  const order = () => props.orders.find((x) => x.nummer === orderNumber());
  return (
    <form
      class="mt-2 space-y-2 rounded-xl bg-ws-glass-hi p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const chosen = order();
        if (!chosen) return;
        props.create({
          lieferant: chosen.lieferant,
          nummer: noteNumber(),
          datum: new Date().toISOString().slice(0, 10),
          bestellnummer: chosen.nummer,
          positionen: chosen.positionen.map((position) => ({ ...position })),
        });
      }}
    >
      <label class="block text-sm">
        <span class="text-ws-muted">{t('workspaceWork.notesWhichOrder')}</span>
        <select
          class="ws-input mt-1"
          value={orderNumber()}
          onChange={(event) => setOrderNumber(event.currentTarget.value)}
        >
          <For each={props.orders}>
            {(x) => (
              <option value={x.nummer}>
                {x.nummer} · {x.lieferant}
              </option>
            )}
          </For>
        </select>
      </label>
      <label class="block text-sm">
        <span class="text-ws-muted">{t('workspaceWork.notesNumber')}</span>
        <input
          class="ws-input mt-1"
          value={noteNumber()}
          onInput={(event) => setNoteNumber(event.currentTarget.value)}
          required
          maxLength={40}
        />
      </label>
      <p class="text-ws-muted text-xs">{t('workspaceWork.notesByHandHint')}</p>
      <button
        type="submit"
        class="ws-btn ws-btn-primary w-full justify-center"
        disabled={props.running || !noteNumber().trim()}
      >
        {props.running
          ? t('workspaceWork.notesCreating')
          : t('workspaceWork.notesCreate')}
      </button>
    </form>
  );
}
