import { formatLocale, type TranslationKey, t } from '@app/lib/i18n';
import { formatTimeLabel, getDefaultTimezone } from '@core/util/cron';
import { SYSTEM_PROPERTY_IDS } from '@property/identifiers';
import { match } from 'ts-pattern';
import { z } from 'zod';
import {
  describeLocationTrigger,
  locationTriggerSchema,
  validateLocationTrigger,
} from './location-trigger';

export const scheduleTriggerSchema = z.object({
  id: z.string(),
  kind: z.literal('schedule'),
  frequency: z.enum(['hour', 'day', 'week', 'month', 'once', 'custom']),
  time: z.string(),
  daysOfWeek: z.array(z.string()),
  dayOfMonth: z.string(),
  timezone: z.string(),
  onceAt: z.string(),
  cron: z.string(),
});
/** One exact test on an external delivery's JSON payload, as the editor holds it. */
export const payloadTestSchema = z.object({
  /** Keys from the payload's root, joined with dots; `*` steps into every array item. */
  path: z.string(),
  op: z.enum(['equals', 'in', 'notIn', 'glob', 'exists', 'missing']),
  /** A value, or a comma-separated list for `in` and `notIn`. */
  value: z.string(),
});
export type PayloadTestDraft = z.infer<typeof payloadTestSchema>;
export type PayloadTestOp = PayloadTestDraft['op'];

/** Which GitHub App deliveries a `github` trigger watches; empty lists match everything. */
export const githubSelectorSchema = z.object({
  events: z.array(z.string()),
  actions: z.array(z.string()),
  /** `owner/name`. */
  repositories: z.array(z.string()),
  includeBots: z.boolean(),
});
export type GithubSelectorDraft = z.infer<typeof githubSelectorSchema>;

/** The repositories a GitHub trigger can choose from. */
export type GithubRepositoryOptions = {
  /** `owner/name` of every repository Macro's GitHub app reaches for you. */
  names: string[];
  loading: boolean;
  error: boolean;
};

/** One task property a trigger watches; empty values match any change to it. */
export const propertySelectorSchema = z.object({
  definitionId: z.guid(),
  /** Option ids or referenced entity ids, one of which the change must add. */
  values: z.array(z.string()),
});
export type PropertySelectorDraft = z.infer<typeof propertySelectorSchema>;

export const routineTriggerSchema = z.discriminatedUnion('kind', [
  scheduleTriggerSchema,
  z.object({
    id: z.string(),
    kind: z.literal('event'),
    events: z
      .array(
        z.enum([
          'document.created',
          'document.updated',
          'document.deleted',
          'task.created',
          'task.status_changed',
          'task.priority_changed',
          'task.property_changed',
          'email.message_received',
          'email.labeled',
          'channel.created',
          'channel.message_posted',
          'channel.mentioned',
          'channel.message_patched',
          'channel.message_attachment_created',
          'call.started',
          'call.ended',
          'github',
          'webhook',
        ])
      )
      .min(1),
    ids: z.array(z.string().uuid()).optional(),
    /** Only for `github`. */
    github: githubSelectorSchema.optional(),
    /** Only for `github` and `webhook`: payload tests that must all pass. */
    match: z.array(payloadTestSchema).optional(),
    /** Only for task property change events. */
    property: propertySelectorSchema.optional(),
    /**
     * Only for new or labeled email: the inboxes (email link ids) it watches, among the
     * owner's own and those shared with them. Absent watches every one.
     */
    inboxes: z.array(z.string().uuid()).optional(),
    /**
     * Only for `email.labeled`: label ids, one of which a thread must gain.
     * Any label when absent.
     */
    labels: z.array(z.string()).optional(),
    /** Yes/no question the event's content must answer with yes. */
    condition: z.string().optional(),
  }),
  locationTriggerSchema,
]);
export type ScheduleTriggerDraft = z.infer<typeof scheduleTriggerSchema>;
export type RoutineTriggerDraft = z.infer<typeof routineTriggerSchema>;
export type EventTriggerDraft = Extract<RoutineTriggerDraft, { kind: 'event' }>;
export type RoutineEventName = EventTriggerDraft['events'][number];
export const routineEventGroups = [
  'Channels',
  'Documents',
  'Tasks',
  'Email',
  'Calls',
  'GitHub',
  'Webhooks',
] as const;
export type RoutineEventGroup = (typeof routineEventGroups)[number];
type TriggerPreset = Pick<EventTriggerDraft, 'github' | 'match' | 'property'>;

