import { fireAndForget } from '@core/util/fireAndForget';
import BankIcon from '@phosphor/bank.svg';
import CalendarIcon from '@phosphor/calendar-blank.svg';
import DoneIcon from '@phosphor/check-square.svg';
import CheckListIcon from '@phosphor/clipboard-text.svg';
import ClockIcon from '@phosphor/clock.svg';
import MailIcon from '@phosphor/envelope-simple.svg';
import FolderIcon from '@phosphor/folder-open.svg';
import PencilIcon from '@phosphor/pencil.svg';
import ReceiptIcon from '@phosphor/receipt.svg';
import SparkleIcon from '@phosphor/sparkle.svg';
import WalletIcon from '@phosphor/wallet.svg';
import {
  executeEmailFollowup,
  useEmailFollowupQuery,
} from '@queries/reminders/email-followup';
import {
  Badge,
  Button,
  Card,
  CountBadge,
  Hotkey,
  Input,
  Item,
  NavRow,
  Panel,
  ProgressRing,
  Scroll,
  Tabs,
} from '@ui';
import {
  createMemo,
  createSignal,
  For,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import PdfJsWorker from '../../../features/block-pdf/PdfViewer/pdfjs-worker?worker';
import moserProof from '../../assets/documents-editors/honorarnote-moser.de.pdf?inline';
import rzProof from '../../assets/documents-editors/rechnung-rz-sued.de.pdf?inline';
import { emailDocument } from '../../assets/email/documents';
import { TPD } from '../../handlers/tasks-projects-databases/model';
import { optionLabel } from '../../handlers/tasks-projects-databases/properties';
import {
  taskStatus,
  tasksTable,
} from '../../handlers/tasks-projects-databases/tasks';
import { invoice } from '../../seed/email/invoice';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { day, Projection } from './chart';
import {
  companyHref,
  contactHref,
  destinations,
  docHref,
  taskHref,
  threadHref,
} from './destinations';
import {
  csv,
  type Entry,
  euro,
  parseCsv,
  type Status,
  statuses,
} from './ledger';
import { accountSnapshot } from './snapshot';
import {
  accounts,
  type Block,
  blockLabels,
  linkedReceipt,
  normalize,
  pending,
  preset,
  type Role,
  receiptTask,
  type State,
  start,
  sum,
} from './state';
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
const filters = [
  'Alle',
  'Zu prüfen',
  'Beleg fehlt',
  'Forderungen',
  'Freigegeben',
  'Mit Aufgabe',
  'Entwürfe',
] as const;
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
  link.download = 'Buchungen-Q4-2026.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

// The customer invoice is compared against the agreement, the order and the
// customer's email. Its reminder uses Macro's own email follow-up.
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
  const reminder = () =>
    followup.data?.state === 'pending' ? followup.data : undefined;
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
          ? {
              type: 'remove',
              operationId,
              expectedRevision: previous.revision,
              undo: true,
            }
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
  const reminderText = () => {
    if (error() || followup.isError)
      return 'Erinnerung nicht verfügbar. Bitte im Postfach prüfen.';
    const pending = reminder();
    if (!pending) return 'Die E-Mail wird bis zur Erinnerung zurückgestellt.';
    const at = new Date(pending.remindAt).toLocaleString('de-AT', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    return `Zurück im Posteingang am ${at}.`;
  };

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
        Auf der Rechnung fehlt <strong>{invoice.order}</strong>. Vertrag und
        Bestellung ergeben {invoice.seats + invoice.extension.seats} Plätze.
        Gehören die {invoice.requested - invoice.seats} zusätzlich genutzten
        Lizenzen zur Bestellung für Hallein?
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
          onClick={() =>
            fireAndForget(toggleReminder(), 'finance.invoice-reminder')
          }
        >
          {saving()
            ? 'Speichert …'
            : reminder()
              ? 'Erinnerung entfernen'
              : 'Morgen um 9 Uhr erinnern'}
        </Button>
      </div>
      <small role="status">{reminderText()}</small>
    </>
  );
}

