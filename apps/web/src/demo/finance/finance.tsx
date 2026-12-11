import Chart from '@phosphor/chart-donut.svg';
import Receipt from '@phosphor/receipt.svg';
import Plugs from '@phosphor/plugs-connected.svg';
import Pulse from '@phosphor/pulse.svg';
import Calendar from '@phosphor/calendar-blank.svg';
import Arrow from '@phosphor/arrow-right.svg';
import Next from '@phosphor/caret-right.svg';
import Check from '@phosphor/check-circle.svg';
import Close from '@phosphor/x.svg';
import Download from '@phosphor/download-simple.svg';
import Find from '@phosphor/magnifying-glass.svg';
import {
  createMemo,
  createSignal,
  createEffect,
  on,
  onCleanup,
  For,
  Show,
  Switch,
  Match,
} from 'solid-js';
import { Dynamic } from 'solid-js/web';
import type { DemoStore } from '../store/store';
import {
  bookings,
  decide,
  exportCsv,
  quarters,
  required,
  retrieve,
  setAccess,
  sourceName,
  sources,
  summarize,
  unresolved,
  type Booking,
  type Decision,
  type Ledger,
  type Source,
} from './ledger';
import { financeKey, followUp, openTask, readLedger } from './workspace';
import { defaults, filters, type Page, views } from './search';
import { presentation } from './presentation';
import './finance.css';

const icons = {
  overview: Chart,
  bookings: Receipt,
  sources: Plugs,
  activity: Pulse,
  quarter: Calendar,
};
const segments = ['matched', 'partial', 'multiple', 'missing'] as const;

