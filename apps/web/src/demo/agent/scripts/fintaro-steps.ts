/**
 * Shared pieces of Fintaro's three training chapters: the persona's voice in
 * a script, the routine mail it learns to sort away, the offer text it writes
 * from its prepared building blocks, and the booking in the calendar.
 */
import { EMAIL_TOUR } from '@app/features/email-view/tour';
import {
  deriveThread,
  emailTables,
  isMemberOfView,
} from '../../handlers/email/model';
import type { DemoCompanyRow } from '../../seed/world';
import {
  type AgentStep,
  assert,
  call,
  click,
  moveTo,
  personaLocale,
  type ScriptContext,
  say,
  type,
  waitFor,
} from '../core/script';
import { byRole, byText, byTour, labelled } from '../core/target';
import {
  DEFAULT_PERSONA,
  type PersonaPhraseId,
  personaPhrase,
} from '../persona/persona';
import { type MailThread, openThreadSteps, SHOW_FOLDERS } from './mail-steps';

/** The persona the script runs under. */
export function personaOf(context: ScriptContext) {
  return context.persona ?? DEFAULT_PERSONA;
}

/** One of the persona's lines as a spoken step. */
export function personaSay(
  context: ScriptContext,
  id: PersonaPhraseId
): AgentStep {
  return say(
    personaPhrase(personaOf(context), id, personaLocale(context), context.t)
  );
}

const REPLY_PREFIX = /^\s*(?:aw|re|wg|fw|fwd)\s*:\s*/i;

function withoutReplyPrefix(subject: string): string {
  let rest = subject;
  while (REPLY_PREFIX.test(rest)) rest = rest.replace(REPLY_PREFIX, '');
  return rest.trim();
}

/** Whether the thread is in the inbox right now (Done leaves it). */
export function inInbox(context: ScriptContext, threadId: string): boolean {
  const thread = emailTables(context.store).threads.get(threadId);
  if (!thread) return false;
  return isMemberOfView('INBOX', thread, deriveThread(context.store, thread));
}

/**
 * The inbox's routine mail: single notices nobody needs to answer (an
 * accepted or cancelled invitation, an organiser's circular), not from a
 * customer and not marked as waiting for a reply. Noise first, then newest
 * first. The agent learns to put those away and leaves the rest to its human.
 */
export function routineThreads(
  context: ScriptContext,
  limit: number
): MailThread[] {
  const { store } = context;
  const customers = store
    .table<DemoCompanyRow>('companies')
    .list()
    .map((company) => `@${company.domain}`);
  const found: { thread: MailThread; at: string; signal: boolean }[] = [];

  for (const thread of emailTables(store).threads.list()) {
    if (thread.focus?.needsReply || thread.focus?.needsFollowUp) continue;
    if (!inInbox(context, thread.id)) continue;
    const facts = deriveThread(store, thread);
    // A conversation is never routine: one message that came in, nothing else.
    const [only, ...more] = facts.messages;
    if (!only || more.length > 0 || !facts.hasReceivedMail) continue;
    const from = only.from;
    if (!only.subject || !from) continue;
    if (customers.some((suffix) => from.email.endsWith(suffix))) continue;
    found.push({
      at: facts.latestInboundMessageTs ?? '',
      signal: facts.isSignal,
      thread: {
        id: thread.id,
        subject: withoutReplyPrefix(only.subject),
        sender: from.name ?? from.email,
      },
    });
  }
  return found
    .sort(
      (a, b) => Number(a.signal) - Number(b.signal) || b.at.localeCompare(a.at)
    )
    .slice(0, limit)
    .map((entry) => entry.thread);
}

/** The thread list of every mail view. */
const MAIL_LIST = byRole('grid');

/**
 * The open thread's button back to its list: the desktop header's, or the
 * app's own back button on a phone, which shows the thread as its own screen.
 */
function backButton(context: ScriptContext) {
  return context.touch
    ? byRole('button', context.t('splitMenu.goBack'))
    : byRole('button', context.t('common.back'));
}

/**
 * From an open thread back to the list it was opened from, as a visitor
 * goes back; nothing when a list is on screen. Every scene that opens a
 * thread from the list starts with it, because on desktop the route `/mail`
 * is also the route of an open thread.
 */
export function backToMailListSteps(context: ScriptContext): AgentStep[] {
  const back = backButton(context);
  return [
    waitFor({ idle: true, label: 'the mail view has loaded' }),
    click(back, {
      label: 'back to the mail list',
      when: (screen) => !screen.find(MAIL_LIST) && Boolean(screen.find(back)),
    }),
    waitFor({ target: MAIL_LIST, idle: true, label: 'the mail list' }),
  ];
}

/**
 * Opens a thread from the list on screen. Desktop uses the mail chapter's
 * steps; a phone shows the thread as its own screen at `/email/<id>`, which
 * those steps do not wait for.
 */