export function AccountsView(props: { store: DemoStore }) {
  const store = props.store;
  const key = 'finance:v1:' + store.session.userId;
  const snapshot = accountSnapshot();
  const read = () =>
    snapshot.read(store.kv.get<State | string>(key)) ?? start();
  const [state, setState] = createSignal(read());
  const [taskRevision, setTaskRevision] = createSignal(0);
  onCleanup(
    store.on((c) => {
      if (c.table === 'tpd_tasks') setTaskRevision((revision) => revision + 1);
      if (c.table === 'kv' && c.id === key) setState(read());
    })
  );
  const [page, setPage] = createSignal<Page>('Übersicht');
  const [filter, setFilter] = createSignal<Filter>('Alle');
  const [term, setTerm] = createSignal('');
  const [question, setQuestion] = createSignal('');
  const [answer, setAnswer] = createSignal('');
  const [ask, setAsk] = createSignal(false);
  const [selected, setSelected] = createSignal('');
  const [message, setMessage] = createSignal('');
  // Task text stays in memory in this mounted pane. An empty input is still a draft.
  const [drafts, setDrafts] = createSignal<ReadonlyMap<string, string>>(
    new Map()
  );
  const draft = () => drafts().get(selected()) ?? '';
  const writing = () => drafts().has(selected());
  function setDraft(text: string) {
    if (!writing())
      requestAnimationFrame(() => {
        viewport
          .querySelector<HTMLElement>(
            '.ff-detail input[aria-label="Aufgabenentwurf"]'
          )
          ?.focus();
      });
    setDrafts(new Map(drafts()).set(selected(), text));
  }
  function discardDraft() {
    const next = new Map(drafts());
    next.delete(selected());
    setDrafts(next);
    recoverFocus();
  }
  const [reviewIds, setReviewIds] = createSignal<string[]>([]);
  const [collection, setCollection] = createSignal('');
  const [focusMode, setFocusMode] = createSignal(false);
  let returnTop = 0;
  let originActivity = '';
  // Only reclaim focus if this split owned it before the responsive layout
  // hid an element. Resizing an unrelated Macro panel must not steal focus.
  onMount(() => {
    let owned: HTMLElement | null = null;
    const mark = (e: FocusEvent) => {
      owned =
        e.target instanceof HTMLElement && e.target.closest('.ff-review')
          ? e.target
          : null;
    };
    viewport.addEventListener('focusin', mark);
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!viewport.isConnected || !selected() || !owned?.isConnected) return;
        if (
          !owned.getClientRects().length &&
          (document.activeElement === document.body ||
            document.activeElement === owned)
        ) {
          viewport
            .querySelector<HTMLElement>('.ff-detail')
            ?.focus({ preventScroll: true });
        }
        revealCurrent();
      });
    });
    observer.observe(viewport);
    onCleanup(() => {
      viewport.removeEventListener('focusin', mark);
      observer.disconnect();
      cancelAnimationFrame(frame);
    });
  });
  function revealCurrent() {
    const current = viewport.querySelector<HTMLElement>(
      '[data-review][aria-current="true"]'
    );
    if (current?.offsetWidth) current.scrollIntoView({ block: 'nearest' });
  }
  function toggleFocus() {
    setFocusMode(!focusMode());
    if (!focusMode()) requestAnimationFrame(revealCurrent);
  }
  const [confirm, setConfirm] = createSignal('');
  const [edit, setEdit] = createSignal(false);
  const [undo, setUndo] = createSignal<{ before: Entry; after: Entry }>();
  const [staged, setStaged] = createSignal<ReturnType<typeof parseCsv>>();
  const [fileText, setFileText] = createSignal('');
  let viewport!: HTMLDivElement;
  let scrollPort!: HTMLDivElement;
  let file!: HTMLInputElement;
  const rows = () => state().entries;
  const queue = createMemo(() => rows().filter(pending));
  const open = createMemo(() =>
    rows().filter((r) => r.status === 'receivable')
  );
  const late = () => open().filter((r) => r.due && r.due < '2026-12-11');
  const bank = createMemo(() => accounts(rows()));
  const balance = () => Array.from(bank().values()).reduce((a, b) => a + b, 0);
  const active = () => rows().find((r) => r.id === selected());
  const currentBlocks = () => state().blocks[state().role];
  // Only keep the reference, never a draft, amount or document, after a handoff.
  const resumeKey = key + ':handoff';
  const [last, setLast] = createSignal(readHandoff());
  function readHandoff() {
    try {
      return sessionStorage.getItem(resumeKey) ?? '';
    } catch {
      return '';
    }
  }
  function remember(id: string) {
    setLast(id);
    try {
      if (id) sessionStorage.setItem(resumeKey, id);
      else sessionStorage.removeItem(resumeKey);
    } catch {
      // Private browsing can disallow session storage.
    }
  }
  const resume = () => rows().find((r) => r.id === last());
  function rememberLink(event: MouseEvent) {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest('a[href^="#/"]') &&
      active()
    ) {
      remember(selected());
    }
  }
  const [preview, setPreview] = createSignal(false);
  // The customer invoice is generated, so the preview shows the very same
  // document as the email attachment and Drive.
  const inlinePdf = (url: string) => () =>
    fetch(url).then((response) => response.arrayBuffer());
  const proofs = new Map<string, () => Promise<ArrayBuffer | Uint8Array>>([
    ['rechnung-rz-sued', inlinePdf(rzProof)],
    ['honorarnote-moser', inlinePdf(moserProof)],
    [
      invoice.document,
      async () => {
        const file = emailDocument(invoice.attachment, 'de');
        if (!file) throw Error('Missing invoice attachment');
        return file.bytes;
      },
    ],
  ]);
  const proofKey = () => {
    const row = active();
    if (row?.doc && row.status !== 'missing' && proofs.has(row.doc))
      return row.doc;
  };
  function Proof(p: { doc: string }) {
    const figure = document.createElement('figure');
    figure.className = 'ff-proof';
    const caption = document.createElement('figcaption');
    caption.setAttribute('role', 'status');
    caption.textContent = 'Beleg wird geladen …';
    const canvas = document.createElement('canvas');
    canvas.hidden = true;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Erste Seite des Originalbelegs');
    figure.append(canvas, caption);
    let stopped = false;
    let dispose: (() => Promise<void>) | undefined;
    onCleanup(() => {
      stopped = true;
      dispose?.().catch(() => {});
    });
    onMount(async () => {
      try {
        const load = proofs.get(p.doc);
        if (!load) return;
        const [mod, source] = await Promise.all([import('pdfjs-dist'), load()]);
        if (stopped) return;
        const pdf =
          (mod as unknown as { default?: typeof import('pdfjs-dist') })
            .default ?? mod;
        if (!pdf.GlobalWorkerOptions.workerPort)
          pdf.GlobalWorkerOptions.workerPort = new PdfJsWorker();
        const task = pdf.getDocument({
          data: new Uint8Array(source),
          isEvalSupported: false,
        });
        dispose = async () => {
          await task.destroy();
        };
        const doc = await task.promise;
        if (stopped) return;
        const page = await doc.getPage(1);
        if (stopped) return;
        const base = page.getViewport({ scale: 1 });
        const area = page.getViewport({ scale: 1200 / base.width });
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error('canvas');
        canvas.width = Math.ceil(area.width);
        canvas.height = Math.ceil(area.height);
        await page.render({ canvasContext: ctx, viewport: area }).promise;
        if (stopped) return;
        canvas.hidden = false;
        caption.textContent =
          'Seite 1 von ' + doc.numPages + ' · Zum Vergrößern anklicken';
        figure.dataset.ready = 'true';
        canvas.tabIndex = 0;
        canvas.setAttribute('role', 'button');
        const zoom = () => {
          const large = figure.classList.toggle('ff-zoom');
          canvas.setAttribute('aria-pressed', String(large));
          caption.textContent =
            'Seite 1 von ' +
            doc.numPages +
            (large ? ' · Verkleinern' : ' · Zum Vergrößern anklicken');
          if (!large) figure.scrollTo(0, 0);
        };
        canvas.onclick = zoom;
        canvas.onkeydown = (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            zoom();
          }
        };
      } catch {
        if (!stopped)
          caption.textContent =
            'Vorschau nicht verfügbar. Öffne den Originalbeleg in Drive.';
      }
    });
    return figure;
  }
  function recoverFocus() {
    requestAnimationFrame(() => {
      if (
        !viewport.isConnected ||
        !selected() ||
        document.activeElement !== document.body
      )
        return;
      const current = viewport.querySelector<HTMLElement>(
        '[data-review][aria-current="true"]'
      );
      const detail = viewport.querySelector<HTMLElement>('.ff-detail');
      (current?.offsetWidth ? current : detail)?.focus({ preventScroll: true });
    });
  }
  function onFinanceKey(event: KeyboardEvent) {
    const target = event.target;
    if (
      !(target instanceof HTMLElement) ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.isComposing ||
      target.closest(
        '[role="dialog"], [role="menu"], [role="tablist"], [role="radiogroup"]'
      )
    )
      return;
    if (target.matches('input[aria-label="Buchungen suchen"]')) {
      if (event.key === 'Escape' && term()) setTerm('');
      else if (event.key === 'ArrowDown' && visible().length)
        viewport.querySelector<HTMLElement>('[data-entry]')?.focus();
      else if (event.key === 'Enter' && visible().length === 1)
        show(visible()[0]);
      else return;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (target.closest('input, textarea, select, [contenteditable]')) return;
    if (event.key === ' ' && target.matches('[data-review]') && proofKey()) {
      if (!event.repeat) setPreview(!preview());
    } else if (event.key === 'Escape' && !confirm()) {
      if (ask()) setAsk(false);
      else if (preview()) {
        setPreview(false);
        recoverFocus();
      } else if (active() && focusMode()) toggleFocus();
      else if (active()) backToList();
      else if (edit()) setEdit(false);
      else return;
    } else {
      const step =
        event.key === 'j' || event.key === 'ArrowDown'
          ? 1
          : event.key === 'k' || event.key === 'ArrowUp'
            ? -1
            : 0;
      if (!step || ask()) return;
      if (target.closest('.ff-review')) {
        if (event.key.startsWith('Arrow') && !target.matches('[data-review]'))
          return;
        stepTo(step);
      } else {
        if (!target.matches('[data-entry]')) return;
        const entries = Array.from(
          viewport.querySelectorAll<HTMLElement>('[data-entry]')
        );
        const next = entries.indexOf(target) + step;
        if (next < 0 && page() === 'Buchungen')
          viewport
            .querySelector<HTMLElement>('input[aria-label="Buchungen suchen"]')
            ?.focus();
        else entries[next]?.focus();
      }
    }
    event.preventDefault();
    event.stopPropagation();
  }
  function backToList() {
    const before = selected();
    const position = index();
    setPreview(false);
    setSelected('');
    setConfirm('');
    setMessage('');
    setUndo(undefined);
    setFocusMode(false);
    requestAnimationFrame(() => {
      if (!viewport.isConnected || selected()) return;
      scrollPort.scrollTop = returnTop;
      const buttons = Array.from(
        viewport.querySelectorAll<HTMLElement>('[data-entry]')
      );
      const activity =
        originActivity && page() === 'Aktivität'
          ? Array.from(
              viewport.querySelectorAll<HTMLElement>('[data-activity]')
            )
              .find((el) => el.dataset.activity === originActivity)
              ?.querySelector('button')
          : undefined;
      const target =
        activity ??
        buttons.find((b) => b.dataset.entry === before) ??
        buttons[Math.min(position, buttons.length - 1)];
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest' });
      } else
        viewport.querySelector<HTMLElement>('.ff-nav [data-checked]')?.focus();
    });
  }
  function related(r: Entry) {
    const labels =
      r.company === 'kaltenbach'
        ? [
            'Korrektur der Rechnung 2026-1187',
            'Nachbestellung Kaltenbach',
            'Rahmenvertrag Kaltenbach',
          ]
        : r.company === 'moser'
          ? ['Unterlagen für die Steuerberatung', 'Termin mit Moser']
          : r.company === 'rzsued'
            ? ['Rechnungsordner', 'Umsatzsteuervoranmeldung']
            : r.status === 'receivable'
              ? ['Offene Forderungen']
              : [];
    return destinations.filter((item) => labels.includes(item.label));
  }
  const vat = () =>
    rows()
      .filter((r) => r.status === 'approved')
      .reduce((n, r) => n + r.vat, 0);
  const visible = createMemo(() =>
    rows().filter((r) => {
      if (filter() === 'Zu prüfen' && !pending(r)) return false;
      if (filter() === 'Beleg fehlt' && r.status !== 'missing') return false;
      if (filter() === 'Forderungen' && r.status !== 'receivable') return false;
      if (filter() === 'Mit Aufgabe' && !taskFor(r)) return false;
      if (filter() === 'Entwürfe' && !drafts().has(r.id)) return false;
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
  function save(
    changes: Partial<State>,
    label?: string,
    id?: string,
    task?: string
  ) {
    const next = { ...state(), ...changes };
    if (label) {
      next.history = [
        { at: new Date().toISOString(), label, id, task },
        ...state().history,
      ];
      setMessage(label);
    }
    store.kv.set(key, snapshot.write(next));
    store
      .flush()
      .catch(() =>
        setMessage('Der Browser konnte die Änderungen nicht speichern.')
      );
  }
  function navigate(p: Page) {
    setPreview(false);
    setSelected('');
    setPage(p);
    setFilter('Alle');
    setTerm('');
    setFocusMode(false);
    setConfirm('');
    setMessage('');
    setEdit(false);
    setStaged(undefined);
    setFileText('');
    setAsk(false);
    setAnswer('');
    setQuestion('');
    scrollPort.scrollTop = 0;
    requestAnimationFrame(() => {
      const nav = viewport.querySelector('.ff-nav');
      const current = nav?.querySelector('[data-checked]');
      if (current && nav && nav.scrollWidth > nav.clientWidth) {
        current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  }
  function list(f: Filter = 'Alle', q = '') {
    navigate('Buchungen');
    setFilter(f);
    setTerm(q);
  }
  // Snapshot the order, never the objects. Approving a row must not displace
  // it while the user is checking the result or undoing the change.
  const review = createMemo(() => {
    const byId = new Map(rows().map((row) => [row.id, row] as const));
    return reviewIds().flatMap((id) => byId.get(id) ?? []);
  });
  const index = () => review().findIndex((item) => item.id === selected());
  const nextPending = createMemo(() => {
    const all = review();
    const i = index();
    if (i < 0) return;
    return [...all.slice(i + 1), ...all.slice(0, i)].find(pending);
  });
  function stepTo(step: number) {
    const next = review()[index() + step];
    if (next) show(next);
  }
  function show(r: Entry, activity = '') {
    if (r.id === selected()) return;
    if (!selected()) {
      returnTop = scrollPort.scrollTop;
      originActivity = activity;
      let group = rows();
      let title = 'Buchungen';
      if (page() === 'Buchungen' && visible().some((v) => v.id === r.id)) {
        group = visible();
        title = filter() === 'Alle' ? 'Buchungen' : filter();
        if (term().trim()) title += ' · ' + term().trim();
      } else if (pending(r)) {
        group = queue();
        title = 'Prüfliste';
      } else if (r.status === 'receivable') {
        group = open()
          .slice()
          .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''));
        title = 'Offene Posten';
      }
      setReviewIds(group.map((v) => v.id));
      setCollection(title);
    }
    if (r.id === last()) remember('');
    setPreview(false);
    setSelected(r.id);
    setConfirm('');
    setMessage('');
    setAsk(false);
    setUndo(undefined);
    scrollPort.scrollTop = 0;
    requestAnimationFrame(() => {
      if (!viewport.isConnected || selected() !== r.id) return;
      if (viewport.querySelector('.ff-detail input:focus')) return;
      const current = viewport.querySelector<HTMLElement>(
        '[data-review][aria-current="true"]'
      );
      const detail = viewport.querySelector<HTMLElement>('.ff-detail');
      if (detail) detail.scrollTop = 0;
      if (current?.offsetWidth) {
        current.focus({ preventScroll: true });
        current.scrollIntoView({ block: 'nearest' });
      } else detail?.focus({ preventScroll: true });
    });
  }
  function update(r: Entry, status: Status, label: string) {
    if (state().closed || writing() || active() !== r) return;
    if (status === 'missing') setPreview(false);
    const after = { ...r, status };
    setUndo({ before: r, after });
    discardDraft();
    setConfirm('');
    save(
      { entries: rows().map((v) => (v.id === r.id ? after : v)) },
      label,
      r.id
    );
  }
  function revert() {
    recoverFocus();
    const u = undo();
    if (!u || writing() || state().closed || active() !== u.after) return;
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
      if (taskFor(r)) {
        setMessage(
          'Es gibt bereits eine Aufgabe. Dein Entwurf bleibt zum Kopieren geöffnet.'
        );
        return;
      }
      const task = receiptTask(store, r, draft().trim());
      if (!state().history.some((h) => h.task === task))
        save({}, 'Aufgabe für die Buchhaltung gespeichert', r.id, task);
      discardDraft();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Bitte erneut versuchen.'
      );
    }
  }
  function taskFor(r: Entry) {
    taskRevision();
    const previous = state().history.find((h) => h.id === r.id && h.task)?.task;
    return linkedReceipt(store, r, previous);
  }
  function activityTask(id?: string, key?: string) {
    if (!key || !id) return;
    const entry = rows().find((row) => row.id === id);
    if (entry && taskFor(entry) === key) return key;
  }
  function rowMark(r: Entry) {
    return drafts().has(r.id) ? ' · Entwurf' : taskFor(r) ? ' · Aufgabe' : '';
  }
  function alsoShowTask(r: Entry) {
    return (
      taskFor(r) &&
      (writing() ||
        state().closed ||
        (r.status !== 'missing' && r.status !== 'receivable'))
    );
  }
  function importText(text: string) {
    const result = parseCsv(text, rows());
    if (
      result.entries.some((r) => r.date < '2026-10-01' || r.date > '2026-12-11')
    )
      result.errors.push(
        'Bitte nur Buchungen vom 01.10. bis 11.12.2026 verwenden.'
      );
    if (result.entries.length > 500)
      result.errors.push(
        'Die Demo unterstützt bis zu 500 neue Zeilen pro Datei.'
      );
    setFileText(text);
    setStaged(result);
    return result;
  }
  function importRows() {
    const result = importText(fileText());
    if (state().closed || !result.entries.length || result.errors.length)
      return;
    const entries = [...result.entries, ...rows()].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    save({ entries }, result.entries.length + ' Buchungen importiert');
    setStaged(undefined);
    setFileText('');
  }
  const taskLink = (r: Entry) => {
    const key = taskFor(r);
    return key ? taskHref(key) : undefined;
  };
  // The host supplies the list's spacing, focus treatment and typography.
  const Links = (p: { items: typeof destinations }) => (
    <For each={p.items}>
      {(d) => (
        <a class="ff-resource" href={d.href} title={d.label + ' · ' + d.detail}>
          <Item size="sm">
            <Item.Media class="ff-media">
              {d.href.startsWith('#/mail') ? (
                <MailIcon />
              ) : d.href.startsWith('#/calendar') ? (
                <CalendarIcon />
              ) : d.href.startsWith('#/tasks') ? (
                <DoneIcon />
              ) : d.href.startsWith('#/pdf') ? (
                <ReceiptIcon />
              ) : (
                <FolderIcon />
              )}
            </Item.Media>
            <Item.Content>
              <Item.Title>{d.label}</Item.Title>
              <Item.Description>{d.detail}</Item.Description>
            </Item.Content>
            <span class="ff-arrow" aria-hidden="true">
              ›
            </span>
          </Item>
        </a>
      )}
    </For>
  );
  const Row = (p: { r: Entry; short?: boolean }) => {
    const due = () => p.short && p.r.status === 'receivable' && p.r.due;
    const subtitle = () => {
      const date = due();
      if (date)
        return (
          (date < '2026-12-11' ? 'Überfällig seit ' : 'Fällig am ') + day(date)
        );
      return p.short
        ? statuses[p.r.status] + ' · ' + p.r.reference
        : p.r.reference + ' · ' + p.r.account;
    };
    return (
      <Button
        type="button"
        appearance="bare"
        variant="ghost"
        fullWidth
        class="ff-entry"
        data-entry={p.r.id}
        data-state={p.r.status}
        title={p.r.name + ' · ' + subtitle()}
        onClick={() => show(p.r)}
      >
        <Item size="sm">
          <Show when={!p.short}>
            <span class="ff-date">{day(p.r.date)}</span>
          </Show>
          <Item.Media class="ff-media">
            {p.r.status === 'missing' ? (
              <MailIcon />
            ) : p.r.status === 'suggested' ? (
              <SparkleIcon />
            ) : p.r.status === 'approved' ? (
              <DoneIcon />
            ) : p.r.status === 'receivable' ? (
              <ClockIcon />
            ) : (
              <ReceiptIcon />
            )}
          </Item.Media>
          <Item.Content>
            <Item.Title>{p.r.name}</Item.Title>
            <Item.Description>
              <Show when={!p.short}>
                <span class="ff-mobile">{statuses[p.r.status]} · </span>
              </Show>
              {subtitle()}
              {rowMark(p.r)}
            </Item.Description>
          </Item.Content>
          <Show when={!p.short}>
            <span class="ff-category">{p.r.category}</span>
            <span class="ff-status">
              <Badge
                size="sm"
                variant={
                  p.r.status === 'approved'
                    ? 'success'
                    : pending(p.r)
                      ? 'accent'
                      : 'outline'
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
        </Item>
      </Button>
    );
  };
  const Ask = () => (
    <Card class="ff-query">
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
          <For
            each={[
              'Offene Forderungen',
              'Fehlende Belege',
              'Kontostand',
              'USt-Saldo',
            ]}
          >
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
              Aus {open().length} Rechnungen sind {euro(sum(open()))} offen.
              Davon sind {euro(sum(late()))} überfällig.{' '}
              <Button variant="ghost" onClick={() => list('Forderungen')}>
                Posten anzeigen →
              </Button>
            </Match>
            <Match when={answer() === 'missing'}>
              {missingLabel()}. Insgesamt sind {queue().length}{' '}
              {queue().length === 1 ? 'Vorgang' : 'Vorgänge'} zu prüfen.{' '}
              <Button variant="ghost" onClick={() => list('Zu prüfen')}>
                Prüfliste öffnen →
              </Button>
            </Match>
            <Match when={answer() === 'bank'}>
              Die Konten enthalten zusammen {euro(balance())}. Offene Rechnungen
              sind noch nicht eingerechnet.{' '}
              <Button variant="ghost" onClick={() => navigate('Quellen')}>
                Konten ansehen →
              </Button>
            </Match>
            <Match when={answer() === 'tax'}>
              Die freigegebenen Buchungen ergeben einen USt-Saldo von{' '}
              {euro(vat())}.{' '}
              <Button variant="ghost" onClick={() => navigate('Quartal')}>
                Vorbereitung öffnen →
              </Button>
            </Match>
            <Match when={answer() === 'search'}>
              Ich kann die vier Fragen oben auswerten oder in den Buchungen
              suchen.{' '}
              <Button variant="ghost" onClick={() => list('Alle', question())}>
                Buchungen durchsuchen →
              </Button>
            </Match>
          </Switch>
        </div>
      </div>
    </Card>
  );
  const Editor = () => (
    <Card>
      <section class="ff-block">
        <div class="ff-line">
          <h2>Übersicht anpassen</h2>
          <Button
            variant="ghost"
            onClick={() =>
              save({
                blocks: {
                  ...state().blocks,
                  [state().role]: preset(state().role),
                },
              })
            }
          >
            Vorlage laden
          </Button>
        </div>
        <p class="ff-sub">
          Die Reihenfolge gilt für die ausgewählte Ansicht auf diesem Gerät.
        </p>
        <For
          each={[
            ...currentBlocks(),
            ...blocks.filter((b) => !currentBlocks().includes(b)),
          ]}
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
                  disabled={
                    currentBlocks().length === 1 && currentBlocks()[0] === b
                  }
                  onClick={() => move(b, 0)}
                >
                  {currentBlocks().includes(b) ? 'Ausblenden' : 'Hinzufügen'}
                </Button>
              </div>
            </div>
          )}
        </For>
      </section>
    </Card>
  );
  function missingLabel() {
    const n = queue().filter((row) => row.status === 'missing').length;
    return n === 1 ? '1 Beleg fehlt' : n + ' Belege fehlen';
  }
  const completion = () =>
    1 - queue().length / Math.max(1, rows().length - open().length);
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
            <PencilIcon />
            {edit() ? 'Fertig' : 'Anpassen'}
          </Button>
          <Show when={!edit() && !state().closed && queue().length > 0}>
            <Button onClick={() => show(queue()[0])}>
              <DoneIcon />
              Prüfung starten
            </Button>
          </Show>
        </div>
      </div>
      <Show when={edit()}>
        <Editor />
      </Show>
      <Card class="ff-kpis">
        <Button
          appearance="bare"
          variant="ghost"
          onClick={() => navigate('Quellen')}
        >
          <span>
            <BankIcon />
            Kontostand
          </span>
          <strong>{euro(balance())}</strong>
          <small>{bank().size} Bankkonten</small>
        </Button>
        <Button
          appearance="bare"
          variant="ghost"
          onClick={() => list('Forderungen')}
        >
          <span>
            <ReceiptIcon />
            Forderungen
          </span>
          <strong>{euro(sum(open()))}</strong>
          <small>{euro(sum(late()))} überfällig</small>
        </Button>
        <Button
          appearance="bare"
          variant="ghost"
          onClick={() => list('Zu prüfen')}
        >
          <span>
            <CheckListIcon />
            Zu prüfen
          </span>
          <strong>
            {queue().length} {queue().length === 1 ? 'Vorgang' : 'Vorgänge'}
          </strong>
          <small>{missingLabel()}</small>
        </Button>
        <Button
          appearance="bare"
          variant="ghost"
          onClick={() => navigate('Quartal')}
        >
          <span>
            <ProgressRing fraction={completion()} size="md" />
            Quartal 4 · 2026
          </span>
          <strong>
            {state().closed
              ? 'Gesperrt'
              : Math.round(100 * completion()) + ' %'}
          </strong>
          <small>
            {state().closed ? 'Abschluss bestätigt' : 'Bankumsätze geklärt'}
          </small>
        </Button>
      </Card>
      <div class="ff-grid">
        <For each={currentBlocks()}>
          {(b) => (
            <Switch>
              <Match when={b === 'b_freigaben'}>
                <Card class="ff-collection">
                  <Card.Header class="ff-card-head">
                    <Card.Title class="ff-title">
                      <CheckListIcon />
                      Zu prüfen
                      <CountBadge count={queue().length} variant="neutral" />
                    </Card.Title>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => list('Zu prüfen')}
                    >
                      Alle anzeigen →
                    </Button>
                  </Card.Header>
                  <Card.Body class="ff-list">
                    <For
                      each={queue().slice(0, 4)}
                      fallback={<p>Alle Vorgänge sind geklärt.</p>}
                    >
                      {(r) => <Row r={r} short />}
                    </For>
                  </Card.Body>
                </Card>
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
                <Card class="ff-collection">
                  <Card.Header class="ff-card-head">
                    <Card.Title class="ff-title">
                      <ClockIcon />
                      Offene Posten
                      <CountBadge count={open().length} variant="neutral" />
                    </Card.Title>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => list('Forderungen')}
                    >
                      Alle anzeigen →
                    </Button>
                  </Card.Header>
                  <Card.Body class="ff-list">
                    <For
                      each={open()
                        .slice()
                        .sort((a, b) =>
                          (a.due ?? '').localeCompare(b.due ?? '')
                        )
                        .slice(0, 4)}
                    >
                      {(r) => <Row r={r} short />}
                    </For>
                  </Card.Body>
                </Card>
              </Match>
              <Match
                when={b === 'b_post' || b === 'b_termine' || b === 'b_aufgaben'}
              >
                <Card class="ff-collection">
                  <Card.Header class="ff-card-head">
                    <Card.Title class="ff-title">
                      {b === 'b_post' ? (
                        <MailIcon />
                      ) : b === 'b_termine' ? (
                        <CalendarIcon />
                      ) : (
                        <DoneIcon />
                      )}
                      {blockLabels[b]}
                    </Card.Title>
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
                  </Card.Header>
                  <Card.Body class="ff-list">
                    <Links
                      items={
                        b === 'b_post'
                          ? destinations.slice(1, 4)
                          : b === 'b_termine'
                            ? destinations.slice(4, 6)
                            : destinations
                                .filter(
                                  (d) => d.group === 'Aufgaben & Abschluss'
                                )
                                .slice(1, 4)
                      }
                    />
                  </Card.Body>
                </Card>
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
        <div class="ff-line ff-wrap ff-toolbar">
          <Button variant="ghost" onClick={backToList}>
            ← Zurück
          </Button>
          <span class="ff-sub">
            {r().id} · {day(r().date)}2026 · {r().account}
          </span>
          <ReviewTools />
        </div>
        <div class="ff-line ff-wrap">
          <h1>{r().name}</h1>
          <h1>{euro(r().amount)}</h1>
        </div>
        <div class="ff-grid">
          <Card>
            <section class="ff-block">
              <div class="ff-line">
                <h2>{receivable() ? 'Ausgangsrechnung' : 'Belegabgleich'}</h2>
                <Badge variant="accent">{statuses[r().status]}</Badge>
              </div>
              <Show when={preview() && proofKey()} keyed>
                {(doc) => <Proof doc={doc} />}
              </Show>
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
                <Show when={alsoShowTask(r())}>
                  <a href={taskLink(r())}>Gespeicherte Aufgabe öffnen</a>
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
              <Show when={related(r()).length}>
                <h2 class="ff-related">Zum Vorgang</h2>
                <Links items={related(r())} />
              </Show>
            </section>
          </Card>
          <Card class={isInvoice() ? 'ff-comparison' : undefined}>
            <section class="ff-block">
              <h2>
                {isInvoice()
                  ? 'Lizenzen abgleichen'
                  : receivable()
                    ? 'Zahlung klären'
                    : 'Prüfung'}
              </h2>
              <Show
                when={!isInvoice()}
                fallback={<InvoiceReview store={store} />}
              >
                <Show
                  when={!state().closed}
                  fallback={
                    <p>
                      Die Periode ist geschlossen. Du kannst sie im Quartal
                      wieder öffnen.
                    </p>
                  }
                >
                  <Switch>
                    <Match when={r().status === 'suggested'}>
                      <p>
                        Der Beleg passt zu Betrag, Firma und Referenz. Ordne ihn
                        zuerst zu und prüfe danach die Freigabe.
                      </p>
                      <div class="ff-actions">
                        <Button
                          onClick={() =>
                            update(r(), 'review', 'Beleg zugeordnet')
                          }
                        >
                          Beleg zuordnen
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() =>
                            update(r(), 'missing', 'Vorschlag abgelehnt')
                          }
                        >
                          Passt nicht
                        </Button>
                      </div>
                    </Match>
                    <Match when={r().status === 'review'}>
                      <p>
                        Bitte Betrag und Kategorie gegen den Beleg prüfen. Die
                        Freigabe zählt für den lokalen Quartalsentwurf.
                      </p>
                      <div class="ff-actions">
                        <Button
                          onClick={() =>
                            update(r(), 'approved', 'Buchung freigegeben')
                          }
                        >
                          Freigeben
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() =>
                            update(r(), 'missing', 'Zuordnung aufgehoben')
                          }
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
                        when={writing() || !taskFor(r())}
                        fallback={
                          <a href={taskLink(r())}>
                            Gespeicherte Aufgabe öffnen
                          </a>
                        }
                      >
                        <Show
                          when={!writing()}
                          fallback={
                            <>
                              <label>
                                Aufgabenentwurf
                                <Input
                                  aria-label="Aufgabenentwurf"
                                  value={draft()}
                                  onInput={(e) =>
                                    setDraft(e.currentTarget.value)
                                  }
                                />
                              </label>
                              <div class="ff-actions">
                                <Button
                                  disabled={!draft().trim()}
                                  onClick={() => makeTask(r())}
                                >
                                  Aufgabe speichern
                                </Button>
                                <Button variant="ghost" onClick={discardDraft}>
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
                                  (receivable()
                                    ? 'Zahlungseingang zu '
                                    : 'Beleg für ') +
                                  r().reference +
                                  ' von ' +
                                  r().name +
                                  ' über ' +
                                  euro(Math.abs(r().amount)) +
                                  (receivable() ? ' prüfen.' : ' anfordern.')
                              )
                            }
                          >
                            {receivable()
                              ? 'Rückfrage vorbereiten'
                              : 'Beleg anfordern'}
                          </Button>
                        </Show>
                      </Show>
                      <Show when={!receivable() && !writing()}>
                        <div class="ff-actions">
                          <Button
                            variant="outline"
                            onClick={() =>
                              update(r(), 'private', 'Als privat markiert')
                            }
                          >
                            Privat
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() =>
                              update(r(), 'exempt', 'Ausnahme erfasst')
                            }
                          >
                            Kein Beleg nötig
                          </Button>
                          <Show when={r().doc || r().id === 'B-1048'}>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                update(r(), 'review', 'Beleg erneut zugeordnet')
                              }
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
                  <Show when={undo() && !writing() && undo()?.after === r()}>
                    <Button variant="ghost" onClick={revert}>
                      Rückgängig
                    </Button>
                  </Show>
                </Show>
                <small>
                  Die Demo speichert lokal. Es wird keine Nachricht verschickt
                  und keine Zahlung ausgelöst.
                </small>
              </Show>
              <Show when={nextPending()}>
                <div class="ff-rule">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const next = nextPending();
                      if (next) show(next);
                    }}
                  >
                    Nächster Prüffall →
                  </Button>
                </div>
              </Show>
            </section>
          </Card>
        </div>
      </>
    );
  };
  const ReviewTools = () => (
    <div class="ff-actions ff-review-tools">
      <Show when={proofKey()}>
        <Button
          size="sm"
          variant="outline"
          aria-pressed={preview()}
          title="Vorschau mit Leertaste in der Liste"
          onClick={() => setPreview(!preview())}
        >
          {preview() ? 'Vorschau schließen' : 'Vorschau'}
        </Button>
      </Show>
      <span class="ff-position" aria-live="polite">
        {index() + 1} von {review().length}
      </span>
      <Button
        variant="outline"
        size="sm"
        aria-label="Vorige Buchung"
        disabled={index() < 1}
        onClick={() => stepTo(-1)}
      >
        ↑
      </Button>
      <Button
        variant="outline"
        size="sm"
        aria-label="Nächste Buchung"
        disabled={index() + 1 >= review().length}
        onClick={() => stepTo(1)}
      >
        ↓
      </Button>
      <span class="ff-toggle">
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={focusMode()}
          onClick={toggleFocus}
        >
          {focusMode() ? 'Liste zeigen' : 'Fokus'}
        </Button>
      </span>
    </div>
  );
  const Review = () => (
    <div class="ff-review" data-focus={focusMode() ? 'on' : 'off'}>
      <aside class="ff-rail" aria-label="Buchungsliste">
        <div class="ff-line ff-rail-title">
          <strong title={collection()}>{collection()}</strong>
          <Badge variant="outline">{review().length}</Badge>
        </div>
        <div class="ff-stack">
          <For each={review()}>
            {(item) => (
              <NavRow
                type="button"
                class="ff-case"
                active={item.id === selected()}
                data-review={item.id}
                data-state={item.status}
                aria-current={item.id === selected() ? 'true' : 'false'}
                tabIndex={item.id === selected() ? 0 : -1}
                onClick={() => show(item)}
              >
                <span class="ff-case-line">
                  <strong title={item.name}>{item.name}</strong>
                  <b>{euro(item.amount)}</b>
                </span>
                <small>
                  {item.reference} · {day(item.date)}
                </small>
                <span class="ff-state">
                  {statuses[item.status]}
                  {rowMark(item)}
                </span>
              </NavRow>
            )}
          </For>
        </div>
        <footer class="ff-native-keys">
          <Hotkey shortcut="J" theme="subtle" />
          <Hotkey shortcut="K" theme="subtle" />
          Wechseln <Hotkey shortcut="Esc" theme="subtle" /> Zurück
        </footer>
      </aside>
      <article class="ff-detail" tabIndex={-1} aria-label="Buchung prüfen">
        <Detail row={active()!} />
      </article>
    </div>
  );

  const Ledger = () => (
    <>
      <div class="ff-line ff-wrap">
        <h1>Buchungen</h1>
        <div class="ff-actions">
          <Button variant="outline" onClick={() => navigate('Quellen')}>
            Importieren
          </Button>
          <Button
            disabled={!visible().length}
            onClick={() => download(visible())}
          >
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
      <Card>
        <section class="ff-block ff-ledger">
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
      </Card>
    </>
  );
  const Sources = () => (
    <>
      <h1>Quellen</h1>
      <p class="ff-sub">
        Simulierte Verbindungen · letzter Datenstand 11.12.2026. Pausieren
        erhält alle vorhandenen Buchungen.
      </p>
      <Card>
        <section class="ff-block">
          <For each={sources}>
            {(s) => (
              <div class="ff-row ff-wrap">
                <div>
                  <strong>{s[0]}</strong>
                  <small>
                    {s[1]} ·{' '}
                    {state().sources.includes(s[0]) ? 'Aktiv' : 'Pausiert'}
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
      </Card>
      <Card>
        <section class="ff-block">
          <h2>CSV importieren</h2>
          <p>
            Bitte nur erfundene Daten im Format der Vorlage verwenden. Doppelte
            Buchungen werden übersprungen.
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
                  {s().entries.length} neu · {s().duplicates} doppelt ·{' '}
                  {s().errors.length} Fehler
                </p>
                <For each={s().errors.slice(0, 4)}>
                  {(error) => <p>{error}</p>}
                </For>
                <div class="ff-actions">
                  <Button
                    disabled={
                      state().closed ||
                      !!s().errors.length ||
                      !s().entries.length
                    }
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
      </Card>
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
      <Card>
        <section class="ff-block">
          <h2>Vorbereitung für die Steuerberatung</h2>
          <button class="ff-row" onClick={() => list('Zu prüfen')}>
            <div>
              <strong>Ungeklärte Vorgänge</strong>
              <small>
                {queue().length} von {rows().length - open().length}{' '}
                Bankumsätzen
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
              {state().closed
                ? 'Quartal wieder öffnen'
                : 'Abschluss vorbereiten'}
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
                      : 'Quartal mit ' +
                          queue().length +
                          ' Ausnahmen abgeschlossen'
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
      </Card>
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
        {destinations.length} Wege in den Arbeitsbereich · Die Links öffnen die
        zugehörigen Macro-Ansichten.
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
                <Card>
                  <section class="ff-block">
                    <h2>{g}</h2>
                    <Links items={items()} />
                  </section>
                </Card>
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
    <div
      class="ff-root"
      ref={viewport}
      data-finance=""
      data-finance-accounts=""
      lang="de"
      on:click={rememberLink}
      on:keydown={onFinanceKey}
    >
      <Panel depth={0} hideBorder class="ff-shell">
        <Panel.Header class="ff-head">
          <div class="ff-brand">
            <WalletIcon />
            <strong>Wise &amp; Erste Bank</strong>
            <Badge size="xs" variant="outline">
              Demodaten
            </Badge>
          </div>
          <nav class="ff-nav" aria-label="Finanzmodul">
            <Tabs
              aria-label="Finanzansicht"
              variant="grouped"
              touch="pills"
              options={pages.map((p) => ({ value: p, label: p }))}
              value={page()}
              onChange={(p: Page) => navigate(p)}
            />
          </nav>
          <div class="ff-actions">
            <Show when={state().closed}>
              <Badge size="sm" variant="secondary">
                Q4 geschlossen
              </Badge>
            </Show>
            <Button
              variant={ask() ? 'secondary' : 'ghost'}
              onClick={() => setAsk(!ask())}
            >
              <SparkleIcon />
              {ask() ? 'Schließen' : 'Finanzen fragen'}
            </Button>
          </div>
        </Panel.Header>
        <Panel.Body>
          <Scroll
            scrollRef={(element) => {
              scrollPort = element;
            }}
            viewportProps={{ 'data-finance-scroll': '' }}
            contentProps={{ class: 'ff-content' }}
          >
            <div class="ff-body">
              <Show when={!active() && page() === 'Übersicht' && resume()}>
                {(entry) => (
                  <div class="ff-line ff-wrap ff-notice">
                    <div>
                      <strong>{entry().name}</strong>
                      <small>Zuletzt geöffnet · {entry().reference}</small>
                    </div>
                    <div class="ff-actions">
                      <Button variant="outline" onClick={() => show(entry())}>
                        Weiterprüfen
                      </Button>
                      <Button variant="ghost" onClick={() => remember('')}>
                        Ausblenden
                      </Button>
                    </div>
                  </div>
                )}
              </Show>
              <Show when={ask()}>
                <Ask />
              </Show>
              <Show when={message()}>
                <div role="status" class="ff-notice ff-line">
                  <span>{message()}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setMessage('')}
                  >
                    OK
                  </Button>
                </div>
              </Show>
              <Switch>
                <Match when={active()}>
                  <Review />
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
                  <Card>
                    <section class="ff-block">
                      <For each={state().history}>
                        {(item) => (
                          <div class="ff-row" data-activity={item.at}>
                            <div>
                              <strong>{item.label}</strong>
                              <small>
                                {new Date(item.at).toLocaleString('de-AT')} ·{' '}
                                {item.id ?? 'Finanzen'}
                              </small>
                            </div>
                            <Show when={activityTask(item.id, item.task)}>
                              {(t) => <a href={taskHref(t())}>Aufgabe</a>}
                            </Show>
                            <Show when={item.id}>
                              <Button
                                variant="ghost"
                                onClick={() => {
                                  const r = rows().find(
                                    (r) => r.id === item.id
                                  );
                                  if (r) show(r, item.at);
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
                            11.12.2026 · Zwei Bankkonten,{' '}
                            {rows().length - open().length} Umsätze und{' '}
                            {open().length} Forderungen
                          </small>
                        </div>
                      </div>
                    </section>
                  </Card>
                </Match>
                <Match when={page() === 'Einrichtung'}>
                  <h1>Einrichtung</h1>
                  <Card>
                    <section class="ff-block">
                      <h2>Alpenblick Software GmbH</h2>
                      <p>
                        Wien · EUR · 4. Quartal 2026 · Alle Werte sind erfunden.
                        Die Ansichten ändern die Reihenfolge der Bausteine und
                        keine Zugriffsrechte.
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
                        <Button
                          variant="outline"
                          onClick={() => navigate('Quellen')}
                        >
                          Quellen verwalten
                        </Button>
                      </div>
                      <Links items={destinations.slice(-2)} />
                    </section>
                  </Card>
                  <Card>
                    <section class="ff-block">
                      <h2>Demo zurücksetzen</h2>
                      <p>
                        Entfernt lokale Änderungen an Buchungen, Importen,
                        Ansichten und Verlauf. In Macro gespeicherte Aufgaben
                        und andere Bereiche bleiben erhalten.
                      </p>
                      <Show
                        when={confirm() === 'reset'}
                        fallback={
                          <Button
                            variant="outline"
                            onClick={() => setConfirm('reset')}
                          >
                            Finanzdaten zurücksetzen
                          </Button>
                        }
                      >
                        <div class="ff-actions">
                          <Button
                            variant="danger"
                            onClick={() => {
                              remember('');
                              setDrafts(new Map());
                              save(start());
                              setUndo(undefined);
                              navigate('Übersicht');
                              setMessage('Finanzdaten zurückgesetzt');
                            }}
                          >
                            Zurücksetzen bestätigen
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => setConfirm('')}
                          >
                            Abbrechen
                          </Button>
                        </div>
                      </Show>
                    </section>
                  </Card>
                </Match>
              </Switch>
            </div>
          </Scroll>
        </Panel.Body>
      </Panel>
    </div>
  );
}
