// SyncLogin inside the demo (src/demo/synclogin): one account for Macro and
// the company's other apps. Shown only with `?demo-tools`; every sign-in step
// is simulated in the page.
export default {
  name: 'SyncLogin',
  demoBadge: 'Demo · simulated',

  // Sign-in
  continueWithSyncLogin: 'Continue with SyncLogin',
  continueWithPasskey: 'Continue with passkey',
  otherWays: 'Other ways',
  wayCompany: 'Company',
  back: 'Back',
  cancel: 'Cancel',
  signInTitle: 'Sign in with SyncLogin',
  signInIntro:
    'Enter the email address of your account. One account works for Macro and your other apps.',
  emailPlaceholder: 'Email address',
  emailRequired: 'Enter your email address to continue.',
  nextStep: 'Continue',
  wayAccount: 'Continue as {{name}}',

  passkeyTitle: 'Confirm on this device',
  passkeyBody: 'Face ID, Touch ID or Windows Hello',
  passkeyWaiting: 'Waiting for your confirmation…',

  companyTitle: 'Your company signs you in',
  companyBody: '{{domain}} uses its company sign-in through SyncLogin.',
  companyContinue: 'Continue to {{company}}',
  companyOtherAddress: 'Use another address',
  companyNext: 'Continue',
  companyPick: 'Choose your company to continue with its sign-in.',
  companyListLabel: 'Companies',
  companyAlpenblick: 'Alpenblick Software GmbH',
  companyBeispielLogistik: 'Beispiel Logistik GmbH',
  companyMusterStadtwerke: 'Muster Stadtwerke AG',

  consentTitle: 'Macro receives from SyncLogin',
  consentName: 'Name and profile picture',
  consentEmail: 'Email address',
  consentTeam: 'Team: {{team}}',
  consentAllow: 'Allow and continue',
  consentLater: 'You can change this any time in Settings › SyncLogin.',

  signingIn: 'Signing in…',
  signInFailed: "Couldn't sign in. Try again.",

  // Settings › SyncLogin
  settingsDescription:
    'One account for Macro and your other apps. Example data in this demo.',
  connected: 'Connected',
  signInSection: 'Sign-in',
  addPasskey: 'Add passkey',
  passkeyAdded: 'Demo: passkey added',
  remove: 'Remove',
  removed: '{{name}} removed',
  passkeyLaptop: 'Laptop · Touch ID',
  passkeyPhone: 'Phone · Face ID',
  usedToday: 'Used today',
  usedDaysAgo: { one: 'Used yesterday', other: 'Used {{count}} days ago' },
  emailCode: 'Code by email',
  emailCodeDescription: 'A one-time code when no passkey is at hand',
  companySignIn: 'Company sign-in',
  companySignInDescription: 'Managed by {{company}}',

  devicesSection: 'Signed-in devices',
  thisDevice: 'This device',
  deviceBrowser: 'Browser',
  devicePhoneApp: 'Phone app',
  activeNow: 'Active now',
  activeHoursAgo: { one: '1 hour ago', other: '{{count}} hours ago' },
  signOutDevice: 'Sign out',
  signedOutDevice: '{{name}} signed out',
  devicesPageTitle: 'Devices and sessions',
  signOutDeviceConfirmTitle: 'Sign out {{name}}?',
  signOutDeviceConfirmBody:
    'The device will need to sign in again to reach the account.',

  appsSection: 'Apps with access',
  appsDescription: 'Every app you open with SyncLogin.',
  appMacro: 'Macro',
  appMail: 'Mail',
  appCalendar: 'Calendar',
  appFiles: 'Files',
  appSees: 'Sees: {{scopes}}',
  scopeProfile: 'name, profile picture',
  scopeEmail: 'email address',
  scopeTeam: 'team',
  thisApp: 'This app',
  revokeAccess: 'Revoke access',
  revokeAccessTitle: 'Revoke access for {{name}}?',
  revokeAccessBody:
    '{{name}} loses access to your account and its data. You can connect it again later.',

  agentsDescription: 'What AI agents may do on your behalf.',
  allow: 'Allow',
  deny: 'Deny',
  allowed: 'Allowed',
  denied: 'Denied',
  agentAssistant: 'Assistant · AI',
  agentAssistantScopes: 'Read documents, write drafts',
  agentBookkeeping: 'Bookkeeping · AI',
  agentBookkeepingScopes: 'Read invoices',

  // Agent approval sheet
  agentAccessLabel: 'Agent access',
  agentApprovalTitle: '{{name}} asks to view this item',
  agentApprovalConsequence:
    'Allowing lets {{name}} view this item. Denying keeps it closed.',
  reopenRequest: 'Open request again',
  closeSheet: 'Close',

  // Timed grants and grant history
  grantTimedTitle: 'Time-limited access',
  grantCreateSection: 'New time-limited grant',
  grantActiveSection: 'Active grants',
  fieldAgent: 'Agent',
  fieldScope: 'Scope',
  fieldDuration: 'Duration',
  fieldExpiry: 'Expiry date',
  scopeCalendarRead: 'Read calendar',
  scopeDocumentsRead: 'Read documents',
  scopeDraftsWrite: 'Write drafts',
  scopeInvoicesRead: 'Read invoices',
  durationHour: '1 hour',
  durationDay: '1 day',
  durationWeek: '7 days',
  grantCreate: 'Create grant',
  grantCreated: 'Demo: grant created, valid until {{date}}',
  grantExpiry: 'Expires {{date}}',
  grantRevoke: 'Revoke',
  grantRevokeTitle: 'Revoke this grant?',
  grantRevokeBody:
    'Revoking ends access for {{agent}} at once. You can grant it again at any time.',
  grantRevoked: 'Demo: access for {{agent}} revoked',
  grantNone: 'No active grants.',
  historyTitle: 'Grant history',
  historyDescription:
    'Every grant, denial, revocation and expiry for each agent.',
  revoked: 'Revoked',
  expired: 'Expired',
  actorSystem: 'Automatic',
  actorUser: 'You',
  searchAgents: 'Search by agent',
  noMatchingEvents: 'No matching events',
  noMatchingEventsBody: 'Change the filter or the search to see other events.',

  // Activity log
  activityTitle: 'Activity log',
  activityDescription:
    'Every tool call an agent made in your name, newest first.',
  callsSection: 'Tool calls',
  filterAll: 'All',
  callDone: 'Done',
  callNotDone: 'Not done',
  searchCalls: 'Search tool calls',
  noMatchingCalls: 'No matching tool calls',
  noMatchingCallsBody: 'Change the filter or the search to see other calls.',

  // Emergency stop
  emergencyTitle: 'Emergency stop',
  emergencyDescription:
    'Stop every AI agent that acts for you until you resume access.',
  emergencyStatusActive: 'Active',
  emergencyStatusPaused: 'Paused',
  emergencyRowLabel: 'Pause all agent access',
  emergencyRowDescription:
    'Agents can read and act in your apps and calendar right now.',
  emergencyPausedDescription:
    'No agent can read or act for you until access is resumed.',
  emergencyPause: 'Pause all agents',
  emergencyResume: 'Resume access',
  emergencyConfirmTitle: 'Pause all agents?',
  emergencyConfirmBody:
    'Every AI agent loses access to your apps, files and calendar until you resume access. Running tasks stop.',
  emergencyPausedDemo: 'Demo: all agent access is paused',
  emergencyResumedDemo: 'Demo: agent access resumed',

  // No access
  noAccessTitle: 'No access',
  noAccessResource: 'Sales folder North',
  noAccessRequest: 'Request access',
  noAccessRequested: 'Requested',
  noAccessRequestSent: 'Access requested. The owner has been notified.',

  privacySection: 'Your data',
  exportData: 'Download your data',
  exportDataDescription: 'Everything SyncLogin stores about you, as one file',
  exportRequest: 'Request',
  exportRequested: 'Demo: no file is created',
  usageData: 'Share usage data',
  usageDataDescription: 'Helps improve SyncLogin. Off by default.',
  deleteAccount: 'Delete SyncLogin account',
  deleteAccountDescription: 'Signs you out of every connected app',
  deleteAccountAction: 'Delete…',
  deleteAccountDemo: 'Demo: nothing is deleted',

  // Profile
  fullName: '{{firstName}} {{lastName}}',
  company: 'Company',
  save: 'Save',
  profileSaved: 'Demo: profile saved',
  firstNameRequired: 'Enter your first name.',
  lastNameRequired: 'Enter your last name.',
  emailInvalid: 'Enter a valid email address.',
};
