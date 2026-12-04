import { type TranslationKey, t } from '@app/lib/i18n';

/**
 * Event types the notification service lets a user disable.
 * Keep this list aligned with `BLOCKABLE_NOTIFICATIONS` in
 * `services/notification_service/src/api/user_notification.rs`.
 * `email-digest-notification` is a delivery control, not an inbox event.
 */

export const EMAIL_DIGEST_NOTIFICATION_TYPE =
  'email-digest-notification' as const;

export type NotificationEventGroupId =
  | 'channels'
  | 'projects'
  | 'documents'
  | 'sharing'
  | 'crm'
  | 'tasks'
  | 'calendar'
  | 'passwords'
  | 'email'
  | 'ai'
  | 'github';

export type NotificationEventDefinition = {
  type: string;
  label: string;
  description: string;
  /** Shown only with `enable-macro-computers` on. */
  macroComputers?: true;
};

export type NotificationEventGroup = {
  id: NotificationEventGroupId;
  label: string;
  events: readonly NotificationEventDefinition[];
};

/** Agent pings: notifications written with `macro.notifications.send`. */
export const AGENT_PINGS_EVENT_TYPE = 'ping';

export const NOTIFICATION_EVENT_GROUPS: readonly NotificationEventGroup[] = [
  {
    id: 'sharing',
    get label() {
      return t('settingsNotifications.groupSharing');
    },
    events: [
      {
        type: 'entity_access_requested',
        get label() {
          return t('settingsNotifications.eventEntityAccessRequested');
        },
        get description() {
          return t('settingsNotifications.eventEntityAccessRequestedHint');
        },
      },
      {
        type: 'entity_access_granted',
        get label() {
          return t('settingsNotifications.eventEntityAccessGranted');
        },
        get description() {
          return t('settingsNotifications.eventEntityAccessGrantedHint');
        },
      },
    ],
  },
  {
    id: 'channels',
    get label() {
      return t('settingsNotifications.groupChannels');
    },
    events: [
      {
        type: 'channel_message_send',
        get label() {
          return t('settingsNotifications.eventChannelMessageSend');
        },
        get description() {
          return t('settingsNotifications.eventChannelMessageSendHint');
        },
      },
      {
        type: 'channel_mention',
        get label() {
          return t('settingsNotifications.eventChannelMention');
        },
        get description() {
          return t('settingsNotifications.eventChannelMentionHint');
        },
      },
      {
        type: 'channel_message_reply',
        get label() {
          return t('settingsNotifications.eventChannelMessageReply');
        },
        get description() {
          return t('settingsNotifications.eventChannelMessageReplyHint');
        },
      },
      {
        type: 'channel_message_reaction',
        get label() {
          return t('settingsNotifications.eventChannelMessageReaction');
        },
        get description() {
          return t('settingsNotifications.eventChannelMessageReactionHint');
        },
      },
      {
        type: 'channel_access_requested',
        get label() {
          return t('settingsNotifications.eventChannelAccessRequested');
        },
        get description() {
          return t('settingsNotifications.eventChannelAccessRequestedHint');
        },
      },
    ],
  },
  {
    id: 'documents',
    get label() {
      return t('settingsNotifications.groupDocuments');
    },
    events: [
      {
        type: 'document_mention',
        get label() {
          return t('settingsNotifications.eventDocumentMention');
        },
        get description() {
          return t('settingsNotifications.eventDocumentMentionHint');
        },
      },
      {
        type: 'mentioned_in_document_comment',
        get label() {
          return t('settingsNotifications.eventMentionedInDocumentComment');
        },
        get description() {
          return t('settingsNotifications.eventMentionedInDocumentCommentHint');
        },
      },
      {
        type: 'replied_to_document_comment_thread',
        get label() {
          return t('settingsNotifications.eventRepliedToDocumentCommentThread');
        },
        get description() {
          return t(
            'settingsNotifications.eventRepliedToDocumentCommentThreadHint'
          );
        },
      },
      {
        type: 'commented_on_document',
        get label() {
          return t('settingsNotifications.eventCommentedOnDocument');
        },
        get description() {
          return t('settingsNotifications.eventCommentedOnDocumentHint');
        },
      },
    ],
  },
  {
    id: 'projects',
    get label() {
      return t('settingsNotifications.groupProjects');
    },
    events: [
      {
        type: 'initiative_discussion',
        get label() {
          return t('settingsNotifications.eventInitiativeDiscussion');
        },
        get description() {
          return t('settingsNotifications.eventInitiativeDiscussionHint');
        },
      },
    ],
  },
  {
    id: 'crm',
    get label() {
      return t('settingsNotifications.groupCrm');
    },
    events: [
      {
        type: 'crm_discussion',
        get label() {
          return t('settingsNotifications.eventCrmDiscussion');
        },
        get description() {
          return t('settingsNotifications.eventCrmDiscussionHint');
        },
      },
    ],
  },
  {
    id: 'tasks',
    get label() {
      return t('settingsNotifications.groupTasks');
    },
    events: [
      {
        type: 'task_assigned',
        get label() {
          return t('settingsNotifications.eventTaskAssigned');
        },
        get description() {
          return t('settingsNotifications.eventTaskAssignedHint');
        },
      },
    ],
  },
  {
    id: 'calendar',
    get label() {
      return t('settingsNotifications.groupCalendar');
    },
    events: [
      {
        type: 'calendar_event_reminder',
        get label() {
          return t('settingsNotifications.eventCalendarEventReminder');
        },
        get description() {
          return t('settingsNotifications.eventCalendarEventReminderHint');
        },
      },
      {
        type: 'calendar_event_join_request',
        get label() {
          return t('settingsNotifications.eventCalendarEventJoinRequest');
        },
        get description() {
          return t('settingsNotifications.eventCalendarEventJoinRequestHint');
        },
      },
    ],
  },
  {
    id: 'passwords',
    get label() {
      return t('settingsNotifications.groupPasswords');
    },
    events: [
      {
        type: 'password_access_requested',
        get label() {
          return t('settingsNotifications.eventPasswordAccessRequested');
        },
        get description() {
          return t('settingsNotifications.eventPasswordAccessRequestedHint');
        },
      },
    ],
  },
  {
    id: 'email',
    get label() {
      return t('settingsNotifications.groupEmail');
    },
    events: [
      {
        type: 'new_email',
        get label() {
          return t('settingsNotifications.eventNewEmail');
        },
        get description() {
          return t('settingsNotifications.eventNewEmailHint');
        },
      },
    ],
  },
  {
    id: 'ai',
    get label() {
      return t('settingsNotifications.groupAi');
    },
    events: [
      {
        type: 'ai_response',
        get label() {
          return t('settingsNotifications.eventAiResponse');
        },
        get description() {
          return t('settingsNotifications.eventAiResponseHint');
        },
      },
      {
        type: 'agent_session_settled',
        get label() {
          return t('settingsNotifications.eventAgentSessionSettled');
        },
        get description() {
          return t('settingsNotifications.eventAgentSessionSettledHint');
        },
      },
      {
        type: 'agent_session_waiting_for_input',
        get label() {
          return t('settingsNotifications.eventAgentSessionWaitingForInput');
        },
        get description() {
          return t(
            'settingsNotifications.eventAgentSessionWaitingForInputHint'
          );
        },
      },
      {
        type: 'agent_session_mentioned',
        get label() {
          return t('settingsNotifications.eventAgentSessionMentioned');
        },
        get description() {
          return t('settingsNotifications.eventAgentSessionMentionedHint');
        },
      },
      {
        type: 'routine_run_finished',
        get label() {
          return t('settingsNotifications.eventRoutineRunFinished');
        },
        get description() {
          return t('settingsNotifications.eventRoutineRunFinishedHint');
        },
      },
      {
        type: 'agent_sign_in_expiry',
        get label() {
          return t('settingsNotifications.eventAgentSignInExpiry');
        },
        get description() {
          return t('settingsNotifications.eventAgentSignInExpiryHint');
        },
        macroComputers: true,
      },
      {
        type: 'computer_setup',
        get label() {
          return t('settingsNotifications.eventComputerSetup');
        },
        get description() {
          return t('settingsNotifications.eventComputerSetupHint');
        },
        macroComputers: true,
      },
      {
        type: AGENT_PINGS_EVENT_TYPE,
        get label() {
          return t('settingsNotifications.eventPing');
        },
        get description() {
          return t('settingsNotifications.eventPingHint');
        },
      },
    ],
  },
  {
    id: 'github',
    get label() {
      return t('settingsNotifications.groupGithub');
    },
    events: [
      {
        type: 'github_pr_status_changed',
        get label() {
          return t('settingsNotifications.eventGithubPrStatusChanged');
        },
        get description() {
          return t('settingsNotifications.eventGithubPrStatusChangedHint');
        },
      },
      {
        type: 'github_review_requested',
        get label() {
          return t('settingsNotifications.eventGithubReviewRequested');
        },
        get description() {
          return t('settingsNotifications.eventGithubReviewRequestedHint');
        },
      },
      {
        type: 'github_pr_comment',
        get label() {
          return t('settingsNotifications.eventGithubPrComment');
        },
        get description() {
          return t('settingsNotifications.eventGithubPrCommentHint');
        },
      },
      {
        type: 'github_pr_mention',
        get label() {
          return t('settingsNotifications.eventGithubPrMention');
        },
        get description() {
          return t('settingsNotifications.eventGithubPrMentionHint');
        },
      },
      {
        type: 'github_pr_review',
        get label() {
          return t('settingsNotifications.eventGithubPrReview');
        },
        get description() {
          return t('settingsNotifications.eventGithubPrReviewHint');
        },
      },
    ],
  },
];