function github(
  events: string[],
  actions: string[] = [],
  match?: PayloadTestDraft[]
): TriggerPreset {
  return {
    github: { events, actions, repositories: [], includeBots: false },
    ...(match ? { match } : {}),
  };
}

function taskProperty(definitionId: string): TriggerPreset {
  return { property: { definitionId, values: [] } };
}

export const routineEvents: {
  value: RoutineEventName;
  label: string;
  group: RoutineEventGroup;
  description: string;
  /** What choosing this item fills in. */
  preset?: TriggerPreset;
}[] = [
  {
    value: 'channel.created',
    get label() {
      return t('routineSchedule.triggerChannelCreated');
    },
    group: 'Channels',
    description: 'A channel you can access is created.',
  },
  {
    value: 'channel.message_posted',
    get label() {
      return t('routineSchedule.triggerMessageSent');
    },
    group: 'Channels',
    description: 'Someone sends a message in a selected channel.',
  },
  {
    value: 'channel.mentioned',
    get label() {
      return t('routineSchedule.triggerMentioned');
    },
    group: 'Channels',
    description: 'You are @ mentioned in a selected channel.',
  },
  {
    value: 'document.created',
    get label() {
      return t('routineSchedule.triggerDocumentCreated');
    },
    group: 'Documents',
    description:
      'A document you can access is created. Tasks have their own trigger.',
  },
  {
    value: 'document.deleted',
    get label() {
      return t('routineSchedule.triggerDocumentDeleted');
    },
    group: 'Documents',
    description: 'A selected document is deleted.',
  },
  {
    value: 'task.created',
    get label() {
      return t('routineSchedule.triggerTaskCreated');
    },
    group: 'Tasks',
    description: 'A task you can access is created.',
  },
  {
    value: 'task.status_changed',
    get label() {
      return t('routineSchedule.triggerStatusChanged');
    },
    group: 'Tasks',
    description:
      'A task’s status changes. Choose statuses like Completed to run only on those.',
  },
  {
    value: 'task.priority_changed',
    get label() {
      return t('routineSchedule.triggerPriorityChanged');
    },
    group: 'Tasks',
    description:
      'A task’s priority changes. Choose priorities like Urgent to run only on those.',
  },
  {
    value: 'task.property_changed',
    get label() {
      return t('routineSchedule.triggerAssigneesChanged');
    },
    group: 'Tasks',
    description: 'Someone is assigned to a task, or its assignees change.',
    preset: taskProperty(SYSTEM_PROPERTY_IDS.ASSIGNEES),
  },
  {
    value: 'task.property_changed',
    get label() {
      return t('routineSchedule.triggerDueDateChanged');
    },
    group: 'Tasks',
    description: 'A task’s due date is set, moved, or cleared.',
    preset: taskProperty(SYSTEM_PROPERTY_IDS.DUE_DATE),
  },
  {
    value: 'task.property_changed',
    get label() {
      return t('routineSchedule.triggerProjectChanged');
    },
    group: 'Tasks',
    description: 'A task moves to a project, or out of one.',
    preset: taskProperty(SYSTEM_PROPERTY_IDS.PROJECT),
  },
  {
    value: 'task.property_changed',
    get label() {
      return t('routineSchedule.triggerEffortChanged');
    },
    group: 'Tasks',
    description: 'A task’s effort estimate changes.',
    preset: taskProperty(SYSTEM_PROPERTY_IDS.EFFORT),
  },
  {
    value: 'task.property_changed',
    get label() {
      return t('routineSchedule.triggerAnyPropertyChanged');
    },
    group: 'Tasks',
    description:
      'Any property on a task changes, including status and priority.',
  },
  {
    value: 'email.message_received',
    get label() {
      return t('routineSchedule.triggerEmailReceived');
    },
    group: 'Email',
    description:
      'New mail arrives in your inbox. Excludes spam, trash, drafts and historical imports.',
  },
  {
    value: 'email.labeled',
    get label() {
      return t('routineSchedule.triggerEmailLabeled');
    },
    group: 'Email',
    description:
      'An email gets a Gmail label or an Outlook category, as it arrives or later. Choose labels to run only on those.',
  },
  {
    value: 'call.started',
    get label() {
      return t('routineSchedule.triggerCallStarted');
    },
    group: 'Calls',
    description:
      'A call you start begins. The routine gets the call and who has joined so far.',
  },
  {
    value: 'call.ended',
    get label() {
      return t('routineSchedule.triggerCallEnded');
    },
    group: 'Calls',
    description:
      'A call you joined ends. The routine gets the call’s participants and transcript.',
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerWorkflowFailed');
    },
    group: 'GitHub',
    description:
      'A GitHub Actions workflow finishes without passing. Test workflow_run.name to watch one workflow.',
    preset: github(
      ['workflow_run'],
      ['completed'],
      [
        {
          path: 'workflow_run.conclusion',
          op: 'in',
          value: 'failure, timed_out',
        },
      ]
    ),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerWorkflowFinished');
    },
    group: 'GitHub',
    description: 'A GitHub Actions workflow finishes, whatever its result.',
    preset: github(['workflow_run'], ['completed']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerPullRequestOpened');
    },
    group: 'GitHub',
    description: 'Someone opens a pull request.',
    preset: github(['pull_request'], ['opened']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerPullRequestMerged');
    },
    group: 'GitHub',
    description: 'A pull request is merged.',
    preset: github(
      ['pull_request'],
      ['closed'],
      [{ path: 'pull_request.merged', op: 'equals', value: 'true' }]
    ),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerReviewRequested');
    },
    group: 'GitHub',
    description: 'Someone asks for a review on a pull request.',
    preset: github(['pull_request'], ['review_requested']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerReviewSubmitted');
    },
    group: 'GitHub',
    description:
      'Someone approves, comments on, or requests changes to a pull request.',
    preset: github(['pull_request_review'], ['submitted']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerIssueOpened');
    },
    group: 'GitHub',
    description: 'Someone opens an issue.',
    preset: github(['issues'], ['opened']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerCommentAdded');
    },
    group: 'GitHub',
    description: 'Someone comments on an issue or pull request.',
    preset: github(['issue_comment'], ['created']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerCodePushed');
    },
    group: 'GitHub',
    description:
      'Commits are pushed. Test ref, e.g. refs/heads/main, to watch one branch.',
    preset: github(['push']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerReleasePublished');
    },
    group: 'GitHub',
    description: 'A release is published.',
    preset: github(['release'], ['published']),
  },
  {
    value: 'github',
    get label() {
      return t('routineSchedule.triggerAnyGithubEvent');
    },
    group: 'GitHub',
    description:
      'Any event Macro’s GitHub app receives, narrowed by the event names, actions, and payload tests you choose.',
    preset: github([]),
  },
  {
    value: 'webhook',
    get label() {
      return t('routineSchedule.triggerWebhookReceived');
    },
    group: 'Webhooks',
    description:
      'Another app or script POSTs text to this routine’s secret URL. The routine gets the text as sent.',
  },
];