export function openMailThreadSteps(
  context: ScriptContext,
  thread: MailThread
): AgentStep[] {
  if (!context.touch) return openThreadSteps(context, thread);
  const row = byText(thread.subject, { within: MAIL_LIST, contains: true });
  return [
    waitFor({ target: MAIL_LIST, idle: true, label: 'the mail list' }),
    click(row, { label: 'open the thread' }),
    waitFor({
      route: new RegExp(`^/(?:mail|email)/${thread.id}`),
      idle: true,
      label: 'the thread is open',
    }),
  ];
}

/**
 * Shows the inbox as it opens (the mail that waits for the visitor), also
 * from an open thread or another folder such as Sent: through the sidebar's
 * Inbox entry on desktop; on a phone through the inbox tab, or through the
 * folder sheet when another folder is on screen.
 */
export function showInboxSteps(context: ScriptContext): AgentStep[] {
  const entry = byTour(EMAIL_TOUR.inbox);
  const tab = byRole('button', context.t('viewMenus.signal'));

  return [
    ...backToMailListSteps(context),
    call(
      async (screen) => {
        let inbox = [entry, tab].find((target) => screen.find(target));
        // A phone on another folder (Sent, after a reply) shows neither: its
        // folders open as a sheet, with the inbox entry in it.
        if (!inbox && context.touch && screen.find(SHOW_FOLDERS)) {
          await screen.perform(
            click(SHOW_FOLDERS, { label: 'show the folders' })
          );
          inbox = entry;
        }
        if (inbox)
          await screen.perform(click(inbox, { label: 'open the inbox' }));
      },
      { label: 'show the inbox' }
    ),
    waitFor({ target: MAIL_LIST, idle: true, label: 'the inbox' }),
  ];
}

/** The thread header's button that puts a thread away. */
const MARK_DONE = byRole(
  'button',
  /^(mark done|erledigt|als erledigt markieren)$/i
);

/** Opens nothing: the thread is already open. Puts it away and checks it left the inbox. */
export function markDoneSteps(thread: MailThread): AgentStep[] {
  return [
    waitFor({ idle: true, label: 'the thread has loaded' }),
    click(MARK_DONE, { label: 'mark done' }),
    waitFor({ idle: true, label: 'the thread is put away' }),
    assert({
      check: (screen) =>
        inInbox(screen, thread.id)
          ? `"${thread.subject}" is still in the inbox`
          : true,
      message: `"${thread.subject}" left the inbox`,
    }),
  ];
}

/** Money as the world's language writes it ("84.000 €" / "€84,000"), for typed text. */
export function euro(context: ScriptContext, amount: number): string {
  return new Intl.NumberFormat(context.locale === 'de' ? 'de-AT' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * The offer as three short paragraphs from prepared building blocks (the
 * local model, when loaded, could phrase it freely; this is the fallback
 * that works everywhere): greeting, positions with the price, and terms.
 */
export function offerParagraphs(
  context: ScriptContext,
  recipient: string,
  company: DemoCompanyRow
): string[] {
  // Typed into the mail: the world's language, not the interface's.
  const { worldT } = context;
  return [
    worldT('demo.fintaroOfferGreeting', { name: recipient }),
    worldT('demo.fintaroOfferBody', {
      company: company.name,
      price: euro(context, company.pipelineValueEur ?? 0),
    }),
    worldT('demo.fintaroOfferTerms'),
  ];
}

// ---------------------------------------------------------------- calendar

/** The "New" button of the calendar's header (the sidebar has one with the same name). */
const newButton = ({ t }: ScriptContext) =>
  byRole(
    'button',
    labelled([t('calendar.createMenu')], /^(New event, task|Neu: Termin)/),
    { nth: 1 }
  );

/** Creates an event through the app's own dialog and points at the result. */
export function bookMeetingSteps(
  context: ScriptContext,
  meeting: { title: string }
): AgentStep[] {
  const { t } = context;
  const dialog = byRole('dialog', t('calendar.newEvent'), { contains: true });
  const title = byRole('textbox', t('calendar.composerTitle'), {
    within: dialog,
  });

  return [
    click(newButton(context), { label: 'open New' }),
    click(byRole('menuitem', t('create.eventLabel')), { label: 'pick event' }),
    type(meeting.title, { target: title, clear: true, label: 'event title' }),
    say(t('demo.fintaroBookDetails')),
    click(
      byRole('button', t('calendar.createEvent'), {
        within: dialog,
        contains: true,
      }),
      {
        label: 'create the event',
      }
    ),
    waitFor({ gone: dialog, idle: true, label: 'the event is created' }),
    // The week grid shows it when its hour is in view; point at it when it is.
    call(
      async (screen) => {
        const shown = screen.find(byText(meeting.title, { contains: true }));
        if (shown)
          await screen.perform(
            moveTo(byText(meeting.title, { contains: true }))
          );
      },
      { label: 'point at the event' }
    ),
  ];
}
