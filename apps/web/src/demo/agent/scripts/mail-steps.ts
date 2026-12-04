/**
 * The steps that open a customer's email thread, write and send a reply
 * through the app's own composer, and find the thread under Sent. The
 * chapter "e-mail" and the command "reply to mail" share them.
 */
import { emailTables } from '../../handlers/email/model';
import type { DemoCompanyRow } from '../../seed/world';
import type { Choice } from '../core/catalogue';
import { normalizeText } from '../core/matcher';
import {
  type AgentStep,
  assert,
  call,
  click,
  moveTo,
  navigate,
  press,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byRole, byText, type TargetSpec } from '../core/target';

export type MailThread = {
  id: string;
  /** The subject without reply prefixes, as every row of the thread shows it. */
  subject: string;
  /** Who wrote last from the company, to greet in the reply. */
  sender: string;
};

/** Words of a company name that say nothing about which company it is. */
const LEGAL_FORMS = ['gmbh', 'ag', 'kg', 'partner'];

const REPLY_PREFIX = /^\s*(?:aw|re|wg|fw|fwd)\s*:\s*/i;

/** The thread list of every mail view. */
const THREAD_LIST = byRole('grid');

/** The reply composer under an open thread; its name is not translated. */
const REPLY_EDITOR = byRole('textbox', /^Reply\b/);

/** The composer's send button; its name is not translated. */
const SEND = byRole('button', 'Send email');

function withoutReplyPrefix(subject: string): string {
  let rest = subject;
  while (REPLY_PREFIX.test(rest)) rest = rest.replace(REPLY_PREFIX, '');
  return rest.trim();
}

function companies(context: ScriptContext): DemoCompanyRow[] {
  return context.store.table<DemoCompanyRow>('companies').list();
}

/** The newest thread in which someone from the company wrote. */
export function findCompanyThread(
  context: ScriptContext,
  companyId: string
): MailThread | undefined {
  const company = companies(context).find((entry) => entry.id === companyId);
  if (!company) return undefined;

  const suffix = `@${company.domain}`;
  let newest: { threadId: string; sender: string; at: string } | undefined;
  for (const message of emailTables(context.store).messages.list()) {
    const from = message.from;
    const at = message.internalDateTs;
    if (!from?.email.endsWith(suffix) || !at) continue;
    if (message.isDraft || message.inTrash || message.inJunk) continue;
    if (newest && newest.at >= at) continue;
    newest = { threadId: message.threadId, sender: from.name ?? '', at };
  }
  if (!newest) return undefined;

  const { threadId, sender } = newest;
  const first = emailTables(context.store)
    .messages.list()
    .filter((message) => message.threadId === threadId && message.subject)
    .sort((a, b) =>
      (a.internalDateTs ?? '').localeCompare(b.internalDateTs ?? '')
    )[0];
  return {
    id: threadId,
    subject: withoutReplyPrefix(first?.subject ?? ''),
    sender,
  };
}

/** The company whose seed key is `key` (`donautal`), for chapters. */
export function findCompanyByKey(
  context: ScriptContext,
  key: string
): DemoCompanyRow | undefined {
  return companies(context).find((entry) => entry.key === key);
}

/**
 * The companies that wrote, named by their whole name or by a word no other
 * company has ("Donautal").
 */
export function mailCompanyChoices(context: ScriptContext): Choice[] {
  const all = companies(context);
  const words = all.map((company) =>
    normalizeText(company.name)
      .split(' ')
      .filter((word) => word.length >= 4 && !LEGAL_FORMS.includes(word))
  );

  return all.flatMap((company, index) => {
    if (!findCompanyThread(context, company.id)) return [];
    const own = (words[index] ?? []).filter(
      (word) => !words.some((other, at) => at !== index && other.includes(word))
    );
    return [
      { id: company.id, label: company.name, names: [company.name, ...own] },
    ];
  });
}

function threadRow(thread: MailThread): TargetSpec {
  return byText(thread.subject, { within: THREAD_LIST, contains: true });
}

/**
 * Opens the thread from the list on screen. A thread that was answered is
 * done and has left the inbox: then it is opened from Sent, and by its
 * address only when no list shows it.
 */
export function openThreadSteps(
  context: ScriptContext,
  thread: MailThread
): AgentStep[] {
  const row = threadRow(thread);
  const sent = sentFolder(context);
  const opened = new RegExp(`^/mail/${thread.id}`);

  return [
    waitFor({ target: THREAD_LIST, idle: true, label: 'the mail list' }),
    call(
      async (screen) => {
        if (opened.test(screen.route())) return;
        if (!screen.find(row) && screen.find(sent)) {
          await screen.perform(click(sent, { label: 'open Sent' }));
          await screen.perform(waitFor({ target: THREAD_LIST, idle: true }));
        }
        if (screen.find(row)) {
          return screen.perform(click(row, { label: 'open the thread' }));
        }
        await screen.perform(navigate(`/mail/${thread.id}`));
      },
      { label: 'open the thread' }
    ),
    waitFor({ route: opened, idle: true, label: 'the thread is open' }),
  ];
}

/** The Sent folder: a sidebar row on desktop. */
function sentFolder(context: ScriptContext): TargetSpec {
  return byRole('button', context.t('viewMenus.sent'));
}

/**
 * Writes `paragraphs` as the reply to the open thread and sends it. A draft
 * that waits under the thread is replaced: the reply says what the script
 * says, whatever an earlier run left.
 */
export function replySteps(
  context: ScriptContext,
  paragraphs: readonly string[],
  narrate: { send?: AgentStep } = {}
): AgentStep[] {
  const reply = byRole('button', context.t('emailThread.reply'));
  const [first = '', ...rest] = paragraphs;

  return [
    waitFor({ idle: true, label: 'the thread has loaded' }),
    // A thread without a draft shows no composer until Reply is pressed.
    click(reply, {
      label: 'reply',
      when: (screen) => !screen.find(REPLY_EDITOR),
    }),
    type(first, {
      target: REPLY_EDITOR,
      clear: true,
      label: 'write the reply',
    }),
    ...rest.flatMap((paragraph) => [
      press('Enter'),
      type(paragraph, { label: 'write the reply' }),
    ]),
    ...(narrate.send ? [narrate.send] : []),
    click(SEND, { label: 'send' }),
    waitFor({ gone: REPLY_EDITOR, idle: true, label: 'the reply is sent' }),
    assert({
      target: byText(first, { contains: true }),
      message: 'the sent reply in the thread',
    }),
  ];
}

/** Opens Sent and points at the thread there. */
export function showSentSteps(
  context: ScriptContext,
  thread: MailThread
): AgentStep[] {
  const row = threadRow(thread);
  return [
    click(sentFolder(context), { label: 'open Sent' }),
    waitFor({ target: THREAD_LIST, idle: true }),
    assert({ target: row, message: `"${thread.subject}" under Sent` }),
    moveTo(row),
  ];
}
