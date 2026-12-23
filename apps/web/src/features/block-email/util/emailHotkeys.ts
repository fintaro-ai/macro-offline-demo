import type { EmailThreadKeyboardHandlers } from '@app/features/email-thread/core/thread-keyboard';
import { t } from '@app/lib/i18n';
import { registerHotkey } from '@core/hotkey/hotkeys';
import { TOKENS } from '@core/hotkey/tokens';

export function registerEmailHotkeys(
  scopeId: string,
  handlers: EmailThreadKeyboardHandlers
) {
  if (handlers.replyAllToFocusedMessage) {
    registerHotkey({
      hotkey: 'shift+r',
      scopeId: scopeId,
      description: () => t('emailMessage.replyAllToMessage'),
      keyDownHandler: handlers.replyAllToFocusedMessage,
      hotkeyToken: TOKENS.email.replyAll,
      displayPriority: 8,
    });
  }

  registerHotkey({
    hotkey: 'r',
    scopeId: scopeId,
    description: () => t('emailMessage.replyToMessage'),
    keyDownHandler: handlers.replyToFocusedMessage,
    hotkeyToken: TOKENS.email.reply,
    displayPriority: 9,
  });

  if (handlers.createEvent) {
    registerHotkey({
      hotkey: 'b',
      scopeId,
      description: () => t('commands.createEventFromEmail'),
      keyDownHandler: handlers.createEvent,
      hotkeyToken: TOKENS.email.createEvent,
      displayPriority: 7,
      condition: handlers.canCreateEvent,
    });
  }

  registerHotkey({
    hotkey: 'f',
    scopeId: scopeId,
    description: () => t('emailMessage.forwardMessage'),
    keyDownHandler: handlers.forwardFocusedMessage,
    hotkeyToken: TOKENS.email.forward,
    displayPriority: 7,
  });
  registerHotkey({
    hotkey: 'e',
    scopeId,
    description: () => t('emailMessage.markDone'),
    // Mark done opens the next thread, so a held key would archive thread
    // after thread; auto-repeat is ignored.
    keyDownHandler: (event) => (event?.repeat ? true : handlers.markDone()),
    hotkeyToken: TOKENS.entity.action.markDone,
    displayPriority: 10,
    condition: () => !handlers.isThreadDone(),
  });
  registerHotkey({
    hotkey: 'shift+e',
    scopeId,
    description: () => t('emailMessage.markNotDone'),
    keyDownHandler: (event) => (event?.repeat ? true : handlers.markNotDone()),
    hotkeyToken: TOKENS.entity.action.markNotDone,
    displayPriority: 10,
    condition: () => handlers.isThreadDone() && handlers.canMarkNotDone(),
  });
  registerHotkey({
    hotkey: 'u',
    scopeId,
    description: () => t('emailMessage.markUnread'),
    keyDownHandler: handlers.markUnread,
    hotkeyToken: TOKENS.entity.action.markUnread,
    displayPriority: 9,
    condition: () => !handlers.isThreadMarkedUnread(),
  });
  // u toggles: it shares the key with Mark as unread, whose condition is the
  // opposite of this one.
  registerHotkey({
    hotkey: 'u',
    scopeId,
    description: () => t('emailMessage.markRead'),
    keyDownHandler: handlers.markRead,
    hotkeyToken: TOKENS.entity.action.markRead,
    displayPriority: 9,
    condition: () => handlers.isThreadMarkedUnread(),
    registrationType: 'add',
  });
  registerHotkey({
    scopeId: scopeId,
    description: () => t('emailMessage.blockSender'),
    keyDownHandler: handlers.blockSender,
    hotkeyToken: TOKENS.email.blockSender,
    displayPriority: 5,
    condition: () => handlers.canActOnSender(),
  });
  registerHotkey({
    scopeId: scopeId,
    description: () => t('emailMessage.senderSignal'),
    keyDownHandler: handlers.markSenderSignal,
    hotkeyToken: TOKENS.email.markSenderSignal,
    displayPriority: 5,
    condition: () => handlers.canActOnSender(),
  });
  registerHotkey({
    scopeId: scopeId,
    description: () => t('emailMessage.senderNoise'),
    keyDownHandler: handlers.markSenderNoise,
    hotkeyToken: TOKENS.email.markSenderNoise,
    displayPriority: 5,
    condition: () => handlers.canActOnSender(),
  });
  registerHotkey({
    hotkey: ['arrowup', 'p'],
    scopeId,
    description: () => t('emailMessage.previousMessage'),
    keyDownHandler: handlers.navigateToPreviousMessage,
    hotkeyToken: TOKENS.email.previousMessage,
  });
  registerHotkey({
    hotkey: ['arrowdown', 'n'],
    scopeId,
    description: () => t('emailMessage.nextMessage'),
    keyDownHandler: handlers.navigateToNextMessage,
    hotkeyToken: TOKENS.email.nextMessage,
  });
  registerHotkey({
    hotkey: 'space',
    scopeId,
    description: () => t('commands.scrollThreadPageDown'),
    keyDownHandler: handlers.pageDown,
    hotkeyToken: TOKENS.email.pageDown,
  });
  registerHotkey({
    hotkey: 'shift+space',
    scopeId,
    description: () => t('commands.scrollThreadPageUp'),
    keyDownHandler: handlers.pageUp,
    hotkeyToken: TOKENS.email.pageUp,
  });

  registerHotkey({
    hotkey: 'o',
    scopeId,
    description: () => t('emailMessage.toggleMessage'),
    keyDownHandler: handlers.expandFocusedMessage,
    hotkeyToken: TOKENS.email.expandMessage,
    displayPriority: 6,
  });
  registerHotkey({
    hotkey: 'shift+o',
    scopeId,
    description: () => t('emailMessage.expandAll'),
    keyDownHandler: handlers.expandAllMessages,
    hotkeyToken: TOKENS.email.expandAllMessages,
    displayPriority: 6,
  });
}