// Preserve saved selectors while keeping the creation menu focused on the
// supported product catalog. Editing another field must not drop old triggers.
const LEGACY_EVENT_LABELS: Partial<Record<RoutineEventName, TranslationKey>> = {
  'task.property_changed': 'routineSchedule.triggerPropertyChanged',
  'document.updated': 'routineSchedule.triggerDocumentUpdated',
  'channel.message_patched': 'routineSchedule.triggerMessageEdited',
  'channel.message_attachment_created':
    'routineSchedule.triggerAttachmentAdded',
};

function legacyEventLabel(event: RoutineEventName): string | undefined {
  const key = LEGACY_EVENT_LABELS[event];
  return key && t(key);
}

/** How a trigger's panel offers the values of a task property. */
export type TaskTriggerProperty = {
  definitionId: string;
  anyLabel: string;
} & (
  | { kind: 'options' }
  | {
      kind: 'entities';
      entityType: 'USER' | 'INITIATIVE';
      specificLabel: string;
      placeholder: string;
    }
  | { kind: 'none' }
);

const TASK_TRIGGER_PROPERTIES: TaskTriggerProperty[] = [
  {
    definitionId: SYSTEM_PROPERTY_IDS.STATUS,
    anyLabel: 'Any status',
    kind: 'options',
  },
  {
    definitionId: SYSTEM_PROPERTY_IDS.PRIORITY,
    anyLabel: 'Any priority',
    kind: 'options',
  },
  {
    definitionId: SYSTEM_PROPERTY_IDS.EFFORT,
    anyLabel: 'Any effort',
    kind: 'options',
  },
  {
    definitionId: SYSTEM_PROPERTY_IDS.ASSIGNEES,
    anyLabel: 'Anyone',
    kind: 'entities',
    entityType: 'USER',
    specificLabel: 'Specific people',
    placeholder: 'Search people…',
  },
  {
    definitionId: SYSTEM_PROPERTY_IDS.PROJECT,
    anyLabel: 'Any project',
    kind: 'entities',
    entityType: 'INITIATIVE',
    specificLabel: 'Specific projects',
    placeholder: 'Search projects…',
  },
  {
    definitionId: SYSTEM_PROPERTY_IDS.DUE_DATE,
    anyLabel: 'Any date',
    kind: 'none',
  },
];