export function Finance(props: {
  store: DemoStore;
  params: Page;
  change: (patch: Partial<Page>) => void;
  visitTask: (id: string) => void;
}) {
  const { tr, amount, date, stamp, titles, labels, accessLabel } = presentation(props.store.locale);
  const section = createMemo(() => props.params.section);
  const q = createMemo(() => props.params.quarter);
  const [query, search] = createSignal('');
  const [message, notify] = createSignal('');
  const [saving, setSaving] = createSignal(false);
  let sequence = 0;
  function persist(notice: string) {
    const current = ++sequence;
    const page = q();
    setSaving(true);
    notify(tr('Wird gespeichert …', 'Saving …'));
    void props.store.flush().then(() => {
      if (current !== sequence) return;
      setSaving(false);
      if (page === q()) notify(notice);
    });
  }
  const [revision, update] = createSignal(0);
  const [confirm, prompt] = createSignal(false);
  const [selected, selectReceipt] = createSignal('');
  let scroller: HTMLDivElement | undefined;
  let dialog: HTMLDialogElement | undefined;
  onCleanup(
    props.store.on((change) => {
      if (
        change.table === 'session' ||
        change.table.startsWith('tpd_') ||
        change.table === 'team_members' ||
        change.id === financeKey(props.store, q())
      )
        update((n) => n + 1);
    })
  );
  const data = createMemo(() => {
    revision();
    return readLedger(props.store, q());
  });
  const rows = createMemo(() => bookings(q(), data()));
  const totals = createMemo(() => summarize(rows()));
  const openRows = () => rows().filter(unresolved);
  const task = (row: Booking) => {
    revision();
    return openTask(props.store, data(), row.id);
  };
  const tasks = () => rows().filter((row) => task(row));
  const problems = () => sources.filter((s) => data().access[s] !== 'ready');
  const detail = () => rows().find((row) => row.id === props.params.booking);
  const currentSource = createMemo(() => props.params.source || undefined);
  const bookingId = createMemo(() => props.params.booking);
  const visible = createMemo(() =>
    rows().filter((row) => {
      const term = query().trim().toLocaleLowerCase();
      const filter = props.params.filter;
      if (filter === 'open' && !unresolved(row)) return false;
      if (filter !== 'open' && filter !== 'all' && row.status !== filter)
        return false;
      return (
        !term ||
        [
          row.id,
          row.name,
          sourceName[row.source],
          row.date,
          amount(row.cents),
          row.linked,
        ]
          .join(' ')
          .toLocaleLowerCase()
          .includes(term)
      );
    })
  );
  function go(section: Page['section'], patch: Partial<Page> = {}) {
    props.change({ ...defaults, quarter: q(), section, ...patch });
  }
  function list(filter: Page['filter']) {
    search('');
    go('bookings', { filter });
  }
  function showBooking(row: Booking) {
    props.change({ booking: row.id, source: '' });
  }
  function showSource(source: Source) {
    go('sources', { source });
  }
  function dismiss() {
    props.change({ booking: '' });
  }
  createEffect(
    on([section, q], () => {
      search('');
      notify('');
      scroller?.scrollTo(0, 0);
    })
  );
  createEffect(
    on([bookingId, q, currentSource], () => {
      prompt(false);
      selectReceipt('');
      notify('');
      if (detail() && !dialog?.open) dialog?.showModal();
      if (!detail() && dialog?.open) dialog.close();
    })
  );
  function record(next: Ledger, notice: string) {
    const key = financeKey(props.store, q());
    if (!key || next === data()) return;
    props.store.kv.set(key, next);
    persist(notice);
  }
  function choose(row: Booking, choice: Decision, title: string) {
    record(decide(data(), q(), row.id, choice, title), title);
    selectReceipt('');
  }
  function reviewTask(row: Booking) {
    const existing = task(row);
    if (existing) {
      props.visitTask(existing.id);
      return;
    }
    const id = followUp(props.store, q(), row);
    if (id) {
      persist(tr('Aufgabe in Macro erstellt.', 'Task created in Macro.'));
    }
  }
  function access(source: Source, value: 'pending' | 'ready' | 'denied') {
    const action =
      value === 'ready'
        ? tr('Freigabe erteilt', 'Access granted')
        : value === 'denied'
          ? tr('Freigabe abgelehnt', 'Access denied')
          : tr('Freigabe angefordert', 'Approval requested');
    record(setAccess(data(), source, value, action), action);
    prompt(false);
  }
  function fetchSource(source: Source) {
    const count = rows().filter(
      (r) =>
        r.source === source &&
        unresolved(r) &&
        !r.receipts.some((doc) => doc.complete)
    ).length;
    const action =
      count +
      ' ' +
      tr(
        count === 1 ? 'neuer Vorschlag' : 'neue Vorschläge',
        count === 1 ? 'new suggestion' : 'new suggestions'
      );
    record(
      retrieve(data(), source, action),
      action +
        ' · ' +
        tr('Bitte vor dem Zuordnen prüfen.', 'Review before matching.')
    );
  }
  function download(items: Booking[]) {
    const csv = exportCsv(items, (s) => labels[s], [
      'ID',
      tr('Datum', 'Date'),
      tr('Partner', 'Merchant'),
      'EUR',
      'Status',
      tr('Beleg', 'Receipt'),
    ]);
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Finance-' + q().replace(' ', '-') + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(
      items.length + ' ' + tr('Buchungen exportiert', 'bookings exported')
    );
  }
  function Rows(p: { items: Booking[] }) {
    return (
      <div class="fn-list">
        <For
          each={p.items}
          fallback={
            <div class="fn-empty">
              {tr('Keine passenden Buchungen.', 'No matching bookings.')}
            </div>
          }
        >
          {(row) => (
            <button
              type="button"
              class="fn-line"
              data-row={row.id}
              onClick={() => showBooking(row)}
            >
              <span class="fn-monogram">
                {row.name.slice(0, 2).toUpperCase()}
              </span>
              <span class="fn-title">
                <strong>{row.name}</strong>
                <small>
                  {date(row.date)} · {sourceName[row.source]}
                </small>
              </span>
              <span class="fn-pill" data-tone={row.status}>
                {labels[row.status]}
              </span>
              <span class="fn-number" data-credit={row.cents > 0}>
                {amount(row.cents)}
              </span>
              <Next />
            </button>
          )}
        </For>
      </div>
    );
  }
  function Overview() {
    const arcs = createMemo(() => {
      let degrees = 0;
      return segments.map((status) => {
        const count = rows().filter((r) => r.status === status).length;
        const start = degrees;
        degrees += (360 * count) / (totals().total || 1);
        return { status, count, start, end: degrees };
      });
    });
    const donut = () =>
      totals().total
        ? 'conic-gradient(' +
          arcs()
            .map(
              (a) =>
                'var(--fn-' + a.status + ') ' + a.start + 'deg ' + a.end + 'deg'
            )
            .join(',') +
          ')'
        : 'var(--fn-matched)';
    return (
      <>
        <div class="fn-summary">
          <section class="fn-box fn-completion">
            <div>
              <h2>{tr('Belege im Quartal', 'Quarterly receipts')}</h2>
              <p>
                {totals().matched} {tr('von', 'of')} {totals().total}{' '}
                {tr('Ausgaben belegt', 'expenses matched')}
              </p>
            </div>
            <div class="fn-progress">
              <button
                type="button"
                class="fn-ring"
                style={{ background: donut() }}
                onClick={() => list('open')}
                aria-label={labels.open + ' ' + totals().open}
              >
                <span>
                  <b>{totals().percent}%</b>
                  <small>{tr('belegt', 'matched')}</small>
                </span>
              </button>
              <div class="fn-key">
                <For each={arcs()}>
                  {(arc) => (
                    <button
                      type="button"
                      onClick={() => list(arc.status)}
                      data-filter={arc.status}
                    >
                      <i
                        style={{ background: 'var(--fn-' + arc.status + ')' }}
                      />
                      {labels[arc.status]}
                      <strong>{arc.count}</strong>
                      <Next />
                    </button>
                  )}
                </For>
              </div>
            </div>
          </section>
          <section class="fn-box fn-next">
            <div class="fn-eyebrow">
              <Pulse />
              {tr('Nächster Schritt', 'Next step')}
            </div>
            <h2>
              {totals().open
                ? tr(
                    totals().open === 1
                      ? '1 Ausgabe prüfen'
                      : totals().open + ' Ausgaben prüfen',
                    totals().open === 1
                      ? 'Review 1 expense'
                      : 'Review ' + totals().open + ' expenses'
                  )
                : tr('Alle Belege geprüft', 'All receipts reviewed')}
            </h2>
            <p>
              {totals().open
                ? tr('Für ', 'For ') +
                  amount(totals().pendingCents) +
                  tr(
                    ' fehlt noch die eindeutige Zuordnung.',
                    ' in expenses, a receipt still needs review.'
                  )
                : tr(
                    'Die Quartalsübersicht steht zum Export bereit.',
                    'The quarterly summary is ready to export.'
                  )}
            </p>
            <button
              class="fn-primary"
              type="button"
              onClick={() => (totals().open ? list('open') : go('quarter'))}
            >
              {totals().open
                ? tr('Buchungen prüfen', 'Review bookings')
                : titles.quarter}
              <Arrow />
            </button>
          </section>
        </div>
        <div class="fn-metrics">
          <button type="button" onClick={() => list('missing')}>
            <span>{labels.missing}</span>
            <b>{rows().filter((r) => r.status === 'missing').length}</b>
            <Next />
          </button>
          <button type="button" onClick={() => go('quarter')}>
            <span>{tr('Offene Aufgaben', 'Open tasks')}</span>
            <b>{tasks().length}</b>
            <Next />
          </button>
          <button type="button" onClick={() => go('sources')}>
            <span>{tr('Quellen prüfen', 'Check sources')}</span>
            <b>{problems().length}</b>
            <Next />
          </button>
        </div>
        <section class="fn-box">
          <div class="fn-row">
            <h2>{tr('Offene Buchungen', 'Pending bookings')}</h2>
            <button class="fn-link" type="button" onClick={() => list('all')}>
              {tr('Alle anzeigen', 'View all')}
              <Arrow />
            </button>
          </div>
          <Show
            when={totals().open}
            fallback={
              <p class="fn-empty">
                {tr('Alles zugeordnet.', 'Everything matched.')}
              </p>
            }
          >
            <Rows items={openRows()} />
          </Show>
        </section>
      </>
    );
  }
  function SourceDetail(p: { source: Source }) {
    const state = () => data().access[p.source];
    const last = () => data().retrieved[p.source];
    const linked = () => rows().filter((r) => r.source === p.source);
    const related = () => linked().find((row) => task(row));
    return (
      <section class="fn-box">
        <div class="fn-row">
          <h2>{sourceName[p.source]}</h2>
          <button type="button" class="fn-link" onClick={() => go('sources')}>
            {tr('Alle Quellen', 'All sources')}
          </button>
        </div>
        <div class="fn-pad">
          <Show when={related()}>
            {(row) => (
              <button
                type="button"
                class="fn-primary"
                onClick={() => reviewTask(row())}
              >
                {tr('Aufgabe öffnen', 'Open task')}
                <Arrow />
              </button>
            )}
          </Show>
          <p>
            {tr(
              'Dieser Abruf verwendet ausschließlich Beispieldaten. Es werden keine Zugangsdaten benötigt.',
              'This fetch uses sample data only. No credentials are needed.'
            )}
          </p>
          <Switch>
            <Match when={state() === 'denied'}>
              <p class="fn-warning">
                {tr(
                  'Abruf gesperrt. Die Freigabe wurde abgelehnt.',
                  'Fetch blocked. Access was denied.'
                )}
              </p>
              <button
                type="button"
                class="fn-control"
                onClick={() => access(p.source, 'pending')}
              >
                {tr('Freigabe erneut anfragen', 'Request access again')}
              </button>
            </Match>
            <Match when={state() === 'pending'}>
              <p>
                {tr(
                  'Soll Fintaro die Beispielbelege dieser Quelle für ',
                  'Allow Fintaro to read sample receipts from this source for '
                )}
                {q()}
                {tr(' lesen?', '?')}
              </p>
              <div class="fn-actions">
                <button
                  type="button"
                  class="fn-primary"
                  onClick={() => access(p.source, 'ready')}
                >
                  {tr('Zugriff erlauben', 'Allow access')}
                </button>
                <button
                  type="button"
                  class="fn-control"
                  onClick={() => access(p.source, 'denied')}
                >
                  {tr('Ablehnen', 'Deny')}
                </button>
              </div>
            </Match>
            <Match when={state() === 'ready'}>
              <p>
                {last()
                  ? tr('Letzter Abruf · ', 'Last fetch · ') + stamp(last() ?? 0)
                  : tr(
                      'Bereit für den ersten Abruf.',
                      'Ready for the first fetch.'
                    )}
              </p>
              <button
                type="button"
                class="fn-primary"
                onClick={() => fetchSource(p.source)}
              >
                {tr('Jetzt abrufen', 'Fetch now')}
              </button>
            </Match>
          </Switch>
        </div>
        <div class="fn-row">
          <h2>{titles.bookings}</h2>
          <small>{linked().length}</small>
        </div>
        <Rows items={linked()} />
      </section>
    );
  }
  function Review(p: { row: Booking }) {
    const receipt = () => p.row.receipts.find((r) => r.id === selected());
    const canLink = () =>
      receipt()?.complete && receipt()?.amount === -p.row.cents;
    return (
      <>
        <div class="fn-row">
          <span class="fn-eyebrow">{p.row.id}</span>
          <button
            type="button"
            class="fn-control"
            onClick={dismiss}
            aria-label={tr('Schließen', 'Close')}
          >
            <Close />
          </button>
        </div>
        <div class="fn-pad">
          <div class="fn-row">
            <h2>{p.row.name}</h2>
            <b class="fn-number">{amount(p.row.cents)}</b>
          </div>
          <div class="fn-row">
            <small>{p.row.date}</small>
            <span class="fn-pill" data-tone={p.row.status}>
              {labels[p.row.status]}
            </span>
          </div>
          <Show when={p.row.linked}>
            <p>
              {tr('Zugeordneter Beleg', 'Matched receipt')} ·{' '}
              <strong>{p.row.linked}</strong>
            </p>
          </Show>
          <Show
            when={unresolved(p.row)}
            fallback={
              <Show when={p.row.status !== 'income'}>
                <button
                  type="button"
                  class="fn-control"
                  onClick={() =>
                    choose(
                      p.row,
                      { status: 'missing' },
                      tr('Wieder geöffnet', 'Reopened')
                    )
                  }
                >
                  {p.row.linked
                    ? tr('Zuordnung lösen', 'Unlink receipt')
                    : tr('Wieder öffnen', 'Reopen')}
                </button>
              </Show>
            }
          >
            <Show
              when={p.row.receipts.length}
              fallback={
                <p>
                  {tr(
                    'Noch kein Beleg vorhanden. Rufe die Quelle ab oder lege eine Aufgabe an.',
                    'No receipt yet. Fetch the source or create a task.'
                  )}
                </p>
              }
            >
              <h3>{tr('Belege zur Auswahl', 'Receipt suggestions')}</h3>
              <For each={p.row.receipts}>
                {(doc) => (
                  <button
                    type="button"
                    class="fn-choice"
                    aria-pressed={selected() === doc.id}
                    onClick={() => selectReceipt(doc.id)}
                  >
                    <Receipt />
                    <span>
                      <strong>
                        {doc.id} · {amount(doc.amount)}
                      </strong>
                      <small>
                        {!doc.complete
                          ? tr(
                              'Rechnungsnummer fehlt',
                              'Invoice number missing'
                            )
                          : doc.amount === -p.row.cents
                            ? tr(
                                'Betrag und Anbieter stimmen überein',
                                'Amount and merchant match'
                              )
                            : tr('Betrag weicht ab', 'Different amount')}
                      </small>
                    </span>
                  </button>
                )}
              </For>
              <button
                type="button"
                class="fn-primary"
                disabled={!canLink()}
                onClick={() => {
                  const doc = receipt();
                  if (doc && canLink())
                    choose(
                      p.row,
                      { status: 'matched', receipt: doc.id },
                      tr('Beleg zugeordnet', 'Receipt matched')
                    );
                }}
              >
                <Check />
                {tr('Zuordnung bestätigen', 'Confirm match')}
              </button>
            </Show>
            <div class="fn-actions">
              <button
                type="button"
                class="fn-control"
                onClick={() =>
                  choose(p.row, { status: 'private' }, labels.private)
                }
              >
                {tr('Als privat markieren', 'Mark personal')}
              </button>
              <button
                type="button"
                class="fn-control"
                onClick={() =>
                  choose(p.row, { status: 'exempt' }, labels.exempt)
                }
              >
                {labels.exempt}
              </button>
            </div>
          </Show>
          <hr />
          <button
            type="button"
            class="fn-link"
            onClick={() => showSource(p.row.source)}
          >
            {sourceName[p.row.source]}
            <Arrow />
          </button>
          <Show when={task(p.row) || unresolved(p.row)}>
            <Show
              when={confirm() && !task(p.row)}
              fallback={
                <button
                  type="button"
                  class="fn-control"
                  onClick={() =>
                    task(p.row) ? reviewTask(p.row) : prompt(true)
                  }
                >
                  {task(p.row)
                    ? tr('Aufgabe öffnen', 'Open task')
                    : tr('Aufgabe vorbereiten', 'Prepare task')}
                </button>
              }
            >
              <div class="fn-preview">
                <h3>{tr('Aufgabenentwurf', 'Task draft')}</h3>
                <p>
                  {tr('Beleg prüfen', 'Review receipt')} · {p.row.name} ·{' '}
                  {p.row.id}
                </p>
                <div class="fn-actions">
                  <button
                    type="button"
                    class="fn-primary"
                    onClick={() => {
                      reviewTask(p.row);
                      prompt(false);
                    }}
                  >
                    {tr('Aufgabe erstellen', 'Create task')}
                  </button>
                  <button
                    type="button"
                    class="fn-control"
                    onClick={() => prompt(false)}
                  >
                    {tr('Abbrechen', 'Cancel')}
                  </button>
                </div>
              </div>
            </Show>
          </Show>
          <Show when={message()}>
            <p role="status">{message()}</p>
          </Show>
        </div>
      </>
    );
  }
  return (
    <div
      ref={scroller}
      class="finance-pane"
      data-finance={section()}
      aria-busy={saving()}
    >
      <div class="fn-stage">
        <header class="fn-row">
          <h1>{tr('Finanzen', 'Finance')}</h1>
          <span class="fn-demo">Alpenkarte · Demo</span>
          <select
            aria-label={titles.quarter}
            value={q()}
            onChange={(e) => {
              const value = quarters.find((v) => v === e.currentTarget.value);
              if (value) go(section(), { quarter: value });
            }}
          >
            <For each={quarters}>
              {(item) => <option value={item}>{item}</option>}
            </For>
          </select>
        </header>
        <nav aria-label={tr('Finanzbereiche', 'Finance areas')}>
          <For each={views}>
            {(view) => (
              <button
                type="button"
                aria-current={section() === view ? 'page' : undefined}
                onClick={() => go(view)}
                data-view={view}
              >
                <Dynamic component={icons[view]} />
                {titles[view]}
              </button>
            )}
          </For>
        </nav>
        <Show when={message() && !detail()}>
          <p class="fn-notice" role="status">
            {message()}
          </p>
        </Show>
        <Switch>
          <Match when={section() === 'overview'}>
            <Overview />
          </Match>
          <Match when={section() === 'bookings'}>
            <div class="fn-controls">
              <label>
                <Find />
                <input
                  type="search"
                  aria-label={tr('Buchungen suchen', 'Search bookings')}
                  placeholder={tr(
                    'Partner, Betrag oder Beleg',
                    'Merchant, amount or receipt'
                  )}
                  value={query()}
                  onInput={(e) => search(e.currentTarget.value)}
                />
              </label>
              <select
                aria-label={tr('Belegstatus', 'Receipt status')}
                value={props.params.filter}
                onChange={(e) => {
                  const f = filters.find((v) => v === e.currentTarget.value);
                  if (f) props.change({ filter: f });
                }}
              >
                <For each={filters}>
                  {(v) => <option value={v}>{labels[v]}</option>}
                </For>
              </select>
              <button
                type="button"
                class="fn-control"
                disabled={!visible().length}
                onClick={() => download(visible())}
              >
                <Download />
                CSV
              </button>
            </div>
            <section class="fn-box">
              <div class="fn-row">
                <h2>{titles.bookings}</h2>
                <small>
                  {visible().length} / {rows().length}
                </small>
              </div>
              <Rows items={visible()} />
            </section>
          </Match>
          <Match when={section() === 'sources'}>
            <Show
              when={currentSource()}
              fallback={
                <section class="fn-box">
                  <div class="fn-row">
                    <h2>{titles.sources}</h2>
                    <small>{tr('Nur Beispieldaten', 'Samples only')}</small>
                  </div>
                  <For each={sources}>
                    {(s) => (
                      <button
                        type="button"
                        class="fn-source"
                        onClick={() => showSource(s)}
                        data-source={s}
                      >
                        <Plugs />
                        <span class="fn-title">
                          <strong>{sourceName[s]}</strong>
                          <small>
                            {tr('Abruf für ', 'Fetch for ')}
                            {q()}
                          </small>
                        </span>
                        <span class="fn-pill" data-tone={data().access[s]}>
                          {accessLabel[data().access[s]]}
                        </span>
                        <Next />
                      </button>
                    )}
                  </For>
                </section>
              }
            >
              {(s) => <SourceDetail source={s()} />}
            </Show>
          </Match>
          <Match when={section() === 'activity'}>
            <section class="fn-box">
              <div class="fn-row">
                <h2>{titles.activity}</h2>
                <small>{q()}</small>
              </div>
              <For
                each={data().events}
                fallback={
                  <p class="fn-empty">
                    {tr(
                      'Deine Entscheidungen und Abrufe erscheinen hier.',
                      'Your decisions and fetches will appear here.'
                    )}
                  </p>
                }
              >
                {(entry) => (
                  <button
                    type="button"
                    class="fn-source"
                    onClick={() =>
                      entry.source
                        ? showSource(entry.source)
                        : go('bookings', { booking: entry.booking ?? '' })
                    }
                  >
                    <Pulse />
                    <span class="fn-title">
                      <strong>{entry.action}</strong>
                      <small>
                        {entry.subject} · {stamp(entry.at)}
                      </small>
                    </span>
                    <Next />
                  </button>
                )}
              </For>
            </section>
          </Match>
          <Match when={section() === 'quarter'}>
            <section class="fn-box">
              <div class="fn-row">
                <h2>
                  {q()} · {titles.quarter}
                </h2>
                <button
                  type="button"
                  class="fn-control"
                  onClick={() => download(rows())}
                >
                  <Download />
                  CSV
                </button>
              </div>
              <div class="fn-pad">
                <p>
                  {totals().matched} / {rows().filter(required).length}{' '}
                  {tr('Ausgaben belegt', 'expenses matched')} ·{' '}
                  {amount(totals().pendingCents)} {tr('offen', 'pending')}
                </p>
                <button
                  type="button"
                  class="fn-link"
                  onClick={() => list('open')}
                >
                  {tr('Offene Buchungen', 'Pending bookings')}
                  <Arrow />
                </button>
                <hr />
                <h3>{tr('Offene Aufgaben', 'Open tasks')}</h3>
                <For
                  each={tasks()}
                  fallback={
                    <p>{tr('Keine Aufgaben offen.', 'No open tasks.')}</p>
                  }
                >
                  {(row) => (
                    <button
                      type="button"
                      class="fn-link"
                      onClick={() => reviewTask(row)}
                    >
                      {task(row)?.name}
                      <Arrow />
                    </button>
                  )}
                </For>
              </div>
            </section>
          </Match>
        </Switch>
      </div>
      <dialog
        ref={dialog}
        aria-label={tr('Buchung prüfen', 'Review booking')}
        onCancel={(event) => {
          event.preventDefault();
          dismiss();
        }}
      >
        <Show when={detail()}>{(row) => <Review row={row()} />}</Show>
      </dialog>
    </div>
  );
}
