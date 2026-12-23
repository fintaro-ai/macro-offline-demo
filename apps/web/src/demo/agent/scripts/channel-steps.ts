/**
 * The steps that open a channel, post a message through its composer, react
 * to a message and answer in a thread. The chapter "kanaele" and the
 * command "post in channel" share them.
 */
import { commsTables } from '../../handlers/channels-calls-notifications/model';
import {
  type AgentStep,
  assert,
  type CallContext,
  call,
  click,
  moveTo,
  press,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, byText, type TargetSpec } from '../core/target';
import { openArea } from './areas';

export type ChannelRef = {
  id: string;
  /** The name the sidebar shows, without the `#`. */
  name: string;
};

/** The channel composer; its name names the channel. */
export const COMPOSER = byRole(
  'textbox',
  /^(Type @ to share with |Tippen Sie @, um mit )/
);

/** The composer in a thread. */
export const THREAD_COMPOSER = byRole(
  'textbox',
  /^(Send a reply|Antwort schreiben)/
);

/** Leaves a thread reply, so that the channel composer is the one on screen. */
function stopReplying({ t }: ScriptContext): TargetSpec {
  return byRole('button', t('channelView.stopReplying'), { contains: true });
}

/** A reaction in the message's hover toolbar. */
function quickReaction({ t }: ScriptContext, emoji: string): TargetSpec {
  return byRole('button', t('channelView.react', { emoji }), {
    contains: true,
  });
}

const REPLY_ACTION = byData('message-action', 'reply');

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The names of the world's channels, to tell one row from another. */
export function channelNames(context: ScriptContext): string[] {
  return commsTables(context.store)
    .channels.list()
    .flatMap((row) => (row.deletedAt || !row.name ? [] : [row.name]));
}

/**
 * The channel's row in the list. Its name is the channel's name followed,
 * without a separator, by the age of the last message ("vertrieb35m",
 * "vertriebnow"), so nothing after the name tells where it ends: the row is
 * the one that starts with the name and with no longer channel name from
 * `names` ("vertrieb-dach").
 */
export function channelRow(
  channel: ChannelRef,
  names: readonly string[] = []
): TargetSpec {
  const own = channel.name.toLowerCase();
  const longer = names
    .filter((name) => name.toLowerCase() !== own)
    .filter((name) => name.toLowerCase().startsWith(own))
    .map((name) => escapeRegExp(name.slice(channel.name.length)));
  const others = longer.length > 0 ? `(?!${longer.join('|')})` : '';
  return byRole(
    'treeitem',
    new RegExp(`^${escapeRegExp(channel.name)}${others}`, 'iu')
  );
}

/** Opens the channel from the list, the way a visitor does. */
export function openChannelSteps(
  context: ScriptContext,
  channel: ChannelRef
): AgentStep[] {
  const opened = new RegExp(`^/channels/${channel.id}`);
  return [
    ...openArea(context, 'channels'),
    call(
      async (screen) => {
        if (opened.test(screen.route())) return;
        const row = channelRow(channel, channelNames(context));
        if (screen.find(row)) {
          await screen.perform(click(row, { label: `open #${channel.name}` }));
        } else {
          await screen.perform(
            click(byText(channel.name, { contains: true }), {
              label: `open #${channel.name}`,
            })
          );
        }
      },
      { label: `open #${channel.name}` }
    ),
    waitFor({ route: opened, idle: true, label: `#${channel.name} is open` }),
    // The channel's messages load after its header.
    waitFor({ target: COMPOSER, idle: true, label: 'the composer' }),
  ];
}

/** Writes `text` in the channel's composer and sends it with Enter. */
export function postMessageSteps(
  context: ScriptContext,
  text: string,
  narrate: { send?: AgentStep } = {}
): AgentStep[] {
  const leave = stopReplying(context);
  return [
    click(leave, {
      label: 'leave the thread',
      when: (screen) => Boolean(screen.find(leave)),
    }),
    type(text, { target: COMPOSER, clear: true, label: 'write the message' }),
    ...(narrate.send ? [narrate.send] : []),
    press('Enter', { label: 'send the message' }),
    assert({
      target: byText(text, { contains: true }),
      message: 'the posted message in the channel',
    }),
  ];
}

/**
 * Shows the hover toolbar of a message. The toolbar is CSS `:hover`, which
 * synthetic pointer events cannot set, but it also shows while focus is
 * inside the message (the keyboard route), so the message takes focus.
 */
export function revealActionsStep(
  message: TargetSpec,
  when?: (screen: CallContext) => boolean
): AgentStep {
  return call(
    (screen) => {
      const row = screen.find(message)?.closest('[data-message]');
      if (!(row instanceof HTMLElement)) {
        throw new Error('the message is not on screen');
      }
      if (!row.hasAttribute('tabindex')) row.tabIndex = -1;
      row.focus({ preventScroll: true });
    },
    { label: 'show the message actions', when }
  );
}

/** Whether the message that shows `text` already carries my `emoji`. */
export function reacted(
  screen: CallContext,
  message: TargetSpec,
  emoji: string
): boolean {
  const element = screen.find(message)?.closest('[data-message]');
  return Boolean(
    element?.querySelector(
      `[data-message-reaction-chip][data-emoji="${emoji}"][data-user-reacted]`
    )
  );
}

/**
 * Points at a message and reacts with `emoji` from its hover toolbar. A
 * message that carries the reaction already is left alone: the same button
 * would take it back.
 */
export function reactSteps(
  context: ScriptContext,
  message: TargetSpec,
  emoji: string,
  narrate: { react?: AgentStep } = {}
): AgentStep[] {
  const todo = (screen: CallContext) => !reacted(screen, message, emoji);
  return [
    moveTo(message, { label: 'point at the message', when: todo }),
    revealActionsStep(message, todo),
    ...(narrate.react ? [narrate.react] : []),
    click(quickReaction(context, emoji), {
      label: `react ${emoji}`,
      when: todo,
    }),
    // True after the click and when an earlier run had reacted already.
    assert({
      check: (screen) =>
        reacted(screen, message, emoji) || 'the reaction is not shown yet',
      message: `my ${emoji} on the message`,
    }),
  ];
}

/** Answers in the thread of `root` through the message's Reply action. */
export function threadReplySteps(
  root: TargetSpec,
  text: string,
  narrate: { write?: AgentStep } = {}
): AgentStep[] {
  return [
    moveTo(root, { label: 'point at the thread' }),
    revealActionsStep(root),
    click(REPLY_ACTION, { label: 'reply in the thread' }),
    ...(narrate.write ? [narrate.write] : []),
    type(text, {
      target: THREAD_COMPOSER,
      clear: true,
      label: 'write the thread reply',
    }),
    press('Enter', { label: 'send the thread reply' }),
    assert({
      target: byText(text, { contains: true }),
      message: 'the thread reply',
    }),
  ];
}