/** The property a status or priority event reports on its own. */
function eventPropertyId(events: readonly RoutineEventName[]) {
  if (events.length !== 1) return undefined;
  return match(events[0])
    .with('task.status_changed', () => SYSTEM_PROPERTY_IDS.STATUS)
    .with('task.priority_changed', () => SYSTEM_PROPERTY_IDS.PRIORITY)
    .otherwise(() => undefined);
}

export function taskTriggerProperty(
  trigger: EventTriggerDraft
): TaskTriggerProperty | undefined {
  const definitionId =
    trigger.property?.definitionId ?? eventPropertyId(trigger.events);
  return TASK_TRIGGER_PROPERTIES.find(
    (property) => property.definitionId === definitionId
  );
}

/** The trigger narrowed to `values`, kept off the wire when its event already says it all. */
export function withPropertyValues(
  trigger: EventTriggerDraft,
  definitionId: string,
  values: string[]
): EventTriggerDraft {
  const implied = eventPropertyId(trigger.events) === definitionId;
  return {
    ...trigger,
    property: implied && !values.length ? undefined : { definitionId, values },
  };
}

export type EventScopeKind =
  | 'TASK'
  | 'DOCUMENT'
  | 'THREAD'
  | 'CALL_RECORD'
  | 'CHANNEL'
  | 'GITHUB'
  | 'WEBHOOK';

export function eventScopeKind(trigger: EventTriggerDraft): EventScopeKind {
  if (trigger.events.includes('github')) return 'GITHUB';
  if (trigger.events.includes('webhook')) return 'WEBHOOK';
  if (trigger.events.every((event) => event.startsWith('task.'))) return 'TASK';
  if (trigger.events.every((event) => event.startsWith('document.')))
    return 'DOCUMENT';
  if (trigger.events.every((event) => event.startsWith('email.')))
    return 'THREAD';
  if (trigger.events.every((event) => event.startsWith('call.')))
    return 'CALL_RECORD';
  return 'CHANNEL';
}

export const MAX_CONDITION_CHARS = 500;

export function conditionPlaceholder(trigger: EventTriggerDraft) {
  return match(eventScopeKind(trigger))
    .with('THREAD', () => 'Is this email an invoice or a receipt?')
    .with('TASK', () => 'Is this task a bug report?')
    .with('DOCUMENT', () => 'Is this document meeting notes?')
    .with('CHANNEL', () => 'Is someone asking for help?')
    .with('CALL_RECORD', () => 'Was this a call with a customer?')
    .with('GITHUB', () => 'Does this failure look like a flaky test?')
    .with('WEBHOOK', () => 'Is this alert about production?')
    .exhaustive();
}

export function isGlobalEvent(events: readonly RoutineEventName[]) {
  return events.every(
    (event) =>
      event.endsWith('.created') ||
      event === 'email.message_received' ||
      event === 'email.labeled' ||
      event === 'call.started' ||
      event === 'call.ended' ||
      event === 'github' ||
      event === 'webhook'
  );
}

/** Chip label for a call trigger's global scope. */
export function callEventScopeLabel(events: readonly RoutineEventName[]) {
  const started = events.includes('call.started');
  const ended = events.includes('call.ended');
  if (started && ended) return 'Your calls';
  if (started) return 'Calls you start';
  return 'Calls you join';
}

function sameNames(left: readonly string[], right: readonly string[]) {
  const sorted = right.toSorted();
  return (
    left.length === right.length &&
    left.toSorted().every((name, index) => name === sorted[index])
  );
}

