import { type Accessor, createContext, type JSX, useContext } from 'solid-js';
import type {
  EmailComposeContext,
  EmailComposeHost,
} from '../../email-compose/context/compose-capabilities';
import type { CalendarInvitation } from '../../email-message/core/calendar-invitation';
import type {
  EmailAttachment,
  EmailMessage,
} from '../../email-message/core/email-message';
import type { ReadReceipt } from '../../email-message/core/read-receipt';
import type { InvitationRenderOptions } from '../../email-message/views/email-message';
import type { EmailThreadContext } from './email-thread-context';

export interface EmailThreadOrganizationStatus {
  /** True when the user, not the opening of the thread, asked for its mark-as-read. */
  announceRead: Accessor<boolean>;
}

export type DraftReplyState =
  | { phase: 'closed' }
  | { phase: 'editing' | 'writing' | 'error'; instruction: string };

/** Macro writing a reply draft to the thread's latest message. */
export interface EmailThreadDraftReply {
  /** Whether the person can ask for one here: their own inbox, with the feature on. */
  available: Accessor<boolean>;
  /** A draft is being written for the shown thread, from any view. */
  writing: Accessor<boolean>;
  offline: Accessor<boolean>;
  state: Accessor<DraftReplyState>;
  /** Opens the instruction row. */
  draft(): void;
  cancel(): void;
  /** Asks for a reply draft; the thread reads again once it is saved. */
  submit(instruction: string): void;
  /** Replacement text for the open composer, which saves it as its own. */
  rewrite(
    instruction: string,
    currentDraft: string
  ): Promise<string | undefined>;
  /**
   * The reply drafts it saved in this view. They show even for a message
   * whose earlier draft the person discarded this session.
   */
  saved: Accessor<readonly string[]>;
}

/** Whether the instruction row stands in the button's place. */
export function draftReplyActive(draftReply: EmailThreadDraftReply): boolean {
  return draftReply.state().phase !== 'closed' || draftReply.writing();
}

export interface EmailThreadViewContext {
  thread: EmailThreadContext;
  /** Set where the host can have Macro write replies. */
  draftReply?: EmailThreadDraftReply;
  copySubject?: (subject: string) => void | boolean | Promise<void | boolean>;
  compose: EmailComposeContext;
  composeHost?: EmailComposeHost;
  rendering: {
    renderTags?: () => JSX.Element;
    /** The thread's labels from its inbox, beside its tags; read-only. */
    renderLabels?: () => JSX.Element;
    renderOrganizationStatus?: (
      status: EmailThreadOrganizationStatus
    ) => JSX.Element;
    renderInvitation?: (
      message: EmailMessage,
      invitation: CalendarInvitation,
      options?: InvitationRenderOptions
    ) => JSX.Element;
    renderOperation?: (message: EmailMessage) => JSX.Element;
    /**
     * What the host knows about where a saved reply draft came from, drawn
     * as the footer of the card that holds its composer; nothing for a
     * draft it knows nothing about. `onRewrite` opens the instruction row
     * under the composer.
     */
    renderDraftOrigin?: (
      draftId: string,
      actions: { onRewrite: () => void }
    ) => JSX.Element;
    renderAvatar?: (message: EmailMessage) => JSX.Element;
    readReceipt?: (message: EmailMessage) => ReadReceipt | undefined;
    showReadReceiptPixel?: (message: EmailMessage) => boolean;
    openAttachment?: (attachment: EmailAttachment) => void;
    downloadAttachment?: (attachment: EmailAttachment) => void;
  };
}

const ThreadViewContext = createContext<EmailThreadViewContext>();
export const EmailThreadViewProvider = ThreadViewContext.Provider;
export function useEmailThreadViewContext() {
  const value = useContext(ThreadViewContext);
  if (!value)
    throw new Error('Email thread views require an EmailThreadViewProvider');
  return value;
}
