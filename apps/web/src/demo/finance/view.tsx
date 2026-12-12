import {
  executeEmailFollowup,
  useEmailFollowupQuery,
} from '@queries/reminders/email-followup';
import { Badge, Button, Input, Tabs } from '@ui';
import {
  createMemo,
  createResource,
  createSignal,
  For,
  Match,
  onCleanup,
  Show,
  Switch,
} from 'solid-js';
import { TPD } from '../handlers/tasks-projects-databases/model';
import { optionLabel } from '../handlers/tasks-projects-databases/properties';
import { tasksTable, taskStatus } from '../handlers/tasks-projects-databases/tasks';
import { ids } from '../store/ids';
import { getDemoStore } from '../store/current';
import type { DemoStore } from '../store/store';
import { invoice } from '../seed/email/invoice';
import {
  contactHref,
  destinations,
  docHref,
  companyHref,
  taskHref,
  threadHref,
} from './destinations';
import { csv, type Entry, euro, parseCsv, statuses, type Status } from './ledger';
import {
  accounts,
  blockLabels,
  type Block,
  normalize,
  pending,
  preset,
  receiptTask,
  type Role,
  type State,
  start,
  sum,
} from './state';
import { day, Projection } from './chart';
import './finance.css';

const pages = [
  'Übersicht',
  'Buchungen',
  'Quellen',
  'Aktivität',
  'Quartal',
  'Werkzeuge',
  'Einrichtung',
] as const;
type Page = (typeof pages)[number];
const filters = ['Alle', 'Zu prüfen', 'Beleg fehlt', 'Forderungen', 'Freigegeben'] as const;
type Filter = (typeof filters)[number];
const roles: { value: Role; label: string }[] = [
  { value: 'office', label: 'Buchhaltung' },
  { value: 'gf', label: 'Geschäftsführung' },
];
const blocks = Object.keys(blockLabels) as Block[];
const sources = [
  ['Wise', 'Firmenkarte und Überweisungen', undefined],
  ['Erste Bank', 'Girokonto und laufende Zahlungen', undefined],
  ['Postfach', 'Eingangsrechnungen und Rückfragen', '#/mail'],
  [
    'Drive',
    'Dokumente im Rechnungsordner',
    destinations.find((d) => d.label === 'Rechnungsordner')?.href,
  ],
] as const;
function download(rows: Entry[]) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' })
  );
  const brand =
    document.documentElement.dataset.brandKit === 'fimura' ? 'FIMURA' : 'Fintaro';
  link.download = `${brand}-Q4-2026.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

export function FinanceRouteView() {
  const [store] = createResource(async () => {
    const s = getDemoStore();
    await s.ready;
    return s;
  });
  return (
    <Show when={store()} fallback={<div class="p-6">Finanzen werden geladen …</div>}>
      {(s) => <Finance store={s()} />}
    </Show>
  );
}

function InvoiceReview(props: { store: DemoStore }) {
  const threadId = ids.uuid(`email-thread:${invoice.key}`);
  const taskId = ids.uuid(`tpd:task:${invoice.key}`);
  const readTask = () => {
    const row = tasksTable(props.store).get(taskId);
    if (!row || row.deletedAt) return;
    const status = taskStatus(props.store, taskId);
    return status ? optionLabel(props.store, status) : '';
  };
  const [status, setStatus] = createSignal(readTask());
  onCleanup(
    props.store.on(({ table, id }) => {
      if (id === taskId && (table === TPD.tasks || table === TPD.props))
        setStatus(readTask());
    })
  );

  const followup = useEmailFollowupQuery(() => threadId);
  const reminder = () => (followup.data?.state === 'pending' ? followup.data : undefined);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal(false);
  async function toggleReminder() {
    if (saving() || !followup.isSuccess) return;
    setSaving(true);
    setError(false);
    const previous = reminder();
    const operationId = ids.fresh();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    try {
      await executeEmailFollowup(
        threadId,
        previous
          ? { type: 'remove', operationId, expectedRevision: previous.revision, undo: true }
          : {
              type: 'set',
              operationId,
              condition: 'regardless',
              remindAt: tomorrow.toISOString(),
            }
      );
      await props.store.flush();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div class="ff-line ff-rule">
        <a href={docHref(invoice.agreement)}>Rahmenvertrag</a>
        <strong>{invoice.seats}</strong>
      </div>
      <div class="ff-line ff-rule">
        <a href={docHref(invoice.extension.document)}>
          Bestellung {invoice.extension.number}
        </a>
        <strong>+{invoice.extension.seats}</strong>
      </div>
      <div class="ff-line ff-rule">
        <a href={threadHref(invoice.key)}>Kundenmail öffnen</a>
        <strong>{invoice.requested}</strong>
      </div>
      <p>
        Auf der Rechnung fehlt <strong>{invoice.order}</strong>. Vertrag und Bestellung
        ergeben {invoice.seats + invoice.extension.seats} Plätze. Gehören die{' '}
        {invoice.requested - invoice.seats} zusätzlich genutzten Lizenzen zur Bestellung für
        Hallein?
      </p>
      <Show when={status() !== undefined}>
        <div class="ff-line ff-rule">
          <a href={taskHref(invoice.key)}>Aufgabe öffnen</a>
          <span>{status()}</span>
        </div>
      </Show>
      <div class="ff-actions">
        <Button
          variant="outline"
          disabled={saving() || !followup.isSuccess}
          onClick={toggleReminder}
        >
          {saving()
            ? 'Speichert …'
            : reminder()
              ? 'Erinnerung entfernen'
              : 'Morgen um 9 Uhr erinnern'}
        </Button>
      </div>
      <small role="status">
        {error() || followup.isError
          ? 'Erinnerung nicht verfügbar. Bitte im Postfach prüfen.'
          : reminder()
            ? `Zurück im Posteingang am ${new Date(reminder()!.remindAt).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' })}.`
            : 'Die E-Mail wird bis zur Erinnerung zurückgestellt.'}
      </small>
    </>
  );
}