/** A preset's label while the selector is still that preset's, else its events. */
function githubTriggerLabel(selector: GithubSelectorDraft | undefined) {
  const preset = routineEvents.find(
    (item) =>
      item.preset?.github !== undefined &&
      selector !== undefined &&
      sameNames(item.preset.github.events, selector.events) &&
      sameNames(item.preset.github.actions, selector.actions)
  );
  if (preset) return preset.label;
  if (!selector?.events.length)
    return t('routineSchedule.triggerAnyGithubEvent');
  return t('routineSchedule.triggerGithubEvents', {
    events: selector.events.join(', '),
  });
}

/** The menu item for one of a Macro trigger's events. */
function routineEventItem(trigger: EventTriggerDraft, name: RoutineEventName) {
  const property =
    name === 'task.property_changed'
      ? trigger.property?.definitionId
      : undefined;
  return routineEvents.find(
    (item) =>
      item.value === name && item.preset?.property?.definitionId === property
  );
}

/** What the trigger's events are, for its settings panel. */
export function eventTriggerDescription(trigger: EventTriggerDraft) {
  if (trigger.events.includes('github')) {
    const label = githubTriggerLabel(trigger.github);
    const github = routineEvents.filter((item) => item.value === 'github');
    return (
      github.find((item) => item.label === label) ??
      github.find((item) => item.preset?.github?.events.length === 0)
    )?.description;
  }
  return trigger.events
    .map((name) => routineEventItem(trigger, name)?.description)
    .join(' ');
}

/** One event's name in words, such as "New email received". */
export function eventLabel(event: string): string {
  return (
    routineEvents.find((item) => item.value === event)?.label ??
    legacyEventLabel(event as RoutineEventName) ??
    event
  );
}

export function eventTriggerLabel(trigger: EventTriggerDraft) {
  if (trigger.events.includes('github'))
    return githubTriggerLabel(trigger.github);
  return trigger.events
    .map(
      (event) =>
        routineEventItem(trigger, event)?.label ??
        legacyEventLabel(event) ??
        event
    )
    .join(', ');
}
export type TriggerFrequency = ScheduleTriggerDraft['frequency'];
export const triggerFrequencies: { value: TriggerFrequency; label: string }[] =
  [
    {
      value: 'hour',
      get label() {
        return t('agentWork.routineHourly');
      },
    },
    {
      value: 'day',
      get label() {
        return t('agentWork.routineDaily');
      },
    },
    {
      value: 'week',
      get label() {
        return t('agentWork.routineWeekly');
      },
    },
    {
      value: 'month',
      get label() {
        return t('agentWork.routineMonthly');
      },
    },
    {
      value: 'once',
      get label() {
        return t('agentWork.routineOnce');
      },
    },
    {
      value: 'custom',
      get label() {
        return t('routineSchedule.customCron');
      },
    },
  ];
export function newScheduleTrigger(
  frequency: TriggerFrequency
): ScheduleTriggerDraft {
  return {
    id: crypto.randomUUID(),
    kind: 'schedule',
    frequency,
    time: '09:00',
    daysOfWeek: ['2'],
    dayOfMonth: '1',
    timezone: getDefaultTimezone(),
    onceAt: '',
    cron: '0 0 9 * * *',
  };
}
/** As many inboxes as one email trigger may pick. */
export const MAX_INBOXES = 25;

function validateEventTrigger(
  trigger: EventTriggerDraft,
  creating: boolean
): string | null {
  if (!trigger.events.length) return 'Choose an activity event.';
  if (creating && trigger.ids?.length === 0)
    return 'Choose at least one item for this event trigger.';
  if ((trigger.ids?.length ?? 0) > 100)
    return 'Choose up to 100 items per event trigger.';
  if ((trigger.property?.values.length ?? 0) > 100)
    return 'Choose up to 100 values per event trigger.';
  if ((trigger.inboxes?.length ?? 0) > MAX_INBOXES)
    return `Choose up to ${MAX_INBOXES} inboxes per email trigger.`;
  if ((trigger.labels?.length ?? 0) > 100)
    return 'Choose up to 100 labels per event trigger.';
  if ([...(trigger.condition?.trim() ?? '')].length > MAX_CONDITION_CHARS)
    return `Keep the condition under ${MAX_CONDITION_CHARS} characters.`;
  return (
    validateGithubSelector(trigger.github) ??
    validatePayloadTests(trigger.match)
  );
}

