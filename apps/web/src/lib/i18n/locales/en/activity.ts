export default {
  // The feed.
  you: 'You',
  team: 'Team',
  whoseActivity: 'Whose activity',
  unavailable: 'Activity is unavailable right now. Try again in a moment.',
  overviewUnavailable: 'Activity overview is unavailable right now.',
  empty: 'No activity yet.',
  teamEmpty: 'No activity from your team yet.',
  loadMoreFailed: "Couldn't load more.",
  mostActive: 'Most active',
  item: 'Item',

  // The year of actions.
  actions: 'Actions',
  fewer: 'Fewer',
  more: 'More',
  actionsOnDay: {
    one: '{{count}} action on {{date}}',
    other: '{{count}} actions on {{date}}',
  },
  // The letters beside the Sunday-first weeks: only every other day has one.
  mondayLetter: 'M',
  wednesdayLetter: 'W',
  fridayLetter: 'F',
  mostActiveMonth: 'Most active month',
  mostActiveDay: 'Most active day',
  longestStreak: 'Longest streak',
  currentStreak: 'Current streak',
  streakDays: { other: '{{count}}d' },

  // How long ago, as short as it reads.
  ageNow: 'now',
  ageMinutes: { other: '{{count}}m' },
  ageHours: { other: '{{count}}h' },
  ageDays: { other: '{{count}}d' },
  ageWeeks: { other: '{{count}}w' },
  ageMonths: { other: '{{count}}mo' },
  ageYears: { other: '{{count}}y' },

  // One row reads "<name> <action>". A language with a helper verb between the
  // two puts it after the name here ("{{name}} hat"); the viewer has their own.
  viewerActs: '{{name}}',
  actorActs: '{{name}}',

  // What someone did to {{entity}}, the item the row names.
  createdEntity: 'created {{entity}}',
  editedEntity: 'edited {{entity}}',
  openedEntity: 'opened {{entity}}',
  deletedEntity: 'deleted {{entity}}',
  taskAddedTo: 'added a task to {{entity}}',
  taskRemovedFrom: 'removed a task from {{entity}}',
  messagedIn: 'sent a message in {{entity}}',
  emailedIn: 'sent an email in {{entity}}',
  propertyChangedOn: 'changed a property on {{entity}}',
  participantAddedTo: 'added a participant to {{entity}}',
  participantRemovedFrom: 'removed a participant from {{entity}}',
  callStartedIn: 'started a call in {{entity}}',
  respondedTo: 'responded to {{entity}}',
  timeLoggedOn: 'logged {{length}} on {{entity}}',
  mergedInto: 'merged {{names}} into {{entity}}',
  otherActionOn: '{{action}} on {{entity}}',

  // The same actions where no item is named.
  created: { one: 'created this', other: 'created this {{count}} times' },
  edited: { one: 'made an edit', other: 'made {{count}} edits' },
  opened: { one: 'opened this', other: 'opened this {{count}} times' },
  deleted: { one: 'deleted this', other: 'deleted this {{count}} times' },
  taskAdded: { one: 'added a task', other: 'added {{count}} tasks' },
  taskRemoved: { one: 'removed a task', other: 'removed {{count}} tasks' },
  messaged: { one: 'sent a message', other: 'sent {{count}} messages' },
  emailed: { one: 'sent an email', other: 'sent {{count}} emails' },
  propertyChanges: {
    one: 'changed a property',
    other: 'made {{count}} property changes',
  },
  participantAdded: {
    one: 'added a participant',
    other: 'added {{count}} participants',
  },
  participantRemoved: {
    one: 'removed a participant',
    other: 'removed {{count}} participants',
  },
  callStarted: { one: 'started a call', other: 'started {{count}} calls' },
  responded: { one: 'responded', other: 'responded {{count}} times' },
  timeLogged: {
    one: 'logged {{length}}',
    other: 'logged {{length}} in {{count}} entries',
  },
  merged: {
    one: 'merged {{names}} into this',
    other: 'made {{count}} merges',
  },
  otherAction: { one: '{{action}}', other: '{{action}} {{count}} times' },

  // How often, after the item.
  times: { other: '{{count}} times' },
  changes: { other: '{{count}} changes' },
  entries: { other: '{{count}} entries' },

  // A changed property: "changed Status from Open to Done".
  propertyChanged: 'changed {{property}}',
  propertyCleared: 'cleared {{property}}',
  propertyFrom: 'from',
  propertyTo: 'to',
  someProperty: 'a property',
  someItems: { one: 'an item', other: '{{count}} items' },

  // The records a merge folded in.
  someCompany: 'a company',
  namesAnd: '{{names}} and {{last}}',
  namesAndMore: { other: '{{names}} and {{count}} more' },

  // The side panel's section.
  sectionUnavailable: 'Activity is unavailable',
  viewAll: 'View all activities',
  droppedProperty: 'A property',
  droppedValue: 'a value',
  droppedFrom: 'dropped from {{name}}',
  mergedCompany: 'a merged company',
};
