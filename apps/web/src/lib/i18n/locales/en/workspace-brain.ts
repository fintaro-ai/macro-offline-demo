export default {
  brainEyebrow: 'Company knowledge',
  brainTitle: '2nd Brain',
  brainText:
    'Search, see what’s new and how everything connects — by department and project. Only what you may see appears.',
  unreachable: 'The second brain isn’t answering right now.',

  narrow: 'Narrow down',
  department: 'Department',
  project: 'Project',
  all: 'All',
  viaProject: 'via project',
  viaProjectHint:
    'You’re not in this department — you only see its notes that belong to one of your projects.',
  seesWithProjects:
    'You see your department, general notes and everything assigned to your projects — also from other departments.',
  seesOwn: 'You see your department and general notes.',
  narrowedTo: 'Narrowed to',
  narrowedAppliesTo:
    '— applies to search, the knowledge net and “Recently changed”.',
  resetFilter: 'Reset filter',

  searchSection: 'Search',
  searchTitle: 'Search the brain',
  searchPlaceholder: 'Search the brain …',
  searchNothing: 'Nothing found — or not in your areas.',
  searchNothingNarrowed: 'Nothing found within this narrowing.',
  searchFailed: 'Search isn’t working right now.',
  openNoteArrow: 'Open note →',

  approvalsTitle: 'Approvals',
  waitingForYou: {
    one: 'One proposal is waiting for your decision.',
    other: '{{count}} proposals are waiting for your decision.',
  },
  nothingWaiting: 'Nothing is waiting for you right now.',
  ownOpen: {
    one: 'One of your own proposals is still open.',
    other: '{{count}} of your own proposals are still open.',
  },
  youReleaseFor: 'You approve for: {{areas}}.',
  toApprovals: 'Go to approvals',

  netTitle: 'Knowledge net',
  netText: 'How your notes connect.',
  netLoading: 'Knowledge net is loading',
  netFailed: 'The net can’t be loaded right now.',
  netSearchPlaceholder: 'Search the net — title, tag, project …',
  netSearchLabel: 'Search the knowledge net',
  clearSearch: 'Clear search',
  netNotes: { one: '{{count}} note', other: '{{count}} notes' },
  netNotesOf: {
    one: '{{shown}} of {{count}} note',
    other: '{{shown}} of {{count}} notes',
  },
  netLegend: 'Colours per department',
  netImage: 'Knowledge net: notes and their connections',
  netEmpty: 'No note matches this narrowing.',
  netHint:
    'Tap a dot to see what the note connects to — through links (line) or shared tags (dashed). Only what you may see appears.',
  netConnections: {
    one: 'Connections · {{count}}',
    other: 'Connections · {{count}}',
  },
  netLinksTo: 'links to it',
  openNote: 'Open note',

  recentSection: 'New in the brain',
  recentTitle: 'Recently changed',
  recentEmpty: 'Nothing here yet.',

  notePreview: 'Note preview',
  close: 'Close',
  loading: 'loading …',
  noteMissing: 'This note doesn’t exist — or it’s in an area you may not see.',
  noteByline: '{{author}} · last changed {{date}}',
  assignment: 'Assignment',
  departmentHint: 'Department — everyone in the department sees the note',
  projectHint: 'Project — the project members see the note too',

  justNow: 'just now',
  minutesAgo: { one: '{{count}} min ago', other: '{{count}} min ago' },
  hoursAgo: { one: '{{count}} h ago', other: '{{count}} h ago' },

  approvalsEyebrow: 'Second brain',
  approvalsPageTitle: 'Knowledge approvals',
  approvalsWaiting: {
    one: 'One proposal is waiting for your decision. Nothing lands in the brain before someone with rights agrees.',
    other:
      '{{count}} proposals are waiting for your decision. Nothing lands in the brain before someone with rights agrees.',
  },
  approvalsNothing:
    'Nothing is waiting for you right now. Here you also see what became of your own proposals.',
  tabWaiting: 'Waiting for me',
  tabDecided: 'Decided',
  tabMine: 'From me',
  emptyWaiting:
    'Nothing open. New proposals come from the chat (“Remember …”), from agents and from knowledge handovers.',
  emptyMine:
    'You haven’t proposed anything yet. Just say “Remember: …” in the chat.',
  emptyDecided: 'Nothing decided yet.',
  decideFailed: 'That didn’t work.',
  toastAccepted: {
    one: '“{{title}}” is now in the brain — visible to {{count}} person.',
    other: '“{{title}}” is now in the brain — visible to {{count}} people.',
  },
  toastAcceptedProjects: {
    one: '“{{title}}” is now in the brain — for {{area}} and {{projects}}, visible to {{count}} person.',
    other:
      '“{{title}}” is now in the brain — for {{area}} and {{projects}}, visible to {{count}} people.',
  },
  toastRejected: '“{{title}}” rejected. {{name}} sees your reason.',
  toastQuestion: 'Question sent to {{name}}.',
  toastUndone: 'Decision on “{{title}}” taken back.',
  toastFirstRelease:
    'First approval for “{{title}}” given — four-eyes area: a second person still has to agree.',
  undo: 'Undo',
  closeMessage: 'Close message',

  kindNew: 'New knowledge',
  kindAddition: 'Addition',
  kindCorrection: 'Correction',
  kindContradiction: 'Contradiction',
  sourceChat: 'from the chat',
  sourceAgent: 'via an agent',
  sourceGit: 'from Git',
  sourceHandover: 'from a knowledge handover',
  sourceDashboard: 'from the dashboard',
  statusOpen: 'open',
  statusAccepted: 'accepted',
  statusRejected: 'rejected',
  statusQuestion: 'Question',
  statusWithdrawn: 'withdrawn',
  risk: 'Risk {{level}}',
  riskLow: 'low',
  riskMedium: 'medium',
  riskHigh: 'high',
  fourEyesFirst: 'Four eyes · 1 of 2 approvals ({{name}})',
  projectPillHint: 'Project — the project members see it as well',
  reason: 'Reason: {{reason}}',
  aiAssessment: 'AI assessment',
  recommendation: 'Recommendation:',
  whoSees: {
    one: 'Who sees this? {{count}} person',
    other: 'Who sees this? {{count}} people',
  },
  whoSeesViaProjects: {
    one: 'Who sees this? {{count}} person ({{extra}} via projects)',
    other: 'Who sees this? {{count}} people ({{extra}} via projects)',
  },
  history: { one: 'History ({{count}})', other: 'History ({{count}})' },
  or: ' or ',
  waitsFor: 'Waiting for approval by {{names}}.',
  selfChecked:
    'You checked this in the handover. Someone else has to approve it (four-eyes principle).',
  selfCheckedWho:
    'You checked this in the handover. Someone else has to approve it (four-eyes principle) — {{names}} can.',
  assignProjects: 'Assign projects',
  alsoForProjects: 'Also for projects:',
  assistantSuggestsProject: '{{name}} suggests this project',
  assistantSuggestsProjects:
    '{{name}} suggests assigning it to projects too (marked).',
  projectMembersSee:
    'Project members see the knowledge in addition to the department — also from other departments.',
  projectChangeFirstRelease:
    'If you change the projects, your approval counts as the first one — someone else then has to confirm.',
  notePlaceholder: 'Reason or question …',
  notePlaceholderLabel: 'Reason or question',
  reject: 'Reject',
  ask: 'Ask',
  accept: 'Accept',
  hintReject:
    'Please give a short reason — the person who proposed it sees your reason.',
  hintQuestion:
    'What would you like to know? Write your question in the field.',
  highRiskKey: 'High risk: accepting is confirmed with the hardware key.',
  decidedCanUndo: 'Decided — you can take the decision back.',
  takeBack: 'Take back',
  confirmedByKey: 'confirmed by hardware key',

  keyDialogLabel: 'Confirm approval',
  cancel: 'Cancel',
  keyTitle: 'Confirm with hardware key',
  keyText: '“{{title}}” — touch your security key or confirm with a passkey.',
  keyUse: 'Use key',
  keyNone: 'No key at hand? Demo without key',
  keyNotFound:
    'No key detected. In the demo you can continue anyway — in operation the approval would be blocked here.',
  keyContinue: 'Demo: continue without key',
};