const GITHUB_NAME = /^[a-z_]{1,64}$/;
const GITHUB_REPOSITORY = /^[^/\s]+\/[^/\s]+$/;
export const MAX_PAYLOAD_TESTS = 16;
const MAX_PAYLOAD_VALUES = 50;
const MAX_PAYLOAD_VALUE_CHARS = 500;

function validateGithubSelector(
  selector: GithubSelectorDraft | undefined
): string | null {
  if (!selector) return null;
  if (selector.events.length > 32 || selector.actions.length > 32)
    return 'Choose up to 32 GitHub events and 32 actions.';
  if (
    ![...selector.events, ...selector.actions].every((name) =>
      GITHUB_NAME.test(name)
    )
  )
    return 'GitHub event and action names are lowercase words joined by underscores, like workflow_run.';
  if (selector.repositories.length > 100)
    return 'Choose up to 100 repositories.';
  if (!selector.repositories.every((name) => GITHUB_REPOSITORY.test(name)))
    return 'Name repositories as owner/name.';
  return null;
}

/** A test's values: its list for `in` and `notIn`, split on commas. */
export function payloadTestValues(test: PayloadTestDraft): string[] {
  return test.value
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function validatePayloadTests(
  tests: PayloadTestDraft[] | undefined
): string | null {
  if (!tests) return null;
  if (tests.length > MAX_PAYLOAD_TESTS)
    return `Add up to ${MAX_PAYLOAD_TESTS} payload tests.`;
  for (const test of tests) {
    const segments = test.path.split('.');
    if (segments.length > 16 || segments.some((segment) => !segment.trim()))
      return 'Write each payload field as keys joined by dots, like workflow_run.conclusion.';
    if (test.op === 'exists' || test.op === 'missing') continue;
    if (!test.value.trim()) return `Give ${test.path} a value to test.`;
    if ([...test.value].length > MAX_PAYLOAD_VALUE_CHARS)
      return `Keep payload test values under ${MAX_PAYLOAD_VALUE_CHARS} characters.`;
    if (
      (test.op === 'in' || test.op === 'notIn') &&
      payloadTestValues(test).length > MAX_PAYLOAD_VALUES
    )
      return `List up to ${MAX_PAYLOAD_VALUES} values per payload test.`;
  }
  return null;
}
export function validateTriggers(
  triggers: RoutineTriggerDraft[],
  creating = false
): string | null {
  if (!triggers.length)
    return 'Add a trigger to tell this routine when to run.';
  const events = triggers.filter((trigger) => trigger.kind === 'event');
  // Activity filters share one trigger; every schedule and place is its own.
  const ownTriggerCount = triggers.length - events.length;
  if (ownTriggerCount + Number(events.length > 0) > 16)
    return 'A routine can have up to 16 schedule, place and activity trigger groups.';
  if (events.length > 32)
    return 'A routine can have up to 32 activity filters.';
  for (const trigger of triggers) {
    const error = match(trigger)
      .with({ kind: 'event' }, (event) => validateEventTrigger(event, creating))
      .with({ kind: 'schedule' }, (schedule) =>
        validateScheduleTrigger(schedule, creating)
      )
      .with({ kind: 'location' }, validateLocationTrigger)
      .exhaustive();
    if (error) return error;
  }
  return null;
}

function validateScheduleTrigger(
  trigger: ScheduleTriggerDraft,
  creating: boolean
): string | null {
  if (trigger.frequency === 'once') {
    const at = new Date(trigger.onceAt).getTime();
    if (!Number.isFinite(at))
      return 'Choose a date and time for the one-off trigger.';
    if (creating && at <= Date.now())
      return 'Choose a future time for the one-off trigger.';
    return null;
  }
  if (trigger.frequency === 'custom') {
    const parts = trigger.cron.trim().split(/\s+/);
    if (
      parts.length < 6 ||
      parts.length > 7 ||
      parts.some((part) => !/^[-\w*/?,]+$/.test(part))
    )
      return 'Use a cron expression with seconds, minutes, hours, day, month, weekday, and an optional year.';
  } else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trigger.time))
    return 'Choose a valid time.';
  if (trigger.frequency === 'week' && !trigger.daysOfWeek.length)
    return 'Select at least one day for the weekly trigger.';
  if (
    trigger.frequency === 'month' &&
    (!/^\d+$/.test(trigger.dayOfMonth) ||
      Number(trigger.dayOfMonth) < 1 ||
      Number(trigger.dayOfMonth) > 31)
  )
    return 'Choose a day between 1 and 31.';
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: trigger.timezone });
  } catch {
    return 'Choose a valid time zone.';
  }
  return null;
}