function Finance(props: { store: DemoStore }) {
  const store = props.store;
  const key = 'finance:v1:' + store.session.userId;
  const read = () => store.kv.get<State>(key) ?? start();
  const [state, setState] = createSignal(read());
  onCleanup(
    store.on((c) => {
      if (c.table === 'kv' && c.id === key) setState(read());
    })
  );
  const [page, setPage] = createSignal<Page>('Übersicht');
  const [filter, setFilter] = createSignal<Filter>('Alle');
  const [term, setTerm] = createSignal('');
  const [question, setQuestion] = createSignal('');
  const [answer, setAnswer] = createSignal('');
  const [ask, setAsk] = createSignal(false);
  const [selected, setSelected] = createSignal<string>(
    window.history.state?.financeEntry ?? ''
  );
  const [message, setMessage] = createSignal('');
  const [draft, setDraft] = createSignal('');
  const [confirm, setConfirm] = createSignal('');
  const [edit, setEdit] = createSignal(false);
  const [undo, setUndo] = createSignal<{ before: Entry; after: Entry }>();
  const [staged, setStaged] = createSignal<ReturnType<typeof parseCsv>>();
  const [fileText, setFileText] = createSignal('');
  let viewport!: HTMLDivElement;
  let file!: HTMLInputElement;
  const rows = () => state().entries;
  const queue = createMemo(() => rows().filter(pending));
  const open = createMemo(() => rows().filter((r) => r.status === 'receivable'));
  const late = () => open().filter((r) => r.due && r.due < '2026-12-11');
  const bank = createMemo(() => accounts(rows()));
  const balance = () => Array.from(bank().values()).reduce((a, b) => a + b, 0);
  const active = () => rows().find((r) => r.id === selected());
  const currentBlocks = () => state().blocks[state().role];
  const vat = () =>
    rows()
      .filter((r) => r.status === 'approved')
      .reduce((n, r) => n + r.vat, 0);
  const visible = createMemo(() =>
    rows().filter((r) => {
      if (filter() === 'Zu prüfen' && !pending(r)) return false;
      if (filter() === 'Beleg fehlt' && r.status !== 'missing') return false;
      if (filter() === 'Forderungen' && r.status !== 'receivable') return false;
      if (filter() === 'Freigegeben' && r.status !== 'approved') return false;
      return normalize(
        [
          r.name,
          r.id,
          r.reference,
          r.account,
          r.category,
          statuses[r.status],
          euro(r.amount),
        ].join(' ')
      ).includes(normalize(term()));
    })
  );
  function save(changes: Partial<State>, label?: string, id?: string, task?: string) {
    const next = { ...state(), ...changes };
    if (label) {
      next.history = [
        { at: new Date().toISOString(), label, id, task },
        ...state().history,
      ];
      setMessage(label);
    }
    store.kv.set(key, next);
    store
      .flush()
      .catch(() => setMessage('Der Browser konnte die Änderungen nicht speichern.'));
  }
  function navigate(p: Page) {
    setSelected('');
    setPage(p);
    setFilter('Alle');
    setTerm('');
    setDraft('');
    setConfirm('');
    setMessage('');
    setEdit(false);
    setStaged(undefined);
    setFileText('');
    setAsk(false);
    setAnswer('');
    setQuestion('');
    viewport.scrollTop = 0;
  }
  function list(f: Filter = 'Alle', q = '') {
    navigate('Buchungen');
    setFilter(f);
    setTerm(q);
  }
  function show(r: Entry) {
    setSelected(r.id);
    setDraft('');
    setConfirm('');
    setMessage('');
    setAsk(false);
    setUndo(undefined);
    viewport.scrollTop = 0;
  }
  function update(r: Entry, status: Status, label: string) {
    if (state().closed || active() !== r) return;
    const after = { ...r, status };
    setUndo({ before: r, after });
    setDraft('');
    setConfirm('');
    save({ entries: rows().map((v) => (v.id === r.id ? after : v)) }, label, r.id);
  }
  function revert() {
    const u = undo();
    if (!u || state().closed || active() !== u.after) return;
    save(
      { entries: rows().map((r) => (r === u.after ? u.before : r)) },
      'Änderung rückgängig gemacht',
      u.before.id
    );
    setUndo(undefined);
  }
  function move(block: Block, step: number) {
    const order = currentBlocks().slice();
    const i = order.indexOf(block);
    if (step === 0) {
      if (i < 0) order.push(block);
      else if (order.length > 1) order.splice(i, 1);
    } else if (i + step >= 0 && i + step < order.length) {
      order.splice(i, 1);
      order.splice(i + step, 0, block);
    }
    save({ blocks: { ...state().blocks, [state().role]: order } });
  }
  function askFinance(q: string) {
    setQuestion(q);
    const v = normalize(q);
    if (/beleg|fehlt|fehlen|pruf/.test(v)) setAnswer('missing');
    else if (/konto|liquid|geld|bank/.test(v)) setAnswer('bank');
    else if (/offen|forderung|zahl|fallig/.test(v)) setAnswer('open');
    else if (/ust|steuer|uva/.test(v)) setAnswer('tax');
    else setAnswer('search');
  }
  function makeTask(r: Entry) {
    if (state().closed || !draft().trim() || active() !== r) return;
    try {
      const task = receiptTask(store, r, draft().trim());
      if (!state().history.some((h) => h.task === task))
        save({}, 'Aufgabe für die Buchhaltung gespeichert', r.id, task);
      setDraft('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Bitte erneut versuchen.');
    }
  }
  function taskFor(r: Entry) {
    const task = state().history.find((h) => h.id === r.id && h.task)?.task;
    if (!task) return;
    const row = tasksTable(store).get(ids.uuid('tpd:task:' + task));
    return row && !row.deletedAt ? task : undefined;
  }
  function importText(text: string) {
    const result = parseCsv(text, rows());
    if (result.entries.some((r) => r.date < '2026-10-01' || r.date > '2026-12-11'))
      result.errors.push('Bitte nur Buchungen vom 01.10. bis 11.12.2026 verwenden.');
    if (result.entries.length > 500)
      result.errors.push('Die Demo unterstützt bis zu 500 neue Zeilen pro Datei.');
    setFileText(text);
    setStaged(result);
    return result;
  }
  function importRows() {
    const result = importText(fileText());
    if (state().closed || !result.entries.length || result.errors.length) return;
    const entries = [...result.entries, ...rows()].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    save({ entries }, result.entries.length + ' Buchungen importiert');
    setStaged(undefined);
    setFileText('');
  }

  const Links = (p: { items: typeof destinations }) => (
    <For each={p.items}>
      {(d) => (
        <a class="ff-row" href={d.href}>
          <div>
            <strong>{d.label}</strong>
            <small>{d.detail}</small>
          </div>
          <span class="ff-arrow" aria-hidden="true">
            ›
          </span>
        </a>
      )}
    </For>
  );
  const Row = (p: { r: Entry; short?: boolean }) => (
    <button
      type="button"
      class="ff-row ff-transaction"
      data-entry={p.r.id}
      onClick={() => show(p.r)}
    >
      <Show when={!p.short}>
        <span class="ff-date">{day(p.r.date)}</span>
      </Show>
      <div>
        <strong>{p.r.name}</strong>
        <small>
          <Show when={!p.short}>
            <span class="ff-mobile">{statuses[p.r.status]} · </span>
          </Show>
          {p.short
            ? statuses[p.r.status] + ' · ' + p.r.reference
            : p.r.reference + ' · ' + p.r.account}
        </small>
      </div>
      <Show when={!p.short}>
        <span class="ff-category">{p.r.category}</span>
        <span class="ff-status">
          <Badge
            variant={
              p.r.status === 'approved' ? 'success' : pending(p.r) ? 'accent' : 'outline'
            }
          >
            {statuses[p.r.status]}
          </Badge>
        </span>
      </Show>
      <strong class="ff-money">{euro(p.r.amount)}</strong>
      <span class="ff-arrow" aria-hidden="true">
        ›
      </span>
    </button>
  );
  const Ask = () => (
    <div class="ff-block ff-ask">
      <form
        class="ff-line"
        onSubmit={(e) => {
          e.preventDefault();
          askFinance(question());
        }}
      >
        <Input
          aria-label="Frage zu den Demodaten"
          placeholder="Wie viel ist offen?"
          value={question()}
          onInput={(e) => setQuestion(e.currentTarget.value)}
        />
        <Button type="submit" disabled={!question().trim()}>
          Fragen
        </Button>
      </form>
      <div class="ff-actions">
        <For each={['Offene Forderungen', 'Fehlende Belege', 'Kontostand', 'USt-Saldo']}>
          {(s) => (
            <Button variant="outline" size="sm" onClick={() => askFinance(s)}>
              {s}
            </Button>
          )}
        </For>
        <span class="ff-sub">Lokale Auswertung · ohne KI-Verbindung</span>
      </div>
      <div aria-live="polite">
        <Switch>
          <Match when={answer() === 'open'}>
            Aus {open().length} Rechnungen sind {euro(sum(open()))} offen. Davon sind{' '}
            {euro(sum(late()))} überfällig.{' '}
            <Button variant="ghost" onClick={() => list('Forderungen')}>
              Posten anzeigen →
            </Button>
          </Match>
          <Match when={answer() === 'missing'}>
            {queue().filter((r) => r.status === 'missing').length} Belege fehlen. Insgesamt
            sind {queue().length} {queue().length === 1 ? 'Vorgang' : 'Vorgänge'} zu prüfen.{' '}
            <Button variant="ghost" onClick={() => list('Zu prüfen')}>
              Prüfliste öffnen →
            </Button>
          </Match>
          <Match when={answer() === 'bank'}>
            Die Konten enthalten zusammen {euro(balance())}. Offene Rechnungen sind noch
            nicht eingerechnet.{' '}
            <Button variant="ghost" onClick={() => navigate('Quellen')}>
              Konten ansehen →
            </Button>
          </Match>
          <Match when={answer() === 'tax'}>
            Die freigegebenen Buchungen ergeben einen USt-Saldo von {euro(vat())}.{' '}
            <Button variant="ghost" onClick={() => navigate('Quartal')}>
              Vorbereitung öffnen →
            </Button>
          </Match>
          <Match when={answer() === 'search'}>
            Ich kann die vier Fragen oben auswerten oder in den Buchungen suchen.{' '}
            <Button variant="ghost" onClick={() => list('Alle', question())}>
              Buchungen durchsuchen →
            </Button>
          </Match>
        </Switch>
      </div>
    </div>
  );
  const Editor = () => (
    <section class="ff-block">
      <div class="ff-line">
        <h2>Übersicht anpassen</h2>
        <Button
          variant="ghost"
          onClick={() =>
            save({ blocks: { ...state().blocks, [state().role]: preset(state().role) } })
          }
        >
          Vorlage laden
        </Button>
      </div>
      <p class="ff-sub">
        Die Reihenfolge gilt für die ausgewählte Ansicht auf diesem Gerät.
      </p>
      <For
        each={[...currentBlocks(), ...blocks.filter((b) => !currentBlocks().includes(b))]}
      >
        {(b) => (
          <div class="ff-line ff-rule">
            <span>{blockLabels[b]}</span>
            <div class="ff-actions">
              <Show when={currentBlocks().includes(b)}>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={blockLabels[b] + ' nach oben'}
                  disabled={currentBlocks()[0] === b}
                  onClick={() => move(b, -1)}
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={blockLabels[b] + ' nach unten'}
                  disabled={currentBlocks().at(-1) === b}
                  onClick={() => move(b, 1)}
                >
                  ↓
                </Button>
              </Show>
              <Button
                size="sm"
                variant="outline"
                disabled={currentBlocks().length === 1 && currentBlocks()[0] === b}
                onClick={() => move(b, 0)}
              >
                {currentBlocks().includes(b) ? 'Ausblenden' : 'Hinzufügen'}
              </Button>
            </div>
          </div>
        )}
      </For>
    </section>
  );
  const Overview = () => (
    <>
      <div class="ff-line ff-wrap">
        <div>
          <h1>Finanzübersicht</h1>
          <p class="ff-sub">Alpenblick Software GmbH · 11. Dezember 2026</p>
        </div>
        <div class="ff-actions">
          <Tabs
            aria-label="Ansicht"
            options={roles}
            value={state().role}
            onChange={(role: Role) => save({ role })}
          />
          <Button variant="ghost" onClick={() => setEdit(!edit())}>
            {edit() ? 'Fertig' : 'Anpassen'}
          </Button>
        </div>
      </div>
      <Show when={edit()}>
        <Editor />
      </Show>
      <div class="ff-kpis">
        <button onClick={() => navigate('Quellen')}>
          <span>Kontostand</span>
          <strong>{euro(balance())}</strong>
          <small>{bank().size} Bankkonten</small>
        </button>
        <button onClick={() => list('Forderungen')}>
          <span>Forderungen</span>
          <strong>{euro(sum(open()))}</strong>
          <small>{euro(sum(late()))} überfällig</small>
        </button>
        <button onClick={() => list('Zu prüfen')}>
          <span>Zu prüfen</span>
          <strong>{queue().length} Vorgänge</strong>
          <small>
            {queue().filter((r) => r.status === 'missing').length} Belege fehlen
          </small>
        </button>
        <button onClick={() => navigate('Quartal')}>
          <span>Quartal 4 · 2026</span>
          <strong>
            {state().closed
              ? 'Gesperrt'
              : Math.round(
                  100 * (1 - queue().length / Math.max(1, rows().length - open().length))
                ) + ' %'}
          </strong>
          <small>{state().closed ? 'Abschluss bestätigt' : 'Bankumsätze geklärt'}</small>
        </button>
      </div>
      <div class="ff-grid">
        <For each={currentBlocks()}>
          {(b) => (
            <Switch>
              <Match when={b === 'b_freigaben'}>
                <section class="ff-block">
                  <div class="ff-line">
                    <h2>Zu prüfen</h2>
                    <Button variant="ghost" size="sm" onClick={() => list('Zu prüfen')}>
                      Alle anzeigen →
                    </Button>
                  </div>
                  <For
                    each={queue().slice(0, 4)}
                    fallback={<p>Alle Vorgänge sind geklärt.</p>}
                  >
                    {(r) => <Row r={r} short />}
                  </For>
                </section>
              </Match>
              <Match when={b === 'b_umsatz'}>
                <Projection
                  balance={balance()}
                  entries={rows()}
                  delay={state().delay}
                  change={(delay) => save({ delay })}
                />
              </Match>
              <Match when={b === 'b_rechnungen'}>
                <section class="ff-block">
                  <div class="ff-line">
                    <h2>Offene Posten</h2>
                    <Button variant="ghost" size="sm" onClick={() => list('Forderungen')}>
                      Alle anzeigen →
                    </Button>
                  </div>
                  <For
                    each={open()
                      .slice()
                      .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
                      .slice(0, 4)}
                  >
                    {(r) => (
                      <button class="ff-row" onClick={() => show(r)}>
                        <div>
                          <strong>{r.name}</strong>
                          <small>
                            {r.due &&
                              (r.due < '2026-12-11' ? 'Überfällig seit ' : 'Fällig am ') +
                                day(r.due)}
                          </small>
                        </div>
                        <strong class="ff-money">{euro(r.amount)}</strong>
                        <span class="ff-arrow">›</span>
                      </button>
                    )}
                  </For>
                </section>
              </Match>
              <Match when={b === 'b_post' || b === 'b_termine' || b === 'b_aufgaben'}>
                <section class="ff-block">
                  <div class="ff-line">
                    <h2>{blockLabels[b]}</h2>
                    <a
                      href={
                        b === 'b_post'
                          ? '#/mail'
                          : b === 'b_termine'
                            ? '#/calendar/week'
                            : '#/tasks'
                      }
                    >
                      Öffnen
                    </a>
                  </div>
                  <Links
                    items={
                      b === 'b_post'
                        ? destinations.slice(1, 4)
                        : b === 'b_termine'
                          ? destinations.slice(4, 6)
                          : destinations
                              .filter((d) => d.group === 'Aufgaben & Abschluss')
                              .slice(1, 4)
                    }
                  />
                </section>
              </Match>
            </Switch>
          )}
        </For>
      </div>
    </>
  );
  const Detail = (p: { row: Entry }) => {
    const r = () => p.row;
    const receivable = () => r().status === 'receivable';
    const isInvoice = () => receivable() && r().doc === invoice.document;
    return (
      <>
        <div class="ff-line ff-wrap">
          <Button
            variant="ghost"
            onClick={() => {
              setSelected('');
              setDraft('');
              setConfirm('');
              setMessage('');
              setUndo(undefined);
            }}
          >
            ← Zurück
          </Button>
          <span class="ff-sub">
            {r().id} · {day(r().date)}2026 · {r().account}
          </span>
        </div>
        <div class="ff-line ff-wrap">
          <h1>{r().name}</h1>
          <h1>{euro(r().amount)}</h1>
        </div>
        <div
          class="ff-grid"
          onClick={(event) => {
            // Remember the outgoing case on the finance history entry, even
            // when the router has re-created it after an earlier Back.
            if (event.target.closest('a[href]')) {
              window.history.replaceState(
                { ...window.history.state, financeEntry: r().id },
                ''
              );
            }
          }}
        >
          <section class="ff-block">
            <div class="ff-line">
              <h2>{receivable() ? 'Ausgangsrechnung' : 'Belegabgleich'}</h2>
              <Badge variant="accent">{statuses[r().status]}</Badge>
            </div>
            <For
              each={[
                ['Referenz', r().reference],
                ['Kategorie', r().category],
                ['Netto', euro(r().amount - r().vat)],
                ['USt', euro(r().vat)],
                ['Brutto', euro(r().amount)],
              ]}
            >
              {(pair) => (
                <div class="ff-line ff-rule">
                  <span>{pair[0]}</span>
                  <strong>{pair[1]}</strong>
                </div>
              )}
            </For>
            <p>{r().note}</p>
            <Show when={r().due}>
              <p>
                Fällig am {day(r().due ?? '')}
                {r().due?.slice(0, 4)}
              </p>
            </Show>
            <div class="ff-actions">
              <Show when={r().status !== 'missing' ? r().doc : undefined}>
                {(doc) => <a href={docHref(doc())}>Originalbeleg öffnen</a>}
              </Show>
              <Show when={isInvoice()}>
                <a href={contactHref}>Theresa Aigner</a>
              </Show>
              <Show when={r().company}>
                {(company) => <a href={companyHref(company())}>Firmenakte</a>}
              </Show>
            </div>
            <Show when={r().id === 'B-1048' && r().status !== 'missing'}>
              <div class="ff-receipt">
                <strong>RE-8042 · Bürobedarf Donau GmbH</strong>
                <p>8 Kartons Kopierpapier zu 50,00 € netto</p>
                <p>400,00 € + 80,00 € USt = 480,00 €</p>
                <small>Demo-Beleg aus dem Postfach · 11.12.2026</small>
              </div>
            </Show>
          </section>
          <section class="ff-block" classList={{ 'ff-comparison': isInvoice() }}>
            <div class="ff-line">
              <h2>
                {isInvoice()
                  ? 'Lizenzen abgleichen'
                  : receivable()
                    ? 'Zahlung klären'
                    : 'Prüfung'}
              </h2>
            </div>
            <Show when={!isInvoice()} fallback={<InvoiceReview store={store} />}>
              <Show
                when={!state().closed}
                fallback={
                  <p>
                    Die Periode ist geschlossen. Du kannst sie im Quartal wieder öffnen.
                  </p>
                }
              >
                <Switch>
                  <Match when={r().status === 'suggested'}>
                    <p>
                      Der Beleg passt zu Betrag, Firma und Referenz. Ordne ihn zuerst zu und
                      prüfe danach die Freigabe.
                    </p>
                    <div class="ff-actions">
                      <Button onClick={() => update(r(), 'review', 'Beleg zugeordnet')}>
                        Beleg zuordnen
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => update(r(), 'missing', 'Vorschlag abgelehnt')}
                      >
                        Passt nicht
                      </Button>
                    </div>
                  </Match>
                  <Match when={r().status === 'review'}>
                    <p>
                      Bitte Betrag und Kategorie gegen den Beleg prüfen. Die Freigabe zählt
                      für den lokalen Quartalsentwurf.
                    </p>
                    <div class="ff-actions">
                      <Button
                        onClick={() => update(r(), 'approved', 'Buchung freigegeben')}
                      >
                        Freigeben
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => update(r(), 'missing', 'Zuordnung aufgehoben')}
                      >
                        Passt nicht
                      </Button>
                    </div>
                  </Match>
                  <Match when={r().status === 'missing' || receivable()}>
                    <p>
                      {receivable()
                        ? 'Die Zahlung steht aus.'
                        : 'Für diese Zahlung fehlt ein passender Beleg.'}{' '}
                      Die Buchhaltung kann das in einer Aufgabe klären.
                    </p>
                    <Show
                      when={!taskFor(r())}
                      fallback={
                        <a href={taskHref(taskFor(r())!)}>Gespeicherte Aufgabe öffnen</a>
                      }
                    >
                      <Show
                        when={!draft()}
                        fallback={
                          <>
                            <label>
                              Aufgabenentwurf
                              <Input
                                aria-label="Aufgabenentwurf"
                                value={draft()}
                                onInput={(e) => setDraft(e.currentTarget.value)}
                              />
                            </label>
                            <div class="ff-actions">
                              <Button
                                disabled={!draft().trim()}
                                onClick={() => makeTask(r())}
                              >
                                Aufgabe speichern
                              </Button>
                              <Button variant="ghost" onClick={() => setDraft('')}>
                                Verwerfen
                              </Button>
                            </div>
                          </>
                        }
                      >
                        <Button
                          onClick={() =>
                            setDraft(
                              'Bitte ' +
                                (receivable() ? 'Zahlungseingang zu ' : 'Beleg für ') +
                                r().reference +
                                ' von ' +
                                r().name +
                                ' über ' +
                                euro(Math.abs(r().amount)) +
                                (receivable() ? ' prüfen.' : ' anfordern.')
                            )
                          }
                        >
                          {receivable() ? 'Rückfrage vorbereiten' : 'Beleg anfordern'}
                        </Button>
                      </Show>
                    </Show>
                    <Show when={!receivable() && !draft()}>
                      <div class="ff-actions">
                        <Button
                          variant="outline"
                          onClick={() => update(r(), 'private', 'Als privat markiert')}
                        >
                          Privat
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => update(r(), 'exempt', 'Ausnahme erfasst')}
                        >
                          Kein Beleg nötig
                        </Button>
                        <Show when={r().doc || r().id === 'B-1048'}>
                          <Button
                            variant="ghost"
                            onClick={() => update(r(), 'review', 'Beleg erneut zugeordnet')}
                          >
                            Erneut zuordnen
                          </Button>
                        </Show>
                      </div>
                    </Show>
                  </Match>
                  <Match when={true}>
                    <p>Der Vorgang ist geklärt.</p>
                    <Button
                      variant="outline"
                      onClick={() =>
                        update(
                          r(),
                          r().status === 'approved' ? 'review' : 'missing',
                          'Prüfung wieder geöffnet'
                        )
                      }
                    >
                      Erneut prüfen
                    </Button>
                  </Match>
                </Switch>
                <Show when={undo() && undo()?.after === r()}>
                  <Button variant="ghost" onClick={revert}>
                    Rückgängig
                  </Button>
                </Show>
              </Show>
              <small>Änderungen bleiben in der Demo.</small>
              <Show when={queue().some((q) => q.id !== r().id)}>
                <div class="ff-rule">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const next = queue().find((q) => q.id !== r().id);
                      if (next) show(next);
                    }}
                  >
                    Nächster Prüffall →
                  </Button>
                </div>
              </Show>
            </Show>
          </section>
        </div>
      </>
    );
  };
  const Ledger = () => (
    <>
      <div class="ff-line ff-wrap">
        <h1>Buchungen</h1>
        <div class="ff-actions">
          <Button variant="outline" onClick={() => navigate('Quellen')}>
            Importieren
          </Button>
          <Button disabled={!visible().length} onClick={() => download(visible())}>
            CSV exportieren
          </Button>
        </div>
      </div>
      <div class="ff-line ff-wrap">
        <Tabs
          aria-label="Buchungsfilter"
          wrap
          options={filters.map((f) => ({ value: f, label: f }))}
          value={filter()}
          onChange={(v: Filter) => setFilter(v)}
        />
        <div class="ff-search">
          <Input
            aria-label="Buchungen suchen"
            placeholder="Firma, Konto oder Referenz"
            value={term()}
            onInput={(e) => setTerm(e.currentTarget.value)}
          />
        </div>
      </div>
      <div class="ff-line">
        <span class="ff-sub">{visible().length} Treffer</span>
        <strong>{euro(sum(visible()))}</strong>
      </div>
      <section class="ff-block">
        <For
          each={visible()}
          fallback={
            <div class="ff-line">
              Keine passenden Einträge.
              <Button variant="ghost" onClick={() => list()}>
                Filter löschen
              </Button>
            </div>
          }
        >
          {(r) => <Row r={r} />}
        </For>
      </section>
    </>
  );
  const Sources = () => (
    <>
      <h1>Quellen</h1>
      <p class="ff-sub">
        Simulierte Verbindungen · letzter Datenstand 11.12.2026. Pausieren erhält alle
        vorhandenen Buchungen.
      </p>
      <section class="ff-block">
        <For each={sources}>
          {(s) => (
            <div class="ff-row ff-wrap">
              <div>
                <strong>{s[0]}</strong>
                <small>
                  {s[1]} · {state().sources.includes(s[0]) ? 'Aktiv' : 'Pausiert'}
                </small>
              </div>
              <Show when={bank().has(s[0])}>
                <Button variant="ghost" onClick={() => list('Alle', s[0])}>
                  {euro(bank().get(s[0]) ?? 0)} →
                </Button>
              </Show>
              <Show when={s[2]}>{(href) => <a href={href()}>Öffnen</a>}</Show>
              <Button
                variant="outline"
                onClick={() => {
                  const enabled = state().sources.includes(s[0]);
                  save(
                    {
                      sources: enabled
                        ? state().sources.filter((v) => v !== s[0])
                        : [...state().sources, s[0]],
                    },
                    s[0] + (enabled ? ' pausiert' : ' aktiviert')
                  );
                }}
              >
                {state().sources.includes(s[0]) ? 'Pausieren' : 'Aktivieren'}
              </Button>
            </div>
          )}
        </For>
      </section>
      <section class="ff-block">
        <h2>CSV importieren</h2>
        <p>
          Bitte nur erfundene Daten im Format der Vorlage verwenden. Doppelte Buchungen
          werden übersprungen.
        </p>
        <input
          hidden
          ref={file}
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const f = e.currentTarget.files?.[0];
            file.value = '';
            if (!f) return;
            setStaged(undefined);
            setMessage('');
            if (f.size > 1000000) {
              setMessage('Bitte eine Datei unter 1 MB verwenden.');
              return;
            }
            try {
              importText(await f.text());
            } catch {
              setMessage('Datei konnte nicht gelesen werden.');
            }
          }}
        />
        <div class="ff-actions">
          <Button disabled={state().closed} onClick={() => file.click()}>
            CSV auswählen
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              download([
                {
                  id: 'IMP-01',
                  date: '2026-12-10',
                  name: 'Donaublick Papier KG',
                  reference: 'DO-01',
                  amount: -6000,
                  vat: -1000,
                  category: 'Papier',
                  account: 'Wise',
                  status: 'suggested',
                },
              ])
            }
          >
            Vorlage laden
          </Button>
        </div>
        <Show when={staged()}>
          {(s) => (
            <div>
              <p>
                {s().entries.length} neu · {s().duplicates} doppelt · {s().errors.length}{' '}
                Fehler
              </p>
              <For each={s().errors.slice(0, 4)}>{(error) => <p>{error}</p>}</For>
              <div class="ff-actions">
                <Button
                  disabled={state().closed || !!s().errors.length || !s().entries.length}
                  onClick={importRows}
                >
                  Import bestätigen
                </Button>
                <Button variant="ghost" onClick={() => setStaged(undefined)}>
                  Abbrechen
                </Button>
              </div>
            </div>
          )}
        </Show>
      </section>
    </>
  );
  const Quarter = () => (
    <>
      <div class="ff-line ff-wrap">
        <h1>4. Quartal 2026</h1>
        <Badge variant={state().closed ? 'success' : 'outline'}>
          {state().closed ? 'Abgeschlossen' : 'In Vorbereitung'}
        </Badge>
      </div>
      <section class="ff-block">
        <h2>Vorbereitung für die Steuerberatung</h2>
        <button class="ff-row" onClick={() => list('Zu prüfen')}>
          <div>
            <strong>Ungeklärte Vorgänge</strong>
            <small>
              {queue().length} von {rows().length - open().length} Bankumsätzen
            </small>
          </div>
          <strong>{euro(sum(queue()))} →</strong>
        </button>
        <button class="ff-row" onClick={() => list('Freigegeben')}>
          <div>
            <strong>USt-Saldo der freigegebenen Buchungen</strong>
            <small>Rechenbeispiel aus den erfassten Steuerbeträgen</small>
          </div>
          <strong>{euro(vat())} →</strong>
        </button>
        <Links
          items={destinations.filter((d) =>
            [
              'Umsatzsteuervoranmeldung',
              'Jahresabschluss 2026',
              'Checkliste zum Jahresabschluss',
            ].includes(d.label)
          )}
        />
        <div class="ff-actions">
          <Button variant="outline" onClick={() => download(rows())}>
            Gesamtes Quartal als CSV
          </Button>
          <Button onClick={() => setConfirm('quarter')}>
            {state().closed ? 'Quartal wieder öffnen' : 'Abschluss vorbereiten'}
          </Button>
        </div>
        <Show when={confirm() === 'quarter'}>
          <p>
            {state().closed
              ? 'Buchungen lassen sich danach wieder bearbeiten.'
              : 'Die Demo sperrt die Periode für Änderungen. ' +
                queue().length +
                ' ungeklärte Vorgänge bleiben als Ausnahmen sichtbar.'}{' '}
            Es erfolgt keine Übermittlung.
          </p>
          <div class="ff-actions">
            <Button
              onClick={() => {
                save(
                  { closed: !state().closed },
                  state().closed
                    ? 'Quartal wieder geöffnet'
                    : 'Quartal mit ' + queue().length + ' Ausnahmen abgeschlossen'
                );
                setConfirm('');
              }}
            >
              {state().closed ? 'Öffnen bestätigen' : 'Abschluss bestätigen'}
            </Button>
            <Button variant="ghost" onClick={() => setConfirm('')}>
              Abbrechen
            </Button>
          </div>
        </Show>
      </section>
    </>
  );
  const Tools = () => (
    <>
      <div class="ff-line ff-wrap">
        <h1>Werkzeuge</h1>
        <div class="ff-search">
          <Input
            aria-label="Werkzeuge suchen"
            placeholder="Aufgabe, Beleg oder Firma"
            value={term()}
            onInput={(e) => setTerm(e.currentTarget.value)}
          />
        </div>
      </div>
      <p class="ff-sub">
        {destinations.length} Wege in den Arbeitsbereich · Die Links öffnen die zugehörigen
        Macro-Ansichten.
      </p>
      <div class="ff-grid">
        <For each={[...new Set(destinations.map((d) => d.group))]}>
          {(g) => {
            const items = () =>
              destinations.filter(
                (d) =>
                  d.group === g &&
                  normalize(g + d.detail + d.label).includes(normalize(term()))
              );
            return (
              <Show when={items().length}>
                <section class="ff-block">
                  <h2>{g}</h2>
                  <Links items={items()} />
                </section>
              </Show>
            );
          }}
        </For>
      </div>
      <Show
        when={
          !destinations.some((d) =>
            normalize(d.group + d.detail + d.label).includes(normalize(term()))
          )
        }
      >
        <p>Kein Werkzeug gefunden.</p>
      </Show>
    </>
  );
  return (
    <div class="ff-root" ref={viewport} data-finance="" lang="de">
      <div class="ff-body">
        <Show when={!active()}>
          <header class="ff-line ff-wrap">
            <div class="ff-actions">
              <strong>Finanzen</strong>
              <Badge variant="outline">Offline-Demo</Badge>
            </div>
            <div class="ff-actions">
              <Show when={state().closed}>
                <Badge variant="secondary">Q4 geschlossen</Badge>
              </Show>
              <Button
                variant={ask() ? 'secondary' : 'primary'}
                onClick={() => setAsk(!ask())}
              >
                {ask() ? 'Schließen' : 'Finanzen fragen'}
              </Button>
            </div>
          </header>
          <nav class="ff-nav" aria-label="Finanzmodul">
            <Tabs
              aria-label="Finanzansicht"
              wrap
              options={pages.map((p) => ({ value: p, label: p }))}
              value={page()}
              onChange={(p: Page) => navigate(p)}
            />
          </nav>
          <Show when={ask()}>
            <Ask />
          </Show>
        </Show>
        <Show when={message()}>
          <div role="status" class="ff-notice ff-line">
            <span>{message()}</span>
            <Button variant="ghost" size="sm" onClick={() => setMessage('')}>
              OK
            </Button>
          </div>
        </Show>
        <Switch>
          <Match when={active()}>
            <Detail row={active()!} />
          </Match>
          <Match when={page() === 'Übersicht'}>
            <Overview />
          </Match>
          <Match when={page() === 'Buchungen'}>
            <Ledger />
          </Match>
          <Match when={page() === 'Quellen'}>
            <Sources />
          </Match>
          <Match when={page() === 'Quartal'}>
            <Quarter />
          </Match>
          <Match when={page() === 'Werkzeuge'}>
            <Tools />
          </Match>
          <Match when={page() === 'Aktivität'}>
            <h1>Aktivität</h1>
            <section class="ff-block">
              <For each={state().history}>
                {(item) => (
                  <div class="ff-row">
                    <div>
                      <strong>{item.label}</strong>
                      <small>
                        {new Date(item.at).toLocaleString('de-AT')} ·{' '}
                        {item.id ?? 'Finanzen'}
                      </small>
                    </div>
                    <Show when={item.task}>
                      {(t) => <a href={taskHref(t())}>Aufgabe</a>}
                    </Show>
                    <Show when={item.id}>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          const r = rows().find((r) => r.id === item.id);
                          if (r) show(r);
                        }}
                      >
                        Zum Vorgang →
                      </Button>
                    </Show>
                  </div>
                )}
              </For>
              <div class="ff-row">
                <div>
                  <strong>Demodaten bereit</strong>
                  <small>
                    11.12.2026 · Zwei Bankkonten, {rows().length - open().length} Umsätze
                    und {open().length} Forderungen
                  </small>
                </div>
              </div>
            </section>
          </Match>
          <Match when={page() === 'Einrichtung'}>
            <h1>Einrichtung</h1>
            <section class="ff-block">
              <h2>Alpenblick Software GmbH</h2>
              <p>
                Wien · EUR · 4. Quartal 2026 · Alle Werte sind erfunden. Die Ansichten
                ändern die Reihenfolge der Bausteine und keine Zugriffsrechte.
              </p>
              <div class="ff-actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    navigate('Übersicht');
                    setEdit(true);
                  }}
                >
                  Übersicht anpassen
                </Button>
                <Button variant="outline" onClick={() => navigate('Quellen')}>
                  Quellen verwalten
                </Button>
              </div>
              <Links items={destinations.slice(-2)} />
            </section>
            <section class="ff-block">
              <h2>Demo zurücksetzen</h2>
              <p>
                Entfernt lokale Änderungen an Buchungen, Importen, Ansichten und Verlauf. In
                Macro gespeicherte Aufgaben und andere Bereiche bleiben erhalten.
              </p>
              <Show
                when={confirm() === 'reset'}
                fallback={
                  <Button variant="outline" onClick={() => setConfirm('reset')}>
                    Finanzdaten zurücksetzen
                  </Button>
                }
              >
                <div class="ff-actions">
                  <Button
                    variant="danger"
                    onClick={() => {
                      save(start());
                      setUndo(undefined);
                      navigate('Übersicht');
                      setMessage('Finanzdaten zurückgesetzt');
                    }}
                  >
                    Zurücksetzen bestätigen
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm('')}>
                    Abbrechen
                  </Button>
                </div>
              </Show>
            </section>
          </Match>
        </Switch>
      </div>
    </div>
  );
}
