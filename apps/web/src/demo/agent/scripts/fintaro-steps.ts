/**
 * Shared pieces of Fintaro's three training chapters: the persona's voice in
 * a script, the routine mail it learns to sort away, the offer text it writes
 * from its prepared building blocks, and the booking in the calendar.
 */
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
  type ScriptContext,
  say,
  type,
  waitFor,
} from '../core/script';
import { byRole, byText } from '../core/target';
import { FINTARO_PERSONA, type PersonaPhraseId, personaPhrase } from '../persona/persona';
import type { MailThread } from './mail-steps';

/** The persona the script runs under. */
export function personaOf(context: ScriptContext) {
  return context.persona ?? FINTARO_PERSONA;
}

/** One of the persona's lines as a spoken step. */
export function personaSay(context: ScriptContext, id: PersonaPhraseId): AgentStep {
  return say(personaPhrase(personaOf(context), id, context.locale, context.t));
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
 * The inbox's Noise: threads nobody needs to answer (notifications,
 * newsletters), newest first. Fintaro learns to put those away and leaves
 * the Signal to its human.
 */
export function routineThreads(context: ScriptContext, limit: number): MailThread[] {
  const { store } = context;
  const customers = store
    .table<DemoCompanyRow>('companies')
    .list()
    .map((company) => `@${company.domain}`);
  const found: { thread: MailThread; at: string }[] = [];

  for (const thread of emailTables(store).threads.list()) {
    const facts = deriveThread(store, thread);
    if (facts.isSignal || !inInbox(context, thread.id)) continue;
    const first = facts.messages.find((message) => message.subject);
    const from = facts.messages.find((message) => message.from)?.from;
    if (!first?.subject || !from) continue;
    if (customers.some((suffix) => from.email.endsWith(suffix))) continue;
    found.push({
      at: facts.latestInboundMessageTs ?? '',
      thread: {
        id: thread.id,
        subject: withoutReplyPrefix(first.subject),
        sender: from.name ?? from.email,
      },
    });
  }
  return found
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
    .map((entry) => entry.thread);
}

/** The thread header's button that puts a thread away; its name is not translated. */
const MARK_DONE = byRole('button', /^(mark done|erledigt|als erledigt markieren)$/i);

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

/** Money as the interface language writes it ("84.000 €" / "€84,000"). */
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
  const { t } = context;
  return [
    t('demo.fintaroOfferGreeting', { name: recipient }),
    t('demo.fintaroOfferBody', {
      company: company.name,
      price: euro(context, company.pipelineValueEur ?? 0),
    }),
    t('demo.fintaroOfferTerms'),
  ];
}

// ---------------------------------------------------------------- calendar

/** The "New" button of the calendar's header (the sidebar has one with the same name). */
const NEW_BUTTON = byRole('button', /^New event, task/, { nth: 1 });

/** Creates an event through the app's own dialog and points at the result. */
export function bookMeetingSteps(
  context: ScriptContext,
  meeting: { title: string }
): AgentStep[] {
  const { t } = context;
  const dialog = byRole('dialog', t('calendar.newEvent'), { contains: true });
  const title = byRole('textbox', t('calendar.composerTitle'), { within: dialog });

  return [
    click(NEW_BUTTON, { label: 'open New' }),
    click(byRole('menuitem', t('create.eventLabel')), { label: 'pick event' }),
    type(meeting.title, { target: title, clear: true, label: 'event title' }),
    say(t('demo.fintaroBookDetails')),
    click(byRole('button', t('calendar.createEvent'), { within: dialog, contains: true }), {
      label: 'create the event',
    }),
    waitFor({ gone: dialog, idle: true, label: 'the event is created' }),
    // The week grid shows it when its hour is in view; point at it when it is.
    call(
      async (screen) => {
        const shown = screen.find(byText(meeting.title, { contains: true }));
        if (shown) await screen.perform(moveTo(byText(meeting.title, { contains: true })));
      },
      { label: 'point at the event' }
    ),
  ];
}