/** Cron day numbers (1 is Sunday) in the order a week reads, Monday first. */
const WEEK_ORDER = ['2', '3', '4', '5', '6', '7', '1'];
const EVERY_DAY_KEYS: Record<string, TranslationKey> = {
  '1': 'routineSchedule.sundays',
  '2': 'routineSchedule.mondays',
  '3': 'routineSchedule.tuesdays',
  '4': 'routineSchedule.wednesdays',
  '5': 'routineSchedule.thursdays',
  '6': 'routineSchedule.fridays',
  '7': 'routineSchedule.saturdays',
};

/** A cron day number (1 is Sunday) as a short weekday name, such as "Mon". */
function shortDayName(day: string): string {
  const number = Number(day);
  if (!Number.isInteger(number) || number < 1 || number > 7) return day;
  // February 2026 starts on a Sunday, so its day numbers match cron's.
  return new Intl.DateTimeFormat(formatLocale(), { weekday: 'short' }).format(
    new Date(2026, 1, number)
  );
}
const CRON_DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** Weekly days in words: "Weekdays", "Mondays", "Mon, Wed and Fri". */
function describeDays(days: readonly string[]): string {
  const sorted = WEEK_ORDER.filter((day) => days.includes(day));
  // No days chosen yet: the schedule is still being set up.
  if (!sorted.length) return t('routineSchedule.weekly');
  const key = sorted.join(',');
  if (sorted.length === 7) return t('routineSchedule.everyDay');
  if (key === '2,3,4,5,6') return t('routineSchedule.weekdays');
  if (key === '7,1') return t('routineSchedule.weekends');
  const [only] = sorted;
  if (sorted.length === 1 && only) {
    const everyKey = EVERY_DAY_KEYS[only];
    return everyKey ? t(everyKey) : '';
  }
  const names = sorted.map(shortDayName);
  return t('routineSchedule.dayList', {
    first: names.slice(0, -1).join(', '),
    last: names.at(-1) ?? '',
  });
}

function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return t('routineSchedule.ordinalTh', { day });
  return match(day % 10)
    .with(1, () => t('routineSchedule.ordinalSt', { day }))
    .with(2, () => t('routineSchedule.ordinalNd', { day }))
    .with(3, () => t('routineSchedule.ordinalRd', { day }))
    .otherwise(() => t('routineSchedule.ordinalTh', { day }));
}

/** A cron day-of-week field as day numbers, or undefined if it isn't one. */
function cronDays(field: string): string[] | undefined {
  if (field === '*' || field === '?') return [...WEEK_ORDER];
  const value = (part: string) => {
    const index = CRON_DAY_NAMES.indexOf(part.toUpperCase());
    const day = index >= 0 ? index + 1 : Number(part);
    return Number.isInteger(day) && day >= 1 && day <= 7 ? day : undefined;
  };
  const days = new Set<string>();
  for (const part of field.split(',')) {
    const [from, to = from] = part.split('-');
    const start = value(from ?? '');
    const end = value(to ?? '');
    if (start === undefined || end === undefined || start > end) return;
    for (let day = start; day <= end; day++) days.add(String(day));
  }
  return [...days];
}

const pad = (value: string) => value.padStart(2, '0');

/**
 * A cron expression in words when it is a plain daily, weekly or monthly
 * schedule, such as one written with a day range ("2-6") through the API.
 */
export function describeCronExpression(cron: string): string | undefined {
  const [second, minute, hour, day, month, weekday, year] = cron
    .trim()
    .split(/\s+/);
  if (second !== '0' || month !== '*' || (year && year !== '*')) return;
  if (!minute || !/^\d+$/.test(minute) || weekday === undefined) return;
  if (hour === '*' && day === '*' && (weekday === '*' || weekday === '?'))
    return minute === '0'
      ? t('routineSchedule.everyHour')
      : t('routineSchedule.everyHourAt', { minute: pad(minute) });
  if (!hour || !/^\d+$/.test(hour)) return;
  const time = formatTimeLabel(`${pad(hour)}:${pad(minute)}`);
  if (day && /^\d+$/.test(day) && (weekday === '*' || weekday === '?'))
    return t('routineSchedule.monthlyOn', { day: ordinal(Number(day)), time });
  if (day !== '*' && day !== '?') return;
  const days = cronDays(weekday);
  return days?.length
    ? t('routineSchedule.daysAt', { days: describeDays(days), time })
    : undefined;
}