/**
 * The events of `group` a person can set. Agent pings are left out while
 * `enable-agent-notifications` is off for them, and Macro computer events
 * while `enable-macro-computers` is.
 */
export function listedNotificationEvents(
  group: NotificationEventGroup,
  options: { agentNotifications: boolean; macroComputers: boolean }
): readonly NotificationEventDefinition[] {
  return group.events.filter(
    (event) =>
      (options.agentNotifications || event.type !== AGENT_PINGS_EVENT_TYPE) &&
      (options.macroComputers || !event.macroComputers)
  );
}

export const BLOCKABLE_NOTIFICATION_EVENT_TYPES: readonly string[] =
  NOTIFICATION_EVENT_GROUPS.flatMap((group) =>
    group.events.map((event) => event.type)
  );

export const MUTED_ENTITY_TYPE_LABELS: Record<string, TranslationKey> = {
  calendar_event: 'settingsNotifications.typeCalendarEvent',
  call: 'settingsNotifications.typeCall',
  channel: 'settingsNotifications.typeChannel',
  channel_message: 'settingsNotifications.typeChannelMessage',
  chat: 'settingsNotifications.typeChat',
  document: 'settingsNotifications.typeDocument',
  email: 'settingsNotifications.typeEmail',
  email_thread: 'settingsNotifications.typeEmailThread',
  foreign: 'settingsNotifications.typeForeign',
  foreign_entity: 'settingsNotifications.typeForeignEntity',
  project: 'settingsNotifications.typeProject',
  initiative: 'settingsNotifications.typeInitiative',
  crm_company: 'settingsNotifications.typeCrmCompany',
  crm_contact: 'settingsNotifications.typeCrmContact',
  reminder: 'settingsNotifications.typeReminder',
  team: 'settingsNotifications.typeTeam',
};

export function mutedEntityTypeLabel(itemType: string): string {
  const key = MUTED_ENTITY_TYPE_LABELS[itemType];
  return key ? t(key) : itemType.replace(/_/g, ' ');
}