/** A one-off time in the viewer's words, such as "Oct 31 at 9:00 AM". */
function describeOnce(onceAt: string): string {
  const at = new Date(onceAt);
  if (!onceAt || Number.isNaN(at.getTime())) return t('routineSchedule.once');
  const sameYear = at.getFullYear() === new Date().getFullYear();
  const date = at.toLocaleDateString(formatLocale(), {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  const time = at.toLocaleTimeString(formatLocale(), {
    hour: 'numeric',
    minute: '2-digit',
  });
  return t('routineSchedule.onceAt', { date, time });
}

/**
 * One trigger as it reads in a list, such as "Weekdays at 9:00 AM" or "New
 * email received", without its time zone.
 */
export function describeTrigger(trigger: RoutineTriggerDraft): string {
  return match(trigger)
    .with({ kind: 'event' }, eventTriggerLabel)
    .with({ kind: 'schedule' }, describeSchedule)
    .with({ kind: 'location' }, describeLocationTrigger)
    .exhaustive();
}

function describeSchedule(trigger: ScheduleTriggerDraft): string {
  const time = formatTimeLabel(trigger.time);
  return match(trigger.frequency)
    .with('week', () =>
      t('routineSchedule.daysAt', {
        days: describeDays(trigger.daysOfWeek),
        time,
      })
    )
    .with('month', () => {
      const day = Number(trigger.dayOfMonth);
      return Number.isInteger(day) && day >= 1 && day <= 31
        ? t('routineSchedule.monthlyOn', { day: ordinal(day), time })
        : t('routineSchedule.monthlyAt', { time });
    })
    .with('day', () => t('routineSchedule.everyDayAt', { time }))
    .with('hour', () => t('routineSchedule.everyHour'))
    .with('once', () => describeOnce(trigger.onceAt))
    .with(
      'custom',
      () =>
        describeCronExpression(trigger.cron) ??
        t('routineSchedule.custom', { cron: trigger.cron.trim() })
    )
    .exhaustive();
}

/** What kind of thing starts a trigger, for the icon beside it. */
export type TriggerKind =
  | 'schedule'
  | 'email'
  | 'task'
  | 'document'
  | 'channel'
  | 'call'
  | 'github'
  | 'webhook'
  | 'location';

export function triggerKind(trigger: RoutineTriggerDraft): TriggerKind {
  return match(trigger)
    .returnType<TriggerKind>()
    .with({ kind: 'schedule' }, () => 'schedule')
    .with({ kind: 'location' }, () => 'location')
    .with({ kind: 'event' }, eventTriggerKind)
    .exhaustive();
}

function eventTriggerKind(trigger: EventTriggerDraft): TriggerKind {
  return match(eventScopeKind(trigger))
    .returnType<TriggerKind>()
    .with('THREAD', () => 'email')
    .with('TASK', () => 'task')
    .with('DOCUMENT', () => 'document')
    .with('CALL_RECORD', () => 'call')
    .with('CHANNEL', () => 'channel')
    .with('GITHUB', () => 'github')
    .with('WEBHOOK', () => 'webhook')
    .exhaustive();
}

/** A compact trigger line; the caller keeps all labels for details and search. */
export function summarizeTriggerLabels(labels: string[]): string {
  const [first] = labels;
  if (!first) return '';
  return labels.length > 1 ? `${first} +${labels.length - 1}` : first;
}

export function describeTriggers(triggers: RoutineTriggerDraft[]): string {
  return summarizeTriggerLabels(
    triggers.map((trigger) =>
      match(trigger)
        .with({ kind: 'event' }, eventTriggerLabel)
        .with(
          { kind: 'schedule' },
          (schedule) =>
            triggerFrequencies.find((f) => f.value === schedule.frequency)
              ?.label ?? t('routineSchedule.scheduled')
        )
        .with({ kind: 'location' }, describeLocationTrigger)
        .exhaustive()
    )
  );
}

export function hasOnlyScheduledTriggers(
  triggers: RoutineTriggerDraft[] | undefined
): boolean {
  return (
    triggers !== undefined &&
    triggers.length > 0 &&
    triggers.every((trigger) => trigger.kind === 'schedule')
  );
}
